(() => {
  'use strict';
  // Deferred scripts run after the render-blocking CSS has loaded or failed.
  if (!getComputedStyle(document.documentElement).getPropertyValue('--demo-visible')) {
    document.documentElement.style.setProperty(
      '--demo-message',
      '"Styles could not load. Refresh to retry."',
    );
  }

  const body = document.body;
  if (!body) return;

  function initGallery() {
    const input = document.getElementById('template-search');
    const clearButton = document.getElementById('search-clear');
    const resetButton = document.getElementById('reset-search');
    const countLabel = document.getElementById('result-count');
    const emptyState = document.getElementById('empty-state');
    const searchWrap = input ? input.closest('.search-wrap') : null;
    const cards = Array.from(document.querySelectorAll('[data-card]'));
    const total = cards.length;
    if (!input) return;

    const haystacks = cards.map((card) =>
      String(card.dataset.search || card.textContent || '').toLowerCase(),
    );

    cards.forEach((card) => {
      const img = card.querySelector('.media-shot img');
      const media = card.querySelector('.card-media');
      const shot = card.querySelector('.media-shot');
      if (!img || !media) return;
      if (shot) shot.dataset.fallback = media.dataset.brand || '';
      const markError = () => media.classList.add('image-error');
      img.addEventListener('error', markError);
      if (img.complete && img.naturalWidth === 0) markError();
    });

    function syncUrl(query) {
      if (!window.history || !/^https?:$/.test(window.location.protocol)) return;
      try {
        const url = new URL(window.location.href);
        if (query) url.searchParams.set('q', query);
        else url.searchParams.delete('q');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      } catch {
        // Ignore hosts that disallow replaceState.
      }
    }

    function applyFilter(updateUrl) {
      const raw = input.value.trim();
      const terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      cards.forEach((card, index) => {
        const match = terms.every((term) => haystacks[index].includes(term));
        card.hidden = !match;
        if (match) shown += 1;
      });

      if (searchWrap) searchWrap.classList.toggle('is-active', input.value.length > 0);
      if (clearButton) clearButton.hidden = input.value.length === 0;
      if (emptyState) emptyState.hidden = shown !== 0;
      if (countLabel) {
        countLabel.textContent =
          shown === total
            ? `Showing all ${total} ${total === 1 ? 'template' : 'templates'}`
            : `Showing ${shown} of ${total} templates`;
      }
      if (updateUrl) syncUrl(raw);
    }

    input.addEventListener('input', () => applyFilter(true));
    input.addEventListener('search', () => applyFilter(true));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (input.value) {
          input.value = '';
          applyFilter(true);
        } else {
          input.blur();
        }
      }
    });

    const clear = () => {
      input.value = '';
      applyFilter(true);
      input.focus();
    };
    if (clearButton) clearButton.addEventListener('click', clear);
    if (resetButton) resetButton.addEventListener('click', clear);

    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (target && target.isContentEditable)
      )
        return;
      event.preventDefault();
      input.focus();
      input.select();
    });

    try {
      const initialQuery = new URLSearchParams(window.location.search).get('q');
      if (initialQuery) input.value = initialQuery;
    } catch {
      // URLSearchParams unavailable or malformed query.
    }
    applyFilter(false);
  }

  function initPreview() {
    const iframe = document.getElementById('shop-frame');
    const device = document.getElementById('pv-device');
    const switcher = document.getElementById('template-switcher');
    const openLink = document.getElementById('open-shop');
    const status = document.getElementById('pv-status');
    const viewportButtons = document.querySelectorAll('[data-viewport-btn]');
    const shopBase = body.dataset.shopBase;
    const routes = new Set(iframe.dataset.routes.split(' '));

    // A shared URL may only request a page built for this particular shop.
    function syncFrame() {
      const path = iframe.contentWindow.location.pathname;
      if (!path.startsWith(shopBase)) return;
      const relative = path.slice(shopBase.length);
      if (!routes.has(relative)) return;
      // A frame navigation already creates a joint browser history entry.
      history.replaceState(null, '', location.pathname + (relative ? '#/' + relative : ''));
      openLink.href = location.href;
    }
    function followLink() {
      if (location.hash === '#shop-frame') return;
      const relative = location.hash.slice(2);
      const target =
        shopBase + (location.hash.startsWith('#/') && routes.has(relative) ? relative : '');
      if (iframe.contentWindow.location.pathname !== target)
        iframe.contentWindow.location.replace(target);
    }
    iframe.addEventListener('load', syncFrame);
    window.addEventListener('hashchange', followLink);
    if (location.hash) followLink();
    switcher.addEventListener('change', () => location.assign(switcher.value));

    // Phone is a 390x844 CSS px viewport inside a 412x880 handset scaled to fit
    // the stage. Real phones (<=560px) get the native stage size without bezel
    // or scaling; desktop keeps its reduced-scale wide layout on narrow screens.
    const screen = iframe.parentElement;
    const stage = device.parentElement;
    const nativePhone = window.matchMedia('(max-width: 560px)');
    function fitFrame() {
      if (device.dataset.viewport === 'phone') {
        iframe.style.transformOrigin = '';
        iframe.style.transform = 'none';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        if (nativePhone.matches) {
          device.style.setProperty('--pv-phone-scale', '1');
          return;
        }
        const stageStyle = getComputedStyle(stage);
        const availableWidth =
          stage.clientWidth -
          parseFloat(stageStyle.paddingLeft || 0) -
          parseFloat(stageStyle.paddingRight || 0);
        const availableHeight =
          stage.clientHeight -
          parseFloat(stageStyle.paddingTop || 0) -
          parseFloat(stageStyle.paddingBottom || 0);
        const scale = Math.min(1, availableWidth / 412, availableHeight / 880);
        device.style.setProperty('--pv-phone-scale', String(scale > 0 ? scale : 1));
        return;
      }
      device.style.setProperty('--pv-phone-scale', '1');
      const width = screen.clientWidth;
      const scale = width ? Math.min(1, width / 1280) : 1;
      iframe.style.transformOrigin = 'top left';
      iframe.style.transform = 'scale(' + scale + ')';
      iframe.style.width = iframe.style.height = 100 / scale + '%';
    }
    new ResizeObserver(fitFrame).observe(stage);
    if (nativePhone.addEventListener) nativePhone.addEventListener('change', fitFrame);

    function setViewport(mode, announce) {
      if (mode !== 'desktop' && mode !== 'phone') return;
      device.dataset.viewport = mode;
      stage.dataset.viewport = mode;
      fitFrame();
      viewportButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.viewportBtn === mode));
      });
      try {
        window.sessionStorage.setItem('storekit-demo-viewport', mode);
      } catch {
        // Storage disabled.
      }
      if (announce && status) {
        status.textContent = mode === 'phone' ? 'Phone preview' : 'Desktop preview';
      }
    }

    let savedViewport = matchMedia('(max-width: 820px)').matches ? 'phone' : 'desktop';
    try {
      savedViewport = window.sessionStorage.getItem('storekit-demo-viewport') || savedViewport;
    } catch {
      // Storage disabled.
    }
    setViewport(savedViewport, false);

    viewportButtons.forEach((btn) => {
      btn.addEventListener('click', () => setViewport(btn.dataset.viewportBtn, true));
    });

    document.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== '1' && event.key !== '2') return;
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (target && target.isContentEditable)
      )
        return;
      setViewport(event.key === '1' ? 'desktop' : 'phone', true);
    });
  }

  if (body.dataset.page === 'gallery') initGallery();
  if (body.dataset.page === 'preview') initPreview();
})();
