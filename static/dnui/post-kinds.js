(function () {
  if (window.__dnuiPostKinds) return;
  window.__dnuiPostKinds = true;
  var NAMES = { article: 'articles', post: 'posts' }, asked = 0, state = null;
  // The site's search index, beside this script: which posts are which
  // kind, in the list's order, so only the pages holding the kind chosen
  // are read.
  var me = document.currentScript && document.currentScript.src, order = null;
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  // (Kept while the visit goes on in place, so the stack of items and the
  // blog agree; a page loaded afresh starts at All.)
  function stored() { var v = window.__dnuiPostKind; return NAMES[v] ? v : ''; }
  function store(v) { window.__dnuiPostKind = v || ''; }
  // An article has a title; a post doesn't.
  function kindOf(c) { return c.querySelector('.p-name, h1') ? 'article' : 'post'; }
  function path(u) { try { return new URL(u, location.href).pathname.replace(/(index)?\.html?$/, '').replace(/\/?$/, '/'); } catch (_) { return ''; } }
  function linkOf(c) { var a = c.querySelector('a.u-url[href]') || c.querySelector('a[href]'); return a ? path(a.href) : ''; }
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
  function json(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  // Every post, in order: { path, kind }.
  function postOrder() {
    if (order) return order;
    if (!me) return order = Promise.resolve(null);
    var at = new URL('search.json', me).href;
    return order = json(at).then(function (index) {
      var out = [];
      function add(items, feed) {
        (items || []).forEach(function (o) {
          var kind = o.kind === 'article' || o.kind === 'post' ? o.kind : feed ? (o.title ? 'article' : 'post') : '';
          if (kind && o.url) out.push({ path: path(o.url), kind: kind });
        });
      }
      add(index.items, false);
      return Promise.all((index.more || []).map(function (u) {
        return json(new URL(u, at).href).then(function (feed) { add(feed.items, true); }, function () {});
      })).then(function () { return out.length ? out : null; });
    }).catch(function () { return null; });
  }
  // A page of the list read on: its items, and the page after it.
  function read(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text().then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/html'), main = doc.querySelector('[data-dnui-main]') || doc.body;
        var next = main.querySelector('a[rel~="next"]');
        return { url: url, items: itemsOf(main), next: next ? new URL(next.getAttribute('href'), r.url || url).href : null };
      });
    });
  }
  // The list's page n (as its pages' links name them: …/page/2/).
  function pageURL(s, n) {
    if (n === 1 && s.firstPage) return s.firstPage;
    return s.template ? s.template.replace(/(\d+)(\/?)$/, n + '$2') : null;
  }
  function shownCount() { return state.items().filter(function (c) { return !c.hidden; }).length; }
  // The foot: Show More while there's more of the kind, a word when none
  // of it is here.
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
    var more = s.posts ? s.pos < s.posts.length : !!s.next;
    s.foot.hidden = !s.kind;
    s.more.hidden = !(more || s.busy);
    s.more.disabled = !!s.busy;
    s.more.textContent = s.busy ? 'Loading…' : 'Show More';
    s.empty.hidden = !!(s.busy || shownCount() || more);
    s.empty.textContent = 'No ' + (NAMES[s.kind] || 'posts') + ' here yet.';
  }
  // Pages read: their items after the list's, the chosen kind showing.
  function append(s, pages) {
    var got = 0, added = [];
    pages.forEach(function (page) {
      page.items.forEach(function (c) {
        var p = linkOf(c);
        if (p && s.paths[p]) return;
        if (p) s.paths[p] = true;
        var el = document.importNode(c, true);
        el.setAttribute('data-dnui-kinds-added', '');
        // (Shown as they are: a reveal waiting on a scroll would leave them blank.)
        el.removeAttribute('data-dnui-reveal');
        each(el.querySelectorAll('[data-dnui-reveal]'), function (x) { x.removeAttribute('data-dnui-reveal'); });
        el.hidden = kindOf(el) !== s.kind;
        s.host.appendChild(el);
        added.push(el);
        if (!el.hidden) got++;
      });
    });
    added.forEach(function (el) { try { el.dispatchEvent(new CustomEvent('dnui:viewadded', { bubbles: true })); } catch (_) {} });
    return got;
  }
  // Read on until `want` more of the kind show: with the index, just the
  // pages holding them, together; without, page after page (a few at a
  // time).
  function fill(s, want, left) {
    if (s.busy || !s.kind || want <= 0) { foot(); return; }
    var token = s.token;
    function done() { s.busy = false; foot(); }
    function stale() { return state !== s || s.token !== token; }
    if (s.posts) {
      var pages = [], i = s.pos, take = 0;
      while (i < s.posts.length && take < want) {
        if (s.posts[i].kind === s.kind) {
          var n = Math.floor(i / s.size) + 1;
          if (pages.indexOf(n) < 0) pages.push(n);
          take++;
        }
        i++;
      }
      if (!pages.length) { s.pos = s.posts.length; foot(); return; }
      var last = pages[pages.length - 1];
      // (Past the last page read: the rest of it is shown with it.)
      s.pos = Math.max(i, Math.min(s.posts.length, last * s.size));
      while (s.pos < s.posts.length && s.posts[s.pos].kind !== s.kind) s.pos++;
      s.busy = true; foot();
      Promise.all(pages.map(function (n) { return read(pageURL(s, n)); })).then(function (read) {
        if (stale()) return;
        append(s, read);
        // (Where the stack of items reads on from.)
        if (s.pagerNext) s.pagerNext.setAttribute('href', read[read.length - 1].next || read[read.length - 1].url);
        done();
      }, function () { if (!stale()) { s.posts = null; s.next = null; done(); } });
      return;
    }
    left = left === undefined ? 8 : left;
    if (!s.next || left <= 0) { foot(); return; }
    var url = s.next;
    s.busy = true; foot();
    read(url).then(function (page) {
      if (stale()) return;
      s.busy = false;
      s.next = page.next;
      if (s.pagerNext) s.pagerNext.setAttribute('href', page.next || url);
      fill(s, want - append(s, [page]), left - 1);
    }, function () { if (!stale()) { s.next = null; done(); } });
  }
  function show(kind) {
    var s = state;
    // The choice stays where it is in the window as the list changes
    // under it, with room below it while more is read.
    var was = s.control.getBoundingClientRect().top;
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
      var p = linkOf(c);
      if (p) s.paths[p] = true;
    });
    if (kind) s.list.setAttribute('data-dnui-showing', kind); else s.list.removeAttribute('data-dnui-showing');
    s.host.parentNode.style.minHeight = kind ? '100vh' : '';
    if (s.pager) s.pager.setAttribute('data-dnui-kinds-pager', '');
    if (s.pagerNext) s.pagerNext.setAttribute('href', s.firstNext);
    s.next = kind ? s.firstNext : null;
    s.posts = null;
    foot();
    var moved = s.control.getBoundingClientRect().top - was;
    if (Math.abs(moved) > 1) scrollBy(0, moved);
    if (!kind || (!s.firstNext)) return;
    // With the index: where this page's posts are in it, and the ones
    // after them (unless it doesn't match the list, then page by page).
    var token = s.token;
    s.busy = true; foot();
    postOrder().then(function (posts) {
      if (state !== s || s.token !== token) return;
      s.busy = false;
      var first = s.items()[0], at = posts && first ? posts.map(function (o) { return o.path; }).indexOf(linkOf(first)) : -1;
      if (at >= 0 && at === (s.page - 1) * s.size && s.template) { s.posts = posts; s.pos = at + s.size; }
      fill(s, s.size - shownCount());
    });
  }
  function start() {
    var control = document.querySelector('[data-dnui-kinds]');
    if (!control) { state = null; return; }
    if (state && state.control === control) return;
    // (The site has the choice: the stack of items shows it too.)
    try { sessionStorage.setItem('dnui-post-kinds-site', '1'); } catch (_) {}
    var list = listOf(control), items = itemsOf(list), first = items[0];
    var pagerNext = list.querySelector('a[rel~="next"]'), prev = list.querySelector('a[rel~="prev"]'), link = pagerNext || prev;
    // (Its first address kept, for All again: read on, it moves.)
    if (pagerNext && !pagerNext.hasAttribute('data-dnui-kinds-first')) pagerNext.setAttribute('data-dnui-kinds-first', pagerNext.href);
    var firstNext = pagerNext ? pagerNext.getAttribute('data-dnui-kinds-first') : null;
    var num = firstNext && /(\d+)\/?$/.exec(new URL(firstNext).pathname);
    state = { control: control, list: list, host: first ? first.parentNode : list, size: Math.max(items.length, 1),
              pagerNext: pagerNext, firstNext: firstNext,
              // Which page this is, and how the others are named.
              page: num ? +num[1] - 1 : 1, template: num ? firstNext : null,
              firstPage: num && +num[1] === 2 ? location.href.split('#')[0] : null,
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