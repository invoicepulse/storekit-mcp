/**
 * Sets a product name as a poster: breaks it into lines, then says how large each
 * line can be to fill its column. Works for any name a merchant types.
 *
 * It runs on every uncached front page, so each word is measured once.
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
  // Letters that do not split into a plain letter and an accent.
  Ł: 0.295, Ø: 0.358, Đ: 0.39, Ð: 0.39, Þ: 0.352, Æ: 0.55, Œ: 0.55,
};

// Code point ranges rather than \p{Script=…} classes or Intl.Segmenter: those take
// tens of milliseconds to load on a cold start, where the free plan allows ten.
const within = (code: number, from: number, to: number) => code >= from && code <= to;
/** Combining accents, joiners and emoji variation marks. */
const isMark = (code: number) =>
  within(code, 0x300, 0x36f) || code === 0x200d || within(code, 0xfe00, 0xfe0f);
const isEmoji = (code: number) => within(code, 0x2600, 0x27bf) || within(code, 0x1f000, 0x1faff);
/** Latin letters, punctuation and currency signs: what League Gothic was drawn for. */
const isLatin = (code: number) =>
  code < 0x370 || within(code, 0x1e00, 0x1eff) || within(code, 0x2000, 0x214f);
/** Chinese and Japanese, written without spaces: a line may break at any character. */
const isUnspaced = (code: number) =>
  within(code, 0x3040, 0x30ff) || within(code, 0x3400, 0x9fff) || within(code, 0xf900, 0xfaff) || within(code, 0x20000, 0x3ffff);
/** …except before these, which never start a line. */
const NO_LINE_START = /^[ーァィゥェォッャュョヮぁぃぅぇぉっゃゅょゎ々ゝ、。，．・：；？！」』）】〉》〕]/;

const codesOf = (text: string) => Array.from(text, (char) => char.codePointAt(0) ?? 0);

function charWidth(char: string): number {
  const known = WIDTHS[char] ?? WIDTHS[char.normalize('NFD')[0]];
  if (known !== undefined) return known;
  const code = char.codePointAt(0) ?? 0;
  if (isMark(code)) return 0;
  if (isEmoji(code)) return 1.4;
  return code >= 0x2e80 ? 1.04 : 0.8;
}

/** Measured in capitals, which is how it is drawn: ß becomes SS, and wider. */
function widthOf(text: string): number {
  let width = 0;
  for (const char of text.toUpperCase()) width += charWidth(char);
  return width;
}

/** Line height that keeps lines apart. Plain capitals can sit almost touching;
 *  accents and other scripts reach higher and lower. */
export function leadingOf(text: string): number {
  if (codesOf(text).some((code) => !isLatin(code))) return 1.25;
  return /[\u0300-\u036f]/.test(text.normalize('NFD')) ? 1 : 0.8;
}

/** A part of the name that may start a new line. */
interface Piece {
  /** With its trailing space, when it has one. */
  text: string;
  /** Width without that space. */
  width: number;
  space: number;
}

function piecesOf(name: string): Piece[] {
  const words = name.trim().replace(/\s+/g, ' ').match(/\S+ ?/g) ?? [''];
  const texts = words.flatMap((word) => {
    // Short Chinese and Japanese words stay whole; only a long run has to be cut.
    const codes = codesOf(word);
    if (codes.length <= 9 || !codes.some(isUnspaced)) return [word];
    const parts: string[] = [];
    for (const char of word) {
      if (parts.length > 0 && (char === ' ' || NO_LINE_START.test(char))) parts[parts.length - 1] += char;
      else parts.push(char);
    }
    return parts;
  });
  return texts.map((text) => ({
    text,
    width: widthOf(text.trimEnd()),
    space: text.endsWith(' ') ? WIDTHS[' '] : 0,
  }));
}

/** Pieces side by side, without the space after the last one. */
const totalWidth = (pieces: Piece[]) =>
  pieces.reduce((sum, piece) => sum + piece.width + piece.space, 0) - (pieces.at(-1)?.space ?? 0);

export interface PosterLine {
  text: string;
  /** Line width in em, so font size = column width / em. */
  em: number;
  /** Line height that suits this line's letters. */
  leading: number;
}

/** Which piece each line starts with, when lines may be up to `limit` em wide. */
function lineStarts(pieces: Piece[], limit: number): number[] {
  const starts = [0];
  let width = 0;
  let gap = 0;
  pieces.forEach((piece, i) => {
    if (width > 0 && width + gap + piece.width > limit) {
      starts.push(i);
      width = 0;
      gap = 0;
    }
    width += gap + piece.width;
    gap = piece.space;
  });
  return starts;
}

/** Splits into at most `count` lines, as even in width as the words allow. */
function split(pieces: Piece[], count: number): PosterLine[] {
  let limit = Math.max(totalWidth(pieces) / count, 0.1);
  let starts = lineStarts(pieces, limit);
  while (starts.length > count) {
    limit *= 1.02;
    starts = lineStarts(pieces, limit);
  }
  return starts.map((start, i) => {
    const line = pieces.slice(start, starts[i + 1]);
    const text = line.map((piece) => piece.text).join('').trimEnd();
    return { text, em: Math.max(totalWidth(line), 0.3), leading: leadingOf(text) };
  });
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
  const pieces = piecesOf(name);
  const longest = Math.max(...pieces.map((piece) => piece.width));
  return { em: Math.max(1, longest, Math.sqrt((totalWidth(pieces) * leading) / 0.62)), leading };
}
