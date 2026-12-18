/**
 * The counting engine and the counting rules it implements.
 *
 * `analyzeText` makes one classification pass over the code points plus one grapheme pass, and
 * returns every number the interface can show. It never truncates, samples or approximates.
 *
 * These rules are the contract with `tests/unit/count.test.ts` and with the wording in
 * `src/locales/`. Changing one means changing all three.
 *
 * - Characters: user-perceived characters via `Intl.Segmenter`, never `String.length`.
 * - Whitespace: grapheme clusters made up entirely of `White_Space`; `graphemesNoWhitespace`
 *   is `graphemes - whitespace` by construction.
 * - Paragraphs: non-blank lines, including lines of only symbols or emoji. CRLF counts as one
 *   break, as do CR, LF, U+2028 and U+2029. Soft wrapping never starts a new paragraph.
 * - Han: one per code point whose script is Han, including the extension and compatibility
 *   blocks, plus U+3007 and U+3005. CJK punctuation (、。) is `Script=Common`, so it is counted
 *   as punctuation and never as a Han character.
 * - Kana: one per code point, plus the prolonged sound and iteration marks U+30FC/309D/309E/30FD/30FE.
 * - Latin words: one per run of Latin letters and their combining marks. A single apostrophe
 *   (U+0027, U+2019) or hyphen (U+002D, U+2010) between letters keeps the run together.
 * - Digit runs: one per run of `\p{Nd}`; a single `.` or `,` between digits keeps it together.
 *   Keycap emoji are symbols even when their base is a digit.
 * - Other scripts: runs of letters with optional marks, stopping at Han, kana or Latin.
 *   Unattached marks and variation selectors never start a word. Scripts written without spaces
 *   (Thai, Lao, Khmer) cannot be segmented this way and are a documented limitation.
 * - Punctuation: one per code point in category `P`. Emoji and other symbols are not
 *   punctuation; they are still counted in the character totals.
 *
 * The mixed metric never includes whitespace, emoji or symbols:
 *   han + kana + latinWords + otherWords + digits? + punctuation?
 */

import { codePointLength, countGraphemesAndWhitespace } from './unicode';

export type PrimaryMetricId = 'mixed' | 'han' | 'latinWords' | 'charsNoSpace';

export interface CountSettings {
  /** Which number the headline shows. */
  primaryMetric: PrimaryMetricId;
  countDigitRuns: boolean;
  countPunctuation: boolean;
}

export const PRIMARY_METRICS: readonly PrimaryMetricId[] = [
  'mixed',
  'han',
  'latinWords',
  'charsNoSpace',
];

export const DEFAULT_COUNT_SETTINGS: CountSettings = {
  primaryMetric: 'mixed',
  countDigitRuns: true,
  countPunctuation: false,
};

/** Turns untrusted input (e.g. a value read back from storage) into valid settings. */
export function normalizeCountSettings(value: unknown): CountSettings {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_COUNT_SETTINGS };
  const candidate = value as Record<string, unknown>;
  const metric = candidate['primaryMetric'];
  return {
    primaryMetric: PRIMARY_METRICS.includes(metric as PrimaryMetricId)
      ? (metric as PrimaryMetricId)
      : DEFAULT_COUNT_SETTINGS.primaryMetric,
    countDigitRuns:
      typeof candidate['countDigitRuns'] === 'boolean'
        ? candidate['countDigitRuns']
        : DEFAULT_COUNT_SETTINGS.countDigitRuns,
    countPunctuation:
      typeof candidate['countPunctuation'] === 'boolean'
        ? candidate['countPunctuation']
        : DEFAULT_COUNT_SETTINGS.countPunctuation,
  };
}

export interface TextStats {
  primary: number;
  primaryMetric: PrimaryMetricId;
  mixed: number;
  han: number;
  kana: number;
  latinWords: number;
  digitRuns: number;
  otherWords: number;
  punctuation: number;
  graphemes: number;
  whitespace: number;
  graphemesNoWhitespace: number;
  utf16Length: number;
  codePoints: number;
  lines: number;
  paragraphs: number;
}

/**
 * Every pattern needs the `u` flag. Without it `\p{...}` is not a property escape at all —
 * it degrades into the literal text `p{...}`, which matches nothing and raises no error, so
 * every non-ASCII count silently becomes zero.
 */
// A run can swallow line breaks after a non-breaking or ideographic space.
const WHITESPACE_AT = /\p{White_Space}/yu;
const PUNCTUATION_AT = /\p{P}/yu;
const HAN_RUN = /\p{Script=Han}+/yu;
const KANA_RUN = /[\p{Script=Hiragana}\p{Script=Katakana}\u30FC\u309D\u309E\u30FD\u30FE]+/yu;
const LATIN_WORD = /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['\u2019\u2010-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/yu;
const DIGIT_RUN = /\p{Nd}+(?:[.,]\p{Nd}+)*/yu;
const EMOJI_SEQUENCE = /[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F/gu;
const OTHER_WORD_RUN = /(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}\u30FC\u309D\u309E\u30FD\u30FE])[\p{L}\p{Nl}]\p{M}*)+/yu;
const ANY_PUNCTUATION = /\p{P}/u;

/**
 * ASCII fast path, derived from `\p{P}` at load rather than hand-written: the naive
 * "0x21–0x2F is punctuation" range is wrong, because `$`, `+ < = > | ~` and `` ^ ` `` are
 * symbols. Deriving it keeps the fast path and the Unicode path from ever disagreeing.
 */
const ASCII_PUNCTUATION: Uint8Array = (() => {
  const table = new Uint8Array(0x80);
  for (let code = 0x21; code <= 0x7e; code++) {
    if (ANY_PUNCTUATION.test(String.fromCharCode(code))) table[code] = 1;
  }
  return table;
})();

function matchEnd(pattern: RegExp, text: string, index: number): number {
  pattern.lastIndex = index;
  const match = pattern.exec(text);
  return match === null ? -1 : index + match[0].length;
}

function countCodePointsInRange(text: string, start: number, end: number): number {
  let count = 0;
  for (let i = start; i < end; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < end) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
    }
    count++;
  }
  return count;
}

function advanceCodePoint(text: string, index: number): number {
  const unit = text.charCodeAt(index);
  if (unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length) {
    const next = text.charCodeAt(index + 1);
    if (next >= 0xdc00 && next <= 0xdfff) return index + 2;
  }
  return index + 1;
}

/** ASCII-only words are resolved without touching a RegExp; only a joiner or a non-ASCII
 * letter can extend the run past it. */
function scanLatinWord(text: string, start: number): number {
  const length = text.length;
  let i = start;
  while (i < length) {
    const unit = text.charCodeAt(i);
    if ((unit >= 0x41 && unit <= 0x5a) || (unit >= 0x61 && unit <= 0x7a)) {
      i++;
      continue;
    }
    break;
  }
  const next = i < length ? text.charCodeAt(i) : -1;
  const mightExtend =
    next === 0x27 || next === 0x2d || next === 0x2019 || next === 0x2010 || next >= 0x80;
  if (!mightExtend) return i;
  const end = matchEnd(LATIN_WORD, text, start);
  return end > i ? end : i;
}

export function analyzeText(input: string, settings: CountSettings): TextStats {
  // A keycap can end a digit run (321️⃣), and ‼️ starts with punctuation. Treat these
  // sequences as symbols for word classification only. All lengths use the original input.
  const text = /[\uFE0F\u20E3]/.test(input) ? input.replace(EMOJI_SEQUENCE, '\uFFFC') : input;
  const length = text.length;

  let han = 0;
  let kana = 0;
  let latinWords = 0;
  let digitRuns = 0;
  let otherWords = 0;
  let punctuation = 0;
  let lineBreaks = 0;
  let paragraphs = 0;
  let lineHasContent = false;

  let i = 0;
  while (i < length) {
    const unit = text.charCodeAt(i);

    if (unit < 0x80) {
      if ((unit >= 0x41 && unit <= 0x5a) || (unit >= 0x61 && unit <= 0x7a)) {
        i = scanLatinWord(text, i);
        latinWords++;
        lineHasContent = true;
        continue;
      }
      if (unit >= 0x30 && unit <= 0x39) {
        i = matchEnd(DIGIT_RUN, text, i);
        digitRuns++;
        lineHasContent = true;
        continue;
      }
      if (unit === 0x20 || (unit >= 0x09 && unit <= 0x0d)) {
        if (unit === 0x0d || unit === 0x0a) {
          lineBreaks++;
          i += unit === 0x0d && text.charCodeAt(i + 1) === 0x0a ? 2 : 1;
          if (lineHasContent) paragraphs++;
          lineHasContent = false;
          continue;
        }
        i += 1;
        continue;
      }
      if (ASCII_PUNCTUATION[unit] === 1) punctuation++;
      lineHasContent = true;
      i += 1;
      continue;
    }

    let end = matchEnd(WHITESPACE_AT, text, i);
    if (end !== -1) {
      if (unit === 0x2028 || unit === 0x2029) {
        lineBreaks++;
        if (lineHasContent) paragraphs++;
        lineHasContent = false;
      }
      i = end;
      continue;
    }

    lineHasContent = true;
    end = matchEnd(HAN_RUN, text, i);
    if (end !== -1) {
      han += countCodePointsInRange(text, i, end);
      i = end;
      continue;
    }

    end = matchEnd(KANA_RUN, text, i);
    if (end !== -1) {
      kana += countCodePointsInRange(text, i, end);
      i = end;
      continue;
    }

    end = matchEnd(LATIN_WORD, text, i);
    if (end !== -1) {
      latinWords++;
      i = end;
      continue;
    }

    end = matchEnd(DIGIT_RUN, text, i);
    if (end !== -1) {
      digitRuns++;
      i = end;
      continue;
    }

    PUNCTUATION_AT.lastIndex = i;
    if (PUNCTUATION_AT.test(text)) {
      punctuation++;
      i = PUNCTUATION_AT.lastIndex;
      continue;
    }

    end = matchEnd(OTHER_WORD_RUN, text, i);
    if (end !== -1) {
      otherWords++;
      i = end;
      continue;
    }

    // Emoji, symbols and unassigned code points: counted as characters, but not as words.
    i = advanceCodePoint(text, i);
  }

  if (lineHasContent) paragraphs++;

  const graphemeCounts = countGraphemesAndWhitespace(input);
  const graphemesNoWhitespace = graphemeCounts.graphemes - graphemeCounts.whitespace;
  return applyCountSettings({
    han,
    kana,
    latinWords,
    digitRuns,
    otherWords,
    punctuation,
    graphemes: graphemeCounts.graphemes,
    whitespace: graphemeCounts.whitespace,
    graphemesNoWhitespace,
    utf16Length: input.length,
    codePoints: codePointLength(input),
    lines: length === 0 ? 0 : lineBreaks + 1,
    paragraphs,
  }, settings);
}

// All four rules depend on the same scan, even if the rule changed mid-flight.
export function applyCountSettings(
  counts: Omit<TextStats, 'primary' | 'primaryMetric' | 'mixed'>,
  settings: CountSettings,
): TextStats {
  const { han, kana, latinWords, otherWords, digitRuns, punctuation, graphemesNoWhitespace } = counts;
  const mixed = han + kana + latinWords + otherWords +
    (settings.countDigitRuns ? digitRuns : 0) + (settings.countPunctuation ? punctuation : 0);
  const primaryMetric = settings.primaryMetric;
  const primary = { mixed, han, latinWords, charsNoSpace: graphemesNoWhitespace }[primaryMetric];
  return { ...counts, primaryMetric, primary, mixed };
}

export const EMPTY_STATS: TextStats = {
  primary: 0,
  primaryMetric: 'mixed',
  mixed: 0,
  han: 0,
  kana: 0,
  latinWords: 0,
  digitRuns: 0,
  otherWords: 0,
  punctuation: 0,
  graphemes: 0,
  whitespace: 0,
  graphemesNoWhitespace: 0,
  utf16Length: 0,
  codePoints: 0,
  lines: 0,
  paragraphs: 0,
};
