import { describe, expect, it } from 'vitest';
import { posterLines, titleFit } from '../../src/themes/runway/poster';

const texts = (name: string) => posterLines(name).map((line) => line.text);

describe('Runway poster headlines', () => {
  it('breaks a name between words, and only there', () => {
    expect(texts('Heavyweight Hoodie')).toEqual(['Heavyweight', 'Hoodie']);
    const long = 'Satin Evening Gown with a Deliberately Long Product Name';
    expect(texts(long).join(' ')).toBe(long);
    expect(texts(long).length).toBeLessThanOrEqual(6);
  });

  it('keeps one word on one line, however long or short', () => {
    const [word] = posterLines('Donaudampfschifffahrtsgesellschaft');
    expect(texts('Donaudampfschifffahrtsgesellschaft')).toHaveLength(1);
    expect(word.em).toBeGreaterThan(8);
    expect(posterLines('X')[0].em).toBeGreaterThan(0.2);
    expect(texts('501')).toEqual(['501']);
  });

  it('breaks Japanese, which has no spaces, without losing a character', () => {
    const name = 'オーバーサイズリネンシャツワンピース';
    expect(texts(name).length).toBeGreaterThan(1);
    expect(texts(name).join('')).toBe(name);
    // The long-vowel mark belongs to the character before it.
    for (const line of texts(name)) expect(line).not.toMatch(/^ー/);
    expect(texts('オーバーサイズ リネンシャツ')).toEqual(['オーバーサイズ', 'リネンシャツ']);
  });

  it('leaves more room between lines for accents and other scripts', () => {
    const leading = (name: string) => posterLines(name)[0].leading;
    expect(leading('Écharpe')).toBeGreaterThan(leading('Scarf'));
    for (const name of ['فستان سهرة', 'リネン', 'Party 🎉']) expect(leading(name)).toBeGreaterThan(1);
  });

  it('shrinks a long product title but never below its longest word', () => {
    expect(titleFit('Hoodie').em).toBeLessThan(titleFit('Donaudampfschifffahrt').em);
    expect(titleFit('Tee').em).toBeLessThan(titleFit('Tee '.repeat(15)).em);
  });

  it('measures the capitals it draws, so ß and Polish or Turkish letters fit', () => {
    // ß is drawn as SS. Measured as one S, the line ran over and broke mid-word.
    expect(posterLines('Weiße')[0].em).toBeCloseTo(posterLines('WEISSE')[0].em);
    expect(posterLines('Łódź')[0].em).toBeCloseTo(posterLines('Lodz')[0].em);
    expect(posterLines('Şık')[0].em).toBeCloseTo(posterLines('Sik')[0].em);
  });

  it('copes with an empty or very long name', () => {
    expect(posterLines('  ')).toHaveLength(1);
    expect(texts('Tee '.repeat(200)).length).toBeLessThanOrEqual(6);
  });
});
