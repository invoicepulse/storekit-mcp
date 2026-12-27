#!/usr/bin/env node
/**
 * Post-build stylesheet assertions. Run after `astro build`.
 *
 * Proves two properties of dist/ that every other gate is blind to, because
 * markup-equivalence baselines never look at compiled CSS and a build that
 * violates both still exits 0:
 *
 *  1. Design scoping: each design has its own stylesheet, holding its own
 *     utilities and no other design's. This is what the generated `@source not`
 *     exclusions and `source(none)` scoping exist to guarantee; break either and
 *     every stylesheet silently bloats with designs the shopper is not looking at.
 *     Found the hard way: Tailwind's default project-wide scan was re-acquiring the
 *     default design's classes from the rendered HTML in test/baselines/*.txt.
 *
 *  2. Admin isolation: the Admin entry keeps its own stable palette and carries no
 *     design's utilities and no design's paper colour. Admin must stay readable
 *     whatever the merchant picks (a dark design once restyled authenticated Admin
 *     to ~1.1:1).
 *
 * Sentinels are DERIVED, not hardcoded: for each design, the class names that
 * appear in its templates and nowhere else (not in core, not in a sibling).
 * Derivation keeps the check honest for a store's own design, which this project
 * cannot know a sentinel for.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { THEMES_DIR, discoverThemeIds } from './themes.mjs';

const root = process.cwd();

// ---------------------------------------------------------------------------
// Collect class names per source area.

const CLASS_ATTR = /class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\})/g;
// A candidate must be a plain, unconditional utility literal — no template
// interpolation fragments, no quotes from ternaries.
const PLAIN_CLASS = /^[a-z][a-zA-Z0-9:/\[\]().,%_'-]*$/;

/** Every file under dir, except inside `skip`. */
function* filesUnder(dir, skip) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (path === skip) continue;
    if (entry.isDirectory()) yield* filesUnder(path, skip);
    else yield path;
  }
}

/**
 * Classes only this design uses. Tailwind's scanner reads WHOLE files, not just
 * class attributes, so a token counts as unique only if it appears nowhere else in
 * src/ in any form. Otherwise the compiled output legitimately contains it in every
 * stylesheet and the check cries wolf.
 */
function uniqueTo(id) {
  const own = resolve(root, THEMES_DIR, id);
  const classes = new Set();
  for (const file of filesUnder(own)) {
    if (!/\.(astro|ts|tsx)$/.test(file)) continue;
    for (const match of readFileSync(file, 'utf8').matchAll(CLASS_ATTR)) {
      for (const token of (match[1] ?? match[2] ?? '').split(/\s+/)) {
        if (token && PLAIN_CLASS.test(token) && !token.includes('$')) classes.add(token);
      }
    }
  }
  let elsewhere = '';
  for (const file of filesUnder(resolve(root, 'src'), own)) {
    if (/\.(astro|ts|tsx|css|mjs|js|svg|json)$/.test(file)) elsewhere += `${readFileSync(file, 'utf8')}\n`;
  }
  return [...classes].filter((c) => !elsewhere.includes(c));
}

/** Whether a stylesheet has a rule for this class. Matched as a whole selector:
 *  `ring-inset` is also part of Tailwind's own `--tw-ring-inset`, which is in every
 *  stylesheet. */
function hasClass(body, name) {
  const selector = `.${name.replace(/[^a-zA-Z0-9-]/g, (ch) => `\\${ch}`)}`;
  for (let at = body.indexOf(selector); at !== -1; at = body.indexOf(selector, at + 1)) {
    if (!/[\w\\-]/.test(body[at + selector.length] ?? '')) return true;
  }
  return false;
}

const paperOf = (css) => css.match(/--color-paper:\s*([^;]+);/)?.[1].trim();

// ---------------------------------------------------------------------------
// Read the built stylesheets.

const css = new Map();
for (const file of filesUnder(resolve(root, 'dist'))) {
  if (file.endsWith('.css')) css.set(relative(root, file), readFileSync(file, 'utf8'));
}
if (css.size === 0) {
  console.error('check-built-css: dist/ has no stylesheets. Run `astro build` first.');
  process.exit(1);
}

const failures = [];

// Classify each stylesheet by its ENTRY MARKER, never by the content under test: a
// leak would otherwise make the Admin sheet look like a storefront one and dodge
// the isolation check. The entries emit the markers themselves.
const entries = new Map();
for (const [file, body] of css) {
  const markers = [...new Set([...body.matchAll(/--minshop-css-entry:\s*([a-z0-9-]+)/g)].map((m) => m[1]))];
  if (markers.length > 1) {
    failures.push(`${file}: merges several entries (${markers.join(', ')}), so none of them is isolated.`);
  }
  // No marker = a component-scoped chunk; it still must not carry a design's classes.
  if (markers.length === 1) entries.set(markers[0], [...(entries.get(markers[0]) ?? []), file]);
}

const ids = discoverThemeIds(root);
const adminFiles = entries.get('admin') ?? [];
if (adminFiles.length === 0) {
  failures.push('no built stylesheet carries the Admin entry marker: admin.css lost it, or the entry was dropped.');
}

let sentinels = 0;
for (const id of ids) {
  const own = entries.get(`storefront-${id}`) ?? [];
  if (own.length !== 1) {
    failures.push(`design "${id}": expected exactly 1 built stylesheet, found ${own.length}.`);
    continue;
  }

  const candidates = uniqueTo(id);
  if (candidates.length === 0) {
    // No silent caps: a design whose every class overlaps its siblings cannot be
    // checked this way, and pretending otherwise would report coverage that does
    // not exist.
    console.log(`check-built-css: NOTE design "${id}" has no unique class; its scoping is not verifiable.`);
    continue;
  }
  const present = candidates.filter((c) => hasClass(css.get(own[0]), c));
  sentinels += present.length;
  if (present.length === 0) {
    failures.push(`design "${id}": none of its ${candidates.length} unique utilities are in ${own[0]}, so its templates are not being scanned.`);
  }
  for (const [file, body] of css) {
    if (file === own[0]) continue;
    const leaked = present.filter((c) => hasClass(body, c));
    if (leaked.length > 0) {
      failures.push(`design "${id}": ${leaked.length} of its utilities leaked into ${file} (${leaked.slice(0, 3).join(', ')}).`);
    }
  }
}

// Admin keeps its own paper and takes no design's.
const adminPaper = paperOf(readFileSync(resolve(root, 'src/styles/admin.css'), 'utf8'));
if (!adminPaper) failures.push('src/styles/admin.css declares no --color-paper.');
for (const file of adminFiles) {
  const body = css.get(file);
  if (adminPaper && !body.includes(`--color-paper:${adminPaper}`)) {
    failures.push(`${file}: Admin lost its own paper (${adminPaper}).`);
  }
  for (const id of ids) {
    const paper = paperOf(readFileSync(resolve(root, THEMES_DIR, id, 'tokens.css'), 'utf8'));
    if (paper && paper !== adminPaper && body.includes(`--color-paper:${paper}`)) {
      failures.push(`${file}: carries the paper of design "${id}" (${paper}), so the design reached Admin.`);
    }
  }
}

if (failures.length > 0) {
  console.error('check-built-css: FAILED\n');
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(
  `check-built-css: ok. ${ids.length} designs each in their own stylesheet (${sentinels} unique utilities checked), Admin isolated, ${css.size} stylesheets in all.`,
);
