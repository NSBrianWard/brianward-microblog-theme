(function () {
  if (window.__dnuiSettings) return;
  window.__dnuiSettings = true;
  var TOGGLE = '[data-dnui-settings-toggle]', PANEL = '[data-dnui-settings]';
  var root = document.documentElement, shown = false, items = [], sheet = null, panel = null, toggle = null, home = null, kept = null, done = 0;
  var CURVE = 'cubic-bezier(.2,.8,.2,1)', TIME = 520, R = 22;
  function quick() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  var none = /^(transparent|rgba\(0, 0, 0, 0\))$/;
  // The page's own background (not the field it's drawn back onto).
  function paper() {
    var b = document.body.style, h = root.style, bb = b.getPropertyValue('background'), bp = b.getPropertyPriority('background'), hb = h.getPropertyValue('background'), hp = h.getPropertyPriority('background');
    b.removeProperty('background'); h.removeProperty('background');
    var cs = getComputedStyle(document.body), colour = cs.backgroundColor, image = cs.backgroundImage;
    if (none.test(colour)) colour = getComputedStyle(root).backgroundColor;
    if (none.test(colour)) colour = 'Canvas';
    if (bb) b.setProperty('background', bb, bp);
    if (hb) h.setProperty('background', hb, hp);
    return { colour: colour, image: image };
  }
  function colour() {
    if (!sheet) return;
    var p = paper();
    sheet.style.backgroundColor = p.colour;
    sheet.style.backgroundImage = p.image;
    root.style.setProperty('background', 'color-mix(in oklab,' + p.colour + ' 78%,black)', 'important');
  }
  // What's drawn back: each of the page's parts at the top (inside any
  // that only group others, drawing nothing of their own).
  function parts(parent, out) {
    Array.prototype.forEach.call(parent.children, function (el) {
      if (el === panel || el === sheet || /^(SCRIPT|STYLE|TEMPLATE|LINK|DIALOG|NOSCRIPT)$/.test(el.tagName)) return;
      var cs = getComputedStyle(el);
      if (cs.display === 'contents') return parts(el, out);
      if (cs.display === 'none') return;
      out.push(el);
    });
    return out;
  }
  function wait(fn) { clearTimeout(done); done = setTimeout(fn, quick() ? 0 : TIME); }
  function stop(e) { if (!(panel && panel.contains(e.target))) e.preventDefault(); }
  function open(b) {
    panel = document.querySelector(PANEL);
    if (!panel || shown) return;
    clearTimeout(done);
    if (items.length) finish();
    toggle = b; shown = true;
    // At the page's top level while it shows (an ancestor drawn back, or
    // with a filter, would carry it along).
    if (panel.parentNode !== document.body) { home = [panel.parentNode, panel.nextSibling]; document.body.appendChild(panel); }
    var W = innerWidth, H = innerHeight, room = panel.offsetHeight + 40, top = Math.max(14, Math.round(H * .025));
    var s = Math.max(.55, Math.min(.9, (H - room - top) / H)), tx = W * (1 - s) / 2, ty = top;
    root.style.setProperty('--dnui-settings-bottom', Math.max(8, Math.round((H - ty - H * s - panel.offsetHeight) / 2)) + 'px');
    kept = { html: [root.style.getPropertyValue('background'), root.style.getPropertyPriority('background')],
             body: [document.body.style.getPropertyValue('background'), document.body.style.getPropertyPriority('background')] };
    sheet = document.createElement('div');
    sheet.className = 'dnui-settings-sheet';
    sheet.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(sheet, document.body.firstChild);
    colour();
    // (Over the site's own, however firmly it puts them.)
    document.body.style.setProperty('background', 'transparent', 'important');
    items = parts(document.body, []).map(function (el) {
      var st = el.style, cs = getComputedStyle(el), own = cs.transform;
      var was = { el: el, transform: st.transform, origin: st.transformOrigin, clip: st.clipPath, transition: st.transition };
      st.transition = 'none'; st.transform = 'none';
      var r = el.getBoundingClientRect(), o = cs.transformOrigin.split(' ').map(parseFloat);
      st.transform = was.transform;
      var vx = r.left + (o[0] || 0), vy = r.top + (o[1] || 0), mine = own && own !== 'none' ? ' ' + own : '';
      was.from = (own && own !== 'none') ? own : 'translate(0px,0px) scale(1)';
      was.to = 'translate(' + (tx + (s - 1) * vx).toFixed(2) + 'px,' + (ty + (s - 1) * vy).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')' + mine;
      // Cut to the window, its corners rounding as it draws back (not
      // for a part already turned some way of its own).
      was.cut = !mine ? function (round) {
        return 'inset(' + (-r.top).toFixed(1) + 'px ' + (r.right - W).toFixed(1) + 'px ' + (r.bottom - H).toFixed(1) + 'px ' + (-r.left).toFixed(1) + 'px round ' + round + 'px)';
      } : null;
      return was;
    });
    items.push({ el: sheet, transform: '', origin: '', clip: '', transition: '', from: 'translate(0px,0px) scale(1)',
                 to: 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')', cut: null, sheet: true });
    items.forEach(function (it) {
      var st = it.el.style;
      st.transition = 'none'; st.transform = it.from;
      if (it.cut) st.clipPath = it.cut(0);
      if (it.sheet) { st.borderRadius = '0px'; st.boxShadow = '0 0 0 rgb(0 0 0/0)'; }
    });
    void document.body.offsetWidth;
    var t = quick() ? 'none' : 'transform ' + TIME + 'ms ' + CURVE + ',clip-path ' + TIME + 'ms ' + CURVE + ',border-radius ' + TIME + 'ms ' + CURVE + ',box-shadow ' + TIME + 'ms ' + CURVE;
    items.forEach(function (it) {
      var st = it.el.style;
      st.transition = t; st.transform = it.to;
      if (it.cut) st.clipPath = it.cut(R / s);
      if (it.sheet) { st.borderRadius = (R / s) + 'px'; st.boxShadow = '0 40px 90px -30px rgb(0 0 0/.55),0 12px 30px -12px rgb(0 0 0/.3)'; }
    });
    root.classList.add('dnui-settings-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    window.addEventListener('wheel', stop, { passive: false });
    window.addEventListener('touchmove', stop, { passive: false });
    var first = panel.querySelector('button, a[href], input, select, [tabindex]:not([tabindex="-1"])');
    if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (_) {} }, 60);
  }
  function close(focus, then) {
    if (!shown) return;
    shown = false;
    root.classList.remove('dnui-settings-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    window.removeEventListener('wheel', stop, { passive: false });
    window.removeEventListener('touchmove', stop, { passive: false });
    items.forEach(function (it) {
      var st = it.el.style;
      st.transform = it.from;
      if (it.cut) st.clipPath = it.cut(0);
      if (it.sheet) { st.borderRadius = '0px'; st.boxShadow = '0 0 0 rgb(0 0 0/0)'; }
    });
    if (focus && toggle && toggle.focus) try { toggle.focus({ preventScroll: true }); } catch (_) {}
    wait(function () { finish(); if (then) then(); });
  }
  // Each part as it was, the panel back where it lives.
  function finish() {
    items.forEach(function (it) {
      var st = it.el.style;
      st.transition = it.transition; st.transform = it.transform; st.transformOrigin = it.origin; st.clipPath = it.clip;
    });
    items = [];
    if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet);
    sheet = null;
    if (kept) {
      [[root, kept.html], [document.body, kept.body]].forEach(function (k) {
        if (k[1][0]) k[0].style.setProperty('background', k[1][0], k[1][1]); else k[0].style.removeProperty('background');
      });
      kept = null;
    }
    root.style.removeProperty('--dnui-settings-bottom');
    if (home && panel) { var at = home[0]; if (at && at.isConnected) at.insertBefore(panel, home[1] && home[1].parentNode === at ? home[1] : null); }
    home = null;
    // (What measures the page can again: it's its own size.)
    document.dispatchEvent(new CustomEvent('dnui:settingsclosed'));
  }
  // A click on the page (not on the settings) brings it forward, then does
  // what it was for (a link opens, a button presses) once the page is
  // itself again; a click on nothing in particular only brings it forward.
  // A tap (touch or pen) only closes it: a finger reaches for the page to
  // put the settings away, not to press whatever lay under it.
  var touched = false;
  document.addEventListener('pointerdown', function (e) { touched = e.pointerType === 'touch' || e.pointerType === 'pen'; }, true);
  var ACT = 'a[href], button, input, select, textarea, label, summary, [role=button], [role=link], [role=tab], [onclick], [tabindex]:not([tabindex="-1"])';
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(TOGGLE);
    if (b) { e.preventDefault(); e.stopPropagation(); if (shown) close(true); else open(b); return; }
    if (!shown || (panel && panel.contains(e.target))) {
      // A colour chosen: the page's card and the field around it follow.
      if (shown) { setTimeout(colour, 30); setTimeout(colour, 450); }
      return;
    }
    e.preventDefault(); e.stopPropagation();
    // (Safari calls a tap's click a mouse's: the press before it says.)
    var tap = touched || e.pointerType === 'touch' || e.pointerType === 'pen';
    var act = !tap && e.target.closest && e.target.closest(ACT);
    if (act && act.closest('.dnui-settings-sheet')) act = null;
    var how = { bubbles: true, cancelable: true, view: window, button: e.button, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey };
    close(false, act ? function () {
      if (!act.isConnected) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(act.tagName)) { try { act.focus(); } catch (_) {} }
      if (act.tagName === 'INPUT' && /^(text|search|email|url|tel|password|number)$/i.test(act.type)) return;
      act.dispatchEvent(new MouseEvent('click', how));
    } : null);
  }, true);
  document.addEventListener('keydown', function (e) { if (shown && e.key === 'Escape') { e.preventDefault(); close(true); } });
  // A window made narrower or wider (not a phone's bars coming and going).
  var wide = innerWidth;
  window.addEventListener('resize', function () { if (innerWidth !== wide) { wide = innerWidth; if (shown) close(false); } });
  window.addEventListener('popstate', function () { if (shown) close(false); });
  // A page loaded in place: closed, and its buttons say so.
  document.addEventListener('dnui:viewswap', function () { if (shown) { shown = true; close(false); } });
})();