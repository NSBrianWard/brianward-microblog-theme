(function () {
  if (window.__dnuiSiteSearch) return;
  window.__dnuiSiteSearch = true;
  var me = document.currentScript, base = me && me.src ? me.src : null;
  var SEL = '[data-dnui-site-search]', LIMIT = 50;
  var items = null, cats = [], loading = null, dlg, input, list, status, chips, active = -1, shown = [], before = null, followed = false, held = 0, pinned = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  // Lower case without accents, the same length as what it folds.
  function fold(s) { return (s || '').toLowerCase().replace(/[^\u0000-\u007f]/g, function (c) { return c.normalize ? c.normalize('NFD')[0] : c; }); }
  // In a page, the index is beside the site's first page (a page in a
  // folder has this made relative to it on export).
  function indexURL(b) {
    var v = b && b.getAttribute('data-dnui-site-search');
    return new URL(v || (base ? 'search.json' : 'dnui/search.json'), v || !base ? location.href : base).href;
  }
  function json(u) { return fetch(u, { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }); }
  function load(b) {
    if (loading) return loading;
    var out = [], seen = {}, u = indexURL(b);
    function add(o, from) {
      try { o.url = new URL(o.url, from).href; } catch (e) { return; }
      var key = o.url.replace(/[?#].*$/, '').replace(/\/index\.html$/, '/').replace(/\.html$/, '');
      if (!o.url || seen[key]) return;
      seen[key] = 1;
      o.text = o.text || ''; o.t = fold(o.title); o.x = fold(o.text); o.g = fold((o.tags || []).join(' '));
      out.push(o);
    }
    loading = json(u).then(function (d) {
      (d.pages || []).forEach(function (p) { add({ kind: 'page', title: p.title, url: p.url, text: p.text }, u); });
      return Promise.all((d.more || []).map(function (m) {
        var mu = new URL(m, u).href;
        return json(mu).then(function (f) { return [mu, f]; }, function () { return null; });
      }));
    }).then(function (feeds) {
      feeds.forEach(function (pair) {
        if (!pair) return;
        var mu = pair[0], f = pair[1];
        (f._dnui_categories || []).forEach(function (c) { var o = { kind: 'category', title: c.name, url: c.url, count: c.count }; add(o, mu); if (o.t) cats.push(o); });
        (f._dnui_pages || []).forEach(function (p) { add({ kind: 'page', title: p.title, url: p.url, text: p.text }, mu); });
        (f.items || []).forEach(function (i) {
          add({ kind: 'post', title: i.title || '', url: i.url || i.id, text: i.content_text || '', date: i.date_published, tags: i.tags, image: i.image }, mu);
        });
      });
      items = out;
      return out;
    }, function (e) { loading = null; throw e; });
    return loading;
  }
  function wordAt(s, w) {
    for (var i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) if (i === 0 || /[^a-z0-9]/.test(s.charAt(i - 1))) return true;
    return false;
  }
  // Every word must be somewhere; a title counts most, then categories.
  function find(q) {
    var terms = fold(q).split(/\s+/).filter(Boolean), hits = [];
    if (!terms.length || !items) return { terms: terms, hits: hits };
    items.forEach(function (o) {
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var w = terms[i], s = 0;
        if (o.t.indexOf(w) >= 0) s += wordAt(o.t, w) ? (o.t === w ? 14 : 8) : 5;
        if (o.g.indexOf(w) >= 0) s += wordAt(o.g, w) ? 5 : 3;
        if (o.x.indexOf(w) >= 0) s += wordAt(o.x, w) ? 2 : 1;
        if (!s) return;
        score += s;
      }
      if (o.kind !== 'post') score += 3;
      hits.push([score, o]);
    });
    hits.sort(function (a, b) { return b[0] - a[0] || String(b[1].date || '').localeCompare(String(a[1].date || '')); });
    return { terms: terms, hits: hits.map(function (h) { return h[1]; }) };
  }
  // Text with the words found marked.
  function marked(parent, text, terms) {
    var f = fold(text), spans = [];
    terms.forEach(function (w) { for (var i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + w.length)) spans.push([i, i + w.length]); });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var at = 0;
    spans.forEach(function (s) {
      if (s[1] <= at) return;
      var start = Math.max(s[0], at);
      if (start > at) parent.appendChild(document.createTextNode(text.slice(at, start)));
      parent.appendChild(el('mark', '', text.slice(start, s[1])));
      at = s[1];
    });
    if (at < text.length) parent.appendChild(document.createTextNode(text.slice(at)));
    return parent;
  }
  // Some words around the first one found.
  function around(o, terms) {
    var at = -1, text = o.text;
    for (var i = 0; i < terms.length && at < 0; i++) at = o.x.indexOf(terms[i]);
    var start = Math.max(0, at - 60);
    if (start > 0) { var sp = text.indexOf(' ', start); if (sp >= 0 && sp < at) start = sp + 1; }
    var end = Math.min(text.length, start + 220);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }
  function when(s) { var d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  function select(i) {
    var rows = list.children;
    if (active >= 0 && rows[active]) rows[active].setAttribute('aria-selected', 'false');
    active = i;
    if (i >= 0 && rows[i]) {
      rows[i].setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', rows[i].id);
      rows[i].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function render() {
    var q = input.value, r = find(q);
    list.textContent = ''; chips.textContent = ''; active = -1; input.removeAttribute('aria-activedescendant');
    shown = r.hits.slice(0, LIMIT);
    if (!items) return;
    if (!r.terms.length) {
      status.textContent = cats.length ? 'Categories' : '';
      cats.slice().sort(function (a, b) { return a.title.localeCompare(b.title); }).forEach(function (c) { chips.appendChild(el('a', '', c.title)).href = c.url; });
      input.setAttribute('aria-expanded', 'false');
      return;
    }
    var n = r.hits.length;
    status.textContent = n ? (n === 1 ? '1 result' : (n > LIMIT ? 'Top ' + LIMIT + ' of ' + n + ' results' : n + ' results')) : 'Nothing found for “' + q.trim() + '”';
    input.setAttribute('aria-expanded', n ? 'true' : 'false');
    shown.forEach(function (o, i) {
      var li = el('li'), a = el('a', 'dnui-search-hit'), main = el('span', 'dnui-search-main');
      li.id = 'dnui-search-' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      a.href = o.url; a.tabIndex = -1;
      if (o.image) { var img = el('img', 'dnui-search-thumb'); img.src = o.image; img.alt = ''; img.loading = 'lazy'; a.appendChild(img); }
      var kind = o.kind === 'page' ? 'Page' : o.kind === 'category' ? 'Category' + (o.count ? ' · ' + o.count + (o.count === 1 ? ' post' : ' posts') : '')
        : [when(o.date)].concat(o.tags || []).filter(Boolean).join(' · ');
      main.appendChild(el('span', 'dnui-search-kind', kind));
      if (o.title) main.appendChild(marked(el('span', 'dnui-search-title'), o.title, r.terms));
      if (o.text) main.appendChild(marked(el('span', 'dnui-search-snippet'), around(o, r.terms), r.terms));
      a.appendChild(main); li.appendChild(a); list.appendChild(li);
    });
  }
  function build() {
    dlg = el('dialog', 'dnui-search');
    dlg.setAttribute('aria-label', 'Search');
    var field = el('div', 'dnui-search-field'), body = el('div', 'dnui-search-body');
    field.innerHTML = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"/></svg>';
    input = el('input', 'dnui-search-input');
    input.type = 'search'; input.placeholder = 'Search'; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-label', 'Search'); input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'dnui-search-results'); input.setAttribute('aria-expanded', 'false');
    var close = el('button', 'dnui-search-close', 'Esc'); close.type = 'button'; close.setAttribute('aria-label', 'Close search');
    close.addEventListener('click', shut);
    field.appendChild(input); field.appendChild(close);
    status = el('p', 'dnui-search-status'); status.setAttribute('aria-live', 'polite');
    list = el('ul', 'dnui-search-results'); list.id = 'dnui-search-results'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Results');
    chips = el('p', 'dnui-search-chips');
    body.appendChild(status); body.appendChild(list); body.appendChild(chips);
    dlg.appendChild(field); dlg.appendChild(body);
    input.addEventListener('input', render);
    // Esc closes, even from a search field (which would only clear itself).
    dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); shut(); } });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (shown.length) select(e.key === 'ArrowDown' ? (active + 1) % shown.length : (active <= 0 ? shown.length : active) - 1);
      } else if (e.key === 'Enter' && !e.isComposing) {
        var row = list.children[active >= 0 ? active : 0];
        if (row) { e.preventDefault(); row.firstChild.click(); }
      }
    });
    // A result followed: the panel goes, then the page (in place or not).
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) { shut(); return; }
      if (e.target.closest && e.target.closest('a[href]')) { followed = true; shut(); }
    });
    // On a phone: scrolling the results puts the keyboard away (so they
    // have the screen), once the finger lifts. Put away as the drag began,
    // the panel grew under it and iOS dropped the scroll, so the results
    // seemed not to scroll until the keyboard had gone. The CSS keeps a
    // drag anywhere else in the panel from scrolling the page behind it
    // (touch-action), with no blocking touchmove listener: one made iOS
    // Safari hand the results' scroll a few pixels at a time.
    var dragged = false;
    body.addEventListener('touchstart', function () { dragged = false; }, { passive: true });
    body.addEventListener('touchmove', function () { dragged = true; }, { passive: true });
    body.addEventListener('touchend', function () { if (dragged && document.activeElement === input) input.blur(); dragged = false; }, { passive: true });
    dlg.addEventListener('close', closed);
    document.body.appendChild(dlg);
  }
  // Once, whichever way the panel went: by shut() or by the dialog itself.
  function closed() {
    if (!document.documentElement.classList.contains('dnui-search-open')) return;
    document.documentElement.classList.remove('dnui-search-open');
    if (window.visualViewport) visualViewport.removeEventListener('resize', fit);
    unpin();
    // Back to the button, unless a result took the visitor elsewhere.
    if (!followed && before && before.focus && document.contains(before)) before.focus({ preventScroll: true });
    followed = false;
  }
  // The panel fits what the keyboard leaves of the screen, so the last
  // results aren't under it with nothing to scroll.
  function fit() {
    if (dlg && window.visualViewport) dlg.style.setProperty('--dnui-search-room', Math.round(visualViewport.height) + 'px');
  }
  // The page is pinned where it is while the panel is open: fixed in
  // place, so there's nothing to scroll (iOS otherwise hands part of a
  // fling on the results to it, most of all as the keyboard goes). Its
  // colour is held too: a scroll-driven background has no scroll now.
  function pin() {
    var s = document.body.style;
    held = window.scrollY;
    pinned = [s.position, s.top, s.left, s.right, s.backgroundColor];
    var colour = getComputedStyle(document.body).backgroundColor;
    // Measured, not assumed: margins that met the body's stop meeting it.
    var mark = document.body.firstElementChild, was = mark ? mark.getBoundingClientRect().top : 0;
    s.position = 'fixed'; s.top = -held + 'px'; s.left = '0'; s.right = '0'; s.backgroundColor = colour;
    if (mark) s.top = (-held + was - mark.getBoundingClientRect().top) + 'px';
  }
  function unpin() {
    if (!pinned) return;
    var s = document.body.style;
    s.position = pinned[0]; s.top = pinned[1]; s.left = pinned[2]; s.right = pinned[3]; s.backgroundColor = pinned[4];
    pinned = null;
    var root = document.documentElement.style, behavior = root.scrollBehavior;
    root.scrollBehavior = 'auto';
    window.scrollTo({ top: held, left: 0, behavior: 'instant' });
    root.scrollBehavior = behavior;
  }
  function shut() { if (dlg && dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); closed(); } }
  function open(b) {
    if (!dlg || !dlg.isConnected) build();
    if (dlg.open) { input.focus(); return; }
    before = document.activeElement;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    document.documentElement.classList.add('dnui-search-open');
    pin();
    if (window.visualViewport) { visualViewport.addEventListener('resize', fit); fit(); }
    input.focus(); input.select();
    render();
    if (!items) {
      status.textContent = 'Loading…';
      load(b).then(render, function () { status.textContent = 'Search isn’t available right now.'; });
    }
  }
  function editing(t) { return t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(SEL);
    if (!b) return;
    e.preventDefault();
    open(b);
  });
  // Read ahead, so results come at the first key.
  function warm(e) { var b = e.target.closest && e.target.closest(SEL); if (b && !items) load(b).catch(function () {}); }
  document.addEventListener('pointerover', warm);
  document.addEventListener('focusin', warm);
  document.addEventListener('keydown', function (e) {
    var b = document.querySelector(SEL);
    if (!b || (dlg && dlg.open)) return;
    if (((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) ||
        (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !editing(e.target))) {
      e.preventDefault();
      open(b);
    }
  });
})();