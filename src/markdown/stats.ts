/**
 * Export statistical core pure function.
 * Only string parameters, no side effects.
 */

const HAN_RE = /\p{Script=Han}/gu;
const CJK_PUNCT_RE = /[\u3000-\u303F\uFF00-\uFFEF]/g;

/**
 * Number of words in the statistical text: per Han 1 Words, the rest of the text is divided by blanks.
 * CJK Points are counted; English points are not counted separately; no separation Markdown Syntax:.
 */
export function countWords(text: string): number {
  const hanCount = text.match(HAN_RE)?.length ?? 0;
  const nonHanText = text
    .replace(HAN_RE, '')
    .replace(CJK_PUNCT_RE, ' ');
  const wordCount = nonHanText.split(/\s+/).filter(Boolean).length;
  return hanCount + wordCount;
}

/**
 * Number of statistical lines: blank lines at the end trim Remove, empty rows included.
 */
export function countLines(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split('\n').length;
}
