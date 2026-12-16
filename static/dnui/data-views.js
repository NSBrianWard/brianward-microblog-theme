(function () {
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // {{{field}}} or {{field}}, as DukeNukemUIDocument.fill reads them.
  var FIELD = /\{\{\{\s*([^}]+?)\s*\}\}\}|\{\{\s*([^}]+?)\s*\}\}/g;
  function value(row, f) { var v = row[f]; return v === null || v === undefined ? '' : String(v); }
  function fill(t, row) { return t.replace(FIELD, function (_, a, b) { return value(row, a || b); }); }
  function text(v) {
    if (v === null || v === undefined) return '';
    if (Array.isArray(v)) return v.map(text).join(', ');
    return String(v);
  }
  // A list keeps its items (for a repeat) next to its text.
  function flatten(v, prefix, row) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.keys(v).forEach(function (k) { flatten(v[k], prefix ? prefix + '.' + k : k, row); });
    } else {
      row[prefix] = text(v);
      if (Array.isArray(v)) row['@list:' + prefix] = v;
    }
  }
  function toRow(item) {
    var row = {};
    flatten(item, item && typeof item === 'object' && !Array.isArray(item) ? '' : 'value', row);
    return row;
  }
  // A list field's items as rows (see DataTable.listItems).
  function items(row, field, separator) {
    var up = '', name = String(field).trim();
    while (name.indexOf('../') === 0) { up += '../'; name = name.slice(3); }
    var list = row[up + '@list:' + name];
    if (Array.isArray(list)) return list.map(toRow);
    return value(row, up + name).split(separator || ',').map(function (s) { return s.trim(); })
      .filter(function (s) { return s; }).map(function (s) { return { value: s }; });
  }
  function inner(item, outer, index) {
    var row = {};
    Object.keys(item).forEach(function (k) { row[k] = item[k]; });
    Object.keys(outer).forEach(function (k) { row['../' + k] = outer[k]; });
    row['@index'] = String(index + 1);
    return row;
  }

  // Rich text, made safe as RichText.swift makes it.
  var KEEP = /^(A|B|STRONG|I|EM|U|S|DEL|INS|MARK|SMALL|SUB|SUP|CODE|PRE|KBD|BR|HR|P|UL|OL|LI|BLOCKQUOTE|SPAN|H[1-6])$/;
  var DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|NOSCRIPT|TEXTAREA|TITLE|SVG|MATH|SELECT|XMP|HEAD|FRAMESET|FRAME|NOEMBED|NOFRAMES|APPLET)$/i;
  function safeURL(u) {
    var l = String(u).toLowerCase().replace(/[\s\x00-\x1f]/g, '');
    if (/^(javascript|vbscript):/.test(l)) return false;
    return l.indexOf('data:') !== 0 || /^data:image\/(png|jpeg|jpg|gif|webp|avif)/.test(l);
  }
  function scrub(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (c) {
      if (c.nodeType === 3) return;
      if (c.nodeType !== 1 || DROP.test(c.tagName)) { c.remove(); return; }
      scrub(c);
      if (!KEEP.test(c.tagName)) {
        while (c.firstChild) node.insertBefore(c.firstChild, c);
        c.remove();
        return;
      }
      Array.prototype.slice.call(c.attributes).forEach(function (a) {
        var keep = c.tagName === 'A' && (a.name === 'title' || (a.name === 'href' && safeURL(a.value)));
        if (!keep) c.removeAttribute(a.name);
      });
    });
  }
  function sanitize(html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    scrub(t.content);
    var d = document.createElement('div');
    d.appendChild(t.content);
    return d.innerHTML;
  }
  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) { codes.push('<code>' + esc(c) + '</code>'); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) { return '<a href="/' + (safeURL(u) ? u : '#') + '">' + t + '</a>'; })
      .replace(/\*\*(?=\S)([^*]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(?=\S)([^*]*?\S)\*/g, '<em>$1</em>')
      .replace(/~~(?=\S)([^~]*?\S)~~/g, '<del>$1</del>')
      .replace(/\+\+(?=\S)([^+]*?\S)\+\+/g, '<u>$1</u>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return codes[+i]; }).replace(/\n/g, '<br />');
  }
  function markdown(t) {
    var lines = String(t).replace(/\r\n?/g, '\n').split('\n'), out = [], bare = false, i = 0, m;
    var start = /^(```|#{1,6} |>|[-*+] |\d{1,9}[.)] )|^([-*_] *){3,}$/;
    while (i < lines.length) {
      var line = lines[i].trim();
      if (!line) { i++; continue; }
      if (line.indexOf('```') === 0) {
        var code = [];
        for (i++; i < lines.length && lines[i].trim().indexOf('```') !== 0; i++) code.push(lines[i]);
        i++;
        out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
      } else if ((m = /^(#{1,6}) (.*)$/.exec(line))) {
        out.push('<h' + m[1].length + '>' + inline(m[2].trim()) + '</h' + m[1].length + '>'); i++;
      } else if (/^([-*_] *){3,}$/.test(line)) {
        out.push('<hr />'); i++;
      } else if (/^([-*+] |\d{1,9}[.)] )/.test(line)) {
        var ordered = !/^[-*+] /.test(line), list = [], re = ordered ? /^\d{1,9}[.)] (.*)$/ : /^[-*+] (.*)$/;
        while (i < lines.length && (m = re.exec(lines[i].trim()))) { list.push('<li>' + inline(m[1]) + '</li>'); i++; }
        out.push((ordered ? '<ol>' : '<ul>') + list.join('') + (ordered ? '</ol>' : '</ul>'));
      } else if (line[0] === '>') {
        var quoted = [];
        while (i < lines.length && lines[i].trim()[0] === '>') { quoted.push(lines[i].trim().replace(/^> ?/, '')); i++; }
        out.push('<blockquote><p>' + inline(quoted.join('\n')) + '</p></blockquote>');
      } else {
        var para = [];
        while (i < lines.length && lines[i].trim() && !(para.length && start.test(lines[i].trim()))) { para.push(lines[i].trim()); i++; }
        if (!out.length) bare = true;
        out.push(out.length ? '<p>' + inline(para.join('\n')) + '</p>' : inline(para.join('\n')));
      }
    }
    if (bare && out.length > 1) out[0] = '<p>' + out[0] + '</p>';
    return out.join('');
  }
  // A value made safe for CSS (see RichText.cssValue).
  function css(v, inURL) {
    v = String(v).replace(/[\x00-\x1f\x7f]/g, '');
    if (/expression|javascript:|vbscript:|@import|behavior|-moz-binding/i.test(v)) return '';
    if (inURL) {
      if (!safeURL(v)) return '';
      return v.replace(/[()\s"'\\;{}<>`]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); });
    }
    v = v.replace(/\/\*|\*\//g, '').replace(/[;{}<>"'\\`]/g, '');
    var depth = 0, ok = true;
    for (var i = 0; i < v.length && ok; i++) { if (v[i] === '(') depth++; else if (v[i] === ')' && --depth < 0) ok = false; }
    return ok && !depth ? v : v.replace(/[()]/g, '');
  }
  function fillCSS(t, row) {
    var out = '', last = 0;
    t.replace(FIELD, function (match, a, b, at) {
      out += t.slice(last, at);
      out += css(value(row, a || b), /url\(\s*["']?\s*$/i.test(out));
      last = at + match.length;
    });
    return out + t.slice(last);
  }
  var URLS = /^(href|src|srcset|poster|action|formaction|cite|data|background|xlink:href)$/i;
  // A text with markup in it: {{{field}}} as safe HTML, and in Markdown
  // each {{field}} as Markdown.
  function richHTML(t, row, md) {
    var out = '', pending = '', last = 0, rich = false;
    t.replace(FIELD, function (match, a, b, at) {
      pending += t.slice(last, at);
      last = at + match.length;
      if (a) { out += esc(pending) + sanitize(value(row, a)); pending = ''; rich = true; }
      else if (md) { out += esc(pending) + markdown(value(row, b)); pending = ''; rich = true; }
      else pending += value(row, b);
    });
    return rich ? out + esc(pending + t.slice(last)) : null;
  }

  // Fills a cell in for a row: its text, attributes and own CSS, leaving
  // out what doesn't show, and repeating what repeats for a list.
  function fillIn(parent, row, md) {
    Array.prototype.slice.call(parent.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        if (n.data.indexOf('{{') < 0) return;
        var html = richHTML(n.data, row, md);
        if (html === null) { n.data = fill(n.data, row); return; }
        var t = document.createElement('template');
        t.innerHTML = html;
        n.parentNode.replaceChild(t.content, n);
        return;
      }
      if (n.nodeType !== 1) return;
      if (n.hasAttribute('data-dnui-repeat')) {
        var r = {};
        try { r = JSON.parse(n.getAttribute('data-dnui-repeat')); } catch (e) {}
        n.removeAttribute('data-dnui-repeat');
        items(row, r.field || '', r.separator).forEach(function (item, index) {
          var copy = n.cloneNode(true), holder = document.createElement('template');
          holder.content.appendChild(copy);
          fillIn(holder.content, inner(item, row, index), md);
          parent.insertBefore(holder.content, n);
        });
        n.remove();
        return;
      }
      if (n.hasAttribute('data-dnui-if')) {
        var c = {};
        try { c = JSON.parse(n.getAttribute('data-dnui-if')); } catch (e) {}
        if (!holds(c, row)) { n.remove(); return; }
        n.removeAttribute('data-dnui-if');
      }
      var markdownHere = md || n.hasAttribute('data-dnui-markdown');
      n.removeAttribute('data-dnui-markdown');
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        if (a.value.indexOf('{{') < 0) return;
        var v = a.name === 'style' ? fillCSS(a.value, row) : fill(a.value, row);
        if (URLS.test(a.name) && !safeURL(v)) v = '#';
        n.setAttribute(a.name, v);
      });
      fillIn(n.tagName === 'TEMPLATE' ? n.content : n, row, markdownHere);
    });
  }
  // `interviews[0].articles`: follow keys and indexes to the list.
  function at(data, path) {
    var parts = path.replace(/\[(\d+)\]/g, '.$1').split('.');
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === '') continue;
      if (data === null || typeof data !== 'object') return null;
      data = Array.isArray(data) ? data[+parts[i]] : data[parts[i]];
    }
    return data === undefined ? null : data;
  }
  function rowsFromJSON(data, path) {
    if (path) data = at(data, path);
    var items = Array.isArray(data) ? data : null;
    if (!items && data && typeof data === 'object') {
      var keys = Object.keys(data).sort();
      for (var i = 0; i < keys.length && !items; i++) if (Array.isArray(data[keys[i]])) items = data[keys[i]];
    }
    return (items || []).map(toRow);
  }
  function rowsFromCSV(t) {
    var records = [], field = '', record = [], quoted = false, sep = /\t/.test(t.split('\n')[0]) && !/,/.test(t.split('\n')[0]) ? '\t' : ',';
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (quoted) {
        if (c === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
      } else if (c === '"') quoted = true;
      else if (c === sep) { record.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        record.push(field); field = '';
        if (!(record.length === 1 && record[0] === '')) records.push(record);
        record = [];
      } else field += c;
    }
    if (field || record.length) { record.push(field); records.push(record); }
    var head = records.shift() || [];
    return records.map(function (r) { var row = {}; head.forEach(function (h, j) { row[h.trim()] = r[j] || ''; }); return row; });
  }
  function arrange(rows, s) {
    if (s.sort) {
      var desc = s.sort[0] === '-', f = desc ? s.sort.slice(1) : s.sort;
      rows.sort(function (a, b) {
        var x = a[f] || '', y = b[f] || '', p = parseFloat(x), q = parseFloat(y);
        var o = !isNaN(p) && !isNaN(q) && String(p) === x.trim() && String(q) === y.trim() ? p - q : x.localeCompare(y, undefined, { numeric: true });
        return desc ? -o : o;
      });
    }
    if (s.limit) rows = rows.slice(0, s.limit);
    return rows;
  }
  // Leaves out what a row's values say shouldn't show (see ShowCondition).
  function holds(c, row) {
    var v = String(row[c.field] == null ? '' : row[c.field]).trim(), want = String(c.value || '').trim();
    if (!c.field) return true;
    if (c.test === 'empty') return v === '';
    if (c.test === 'equals') return v === want;
    if (c.test === 'notEquals') return v !== want;
    if (c.test === 'includes') {
      var items = Array.isArray(row[c.field]) ? row[c.field] : v.split(',');
      return items.some(function (item) { return String(item == null ? '' : item).trim().toLowerCase() === want.toLowerCase(); });
    }
    return v !== '';
  }
  function state(view, kind, on) {
    var el = view.querySelector(':scope > [data-dnui-state="' + kind + '"]');
    if (el) el.hidden = !on;
  }

  function setUp(view) {
    var s = JSON.parse(view.getAttribute('data-dnui-view') || '{}');
    var shown = s.pageSize || Infinity, query = '';
    var more = null, search = null;

    function rows() { return Array.prototype.filter.call(view.children, function (c) { return c.hasAttribute('data-dnui-row'); }); }
    function update() {
      var visible = 0, matching = 0;
      rows().forEach(function (r) {
        var match = !query || r.textContent.toLowerCase().indexOf(query) >= 0;
        if (match) matching++;
        var show = match && matching <= shown;
        r.hidden = !show;
        if (show) visible++;
      });
      // A group heading shows while one of its rows does.
      var heading = null, any = false;
      Array.prototype.forEach.call(view.children, function (c) {
        if (c.hasAttribute('data-dnui-group-heading')) { if (heading) heading.hidden = !any; heading = c; any = false; }
        else if (c.hasAttribute('data-dnui-row') && !c.hidden) any = true;
      });
      if (heading) heading.hidden = !any;
      state(view, 'empty', matching === 0 && !view.hasAttribute('data-dnui-loading'));
      if (more) more.hidden = matching <= shown;
    }

    if (s.search) {
      search = document.createElement('input');
      search.type = 'search';
      search.className = 'dnui-data-search';
      search.placeholder = 'Search';
      search.setAttribute('aria-label', 'Search');
      search.addEventListener('input', function () {
        query = search.value.trim().toLowerCase();
        shown = s.pageSize || Infinity;
        update();
      });
      view.parentNode.insertBefore(search, view);
    }
    if (s.pageSize) {
      more = document.createElement('button');
      more.type = 'button';
      more.className = 'dnui-data-more';
      more.textContent = 'Show more';
      more.addEventListener('click', function () { shown += s.pageSize; update(); });
      view.parentNode.insertBefore(more, view.nextSibling);
    }

    if (s.url) {
      var template = view.querySelector(':scope > template[data-dnui-cell]');
      var cell = template ? template.innerHTML : '';
      var load = function () {
        view.setAttribute('data-dnui-loading', '');
        if (!rows().length) state(view, 'loading', true);
        fetch(s.url, { cache: 'no-store' }).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.text();
        }).then(function (t) {
          var trimmed = t.trim(), data = trimmed[0] === '[' || trimmed[0] === '{' ? rowsFromJSON(JSON.parse(trimmed), s.path) : rowsFromCSV(t);
          rows().forEach(function (r) { r.remove(); });
          Array.prototype.forEach.call(view.querySelectorAll(':scope > [data-dnui-group-heading]'), function (h) { h.remove(); });
          var html = '', group = null, index = 0;
          // Related data: only the rows that match the page's own.
          if (s.where) data = data.filter(function (row) { return holds(s.where, row); });
          arrange(data, s).forEach(function (row) {
            if (s.outer) Object.keys(s.outer).forEach(function (k) { row['../' + k] = s.outer[k]; });
            row['@index'] = String(++index);
            if (s.group && row[s.group] !== group) {
              group = row[s.group];
              html += '<h3 class="dnui-data-group" data-dnui-group-heading>' + esc(group || 'Other') + '</h3>';
            }
            var holder = document.createElement('template');
            holder.innerHTML = cell;
            fillIn(holder.content, row, false);
            Array.prototype.forEach.call(holder.content.children, function (c) { c.setAttribute('data-dnui-row', ''); });
            var wrap = document.createElement('div');
            wrap.appendChild(holder.content);
            html += wrap.innerHTML;
          });
          if (template) template.insertAdjacentHTML('beforebegin', html); else view.insertAdjacentHTML('beforeend', html);
          view.removeAttribute('data-dnui-loading');
          state(view, 'loading', false);
          state(view, 'error', false);
          update();
        }).catch(function () {
          view.removeAttribute('data-dnui-loading');
          state(view, 'loading', false);
          state(view, 'error', !rows().length);
          update();
        });
      };
      load();
      if (s.refresh) setInterval(load, s.refresh * 1000);
    }
    update();
  }

  // Each view once (a page group's router brings in more views).
  function start(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-dnui-view]'), function (v) {
      if (!v.__dnuiReady) { v.__dnuiReady = true; setUp(v); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { start(); }); else start();
  document.addEventListener('dnui:viewadded', function (e) { start(e.target); });
})();