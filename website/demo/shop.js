import { formatMoney } from './money.js';

// The exporter maps every form to a demo operation and removes the live scripts.
// Only quantities and catalogue IDs persist, scoped to this tab and template.
(() => {
  // Deferred scripts run after the render-blocking CSS has loaded or failed.
  if (!getComputedStyle(document.documentElement).getPropertyValue('--demo-visible')) {
    document.documentElement.style.setProperty(
      '--demo-message',
      '"Styles could not load. Refresh to retry."',
    );
  }

  const { slug, brand, products, currency } = JSON.parse(
    document.getElementById('demo-data').textContent,
  );
  const key = 'storekit.demo.' + slug + '.cart';
  const catalog = new Map(
    products.flatMap((product) =>
      product.variants.map((variant) => [variant.id, { product, variant }]),
    ),
  );
  const price = (amount) => formatMoney(amount, currency);
  const cart = new Map();

  function restore() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
      cart.clear();
      for (const [id, qty] of saved) {
        if (catalog.has(id) && Number.isInteger(qty) && qty > 0 && qty <= 99) cart.set(id, qty);
      }
    } catch {
      /* Storage disabled or stale. The in-page cart still works. */
    }
    badge();
  }
  function badge() {
    const count = [...cart.values()].reduce((a, b) => a + b, 0);
    document
      .querySelectorAll('[data-cart-count-label]')
      .forEach((label) => (label.textContent = count ? ' (' + count + ')' : ''));
  }
  function quantity(id, qty) {
    if (qty > 0) cart.set(id, Math.min(qty, 99));
    else cart.delete(id);
    try {
      sessionStorage.setItem(key, JSON.stringify([...cart]));
    } catch {
      /* private browsing */
    }
    badge();
  }
  window.addEventListener('pageshow', restore);

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(text, action, cls) {
    const el = node('button', text, cls);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  }

  // Keep one native dialog open across steps so Escape returns to the opener.
  const dialog = node('dialog', null, 'demo-dialog');
  dialog.setAttribute('aria-labelledby', 'demo-title');
  document.body.append(dialog);
  const close = button('Close', () => dialog.close());
  const heading = node('h2');
  heading.id = 'demo-title';
  heading.tabIndex = -1;
  const header = node('header');
  header.append(heading, close);
  const body = node('div', null, 'demo-body');
  dialog.append(header, body);
  function show(title, ...content) {
    heading.textContent = title;
    body.replaceChildren(...content);
    if (!dialog.open) dialog.showModal();
    heading.focus();
    dialog.scrollTop = 0;
  }
  function row(product, detail, amount) {
    const link = node('a', null, 'demo-row');
    link.href = product.href;
    const photo = node('img');
    photo.src = product.image;
    photo.alt = '';
    const label = node('span', product.name);
    label.append(node('small', detail));
    link.append(photo, label, node('strong', price(amount)));
    return link;
  }
  function search(query) {
    const input = node('input');
    input.type = 'search';
    input.placeholder = 'Search products';
    input.setAttribute('aria-label', input.placeholder);
    input.value = query;
    const results = node('div');
    results.setAttribute('aria-live', 'polite');
    function filter() {
      const term = input.value.trim().toLowerCase();
      const found = products.filter((p) =>
        [p.name, p.category, p.description].join(' ').toLowerCase().includes(term),
      );
      results.replaceChildren(...found.map((p) => row(p, p.category, p.price)));
      if (!found.length) results.append(node('p', 'No matching products. Try another search.'));
    }
    input.addEventListener('input', filter);
    filter();
    show('Search ' + brand, input, results);
    input.focus();
  }

  function summary(lines, editable) {
    const list = node('div');
    let total = 0;
    for (const [id, qty] of lines) {
      const { product, variant } = catalog.get(id);
      total += variant.price * qty;
      list.append(row(product, variant.label + ' × ' + qty, variant.price * qty));
      if (!editable) continue;
      const controls = node('div', null, 'demo-qty');
      for (const [title, delta] of [
        ['−', -1],
        ['+', 1],
        ['Remove', -qty],
      ]) {
        const name =
          { '−': 'Decrease', '+': 'Increase', Remove: 'Remove' }[title] +
          ' ' +
          product.name +
          ' ' +
          variant.label;
        const control = button(title, () => {
          const index = [...cart.keys()].indexOf(id);
          quantity(id, qty + delta);
          showCart();
          const groups = body.querySelectorAll('.demo-qty');
          const group = groups[Math.min(index, groups.length - 1)];
          const next = group?.children[title === '+' ? 1 : 0];
          if (next) (next.disabled ? group.firstChild : next).focus();
        });
        control.setAttribute('aria-label', name);
        control.disabled = delta === 1 && qty === 99;
        controls.append(control);
      }
      list.append(controls);
    }
    const subtotal = node('p', 'Subtotal', 'demo-total');
    subtotal.append(node('strong', price(total)));
    subtotal.setAttribute('aria-live', 'polite');
    list.append(subtotal);
    return list;
  }
  function showCart() {
    if (!cart.size)
      return show(
        'Your cart',
        node('p', 'Your cart is empty.'),
        button('Continue shopping', () => dialog.close(), 'demo-primary'),
      );
    show(
      'Your cart',
      summary(cart, true),
      button('Proceed to checkout', () => checkout(cart), 'demo-primary'),
      node('small', 'Demo only. No payment will be taken.'),
    );
  }
  function checkout(lines) {
    const confirm = button(
      'Place demo order',
      () => {
        const receipt = summary(lines, false);
        if (lines === cart) {
          cart.clear();
          try {
            sessionStorage.removeItem(key);
          } catch {
            /* storage disabled */
          }
          badge();
        }
        show(
          'Order confirmed',
          node('p', 'This was a simulation. No payment was taken and nothing will ship.'),
          receipt,
          button('Continue shopping', () => dialog.close(), 'demo-primary'),
        );
      },
      'demo-primary',
    );
    show(
      'Demo checkout',
      node('p', 'Try placing an order. No personal details or payment required.'),
      summary(lines, false),
      confirm,
      lines === cart ? button('Back to cart', showCart) : button('Cancel', () => dialog.close()),
    );
  }

  for (const link of document.querySelectorAll('[data-demo-search], [data-demo-cart]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      if (link.hasAttribute('data-demo-search')) search('');
      else showCart();
    });
  }
  for (const form of document.querySelectorAll('[data-demo-form]')) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      if (form.dataset.demoForm === 'search') return search(data.get('q') || '');
      const id = data.get('variant_id');
      if (!catalog.has(id)) return;
      if (event.submitter?.hasAttribute('data-demo-express') || form.dataset.demoForm === 'express')
        return checkout(new Map([[id, 1]]));
      quantity(id, (cart.get(id) || 0) + 1);
      showCart();
    });
    if (!form.hasAttribute('data-options-form')) continue;
    function updatePrice() {
      const item = catalog.get(new FormData(form).get('variant_id'));
      if (item)
        document.querySelector('[data-price-display]').textContent = price(item.variant.price);
    }
    form.addEventListener('change', updatePrice);
    window.addEventListener('pageshow', updatePrice);
  }
  const menu = document.querySelector('[data-nav-disclosure]');
  if (menu) {
    document.addEventListener('click', (event) => {
      if (!menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener('keydown', (event) => {
      if (menu.open && event.key === 'Escape' && !dialog.open) {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
  }
  const share = document.querySelector('[data-share]');
  if (share && (navigator.clipboard || navigator.share)) {
    share.classList.replace('hidden', 'inline-flex');
    share.addEventListener('click', async () => {
      const label = share.querySelector('[data-share-label]');
      const url = new URL(location.href);
      url.pathname = '/demo/' + slug + '/';
      url.hash = '/' + location.pathname.split('/shop/')[1];
      try {
        if (navigator.share) return await navigator.share({ title: document.title, url: url.href });
        await navigator.clipboard.writeText(url.href);
        label.textContent = 'Link copied';
      } catch (error) {
        if (error.name === 'AbortError') return;
        window.prompt('Copy product link', url.href);
      }
    });
  }
})();
