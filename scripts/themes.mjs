/**
 * Which designs are on disk, and which one is the default.
 *
 * Imported by astro.config.mjs, the generated-CSS step, the boundary checker, and
 * deploy validation. A design is a folder in src/themes/ (in file names and code,
 * minshop's word "theme" stays).
 *
 * The design shoppers see is NOT decided here. A build carries all of them, and
 * the merchant's choice is read per request (src/features/design/active.ts). The
 * default applies until they choose, and whenever the saved choice is unknown.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const THEMES_DIR = 'src/themes';
export const CONFIG_FILE = 'theme.config.json';

/** Ids of the designs this project ships. A store's own design needs another name,
 *  or an update would have nowhere to put the shipped one. */
export const RESERVED_THEME_IDS = ['default', 'studio', 'market', 'corner', 'runway', 'lab', 'stillwell', 'tutti', 'pantry', 'bloom', 'terrain', 'paperhouse', 'gallery', 'singular'];

/** Lowercase, digits, single inner hyphens. Deliberately narrow: this becomes a
 *  directory name, an import specifier, and a configuration value. */
const THEME_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

export function isValidThemeId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 40 && THEME_ID.test(id);
}

/** Turn a free-form name into a usable id, or null when nothing survives. */
export function normalizeThemeId(name) {
  const slug = String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return isValidThemeId(slug) ? slug : null;
}

/** Every theme present in the tree, sorted. Discovery is dynamic so a generated
 *  store's own theme is covered without editing any list.
 *
 *  A DIRECTORY with an invalid name is an error, not something to skip: the
 *  developer who created src/themes/My-Theme was clearly adding a theme, and
 *  silently excluding it removes it from the boundary checker, the generated
 *  stylesheets, and the token tests at once — every guard reports green on a theme
 *  none of them saw. Dot-prefixed entries (editor and OS droppings) and plain
 *  files are still ignored; they are not attempts at a theme. */
export function discoverThemeIds(root = process.cwd()) {
  const dir = resolve(root, THEMES_DIR);
  if (!existsSync(dir)) return [];
  const ids = [];
  const invalid = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    if (!statSync(join(dir, name)).isDirectory()) continue;
    if (isValidThemeId(name)) ids.push(name);
    else invalid.push(name);
  }
  if (invalid.length > 0) {
    throw new Error(
      [
        `Invalid theme director${invalid.length === 1 ? 'y' : 'ies'} under ${THEMES_DIR}/: ${invalid.join(', ')}.`,
        'Theme ids use lowercase letters, digits, and single hyphens — at most 40 characters.',
        'Rename the directory (e.g. "My-Theme" → "my-theme") or move it out of the themes directory.',
      ].join('\n'),
    );
  }
  return ids.sort();
}

export function themePath(id, root = process.cwd()) {
  if (!isValidThemeId(id)) throw new Error(themeError(`"${id}" is not a valid theme id.`, root));
  // Resolved and re-checked rather than concatenated: an id that escaped the
  // parent would be a path-traversal bug in a build script.
  const dir = resolve(root, THEMES_DIR, id);
  const parent = resolve(root, THEMES_DIR);
  if (dir !== join(parent, id)) throw new Error(themeError(`"${id}" does not resolve inside ${THEMES_DIR}/.`, root));
  return dir;
}

function themeError(message, root) {
  // Discovery itself throws on misnamed theme directories. Here it is only
  // decorating another error, so fall back to an empty list rather than
  // letting the decoration mask the actual failure.
  let available;
  try {
    available = discoverThemeIds(root);
  } catch {
    available = [];
  }
  return [
    message,
    available.length > 0
      ? `Available themes: ${available.join(', ')}`
      : `No themes found under ${THEMES_DIR}/.`,
    `Set one in ${CONFIG_FILE} ({ "theme": "…" }).`,
  ].join('\n');
}

/**
 * The default design, from theme.config.json.
 *
 * Fails closed: the file must exist and name a valid, present design. There is no
 * invented fallback to `default`, because a store that made its own design the
 * default and then lost the file would quietly deploy ours in its place.
 */
export function resolveTheme(root = process.cwd()) {
  const file = resolve(root, CONFIG_FILE);
  if (!existsSync(file)) {
    throw new Error(themeError(`Missing ${CONFIG_FILE}.`, root));
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(themeError(`${CONFIG_FILE} is not valid JSON: ${error.message}`, root));
  }
  const id = typeof parsed?.theme === 'string' ? parsed.theme.trim() : '';
  if (!id) throw new Error(themeError(`${CONFIG_FILE} has no "theme" string.`, root));
  return validateTheme(id, CONFIG_FILE, root);
}

function validateTheme(id, source, root) {
  if (!isValidThemeId(id)) {
    throw new Error(themeError(`${source} names "${id}", which is not a valid theme id.`, root));
  }
  const dir = themePath(id, root);
  if (!existsSync(dir)) {
    throw new Error(themeError(`${source} names "${id}", which does not exist.`, root));
  }
  return { id, dir, source };
}
