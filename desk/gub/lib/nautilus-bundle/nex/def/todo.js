// todo: a room's list, as a pane.
//
//   mount(root, {url, args, query, onNavigate}) -> { destroy, onUpdate }
//
// The list is list.json beside us and the writes are pokes at main.sig,
// so the pane holds no state of its own: every change is a poke, and the
// follow in view.json brings the new list back. That way a second pane on
// the same room -- or a curl -- never disagrees with this one.
export const panes = (function () {
  'use strict';
  var CSS_ID = 'def-todo-css';
  function css() {
    var s = document.getElementById(CSS_ID);
    if (!s) { s = document.createElement('style'); s.id = CSS_ID; document.head.appendChild(s); }
    var text =
      '.dt{height:100%;display:flex;flex-direction:column;overflow:hidden;' +
        'background:transparent;color:var(--ws-ink,#e8e8ea);' +
        'font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}' +
      '.dt *{box-sizing:border-box}' +
      '.dt .hd{flex:none;display:flex;align-items:center;gap:8px;padding:12px 14px;' +
        'border-bottom:1px solid var(--ws-line,#2a2a33)}' +
      '.dt .hd b{font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ws-dim,#7a7a84);font-weight:650}' +
      '.dt .hd .n{margin-left:auto;font-size:12px;color:var(--ws-dim,#7a7a84)}' +
      '.dt .add{flex:none;display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--ws-line,#2a2a33)}' +
      '.dt .add input{flex:1;min-width:0;padding:7px 10px;border-radius:7px;' +
        'border:1px solid var(--ws-line,#2a2a33);background:var(--ws-raise,#1c1c22);' +
        'color:inherit;font:inherit;outline:none}' +
      '.dt .add input:focus{border-color:var(--ws-link,#6ea8fe)}' +
      '.dt .list{flex:1;min-height:0;overflow-y:auto;padding:6px 0;' +
        'background:color-mix(in srgb, var(--ws-ground,#15151a) calc(var(--ws-surface,0.72) * 100%), transparent)}' +
      '.dt .row{display:flex;align-items:flex-start;gap:10px;padding:7px 14px}' +
      '.dt .row:hover{background:var(--ws-hover,#26262e)}' +
      '.dt .row .bx{flex:none;width:16px;height:16px;margin-top:1px;border-radius:5px;cursor:pointer;' +
        'border:1.5px solid var(--ws-mid,#4a4a56);display:flex;align-items:center;justify-content:center;' +
        'font-size:11px;line-height:1;color:var(--ws-ground,#15151a)}' +
      '.dt .row.done .bx{background:var(--ws-link,#6ea8fe);border-color:var(--ws-link,#6ea8fe)}' +
      '.dt .row .sd{flex:1;min-width:0;word-break:break-word;cursor:pointer}' +
      '.dt .row.done .sd{color:var(--ws-dim,#7a7a84);text-decoration:line-through}' +
      '.dt .hist{padding:0 14px 8px 40px;font-size:12px;color:var(--ws-dim,#7a7a84)}' +
      '.dt .hist .e{display:flex;gap:8px;padding:1px 0}' +
      '.dt .hist .e .w{flex:none;min-width:7.5em}' +
      '.dt .hist .e .s{color:var(--ws-mid,#4a4a56)}' +
      '.dt .row .ag{flex:none;font-size:11px;line-height:1.7;color:var(--ws-dim,#7a7a84);' +
        'font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '.dt .row .x{flex:none;opacity:0;border:none;background:none;cursor:pointer;' +
        'color:var(--ws-dim,#7a7a84);font-size:15px;line-height:1;padding:0 2px}' +
      '.dt .row:hover .x{opacity:1}' +
      '.dt .row .x:hover{color:var(--ws-bad,#e06c75)}' +
      '.dt .empty{padding:22px 14px;color:var(--ws-dim,#7a7a84)}' +
      '.dt .ft{flex:none;padding:8px 14px;border-top:1px solid var(--ws-line,#2a2a33)}' +
      '.dt .ft button{border:none;background:none;cursor:pointer;font:inherit;font-size:12px;' +
        'color:var(--ws-dim,#7a7a84);padding:2px 0}' +
      '.dt .ft button:hover{color:var(--ws-ink,#e8e8ea)}';
    if (s.textContent !== text) s.textContent = text;
  }

  function mount(root, opts) {
    css();
    opts = opts || {};
    // opts.url is a BALL url (/grubbery/ball/...), not a namespace path:
    // read straight from it, and strip the prefix to address the poke api
    var ball = String(opts.url || '').replace(/\/$/, '');
    var ns = ball.replace(/^\/grubbery\/ball/, '');
    var alive = true;
    var items = [];
    // which rows are showing their history. Keyed by what the line IS,
    // not by its index: a drop above it renumbers every row below, and
    // an index would move the open panel to someone else's line.
    var open = {};
    function keyOf(it) { return (it.born == null ? '?' : it.born) + '|' + it.said; }
    function when(ms) {
      if (ms == null) return 'unknown';
      var d = new Date(ms);
      return isNaN(d.getTime()) ? 'unknown' : d.toLocaleString();
    }
    // how long a line has been sitting there. Coarse on purpose: the
    // useful fact about a todo is that it is old, not that it is 3h12m
    // old, and a coarse label does not have to be redrawn every second.
    function ago(ms) {
      if (ms == null) return '';
      var s = (Date.now() - ms) / 1000;
      if (s < 0) return '';
      if (s < 90) return 'now';
      if (s < 3600) return Math.floor(s / 60) + 'm';
      if (s < 86400) return Math.floor(s / 3600) + 'h';
      if (s < 604800) return Math.floor(s / 86400) + 'd';
      if (s < 2592000) return Math.floor(s / 604800) + 'w';
      return Math.floor(s / 2592000) + 'mo';
    }

    var box = document.createElement('div');
    box.className = 'dt';
    box.innerHTML =
      '<div class="hd"><b>Todo</b><span class="n"></span></div>' +
      '<div class="add"><input type="text" placeholder="Something to do…" spellcheck="true"></div>' +
      '<div class="list"></div>' +
      '<div class="ft"><button type="button">Clear done</button></div>';
    root.appendChild(box);

    var inp = box.querySelector('.add input');
    var list = box.querySelector('.list');
    var count = box.querySelector('.hd .n');
    var clear = box.querySelector('.ft button');

    // every write is a poke; the follow brings the answer back
    function poke(body) {
      return fetch('/grubbery/api/poke' + ns + '/main.sig?blot=%2Fjson', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }).then(function () { return read(); });
    }

    function read() {
      return fetch(ball + '/list.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (j) { if (alive) { items = Array.isArray(j) ? j : []; draw(); } })
        .catch(function () {});
    }

    function draw() {
      list.textContent = '';
      var left = items.filter(function (i) { return !i.done; }).length;
      count.textContent = items.length ? (left + ' left of ' + items.length) : '';
      clear.style.display = items.some(function (i) { return i.done; }) ? '' : 'none';
      if (!items.length) {
        var e = document.createElement('div');
        e.className = 'empty';
        e.textContent = 'Nothing to do in this room.';
        list.appendChild(e);
        return;
      }
      items.forEach(function (it, i) {
        var row = document.createElement('div');
        row.className = 'row' + (it.done ? ' done' : '');
        var bx = document.createElement('div');
        bx.className = 'bx';
        bx.textContent = it.done ? '✓' : '';
        bx.title = it.done ? 'Not done' : 'Done';
        bx.addEventListener('click', function () { poke({ cmd: 'strike', i: i }); });
        var sd = document.createElement('div');
        sd.className = 'sd';
        sd.textContent = it.said;
        var k = keyOf(it);
        sd.title = 'Written ' + when(it.born);
        sd.addEventListener('click', function () {
          if (open[k]) delete open[k]; else open[k] = true;
          draw();
        });
        var ag = document.createElement('span');
        ag.className = 'ag';
        ag.textContent = ago(it.born);
        ag.title = 'Written ' + when(it.born);
        var x = document.createElement('button');
        x.className = 'x'; x.type = 'button'; x.textContent = '×';
        x.title = 'Remove';
        x.addEventListener('click', function () { poke({ cmd: 'drop', i: i }); });
        row.appendChild(bx); row.appendChild(sd); row.appendChild(ag); row.appendChild(x);
        list.appendChild(row);
        if (!open[k]) return;
        // the record of this line: when it was written, then every flip
        // in the order it happened, each saying what it became
        var h = document.createElement('div');
        h.className = 'hist';
        var past = Array.isArray(it.past) ? it.past : [];
        [{ w: when(it.born), s: 'written' }].concat(past.map(function (c) {
          return { w: when(c.when), s: c.done ? 'done' : 'not done' };
        })).forEach(function (e) {
          var r = document.createElement('div');
          r.className = 'e';
          var w = document.createElement('span');
          w.className = 's'; w.textContent = e.s;
          var t = document.createElement('span');
          t.className = 'w'; t.textContent = e.w;
          r.appendChild(t); r.appendChild(w);
          h.appendChild(r);
        });
        list.appendChild(h);
      });
    }

    inp.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      var said = inp.value;
      if (!said.trim()) return;
      inp.value = '';
      poke({ cmd: 'add', said: said });
    });
    clear.addEventListener('click', function () { poke({ cmd: 'clear' }); });

    read();
    // the ages drift without anything changing, so redraw slowly. Only
    // the rows are rebuilt and the input is not one of them, so a redraw
    // mid-sentence cannot take the cursor.
    var aging = setInterval(function () { if (alive && items.length) draw(); }, 60000);

    return {
      destroy: function () { alive = false; clearInterval(aging); box.remove(); },
      // list.json moved under us -- another pane, another ship, a curl
      onUpdate: function () { read(); },
    };
  }

  return { 'todo': { label: 'todo', mount: mount } };
})();
