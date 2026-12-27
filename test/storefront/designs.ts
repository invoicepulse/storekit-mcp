import { DESIGNS } from '../../src/features/design/designs';

const templates = import.meta.glob('../../src/themes/*/*.astro', { eager: true, import: 'default' });

/** Every design's copy of one template, as rows for `describe.each`. A store can
 *  switch to any of them at any moment, so the contract holds for all or none. */
export const inEveryDesign = (name: string): Array<[id: string, template: unknown]> =>
  DESIGNS.map(({ id }) => [id, templates[`../../src/themes/${id}/${name}.astro`]]);
