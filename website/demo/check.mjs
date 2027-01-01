/**
 * Static build verifier for website/dist/demo (run after website:export).
 * Checks the exported gallery, preview wrappers and static shop snapshots only;
 * starts no servers and makes no network calls.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { slugify } from './fixtures.mjs';
import { DESIGNS } from '../../src/features/design/designs.ts';

const siteDir = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const demoDir = join(siteDir, 'demo');
const catalogsDir = resolve(fileURLToPath(new URL('./catalogs/', import.meta.url)));
const ORIGIN = 'https://demo.local';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SORTS = ['newest', 'price', 'name'].flatMap((s) =>
  ['asc', 'desc'].map((d) => `?sort=${s}&dir=${d}`),
);
const SHARED_DEMO_ASSETS = new Set(['/demo/shop.css', '/demo/shop.js']);
const FORBIDDEN_ENDPOINTS = /^\/(api|admin|cart|checkout|express|account|search)(\/|$)/;
const DEMO_ROOT_FILES = new Set([
  'index.html',
  'designs.json',
  'preview.css',
  'preview.js',
  'shop.css',
  'shop.js',
  'money.js',
]);
const SHOP_FORBIDDEN_TAGS = new Set([
  'base',
  'iframe',
  'object',
  'embed',
  'applet',
  'frame',
  'frameset',
]);
const URL_ATTRS = new Set(['href', 'src', 'poster', 'data']);

const errors = [];
const errSet = new Set();
function fail(file, msg) {
  const line = `${file}: ${msg}`;
  if (!errSet.has(line)) {
    errSet.add(line);
    errors.push(line);
  }
}
function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
const relLabel = (abs) => relative(siteDir, abs).split(sep).join('/');

function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}
function isDir(p) {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function walk(node, fn) {
  fn(node);
  for (const c of node.childNodes || []) walk(c, fn);
  if (node.content) walk(node.content, fn);
}
const attrs = (n) => Object.fromEntries((n.attrs || []).map((a) => [a.name, a.value]));

// Map an on-disk HTML file under website/dist to its public directory URL.
function publicPathFor(absFile) {
  const r = relative(siteDir, absFile).split(sep).join('/');
  return '/' + (r.endsWith('/index.html') ? r.slice(0, -'index.html'.length) : r);
}

// Resolve a local URL pathname to a real file inside website/dist (never outside).
function resolveLocalFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  const parts = [];
  for (const seg of decoded.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  const full = resolve(siteDir, ...parts);
  if (full !== siteDir && !full.startsWith(siteDir + sep)) return null;
  if (isFile(full)) return full;
  if (isDir(full) && isFile(join(full, 'index.html'))) return join(full, 'index.html');
  return null;
}

const docs = new Map();
function loadHtml(absFile) {
  if (docs.has(absFile)) return docs.get(absFile);
  if (!isFile(absFile)) return null;
  const html = readFileSync(absFile, 'utf8');
  const doc = parse(html);
  const ids = new Set();
  const nodes = [];
  walk(doc, (n) => {
    nodes.push(n);
    if (n.attrs) {
      const a = attrs(n);
      if (a.id) ids.add(a.id);
    }
  });
  const entry = {
    absFile,
    label: relLabel(absFile),
    url: publicPathFor(absFile),
    doc,
    ids,
    nodes,
    html,
  };
  docs.set(absFile, entry);
  return entry;
}

function isWebp(absFile) {
  try {
    const buf = readFileSync(absFile);
    return (
      buf.length > 20 &&
      buf.toString('latin1', 0, 4) === 'RIFF' &&
      buf.toString('latin1', 8, 12) === 'WEBP'
    );
  } catch {
    return false;
  }
}

function collectHtmlFiles(dir) {
  const out = [];
  if (!isDir(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (isDir(p)) out.push(...collectHtmlFiles(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function checkCssUrls(cssLabel, cssText, cssPublicUrl) {
  for (const m of cssText.matchAll(/url\(\s*([^)]+?)\s*\)/g)) {
    const u = m[1].replace(/^['"]|['"]$/g, '');
    if (!u || u.startsWith('data:')) continue;
    let url;
    try {
      url = new URL(u, ORIGIN + cssPublicUrl);
    } catch {
      fail(cssLabel, `invalid CSS url(${u})`);
      continue;
    }
    if (url.origin !== ORIGIN) {
      fail(cssLabel, `external CSS url(${u})`);
      continue;
    }
    if (!resolveLocalFile(url.pathname))
      fail(cssLabel, `unresolved CSS url(${u}) -> ${url.pathname}`);
  }
  for (const m of cssText.matchAll(/@import\s+(['"])(.*?)\1/g)) {
    fail(cssLabel, `@import is not allowed in demo CSS (${m[2]})`);
  }
}

// ---------- 1. designs.json and catalog expectations ----------
const designIds = new Set(DESIGNS.map((d) => d.id));
let designs = [];
try {
  designs = JSON.parse(readFileSync(join(demoDir, 'designs.json'), 'utf8'));
} catch (e) {
  fail('designs.json', `missing or invalid JSON: ${e.message}`);
}
if (!Array.isArray(designs) || designs.length === 0) {
  fail('designs.json', 'must be a non-empty array');
  designs = [];
}

const slugs = new Set();
const ids = new Set();
const bySlug = new Map();
const expectedRoutesBySlug = new Map();

for (const d of designs) {
  if (!d || typeof d !== 'object') {
    fail('designs.json', 'entry is not an object');
    continue;
  }
  const label = `designs.json[${d.slug || d.id || '?'}]`;
  if (typeof d.slug !== 'string' || !SLUG_RE.test(d.slug))
    fail(label, `invalid slug ${JSON.stringify(d.slug)}`);
  else if (slugs.has(d.slug)) fail(label, `duplicate slug "${d.slug}"`);
  slugs.add(d.slug);
  if (typeof d.id !== 'string' || !ID_RE.test(d.id))
    fail(label, `invalid id ${JSON.stringify(d.id)}`);
  else if (ids.has(d.id)) fail(label, `duplicate design id "${d.id}"`);
  ids.add(d.id);
  const canonical = DESIGNS.find((x) => x.id === d.id);
  if (!canonical) fail(label, `design id "${d.id}" is not in DESIGNS`);
  else if (d.name !== canonical.name)
    fail(
      label,
      `name "${d.name}" does not match DESIGNS name "${canonical.name}" for id "${d.id}"`,
    );
  for (const k of ['brand', 'tagline', 'description']) {
    if (typeof d[k] !== 'string' || !d[k].trim()) fail(label, `missing non-empty ${k}`);
  }
  if (typeof d.slug !== 'string' || !d.slug) continue;
  bySlug.set(d.slug, d);

  if (d.cover !== `/demo/covers/${d.slug}.webp`) {
    fail(label, `expected /demo/covers/${d.slug}.webp, got ${JSON.stringify(d.cover)}`);
  } else {
    const coverFile = resolveLocalFile(d.cover);
    if (!coverFile || !isWebp(coverFile))
      fail(label, `cover photo missing or not valid WebP: ${d.cover}`);
  }

  // Expected catalog, routes and product slugs from source fixture.
  let catalog = null;
  try {
    catalog = JSON.parse(readFileSync(join(catalogsDir, `${d.slug}.json`), 'utf8'));
  } catch (e) {
    fail(label, `missing catalog fixture catalogs/${d.slug}.json`);
  }
  const routes = new Set();
  expectedRoutesBySlug.set(d.slug, { routes, catalog, design: d });
  if (!catalog || !Array.isArray(catalog.products) || catalog.products.length === 0) {
    fail(label, `catalog fixture has no products`);
    continue;
  }
  const pKeys = catalog.products.map((p) => slugify(p.name));
  if (new Set(pKeys).size !== pKeys.length) fail(label, 'duplicate product slugs in catalog');
  const catKeys = [...new Set(catalog.products.map((p) => p.category))].map(slugify);
  if (new Set(catKeys).size !== catKeys.length) fail(label, 'duplicate category slugs in catalog');

  const basePaths = ['/products', ...catKeys.map((k) => '/categories/' + k)];
  const pages = [
    '/',
    ...basePaths.flatMap((p) => [p, ...SORTS.map((s) => p + s)]),
    ...pKeys.map((k) => '/products/' + k),
  ];
  for (const p of pages) {
    const u = new URL(p, ORIGIN);
    let tail = u.pathname === '/' ? '' : u.pathname.slice(1) + '/';
    if (u.search) {
      if (!SORTS.includes(u.search)) {
        fail(label, `unexpected sort query ${u.search}`);
        continue;
      }
      tail += `by-${u.searchParams.get('sort')}-${u.searchParams.get('dir')}/`;
    }
    routes.add(`/demo/${d.slug}/shop/${tail}`);
  }
}

for (const id of designIds) {
  if (!ids.has(id)) fail('designs.json', `missing design for canonical id "${id}"`);
}

// Top-level demo directory must contain only expected files and one folder per slug.
if (isDir(demoDir)) {
  for (const e of readdirSync(demoDir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!slugs.has(e.name) && e.name !== 'covers')
        fail(
          relLabel(join(demoDir, e.name)),
          'orphan directory in demo root not listed in designs.json',
        );
      if (e.name === 'covers') {
        for (const f of readdirSync(join(demoDir, 'covers'))) {
          const m = f.match(/^([a-z0-9-]+)\.webp$/);
          if (!m || !slugs.has(m[1]) || !isWebp(join(demoDir, 'covers', f))) {
            fail(`demo/covers/${f}`, 'orphan cover file or invalid WebP / unknown slug');
          }
        }
      }
    } else if (!DEMO_ROOT_FILES.has(e.name)) {
      fail(relLabel(join(demoDir, e.name)), 'unexpected file at demo root');
    }
  }
} else {
  fail('demo', 'website/dist/demo directory does not exist');
}

for (const asset of ['preview.css', 'preview.js', 'shop.css', 'shop.js', 'money.js']) {
  const p = join(demoDir, asset);
  if (!isFile(p) || statSync(p).size === 0) fail(`demo/${asset}`, 'missing or empty shared asset');
}
if (!isFile(join(siteDir, 'index.html')))
  fail('index.html', 'marketing homepage missing from website/dist (linked via /)');

// ---------- 2. Load every demo HTML page + homepage for cross-page fragments ----------
const htmlFiles = [...collectHtmlFiles(demoDir)];
if (isFile(join(siteDir, 'index.html'))) htmlFiles.push(join(siteDir, 'index.html'));
for (const f of htmlFiles) loadHtml(f);

const shopPageCountBySlug = new Map();
let checkedRefs = 0;

// ---------- 3. Per-page checks ----------
for (const page of docs.values()) {
  const { label, url, nodes, ids } = page;
  if (!url.startsWith('/demo/')) continue; // marketing homepage checked via inbound links & hooks below
  const guard = nodes.findIndex((n) =>
    n.tagName === 'style' && n.childNodes.some((child) => child.value?.includes('var(--demo-visible, hidden)')),
  );
  const stylesheet = nodes.findIndex((n) => n.tagName === 'link' && attrs(n).rel === 'stylesheet');
  if (guard < 0 || guard >= stylesheet) fail(label, 'missing visibility guard before demo CSS');
  const shopMatch = url.match(/^\/demo\/([^/]+)\/shop(?:\/|$)/);
  const isShop = Boolean(shopMatch);
  const shopSlug = shopMatch ? shopMatch[1] : null;
  const isGallery = url === '/demo/';
  const isPreview = !isShop && /^\/demo\/[^/]+\/$/.test(url);
  const shopCtx = shopSlug && expectedRoutesBySlug.get(shopSlug);

  if (isShop) {
    const root = '/demo/' + shopSlug + '/shop/';
    const sectionCount = (name) =>
      nodes.filter((n) => n.tagName && (attrs(n).class || '').split(/\s+/).includes(name)).length;
    if (url === root) {
      if (sectionCount('fh-panel') !== 5 || !sectionCount('fh-spot') || !sectionCount('fh-collections'))
        fail(label, 'expected new arrivals, four collections and a spotlight');
    } else if (url === root + 'products/' && sectionCount('fh-shelves')) {
      fail(label, 'Shop all must open the catalog');
    }
    const productURLs = new Set(
      shopCtx?.catalog?.products.map((p) => root + 'products/' + slugify(p.name) + '/'),
    );
    if (productURLs.has(url)) {
      const related = new Set(
        nodes
          .filter((n) => n.tagName === 'a')
          .map((n) => attrs(n).href)
          .filter((href) => href !== url && productURLs.has(href)),
      );
      if (sectionCount('product-disclosure') !== 2 || related.size < 2)
        fail(label, 'expected two product sections and at least two related items');
    }
    if (!slugs.has(shopSlug)) fail(label, `shop page belongs to unknown slug "${shopSlug}"`);
    shopPageCountBySlug.set(shopSlug, (shopPageCountBySlug.get(shopSlug) || 0) + 1);
  }

  // Common DOM-level rules.
  const seenDomIds = new Set();
  let demoDataNodes = [];
  let executableScripts = [];
  let cspNodes = [];
  let robotsNodes = [];
  let themeCssLinks = 0;

  for (const n of nodes) {
    if (!n.tagName) continue;
    const tag = n.tagName;
    const a = attrs(n);

    if (a.id) {
      if (seenDomIds.has(a.id)) fail(label, `duplicate DOM id "${a.id}"`);
      seenDomIds.add(a.id);
    }
    for (const k of Object.keys(a)) {
      if (/^on[a-z]/i.test(k)) fail(label, `inline event handler ${k} on <${tag}>`);
      if (k === 'formaction' || k === 'formmethod')
        fail(label, `${k} attribute on <${tag}> can submit outside demo`);
    }

    if (isShop && SHOP_FORBIDDEN_TAGS.has(tag))
      fail(label, `forbidden <${tag}> element on shop page`);
    if (tag === 'base') fail(label, `<base> tag is not allowed`);

    if (tag === 'meta') {
      const he = (a['http-equiv'] || '').toLowerCase();
      if (he === 'refresh') fail(label, 'meta refresh redirect is not allowed');
      if (he === 'content-security-policy') cspNodes.push(a);
      if ((a.name || '').toLowerCase() === 'robots') robotsNodes.push(a);
      if (isShop) {
        const ok =
          a.charset !== undefined ||
          ['viewport', 'description', 'robots'].includes(a.name) ||
          he === 'content-security-policy';
        if (!ok) fail(label, `unexpected <meta> on shop page: ${JSON.stringify(a)}`);
      }
    }

    if (tag === 'script') {
      if (a.type === 'application/json' && a.id === 'demo-data' && !a.src) {
        demoDataNodes.push(n);
      } else {
        executableScripts.push({
          a,
          text: (n.childNodes || []).map((c) => c.value || '').join(''),
        });
      }
    }

    if (tag === 'link') {
      if (isShop && a.rel !== 'stylesheet')
        fail(label, `shop <link> must be a stylesheet, got rel="${a.rel}"`);
    }

    if (tag === 'form' && url.startsWith('/demo/')) {
      if (a.action !== undefined) fail(label, `<form> still has action="${a.action}"`);
      if (a.method !== undefined) fail(label, `<form> still has method="${a.method}"`);
      if (a.target !== undefined) fail(label, `<form> has target="${a.target}"`);
      if (isShop && !['cart', 'express', 'search'].includes(a['data-demo-form'])) {
        fail(
          label,
          `<form> missing valid data-demo-form (got ${JSON.stringify(a['data-demo-form'])})`,
        );
      }
      if (!isShop) fail(label, `<form> is not allowed on non-shop demo pages`);
    }
    if (
      tag === 'a' &&
      a.target === '_blank' &&
      !String(a.rel || '')
        .split(/\s+/)
        .includes('noopener')
    ) {
      fail(label, `<a target="_blank"> missing rel="noopener"`);
    }

    // URL-bearing attributes.
    for (const [attrName, rawVal] of Object.entries(a)) {
      if (!URL_ATTRS.has(attrName) && attrName !== 'srcset') continue;
      const rawList =
        attrName === 'srcset'
          ? String(rawVal)
              .split(',')
              .map((s) => s.trim().split(/\s+/)[0])
              .filter(Boolean)
          : [String(rawVal)];
      for (const raw of rawList) {
        checkedRefs++;
        const v = raw.trim();
        if (!v) {
          fail(label, `empty ${attrName} on <${tag}>`);
          continue;
        }
        if (/^(javascript|vbscript):/i.test(v)) {
          fail(label, `script URL in ${attrName}: ${v}`);
          continue;
        }
        if (v.startsWith('data:')) {
          if (!(tag === 'img' && /^data:image\//i.test(v)))
            fail(label, `disallowed data: URL in ${attrName}`);
          continue;
        }
        if (v.startsWith('//') || /^https?:\/\//i.test(v)) {
          fail(label, `external URL in ${attrName} on <${tag}>: ${v}`);
          continue;
        }
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(v)) {
          fail(label, `non-local scheme in ${attrName}: ${v}`);
          continue;
        }

        // Pure fragment links.
        if (v.startsWith('#')) {
          let frag = v.slice(1);
          try {
            frag = decodeURIComponent(frag);
          } catch {}
          if (
            isShop &&
            ((v === '#cart' && a['data-demo-cart'] !== undefined) ||
              (v === '#search' && a['data-demo-search'] !== undefined))
          )
            continue;
          if (frag && !ids.has(frag)) fail(label, `broken in-page fragment ${v} on <${tag}>`);
          continue;
        }

        let u;
        try {
          u = new URL(v, ORIGIN + url);
        } catch {
          fail(label, `invalid URL ${v} in ${attrName}`);
          continue;
        }
        if (u.origin !== ORIGIN) {
          fail(label, `external URL in ${attrName}: ${v}`);
          continue;
        }

        if (isShop) {
          if (FORBIDDEN_ENDPOINTS.test(u.pathname))
            fail(label, `link/asset reaches live endpoint ${u.pathname}`);
          if (
            tag === 'a' &&
            u.pathname.startsWith('/demo/') &&
            !u.pathname.startsWith(`/demo/${shopSlug}/shop/`)
          ) {
            fail(label, `shop anchor escapes its static shop routes: ${v}`);
          }
          // Shop assets/links may only stay inside own shop tree, /_astro/, or the two shared shop assets.
          const inOwn = u.pathname.startsWith(`/demo/${shopSlug}/`);
          const inAstro = u.pathname.startsWith('/_astro/');
          const inShared = SHARED_DEMO_ASSETS.has(u.pathname);
          if (!inOwn && !inAstro && !inShared) {
            fail(label, `shop reference escapes shop isolation: ${v}`);
          }
          if (tag === 'a' && u.search)
            fail(label, `shop link has query string ${v} (only static routes allowed)`);
        }

        const targetFile = resolveLocalFile(u.pathname);
        if (!targetFile) {
          fail(label, `unresolved local ${attrName} on <${tag}>: ${v}`);
          continue;
        }
        if (u.searchParams.has('template')) {
          const t = u.searchParams.get('template');
          if (!slugs.has(t)) fail(label, `?template= value "${t}" is not a known demo slug`);
        }
        if (u.hash && !u.hash.startsWith('#!')) {
          const targetPage = targetFile.endsWith('.html') ? loadHtml(targetFile) : null;
          if (targetPage) {
            let frag = u.hash.slice(1);
            try {
              frag = decodeURIComponent(frag);
            } catch {}
            if (frag && !targetPage.ids.has(frag))
              fail(label, `broken cross-page fragment ${v} (no #${frag} in ${targetPage.label})`);
          }
        }
        if (tag === 'img' && u.pathname.endsWith('.webp') && !isWebp(targetFile)) {
          fail(label, `image is not a valid WebP file: ${v}`);
        }
      }
    }

    if (a.style) checkCssUrls(label, a.style, url);
    if (tag === 'style')
      checkCssUrls(label, (n.childNodes || []).map((c) => c.value || '').join(''), url);

    // Shop-specific image and stylesheet checks.
    if (isShop && tag === 'img') {
      if (a.alt === undefined) fail(label, `<img> missing alt attribute: ${a.src || ''}`);
      if (a.src && !a.src.startsWith(`/demo/${shopSlug}/photos/`))
        fail(label, `<img> src outside own photos folder: ${a.src}`);
    }
    if (
      isShop &&
      tag === 'link' &&
      a.rel === 'stylesheet' &&
      a.href &&
      a.href.startsWith('/_astro/')
    ) {
      const re = new RegExp(
        `^/_astro/${shopCtx ? escapeRegExp(shopCtx.design.id) : ''}\\.[^/]+\\.css$`,
      );
      if (!shopCtx || !re.test(a.href))
        fail(label, `stylesheet is not this design's CSS (${shopCtx?.design.id}): ${a.href}`);
      else themeCssLinks++;
    }
  }

  // Script rules.
  if (isShop) {
    if (demoDataNodes.length !== 1) {
      fail(label, `expected exactly 1 #demo-data JSON script, found ${demoDataNodes.length}`);
    } else {
      const n = demoDataNodes[0];
      if ('src' in attrs(n)) fail(label, `#demo-data must be inline JSON, not external src`);
      try {
        const data = JSON.parse((n.childNodes || []).map((c) => c.value || '').join(''));
        if (!data || data.slug !== shopSlug)
          fail(label, `#demo-data slug ${data && data.slug} != shop slug ${shopSlug}`);
        if (shopCtx && shopCtx.catalog) {
          if (data.currency !== shopCtx.design.currency) fail(label, 'mismatched currency');
          if (data.brand !== shopCtx.catalog.brand)
            fail(
              label,
              `#demo-data brand "${data.brand}" != catalog brand "${shopCtx.catalog.brand}"`,
            );
          const prods = Array.isArray(data.products) ? data.products : [];
          if (prods.length !== shopCtx.catalog.products.length)
            fail(
              label,
              `#demo-data has ${prods.length} products, expected ${shopCtx.catalog.products.length}`,
            );
          const pIds = new Set();
          const vIds = new Set();
          prods.forEach((p, i) => {
            const expected = shopCtx.catalog.products[i] || {};
            if (pIds.has(p.id)) fail(label, `duplicate product id ${p.id} in #demo-data`);
            pIds.add(p.id);
            if (p.name !== expected.name || p.price !== expected.price)
              fail(label, `product ${i} in #demo-data does not match catalog (${p.name})`);
            const expectedHref = `/demo/${shopSlug}/shop/products/${slugify(expected.name)}/`;
            const expectedImg = `/demo/${shopSlug}/photos/${i}.webp`;
            if (p.href !== expectedHref || !resolveLocalFile(p.href))
              fail(label, `product ${i} href invalid or page missing: ${p.href}`);
            if (p.image !== expectedImg || !isFile(resolveLocalFile(p.image) || ''))
              fail(label, `product ${i} image invalid or missing: ${p.image}`);
            for (const v of p.variants || []) {
              if (vIds.has(v.id)) fail(label, `duplicate variant id ${v.id} in #demo-data`);
              vIds.add(v.id);
            }
          });
        }
      } catch (e) {
        fail(label, `#demo-data JSON invalid: ${e.message}`);
      }
    }
    if (
      executableScripts.length !== 1 ||
      executableScripts[0].a.src !== '/demo/shop.js' ||
      executableScripts[0].a.type !== 'module' ||
      executableScripts[0].text.trim() !== ''
    ) {
      fail(
        label,
        `shop page may only load /demo/shop.js (no inline or other scripts); found ${JSON.stringify(executableScripts.map((s) => s.a))}`,
      );
    }
    if (cspNodes.length !== 1) {
      fail(label, `expected 1 Content-Security-Policy meta tag, found ${cspNodes.length}`);
    } else {
      const policy = cspNodes[0].content || '';
      for (const needle of ["default-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
        if (!policy.includes(needle)) fail(label, `CSP missing ${needle}`);
      }
    }
    if (!robotsNodes.some((r) => (r.content || '').toLowerCase().includes('noindex')))
      fail(label, 'missing robots noindex meta');
    if (themeCssLinks < 1)
      fail(label, 'shop page is missing its /_astro/<design-id>.*.css stylesheet');

    // Must not contain unrewritten upstream image paths.
    if (/\/images\/\d+\.webp/.test(page.html))
      fail(label, 'contains unrewritten upstream /images/<n>.webp reference');
  } else if (url.startsWith('/demo/')) {
    if (
      demoDataNodes.length !== 0 ||
      executableScripts.some((s) => s.a.src !== '/demo/preview.js' || s.text.trim() !== '')
    ) {
      fail(label, 'gallery/preview pages may only load /demo/preview.js and no inline scripts');
    }
  }

  // Gallery structure.
  if (isGallery) {
    const cards = nodes.filter(
      (n) => n.tagName === 'li' && n.attrs && attrs(n)['data-card'] !== undefined,
    );
    if (cards.length !== designs.length)
      fail(label, `gallery has ${cards.length} cards, expected ${designs.length}`);
    const cardSlugs = new Set();
    for (const card of cards) {
      const hrefs = [];
      walk(card, (n) => {
        if (n.tagName === 'a' && n.attrs) {
          const h = attrs(n).href || '';
          const m = h.match(/^\/demo\/([^/]+)\/$/);
          if (m) hrefs.push(m[1]);
        }
      });
      const unique = [...new Set(hrefs)];
      if (unique.length !== 1)
        fail(label, `gallery card should link to one shop root, got ${JSON.stringify(hrefs)}`);
      else cardSlugs.add(unique[0]);
      const imgs = [];
      walk(card, (n) => {
        if (n.tagName === 'img') imgs.push(attrs(n).src || '');
      });
      if (!imgs.length || imgs.some((src) => !src || !isFile(resolveLocalFile(src) || ''))) {
        fail(label, 'gallery card missing a resolvable cover <img>');
      }
    }
    for (const s of slugs)
      if (!cardSlugs.has(s)) fail(label, `gallery missing card for shop slug "${s}"`);
  }

  // Preview wrapper structure.
  if (isPreview) {
    const slug = url.split('/')[2];
    const d = bySlug.get(slug);
    if (!d) fail(label, `preview page for unknown slug "${slug}"`);
    const body = nodes.find((n) => n.tagName === 'body');
    const ba = body ? attrs(body) : {};
    if (
      ba['data-page'] !== 'preview' ||
      ba['data-slug'] !== slug ||
      ba['data-shop-base'] !== `/demo/${slug}/shop/`
    ) {
      fail(
        label,
        `preview body data attributes wrong: data-page=${ba['data-page']} data-slug=${ba['data-slug']} data-shop-base=${ba['data-shop-base']}`,
      );
    }
    const iframes = nodes.filter((n) => n.tagName === 'iframe');
    if (
      iframes.length !== 1 ||
      attrs(iframes[0]).src !== `/demo/${slug}/shop/` ||
      !(attrs(iframes[0]).title || '').trim()
    ) {
      fail(label, `preview must have exactly one titled iframe pointing at /demo/${slug}/shop/`);
    } else {
      const shopBase = `/demo/${slug}/shop/`;
      const rawRoutes = attrs(iframes[0])['data-routes'];
      if (typeof rawRoutes !== 'string') {
        fail(
          label,
          'preview iframe missing data-routes (preview.js requires iframe.dataset.routes)',
        );
      } else if (bySlug.has(slug)) {
        const allowed = new Set(rawRoutes.split(' '));
        const expected = new Set(
          [...expectedRoutesBySlug.get(slug).routes].map((u) => u.slice(shopBase.length)),
        );
        for (const r of allowed) {
          if (!expected.has(r)) fail(label, `iframe data-routes allows unbuilt route "${r}"`);
        }
        for (const r of expected) {
          if (!allowed.has(r)) fail(label, `iframe data-routes missing built route "${r}"`);
        }
      }
    }
    const options = nodes.filter((n) => n.tagName === 'option');
    const values = options.map((o) => attrs(o).value);
    if (new Set(values).size !== values.length)
      fail(label, 'duplicate values in template switcher');
    if (values.length !== designs.length)
      fail(label, `template switcher has ${values.length} options, expected ${designs.length}`);
    const selected = options.filter((o) => attrs(o).selected !== undefined);
    if (selected.length !== 1 || attrs(selected[0]).value !== `/demo/${slug}/`) {
      fail(label, `template switcher must select exactly /demo/${slug}/`);
    }
  }
}

// ---------- 4. Shop route completeness, photos and isolation on disk ----------
for (const [slug, ctx] of expectedRoutesBySlug) {
  const shopDir = join(demoDir, slug, 'shop');
  const actualFiles = collectHtmlFiles(shopDir);
  const actualUrls = new Set(actualFiles.map(publicPathFor));
  for (const expected of ctx.routes) {
    if (!actualUrls.has(expected))
      fail(`${slug}/shop`, `missing expected static route ${expected}`);
  }
  for (const actual of actualUrls) {
    if (!ctx.routes.has(actual))
      fail(
        actual.replace(/^\//, '') + 'index.html',
        `unexpected/orphan static shop route ${actual}`,
      );
  }
  shopPageCountBySlug.set(slug, actualFiles.length);

  // Preview wrapper exists and was parsed.
  const previewHtml = join(demoDir, slug, 'index.html');
  if (!isFile(previewHtml)) fail(`${slug}/index.html`, 'missing preview wrapper page');

  // Every catalog product photo exists, is WebP, and nothing extra hides in photos/.
  if (ctx.catalog && Array.isArray(ctx.catalog.products)) {
    const photoDir = join(demoDir, slug, 'photos');
    if (!isDir(photoDir)) {
      fail(`${slug}/photos`, 'missing photos directory');
    } else {
      const expectedPhotos = new Set(ctx.catalog.products.map((_, i) => `${i}.webp`));
      for (const f of readdirSync(photoDir)) {
        const p = join(photoDir, f);
        if (!expectedPhotos.has(f) || !isWebp(p))
          fail(`${slug}/photos/${f}`, 'unexpected or invalid photo file');
      }
      for (const f of expectedPhotos) {
        if (!isFile(join(photoDir, f))) fail(`${slug}/photos/${f}`, 'missing product photo');
      }
    }
  }
}

// ---------- 5. Marketing homepage hooks used by demo links ----------
const home = docs.get(join(siteDir, 'index.html'));
if (home) {
  for (const id of ['setup', 'workflow']) {
    if (!home.ids.has(id))
      fail(home.label, `marketing homepage missing #${id} targeted by gallery/preview links`);
  }
  const featured = home.nodes.filter((n) => n.tagName === 'a' && attrs(n).class === 'featured-shop');
  if (new Set(featured.map((n) => attrs(n).href)).size !== 5 || featured.length !== 5)
    fail(home.label, 'expected five distinct featured shops');
  if (!home.nodes.some((n) => n.tagName === 'a' && attrs(n).href?.endsWith('/CUSTOMIZING.md#adding-your-own-design')))
    fail(home.label, 'missing custom design guide');
  for (const link of featured) {
    const design = designs.find((d) => attrs(link).href === '/demo/' + d.slug + '/');
    const cover = link.childNodes.find((n) => n.tagName === 'img');
    if (!design || !cover || attrs(cover).src !== design.cover)
      fail(home.label, 'featured demo link and cover must match the same registered design');
  }
  const selectOptions = new Set(
    home.nodes.filter((n) => n.tagName === 'option').map((n) => attrs(n).value),
  );
  for (const d of designs) {
    if (d && d.id && !selectOptions.has(d.id))
      fail(home.label, `#setup design select missing design id "${d.id}"`);
  }
}

// ---------- 6. CSS asset URL resolution and runtime network isolation ----------
for (const dirRel of ['_astro', 'demo']) {
  const dir = join(siteDir, dirRel);
  if (!isDir(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.css')) continue;
    checkCssUrls(`${dirRel}/${f}`, readFileSync(join(dir, f), 'utf8'), `/${dirRel}/${f}`);
  }
}

const shopJsPath = join(demoDir, 'shop.js');
if (isFile(shopJsPath)) {
  const js = readFileSync(shopJsPath, 'utf8');
  if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon\s*\(|\bWebSocket\s*\(|\bEventSource\s*\(/.test(js)) {
    fail(
      'demo/shop.js',
      'browser shop runtime contains a network API (fetch/XHR/beacon/socket); demos must be offline from endpoints',
    );
  }
}
const previewJsPath = join(demoDir, 'preview.js');
if (
  isFile(previewJsPath) &&
  /\bfetch\s*\(|XMLHttpRequest|sendBeacon\s*\(/.test(readFileSync(previewJsPath, 'utf8'))
) {
  fail('demo/preview.js', 'preview runtime should not make network calls');
}

// ---------- Report ----------
const totalShopPages = [...shopPageCountBySlug.values()].reduce((a, b) => a + b, 0);
if (errors.length) {
  console.error(`Demo static check FAILED with ${errors.length} issue(s):`);
  for (const e of errors.slice(0, 200)) console.error(`  - ${e}`);
  if (errors.length > 200) console.error(`  ... and ${errors.length - 200} more`);
  process.exit(1);
}
console.log(
  `Demo static check OK: ${designs.length} designs, ${shopPageCountBySlug.size} shops, ${totalShopPages} shop pages, ${checkedRefs} local URL refs verified.`,
);
