'use strict';
// Boutique Drassel : panier local, caisse, confirmation.
// Mode démo tant que checkoutEndpoint est vide dans content.json.
(() => {
  const cfgEl = document.getElementById('shop-config');
  if (!cfgEl) return;
  const cfg = JSON.parse(cfgEl.textContent);
  const KEY = 'drassel-cart';
  const ORDER_KEY = 'drassel-last-order';
  const brand = document.querySelector('.brand');
  const BASE = brand ? brand.getAttribute('href') : '/';
  const url = path => BASE + path;
  const fmt = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: cfg.currency });
  const money = n => (n == null ? 'À confirmer' : fmt.format(n));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';

  function read() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return raw.filter(l => cfg.products[l.id] && cfg.products[l.id].price != null)
        .map(l => ({ id: l.id, qty: Math.max(1, Math.min(cfg.products[l.id].maxQty, l.qty | 0)) }));
    } catch { return []; }
  }
  function write(cart) {
    try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {}
    badge();
  }
  function add(id, qty) {
    const p = cfg.products[id];
    if (!p || p.price == null) return;
    const cart = read();
    const line = cart.find(l => l.id === id);
    if (line) line.qty = Math.min(p.maxQty, line.qty + qty);
    else cart.push({ id, qty: Math.min(p.maxQty, Math.max(1, qty)) });
    write(cart);
  }
  function badge() {
    const n = read().reduce((s, l) => s + l.qty, 0);
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = n; el.hidden = n === 0;
    });
    const link = document.querySelector('.header-cart');
    if (link) link.setAttribute('aria-label', n ? `Voir le panier, ${n} article${n > 1 ? 's' : ''}` : 'Voir le panier');
  }

  function totals(cart, fulfillmentId) {
    const subtotal = cart.reduce((s, l) => s + cfg.products[l.id].price * l.qty, 0);
    const f = cfg.fulfillment.find(x => x.id === fulfillmentId) || cfg.fulfillment[0];
    const shipping = f.price;
    const base = subtotal + (shipping || 0);
    const t = cfg.taxes;
    const round = n => Math.round(n * 100) / 100;
    const gst = t.enabled ? round(base * t.gst.rate) : null;
    const qst = t.enabled ? round(base * t.qst.rate) : null;
    return { subtotal, f, shipping, gst, qst, total: round(base + (gst || 0) + (qst || 0)) };
  }
  function totalsHtml(cart, fulfillmentId) {
    const t = totals(cart, fulfillmentId);
    const rows = [['Sous-total', money(t.subtotal)]];
    rows.push([t.f.label, t.shipping === 0 ? 'Gratuit' : money(t.shipping)]);
    if (cfg.taxes.enabled) {
      rows.push([`${cfg.taxes.gst.label} (${(cfg.taxes.gst.rate * 100).toLocaleString('fr-CA')} %)`, money(t.gst)]);
      rows.push([`${cfg.taxes.qst.label} (${(cfg.taxes.qst.rate * 100).toLocaleString('fr-CA')} %)`, money(t.qst)]);
    } else {
      rows.push(['Taxes', 'À confirmer']);
    }
    const label = cfg.taxes.enabled ? 'Total' : 'Total avant taxes';
    const extra = t.shipping == null ? '<p class="totals-note">Frais de livraison confirmés par l’équipe avant l’expédition.</p>' : '';
    return `<dl class="totals">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}<div class="grand"><dt>${label}</dt><dd>${money(t.total)}</dd></div></dl>${extra}`;
  }
  const demoNote = p => (p.demo ? '<span class="demo-flag">Prix fictif</span>' : '');

  // Ajout depuis une fiche produit (formulaire GET vers /panier/).
  const params = new URLSearchParams(location.search);
  if (params.get('ajouter')) {
    add(params.get('ajouter'), parseInt(params.get('qte') || '1', 10) || 1);
    history.replaceState(null, '', location.pathname + location.hash);
  }
  badge();
  addEventListener('storage', e => { if (e.key === KEY) badge(); });

  // Page panier
  const list = document.getElementById('cart-list');
  function renderCart() {
    const cart = read();
    const sum = document.querySelector('[data-totals]');
    const go = document.querySelector('[data-checkout-link]');
    if (!cart.length) {
      list.innerHTML = `<div class="shop-empty"><h2>Votre panier est <em>vide.</em></h2><p>Parcourez l’inventaire pour trouver l’équipement qu’il vous faut.</p><a class="button primary" href="${url('inventaire/')}">Voir l’inventaire ${arrow}</a></div>`;
      sum.innerHTML = '';
      go.setAttribute('aria-disabled', 'true'); go.classList.add('is-disabled');
      return;
    }
    go.removeAttribute('aria-disabled'); go.classList.remove('is-disabled');
    list.innerHTML = cart.map(l => {
      const p = cfg.products[l.id];
      const opts = Array.from({ length: p.maxQty }, (_, i) => `<option value="${i + 1}"${i + 1 === l.qty ? ' selected' : ''}>${i + 1}</option>`).join('');
      return `<article class="cart-line" data-id="${l.id}"><a class="cart-thumb" href="${url(p.url)}"><img src="${url(p.image)}" width="640" height="853" alt=""></a><div class="cart-info"><h3><a href="${url(p.url)}">${esc(p.name)}</a></h3><p>${esc(p.sku)} · ${money(p.price)} ch. ${demoNote(p)}</p><div class="cart-tools"><label class="qty">Quantité<select data-qty aria-label="Quantité, ${esc(p.name)}">${opts}</select></label><button class="link-button" type="button" data-remove>Retirer</button></div></div><strong class="cart-price">${money(p.price * l.qty)}</strong></article>`;
    }).join('');
    sum.innerHTML = totalsHtml(cart, cfg.fulfillment[0].id);
  }
  if (list) {
    renderCart();
    list.addEventListener('change', e => {
      if (!e.target.matches('[data-qty]')) return;
      const id = e.target.closest('.cart-line').dataset.id;
      write(read().map(l => (l.id === id ? { id, qty: parseInt(e.target.value, 10) } : l)));
      renderCart();
      const again = list.querySelector(`[data-id="${id}"] [data-qty]`);
      if (again) again.focus();
    });
    list.addEventListener('click', e => {
      if (!e.target.matches('[data-remove]')) return;
      const id = e.target.closest('.cart-line').dataset.id;
      write(read().filter(l => l.id !== id));
      renderCart();
      const next = list.querySelector('[data-qty]') || list.querySelector('a');
      if (next) next.focus();
    });
    const go = document.querySelector('[data-checkout-link]');
    go.addEventListener('click', e => { if (go.getAttribute('aria-disabled') === 'true') e.preventDefault(); });
  }

  // Page caisse
  const form = document.getElementById('checkout-form');
  if (form) {
    const mini = document.querySelector('[data-mini-cart]');
    const sum = document.querySelector('[data-totals]');
    const address = form.querySelector('[data-address]');
    const error = document.getElementById('checkout-error');
    const choice = () => form.elements.fulfillment.value;
    const cart = read();
    if (!cart.length) {
      form.outerHTML = `<div class="shop-empty"><h2>Votre panier est <em>vide.</em></h2><a class="button primary" href="${url('inventaire/')}">Voir l’inventaire ${arrow}</a></div>`;
      document.querySelector('.shop-summary').hidden = true;
      return;
    }
    mini.innerHTML = `<ul class="mini-cart">${cart.map(l => { const p = cfg.products[l.id]; return `<li><img src="${url(p.image)}" width="64" height="85" alt=""><span>${esc(p.name)}<small>Qté ${l.qty} ${demoNote(p)}</small></span><strong>${money(p.price * l.qty)}</strong></li>`; }).join('')}</ul>`;
    const sync = () => {
      const delivery = choice() !== 'cueillette';
      address.hidden = !delivery;
      address.querySelectorAll('input').forEach(i => { i.required = delivery; });
      sum.innerHTML = totalsHtml(cart, choice());
    };
    form.addEventListener('change', e => { if (e.target.name === 'fulfillment') sync(); });
    sync();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      error.hidden = true;
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      if (cfg.endpoint) {
        try {
          const res = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cart, customer: data }) });
          const out = await res.json();
          if (!res.ok || !out.url) throw new Error(out.error || 'Paiement indisponible');
          location.href = out.url;
        } catch (err) {
          error.textContent = 'Le paiement n’a pas pu démarrer. Réessayez ou appelez-nous au 418 228-2232.';
          error.hidden = false; btn.disabled = false;
        }
        return;
      }
      // Démo : aucune transmission, la commande reste dans ce navigateur.
      const t = totals(cart, choice());
      const now = new Date();
      const number = 'D' + now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
      const order = { number, demo: true, firstName: data.firstName, email: data.email, fulfillment: t.f.label, items: cart.map(l => ({ name: cfg.products[l.id].name, qty: l.qty, price: cfg.products[l.id].price })), totalsHtml: totalsHtml(cart, choice()) };
      try { sessionStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch {}
      write([]);
      location.href = url('commande-confirmee/');
    });
  }

  // Page confirmation
  const confirm = document.getElementById('confirm');
  if (confirm) {
    const box = confirm.querySelector('[data-order]');
    let order = null;
    try { order = JSON.parse(sessionStorage.getItem(ORDER_KEY) || 'null'); } catch {}
    if (params.get('session_id')) { write([]); }
    if (order) {
      confirm.querySelector('[data-order-number]').textContent = 'n° ' + order.number;
      box.innerHTML = `<p>Merci ${esc(order.firstName)}. ${order.demo ? 'Commande de démonstration : aucun paiement n’a été effectué et rien n’a été transmis.' : `Une confirmation est envoyée à ${esc(order.email)}.`}</p><ul class="mini-cart">${order.items.map(i => `<li><span>${esc(i.name)}<small>Qté ${i.qty}</small></span><strong>${money(i.price * i.qty)}</strong></li>`).join('')}</ul><p class="order-mode">Réception : ${esc(order.fulfillment)}</p>${order.totalsHtml}`;
    } else if (params.get('session_id')) {
      box.innerHTML = '<p>Paiement reçu. Une confirmation vous est envoyée par courriel.</p>';
    } else {
      box.innerHTML = `<p>Aucune commande récente dans ce navigateur.</p>`;
    }
    confirm.focus({ preventScroll: true });
  }
})();
