(function () {
  var main = document.querySelector('[data-dnui-main]');
  if (!main || !window.history || !history.pushState || !window.fetch || !window.DOMParser || !window.Promise
      || location.protocol === 'file:' || window.__dnuiNavigation) return;
  // A page group's own router runs its pages.
  if (document.querySelector('.dnui-view[data-dnui-views]')) return;
  window.__dnuiNavigation = true;
  var root = document.documentElement, cache = {}, order = [], loading = null, step = 0;
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function bare(href) { var u = new URL(href, location.href); u.hash = ''; return u.href; }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function signal(el, name) {
    var e;
    try { e = new CustomEvent(name, { bubbles: true }); } catch (_) { e = document.createEvent('Event'); e.initEvent(name, true, false); }
    el.dispatchEvent(e);
  }

  // Pages fetched, the last dozen kept.
  function get(href) {
    var k = bare(href);
    if (cache[k]) return cache[k];
    var p = cache[k] = fetch(k, { credentials: 'same-origin' }).then(function (r) {
      var type = r.headers.get('content-type') || '';
      if (!r.ok || type.indexOf('html') < 0) throw new Error(r.status);
      return r.text().then(function (text) { return { text: text, url: r.url || k }; });
    });
    p.catch(function () { if (cache[k] === p) delete cache[k]; });
    order.push(k);
    while (order.length > 12) delete cache[order.shift()];
    return p;
  }

  // Which links load in place: the site's own pages, not files, new
  // windows, downloads or a place on this page.
  function target(a) {
    if (!a || a.hasAttribute('download') || a.hasAttribute('data-dnui-do') || a.hasAttribute('data-dnui-reload')
        || (a.target && a.target !== '_self') || /(^|\s)external(\s|$)/.test(a.getAttribute('rel') || '')) return null;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return null;
    if (/\.[a-z0-9]{1,5}$/i.test(url.pathname) && !/\.html?$/i.test(url.pathname)) return null;
    if (url.pathname === location.pathname && url.search === location.search && (url.hash || a.getAttribute('href').charAt(0) === '#')) return null;
    if (a.closest('[contenteditable]')) return null;
    return url;
  }

  // The page's own head: its title, tags and styles.
  function styleKey(el, base) {
    return el.tagName === 'STYLE' ? 's ' + el.textContent : 'l ' + new URL(el.getAttribute('href'), base).href;
  }
  function headStyles(doc) { return doc.head.querySelectorAll('style, link[rel="stylesheet"]'); }
  var owned = {};
  each(headStyles(document), function (el) { owned[styleKey(el, location.href)] = el; });
  function metas(doc) {
    var list = [];
    each(doc.head.querySelectorAll('meta[name], meta[property]'), function (m) {
      var attr = m.hasAttribute('name') ? 'name' : 'property', name = m.getAttribute(attr);
      if (name !== 'viewport') list.push([attr, name, m.getAttribute('content') || '']);
    });
    return list;
  }
  function findMeta(attr, name) {
    var found = null;
    each(document.head.querySelectorAll('meta[' + attr + ']'), function (m) { if (m.getAttribute(attr) === name) found = m; });
    return found;
  }
  var shownMetas = metas(document);
  // New stylesheets go in before the swap (and are waited for, briefly),
  // so the page never shows unstyled; the old page's go after it.
  function addStyles(doc, base) {
    var wanted = {}, waits = [];
    each(headStyles(doc), function (s) {
      var k = styleKey(s, base);
      wanted[k] = true;
      if (owned[k]) return;
      var n;
      if (s.tagName === 'STYLE') { n = document.createElement('style'); n.textContent = s.textContent; }
      else {
        n = document.createElement('link');
        n.rel = 'stylesheet';
        n.href = new URL(s.getAttribute('href'), base).href;
        if (s.media) n.media = s.media;
        waits.push(new Promise(function (done) { n.onload = n.onerror = done; setTimeout(done, 1500); }));
      }
      document.head.appendChild(n);
      owned[k] = n;
    });
    return { wanted: wanted, ready: Promise.all(waits) };
  }
  function dropStyles(wanted) {
    Object.keys(owned).forEach(function (k) {
      if (wanted[k]) return;
      var el = owned[k];
      if (el.parentNode) el.parentNode.removeChild(el);
      delete owned[k];
    });
  }
  function applyHead(doc, url) {
    document.title = doc.title;
    var next = metas(doc), keep = {};
    next.forEach(function (m) {
      keep[m[0] + ' ' + m[1]] = true;
      var el = findMeta(m[0], m[1]);
      if (!el) { el = document.createElement('meta'); el.setAttribute(m[0], m[1]); document.head.appendChild(el); }
      el.setAttribute('content', m[2]);
    });
    shownMetas.forEach(function (m) {
      var el = !keep[m[0] + ' ' + m[1]] && findMeta(m[0], m[1]);
      if (el) el.parentNode.removeChild(el);
    });
    shownMetas = next;
    var c = doc.head.querySelector('link[rel="canonical"]'), live = document.head.querySelector('link[rel="canonical"]');
    if (c) {
      if (!live) { live = document.createElement('link'); live.rel = 'canonical'; document.head.appendChild(live); }
      live.href = new URL(c.getAttribute('href'), url.href).href;
    } else if (live) live.parentNode.removeChild(live);
    var lang = doc.documentElement.getAttribute('lang');
    if (lang) root.setAttribute('lang', lang);
  }

  // The page's class and values on the body.
  var bodyClass = document.body.className, bodyStyle = document.body.getAttribute('style') || '';
  function applyBody(doc) {
    var b = document.body;
    bodyClass.split(/\s+/).forEach(function (c) { if (c) b.classList.remove(c); });
    bodyStyle.split(';').forEach(function (p) { var n = p.split(':')[0].trim(); if (n) b.style.removeProperty(n); });
    bodyClass = doc.body.className;
    bodyStyle = doc.body.getAttribute('style') || '';
    bodyClass.split(/\s+/).forEach(function (c) { if (c) b.classList.add(c); });
    bodyStyle.split(';').forEach(function (p) {
      var i = p.indexOf(':');
      if (i > 0) b.style.setProperty(p.slice(0, i).trim(), p.slice(i + 1).trim());
    });
  }

  // Shared blocks: each stays unless the next page has it otherwise (not
  // there, or with other content), compared as the server sent them.
  function sharedIn(doc) {
    var list = [];
    each(doc.body.querySelectorAll('[data-dnui-shared]'), function (el) {
      if (el.parentElement.closest('[data-dnui-shared]') || el.closest('[data-dnui-main]')) return;
      list.push(el);
    });
    return list;
  }
  function plain(el) {
    var c = el.cloneNode(true);
    each(c.querySelectorAll('[aria-current]'), function (x) { x.removeAttribute('aria-current'); });
    return c.outerHTML;
  }
  var sent = null;
  function remember(doc) {
    sent = {};
    sharedIn(doc).forEach(function (el) { sent[el.getAttribute('data-dnui-shared')] = plain(el); });
  }
  function applyShared(doc, nextMain) {
    var live = {}, keep = {}, added = [];
    sharedIn(document).forEach(function (el) { live[el.getAttribute('data-dnui-shared')] = el; });
    var lastAfter = main;
    sharedIn(doc).forEach(function (n) {
      var k = n.getAttribute('data-dnui-shared'), el = live[k];
      var before = !!(n.compareDocumentPosition(nextMain) & 4);
      keep[k] = true;
      if (el && (sent ? sent[k] === plain(n) : true)) { if (!before) lastAfter = el; return; }
      var fresh = document.importNode(n, true);
      if (el) el.parentNode.replaceChild(fresh, el);
      else if (before) main.parentNode.insertBefore(fresh, main);
      else lastAfter.parentNode.insertBefore(fresh, lastAfter.nextSibling);
      if (!before) lastAfter = fresh;
      added.push(fresh);
    });
    Object.keys(live).forEach(function (k) {
      if (keep[k]) return;
      signal(live[k], 'dnui:viewhide');
      live[k].parentNode.removeChild(live[k]);
    });
    remember(doc);
    return added;
  }

  // Scripts: the runtimes and libraries run once; a page's own scripts run
  // when it comes in, in order, each after the one before has loaded.
  var ran = {};
  each(document.scripts, function (s) { ran[s.src ? s.src : 't ' + s.textContent] = true; });
  function runnable(s) { return !s.type || /^(text|application)\/javascript$|^module$/i.test(s.type); }
  // A script already run with other parameters (Micro.blog's
  // conversation.js) can't run again in the same page.
  function clashes(doc, base) {
    var clash = false;
    each(doc.querySelectorAll('[data-dnui-main] script[src]'), function (s) {
      var u = new URL(s.getAttribute('src'), base), here = u.origin + u.pathname;
      if (ran[u.href]) return;
      Object.keys(ran).forEach(function (k) {
        if (k.charAt(0) === 't' && k.charAt(1) === ' ') return;
        try { var o = new URL(k); if (o.origin + o.pathname === here) clash = true; } catch (_) {}
      });
    });
    return clash;
  }
  function run(list, base) {
    return list.reduce(function (chain, s) {
      return chain.then(function () {
        if (!runnable(s)) return;
        // In the page (the new part, a shared block), or the next page's
        // own, to add at the end.
        var placed = document.documentElement.contains(s);
        var src = s.getAttribute('src'), key = src ? new URL(src, base).href : 't ' + s.textContent;
        if (ran[key] && (src || !placed)) { if (placed) s.parentNode.removeChild(s); return; }
        ran[key] = true;
        var n = document.createElement('script');
        each(s.attributes, function (a) { n.setAttribute(a.name, a.value); });
        function put() { if (placed) s.parentNode.replaceChild(n, s); else document.body.appendChild(n); }
        if (!src) { n.textContent = s.textContent; put(); return; }
        n.src = key;
        n.async = false;
        // Scripts written for a loading page write into it where they are.
        var write = document.write, writeln = document.writeln;
        return new Promise(function (done) {
          var finish = function () { document.write = write; document.writeln = writeln; done(); };
          document.write = function () { n.insertAdjacentHTML('beforebegin', Array.prototype.join.call(arguments, '')); };
          document.writeln = function () { document.write(Array.prototype.join.call(arguments, '') + '\n'); };
          n.onload = n.onerror = finish;
          setTimeout(finish, 8000);
          put();
        });
      });
    }, Promise.resolve());
  }

  // Links outside the page's own part mark the page that's showing.
  function markCurrent() {
    var here = location.pathname.replace(/index\.html?$/i, '');
    each(document.querySelectorAll('a[href]'), function (a) {
      if (a.closest('[data-dnui-main]')) return;
      var url = new URL(a.href, location.href);
      var on = url.origin === location.origin && url.pathname.replace(/index\.html?$/i, '') === here && !url.hash && url.search === location.search;
      if (on) a.setAttribute('aria-current', 'page');
      else if (a.getAttribute('aria-current') === 'page') a.removeAttribute('aria-current');
    });
  }

  // Tells screen readers the page changed.
  var notice = document.createElement('div');
  notice.setAttribute('aria-live', 'polite');
  notice.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  document.body.appendChild(notice);

  function save() {
    try { history.replaceState({ dnuiPage: true, n: (history.state && history.state.n) || 0, y: window.scrollY }, ''); } catch (_) {}
  }

  function show(doc, next, url, push, y, back) {
    var style = next.getAttribute('data-dnui-main') || main.getAttribute('data-dnui-main') || 'none';
    var styles = addStyles(doc, url.href);
    var hrefs = doc.querySelectorAll('script');
    return styles.ready.then(function () {
      if (push) {
        save();
        history.pushState({ dnuiPage: true, n: ++step, y: 0 }, '', url.href);
      }
      var fresh, swapped = false, added = [];
      function swap() {
        if (swapped) return;
        swapped = true;
        each(main.querySelectorAll('video, audio'), function (m) { try { m.pause(); } catch (_) {} });
        signal(main, 'dnui:viewhide');
        fresh = document.importNode(next, true);
        added = applyShared(doc, next);
        main.parentNode.replaceChild(fresh, main);
        main = fresh;
        dropStyles(styles.wanted);
        applyHead(doc, url);
        applyBody(doc);
        markCurrent();
        var id = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
        var spot = id ? document.getElementById(id) : null;
        if (spot) spot.scrollIntoView();
        else window.scrollTo(0, y || 0);
      }
      function done() {
        root.removeAttribute('data-dnui-vt');
        root.removeAttribute('data-dnui-back');
      }
      if (style !== 'none' && document.startViewTransition && !reduced()) {
        root.setAttribute('data-dnui-vt', style);
        if (back) root.setAttribute('data-dnui-back', '');
        var t = document.startViewTransition(swap);
        t.finished.then(done, done);
        // A page that isn't drawing never takes the picture the transition waits for.
        setTimeout(function () { if (!swapped) { try { t.skipTransition(); } catch (_) {} swap(); done(); } }, 400);
        return (t.updateCallbackDone || Promise.resolve()).then(function () { swap(); return { fresh: fresh, added: added }; },
                                                                   function () { swap(); return { fresh: fresh, added: added }; });
      }
      swap();
      return { fresh: fresh, added: added };
    }).then(function (shown) {
      // The new part's scripts, then those the page has that this one hasn't.
      var outside = [];
      each(hrefs, function (s) { if (!s.closest('[data-dnui-main]') && !s.closest('[data-dnui-shared]')) outside.push(s); });
      var list = Array.prototype.slice.call(shown.fresh.querySelectorAll('script'));
      shown.added.forEach(function (el) { list = list.concat(Array.prototype.slice.call(el.querySelectorAll('script'))); });
      return run(outside, url.href).then(function () { return run(list, url.href); }).then(function () {
        signal(shown.fresh, 'dnui:viewadded');
        shown.added.forEach(function (el) { signal(el, 'dnui:viewadded'); });
        signal(shown.fresh, 'dnui:viewshow');
        if (push) {
          var heading = shown.fresh.querySelector('h1') || shown.fresh.querySelector('h2');
          if (heading) {
            if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
            try { heading.focus({ preventScroll: true }); } catch (_) {}
          }
        }
        notice.textContent = document.title;
      });
    });
  }

  function go(url, push, y, back) {
    var token = loading = {};
    root.setAttribute('aria-busy', 'true');
    get(url.href).then(function (page) {
      if (loading !== token) return;
      var doc = new DOMParser().parseFromString(page.text, 'text/html');
      var next = doc.querySelector('[data-dnui-main]');
      if (!next || doc.querySelector('.dnui-view[data-dnui-views]') || clashes(doc, page.url)) throw new Error('whole page');
      var final = new URL(page.url);
      final.hash = url.hash;
      return show(doc, next, final, push, y, back);
    }).catch(function () {
      if (loading !== token) return;
      if (push) location.href = url.href; else location.reload();
    }).then(function () {
      if (loading === token) { loading = null; root.removeAttribute('aria-busy'); }
    });
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  history.replaceState({ dnuiPage: true, n: 0, y: window.scrollY }, '', location.href);
  window.addEventListener('pagehide', save);
  // What the server sent for this page, to compare shared blocks with.
  (window.requestIdleCallback || function (fn) { setTimeout(fn, 1200); })(function () {
    get(location.href).then(function (page) { if (!sent) remember(new DOMParser().parseFromString(page.text, 'text/html')); }, function () {});
  });

  // After a page group's router or any other handler.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var url = target(e.target.closest ? e.target.closest('a[href]') : null);
    if (!url) return;
    e.preventDefault();
    go(url, true, 0, false);
  });
  window.addEventListener('popstate', function (e) {
    var state = e.state;
    if (!state || !state.dnuiPage) return;
    var back = (state.n || 0) < step;
    step = state.n || 0;
    go(new URL(location.href), false, state.y || 0, back);
  });
  // Pages are fetched as the pointer settles on their links.
  var saving = navigator.connection && navigator.connection.saveData, timer = null;
  function warm(e) {
    if (saving) return;
    var url = target(e.target.closest ? e.target.closest('a[href]') : null);
    clearTimeout(timer);
    if (url) timer = setTimeout(function () { get(url.href).catch(function () {}); }, e.type === 'touchstart' ? 0 : 80);
  }
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('touchstart', warm, { passive: true });
  document.addEventListener('focusin', warm);
  markCurrent();
})();