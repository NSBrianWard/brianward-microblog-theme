(function () {
  // In a page group, the target in the element's own view comes first.
  function targetOf(el) {
    var sel = el.getAttribute('data-dnui-target');
    if (!sel) return el;
    var view = el.closest ? el.closest('.dnui-view') : null;
    return (view && view.querySelector(sel)) || document.querySelector(sel);
  }
  function reduced() {
    return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  // Plays an attention effect from the start, even if it's playing.
  function play(el, effect) {
    if (reduced()) return;
    var name = 'dnui-play-' + effect;
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
    el.addEventListener('animationend', function done() {
      el.classList.remove(name);
      el.removeEventListener('animationend', done);
    });
  }
  function setShown(target, shown) {
    target.hidden = !shown;
    Array.prototype.forEach.call(document.querySelectorAll('[aria-controls="' + target.id + '"][aria-expanded]'), function (b) {
      b.setAttribute('aria-expanded', shown ? 'true' : 'false');
    });
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-dnui-do]') : null;
    if (!el) return;
    var target = targetOf(el);
    if (!target) return;
    var action = el.getAttribute('data-dnui-do');
    // A link (or a button in a form) with an action does that instead.
    if (e.target.closest('a, button')) e.preventDefault();
    if (action === 'show') setShown(target, true);
    else if (action === 'hide') setShown(target, false);
    else if (action === 'toggle') setShown(target, target.hidden);
    else if (action === 'scroll') {
      target.hidden = false;
      target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    } else if (action === 'open-dialog' && target.showModal) { if (!target.open) target.showModal(); }
    else if (action === 'close-dialog') { var d = target.closest ? target.closest('dialog') : null; if (d && d.open) d.close(); }
    else if (action === 'toggle-class') target.classList.toggle(el.getAttribute('data-dnui-class') || 'is-active');
    else if (action === 'page-class') document.body.classList.toggle(el.getAttribute('data-dnui-class') || 'is-active');
    else if (action === 'animate') play(target, el.getAttribute('data-dnui-effect') || 'pulse');
  });
  var attention = { pulse: 1, shake: 1, wobble: 1 };
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var effect = entry.target.getAttribute('data-dnui-reveal');
      if (attention[effect]) play(entry.target, effect); else entry.target.classList.remove('dnui-waiting');
      seen.unobserve(entry.target);
    });
  }, { threshold: 0.15 }) : null;
  // Each element once (a page group's router brings in more views).
  function watch(root) {
    if (!seen) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-dnui-reveal]'), function (el) {
      if (el.__dnuiReady) return;
      el.__dnuiReady = true;
      if (!attention[el.getAttribute('data-dnui-reveal')]) el.classList.add('dnui-waiting');
      seen.observe(el);
    });
  }
  watch(document);
  document.addEventListener('dnui:viewadded', function (e) { watch(e.target); });
})();