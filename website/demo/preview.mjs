const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

function slugSegment(design) {
  const raw =
    design && design.slug != null ? String(design.slug) : String((design && design.id) || '');
  return encodeURIComponent(raw);
}

function demoHref(design) {
  return `/demo/${slugSegment(design)}/`;
}

function shopHref(design) {
  return `/demo/${slugSegment(design)}/shop/`;
}

function useHref(design) {
  return `/?template=${slugSegment(design)}#setup`;
}

const ICONS = {
  arrowLeft:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  monitor:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/></svg>',
  phone:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  external:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
};

function head({ title, description }) {
  return `<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="icon" href="/assets/shop.svg" type="image/svg+xml">
    <link rel="stylesheet" href="/demo/preview.css">
    <script defer src="/demo/preview.js"></script>
  </head>`;
}

function normalizeList(designs) {
  return Array.isArray(designs) ? designs.filter(Boolean) : [];
}

function cardMarkup(design, index) {
  const name = String(design.name || design.id || design.slug || 'Template');
  const brand = String(design.brand || '').trim();
  const tagline = String(design.tagline || '').trim();
  const description = String(design.description || '').trim();
  const slugText = String(design.slug || design.id || '');
  const demo = esc(demoHref(design));
  const use = esc(useHref(design));
  const cover = esc(design.cover);
  const searchBlob = esc(
    [name, brand, tagline, description, slugText].filter(Boolean).join(' ').toLowerCase(),
  );
  const mediaAlt = brand
    ? `${brand} storefront in the ${name} design`
    : `${name} storefront preview`;
  const loading = index < 4 ? 'eager' : 'lazy';
  const media = cover
    ? `<img src="${cover}" alt="${esc(mediaAlt)}" loading="${loading}" decoding="async">`
    : '';
  const descBlock = description ? `\n      <p class="card-desc">${esc(description)}</p>` : '';
  const brandBlock = brand
    ? `<span class="card-brand">${esc(brand)}</span><span class="card-meta-sep" aria-hidden="true">·</span>`
    : '';

  return `<li class="card" data-card data-search="${searchBlob}">
    <div class="card-frame">
      <a class="card-media" href="${demo}" data-brand="${esc(brand || name)}" aria-label="View live demo of ${esc(name)}">
        <span class="media-bar" aria-hidden="true"><span class="dots"></span><span class="media-address">${esc(slugText)}</span></span>
        <span class="media-shot">${media}</span>
        <span class="media-cta" aria-hidden="true">Open preview <span aria-hidden="true">↗</span></span>
      </a>
    </div>
    <div class="card-body">
      <p class="card-meta">${brandBlock}<span class="card-theme-label">Demo shop</span></p>
      <h2 class="card-title"><a href="${demo}">${esc(name)}</a></h2>
      ${descBlock}
      <div class="card-actions">
        <a class="button button-primary" href="${demo}">View live demo</a>
        <a class="button" href="${use}">Use this template</a>
      </div>
    </div>
  </li>`;
}

export function gallery(designs) {
  const list = normalizeList(designs);
  const count = list.length;
  const cards = list.map(cardMarkup).join('\n');
  const noun = count === 1 ? 'template' : 'templates';

  return `<!doctype html>
<html lang="en">
  ${head({
    title: 'Storefront templates and live demos — StoreKit MCP',
    description: `Explore ${count} storefront templates with live interactive previews on desktop and phone. Pick a design and start your store setup.`,
  })}
  <body class="gallery-page" data-page="gallery">
    <a class="skip" href="#templates">Skip to templates</a>
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="/"><img src="/assets/shop.svg" width="40" height="40" alt=""><span>StoreKit <em>MCP</em></span></a>
        <nav aria-label="Main">
          <a href="/demo/" aria-current="page">Live demos</a>
          <a href="/#workflow">How it works</a>
          <a href="/#setup">Get started</a>
        </nav>
        <a class="button header-cta" href="/#setup">Get started <span aria-hidden="true">→</span></a>
      </div>
    </header>
    <main id="main" class="gallery-main">
      <section class="gallery-hero" aria-labelledby="gallery-title">
        <p class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span>${count} interactive ${noun}</p>
        <h1 id="gallery-title">Pick a look for your <em>online store.</em></h1>
        <p class="lede">Explore a different shop in each template. Try it on desktop or phone, then take your favorite design into setup.</p>
      </section>
      <section id="templates" class="gallery-section" aria-label="Storefront templates">
        <div class="gallery-controls">
          <div class="search-wrap">
            ${ICONS.search}
            <label class="sr-only" for="template-search">Search templates</label>
            <input id="template-search" type="search" placeholder="Search templates or shops…" autocomplete="off" spellcheck="false">
            <kbd class="search-kbd" aria-hidden="true">/</kbd>
            <button type="button" class="search-clear" id="search-clear" aria-label="Clear search" hidden>&times;</button>
          </div>
          <p class="result-count" id="result-count" role="status" aria-live="polite">Showing all ${count} ${noun}</p>
        </div>
        <ul class="card-grid" id="card-grid" role="list">
${cards}
        </ul>
        <div class="empty-state" id="empty-state" hidden>
          <p class="empty-title">No templates match your search.</p>
          <p class="empty-text">Try a different style, shop type or template name.</p>
          <button type="button" class="button button-primary" id="reset-search">Show all templates</button>
        </div>
        <p class="gallery-note">Each demo has its own sample products and cart. Checkout runs in your browser and never takes payment.</p>
      </section>
    </main>
    <footer class="site-footer">
      <a class="brand brand-footer" href="/"><span>StoreKit <em>MCP</em></span></a>
      <p>Open-source online store, run by talking to your AI assistant.</p>
      <a class="footer-link" href="/">Back to home <span aria-hidden="true">→</span></a>
    </footer>
  </body>
</html>`;
}

export function preview(designs, design, routes) {
  const list = normalizeList(designs);
  const current = (design &&
    (list.find((d) => d.slug === design.slug && d.slug != null) ||
      list.find((d) => d.id === design.id && d.id != null))) ||
    design ||
    list[0] || { slug: 'default', name: 'Template', brand: '', tagline: '' };
  const name = String(current.name || current.id || current.slug || 'Template');
  const brand = String(current.brand || '').trim();
  const description = String(
    current.description || current.tagline || `${name} storefront live preview.`,
  );
  const shopBase = shopHref(current);
  const currentSlug = slugSegment(current);
  const use = esc(useHref(current));

  const options = list
    .map((item) => {
      const selected = slugSegment(item) === currentSlug ? ' selected' : '';
      const label = item.name;
      return `<option value="${esc(demoHref(item))}"${selected}>${esc(label)}</option>`;
    })
    .join('\n              ');

  return `<!doctype html>
<html lang="en">
  ${head({
    title: `${name} — Live storefront demo · StoreKit MCP`,
    description,
  })}
  <body class="preview-page" data-page="preview" data-slug="${esc(String(current.slug ?? current.id ?? ''))}" data-shop-base="${esc(shopBase)}">
    <a class="skip" href="#shop-frame">Skip to storefront preview</a>
    <header class="pv-toolbar">
      <div class="pv-left">
        <a class="pv-back" href="/demo/" title="Back to all templates">${ICONS.arrowLeft}<span>All templates</span></a>
        <span class="pv-divider" aria-hidden="true"></span>
        <h1 class="pv-title"><strong>${esc(name)}</strong>${brand ? `<span>${esc(brand)}</span>` : ''}</h1>
      </div>
      <div class="pv-controls">
        <label class="pv-switcher">
          <span class="sr-only">Switch template</span>
          <select id="template-switcher" aria-label="Switch template" title="Switch template">
              ${options}
          </select>
        </label>
        <div class="pv-viewport" role="group" aria-label="Preview viewport">
          <button type="button" data-viewport-btn="desktop" aria-label="Desktop preview" aria-pressed="true" title="Desktop view (press 1)">${ICONS.monitor}<span>Desktop</span></button>
          <button type="button" data-viewport-btn="phone" aria-label="Phone preview" aria-pressed="false" title="Phone view (press 2)">${ICONS.phone}<span>Phone</span></button>
        </div>
        <a class="pv-open" id="open-shop" href="${esc(shopBase)}" target="_blank" rel="noopener" title="Open storefront in a new tab" aria-label="Open storefront in a new tab">${ICONS.external}</a>
        <a class="pv-use" href="${use}">Use this template <span aria-hidden="true">→</span></a>
      </div>
    </header>
    <main class="pv-stage" id="main">
      <p class="sr-only" id="pv-status" role="status" aria-live="polite"></p>
      <div class="pv-device" id="pv-device" data-viewport="desktop">
        <div class="pv-bezel" aria-hidden="true"><span class="pv-speaker"></span></div>
        <div class="pv-screen">
          <iframe data-routes="${esc([...routes].join(' '))}" id="shop-frame" src="${esc(shopBase)}" title="${esc(name)} storefront live preview" loading="eager" referrerpolicy="same-origin"></iframe>

        </div>
      </div>
    </main>
  </body>
</html>`;
}
