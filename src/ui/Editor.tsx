/**
 * The document editor — the most important component on the page.
 *
 * The textarea is **uncontrolled**: Preact renders it once and never writes to `value` again.
 * That single decision keeps IME composition, caret, selection and undo intact, and stops a
 * multi-megabyte string from flowing through the component tree on every keystroke. Counts are
 * driven by `setText`, which only records the text and schedules a scan.
 *
 * The actions stay with the input. Counting status lives in the fixed-height header so a worker
 * finishing cannot resize the textarea and move the reader's position.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { copyAllText, registerEditor } from '../app/editor';
import { INLINE_ANALYSIS_LIMIT, appStore, setSelection, setText, useStore, useTranslate } from '../app/state';
import { Icon, NumberValue } from './common';
import { DocumentImport } from './DocumentImport';

const CLEAR_CONFIRM_WINDOW_MS = 4000;

export function Editor() {
  const t = useTranslate();
  const ref = useRef<HTMLTextAreaElement>(null);
  const textLength = useStore(appStore, (state) => state.textLength);
  const selection = useStore(appStore, (state) => state.selection);
  const computing = useStore(appStore, (state) => state.computing || state.selecting);
  const longText = useStore(appStore, (state) => state.textLength > INLINE_ANALYSIS_LIMIT);
  const degraded = useStore(appStore, (state) => state.engineDegraded);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [clearArmed, setClearArmed] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const element = ref.current!;
    registerEditor(element);
    // A collapsed selection doesn't fire "select". Listen on the textarea so clicks in
    // other controls keep a selection available for comparison across counting rules.
    const update = () => setSelection(element.selectionStart, element.selectionEnd);
    element.addEventListener('selectionchange', update);
    element.addEventListener('select', update);
    if (document.activeElement === document.body && matchMedia('(pointer: fine)').matches) {
      element.focus({ preventScroll: true });
    }
    return () => {
      element.removeEventListener('selectionchange', update);
      element.removeEventListener('select', update);
      registerEditor(null);
      if (copyTimer.current !== null) clearTimeout(copyTimer.current);
      if (clearTimer.current !== null) clearTimeout(clearTimer.current);
    };
  }, []);

  const handleCopy = (): void => {
    void copyAllText().then((ok) => {
      setCopyState(ok ? 'copied' : 'failed');
      if (copyTimer.current !== null) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopyState('idle'), 1600);
    });
  };

  const disarmClear = (): void => {
    if (clearTimer.current !== null) clearTimeout(clearTimer.current);
    clearTimer.current = null;
    setClearArmed(false);
  };

  const handleClear = (button: HTMLButtonElement): void => {
    const element = ref.current;
    if (element === null) return;
    if (!clearArmed) {
      // WebKit doesn't focus a clicked button, so Escape and blur would leave it armed.
      button.focus({ preventScroll: true });
      setClearArmed(true);
      if (clearTimer.current !== null) clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(() => setClearArmed(false), CLEAR_CONFIRM_WINDOW_MS);
      return;
    }
    disarmClear();
    element.value = '';
    setText('');
    element.focus({ preventScroll: true });
  };

  const copyLabel =
    copyState === 'copied'
      ? t('editor.copied')
      : copyState === 'failed'
        ? t('editor.copyFailed')
        : t('editor.copy');
  const notice = clearArmed ? t('editor.clearConfirm') : copyState !== 'idle' ? copyLabel
    : computing ? t('editor.computing') : null;

  return (
    <section class="editor" aria-label={t('editor.ariaLabel')}>
      <header class="editor__head">
        <h2 class="editor__title" aria-live="polite">
          {notice ?? (selection ? (
            <span class="selection" data-rule={selection.primaryMetric} title={t(`headline.primary.${selection.primaryMetric}`)}>
              {t('editor.selection')}
              <span class="selection__metric">{t(`headline.primary.${selection.primaryMetric}`)}</span>
              <NumberValue value={selection.primary} />
              <span class="selection__characters">· {t('headline.graphemes')} <NumberValue value={selection.graphemes} /></span>
            </span>
          ) : t('editor.title'))}
        </h2>
        <div class="editor__actions">
          <DocumentImport editor={ref} />
          <button
            type="button"
            class="btn btn--quiet"
            onClick={handleCopy}
            disabled={textLength === 0}
            title={copyState === 'idle' ? t('editor.copyHint') : copyLabel}
            aria-label={copyLabel}
          >
            <Icon name={copyState === 'copied' ? 'check' : 'copy'} />
            <span class="editor__action-label">{t('editor.copy')}</span>
          </button>
          <button
            type="button"
            class={clearArmed ? 'btn btn--quiet btn--armed' : 'btn btn--quiet'}
            onMouseDown={(event) => { if (clearArmed) event.preventDefault(); }}
            onClick={(event) => handleClear(event.currentTarget)}
            onBlur={disarmClear}
            onKeyDown={(event) => { if (event.key === 'Escape') disarmClear(); }}
            disabled={textLength === 0}
            title={clearArmed ? t('editor.clearConfirmHint') : t('editor.clear')}
            aria-label={clearArmed ? t('editor.clearConfirm') : t('editor.clear')}
          >
            <Icon name={clearArmed ? 'check' : 'clear'} />
            <span class="editor__action-label">{t('editor.clear')}</span>
          </button>
        </div>
      </header>

      <div class="editor__body">
        <textarea
          ref={ref}
          class="editor__input"
          id="textcount-editor"
          aria-label={t('editor.ariaLabel')}
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          autoCorrect="off"
          onInput={(event) => setText(event.currentTarget.value)}
        />
        {textLength === 0 && (
          <div class="editor__empty" aria-hidden="true">
            <svg width="100" height="88" viewBox="0 0 100 88" fill="none">
              <rect x="17" y="16" width="52" height="62" rx="9" transform="rotate(-12 17 16)" fill="var(--accent-soft)" />
              <rect x="34" y="10" width="52" height="64" rx="9" transform="rotate(8 34 10)" fill="var(--surface)" stroke="var(--border-strong)" stroke-width="1.5" />
              <g transform="rotate(8 34 10)" stroke-linecap="round">
                <path d="M46 28v-3h15v3m-7.5-2v15m-3 0h6" stroke="currentColor" stroke-width="2.5" />
                <path d="M67 33h7m-7 8h7M46 50h28M46 58h18" stroke="var(--border-strong)" stroke-width="3" />
              </g>
            </svg>
            <span>{t('editor.placeholder')}</span>
            <span class="editor__shortcut"><kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'}</kbd><kbd>V</kbd></span>
          </div>
        )}
      </div>

      {longText && degraded ? <footer class="editor__foot">
        <span class="pill pill--warn" role="status">{t('editor.degradedNotice')}</span>
      </footer> : null}
    </section>
  );
}
