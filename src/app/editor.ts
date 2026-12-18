/**
 * The bridge between the tool panels and the native `<textarea>`.
 *
 * The textarea is uncontrolled: Preact never writes to its `value`, which is what keeps IME
 * composition, undo history, caret position and selection intact on a large document. Panels
 * that need to reveal a match therefore talk to the element through this module rather than
 * through reactive state.
 */

import { findMatches, type MatchResult } from '../core/search';
import { getText, INLINE_ANALYSIS_LIMIT } from './state';

let editor: HTMLTextAreaElement | null = null;

export function registerEditor(element: HTMLTextAreaElement | null): void {
  editor = element;
}

interface RangeEditor extends HTMLTextAreaElement {
  createValueRange?(start: number, end: number): { getBoundingClientRect(): DOMRect; disconnect(): void };
}

function scrollOffsetIntoView(element: RangeEditor, offset: number): void {
  if (element.scrollHeight <= element.clientHeight) return;
  // Native coordinates include soft wraps without laying out a second copy of the document.
  const range = element.createValueRange?.(offset, offset);
  if (range) {
    const rect = range.getBoundingClientRect();
    range.disconnect();
    element.scrollTop += rect.top - element.getBoundingClientRect().top + (rect.height - element.clientHeight) / 2;
  } else {
    // Older Chromium neither exposes a range nor scrolls the caret on focus.
    element.scrollTop = element.scrollHeight * offset / Math.max(1, element.textLength) - element.clientHeight / 2;
  }
}

export function revealRange(start: number, end: number): boolean {
  const element = editor;
  if (element === null) return false;
  const limit = element.textLength;
  const safeStart = Math.max(0, Math.min(start, limit));
  const safeEnd = Math.max(safeStart, Math.min(end, limit));

  scrollOffsetIntoView(element, safeStart);
  // WebKit only scrolls to the selected text when the selection precedes focus.
  element.setSelectionRange(safeStart, safeEnd);
  element.focus();
  element.scrollIntoView({ block: 'nearest' });
  return true;
}

/**
 * Every literal occurrence of `term`, for a panel that wants to walk through them.
 *
 * Kept here rather than in the panel so that the only code reading the document's text and turning
 * it into offsets stays in one module.
 */
export function findTermMatches(term: string): MatchResult {
  return findMatches(getText(), term, { caseSensitive: true });
}

// Suggest only a complete, single-line target that also fits the Find input.
export function selectedTerm(): string {
  if (!editor) return '';
  const { selectionStart, selectionEnd } = editor;
  if (selectionEnd - selectionStart > INLINE_ANALYSIS_LIMIT) return '';
  const value = getText().slice(selectionStart, selectionEnd);
  return /[\r\n\u2028\u2029]/.test(value) ? '' : value;
}

export async function copyAllText(): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText !== undefined) {
      await navigator.clipboard.writeText(getText());
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  const element = editor;
  if (element === null) return false;
  const { selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = element;
  try {
    element.focus({ preventScroll: true });
    element.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    element.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
    element.scrollTop = scrollTop;
    element.scrollLeft = scrollLeft;
  }
}
