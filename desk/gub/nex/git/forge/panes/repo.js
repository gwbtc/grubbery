// repo panes: the explorer renders a repo's ui grubs through these.
// Named by the forge's view.json rules, which also declare what each
// instance FOLLOWS, so the explorer's stream hands these onUpdate the new
// grub body the moment it moves. Nothing here polls or opens a connection.
//
//   log   data/ui/commits.json   a branch picker (checks out through
//                                      /api/run) over the log, HEAD marked
//
// mount(root, {url, args: {repo, api, base}, onNavigate}) -> {destroy, onUpdate(ev)}
// ev = {road, kind, path, body}; body is the grub as json for body:true follows.
export const panes = (function () {
  var CSS = 'forge-viewers-css';
  function css() {
    if (document.getElementById(CSS)) return;
    var s = document.createElement('style'); s.id = CSS;
    s.textContent =
      '.fgv{font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink,#24292f);height:100%;overflow:auto;background:color-mix(in srgb,var(--ws-ground,#fff) calc(var(--ws-surface,1)*100%),transparent)}' +
      '.fgv .mono{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}' +
      '.fgv-head{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--ws-line,#d0d7de);background:color-mix(in srgb,var(--ws-raise,#f6f8fa) calc(var(--ws-surface,1)*100%),transparent)}' +
      '.fgv-head select{font:inherit;padding:3px 6px;border:1px solid var(--ws-line,#d0d7de);border-radius:6px;background:var(--ws-ground,#fff)}' +
      '.fgv-head .hash{color:var(--ws-mid,#57606a)}.fgv-head .busy{color:#9a6700}' +
      '.fgv-log{list-style:none;margin:0;padding:0}' +
      '.fgv-log li{display:grid;grid-template-columns:64px 1fr auto;gap:10px;padding:6px 12px;border-bottom:1px solid var(--ws-hover,#eaeef2);align-items:baseline}' +
      '.fgv-log li.head{background:var(--ws-sel,#ddf4ff)}' +
      '.fgv-log .short{color:var(--ws-link,#0969da)}.fgv-log .msg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.fgv-log .who{color:var(--ws-mid,#57606a);font-size:12px;white-space:nowrap}' +
      '.fgv-log .ref{display:inline-block;margin-left:6px;padding:0 5px;border:1px solid var(--ws-line,#d0d7de);border-radius:10px;font-size:11px;color:var(--ws-mid,#57606a)}' +
      '.fgv-empty{padding:14px;color:var(--ws-dim,#8b949e)}' +
      '.fgv-st{padding:10px 12px}' +
      '.fgv-st .st-head{display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--ws-hover,#eaeef2);flex-wrap:wrap}' +
      '.fgv-st .st-head select{font:inherit;padding:3px 24px 3px 8px;border:1px solid var(--ws-line,#d0d7de);border-radius:6px;background:var(--ws-ground,#fff);cursor:pointer;max-width:260px}' +
      '.fgv-st .st-head select:disabled{opacity:.6;cursor:default}' +
      '.fgv-st .st-head code{color:var(--ws-mid,#57606a);background:var(--ws-hover,#eaeef2);padding:1px 6px;border-radius:4px}' +
      '.fgv-st .st-head .busy{color:#9a6700;font-size:12px}' +
      '.fgv-st .st-ahead{color:#9a6700;margin-left:8px}' +
      '.fgv-st .st-group{margin-bottom:10px}.fgv-st .st-title{font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}' +
      '.fgv-st .ok{color:#1a7f37}.fgv-st .warn{color:#9a6700}.fgv-st .muted{color:var(--ws-mid,#57606a)}' +
      '.fgv-st .st-file{display:flex;gap:8px;padding:2px 0}.fgv-st .st-mark{display:inline-block;width:16px;text-align:center;border-radius:4px;background:var(--ws-hover,#eaeef2);font-size:11px}' +
      '.fgv-run{display:flex;flex-direction:column;height:100%}.fgv-run .queue-log{flex:1;overflow:auto;padding:8px 12px}' +
      '.fgv-run .queue-line{display:flex;gap:8px;padding:2px 0}.fgv-run .queue-line.err .queue-dot{color:var(--ws-bad,#cf222e)}.fgv-run .queue-line.ok .queue-dot{color:#1a7f37}.fgv-run .queue-line.running .queue-dot{color:#9a6700}' +
      '.fgv-run .queue-msg{color:var(--ws-mid,#57606a)}' +
      '.fgv-run .queue-row{flex:none;display:flex;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--ws-line,#d0d7de);background:color-mix(in srgb,var(--ws-raise,#f6f8fa) calc(var(--ws-surface,1)*100%),transparent)}' +
      '.fgv-run .queue-row input{flex:1;font:12px ui-monospace,SFMono-Regular,Menlo,monospace;padding:5px 8px;border:1px solid var(--ws-line,#d0d7de);border-radius:6px;background:var(--ws-ground,#fff)}' +
      // the repo selector: one row per repo, the clanker sidebar's shape
      // (name over the last commit, the branch at the right); a single
      // column at any width, never a grid that reflows
      '.fgv-repos{display:flex;flex-direction:column}' +
      '.fgv-repos .card{display:flex;align-items:center;gap:8px;padding:7px 12px;cursor:pointer;border-bottom:1px solid var(--ws-hover,#eaeef2);min-width:0}.fgv-repos .card:hover{background:color-mix(in srgb,var(--ws-raise,#f6f8fa) calc(var(--ws-surface,1)*100%),transparent)}' +
      '.fgv-repos .main{flex:1;min-width:0}' +
      '.fgv-repos .name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.fgv-repos .last{color:var(--ws-mid,#57606a);font-size:12px;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fgv-repos .last.none{color:var(--ws-dim,#8b949e);font-style:italic}' +
      '.fgv-repos .meta{flex:none;color:var(--ws-dim,#8b949e);font-size:11px;white-space:nowrap}' +
      '.fgv-set{padding:12px;max-width:560px}.fgv-set .sec{margin-bottom:16px}.fgv-set .sec-head{font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px;color:var(--ws-mid,#57606a)}' +
      '.fgv-set label{display:block;margin-bottom:8px}.fgv-set label span{display:block;font-size:12px;color:var(--ws-mid,#57606a);margin-bottom:2px}' +
      '.fgv-set input{width:100%;box-sizing:border-box;font:inherit;padding:5px 8px;border:1px solid var(--ws-line,#d0d7de);border-radius:6px;background:var(--ws-ground,#fff)}' +
      '.fgv-set button{font:inherit;padding:5px 12px;border:1px solid var(--ws-link,#0969da);border-radius:6px;background:var(--ws-link,#0969da);color:var(--ws-ground,#fff);cursor:pointer}.fgv-set button:disabled{opacity:.5;cursor:default}' +
      '.fgv-set .note{margin-left:10px;color:var(--ws-mid,#57606a);font-size:12px}' +
      // blame: one row per source line — a commit gutter (filled only at the
      // first line of each commit run), a line number, then the code
      '.fgv-blame{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--ws-ground,#fff)}' +
      '.fgv-blame .bl-row{display:flex;align-items:flex-start}' +
      '.fgv-blame .bl-row.start{border-top:1px solid var(--ws-hover,#eaeef2)}' +
      '.fgv-blame .bl-gut{flex:0 0 240px;display:flex;gap:8px;padding:1px 8px;color:var(--ws-mid,#57606a);overflow:hidden;white-space:nowrap;border-right:1px solid var(--ws-hover,#eaeef2)}' +
      '.fgv-blame .bl-sha{color:var(--ws-link,#0969da)}' +
      '.fgv-blame .bl-when{color:var(--ws-dim,#8b949e)}' +
      '.fgv-blame .bl-sum{overflow:hidden;text-overflow:ellipsis}' +
      '.fgv-blame .bl-no{flex:0 0 48px;text-align:right;padding:1px 10px;color:var(--ws-dim,#8b949e);user-select:none}' +
      '.fgv-blame .bl-code{flex:1;white-space:pre;overflow-x:auto;padding:1px 10px}' +
      '.fgv-blame .bl-row:hover{background:color-mix(in srgb,var(--ws-raise,#f6f8fa) calc(var(--ws-surface,1)*100%),transparent)}';
    document.head.appendChild(s);
  }
  function get(url) { return fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }); }
  function sibling(url, name) { return url.replace(/[^/]+$/, name); }
  function ends(p, name) { return typeof p === 'string' && p.slice(-name.length - 1) === '/' + name; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---- log: commits with HEAD marked ----
  return {
    'log': { label: 'log', mount: function (root, opts) {
    css();
    var args = opts.args || {}, url = opts.url, api = args.api || '/grubbery/forge/api';
    var commits = [], cur = null, branches = [], busy = false;
    var box = el('div', 'fgv'), head = el('div', 'fgv-head'), list = el('ul', 'fgv-log');
    var sel = el('select'), hash = el('span', 'hash mono'), note = el('span', 'busy');
    head.appendChild(el('span', null, 'branch')); head.appendChild(sel); head.appendChild(hash); head.appendChild(note);
    box.appendChild(head); box.appendChild(list); root.appendChild(box);
    function drawHead() {
      sel.textContent = '';
      var seen = false;
      branches.forEach(function (b) { var o = el('option', null, b); o.value = b; if (cur && b === cur.branch) { o.selected = true; seen = true; } sel.appendChild(o); });
      if (cur && cur.branch && !seen) { var o = el('option', null, cur.branch); o.value = cur.branch; o.selected = true; sel.appendChild(o); }
      hash.textContent = cur && cur.hash ? cur.hash.slice(0, 7) : '';
      hash.title = cur && cur.hash ? cur.hash : '';
      // the stream says when the checkout lands: current.json moves
      if (busy && cur && cur.branch === sel.value) { busy = false; note.textContent = ''; }
      sel.disabled = busy;
    }
    sel.addEventListener('change', function () {
      var b = sel.value; if (!b || !args.repo || (cur && b === cur.branch)) return;
      busy = true; note.textContent = 'checking out ' + b + '...'; sel.disabled = true;
      fetch(api + '/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: args.repo, command: 'checkout ' + b }) })
        .then(function (r) { if (!r.ok) throw new Error('run ' + r.status); })
        .catch(function (e) { busy = false; note.textContent = 'checkout failed: ' + e.message; drawHead(); });
    });
    function draw() {
      drawHead();
      list.textContent = '';
      if (!commits.length) { list.appendChild(el('li', 'fgv-empty', 'no commits')); return; }
      commits.forEach(function (c) {
        var li = el('li', (cur && cur.hash === c.hash) ? 'head' : null);
        li.appendChild(el('span', 'short mono', c.short || (c.hash || '').slice(0, 7)));
        var msg = el('span', 'msg', (c.message || '').split('\n')[0]); msg.title = c.body || c.message || '';
        (c.refs || []).forEach(function (r) { msg.appendChild(el('span', 'ref', r.replace(/^refs\/(heads|remotes)\//, ''))); });
        li.appendChild(msg);
        var when = c.commitDate ? new Date(c.commitDate).toLocaleDateString() : '';
        li.appendChild(el('span', 'who', (c.author || '') + (when ? ' - ' + when : '')));
        list.appendChild(li);
      });
    }
    Promise.all([get(url), get(sibling(url, 'current.json')), get(sibling(url, 'branches.json'))])
      .then(function (r) { commits = Array.isArray(r[0]) ? r[0] : commits; cur = r[1] || cur; branches = Array.isArray(r[2]) ? r[2] : branches; draw(); });
    return {
      destroy: function () { box.remove(); },
      onUpdate: function (ev) {
        if (ends(ev.path, 'commits.json') && Array.isArray(ev.body)) { commits = ev.body; draw(); }
        else if (ends(ev.path, 'current.json') && ev.body && typeof ev.body === 'object') { cur = ev.body; draw(); }
        else if (ends(ev.path, 'branches.json') && Array.isArray(ev.body)) { branches = ev.body; drawHead(); }
      }
    };
    } },

  // ---- status: where HEAD sits, staged/unstaged/untracked, the stash ----
    'status': { label: 'status', mount: function (root, opts) {
    css();
    var args = opts.args || {}, api = args.api || '/grubbery/forge/api';
    var url = opts.url, st = {}, cur = {}, stash = [], branches = [], busy = false;
    var box = el('div', 'fgv'), pane = el('div', 'fgv-st'); box.appendChild(pane); root.appendChild(box);
    // checkout <target> through the serial queue; HEAD moves and current.json
    // repaints every pane (this one included). target = a branch name.
    function checkout(target) {
      if (!target || !args.repo || busy) return;
      busy = true; draw();
      fetch(api + '/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: args.repo, command: 'checkout ' + target }) })
        .then(function (r) { if (!r.ok) throw new Error('run ' + r.status); })
        .catch(function () { busy = false; draw(); });
    }
    function draw() {
      pane.textContent = '';
      var h = el('div', 'st-head');
      h.appendChild(document.createTextNode(cur.branch ? 'on ' : (cur.hash ? 'detached ' : '')));
      if (cur.branch || branches.length) {
        var sel = el('select'), seen = false;
        if (!cur.branch) { var d = el('option', null, 'detached'); d.value = ''; d.selected = true; d.disabled = true; sel.appendChild(d); }
        branches.forEach(function (b) { var o = el('option', null, b); o.value = b; if (b === cur.branch) { o.selected = true; seen = true; } sel.appendChild(o); });
        if (cur.branch && !seen) { var o = el('option', null, cur.branch); o.value = cur.branch; o.selected = true; sel.appendChild(o); }
        sel.disabled = busy;
        sel.addEventListener('change', function () { var b = sel.value; if (b && b !== cur.branch) checkout(b); });
        h.appendChild(sel);
      } else if (cur.branch) {
        h.appendChild(el('b', null, cur.branch));
      }
      h.appendChild(document.createTextNode(' @ '));
      h.appendChild(el('code', 'mono', (cur.hash || '').slice(0, 7)));
      if (busy) h.appendChild(el('span', 'busy', ' checking out...'));
      else if (cur.remote && cur.remote !== cur.hash) h.appendChild(el('span', 'st-ahead', '↑ ahead of remote'));
      if (cur.hash || branches.length) pane.appendChild(h);
      var any = false;
      [['staged', st.staged || [], 'ok'], ['unstaged', st.unstaged || [], 'warn'], ['untracked', st.untracked || [], 'muted']].forEach(function (g) {
        if (!g[1].length) return; any = true;
        var grp = el('div', 'st-group'); grp.appendChild(el('div', 'st-title ' + g[2], g[0] + ' (' + g[1].length + ')'));
        g[1].forEach(function (f) {
          var p = typeof f === 'string' ? f : (f.path || JSON.stringify(f)), s = (f && typeof f === 'object' && f.status) ? f.status : '';
          var row = el('div', 'st-file'); if (s) { var m = el('span', 'st-mark', s.charAt(0).toUpperCase()); m.title = s; row.appendChild(m); }
          row.appendChild(el('span', 'st-path mono', p)); grp.appendChild(row);
        });
        pane.appendChild(grp);
      });
      if (!any) pane.appendChild(el('div', 'fgv-empty', 'working tree clean'));
      if (stash.length) {
        var sg = el('div', 'st-group'); sg.appendChild(el('div', 'st-title muted', 'stash (' + stash.length + ')'));
        stash.forEach(function (s) { var row = el('div', 'st-file'); row.appendChild(el('span', 'st-mark', '@' + s.index)); row.appendChild(el('span', 'st-path', (s.short || '') + ' ' + (s.message || ''))); sg.appendChild(row); });
        pane.appendChild(sg);
      }
    }
    Promise.all([get(url), get(sibling(url, 'current.json')), get(sibling(url, 'stash.json')), get(sibling(url, 'branches.json'))])
      .then(function (r) { st = r[0] || st; cur = r[1] || cur; stash = Array.isArray(r[2]) ? r[2] : stash; branches = Array.isArray(r[3]) ? r[3] : branches; draw(); });
    return {
      destroy: function () { box.remove(); },
      onUpdate: function (ev) {
        if (!ev.body || typeof ev.body !== 'object') return;
        if (ends(ev.path, 'status.json')) st = ev.body;
        else if (ends(ev.path, 'current.json')) { cur = ev.body; busy = false; }
        else if (ends(ev.path, 'stash.json') && Array.isArray(ev.body)) stash = ev.body;
        else if (ends(ev.path, 'branches.json') && Array.isArray(ev.body)) branches = ev.body;
        else return;
        draw();
      }
    };
    } },

  // ---- run: the serial command queue — its log, and a prompt ----
    'run': { label: 'run', mount: function (root, opts) {
    css();
    var args = opts.args || {}, url = opts.url, api = args.api || '/grubbery/forge/api';
    var queue = { queue: [], active: null, log: [] };
    var box = el('div', 'fgv fgv-run'), log = el('div', 'queue-log'), row = el('div', 'queue-row');
    var inp = el('input'); inp.type = 'text'; inp.spellcheck = false; inp.autocomplete = 'off'; inp.placeholder = 'type a git command - e.g. commit -m "message"';
    row.appendChild(el('span', 'mono', 'git ▸')); row.appendChild(inp);
    box.appendChild(log); box.appendChild(row); root.appendChild(box);
    function line(cls, dot, raw, msg) { var d = el('div', 'queue-line ' + cls); d.appendChild(el('span', 'queue-dot', dot)); d.appendChild(el('span', 'queue-cmd mono', raw)); d.appendChild(el('span', 'queue-msg', msg || '')); return d; }
    function draw() {
      log.textContent = '';
      (queue.log || []).slice().reverse().forEach(function (e) { log.appendChild(line(e.ok ? 'ok' : 'err', e.ok ? '✓' : '✕', e.raw, e.message)); });
      if (queue.active) log.appendChild(line('running', '▸', queue.active.raw, 'running...'));
      (queue.queue || []).forEach(function (q) { log.appendChild(line('queued', '·', q.raw, 'queued')); });
      log.scrollTop = log.scrollHeight;
    }
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var cmd = inp.value.trim(); if (!cmd || !args.repo) return;
      inp.value = '';
      fetch(api + '/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo: args.repo, command: cmd }) })
        .catch(function (err) { log.appendChild(line('err', '✕', cmd, 'submit failed: ' + err.message)); });
      // the stream brings the queue's state back as it moves: nothing to poll
    });
    get(url + '?raw=1').then(function (r) { if (r && typeof r === 'object') { queue = r; draw(); } });
    return {
      destroy: function () { box.remove(); },
      onUpdate: function (ev) { if (ends(ev.path, 'run.git-action') && ev.body && typeof ev.body === 'object') { queue = ev.body; draw(); } }
    };
    } },

  // ---- blame: git blame for the file in view, GitHub-style. A PER-FILE
  // viewer: the explorer hands it the open grub's url; the path after
  // /data/tree/ is the repo-relative target. Content comes from the grub (raw);
  // blame comes from the backend. Backend contract (not a materialized grub
  // like commits.json — blame is transient, computed on request):
  //   GET {api}/blame?repo=<repo>&path=<relpath>
  //     -> text/plain, the output of `git blame --line-porcelain -- <relpath>`
  // If that endpoint isn't there (or 404s), the file still renders, without the
  // gutter, so the tab degrades instead of breaking.
    'blame': { label: 'blame', mount: function (root, opts) {
    css();
    var args = opts.args || {}, url = opts.url, api = args.api || '/grubbery/forge/api';
    var box = el('div', 'fgv fgv-blame'); root.appendChild(box);
    function note(msg) { box.textContent = ''; box.appendChild(el('div', 'fgv-empty', msg)); }
    var clean = String(url || '').replace(/\?.*$/, '');
    var m = clean.match(/\/data\/tree\/(.+)$/);
    var rel = m ? decodeURIComponent(m[1]) : '';
    if (!rel || !args.repo) { note('blame needs a file inside a repo'); return { destroy: function () { box.remove(); } }; }
    note('loading blame…');
    // backend returns JSON: [{text, commit, author, when}, ...] one per line,
    // in file order (see +do-blame). Fall back to the raw file if it fails.
    var sep = url.indexOf('?') >= 0 ? '&' : '?';
    Promise.all([
      fetch(api + '/blame?repo=' + encodeURIComponent(args.repo) + '&path=' + encodeURIComponent(rel)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch(url + sep + 'raw=1').then(function (r) { return r.ok ? r.text() : null; }).catch(function () { return null; })
    ]).then(function (res) {
      var blame = res[0], content = res[1];
      if (blame && blame.length) { renderBlame(blame); return; }
      if (content != null) { renderFileOnly(content); return; }
      note('blame unavailable');
    }).catch(function (e) { note('blame failed: ' + ((e && e.message) || e)); });

    // the commit hash comes back as dotted hex (scot %ux, "0xab.cdef"); show a
    // 7-char git-style short id
    function shortId(c) { return String(c || '').replace(/^0x/, '').replace(/\./g, '').slice(0, 7); }
    // `when` is a Unix timestamp in milliseconds -> YYYY-MM-DD
    function dateOf(w) {
      var n = +w; if (!n) return '';
      var d = new Date(n);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function renderBlame(rows) {
      box.textContent = '';
      var prev = null;
      rows.forEach(function (r, i) {
        var start = r.commit !== prev;
        var row = el('div', 'bl-row' + (start ? ' start' : ''));
        var gut = el('div', 'bl-gut');
        if (start) {
          gut.appendChild(el('span', 'bl-sha', shortId(r.commit)));
          gut.appendChild(el('span', 'bl-when', dateOf(r.when)));
          gut.appendChild(el('span', 'bl-sum', r.author || ''));
        }
        row.appendChild(gut);
        row.appendChild(el('div', 'bl-no', String(i + 1)));
        row.appendChild(el('div', 'bl-code', r.text === '' ? ' ' : r.text));
        box.appendChild(row);
        prev = r.commit;
      });
    }
    function renderFileOnly(content) {
      box.textContent = '';
      box.appendChild(el('div', 'fgv-empty', 'blame unavailable — showing file only'));
      content.replace(/\n$/, '').split('\n').forEach(function (t, i) {
        var row = el('div', 'bl-row');
        row.appendChild(el('div', 'bl-gut'));
        row.appendChild(el('div', 'bl-no', String(i + 1)));
        row.appendChild(el('div', 'bl-code', t === '' ? ' ' : t));
        box.appendChild(row);
      });
    }
    return { destroy: function () { box.remove(); } };
    } },

  // (the handbook pane lives in panes/docs.js)

  // ---- repos: the repo selector. One card per repo instance; a click
  // navigates the pane to the repo's dir, which forge opens as the workspace
  // layout rooted there. Follows the repos dir (fold): a repo added or
  // removed re-pulls the list. ----
    'repos': { label: 'repos', mount: function (root, opts) {
    css();
    var args = opts.args || {}, url = opts.url, api = args.api || '/grubbery/forge/api';
    var repos = [];
    var box = el('div', 'fgv'), grid = el('div', 'fgv-repos'); box.appendChild(grid); root.appendChild(box);
    function draw() {
      grid.textContent = '';
      if (!repos.length) { grid.appendChild(el('div', 'fgv-empty', 'no repos')); return; }
      repos.forEach(function (r) {
        var card = el('div', 'card');
        var cur = r.current || {};
        var short = String(r.name || '').replace(/\.git_repo$/, '');
        var main = el('div', 'main');
        main.appendChild(el('div', 'name', short));
        var lastMsg = r.last && r.last.message ? (r.last.message || '').split('\n')[0] : '';
        main.appendChild(el('div', 'last' + (lastMsg ? '' : ' none'), lastMsg || (r.repo ? 'no commits yet' : 'empty')));
        card.appendChild(main);
        if (cur.branch) card.appendChild(el('span', 'meta mono', cur.branch + ' @ ' + String(cur.hash || '').slice(0, 7)));
        // the click names the tab it opens: the row the user picked is called this;
        // relative to the repos dir this pane shows, however it is spelled
        // (under @forge it stays under @forge)
        card._open = function (beside) { if (opts.onNavigate) opts.onNavigate('./' + r.name, 'dir', { name: short, beside: !!beside }); };
        card.addEventListener('click', function () { card._open(false); });
        grid.appendChild(card);
      });
      if (nk) nk.mark();
    }
    // the keys every navigator has (nav-keys.js): ↓↑ move, Enter opens, ⇧Enter beside
    var nk = window.navKeys ? window.navKeys(grid, {
      rows: function () { return Array.prototype.slice.call(grid.querySelectorAll('.card')); },
      open: function (row, m) { if (row._open) row._open(m && m.beside); }
    }) : null;
    function load() { get(api + '/list').then(function (r) { repos = Array.isArray(r) ? r : repos; draw(); }); }
    load();
    return { destroy: function () { box.remove(); }, onUpdate: function () { load(); } };
    } },

  // ---- settings: the repo's config.json + poll.json as a form, saved
  // through /api/config. The stream brings both back when they move; a
  // field you are editing is left alone until you save or blur. ----
    'settings': { label: 'settings', mount: function (root, opts) {
    css();
    var args = opts.args || {}, url = opts.url, api = args.api || '/grubbery/forge/api';
    var cfg = {}, poll = null, dirty = false;
    var box = el('div', 'fgv'), form = el('div', 'fgv-set'); box.appendChild(form); root.appendChild(box);
    var fields = {};
    function field(sec, key, label, hint, type) {
      var l = el('label'); var s = el('span', null, label + (hint ? ' (' + hint + ')' : '')); l.appendChild(s);
      var i = el('input'); i.type = type || 'text'; if (type === 'number') i.min = '0';
      i.addEventListener('input', function () { dirty = true; });
      l.appendChild(i); sec.appendChild(l); fields[key] = i;
    }
    var s1 = el('div', 'sec'); s1.appendChild(el('div', 'sec-head', 'origin'));
    field(s1, 'repo', 'repository', 'owner/repo'); field(s1, 'ref', 'ref'); field(s1, 'account', 'account', 'github login to push as; empty = none'); field(s1, 'poll', 'poll', 'minutes between fetches; 0 = only on demand', 'number');
    var s2 = el('div', 'sec'); s2.appendChild(el('div', 'sec-head', 'author'));
    field(s2, 'author_name', 'name', 'stamped into commits you make'); field(s2, 'author_email', 'email');
    var save = el('button', null, 'save config'), note = el('span', 'note');
    var s3 = el('div', 'sec'); s3.appendChild(save); s3.appendChild(note);
    form.appendChild(s1); form.appendChild(s2); form.appendChild(s3);
    function fill() {
      if (dirty) return;
      ['repo', 'ref', 'account', 'author_name', 'author_email'].forEach(function (k) { fields[k].value = cfg[k] || ''; });
      fields.poll.value = (poll == null) ? '' : String(poll);
    }
    save.addEventListener('click', function () {
      if (!args.repo) return;
      var body = { repo: args.repo, origin: fields.repo.value.trim(), ref: fields.ref.value.trim(), account: fields.account.value.trim(), author_name: fields.author_name.value.trim(), author_email: fields.author_email.value.trim() };
      var p = fields.poll.value.trim(); if (p !== '' && !isNaN(Number(p))) body.poll = Number(p);
      save.disabled = true; note.textContent = 'saving...';
      fetch(api + '/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { save.disabled = false; note.textContent = r.ok ? 'saved' : 'save failed: ' + r.status; if (r.ok) dirty = false; })
        .catch(function (e) { save.disabled = false; note.textContent = 'save failed: ' + e.message; });
    });
    Promise.all([get(url), get(sibling(url, 'poll.json'))]).then(function (r) { cfg = r[0] || cfg; poll = (r[1] && typeof r[1] === 'object') ? r[1].minutes : poll; fill(); });
    return {
      destroy: function () { box.remove(); },
      onUpdate: function (ev) {
        if (!ev.body || typeof ev.body !== 'object') return;
        if (ends(ev.path, 'config.json')) cfg = ev.body;
        else if (ends(ev.path, 'poll.json')) poll = ev.body.minutes;
        else return;
        fill();
      }
    };
    } },
  };
})();
