/**
 * Sets a product name as a poster: breaks it into lines, then says how large each
 * line can be to fill its column. Works for any name a merchant types.
 *
 * Widths are League Gothic capitals in em, measured from the font file. The font
 * only covers Latin letters, so other scripts get a cautious estimate instead.
 */
// prettier-ignore
const WIDTHS: Record<string, number> = {
  '0': 0.354, '1': 0.24, '2': 0.363, '3': 0.352, '4': 0.351, '5': 0.342, '6': 0.342, '7': 0.307, '8': 0.34, '9': 0.342,
  A: 0.389, B: 0.364, C: 0.358, D: 0.372, E: 0.327, F: 0.301, G: 0.363, H: 0.38, I: 0.188, J: 0.212, K: 0.375, L: 0.295,
  M: 0.484, N: 0.395, O: 0.358, P: 0.352, Q: 0.358, R: 0.357, S: 0.338, T: 0.332, U: 0.368, V: 0.362, W: 0.512, X: 0.374,
  Y: 0.358, Z: 0.316, ' ': 0.154, '-': 0.217, '&': 0.423, "'": 0.151, '(': 0.274, ')': 0.274, '.': 0.157, ',': 0.151,
  '/': 0.352, '+': 0.518,
};

const LATIN = /^[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]*$/u;
const EMOJI = /\p{Extended_Pictographic}/u;
/** Scripts written without spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

function charWidth(char: string): number {
  // Accents, joiners and emoji variation marks take no room of their own.
  if (/[\p{M}\p{Cf}]/u.test(char)) return 0;
  const upper = char.toUpperCase();
  const plain = upper.normalize('NFD')[0] ?? upper;
  if (WIDTHS[plain] !== undefined) return WIDTHS[plain];
  if (EMOJI.test(char)) return 1.4;
  return (char.codePointAt(0) ?? 0) >= 0x2e80 ? 1.04 : 0.8;
}

const widthOf = (text: string) => [...text].reduce((sum, char) => sum + charWidth(char), 0);

/** Line height that keeps lines apart. Plain capitals can sit almost touching;
 *  accents and other scripts reach higher and lower. */
function leadingOf(text: string): number {
  if (!LATIN.test(text) || EMOJI.test(text)) return 1.25;
  return /\p{M}/u.test(text.normalize('NFD')) ? 1 : 0.8;
}

/** The name in pieces that may start a new line. Each keeps its trailing space. */
function piecesOf(name: string): string[] {
  const words = name.trim().replace(/\s+/g, ' ').match(/\S+ ?/g) ?? [''];
  return words.flatMap((word) => {
    if (!UNSPACED.test(word)) return [word];
    const parts = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(word.trim())];
    return parts.map((part, i) => part.segment + (i === parts.length - 1 && word.endsWith(' ') ? ' ' : ''));
  });
}

export interface PosterLine {
  text: string;
  /** Line width in em, so font size = column width / em. */
  em: number;
  /** Line height that suits this line's letters. */
  leading: number;
}

const toLine = (text: string): PosterLine => ({
  text,
  em: Math.max(widthOf(text), 0.3),
  leading: leadingOf(text),
});

/** Fills lines up to `limit` em wide. */
function fill(pieces: string[], limit: number): PosterLine[] {
  const lines: string[] = [];
  let line = '';
  for (const piece of pieces) {
    if (line && widthOf((line + piece).trimEnd()) > limit) {
      lines.push(line);
      line = '';
    }
    line += piece;
  }
  return [...lines, line].map((text) => toLine(text.trimEnd()));
}

/** Splits into at most `count` lines, as even in width as the words allow. */
function split(pieces: string[], count: number): PosterLine[] {
  let limit = Math.max(widthOf(pieces.join('')) / count, 0.1);
  let lines = fill(pieces, limit);
  while (lines.length > count) {
    limit *= 1.02;
    lines = fill(pieces, limit);
  }
  return lines;
}

/**
 * Splits a name into as many lines as still fit a block `maxHeight` columns tall:
 * more lines means larger letters.
 */
export function posterLines(name: string, maxHeight = 0.95): PosterLine[] {
  const pieces = piecesOf(name);
  let best = split(pieces, 1);
  for (let count = 2; count <= Math.min(pieces.length, 6); count++) {
    const lines = split(pieces, count);
    const height = lines.reduce((sum, line) => sum + line.leading / Math.max(line.em, 1.5), 0);
    if (height > maxHeight) break;
    best = lines;
  }
  return best;
}

/**
 * Sizes a name that wraps by itself, as on the product page: no word is wider than
 * the column, and a long name shrinks so the price and buttons stay near the top.
 */
export function titleFit(name: string): { em: number; leading: number } {
  const leading = Math.max(leadingOf(name), 0.82);
  const longest = Math.max(...piecesOf(name).map((piece) => widthOf(piece.trimEnd())));
  return { em: Math.max(1, longest, Math.sqrt((widthOf(name) * leading) / 0.62)), leading };
}
