(function () {
  if (window.__dnuiPostKinds) return;
  window.__dnuiPostKinds = true;
  var KEY = 'dnui-post-kind', NAMES = { article: 'articles', post: 'posts' }, asked = 0, state = null;
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function stored() { try { var v = sessionStorage.getItem(KEY); return NAMES[v] ? v : ''; } catch (_) { return ''; } }
  function store(v) { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch (_) {} }
  // An article has a title; a post doesn't.
  function kindOf(c) { return c.querySelector('.p-name, h1') ? 'article' : 'post'; }
  function listOf(control) {
    var sel = control.getAttribute('data-dnui-kinds'), l = null;
    try { l = sel ? document.querySelector(sel) : null; } catch (_) {}
    return l || control.ownerDocument.querySelector('[data-dnui-main]') || document.body;
  }
  // The list's items (not one inside another).
  function itemsOf(list) {
    return Array.prototype.filter.call(list.querySelectorAll('.h-entry'), function (c) {
      var up = c.parentElement && c.parentElement.closest('.h-entry');
      return !(up && list.contains(up));
    });
  }
  // A page of the list read on: its items, and the page after it.
  function read(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text().then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/html'), main = doc.querySelector('[data-dnui-main]') || doc.body;
        var next = main.querySelector('a[rel~="next"]');
        return { items: itemsOf(main), next: next ? new URL(next.getAttribute('href'), r.url || url).href : null };
      });
    });
  }
  function shownCount() { return state.items().filter(function (c) { return !c.hidden; }).length; }
  // The foot: Show More while there are pages to read, or a word when
  // none of the kind are here.
  function foot() {
    var s = state;
    if (!s.foot) {
      s.foot = document.createElement('div');
      s.foot.className = 'dnui-kinds-foot';
      s.more = document.createElement('button');
      s.more.type = 'button';
      s.more.className = 'dnui-kinds-more';
      s.more.addEventListener('click', function () { if (state === s) fill(s, s.size); });
      s.empty = document.createElement('p');
      s.empty.className = 'dnui-kinds-empty';
      s.foot.appendChild(s.empty);
      s.foot.appendChild(s.more);
      if (s.pager) s.pager.parentNode.insertBefore(s.foot, s.pager); else s.host.parentNode.insertBefore(s.foot, s.host.nextSibling);
    }
    s.foot.hidden = !s.kind;
    s.more.hidden = !s.next;
    s.more.disabled = !!s.busy;
    s.more.textContent = s.busy ? 'Loading…' : 'Show More';
    s.empty.hidden = !!(s.busy || shownCount() || s.next);
    s.empty.textContent = 'No ' + (NAMES[s.kind] || 'posts') + ' here yet.';
  }
  // Read on until `want` more of the kind show (a few pages at a time).
  function fill(s, want, pages) {
    pages = pages === undefined ? 8 : pages;
    if (s.busy || !s.kind || !s.next || want <= 0 || pages <= 0) { foot(); return; }
    s.busy = true; foot();
    var token = s.token;
    var url = s.next;
    read(url).then(function (page) {
      if (state !== s || s.token !== token) return;
      s.busy = false;
      s.next = page.next;
      // (Where the stack of items reads on from: the next page unread, or
      // the last, which has none after it.)
      if (s.pagerNext) s.pagerNext.setAttribute('href', page.next || url);
      var got = 0, added = [];
      page.items.forEach(function (c) {
        var path = (c.querySelector('a[href]') || {}).href;
        if (path && s.paths[path]) return;
        if (path) s.paths[path] = true;
        var el = document.importNode(c, true);
        el.setAttribute('data-dnui-kinds-added', '');
        el.hidden = kindOf(el) !== s.kind;
        s.host.appendChild(el);
        added.push(el);
        if (!el.hidden) got++;
      });
      added.forEach(function (el) { try { el.dispatchEvent(new CustomEvent('dnui:viewadded', { bubbles: true })); } catch (_) {} });
      fill(s, want - got, pages - 1);
    }, function () { if (state === s) { s.busy = false; s.next = null; foot(); } });
  }
  function show(kind) {
    var s = state;
    s.token = ++asked;
    s.kind = kind;
    s.busy = false;
    each(s.control.querySelectorAll('[data-dnui-kind]'), function (b) {
      b.setAttribute('aria-pressed', (b.getAttribute('data-dnui-kind') || '') === kind ? 'true' : 'false');
    });
    // All: the page as it came.
    each(s.host.querySelectorAll('[data-dnui-kinds-added]'), function (el) { el.remove(); });
    s.paths = {};
    s.items().forEach(function (c) {
      c.hidden = !!kind && kindOf(c) !== kind;
      var a = c.querySelector('a[href]');
      if (a) s.paths[a.href] = true;
    });
    if (kind) s.list.setAttribute('data-dnui-showing', kind); else s.list.removeAttribute('data-dnui-showing');
    if (s.pager) s.pager.setAttribute('data-dnui-kinds-pager', '');
    if (s.pagerNext) s.pagerNext.setAttribute('href', s.firstNext);
    s.next = kind ? s.firstNext : null;
    foot();
    if (kind) fill(s, s.size - shownCount());
  }
  function start() {
    var control = document.querySelector('[data-dnui-kinds]');
    if (!control) { state = null; return; }
    if (state && state.control === control) return;
    var list = listOf(control), first = itemsOf(list)[0];
    var pagerNext = list.querySelector('a[rel~="next"]'), prev = list.querySelector('a[rel~="prev"]'), link = pagerNext || prev;
    // (Its first address kept, for All again: read on, it moves.)
    if (pagerNext && !pagerNext.hasAttribute('data-dnui-kinds-first')) pagerNext.setAttribute('data-dnui-kinds-first', pagerNext.href);
    state = { control: control, list: list, host: first ? first.parentNode : list, size: Math.max(itemsOf(list).length, 10),
              pagerNext: pagerNext, firstNext: pagerNext ? pagerNext.getAttribute('data-dnui-kinds-first') : null,
              pager: link ? link.parentElement.closest('nav, .pagination, [class*="pagination"]') || link.parentElement : null,
              items: function () { return itemsOf(list); } };
    show(stored());
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dnui-kinds] [data-dnui-kind]');
    if (!b) return;
    var control = b.closest('[data-dnui-kinds]');
    if (!state || state.control !== control) { state = null; start(); }
    if (!state) return;
    var kind = b.getAttribute('data-dnui-kind') || '';
    store(kind);
    if (kind !== state.kind) show(kind);
  });
  document.addEventListener('dnui:viewswap', function () { state = null; start(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();