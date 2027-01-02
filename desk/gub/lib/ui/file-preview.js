// Shared file preview — renders svg / html / json / raster images into a container.
//
// Loaded as a classic script (sets window.FilePreview) rather than an ES
// module: both forge and desk drive their pages with a classic app.js, and a
// deferred module would run *after* app.js, so the global wouldn't exist yet.
// Include this with a plain <script src="…/file-preview.js"> before app.js.
//
// The visual surface (centering, checkerboard, image sizing) is applied inline
// here so every app looks identical with zero per-nexus CSS. Each app owns only
// where its container sits (position/size) and its own Source|Preview chrome.
(function () {
  // The squares are mixed OUT OF the ground rather than set to a colour of
  // their own. The ground already follows the theme, so a fixed light grey
  // was a gentle step on a light page and a glare on a dark one -- the same
  // #d7dbe0 that is 1.2:1 against #eef0f2 stands at 12:1 against a dark
  // surface, which is a grid drawn on top of the photo rather than a
  // surface behind it.
  //
  // 11% of the ink is what the light pair already was, so light is unchanged
  // and dark now gets the same small step the other way. A checkerboard only
  // has to SAY "this is transparent"; it is never the thing being looked at.
  var SQUARE = 'color-mix(in srgb, var(--ws-ink, #1f2328) 11%, var(--ws-raise, #eef0f2))';
  var CHECKER =
    'background-color:var(--ws-raise, #eef0f2);' +
    'background-image:' +
      'linear-gradient(45deg,' + SQUARE + ' 25%,transparent 25%),' +
      'linear-gradient(-45deg,' + SQUARE + ' 25%,transparent 25%),' +
      'linear-gradient(45deg,transparent 75%,' + SQUARE + ' 75%),' +
      'linear-gradient(-45deg,transparent 75%,' + SQUARE + ' 75%);' +
    'background-size:18px 18px;' +
    'background-position:0 0,0 9px,9px -9px,-9px 0;';
  var IMG = 'width:100%;max-width:420px;height:auto;object-fit:contain';

  // zoom chrome for image-ish previews: fit / 1:1 / stepped zoom.
  // fit constrains to the surface; zoom sets explicit width from the
  // image's natural size (or its rendered size when intrinsic is unknown,
  // e.g. dimensionless svg). double-click toggles fit <-> 1:1.
  function attachZoom(el, img) {
    // el becomes a fixed frame (checkerboard + pinned controls); the image
    // lives in an inner scroller so panning never moves the buttons.
    // auto margins center the image AND keep every edge scroll-reachable
    // (flex centering makes the overflow's start side unreachable).
    el.style.overflow = 'hidden';
    el.style.position = 'relative';
    el.style.padding = '0';
    var scroller = document.createElement('div');
    scroller.style.cssText = 'position:absolute;inset:0;overflow:auto;display:flex;padding:20px;box-sizing:border-box';
    scroller.appendChild(img);
    el.appendChild(scroller);
    img.style.cssText = '';
    var mode = 'fit';        // 'fit' | number (scale factor vs natural)
    function base() { return img.naturalWidth || img.clientWidth || 420; }
    function apply() {
      if (mode === 'fit') {
        img.style.cssText = 'margin:auto;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain';
      } else {
        img.style.cssText = 'margin:auto;flex:none;max-width:none;max-height:none;height:auto;width:' +
          Math.round(base() * mode) + 'px';
      }
      pct.textContent = mode === 'fit' ? 'fit'
        : Math.round(mode * 100) + '%';
    }
    function effective() {
      return img.clientWidth / (base() || 1);
    }
    function step(dir) {
      var cur = mode === 'fit' ? effective() : mode;
      mode = Math.min(16, Math.max(0.05, cur * (dir > 0 ? 1.25 : 0.8)));
      apply();
    }
    var bar = document.createElement('div');
    bar.style.cssText = 'position:sticky;top:8px;margin-left:auto;align-self:flex-start;' +
      'display:inline-flex;align-items:center;gap:2px;background:var(--ws-ground, #fff);' +
      'border:1px solid var(--ws-line, #d0d7de);border-radius:8px;padding:2px 4px;' +
      'box-shadow:0 2px 8px rgba(31,35,40,.12);z-index:3;order:2;' +
      'font:12px -apple-system,BlinkMacSystemFont,sans-serif;user-select:none';
    function btn(label, title, fn) {
      var b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.style.cssText = 'all:unset;cursor:pointer;padding:2px 8px;border-radius:6px;color:var(--ws-mid, #57606a)';
      b.onmouseenter = function () { b.style.background = 'var(--ws-hover, #eaeef2)'; b.style.color = 'var(--ws-ink, #24292f)'; };
      b.onmouseleave = function () { b.style.background = ''; b.style.color = 'var(--ws-mid, #57606a)'; };
      b.addEventListener('click', fn);
      return b;
    }
    var pct = document.createElement('span');
    pct.style.cssText = 'padding:2px 6px;color:var(--ws-dim, #8b949e);font:11px ui-monospace,Menlo,monospace;min-width:34px;text-align:center';
    bar.appendChild(btn('\u2212', 'zoom out', function () { step(-1); }));
    bar.appendChild(pct);
    bar.appendChild(btn('+', 'zoom in', function () { step(1); }));
    bar.appendChild(btn('fit', 'fit to view', function () { mode = 'fit'; apply(); }));
    bar.appendChild(btn('1:1', 'actual size', function () { mode = 1; apply(); }));
    img.addEventListener('dblclick', function () {
      mode = mode === 'fit' ? 1 : 'fit';
      apply();
    });
    // shift-scroll zooms; plain scroll keeps panning the scroller
    el.addEventListener('wheel', function (ev) {
      if (!ev.shiftKey) return;
      ev.preventDefault();
      step((ev.deltaY || ev.deltaX) < 0 ? 1 : -1);
    }, { passive: false });
    // wrap so the bar floats over the image area without joining the flex flow
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;top:8px;right:12px;z-index:3';
    wrap.appendChild(bar);
    bar.style.position = 'static';
    bar.style.order = '';
    bar.style.marginLeft = '';
    el.appendChild(wrap);
    if (img.complete) apply();
    else img.addEventListener('load', apply, { once: true });
    apply();
  }

  // which files can render, by extension. null = source-only.
  //  svg / html / json render from their text; image needs a raw-byte url.
  function kind(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name || '');
    var ext = m ? m[1].toLowerCase() : '';
    if (ext === 'md' || ext === 'markdown') return 'md';
    if (ext === 'csv') return 'csv';
    if (ext === 'svg') return 'svg';
    if (ext === 'html' || ext === 'htm') return 'html';
    if (ext === 'json') return 'json';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'avif'].indexOf(ext) >= 0) return 'image';
    if (ext === 'pdf') return 'pdf';
    return null;
  }

  // md / csv styling, injected once — the container itself carries no CSS.
  var styled = false;
  function injectStyle() {
    if (styled) return;
    styled = true;
    var s = document.createElement('style');
    s.textContent =
      '.fp-md{max-width:74ch;padding:24px 32px;line-height:1.65}' +
      '.fp-md h1,.fp-md h2,.fp-md h3{border-bottom:1px solid var(--ws-line, #e2e7ee);padding-bottom:.3em}' +
      '.fp-md code{background:var(--ws-raise, #f2f4f7);padding:1px 5px;border-radius:5px;font:12px ui-monospace,monospace}' +
      '.fp-md pre{background:var(--ws-raise, #f6f8fa);border-radius:8px;padding:12px 14px;overflow:auto}' +
      '.fp-md pre code{background:none;padding:0}' +
      '.fp-md a{color:var(--ws-link, #0969da)}' +
      '.fp-md img{max-width:100%}' +
      '.fp-md blockquote{border-left:3px solid var(--ws-line, #d0d7de);margin-left:0;padding-left:14px;color:var(--ws-mid, #57606a)}' +
      '.fp-csv{border-collapse:collapse;margin:20px;font:12px ui-monospace,monospace}' +
      '.fp-csv th,.fp-csv td{border:1px solid var(--ws-line, #d0d7de);padding:5px 12px;text-align:left}' +
      '.fp-csv th{background:var(--ws-raise, #f6f8fa)}';
    document.head.appendChild(s);
  }

  // ---- json: a collapsible tree like the browser's native viewer ----
  //
  // tree view by default (every node toggles; collapsed nodes summarize
  // their size), a text view with the pretty-printed document for
  // select-and-copy, and expand/collapse-all. Colors follow the
  // github-light palette the source tab uses so the two tabs read as one.
  var J = {
    font: 'font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace',
    key: '#953800', str: '#0a3069', num: '#0550ae', bool: 'var(--ws-bad, #cf222e)',
    nul: '#6e7781', punc: 'var(--ws-mid, #57606a)', dim: 'var(--ws-dim, #8b949e)', line: 'var(--ws-hover, #eaeef2)'
  };
  var BIG = 400;  // nodes; above this, start with depth > 1 collapsed

  function countNodes(v, n) {
    n = n || { c: 0 };
    n.c++;
    if (v && typeof v === 'object') {
      var ks = Object.keys(v);
      for (var i = 0; i < ks.length && n.c <= BIG; i++) countNodes(v[ks[i]], n);
    }
    return n.c;
  }
  function span(text, color, extra) {
    var s = document.createElement('span');
    s.textContent = text;
    s.style.cssText = 'color:' + color + (extra ? ';' + extra : '');
    return s;
  }
  function scalar(v) {
    if (v === null) return span('null', J.nul);
    if (typeof v === 'string') return span(JSON.stringify(v), J.str, 'white-space:pre-wrap;word-break:break-word');
    if (typeof v === 'number') return span(String(v), J.num);
    if (typeof v === 'boolean') return span(String(v), J.bool);
    return span(String(v), J.punc);
  }
  function summary(v) {
    var arr = Array.isArray(v);
    var n = Object.keys(v).length;
    return (arr ? '[…] ' : '{…} ') + n + (arr ? (n === 1 ? ' item' : ' items') : (n === 1 ? ' key' : ' keys'));
  }
  // build one node: a row ([toggle] key: value-or-bracket) and, for
  // containers, a block holding the children and the closing bracket.
  // Indent comes from nesting: each block sits under its row's toggle with
  // a guide line, so no depth arithmetic anywhere. Returns a fragment.
  function node(key, v, depth, open) {
    var frag = document.createDocumentFragment();
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:flex-start';
    var isObj = v && typeof v === 'object';
    var empty = isObj && Object.keys(v).length === 0;
    var tog = document.createElement('span');
    tog.style.cssText = 'display:inline-block;width:14px;flex:none;color:' + J.dim +
      ';user-select:none;text-align:center;' + (isObj && !empty ? 'cursor:pointer' : 'visibility:hidden');
    tog.textContent = '▾';
    row.appendChild(tog);
    var body = document.createElement('span');
    body.style.cssText = 'flex:1;min-width:0';
    if (key !== null) {
      body.appendChild(span(typeof key === 'number' ? String(key) : JSON.stringify(key),
                            typeof key === 'number' ? J.dim : J.key));
      body.appendChild(span(': ', J.punc));
    }
    row.appendChild(body);
    frag.appendChild(row);
    if (!isObj) { body.appendChild(scalar(v)); return frag; }
    var arr = Array.isArray(v);
    if (empty) { body.appendChild(span(arr ? '[]' : '{}', J.punc)); return frag; }
    var openB = span(arr ? '[' : '{', J.punc);
    var sum = span(summary(v), J.dim, 'cursor:pointer');
    body.appendChild(openB);
    body.appendChild(sum);
    var block = document.createElement('div');
    var kids = document.createElement('div');
    // guide line under the toggle glyph; children start past it
    kids.style.cssText = 'margin-left:7px;padding-left:7px;border-left:1px solid ' + J.line;
    var ks = Object.keys(v);
    for (var i = 0; i < ks.length; i++) {
      kids.appendChild(node(arr ? i : ks[i], v[ks[i]], depth + 1, open));
    }
    var close = document.createElement('div');
    close.style.cssText = 'padding-left:14px';
    close.appendChild(span(arr ? ']' : '}', J.punc));
    block.appendChild(kids);
    block.appendChild(close);
    frag.appendChild(block);
    function set(o) {
      block.style.display = o ? '' : 'none';
      sum.style.display = o ? 'none' : '';
      openB.style.display = o ? '' : 'none';
      tog.textContent = o ? '▾' : '▸';
      row.setAttribute('data-open', o ? '1' : '0');
    }
    function toggle() { set(row.getAttribute('data-open') !== '1'); }
    tog.addEventListener('click', toggle);
    sum.addEventListener('click', toggle);
    set(open(depth));
    return frag;
  }

  function renderJson(el, text) {
    el.style.cssText += ';overflow:auto;padding:0;background:var(--ws-ground, #fff);box-sizing:border-box;position:relative;display:block';
    el.innerHTML = '';
    var data, err = null;
    try { data = JSON.parse(text); } catch (e) { err = e; }
    if (err) {
      var pe = document.createElement('pre');
      pe.style.cssText = J.font + ';margin:0;padding:16px;color:var(--ws-bad, #cf222e);white-space:pre-wrap';
      pe.textContent = 'invalid JSON: ' + err.message + '\n\n';
      var raw = span(text, J.punc, 'white-space:pre-wrap;word-break:break-word');
      pe.appendChild(raw);
      el.appendChild(pe);
      return;
    }
    var big = countNodes(data) > BIG;
    var openAt = function (d) { return !big || d < 1; };

    // toolbar: pinned top-right like the image zoom chrome
    var bar = document.createElement('div');
    bar.style.cssText = 'position:sticky;top:8px;float:right;margin:8px 12px 0 0;' +
      'display:inline-flex;align-items:center;gap:2px;background:var(--ws-ground, #fff);' +
      'border:1px solid var(--ws-line, #d0d7de);border-radius:8px;padding:2px 4px;' +
      'box-shadow:0 2px 8px rgba(31,35,40,.12);z-index:3;' +
      'font:12px -apple-system,BlinkMacSystemFont,sans-serif;user-select:none';
    function btn(label, title, fn) {
      var b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.style.cssText = 'all:unset;cursor:pointer;padding:2px 8px;border-radius:6px;color:var(--ws-mid, #57606a)';
      b.onmouseenter = function () { b.style.background = 'var(--ws-hover, #eaeef2)'; b.style.color = 'var(--ws-ink, #24292f)'; };
      b.onmouseleave = function () { b.style.background = b.getAttribute('data-on') ? 'var(--ws-hover, #eaeef2)' : ''; b.style.color = 'var(--ws-mid, #57606a)'; };
      b.addEventListener('click', fn);
      return b;
    }
    function sep() {
      var s = document.createElement('span');
      s.style.cssText = 'width:1px;height:14px;background:var(--ws-line, #d0d7de);margin:0 3px';
      return s;
    }

    var tree = document.createElement('div');
    tree.style.cssText = J.font + ';padding:12px 16px 16px;color:var(--ws-ink, #24292f)';
    var pretty = document.createElement('pre');
    pretty.style.cssText = J.font + ';margin:0;padding:12px 16px 16px;color:var(--ws-ink, #24292f);white-space:pre;display:none';
    pretty.textContent = JSON.stringify(data, null, 2);

    tree.appendChild(node(null, data, 0, openAt));
    // every container row carries data-open; its toggle is the first child
    var rows = Array.prototype.slice.call(tree.querySelectorAll('[data-open]'));
    function setAll(o) {
      rows.forEach(function (r) {
        if ((r.getAttribute('data-open') === '1') !== o) r.firstChild.click();
      });
    }

    var bTree = btn('tree', 'collapsible tree', function () { mode('tree'); });
    var bText = btn('text', 'pretty-printed text', function () { mode('text'); });
    function mode(m) {
      tree.style.display = m === 'tree' ? '' : 'none';
      pretty.style.display = m === 'text' ? '' : 'none';
      bTree.setAttribute('data-on', m === 'tree' ? '1' : '');
      bText.setAttribute('data-on', m === 'text' ? '1' : '');
      bTree.style.background = m === 'tree' ? 'var(--ws-hover, #eaeef2)' : '';
      bText.style.background = m === 'text' ? 'var(--ws-hover, #eaeef2)' : '';
      bExp.style.display = bCol.style.display = m === 'tree' ? '' : 'none';
      sp.style.display = m === 'tree' ? '' : 'none';
    }
    var bExp = btn('expand all', 'expand every node', function () { setAll(true); });
    var bCol = btn('collapse all', 'collapse every node', function () { setAll(false); });
    var bCopy = btn('copy', 'copy pretty-printed JSON', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(pretty.textContent);
      bCopy.textContent = 'copied';
      setTimeout(function () { bCopy.textContent = 'copy'; }, 900);
    });
    var sp = sep();
    bar.appendChild(bExp);
    bar.appendChild(bCol);
    bar.appendChild(sp);
    bar.appendChild(bTree);
    bar.appendChild(bText);
    bar.appendChild(sep());
    bar.appendChild(bCopy);
    el.appendChild(bar);
    el.appendChild(tree);
    el.appendChild(pretty);
    mode('tree');
  }

  // ---- markdown, safe for remote text ----
  //
  // Markdown here comes from fetched repos and other ships. marked passes
  // raw HTML and javascript: links through, and 15.0.4 does not escape
  // image alt text, so raw HTML is shown as text and images are built here.
  // The output is parsed in an inert <template>; active elements, custom
  // elements, on* and srcdoc go, and an href or src keeps only http(s),
  // mailto or a relative url. The clean nodes are moved into el, never
  // re-serialized.
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function okUrl(u) {
    u = String(u).replace(/[\u0000-\u0020]/g, '');
    return !/^[a-z][a-z0-9+.\-]*:/i.test(u) || /^(https?|mailto):/i.test(u);
  }
  var MD_DROP = /^(script|style|iframe|object|embed|link|meta|base|form|svg|math|template)$/i;
  function markdown(el, text) {
    el.textContent = '';
    var m = window.marked;
    if (!m) {
      var pre = document.createElement('pre');
      pre.textContent = text;
      el.appendChild(pre);
      return;
    }
    if (!m._fpSafe) {
      m.use({ renderer: {
        html: function (t) { return escHtml(t.text); },
        image: function (t) {
          return '<img src="' + escHtml(t.href) + '" alt="' + escHtml(t.text) + '"' +
            (t.title ? ' title="' + escHtml(t.title) + '"' : '') + '>';
        }
      } });
      m._fpSafe = true;
    }
    var tpl = document.createElement('template');
    tpl.innerHTML = m.parse(text);
    Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (n) {
      // ponytail: denylist backstop for the next marked bug; raw html never gets here
      if (MD_DROP.test(n.tagName) || n.tagName.indexOf('-') >= 0) { n.remove(); return; }
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        var k = a.name.toLowerCase();
        if (k.indexOf('on') === 0 || k === 'srcdoc' || ((k === 'href' || k === 'src') && !okUrl(a.value))) n.removeAttribute(a.name);
      });
    });
    el.appendChild(tpl.content);
  }

  // dress the container as a centered, checkerboarded preview surface.
  function surface(el) {
    el.style.cssText += ';overflow:auto;display:flex;align-items:flex-start;' +
      'justify-content:center;padding:20px;box-sizing:border-box;' + CHECKER;
  }

  // render(el, {name, text, rawUrl}) → the kind rendered, or null if nothing.
  //  svg   : from text via a script-safe <img data:> ( <script> never runs )
  //  html  : from text via a sandboxed iframe ( no scripts / no same-origin )
  //  json  : from text as a collapsible tree ( or pretty-printed text )
  //  image : raster bytes from rawUrl ( the editor's text can't represent them )
  //  pdf   : raw bytes from rawUrl in a plain iframe ( browser's native viewer )
  function render(el, o) {
    // o.kind lets a caller with better type info (e.g. mime-first detection)
    // override the name-based guess; otherwise derive it from the filename.
    var k = o.kind || kind(o.name);
    if (k === 'json' && o.text != null) {
      renderJson(el, o.text);
    } else if (k === 'svg' && (o.text != null || o.rawUrl)) {
      surface(el);
      // from text when we have it (reflects unsaved edits); else the raw bytes.
      // <img> never executes a <script> inside the svg, so either way is safe.
      var src = (o.text != null)
        ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.text)
        : o.rawUrl;
      // src set as a property: rawUrl carries the file path
      el.innerHTML = '<img style="' + IMG + '">';
      el.querySelector('img').src = src;
      attachZoom(el, el.querySelector('img'));
    } else if (k === 'html' && o.text != null) {
      surface(el);
      el.innerHTML = '';
      var f = document.createElement('iframe');
      f.setAttribute('sandbox', '');
      f.style.cssText = 'width:100%;height:100%;border:none;background:var(--ws-ground, #fff)';
      f.srcdoc = o.text;
      el.appendChild(f);
    } else if (k === 'image' && o.rawUrl) {
      surface(el);
      el.innerHTML = '<img style="' + IMG + '">';
      el.querySelector('img').src = o.rawUrl;
      attachZoom(el, el.querySelector('img'));
    } else if (k === 'pdf' && o.rawUrl) {
      el.innerHTML = '';
      var pf = document.createElement('iframe');
      pf.style.cssText = 'width:100%;height:100%;border:none';
      pf.src = o.rawUrl;
      el.appendChild(pf);
    } else if (k === 'md' && o.text != null) {
      // rendered markdown via window.marked (the host loads it); if it isn't
      // there, fall back to the raw text rather than nothing.
      injectStyle();
      el.style.cssText += ';overflow:auto;background:var(--ws-ground, #fff)';
      el.innerHTML = '';
      var md = document.createElement('div');
      md.className = 'fp-md';
      try { markdown(md, o.text); }
      catch (_) { md.textContent = o.text; }
      el.appendChild(md);
    } else if (k === 'csv' && o.text != null) {
      injectStyle();
      el.style.cssText += ';overflow:auto;background:var(--ws-ground, #fff)';
      el.innerHTML = '';
      var tbl = document.createElement('table');
      tbl.className = 'fp-csv';
      o.text.replace(/\n+$/, '').split('\n').forEach(function (row, i) {
        var tr = document.createElement('tr');
        row.split(',').forEach(function (c) {
          var cell = document.createElement(i === 0 ? 'th' : 'td');
          cell.textContent = c.trim();
          tr.appendChild(cell);
        });
        tbl.appendChild(tr);
      });
      el.appendChild(tbl);
    } else {
      el.innerHTML = '';
      return null;
    }
    return k;
  }

  window.FilePreview = { kind: kind, render: render, markdown: markdown };
})();
