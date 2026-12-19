(function () {
  var V = window.__dnuiVisitor;
  if (!V || V.ready) return;
  V.ready = true;
  var SEL = '[data-dnui-visitor]';
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  // A colour's hue and how strong it is, as the presets have them (OKLCH).
  function hueOf(hex) {
    var c = [1, 3, 5].map(function (i) { var x = parseInt(hex.substr(i, 2), 16) / 255; return x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
    var l = Math.cbrt(.4122214708 * c[0] + .5363325363 * c[1] + .0514459929 * c[2]);
    var m = Math.cbrt(.2119034982 * c[0] + .6806995451 * c[1] + .1073969566 * c[2]);
    var s = Math.cbrt(.0883024619 * c[0] + .2817188376 * c[1] + .6299787005 * c[2]);
    var a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, b = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return (Math.round(((Math.atan2(b, a) * 180 / Math.PI) + 360) % 360 * 10) / 10) + ' ' + (Math.round(Math.min(.22, Math.hypot(a, b)) * 1000) / 1000);
  }
  function mark() {
    each(document.querySelectorAll(SEL), function (el) {
      var now = V.get(el.getAttribute('data-dnui-visitor'));
      if (el.tagName === 'SELECT') { el.value = now; return; }
      var known = false;
      each(el.querySelectorAll('[data-dnui-visitor-value]'), function (b) {
        var on = b.getAttribute('data-dnui-visitor-value') === now;
        if (on) known = true;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var any = el.querySelector('input[type=color]');
      if (any) {
        any.toggleAttribute('data-dnui-chosen', !known);
        if (!known) { any.style.setProperty('--dnui-swatch', 'oklch(.64 ' + now.split(' ')[1] + ' ' + now.split(' ')[0] + ')'); } else any.style.removeProperty('--dnui-swatch');
        var hex = V.get('hex');
        if (hex && !known) any.value = hex;
      }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(SEL + ' [data-dnui-visitor-value]');
    if (b) V.set(b.closest(SEL).getAttribute('data-dnui-visitor'), b.getAttribute('data-dnui-visitor-value'));
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.matches && el.matches('select' + SEL)) V.set(el.getAttribute('data-dnui-visitor'), el.value);
  });
  // Any colour: followed as it's chosen.
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el.matches || !el.matches(SEL + ' input[type=color]')) return;
    V.set('hex', el.value);
    V.set('accent', hueOf(el.value));
  });
  document.addEventListener('dnui:visitor', mark);
  document.addEventListener('dnui:viewshow', mark);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark); else mark();
})();