/**
 * Multi-target literal search.
 *
 * The count is always exact; only the rendered positions are bounded, so a term occurring
 * 200 000 times still reports 200 000 while the panel stays small. Locating a match selects it
 * in the textarea — the document itself is never modified.
 */

import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { revealRange, selectedTerm } from '../app/editor';
import { appStore, getText, runFind, useStore, useTranslate } from '../app/state';
import { Icon } from './common';
import { contextAround, type MatchResult } from '../core/search';

const SEARCH_DEBOUNCE_MS = 120;
const CONTEXT_RADIUS = 90;

interface SearchResults {
  terms: string[];
  revision: number;
  caseSensitive: boolean;
  matches: MatchResult[];
}

export interface SearchSession {
  terms: string[];
  draft: string;
  caseSensitive: boolean;
  activeTerm: number;
  activeMatch: number;
}

export function SearchPanel({ session }: { session: { current: SearchSession } }) {
  const t = useTranslate();
  const revision = useStore(appStore, (state) => state.revision);
  const selection = useStore(appStore, (state) => state.selection ? selectedTerm() : '');
  const [helpOpen, setHelpOpen] = useState(false);
  const [terms, setTerms] = useState(session.current.terms);
  const [draft, setDraft] = useState(session.current.draft);
  const [caseSensitive, setCaseSensitive] = useState(session.current.caseSensitive);
  const [report, setReport] = useState<SearchResults | null>(null);
  const results = report?.terms === terms && report.revision === revision && report.caseSensitive === caseSensitive
    ? report.matches : null;
  const [activeTerm, setActiveTerm] = useState(session.current.activeTerm);
  const [activeMatch, setActiveMatch] = useState(session.current.activeMatch);

  // Keep only interaction state; remounting recomputes results for the current document revision.
  useLayoutEffect(() => {
    session.current = { terms, draft, caseSensitive, activeTerm, activeMatch };
  }, [terms, draft, caseSensitive, activeTerm, activeMatch]);

  useEffect(() => {
    if (terms.length === 0) {
      setReport(null);
      return;
    }
    let cancelled = false;
    const handle = setTimeout(() => {
      // `null` means the document changed mid-flight: the numbers would describe text the user
      // has already edited, so they are dropped rather than displayed.
      void runFind(terms, caseSensitive).then((found) => {
        if (cancelled || found === null) return;
        setReport({ terms, revision, caseSensitive, matches: found });
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [terms, caseSensitive, revision]);

  const termCount = terms.length;
  const safeTerm = termCount === 0 ? 0 : Math.min(activeTerm, termCount - 1);
  const activeResult = results?.[safeTerm];
  const navigable = activeResult?.positions.length ?? 0;
  const safeMatch = navigable === 0 ? 0 : Math.min(activeMatch, navigable - 1);

  const context = useMemo(() => {
    if (activeResult === undefined || navigable === 0) return null;
    const start = activeResult.positions[safeMatch];
    if (start === undefined) return null;
    const length = activeResult.lengths[safeMatch] ?? activeResult.term.length;
    return contextAround(getText(), start, length, CONTEXT_RADIUS);
  }, [activeResult, safeMatch, navigable, revision]);

  const addTerm = (term: string): void => {
    if (term.length === 0) return;
    const existing = terms.indexOf(term);
    if (existing === -1) setTerms([...terms, term]);
    setDraft('');
    setActiveTerm(existing === -1 ? terms.length : existing);
    setActiveMatch(0);
  };

  const removeTerm = (index: number): void => {
    setTerms((previous) => previous.filter((_, position) => position !== index));
    if (index < activeTerm) setActiveTerm(activeTerm - 1);
    if (index === activeTerm) {
      setActiveTerm(Math.max(0, Math.min(index, terms.length - 2)));
      setActiveMatch(0);
    }
  };

  /**
   * A term with zero matches must still become active — the user added it precisely to confirm
   * it is absent, so the panel has to be able to say so. Only revealing is conditional.
   */
  const selectTerm = (termIndex: number): void => {
    setActiveTerm(termIndex);
    setActiveMatch(0);
    const result = results?.[termIndex];
    const start = result?.positions[0];
    if (result === undefined || start === undefined) return;
    revealRange(start, start + (result.lengths[0] ?? result.term.length));
  };

  const step = (termIndex: number, delta: number): void => {
    const result = results?.[termIndex];
    if (result === undefined || result.positions.length === 0) {
      selectTerm(termIndex);
      return;
    }
    const count = result.positions.length;
    const base = termIndex === safeTerm ? safeMatch : 0;
    const next = (((base + delta) % count) + count) % count;
    setActiveTerm(termIndex);
    setActiveMatch(next);
    const start = result.positions[next];
    if (start === undefined) return;
    revealRange(start, start + (result.lengths[next] ?? result.term.length));
  };

  const matchLabel = (count: number): string =>
    count === 0
      ? t('search.noMatch')
      : count === 1
        ? t('search.matchOne', { n: count })
        : t('search.matchMany', { n: count });

  return (
    <div class="panel-body">
      <form
        class="search-form"
        onSubmit={(event) => {
          event.preventDefault();
          addTerm(draft);
        }}
      >
        <input
          autocomplete="off"
          autoCorrect="off"
          autocapitalize="off"
          spellcheck={false}
          class="input"
          type="text"
          value={draft}
          placeholder={t('search.placeholder')}
          aria-label={t('search.placeholder')}
          onInput={(event) => setDraft(event.currentTarget.value)}
        />
        <button type="submit" class="btn btn--primary" disabled={draft.length === 0}>
          {t('search.add')}
        </button>
      </form>

      <div class="search-options">
        <label class="check">
          <input type="checkbox" checked={caseSensitive}
            onChange={(event) => setCaseSensitive(event.currentTarget.checked)} />
          <span>{t('search.caseSensitive')}</span>
        </label>
        <button class="btn btn--quiet" type="button" aria-expanded={helpOpen}
          aria-controls="search-help" onClick={() => setHelpOpen(!helpOpen)}>
          {t('help.title')} <Icon name="chevron" />
        </button>
      </div>
      <p id="search-help" class="hint" hidden={!helpOpen}>{t('search.hint')}</p>

      {selection && !draft && !terms.includes(selection) ? (
        <button type="button" class="btn search-selection" onClick={() => addTerm(selection)}>
          {t('search.selection')} <span class="term__text">{selection}</span>
        </button>
      ) : terms.length === 0 ? <p class="panel-empty">{t('search.empty')}</p> : null}
      {!results && terms.length > 0 ? (
        <p class="hint hint--busy">{t('search.running')}</p>
      ) : null}

      <ul class="term-list">
        {terms.map((term, index) => {
          const result = results?.[index];
          const count = result?.count ?? 0;
          const isActive = index === safeTerm && terms.length > 0;
          const positionCount = result?.positions.length ?? 0;
          return (
            <li
              key={term}
              class={isActive ? 'term term--active' : 'term'}
              data-testid="search-term"
            >
              <div class="term__head">
                <button
                  type="button"
                  class="term__button"
                  onClick={() => selectTerm(index)}
                  title={t('search.locate')}
                >
                  <span class="term__text">{term}</span>
                  <span class={count > 0 ? 'term__count term__count--hit' : 'term__count'}>
                    {result ? matchLabel(count) : '…'}
                  </span>
                </button>
                <button
                  type="button"
                  class="btn btn--ghost"
                  onClick={() => removeTerm(index)}
                  aria-label={`${t('search.remove')}: ${term}`}
                >
                  <Icon name="close" />
                </button>
              </div>

              {isActive && positionCount > 1 ? (
                <div class="term__nav">
                  <button
                    type="button"
                    class="btn btn--icon"
                    onClick={() => step(index, -1)}
                    aria-label={t('search.prev')}
                  >
                    <Icon name="chevron" />
                  </button>
                  <span class="term__position">
                    {t('search.position', { index: safeMatch + 1, total: positionCount })}
                  </span>
                  <button
                    type="button"
                    class="btn btn--icon"
                    onClick={() => step(index, 1)}
                    aria-label={t('search.next')}
                  >
                    <Icon name="chevron" />
                  </button>
                </div>
              ) : null}

              {result?.truncated === true ? (
                <p class="hint">
                  {t('search.truncated', { kept: result.positions.length, total: result.count })}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {activeResult !== undefined && activeResult.count === 0 ? (
        <div class="context context--empty" data-testid="search-context-empty">
          <span class="context__empty">{t('search.noMatchDetail')}</span>
        </div>
      ) : null}

      {context !== null ? (
        <div class="context" data-testid="search-context">
          <div class="context__text">
            {context.truncatedBefore ? <span class="context__gap">…</span> : null}
            <span>{context.before}</span>
            <mark class="context__hit">{context.match}</mark>
            <span>{context.after}</span>
            {context.truncatedAfter ? <span class="context__gap">…</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
