// <namespace-explorer>: the explorer as a web component, the directory
// browser. The page (browse.html) holds one full-size; an app page can
// hold one inside its own layout. Renders a directory listing via
// <file-table> and drives every action through POST endpoints — success
// re-fetches the listing in place (no page reloads), failure shows the
// server's text in the status toast. Dialogs are kit <modal-dialog>s.
// Navigation is client-side for dirs, normal for files.
//
//   el.mount({ url, scope, mount, page, storageKey })
//     url         the namespace path to open (the page passes location.pathname)
//     scope       ?scope= root, a namespace path (ignored when `mount` is set)
//     mount       {route, root, title, icon, rules}: an app serving this
//                 explorer at its own route (see MOUNT below)
//     page        true when the explorer IS the page: it then writes the
//                 browser url (history), the document title and favicon,
//                 and marks <body> `cols` in the finder view. An embedding
//                 page leaves it false and owns those itself.
//     storageKey  prefix for the explorer's localStorage keys (default
//                 'explorer'); an embedder names its own so tabs, view and
//                 tree state don't collide with the explorer page's
//     view        'list' | 'grid' | 'cols': fix the view and hide the
//                 toggle (an embedder that is always the finder)
//
// Light DOM on purpose: FileView and the app panes mount into the normal
// document, inject their own styles, and the kit components stay reachable.
const PREFIX = '/grubbery/ball';
const PANE_PAGE = '/grubbery/explorer/p';   // one moment as its own document
// the room's look. +dress reads whatever --ws- the room actually defines
// and uses this only as a fallback, for where custom properties do not
// enumerate -- a hand-kept list goes stale the moment a room names one
// more than it did.
const WS_VARS = [
  '--ws-ink', '--ws-dim', '--ws-mid', '--ws-line', '--ws-ground',
  '--ws-raise', '--ws-hover', '--ws-link', '--ws-bad', '--ws-surface',
  '--cm-key', '--cm-str', '--cm-num', '--cm-com', '--cm-def', '--cm-type', '--cm-tag',
];
const CFG_URL = PREFIX + '/apps/shell/ui/explorer/explorer.json';   // the settings grub, read and written
const VIM_URL = PREFIX + '/apps/shell/ui/explorer/vim-editor.json'; // the editor's own, the same way
// this ship's own routes, the only places a mount may load a pane script or
// ask for viewers from: the kernel's /grubbery/... and the shell's /apps/grubbery/...
const OWN_ROUTE = /^\/(grubbery|apps\/grubbery)\/[^\s]*$/;

// Where a room-relative moment is read against. The host says, and says it
// BEFORE it mounts anything -- which is why this stands out here rather than
// inside setup: a host that waited for a mount to exist before it could say
// where it stood would restore its whole arrangement against nothing. Unset
// is the honest answer for a host that stands nowhere.
let ROOTED = null;
window.PsRoot = (at) => { ROOTED = at || null; };

// ---- ONE flag decides which interface you get -------------------------
// Mobile and desktop are separate interfaces, not one that stretches, so
// exactly one test chooses between them and everything downstream reads
// the answer rather than asking its own question. `finger` is coarse AND
// no fine pointer anywhere, so a touchscreen laptop keeps its mouse and
// its desktop. ?m=1 / ?m=0 force either; ?diag=1 says why.
//
// Published, because nautilus is the same interface at another zoom and
// must not invent a second test -- a width here and a pointer there is
// how the two drift apart.
//
// A page that must have the answer before its first paint asks it in the
// head and publishes it (nautilus/phone.js, which stamps :root.phone with
// it). Where that has run, ITS answer stands: the alternative is this
// module asking the same question a second time, later, and the two
// disagreeing -- which is a mobile stylesheet over a desktop client. The
// test below is for the pages that load this module alone.
const PS_MOBILE = typeof window.PsMobile === 'boolean' ? window.PsMobile : (() => {
  const mq = (q) => { try { return window.matchMedia(q).matches; } catch (_) { return false; } };
  if (/[?&]m=1/.test(location.search)) return true;
  if (/[?&]m=0/.test(location.search)) return false;
  const finger = mq('(pointer: coarse)') && !mq('(any-pointer: fine)');
  const touch = (navigator.maxTouchPoints || 0) > 0;
  const smallScreen = ((window.screen && window.screen.width) || 9999) <= 900;
  return finger || mq('(max-width: 720px)') || (touch && smallScreen);
})();
try { window.PsMobile = PS_MOBILE; } catch (_) {}

function setup(root, opts) {
  const $ = (id) => root.querySelector('#' + id);
  const K = opts.storageKey || 'explorer';
  const PAGE = !!opts.page;
  // this IS the pane page (see opts.moment below). A rule asking to be
  // framed at its own document is already satisfied here, so the page
  // runs the script inline instead -- without this a page frames itself
  // forever.
  const STANDALONE = typeof opts.moment === 'string' && !!opts.moment;
  // frame EVERY pane, which is how a workspace draws now. ?frames=0 puts
  // the old in-document rendering back, for telling whether something is
  // the frame's doing; the url wins over the stored answer, and the answer
  // sticks so it survives the next moment.
  const PS_FRAMES = (() => {
    try {
      const q = new URLSearchParams(location.search).get('frames');
      if (q != null) { localStorage.setItem('ps-frames', q === '0' ? '0' : '1'); return q !== '0'; }
      return localStorage.getItem('ps-frames') !== '0';
    } catch (_) { return true; }
  })();
  // SCOPE: the explorer opened at a root. ?scope=/apps/foo/projects makes
  // that directory "/" for the crumbs, the tab titles and the parent link,
  // and the scope's tabs persist on their own. An app page is the explorer
  // scoped at the app's root (a clanker collection, a repo's working tree);
  // an element page is the explorer scoped at the element. The namespace
  // paths underneath are unchanged: every request still goes to the real
  // /grubbery/ball url, nothing is folded or hidden.
  // MOUNT: an app serving this explorer at its own route, declared as
  // {route, root, title, icon, rules}: urls under `route` are namespace
  // paths under `root`, so /grubbery/clanker/x is the explorer rooted at the
  // clanker collection, showing x. Same scope rules as ?scope=, with the
  // route's url form kept in history. `rules` (optional) is the same table
  // a view.json carries, inline: its own files, in its own explorer, open
  // in its own panes. The plain explorer has no rules; a path means a pane
  // only where the mounting app says so.
  const MOUNT = (opts.mount && opts.mount.route && opts.mount.root) ? opts.mount : null;
  const SCOPE = (MOUNT ? MOUNT.root : (opts.scope || '')).replace(/\/+$/, '');
  const ROOT = PREFIX + SCOPE;
  let SCOPE_NAME = (MOUNT && MOUNT.title) ? MOUNT.title : (opts.title || SCOPE.slice(SCOPE.lastIndexOf('/') + 1));
  // VIEW: without a mount, views are declared in the namespace: a
  // directory carries view.json ({rules, title, icon}) and it governs
  // everything under it. The explorer asks its server which declarations
  // govern a directory (<dir>?view=1&from= climbs from it to the scope
  // root and answers them) and matches the rules itself: one request per
  // directory, cached, and no ask per path. Rules arrive concatenated
  // outermost-first, each carrying the `at` that declared it, and the
  // first that matches wins — so an outer declaration takes the paths it
  // names and whatever it stays silent about falls through to an inner
  // one. Asked for the root once, for the chrome (title, icon); and per
  // tab, for the tab's own directory, so a path finds its declarations
  // wherever the sidebar is rooted, above it or inside it. Nothing
  // registers: carrying the file is declaring.
  const viewCache = {};   // dir -> Promise<decl|null>
  function viewFor(dir) {
    if (MOUNT) return Promise.resolve(null);
    if (!viewCache[dir]) viewCache[dir] = (async () => {
      try {
        const r = await fetch(dir + '?view=1&from=' + encodeURIComponent(SCOPE || '/'), { cache: 'no-store' });
        const v = r.ok ? await r.json() : null;
        if (v && typeof v.at === 'string' && Array.isArray(v.rules)) return v;
      } catch (e) { /* no views: the plain explorer */ }
      return null;
    })();
    return viewCache[dir];
  }
  // explorer.json: the settings this page opens with. Every default lives
  // here in the code, so the file holds only what someone changed and a key
  // nobody set is simply absent. A toggle in the page still writes
  // localStorage -- that is this browser's last word, and it wins over the
  // file, which is the standing preference.
  let CFG = CFG_DEFAULTS;
  // Reading them gates every pane: a dir and a file both wait on this before
  // they can know what an absent ?chrome means. So it settles as soon as the
  // settings are IN HAND -- the filling-in below is a write, and a write the
  // renders waited on was a workspace that did not render while a POST was
  // slow, or at all if it hung.
  const cfgReady = fetch(CFG_URL, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || typeof j !== 'object') return;
      CFG = Object.assign({}, CFG_DEFAULTS, j);
      fillIn(j);                                      // deliberately not awaited
    })
    .catch((e) => { console.warn('explorer: settings not read: ' + (e && e.message)); });
  // a setting the file has never held is written in, once, so the file says
  // what the page is doing instead of leaving you to infer it from code. Only
  // what is ABSENT: a value already there is a choice, and this must never be
  // able to undo one.
  //
  //   The keymap goes in whole, so the file says what every key does rather
  //   than being an empty object you have to read code to understand. The
  //   cost: a binding recorded here stops following the code, and a name that
  //   later stops existing is dropped with a warning (see the keymap setter).
  async function fillIn(j) {
    const missing = Object.keys(CFG_DEFAULTS).filter((k) => !(k in j));
    const noKeys = !('keys' in j);
    if (!missing.length && !noKeys) return;
    const out = Object.assign({}, CFG);
    if (noKeys) out.keys = defaultKeys();
    try {
      const r = await fetch(CFG_URL, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ action: 'write-text', content: JSON.stringify(out, null, 2) + '\n' }),
      });
      if (!r.ok) throw new Error('http ' + r.status + ' ' + (await r.text()));
      CFG = Object.assign({}, CFG_DEFAULTS, out);
    } catch (e) {
      // said, not swallowed: a silent failure here is a file that never gains
      // the keys with nothing anywhere to say why
      console.warn('explorer: could not fill in ' + CFG_URL + ': ' + (e && e.message));
    }
  }
  // the bindings as they come: gmux's own, plus the default key of every
  // switch this page declares. The host computes the same thing, but the
  // sessions page has no host to ask.
  const defaultKeys = () => {
    const G = customElements.get('gmux-host');
    const out = Object.assign({}, (G && G.KEYMAP) || {});
    for (const t of PANE_TOGGLES) if (t.key && t.id) out[t.key] = t.id;
    return out;
  };
  // a setting this browser has an opinion about, else the file's, else ours
  const pref = (key, lsKey, read) => {
    try { const v = localStorage.getItem(lsKey); if (v != null) return read(v); } catch (_) {}
    return CFG[key];
  };
  const viewReady = (MOUNT || !SCOPE) ? Promise.resolve() : viewFor(ROOT).then((v) => {
    if (!v) return;
    if (typeof v.title === 'string' && v.title && !opts.title) { SCOPE_NAME = v.title; setTitle(); }
    if (PAGE && typeof v.icon === 'string' && OWN_ROUTE.test(v.icon)) {
      const link = document.querySelector('link[rel="icon"]');
      if (link) link.href = v.icon;
    }
  });
  // a path as the scope shows it: relative to ROOT inside the scope, to the
  // namespace root otherwise (a symlink can resolve outside the scope)
  const rel = (p) => (p === ROOT || p.startsWith(ROOT + '/')) ? (p.slice(ROOT.length) || '/') : (p.slice(PREFIX.length) || '/');
  // the url for a namespace path, and back: the mount's route form inside
  // the scope, the ball url (with ?scope=) otherwise
  const toUrl = (p) => {
    if (MOUNT && (p === ROOT || p.startsWith(ROOT + '/'))) return MOUNT.route.replace(/\/+$/, '') + p.slice(ROOT.length);
    return SCOPE && !MOUNT ? p + '?scope=' + encodeURIComponent(SCOPE) : p;
  };
  const fromUrl = (u) => {
    if (!MOUNT) return u;
    const route = MOUNT.route.replace(/\/+$/, '');
    if (u === route || u.startsWith(route + '/')) return ROOT + u.slice(route.length).replace(/\/+$/, '');
    return u;
  };
  let here = fromUrl(opts.url || ROOT);
  let pageNav = true;              // the finder owns url routing until a client takes the page
  let dirPath = rel(here);
  // the page's title follows the explorer only when the explorer is the page
  const setTitle = () => { if (PAGE) document.title = SCOPE ? (SCOPE_NAME + (dirPath === '/' ? '' : ' ' + dirPath)) : dirPath; };

  function nav(p, push) {
    here = p;
    dirPath = rel(p);
    if (push !== false && PAGE) history.pushState(null, '', toUrl(p));
    setTitle();
    renderCrumbs();
    if (view === 'list') ft.showLoading(); else fg.showLoading();
    load();
  }
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-nav]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    nav(new URL(a.href).pathname);
  });
  // The phone client takes the whole page and keeps its OWN position in
  // history, so the finder's url routing must stand down — otherwise its
  // popstate runs first and re-navigates the finder (title, crumbs, a listing
  // load) underneath the client that is actually on screen.
  if (PAGE) window.addEventListener('popstate', () => { if (!pageNav) return; nav(fromUrl(location.pathname), false); });
  let data = null;
  // the finder is one view, so its trace is one flag. A gmux pane keeps
  // its own on the element, since a workspace has many.
  let traceOn = false;
  const ft = $('ft');

  function fmtSize(n) {
    if (n == null) return '–';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // ---- file-table setup ----
  ft.columns = [
    {
      key: 'name', label: 'Name', width: '30%',
      format: (v, item) => {
        if (item.kind === 'dir') return v + '/';
        return v;
      },
      link: (item) => {
        if (item.kind === 'dir') return here.replace(/\/$/, '') + '/' + item.name + '/';
        if (item.name === '') return here.replace(/\/$/, '') + '/$';
        if (item.binary) return here.replace(/\/$/, '') + '/' + item.name + '?pretty';
        // a symlink's name opens the link itself (its editor); the target
        // arrow, added below, is what follows it
        return here.replace(/\/$/, '') + '/' + item.name;
      },
      decorate: (cell, item) => {
        if (item.kind === 'symlink' && item.target) {
          const arrow = document.createElement('span');
          arrow.className = 'sym';
          arrow.textContent = ' → ';
          const a = document.createElement('a');
          a.className = 'sym';
          a.href = PREFIX + item.resolved;
          a.textContent = item.target;
          a.title = 'follow the link';
          a.addEventListener('click', (e) => { e.stopPropagation(); });
          cell.append(arrow, a);
        }
      },
    },
    {
      key: 'blot', label: 'Blot / Neck', cls: 'mono',
      format: (v, item) => {
        if (item.kind === 'dir') return item.neck || '–';
        return v || '–';
      },
      link: (item) => {
        if (item.kind === 'dir' && item['neck-url']) return item['neck-url'];
        if (item['blot-url']) return item['blot-url'];
        return null;
      },
    },
    {
      key: 'weir', label: 'Weir', cls: 'mono',
      // dirs only: a small restricted/unrestricted tag, the same thing as the
      // top-bar sandbox chip. Click to edit that directory's roads in the weir
      // modal — writes target that row's own URL, so the server edits it, not
      // the directory we're viewing.
      format: (v, item) => item.ghost ? '–' : item.kind === 'dir' ? (item.weir ? 'restricted' : 'unrestricted') : '',
      decorate: (cell, item) => {
        if (item.kind !== 'dir') return;
        if (item.ghost) return;   // nothing here to sandbox
        cell.style.cursor = 'pointer';
        cell.style.color = item.weir ? '#9a6700' : '#1a7f37';
        cell.title = "edit this directory's weir";
        cell.addEventListener('click', (e) => {
          e.stopPropagation();
          const dp = here.replace(/\/$/, '') + '/' + item.name;
          const show = (w) => renderWeir(w || null, dp, true, dp);
          // after an edit, load() refreshes children; re-read this row's weir
          weirRefresh = () => {
            const fresh = (data.children || []).find((c) => c.name === item.name);
            show(fresh ? fresh.weir : null);
          };
          show(item.weir);
          $('weir-modal').show();
        });
      },
    },
    {
      key: 'built', label: 'Build', cls: 'mono',
      // files: ✓ compiled, ✗ build error, blank for non-code or non-hoon.
      // Click the file (its name) to open the viewer's Build tab for the
      // detail/tang. Directories: a tally of the artifacts below them,
      // "✓ 12" when all compiled, "✗ 2 · ✓ 10" when some failed — a
      // failure anywhere below shows at every level, so open the dir to
      // drill down to it. Blank when nothing below has been built.
      format: (v, item) => {
        if (item.kind === 'dir') {
          if (!v || typeof v !== 'object') return '';
          return v.fail ? '✗ ' + v.fail + ' · ✓ ' + v.ok : '✓ ' + v.ok;
        }
        return v === 'vase' ? '✓' : v === 'tang' ? '✗' : '';
      },
      decorate: (cell, item) => {
        const v = item.built;
        if (item.kind === 'dir') {
          if (!v || typeof v !== 'object') return;
          // each count in its own color: the ✗ tally red and bold, the ✓
          // tally green, whatever the mix
          cell.textContent = '';
          if (v.fail) {
            const bad = document.createElement('span');
            bad.textContent = '✗ ' + v.fail;
            bad.style.color = 'var(--ws-bad, #cf222e)'; bad.style.fontWeight = '700';
            cell.appendChild(bad);
            cell.appendChild(document.createTextNode(' · '));
            cell.title = v.fail + ' build error' + (v.fail === 1 ? '' : 's') + ' below — open the directory to find them';
          } else {
            cell.title = v.ok + ' artifact' + (v.ok === 1 ? '' : 's') + ' below, all compiled';
          }
          const good = document.createElement('span');
          good.textContent = '✓ ' + v.ok;
          good.style.color = '#116329';
          cell.appendChild(good);
          return;
        }
        if (v === 'vase') { cell.style.color = '#116329'; }
        else if (v === 'tang') {
          cell.style.color = 'var(--ws-bad, #cf222e)'; cell.style.fontWeight = '700';
          cell.title = 'build error — open the file for the tang';
        }
      },
    },
    {
      key: 'bang', label: 'Run', cls: 'mono',
      // the bang, out of the Name cell and into a column of its own. It used
      // to be a red "!" glued to the filename opening a modal; a crash is
      // process state, which is what this column is for, and it opens as a
      // rendering of the path (?view=run) like weir and the rest -- in the
      // pane's target, in history, back returns.
      //
      // A directory's `bang` is a bang somewhere BELOW it, so a crash shows
      // at every level down to the grub that holds it, the way Build's ✗
      // tally does.
      format: (v, item) => {
        if (item.kind === 'boom') return 'boom';
        if (item.kind === 'dir') return v ? 'banged' : '';
        return v ? 'banged' : '';
      },
      decorate: (cell, item) => {
        const text = item.kind === 'boom' ? item.boom : item.bang;
        if (!text) return;
        cell.style.color = 'var(--ws-bad, #cf222e)';
        cell.style.fontWeight = '700';
        cell.style.cursor = 'pointer';
        cell.title = item.kind === 'dir'
          ? 'something below here is banged — open to drill down'
          : 'the crash, in full';
        cell.addEventListener('click', (e) => {
          e.stopPropagation();
          const p = here.replace(/\/$/, '') + '/' + item.name;
          route(p + '?view=run', item.kind === 'dir' ? 'dir' : 'file', null);
        });
      },
    },
    {
      key: 'mime', label: 'Mime Type', cls: 'mono',
      format: (v, item) => {
        if (item.ghost) return '–';
        if (item.kind === 'dir' || item.kind === 'symlink' || item.kind === 'boom') return '–';
        return v || '–';
      },
    },
    {
      key: 'size', label: 'Size', cls: 'mono',
      format: (v, item) => {
        if (item.ghost) return '–';
        if (item.kind === 'dir' || item.kind === 'symlink' || item.kind === 'boom') return '–';
        return fmtSize(v);
      },
    },
    { key: 'modified', label: 'Modified', cls: 'mono' },
  ];

  ft.actions = (item) => {
    if (item.kind === 'dir') {
      return [
        { label: 'New folder…', action: 'new-folder' },
        { label: 'New nexus…', action: 'new-nexus' },
        { label: 'New file…', action: 'new-file' },
        { label: 'New symlink…', action: 'new-symlink' },
        { label: 'Download', action: 'download' },
        { label: 'Rename', action: 'rename' },
        { label: 'Move', action: 'move' },
        { label: 'Copy', action: 'copy' },
        { label: 'Delete', action: 'delete', danger: true },
      ];
    }
    const acts = [
      { label: 'Download', action: 'download' },
      { label: 'Rename', action: 'rename' },
      { label: 'Move', action: 'move' },
      { label: 'Copy', action: 'copy' },
      { label: 'Delete', action: 'delete', danger: true },
    ];
    return acts;
  };

  // ---- file-grid setup ----
  const fg = $('fg');
  fg.baseHref = here;
  fg.actions = ft.actions;

  // ---- finder (cols) view: the whole subtree rooted at the current
  // directory, via the shared <tree-view> (lib/ui/tree-view.js) — the whole
  // subtree's names prefetch in the background right after render (the
  // component's own job, see tree-view.js), a dir's name navigates the page
  // (same data-nav handling as the breadcrumbs), a file opens/focuses a tab.
  // A tabbed FileView preview sits on the right. The component's own defaults
  // are already explorer's look, so no --tv-* overrides are needed here.
  const finder = $('finder');
  const finderTree = $('finder-tree'); // a <tree-view> element
  const finderTreeToggle = $('finder-tree-toggle');
  const badgesToggle = $('finder-badges-toggle');
  let badgesOn = true;
  try { badgesOn = localStorage.getItem(K + '-badges') !== 'off'; } catch (e) {}
  cfgReady.then(() => { try { if (localStorage.getItem(K + '-badges') == null) badgesOn = CFG.badges !== false; } catch (_) {} });

  // the whole subtree under `here` comes down as ONE nested document from
  // ?tree=1 ({dirs: {name: subtree}, files: [name]}, names only — see
  // explorer.hoon's +tree-json); getChildren answers from it synchronously.
  let treeDoc = null;
  function treeNodeAt(path) {
    const rel = path.slice(here.length).split('/').filter(Boolean);
    let node = treeDoc;
    for (const seg of rel) {
      node = node && node.dirs && node.dirs[seg];
      if (!node) return null;
    }
    return node;
  }
  function getChildren(path) {
    const node = treeNodeAt(path);
    if (!node) return [];
    return Object.entries(node.dirs).map(([n, sub]) => ({
      name: n, isDir: true, kind: 'dir',
      hasWeir: !!(sub && sub.weir), neck: (sub && sub.neck) || null,
    })).concat(node.files.map((f) => ({
      name: f.name, isDir: false, kind: 'file', blot: f.blot || null,
    })));
  }
  finderTree.getChildren = getChildren;
  // the sidebar is the launcher: a click opens (or focuses) a tab for that
  // item. Navigation WITHIN a tab (its listing rows, crumbs, back/fwd) stays
  // in the tab — see navigateTab.
  finderTree.onOpenDir = (item, path) => openOrFocusTab(path, 'dir');
  finderTree.onOpenFile = (item, path) => openOrFocusTab(path, 'file');
  finderTree.decorateRow = (row, item, path) => {
    // item.__dir is the directory this item actually lives in —
    // handleAction posts there, not to the page's current root
    item.__dir = path.slice(0, path.lastIndexOf('/')) || PREFIX;
    row.__item = item;
    // badges come from the shared kit builder (lib/ui/badges.js). The ?tree=1
    // payload carries presence + names only, so each click fetches that row's
    // listing lazily: weir → the editable modal, neck/blot → navigate.
    window.attachBadges(row, item, {
      enabled: badgesOn,
      onWeir: () => openWeirFor(path),
      onNeck: () => openRefFor(item.__dir, item.name, 'neck'),
      onBlot: () => openRefFor(item.__dir, item.name, 'blot'),
    });
  };
  // a sidebar badge click fetches that row's listing lazily — the tree payload
  // carries only presence, not the roads/ref the detail views need.
  function openWeirFor(url) {
    fetch(url + '?list=1').then((r) => r.json()).then((d) => {
      const show = (w) => renderWeir(w || null, url, true, url);
      weirRefresh = () =>
        fetch(url + '?list=1').then((r) => r.json()).then((dd) => show(dd.weir)).catch(() => {});
      show(d.weir);
      $('weir-modal').show();
    }).catch((e) => toast('weir load failed: ' + e, true));
  }
  function openRefFor(dirUrl, name, kind) {
    fetch(dirUrl + '?list=1').then((r) => r.json()).then((d) => {
      const it = (d.children || []).find((c) => c.name === name);
      const u = it && (kind === 'neck' ? it['neck-url'] : it['blot-url']);
      if (u) { location.href = u; return; }
      toast('no ' + kind + ' link', true);
    }).catch((e) => toast(kind + ' load failed: ' + e, true));
  }
  // the sidebar follows its root in fold mode, so a file made or removed
  // anywhere under it re-fetches the subtree and redraws (open dirs stay
  // open through persistKey). Before this the finder was rendered only on
  // navigation and never on a change: the one tree on the page that could
  // not go live. Re-pointed only when the root moves, since this render is
  // also the refetch the follow fires.
  let finderLive = null, finderLiveRoot = null;
  async function renderFinderTree() {
    const root = here;
    try {
      const r = await fetch(root + '?tree=1', { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      treeDoc = await r.json();
    } catch (e) { toast('tree failed: ' + e, true); return; }
    if (root !== here) return; // navigated again while this was in flight
    finderTree.root = here;
    finderTree.persistKey = K + '-tree:' + here;
    finderTree.upRow = null; // the breadcrumbs are the way up
    finderTree.render(getChildren(here));
    finderTree.markActive(activeTabPath);
    updateTreeToggleLabel();
    if (finderLiveRoot !== here) {
      if (finderLive) finderLive();
      finderLiveRoot = here;
      const ns = here.startsWith(PREFIX) ? (here.slice(PREFIX.length) || '/') : here;
      finderLive = live([{ road: ns === '/' ? '/' : ns.replace(/\/$/, '') + '/', fold: true }], null, renderFinderTree);
    }
  }
  function updateTreeToggleLabel() {
    finderTreeToggle.textContent = finderTree.anyOpen ? 'collapse all' : 'expand all';
  }
  finderTreeToggle.addEventListener('click', async () => {
    if (finderTreeToggle.textContent === 'expand all') await finderTree.expandAll();
    else await finderTree.collapseAll();
    updateTreeToggleLabel();
  });
  function updateBadgesToggleLabel() {
    badgesToggle.textContent = badgesOn ? 'hide badges' : 'show badges';
  }
  badgesToggle.addEventListener('click', () => {
    badgesOn = !badgesOn;
    try { localStorage.setItem(K + '-badges', badgesOn ? 'on' : 'off'); } catch (e) {}
    for (const b of finderTree.shadowRoot.querySelectorAll('.row-badges'))
      b.style.display = badgesOn ? 'inline-flex' : 'none';
    updateBadgesToggleLabel();
  });
  updateBadgesToggleLabel();

  // the preview pane is a <tab-group> of shared <FileView>s — full Source|
  // Preview|Edit|Save per open file, same component as the file page. Tabs
  // persist across directory navigation (and across reloads, via
  // localStorage): opening a file adds or focuses a tab, it doesn't replace
  // whatever else is already open.
  const TABS_KEY = K + '-tabs' + SCOPE;   // a scope keeps its own tabs
  const finderTabs = $('finder-tabs');
  let activeTabPath = null;

  // a split-view tab is a uniform "location tab": a panel carrying its current
  // path and its own history {stack:[{path,kind}], idx}, with a ◀▶ chrome bar
  // above a body that renders either a dir listing (<file-table>) or a FileView,
  // chosen by the location's kind. navigateTab is the single sink every nav
  // source funnels through; there is no longer a fixed directory tab.
  const tabPanels = () => [...finderTabs.children].filter((p) => p.hasAttribute('tab-label'));
  const activePanel = () => tabPanels().find((p) => !p.hidden) || tabPanels()[0] || null;

  // reflect the active tab onto its tree row (cheap — no re-render)
  function markActiveInTree(path) {
    activeTabPath = path;
    finderTree.markActive(path);
  }
  function selectPanel(panel) {
    const idx = tabPanels().indexOf(panel);
    if (idx >= 0) finderTabs.select(idx);
  }
  function tabLabel(path, kind) {
    const disp = rel(path);
    const base = disp === '/' ? '/' : disp.slice(disp.lastIndexOf('/') + 1);
    return kind === 'dir' ? (base === '/' ? '/' : base + '/') : base;
  }

  // a dir listing inside a tab: the list view's columns, but the name link and
  // row navigation drive navigateTab on THIS tab rather than a page load
  function makeDirTable(panel) {
    const t = document.createElement('file-table');
    t.style.height = '100%';
    t.columns = ft.columns.map((c) => c.key !== 'name' ? c : Object.assign({}, c, {
      link: (item) => (t.__dir || '').replace(/\/$/, '') + '/' + (item.kind === 'dir' ? item.name + '/' : item.name === '' ? '$' : item.name),
    }));
    t.actions = ft.actions;
    t.addEventListener('ft-navigate', (e) => {
      const { item, href } = e.detail;
      if (item) navigateTab(panel, href, item.kind);
    });
    t.addEventListener('ft-action', handleAction);
    return t;
  }
  // a dir listing as the desktop/icon grid instead of rows
  function makeDirGrid(panel, path) {
    const g = document.createElement('file-grid');
    g.style.height = '100%';
    g.baseHref = path;
    g.actions = ft.actions;
    g.addEventListener('ft-navigate', (e) => {
      const { item, href } = e.detail;
      if (item) navigateTab(panel, href, item.kind);
    });
    g.addEventListener('ft-action', handleAction);
    return g;
  }
  function dirModeDefault() {
    return pref('dirMode', K + '-dir-mode', (v) => (v === 'grid' ? 'grid' : 'table')) === 'grid' ? 'grid' : 'table';
  }
  // active/idle look for a tab's view-mode buttons — mirrors the top bar's
  // #view-toggle .on state (blue) vs the plain bordered button
  function styleModeBtn(btn, active) {
    // a disabled mode button is a declared pane that may not run here:
    // muted, crossed, its title says why (set where the viewer was asked)
    if (btn.disabled) {
      btn.style.background = 'var(--ws-raise, #f6f8fa)'; btn.style.borderColor = 'var(--ws-line, #d0d7de)';
      btn.style.color = 'var(--ws-dim, #8b949e)'; btn.style.fontWeight = '400'; btn.style.cursor = 'not-allowed';
      return;
    }
    btn.style.cursor = '';
    btn.style.background = active ? 'var(--ws-sel, #ddf4ff)' : 'var(--ws-ground, #fff)';
    btn.style.borderColor = active ? '#54aeff' : 'var(--ws-line, #d0d7de)';
    btn.style.color = active ? 'var(--ws-link, #0969da)' : 'var(--ws-ink, #24292f)';
    btn.style.fontWeight = active ? '600' : '400';
  }
  // clickable path breadcrumbs for a dir tab — each segment navigates THIS tab
  // (and so lands in its history), the way the old top-bar crumbs did the page
  function buildCrumbs(panel, path) {
    const wrap = panel._crumbs;
    wrap.textContent = '';
    const mk = (label, p) => {
      const a = document.createElement('a');
      a.textContent = label; a.href = p;
      a.style.cssText = 'color:var(--ws-mid, #57606a);text-decoration:none;padding:1px 3px;border-radius:4px;white-space:nowrap';
      a.addEventListener('mouseenter', () => { a.style.background = 'var(--ws-hover, #eaeef2)'; });
      a.addEventListener('mouseleave', () => { a.style.background = ''; });
      a.addEventListener('click', (e) => { e.preventDefault(); navigateTab(panel, p, 'dir'); });
      return a;
    };
    const sep = () => { const s = document.createElement('span'); s.textContent = '/'; s.style.color = '#c0c7d0'; return s; };
    const base = (path === ROOT || path.startsWith(ROOT + '/')) ? ROOT : PREFIX;
    wrap.appendChild(mk('/', base));
    let acc = base;
    (path.slice(base.length) || '').split('/').filter(Boolean).forEach((s, i) => {
      acc += '/' + s;
      if (i > 0) wrap.appendChild(sep()); // the root crumb already shows the first '/'
      wrap.appendChild(mk(s, acc));
    });
  }

  // the single navigation sink: point `panel` at `path` (dir or file), render
  // it, and — unless replaying back/forward — push onto the tab's own history
  async function navigateTab(panel, path, kind, push = true) {
    const h = panel._hist;
    if (push && !(h.idx >= 0 && h.stack[h.idx] && h.stack[h.idx].path === path)) {
      h.stack = h.stack.slice(0, h.idx + 1);
      h.stack.push({ path, kind });
      h.idx = h.stack.length - 1;
    }
    panel.dataset.path = path;
    panel._rendered = true;
    panel.setAttribute('tab-label', tabLabel(path, kind));
    panel.setAttribute('tab-title', rel(path));
    finderTabs.refresh();
    panel._back.disabled = h.idx <= 0;
    panel._fwd.disabled = h.idx >= h.stack.length - 1;
    panel._back.style.opacity = panel._back.disabled ? '.3' : '';
    panel._fwd.style.opacity = panel._fwd.disabled ? '.3' : '';
    if (panel._fv) { panel._fv.destroy(); panel._fv = null; }
    panel._body.textContent = '';
    if (kind === 'dir') {
      // chrome: clickable breadcrumbs + the rows/desktop view icons
      buildCrumbs(panel, path);
      panel._modeWrap.style.display = 'inline-flex';   // not '': the gap needs flex
      // the listing first: it also says which nexus this dir runs (its
      // neck), which the app's viewer endpoint is told
      let d = null;
      try {
        const r = await fetch(path + '?list=1');
        if (!r.ok) throw new Error(r.status);
        d = await r.json();
      } catch (e) { toast('listing failed: ' + e, true); }
      if (panel.dataset.path !== path) return; // moved on while in flight
      if (d && Array.isArray(d.children)) d.children = d.children.concat(await psGhosts(path, psArgs(path)));
      if (panel.dataset.path !== path) return; // moved on while in flight
      const neckDisp = d && d.nexus && typeof d.nexus.display === 'string' ? d.nexus.display : '-';
      const neck = neckDisp === '-' ? '' : neckDisp;
      // the app's pane for this dir, if it has one: a third mode, shown
      // first unless this tab has chosen rows or desktop by hand
      let viewer = await viewerFor(path, 'dir', neck);
      if (panel.dataset.path !== path) return; // moved on while in flight
      // a pane that is declared but may not run here: its button shows,
      // disabled and saying why, so the declaration is visible even though
      // the pane is not; the tab falls back to rows or desktop
      // an app may answer a dir with a layout; the workspace opens those,
      // this finder shows the rows and says so on the disabled View button
      if (viewer && viewer.layout && !viewer.mount) viewer = { label: 'View', blocked: 'it is a layout (' + viewer.layout + '), which the workspace opens' };
      const blocked = viewer && viewer.blocked ? viewer : null;
      if (blocked) viewer = null;
      panel._dirViewer = viewer;
      panel._modeView.style.display = (viewer || blocked) ? '' : 'none';
      panel._modeView.disabled = !!blocked;
      panel._modeView.title = blocked ? ('the "' + blocked.label + '" pane is declared for this path but not allowed: ' + blocked.blocked) : '';
      if (viewer) panel._modeView.textContent = viewer.label || 'View';
      if (blocked) panel._modeView.textContent = blocked.label + ' ⊘';
      let mode = panel._dirMode;
      if (viewer && !panel._modeChosen) mode = 'view';
      if (!viewer && mode === 'view') mode = dirModeDefault();
      styleModeBtn(panel._modeRows, mode === 'table');
      styleModeBtn(panel._modeGrid, mode === 'grid');
      styleModeBtn(panel._modeView, mode === 'view');
      if (mode === 'view') {
        // a dir pane navigates this tab to a dir by default, or to a file
        // when it says so: onNavigate(url, 'file'). A relative url
        // ('./chat') is against this dir, as everywhere else (psRel)
        try { panel._fv = viewer.mount(panel._body, { url: path, onNavigate: (u, k) => navigateTab(panel, psRel(path, u), k === 'file' ? 'file' : 'dir') }) || { destroy() {} }; }
        catch (e) { panel._body.textContent = 'viewer failed: ' + e; }
        if (!panel.hidden) markActiveInTree(path);
        saveTabs();
        return;
      }
      const view = mode === 'grid' ? makeDirGrid(panel, path) : makeDirTable(panel);
      if (mode !== 'grid') view.__dir = path;
      panel._body.appendChild(view);
      if (d) {
        d.children.forEach((c) => { c.__dir = path; }); // handleAction posts there
        view.items = d.children;
      } else view.showLoading();
    } else {
      // a file: FileView carries its own crumbs; wire them to navigate in-tab
      panel._crumbs.textContent = '';
      const n = document.createElement('span');
      n.textContent = path.slice(path.lastIndexOf('/') + 1);
      n.style.cssText = 'color:var(--ws-dim, #8b949e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 3px';
      panel._crumbs.appendChild(n);
      panel._modeWrap.style.display = 'none';
      // under a scope the header crumb starts at the scope's root, like the tree
      const opts = { url: path, wrapKey: K + '-wrap', crumbBase: ROOT, onNavigate: (u) => navigateTab(panel, psRel(path.slice(0, path.lastIndexOf('/')) || '/', u), 'dir') };
      // a registered viewer for this file's mark becomes FileView's first
      // pane (the file itself stays one click away in Source)
      const viewer = await viewerFor(path, 'file');
      if (panel.dataset.path !== path) return; // moved on while in flight
      if (viewer && !viewer.blocked) opts.viewer = viewer;
      panel._fv = window.FileView.mount(panel._body, opts);
      // a declared pane that may not run: say so above the file, so the
      // declaration is visible even though the pane is not
      if (viewer && viewer.blocked) {
        const note = document.createElement('div');
        note.style.cssText = 'margin:0 0 8px;padding:6px 10px;border:1px solid #e0d4f7;background:#f6f3fc;border-radius:7px;font:12px/1.5 -apple-system,sans-serif;color:var(--ws-mid, #57606a)';
        note.innerHTML = '<b style="color:#8250df">' + viewer.label + ' ⊘</b> a pane is declared for this file but not allowed here: ' + viewer.blocked;
        panel._body.insertBefore(note, panel._body.firstChild);
      }
    }
    if (!panel.hidden) markActiveInTree(path);
    saveTabs();
  }

  // RULES: a declaration's `rules` is an ordered table, matched against a
  // path to decide how it opens. A rule is
  //
  //   {at, match, kind?, view?, layout} | {at, match, kind?, view?, pane}
  //
  // `at` is the directory that declared it (stamped on by the server; a
  // mount names its own root). `match` is the path pattern, relative to
  // `at`: literal segments, `*` for one segment and `**` for one or more,
  // either of which may carry a literal tail ('*.json', '**.grp') matched
  // off the end of the segment and left out of the capture. `kind` is
  // 'file' or 'dir'; `view` is the ?view= the moment asked for (a string
  // or a list of them), and a rule that names none answers only the bare
  // path. The first rule that matches wins.
  //
  // What it answers is either {layout: url} — the directory opens as a
  // workspace laid out by that file — or a pane:
  //
  //   pane: {view, script, args?, page?, follow?: [{road, body|fold}]}
  //
  // `page` renders the view in a document of ITS OWN, at
  // /grubbery/explorer/p/<moment>: the workspace frames that page, and
  // the page runs this same rule and script. The same view either way,
  // and one that can be opened in a browser tab on its own. Adding the
  // key converts a view; removing it converts it back.
  //
  // The script is a module exporting
  // panes = { <view>: { label, mount(root, opts) -> { destroy() } } },
  // the same contract as FileView, with opts = {url, args, onNavigate}. A
  // name is the module's own, so two apps may both hold a `record`. A
  // file's pane is FileView's first pane; a dir's pane is a third mode of
  // the dir tab beside rows and desktop. Loaded lazily, once; a path no
  // rule claims (or a script that fails) just gets the usual view. A pane
  // is about the path it opens on: that is a convention the app keeps, not
  // a rule the explorer enforces. The script runs with this page's reach, so
  // only this ship's own routes are loaded: a /grubbery/... path, never
  // another origin.
  //
  // Urls and roads inside a rule are spelled './x' for the declaring
  // directory's own files, or absolutely. `{0}` in them is the matched
  // path, `{1}`… the captures in order, `{view}` the asked view.
  const MOUNT_RULES = (MOUNT && Array.isArray(MOUNT.rules)) ? MOUNT.rules.map((r) => Object.assign({ at: SCOPE || '/' }, r)) : null;
  // one pattern against one relative path, yielding the captures or null.
  // '**' spans any number of segments, none included: a thing found at any
  // depth is found at the top too.
  function patMatch(ps, ss, caps) {
    if (!ps.length) return ss.length ? null : caps;
    const p = ps[0];
    const deep = /^\*\*(.*)$/.exec(p);
    if (deep) {
      for (let n = deep[1] ? 1 : 0; n <= ss.length; n++) {
        const taken = ss.slice(0, n);
        if (deep[1]) {
          const last = taken[n - 1];
          if (!last.endsWith(deep[1]) || last.length === deep[1].length) continue;
          taken[n - 1] = last.slice(0, -deep[1].length);
        }
        const got = patMatch(ps.slice(1), ss.slice(n), caps.concat([taken.join('/')]));
        if (got) return got;
      }
      return null;
    }
    if (!ss.length) return null;
    const one = /^\*(.*)$/.exec(p);
    if (one) {
      let seg = ss[0];
      if (one[1]) {
        if (!seg.endsWith(one[1]) || seg.length === one[1].length) return null;
        seg = seg.slice(0, -one[1].length);
      }
      return patMatch(ps.slice(1), ss.slice(1), caps.concat([seg]));
    }
    if (ss[0] !== p) return null;
    return patMatch(ps.slice(1), ss.slice(1), caps);
  }
  const subst = (s, caps, rel, view) => String(s).replace(/\{(\d+|view)\}/g, (_m, k) =>
    k === 'view' ? (view || '') : (k === '0' ? rel : (caps[+k - 1] != null ? caps[+k - 1] : '')));
  // './x' names a file of the directory that declared the rule; a road is
  // the namespace path, a url the way this page fetches one
  const ruleRoad = (s, at) => (s.startsWith('./') ? (at === '/' ? '' : at.replace(/\/+$/, '')) + s.slice(1) : s).replace(/\/{2,}/g, '/');
  const ruleUrl = (s, at) => s.startsWith('./') ? PREFIX + ruleRoad(s, at) : s;
  // an arg spelled './x' is a place of the declaring directory's, like a
  // road; anything else is handed over as written
  function argsOf(src, fill, at) {
    const out = {};
    for (const k of Object.keys(src)) {
      const v = src[k];
      out[k] = (typeof v === 'string') ? ruleRoad(fill(v), at) : v;
    }
    return out;
  }
  // the first rule claiming this path, with its captures filled in
  function matchRules(rules, path, kind, askView) {
    const want = askView || '';
    for (const r of rules) {
      if (!r || typeof r.at !== 'string' || typeof r.match !== 'string') continue;
      if (r.kind && r.kind !== kind) continue;
      // no `view` answers the bare path alone; '*' answers whatever was asked
      if (r.view === undefined ? want : !(Array.isArray(r.view) ? r.view : [r.view]).some((v) => v === '*' || String(v) === want)) continue;
      const base = PREFIX + r.at.replace(/\/+$/, '');
      const rel = path === base ? '' : path.startsWith(base + '/') ? path.slice(base.length + 1) : null;
      if (rel === null) continue;
      const caps = patMatch(r.match === '' ? [] : r.match.split('/'), rel === '' ? [] : rel.split('/'), []);
      if (!caps) continue;
      const fill = (s) => subst(s, caps, rel, want);
      // `icon`: what the tab of a moment matching this rule wears. Per RULE,
      // so one app marks the parts worth marking -- a chat, a clanker, its
      // own root -- and says nothing about the rest, which is most of them.
      // There is no inheriting: an icon appears where one was asked for.
      // './icon.svg' is the declaring nexus's, and the captures are in hand,
      // so './{1}/{2}.clanker/icon.svg' is each instance's own. On this ship
      // only: a tab icon is fetched by every tab that shows it, and a
      // declaration naming somewhere else would make that a beacon.
      const iconUrl = (typeof r.icon === 'string' && r.icon) ? ruleUrl(fill(r.icon), r.at) : '';
      const icon = (iconUrl && OWN_ROUTE.test(iconUrl)) ? iconUrl : '';
      // a rule that names neither a layout nor a pane STOPS the search:
      // this path is the explorer's own to render, and the rules below it
      // do not get to claim it (+pick-viewer's `~`). It may still have said
      // what the tab wears -- marking a path is not claiming how it renders.
      if (typeof r.layout !== 'string' && !r.pane) return { none: true, icon };
      // a layout file is a template: `vars` names what to put in it, so one
      // file lays out every instance ({"layout": "./repo-layout.json",
      // "vars": {"repo": "{1}"}} fills {repo} wherever it appears).
      if (typeof r.layout === 'string') {
        const vars = {};
        if (r.vars && typeof r.vars === 'object') for (const k of Object.keys(r.vars)) vars[k] = fill(String(r.vars[k]));
        return { layout: ruleUrl(fill(r.layout), r.at), vars, icon };
      }
      const p = r.pane;
      if (typeof p.view !== 'string') return { none: true };
      return {
        icon,
        pane: {
          view: fill(p.view),
          script: typeof p.script === 'string' ? ruleUrl(fill(p.script), r.at) : '',
          //  render in a document of its own (the pane page) rather than
          //  in the workspace's
          page: !!p.page,
          args: (p.args && typeof p.args === 'object') ? argsOf(p.args, fill, r.at) : {},
          follow: Array.isArray(p.follow) ? p.follow.filter((f) => f && typeof f.road === 'string')
            .map((f) => ({ road: ruleRoad(fill(f.road), r.at), body: !!f.body, fold: !!f.fold })) : null,
        },
      };
    }
    return null;
  }
  // ---- where panes come from ----
  // A pane is addressed by the pair the rule already names: the script
  // that holds it and the name it has inside that script. The script is
  // a module exporting `panes` ({name: {label, mount}}), imported once
  // and filed under its url, so the name is the module's to choose: two
  // apps may both call a pane `record` and never meet.
  const viewerLoads = {};      // script url -> Promise<{name: impl}>
  function paneScript(src) {
    if (!viewerLoads[src]) viewerLoads[src] = import(src).then((mod) => {
      const panes = mod && mod.panes;
      return (panes && typeof panes === 'object') ? panes : {};
    });
    return viewerLoads[src];
  }
  // one pane, or null when the script will not load or holds no such name
  async function paneFrom(src, view) {
    let got;
    try { got = await paneScript(src); } catch (e) { return null; }
    const v = got && got[view];
    return (v && typeof v.mount === 'function') ? v : null;
  }
  // a stock viewer by name + script: the explorer's own renderers (the tree),
  // loaded once, mounted like any declared one. null when it will not load.
  const stockViewer = (view, src) => paneFrom(src, view);
  // +declaredIcon: the icon the rules give this moment, or '' for the many
  // that are given none. Asked apart from +viewerFor because it is a
  // different question: a rule may name an icon and no pane, name one on a
  // layout, or be the rule that stops the search -- all of which are a `null`
  // viewer. The walk it reads is memoized per declaring directory and has
  // already run for this pane, so asking costs a match, not a fetch.
  async function declaredIcon(path, kind, askView) {
    try {
      await viewReady;
      const VIEW = MOUNT ? null : await viewFor(kind === 'dir' ? path : path.slice(0, path.lastIndexOf('/')) || PREFIX);
      const rules = MOUNT ? MOUNT_RULES : (VIEW ? VIEW.rules : null);
      if (!rules || !rules.length) return '';
      const rule = matchRules(rules, kind === 'dir' ? path.replace(/\/+$/, '') : path, kind === 'dir' ? 'dir' : 'file', askView);
      return (rule && rule.icon) || '';
    } catch (_) { return ''; }
  }
  // `view`: the moment's ?view= when it is not one the host renders itself
  // (rows|grid|tree); a rule names its own view names (a selector, a
  // record form) and the bare path (no view) opens as whatever claims it
  async function viewerFor(path, kind, neck, askView) {
    try {
      await viewReady;
      // whose rules: the mount's own, or the ones governing THIS path (the
      // declarations from the scope root down to the tab's own directory)
      const VIEW = MOUNT ? null : await viewFor(kind === 'dir' ? path : path.slice(0, path.lastIndexOf('/')) || PREFIX);
      const rules = MOUNT ? MOUNT_RULES : (VIEW ? VIEW.rules : null);
      if (!rules || !rules.length) return null;
      // a directory is named by `kind`, not by a trailing slash, and the same
      // directory reached two ways is spelled both ways: a layout entry says
      // './itineraries', a typed path says 'itineraries/'. Match one
      // spelling, or a rule matches depending on how you got there.
      const rule = matchRules(rules, kind === 'dir' ? path.replace(/\/+$/, '') : path, kind === 'dir' ? 'dir' : 'file', askView);
      if (!rule || rule.none) return null;
      // {layout}: this DIRECTORY opens as a layout (a url on this ship)
      // rooted at it: entry paths in the layout starting with './'
      // resolve against the opened dir. One layout, any instance.
      if (rule.layout) return OWN_ROUTE.test(rule.layout) ? { layout: rule.layout, vars: rule.vars } : null;
      const pane = rule.pane;
      // {view: 'frame', args: {url}}: the stock frame, no script of the app's
      if (pane.view === 'frame') return { label: 'frame', follow: null, mount: (root, opts) => frameMount(root, Object.assign({}, opts, { args: pane.args })) };
      // {page: true}: this view renders in a document of its own, at
      // /grubbery/explorer/p/<moment>. The page runs the SAME rule and
      // the same script -- the only difference is whose document it is --
      // so the pane here is a frame pointing at it, and the page itself
      // must not frame again (STANDALONE). A view converts by adding one
      // key, and converts back by removing it.
      if (pane.page && !STANDALONE) {
        const to = 'url:' + PANE_PAGE + psMoment(path);
        return { label: pane.view || 'page', follow: null, mount: (root, opts) => frameMount(root, Object.assign({}, opts, { url: to })) };
      }
      const src = pane.script, view = pane.view;
      if (!OWN_ROUTE.test(src)) { toast('viewer refused: needs a view name and a script on this ship', true); return null; }
      let held;
      try { held = await paneScript(src); }
      catch (e) {
        // the pane exists but its script would not run. Say WHY, so a
        // declared view that is not allowed here is shown as such and
        // not mistaken for no view: the kernel marks a script it served
        // inert because its app's weir does not reach eyre
        // (x-grubbery-serve: sandboxed); a 404 is a missing script;
        // anything else is a broken one.
        const why = await blockedWhy(src);
        return { label: view, blocked: why };
      }
      const v = held && held[view];
      // the script ran: say what it DOES hold, so a renamed pane reads as
      // a rule pointing at the wrong name rather than as a broken script
      if (!v || typeof v.mount !== 'function') {
        const has = Object.keys(held || {});
        return { label: view, blocked: 'that script has no "' + view + '" pane' + (has.length ? ' (it holds ' + has.join(', ') + ')' : '') };
      }
      // the rule's args ride along with the pane; a mount passes them through
      const args = pane.args;
      // follow: the roads this instance's rendering depends on, [{road, body?}].
      // The explorer keeps them on its one stream (see live) and tells the
      // mounted pane when they move; absent → the rendering is static.
      const follow = pane.follow ? pane.follow.filter((f) => f.road.startsWith('/')) : null;
      // chrome: this pane says it can show itself without its own chrome,
      // so the host offers the toggle over it. Absent, the pane is left alone.
      return { label: v.label, follow, chrome: !!v.chrome, mount: (root, opts) => v.mount(root, Object.assign({}, opts, { args })) };
    } catch (e) { toast('viewer: ' + e.message, true); return null; }
  }
  // a layout template's {name} holes, filled from the rule's `vars` before
  // it is parsed: one file for every instance of a thing
  const layoutVars = (txt, vars) => (vars && Object.keys(vars).length)
    ? txt.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, k) => (k in vars ? vars[k] : m)) : txt;
  async function blockedWhy(src) {
    try {
      const r = await fetch(src, { cache: 'no-store' });
      if (r.status === 404) return 'its script is missing';
      if (!r.ok) return 'its script could not be fetched (' + r.status + ')';
      if (r.headers.get('x-grubbery-serve') === 'sandboxed') return 'sandboxed: the app declaring it may not serve code (its weir does not reach eyre)';
      return 'its script failed to run';
    } catch (e) { return 'its script could not be fetched'; }
  }

  // build a tab's chrome + body; its initial location renders lazily (on first
  // select) so restoring N tabs doesn't fire N listings/FileViews up front
  function mountTabPanel(path, kind) {
    const panel = document.createElement('div');
    panel.dataset.path = path;
    panel.setAttribute('tab-label', tabLabel(path, kind));
    panel.setAttribute('tab-title', rel(path));
    panel.style.cssText = 'height:100%;display:flex;flex-direction:column;min-height:0';
    const bar = document.createElement('div');
    bar.style.cssText = 'flex:none;display:flex;align-items:center;gap:2px;padding:3px 8px;border-bottom:1px solid var(--ws-hover, #eaeef2);background:#fafbfc';
    const mkbtn = (t) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'all:unset;cursor:pointer;padding:1px 7px;border-radius:5px;color:var(--ws-mid, #57606a);font-size:12px'; return b; };
    const back = mkbtn('◀'); back.title = 'back';
    const fwd = mkbtn('▶'); fwd.title = 'forward';
    const crumbs = document.createElement('div');
    crumbs.style.cssText = 'display:flex;align-items:center;gap:1px;margin-left:4px;flex:1;min-width:0;overflow:hidden;font:600 11px ui-monospace,SFMono-Regular,Menlo,monospace';
    // the same two view icons as the top bar: rows (☰) vs desktop (▦)
    const modeWrap = document.createElement('span');
    // the same spacing as the top bar's #view-toggle: a 2px gap, roomy buttons
    modeWrap.style.cssText = 'display:inline-flex;gap:2px;flex:none;margin-left:10px';
    const viewBtn = (glyph, title) => {
      const b = document.createElement('button');
      b.textContent = glyph; b.title = title;
      b.style.cssText = 'all:unset;cursor:pointer;padding:3px 11px;border-radius:6px;font-size:12px;border:1px solid var(--ws-line, #d0d7de);background:var(--ws-ground, #fff);color:var(--ws-ink, #24292f);line-height:1.4';
      return b;
    };
    const modeRows = viewBtn('☰', 'row view');
    const modeGrid = viewBtn('▦', 'desktop view');
    // the app's own pane for a dir, when the mount answers one (label set then)
    const modeView = viewBtn('View', 'the app\'s view of this directory');
    modeView.style.display = 'none';
    modeWrap.append(modeView, modeRows, modeGrid);
    bar.append(back, fwd, crumbs, modeWrap);
    const body = document.createElement('div');
    body.style.cssText = 'flex:1;min-height:0;min-width:0;overflow:auto';
    panel.append(bar, body);
    panel._hist = { stack: [], idx: -1 };
    panel._back = back; panel._fwd = fwd; panel._crumbs = crumbs;
    panel._modeWrap = modeWrap; panel._modeRows = modeRows; panel._modeGrid = modeGrid; panel._modeView = modeView; panel._body = body;
    panel._fv = null; panel._rendered = false; panel._init = { path, kind };
    panel._dirMode = dirModeDefault(); panel._modeChosen = false; panel._dirViewer = null;
    const setMode = (m) => {
      panel._dirMode = m; panel._modeChosen = true;
      if (m !== 'view') { try { localStorage.setItem(K + '-dir-mode', m); } catch (_) {} }
      const cur = panel._hist.stack[panel._hist.idx];
      if (cur && cur.kind === 'dir') navigateTab(panel, cur.path, 'dir', false);
    };
    modeRows.addEventListener('click', () => setMode('table'));
    modeGrid.addEventListener('click', () => setMode('grid'));
    modeView.addEventListener('click', () => setMode('view'));
    back.addEventListener('click', () => {
      const hh = panel._hist; if (hh.idx <= 0) return; hh.idx -= 1;
      const e = hh.stack[hh.idx]; navigateTab(panel, e.path, e.kind, false);
    });
    fwd.addEventListener('click', () => {
      const hh = panel._hist; if (hh.idx >= hh.stack.length - 1) return; hh.idx += 1;
      const e = hh.stack[hh.idx]; navigateTab(panel, e.path, e.kind, false);
    });
    finderTabs.appendChild(panel);
    return panel;
  }
  function ensureRendered(panel) {
    if (!panel || panel._rendered) return;
    const i = panel._init; navigateTab(panel, i.path, i.kind, true);
  }
  function openInNewTab(path, kind) {
    mountTabPanel(path, kind);
    finderTabs.refresh();
    const panel = tabPanels()[tabPanels().length - 1];
    const settle = () => { selectPanel(panel); ensureRendered(panel); saveTabs(); };
    settle(); queueMicrotask(settle);
  }
  // open a tab for `path`, or focus the one already showing it — the sidebar's
  // launch behavior (so clicking around the tree builds up tabs, not replaces)
  function openOrFocusTab(path, kind) {
    const existing = tabPanels().find((p) => p.dataset.path === path);
    if (existing) { selectPanel(existing); return; }
    openInNewTab(path, kind);
  }

  // experimental: a tab holding a <gmux-host> tiling workspace. Each pane is a
  // <tab-group> of file views (dir tables / FileViews). Click an item -> new TAB
  // in that pane; cmd/ctrl/shift-click -> new PANE beside it. A hover grip
  // (top-left) carries close-pane / split. One tab shows no strip; closing the
  // last tab leaves the pane empty (close the pane from the grip or Ctrl-B x).
  // experimental: a tab holding a <gmux-host> tiling workspace. gmux owns
  // the tabs + per-tab history now; the host just renders a path's content and
  // routes navigation back in (plain = in place, ⌘-click = new pane). The whole
  // workspace persists to localStorage (the `persist` attr) as pure data.
  // gmux holds bare NAMESPACE paths (e.g. /apps/shell), not
  // http urls — the /grubbery/ball serve prefix is added here, only at fetch.
  // a moment is a path, optionally with ?args saying HOW that path is looked
  // at (a dir's ?view=rows|grid|tree). Args never change what is fetched.
  // psNs/psUrl/psBase see the path alone; psArgs reads the args; psMoment
  // keeps both when a link is followed.
  const psSplit = (p) => { const s = p || ''; const i = s.indexOf('?'); return i < 0 ? { path: s, query: '' } : { path: s.slice(0, i), query: s.slice(i + 1) }; };
  const psArgs = (p) => { const o = {}; for (const kv of psSplit(p).query.split('&')) { if (!kv) continue; const j = kv.indexOf('='); const k = decodeURIComponent(j < 0 ? kv : kv.slice(0, j)); o[k] = j < 0 ? '1' : decodeURIComponent(kv.slice(j + 1)); } return o; };
  const psNs = (p) => { const q = psSplit(p).path; const n = (q && q.startsWith(PREFIX)) ? q.slice(PREFIX.length) : (q || '/'); return n || '/'; };
  const psMoment = (p) => { const q = psSplit(p).query; return psNs(p) + (q ? '?' + q : ''); };
  const psUrl = (p) => { const n = psNs(p); return n === '/' ? PREFIX : PREFIX + n; };   // root → /grubbery/ball (no trailing slash)
  const psBase = (p) => psNs(p).replace(/\/$/, '').split('/').filter(Boolean).pop() || '/';
  // THE SPELLING IS THE KIND. /a/b/ is the directory b, /a/b the grub b,
  // and /a/b/$ the grub with NO NAME in b (hoon's %$; dill's default
  // session is one). A moment learned to be a directory is re-spelled
  // with its slash when it lists (ps.respell), so nothing downstream
  // has to remember what a path turned out to be.
  const psUnnamed = (ns) => /\/\$$/.test(ns);
  const psIsDir = (ns) => /\/$/.test(ns);
  // +psLabel: a path's name AS SHOWN. The nameless grub is named for the
  // reader. Display only: anything that feeds an action (rename, delete)
  // keeps the real, empty name.
  const psLabel = (p) => psUnnamed(psNs(p)) ? '[unnamed]' : psBase(p);
  // +psOwn: a grub's REAL name and the directory holding it
  const psOwn = (p) => {
    const ns = psNs(p);
    if (psUnnamed(ns)) return { name: '', dir: psUrl(ns.replace(/\/\$$/, '') || '/') };
    const bare = ns.replace(/\/$/, '');
    return { name: psBase(p), dir: psUrl(bare.replace(/\/[^/]*$/, '') || '/') };
  };
  // ~2026.10.25..18.07.13..a11e -> 2026-10-25 18:07:13. SECONDS matter:
  // versions a minute apart read as duplicates without them, and three of
  // HEAD's moments share one minute.
  const psWhen = (da) => {
    const m = /^~(\d+)\.(\d+)\.(\d+)\.\.(\d+)\.(\d+)\.(\d+)/.exec(da || '');
    if (!m) return da || '';
    const p2 = (x) => String(x).padStart(2, '0');
    return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) + ' ' + p2(m[4]) + ':' + p2(m[5]) + ':' + p2(m[6]);
  };
  // ---- trace: the children that USED to be here ----
  // peak says what was ever written under a directory, born says what is
  // still there; the difference is what the trace shows. The names go in
  // the SAME table, drained of colour, carrying the version each died at
  // and the date it stopped — so a deletion is visible where it happened
  // instead of only in the history of a path you already have to know
  // about. Per view: each pane decides for itself, and off by default.
  //
  // Present only: at a past version these were alive and the listing
  // already carries them, so asking there would draw the row twice.
  const psGhosts = async (url, args) => {
    if (!args || args.trace !== '1') return [];
    if (args.case || args.asof) return [];
    const gurl = url.replace(PREFIX, '/grubbery/api/born') + (url.includes('?') ? '&' : '?') + 'ghosts=1';
    if (gurl === url) return [];
    try {
      const r = await fetch(gurl, { cache: 'no-store' });
      if (!r.ok) return [];
      const gs = await r.json();
      if (!Array.isArray(gs)) return [];
      return gs.map((g) => ({
        name: g.name, kind: g.fold ? 'dir' : 'file',
        ghost: true, case: g.case, modified: g.modified,
      }));
    } catch (_) { return []; }
  };
  // ---- @name prefixes: a path under a /sys/link name ----
  // A moment may start with a NAME instead of a place: `@forge/repos` is the
  // app claiming `forge` (earliest claimant) plus `/repos`. Names are paths;
  // a one-segment name is bare, a longer one is quoted: `@'/some/name'/x`.
  // A digit before the name picks that claimant instead of the first:
  // `@2forge/x`, `@2'/some/name'/x`. The moment STAYS symbolic — the pane
  // holds `@forge/repos`, links made under it are `@forge/repos/…`, and the
  // name is resolved at fetch time, so a layout outlives the app moving and
  // a re-claim shows as the pane following it. The resolved place is the
  // navbar's tooltip. The claimant list is read from the ball as json
  // (the lanes mark: an array of paths) and cached per name; the cache is
  // dropped and the pane re-rendered when that dest.lanes moves.
  const psLink = (ns) => {
    const m = /^@(\d*)(?:'([^']*)'|([^/']*))(\/.*)?$/.exec(ns || '');
    if (!m) return null;
    const raw = m[2] != null ? m[2] : m[3];
    if (!raw) return null;
    const name = '/' + raw.replace(/^\/+/, '').replace(/\/+$/, '');
    return { name, idx: m[1] ? parseInt(m[1], 10) : 1, rest: (m[4] || '').replace(/^\/+/, ''), head: ns.slice(0, ns.length - (m[4] || '').length) };
  };
  // the other symbolic head. A host may stand somewhere of its own and let a
  // moment be said against it: nautilus sets this to the room you are in, so
  // room:/states/ is the states in THAT room, and the same layout means the
  // kitchen's states in the kitchen. Unset, it stands for nothing, and the
  // moment says so rather than reaching for a place that was never named.
  // (`!` marks a head whose writer spelled the resolved form as a url; it
  // changes nothing here, where the serve prefix is added at fetch anyway.)
  // THE SPELLING IS THE KIND here too: room:/ is the room as a FOLD and
  // room: is the room as a grub, exactly as /a/b/ and /a/b differ. `bare`
  // keeps them apart -- joining on a stripped rest spelled both the same
  // way and lost the room's slash, which asks for a directory as a file.
  const psRoom = (ns) => {
    const m = /^room:(!?)(\/.*)?$/.exec(ns || '');
    if (!m) return null;
    return { head: 'room:' + m[1], rest: (m[2] || '').replace(/^\/+/, ''), bare: m[2] == null };
  };
  const psRoomAt = (ns) => {
    const r = psRoom(ns);
    if (!r || !ROOTED) return null;
    const root = ROOTED.replace(/\/$/, '');
    return r.bare ? (root || '/') : root + '/' + r.rest;
  };
  const psSym = (ns) => psLink(ns) || psRoom(ns);                           // either symbolic head
  const psLinkRoad = (name) => '/sys/link' + name + '/dest.lanes';
  const psLanes = new Map();                                                // name → Promise<[path]>
  // who claims a name, asked once and remembered.
  //
  // What is remembered is the PROMISE, so a read left hanging is handed to
  // every later asker for the life of the page: one unanswered dest.lanes
  // and that name is unopenable until a reload, however well the ship is
  // doing by then. That is the shape of "the first load was fine and
  // nothing new opens since". So a read that does not answer is given up on
  // and FORGOTTEN -- the next ask is a fresh one, and the pane says what
  // happened instead of turning forever.
  const psLinkLanes = (name) => {
    let p = psLanes.get(name);
    if (!p) {
      // Long enough to be a verdict rather than a complaint about traffic.
      // Every pane fetches the whole explorer and none of it is cacheable,
      // so a workspace opening several at once can hold the connections for
      // a while; ten seconds called that a dead ship and said so in red on
      // a read that was merely waiting its turn. Twice, and only then is it
      // dead -- the first go is also the one that warms the cache.
      p = (async () => {
        const ask = async (ms) => {
          const ac = new AbortController();
          const bell = setTimeout(() => ac.abort(), ms);
          try {
            const r = await fetch(PREFIX + psLinkRoad(name), { cache: 'no-store', signal: ac.signal });
            const got = r.ok ? await r.json() : [];
            return Array.isArray(got) ? got.filter((x) => typeof x === 'string') : [];
          } finally { clearTimeout(bell); }
        };
        try { return await ask(30000); }
        catch (e) {
          if (!e || e.name !== 'AbortError') throw new Error((e && e.message) || String(e));
        }
        try { return await ask(30000); }
        catch (e) {
          throw new Error(e && e.name === 'AbortError'
            ? 'the ship did not say who claims ' + name
            : ((e && e.message) || String(e)));
        }
      })();
      p.catch(() => psLanes.delete(name));
      psLanes.set(name, p);
    }
    return p;
  };
  const psResolved = new Map();                                             // symbolic ns → resolved ns (for hints)
  // what a symbol already stands for, told by whoever resolved it. A framed
  // pane page is ADDRESSED by the resolved path and handed the symbol it
  // stands for, so the pair is known before this page starts: priming it
  // spares a dest.lanes read per pane, per reload, in a document whose cache
  // is empty every time.
  if (opts.known && opts.known.ns && opts.known.abs) psResolved.set(opts.known.ns, opts.known.abs);
  // the navbar chip: split a moment's leading symbolic head (@name, room:)
  // off the rest so the field can show the head as a chip. ?args ride along
  // on the rest, so rejoining head + '/' + rest gives back exactly what was
  // there.
  const psChipParse = (p) => {
    const { path, query } = psSplit(p || '');
    const ns = (path && path.startsWith(PREFIX)) ? path.slice(PREFIX.length) : path;
    const l = psSym(ns);
    if (!l) return null;
    // what is left after the head, AS SPELLED -- putting the separator back
    // by hand spelled room:/ and room: the same way, and the room's slash
    // is the difference between the fold and the grub
    return { head: l.head, rest: ns.slice(l.head.length) + (query ? '?' + query : '') };
  };
  // the chip's other face. The claimant list may not be fetched yet, so this
  // resolves on demand and the chip fills in when the answer lands.
  const psChipAlt = (head) => {
    const got = psResolved.get(head);
    return got != null ? got : psResolve(head).catch(() => head);
  };
  // the absolute path a symbolic ns stands for; rejects with a reason when
  // the name has no claimant (or not that many), or a file lane gets a suffix
  async function psResolve(ns) {
    // already known, and not asked again. A framed pane is ADDRESSED by what
    // its symbol resolved to, so the host hands the answer down with the
    // symbol (see PsKnown) -- without this every framed @name re-read
    // dest.lanes in its own fresh document, so reloading a pane cost a round
    // trip to the ship for a thing the page was already standing on.
    const had = psResolved.get(ns);
    if (had) return had;
    if (psRoom(ns)) {
      const at = psRoomAt(ns);
      if (!at) throw new Error('said against a room, and this is not one');
      return at;
    }
    const l = psLink(ns);
    if (!l) return ns;
    const lanes = await psLinkLanes(l.name);
    const lane = lanes[l.idx - 1];
    if (!lane) throw new Error(lanes.length ? 'no claimant #' + l.idx + ' for ' + l.head + ' (' + lanes.length + ' claim it)' : 'no claimant for ' + l.head);
    const root = lane.replace(/\/$/, '');
    const abs = l.rest ? root + '/' + l.rest : (root || '/');
    psResolved.set(ns, abs);
    return abs;
  }
  // the moment one step up: within the suffix it stays symbolic; at the name
  // itself it is the claimant's own parent, a real place
  const psUp = (ns, abs) => {
    const l = psSym(ns);
    if (!l) return ns.replace(/\/$/, '').replace(/\/[^/]+$/, '');
    if (l.rest.replace(/\/$/, '').includes('/')) return ns.replace(/\/$/, '').replace(/\/[^/]+$/, '');
    if (l.rest.replace(/\/$/, '')) return l.head;
    return abs.replace(/\/$/, '').replace(/\/[^/]+$/, '');
  };
  // ---- how a rendering names another place ----
  // A link (open/close) or a layout entry is spelled one of three ways, and
  // the host accepts all three:
  //   absolute   /apps/x/y                 that place
  //   by name    @forge/repos/x            under a /sys/link name, any app's
  //   relative   ./chats/build  ../other   against the moment it was spelled
  //              in, AS SPELLED: under @clanker it stays under @clanker,
  //              under an absolute path it stays absolute
  // A viewer therefore never needs to know where it lives to point at its
  // own children, and can point at another app by name without knowing
  // where that one lives either. `?args` ride along untouched.
  const psRel = (ns, href) => {
    const { path: p, query } = psSplit(href || '');
    if (!/^\.\.?(\/|$)/.test(p)) return href;
    let base = (ns || '/').replace(/\/$/, '');
    for (const seg of p.split('/')) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') base = psUp(base, psResolved.get(base) || base);
      else base = (base === '/' ? '' : base) + '/' + seg;
    }
    if (!base) base = '/';
    return base + (query ? '?' + query : '');
  };
  // ---- verbs the NAMESPACE declares ----
  // Beside the pane's own verbs are the ones the app you are standing in
  // offers: `:git status` in a repo, and whatever else an app names. An app
  // declares them in verb.json at its root and answers them through
  // handle_verb in the tools nexus beside it — root by convention, so a
  // verb is found the same way whatever app declares it.
  //
  // The walk up from the moment stops at the first verb.json, and that
  // directory IS the app root.
  //
  // What is remembered per directory is the PROMISE, not the answer. Two
  // walks start together -- Tab completing a verb and Enter running it --
  // and a cache filled only once a walk finishes lets the second repeat
  // every step of the first. Sharing the promise collapses them, and
  // memoizing each ancestor on the way up means a walk from anywhere under
  // a directory already walked costs nothing.
  const psVerbApps = new Map();                                           // dir → Promise<{root, verbs} | null>
  function psVerbApp(ns) {
    const dir = (ns || '/').replace(/\/+$/, '') || '/';
    const got = psVerbApps.get(dir);
    if (got) return got;
    const walk = (async () => {
      let doc = null;
      try {
        const r = await fetch(PREFIX + (dir === '/' ? '' : dir) + '/verb.json', { cache: 'no-store' });
        if (r.ok) doc = await r.json();
      } catch (_) {}
      if (doc) return { root: dir, verbs: Array.isArray(doc.verbs) ? doc.verbs : [] };
      if (dir === '/') return null;
      return psVerbApp(dir.replace(/\/[^/]*$/, '') || '/');
    })();
    psVerbApps.set(dir, walk);
    return walk;
  }
  // call one: pick the id, poke the tools nexus, then read the run back.
  // The run grub KEEPS its answer after it finishes, so reading it is the
  // whole protocol — nothing to subscribe to first, and nothing missed
  // when the tool answers inside the poke that started it.
  async function psRunVerb(app, verb, argString, moment) {
    const id = 'verb-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    const body = { cmd: 'call', id, name: 'handle_verb', arguments: { verb, args: argString, moment } };
    const r = await fetch('/grubbery/api/poke' + app.root + '/tools/main.sig?blot=/json',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('tools: ' + await r.text().catch(() => String(r.status)));
    const run = app.root + '/tools/runs/' + id;
    // bounded, and it says where the answer will land rather than reading
    // forever: a read answers in the first event, a queued command can
    // outlive any window worth waiting in a prompt.
    for (let i = 0; i < 40; i++) {
      await new Promise((ok) => setTimeout(ok, i < 5 ? 120 : 500));
      let st = null;
      try { const g = await fetch(PREFIX + run, { cache: 'no-store' }); if (g.ok) st = await g.json(); } catch (_) {}
      if (st && st.step === 'done' && st.update) return st.update;
    }
    throw new Error('still running — read ' + run);
  }

  // ---- the pane's command line ----
  // `:` on a pane opens a one-line prompt at its foot, the way vim's `:`
  // does inside the editor, and runs the same verbs: the pane's own (:e
  // :vs :sp :q :chrome :set) here, whatever the content answers (:w :mime,
  // the dirty-aware :q) through its handle's commands(), and whatever the
  // app you are standing in declares. One grammar for every pane, whatever
  // it shows; the gmux prefix stays for WHERE the pane is, `:` is for WHAT
  // it shows.
  function paneCmdline(ps) {
    const edit = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    // ONE prompt, many answers. The prompt is the thing you are typing on and
    // there is only ever one of those, so it travels to the pane you are in --
    // vim has one `:` line, not one per window. What a command SAID belongs to
    // the pane that asked, and stays there: carrying it along would make a
    // command in one pane silently move another pane's answer onto it.
    //
    // So each pane grows its own foot, holding its own answer, and the single
    // prompt is seated into the foot of whichever pane is current.
    const line = document.createElement('div'); line.className = 'ps-cmdline'; line.hidden = true;
    const colon = document.createElement('span'); colon.textContent = ':';
    const inp = document.createElement('input'); inp.spellcheck = false; inp.autocomplete = 'off';
    const hint = document.createElement('span'); hint.className = 'hint';
    line.append(colon, inp, hint);
    // ---- what a verb said ----
    // The toast is one line that goes away by itself, which a command's
    // output is not: `git status` is as long as the tree is dirty. So a
    // panel above the prompt, scrollable, replaced by whatever you run next.
    const feet = new WeakMap();                                           // pane dom → its foot
    const footFor = (dom) => {
      let f = feet.get(dom);
      if (f) return f;
      const foot = document.createElement('div'); foot.className = 'ps-foot';
      const out = document.createElement('div'); out.className = 'ps-out'; out.hidden = true; out.tabIndex = -1;
      const head = document.createElement('div'); head.className = 'oh';
      const cmd = document.createElement('span'); cmd.className = 'cmd';
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'close (Esc)';
      head.append(cmd, x);
      const body = document.createElement('pre'); body.className = 'ob';
      out.append(head, body);
      foot.appendChild(out);
      f = { foot, out, cmd, body };
      // closing the answer hands the keyboard back to whatever still wants it:
      // the prompt if it is open in THIS pane, the pane's content if not
      const close = () => {
        out.hidden = true;
        if (line.parentNode === foot && !line.hidden) { inp.focus(); return; }
        if (dom.dataset && dom.dataset.paneId) { try { ps.focusContent(dom.dataset.paneId); } catch (_) {} }
      };
      f.close = close;
      x.addEventListener('click', close);
      out.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || e.key === 'q' || e.key === 'Enter') { close(); e.preventDefault(); }
      });
      feet.set(dom, f);
      dom.appendChild(foot);
      return f;
    };
    // the foot the prompt is currently sitting in, if any
    const activeFoot = () => { const p = line.parentNode; return p && feet.get(p.parentNode); };
    // seating the prompt moves only the prompt. appendChild on a node already
    // there still detaches and reattaches it, which blurs whatever inside had
    // focus -- and the prompt's blur is what puts the prompt away -- so it is
    // moved only when it is genuinely somewhere else.
    const seat = (dom) => { const f = footFor(dom); if (line.parentNode !== f.foot) f.foot.appendChild(line); return f; };
    const output = (p, cmd, text, err) => {
      if (!p || !p.dom) return;
      const f = footFor(p.dom);
      f.cmd.textContent = cmd;
      f.body.textContent = text;
      f.out.classList.toggle('err', !!err);
      f.out.hidden = false;
      f.body.scrollTop = 0;
      // the prompt keeps the keyboard while it is open HERE, so the next
      // command is typed straight away; the answer takes it only when there is
      // no prompt on it, and then arrows scroll it and Esc closes it
      if (line.parentNode !== f.foot || line.hidden) f.out.focus();
    };
    const open = () => { const p = ps.cursor; if (!p || !p.dom) return; seat(p.dom); line.hidden = false; inp.value = ''; hint.textContent = ''; cycle = null; walking = null; inp.focus(); };
    inp.addEventListener('blur', () => { line.hidden = true; const f = activeFoot(); const pane = line.closest('.ps-pane'); if (pane && (!f || f.out.hidden)) { try { ps.focusContent(pane.dataset.paneId); } catch (_) {} } });
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      // Enter runs and clears, leaving the prompt where it was: a new command
      // replaces the last answer rather than piling a second panel on it
      if (e.key === 'Enter') { const l = inp.value; const p = ps.cursor; if (p) ps.tabHistAdd(p.id, l); inp.value = ''; hint.textContent = ''; cycle = null; walking = null; run(l); e.preventDefault(); }
      // Esc puts away this pane's answer first, the prompt second
      else if (e.key === 'Escape') { const f = activeFoot(); if (f && !f.out.hidden) f.close(); else inp.blur(); e.preventDefault(); }
      else if (e.key === 'Tab') { e.preventDefault(); complete(e.shiftKey ? -1 : 1); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); walk(e.key === 'ArrowUp' ? -1 : 1); }
      else { cycle = null; walking = null; hint.textContent = ''; }
    });
    // ---- Tab: complete the last word against the listing it points into ----
    // The word's directory part resolves the way the verbs resolve (relative
    // to the moment's dir, @names through the link registry); its children
    // are read once per directory while the prompt is open. One match
    // completes; several complete to their common prefix and are shown;
    // Tab again cycles through them, shift-Tab backwards.
    const listings = new Map();
    const childrenOf = async (dirNs) => {
      const key = dirNs.replace(/\/$/, '') || '/';
      if (listings.has(key)) return listings.get(key);
      const p = (async () => {
        try {
          const abs = await psResolve(key);
          const d = await fetch(psUrl(abs) + '?list=1', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null);
          return (d && Array.isArray(d.children) ? d.children : []).map((c) => ({ name: c.name === '' ? '$' : c.name, dir: c.kind === 'dir' }));
        } catch (_) { return []; }
      })();
      listings.set(key, p);
      return p;
    };
    let cycle = null;                                                     // { head, cands, i } while Tab cycles
    // ---- Up / Down: this tab's own command history ----
    // The lines typed here, newest first going up. Whatever was in the
    // input when the walk began filters it, so an empty input walks
    // everything and a typed prefix walks only the lines starting with
    // it. A recalled line carries no moment: it resolves against wherever
    // the pane is NOW, the way a shell's history does after a cd.
    let walking = null;                                                   // { prefix, lines, i }
    const walk = (step) => {
      const p = ps.cursor; if (!p) return;
      if (!walking) {
        const prefix = inp.value;
        const lines = ps.tabHist(p.id).filter((l) => l.startsWith(prefix));
        if (!lines.length) return;
        walking = { prefix, lines, i: lines.length };
      }
      const n = walking.i + step;
      if (n < 0) return;
      if (n >= walking.lines.length) { walking.i = walking.lines.length; inp.value = walking.prefix; return; }
      walking.i = n; inp.value = walking.lines[n];
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    const complete = async (step) => {
      const p = ps.cursor; if (!p) return;
      if (cycle) {
        cycle.i = (cycle.i + step + cycle.cands.length) % cycle.cands.length;
        const c = cycle.cands[cycle.i]; inp.value = cycle.head + c.name + (c.dir ? '/' : '');
        hint.textContent = cycle.cands.map((x, n) => (n === cycle.i ? '[' + x.name + ']' : x.name)).join('  ');
        return;
      }
      const v = inp.value, m = /^(\S+\s+)?(\S*)$/.exec(v); if (!m) return;
      const head = m[1] || '', word = m[2] || '';
      // on the first word it is a verb, not a path — the pane's own and
      // whatever the app you are standing in declares, which is the whole
      // job verb.json has: this list, and nothing about what runs
      if (!head) {
        const own = Object.keys(table(p));
        const app = await appOf(p);
        if (inp.value !== v) return;                                      // typed on while the catalogue came
        const all = app ? own.concat(app.verbs.map((x) => x && x.name).filter((n) => n && !own.includes(n))) : own;
        const names = all.sort().filter((n) => n.startsWith(word)).map((n) => ({ name: n, dir: false }));
        if (!names.length) { hint.textContent = 'no command'; return; }
        if (names.length === 1) { inp.value = names[0].name + ' '; hint.textContent = ''; return; }
        let pre = names[0].name; for (const c of names) { let k = 0; while (k < pre.length && c.name[k] === pre[k]) k++; pre = pre.slice(0, k); }
        if (pre.length > word.length) { inp.value = pre; hint.textContent = names.map((c) => c.name).join('  '); return; }
        cycle = { head: '', cands: names, i: -1 }; complete(1);
        return;
      }
      const slash = word.lastIndexOf('/');
      const wdir = slash < 0 ? '' : word.slice(0, slash + 1), frag = slash < 0 ? word : word.slice(slash + 1);
      const base = wdir ? resolveFrom(p.id, wdir) : baseDir(p.id);
      if (!base) return;
      const cands = (await childrenOf(base)).filter((c) => c.name.startsWith(frag));
      if (inp.value !== v) return;                                        // typed on while the listing came
      if (!cands.length) { hint.textContent = 'no match'; return; }
      if (cands.length === 1) { const c = cands[0]; inp.value = head + wdir + c.name + (c.dir ? '/' : ''); hint.textContent = ''; return; }
      let common = cands[0].name; for (const c of cands) { let k = 0; while (k < common.length && c.name[k] === common[k]) k++; common = common.slice(0, k); }
      if (common.length > frag.length) { inp.value = head + wdir + common; hint.textContent = cands.map((c) => c.name).join('  '); return; }
      cycle = { head: head + wdir, cands, i: -1 }; complete(1);
    };
    // before gmux and the content see it: a bare `:` outside any field
    ps.addEventListener('keydown', (e) => {
      if (e.key !== ':' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (edit(e.target) || edit(document.activeElement)) return;
      if (ps.prefixed) return;                                            // Ctrl-B : is gmux's navbar
      e.preventDefault(); e.stopPropagation(); open();
    }, true);
    // the moment's directory: the file's, or the directory itself; an @name
    // moment stays symbolic (psRel resolves under it AS SPELLED)
    const baseDir = (id) => { const ns = psNs(ps.pathOf(id) || '/'); return psIsDir(ns) ? ns.replace(/\/$/, '') || '/' : (ns.replace(/\/[^/]*$/, '') || '/'); };
    // a path as typed, resolved: absolute and @name paths stand; the rest
    // is relative to the moment's directory, like vim's :e
    //  a moment on another ship is not a path in this namespace, so there
    //  is nothing here to resolve it against: it goes through as written.
    //  Normalised as a relative path it came out as /urb:/~ship/... -- the
    //  scheme folded into a local directory and the // collapsed.
    const resolveFrom = (id, p) => { p = (p || '').trim(); if (!p) return null; if (psIsFar(p)) return p; const dir = baseDir(id); return /^(\/|@|\.\.?\/)/.test(p) ? psRel(dir, p) : psRel(dir, './' + p); };
    // THE verbs. All of them: the explorer owns this table, and VERB_HELP
    // beside it says what each one is for. Some need a file to act on, and
    // a file open in this pane supplies that behaviour (see +fileVerb) --
    // but the verb is the explorer's either way, so there is one table, one
    // list, and no guessing which layer a name came from. A command a NEXUS
    // declares for its own paths would come in here too, beside these.
    const verbs = (id) => {
      const path = ps.pathOf(id) || '/';
      const target = (args) => resolveFrom(id, args[0]);
      // route by the PANE, not by the element in it: a split moves the live
      // element to a new pane while its _ctx still names the old one, so
      // asking the content where to go sent :e to a pane that had moved
      const go = (u) => ps.openFrom(id, psMoment(u));
      // the chrome state is sticky: :e from a stripped pane opens the next
      // path stripped too, as you move through files. Only a pane that SET
      // chrome carries it along -- a default pane leaves the next moment
      // bare, rather than stamping it with the setting's current value.
      const keepChrome = (t) => { const c = psArgs(path).chrome; return c == null ? t : psSetChrome(t, c !== '0'); };
      // the file open in this pane, as the verbs it answers to -- null when
      // the pane holds a directory, an empty pane, or a view with no file
      const fileVerb = (name) => {
        const el = ps.contentOf(id);
        const t = el && el._fv && typeof el._fv.commands === 'function' ? (el._fv.commands() || {}) : null;
        return t && typeof t[name] === 'function' ? t[name] : null;
      };
      // a verb that is meaningless without a file: say so, rather than
      // leaving it to read as a verb that does not exist
      const needsFile = (name) => (args, ctx) => {
        const f = fileVerb(name);
        if (!f) { toast(psNs(path) + ' \u2014 not a file; :' + name + ' needs one', true); return; }
        f(args, ctx);
      };
      // a verb the pane answers anyway, which a file answers BETTER: :q
      // guards unsaved text, :wq and :x write first. With no file the pane's
      // own answer stands, and says why nothing was written.
      const orPane = (name, fallback) => (args, ctx) => {
        const f = fileVerb(name);
        if (f) { f(args, ctx); return; }
        fallback(args, ctx);
      };
      const closeSaying = (why) => () => { if (why) toast(psNs(path) + ' \u2014 ' + why); ps.closeActiveTab(id); };
      return {
        e: (args) => { const t = target(args); if (t) go(keepChrome(t)); },
        // the new side inherits the chrome, the way :e does: opening something
        // beside a stripped pane should not dress it back up
        vs: (args) => { const t = target(args); ps.splitRight(id, t ? keepChrome(t) : undefined); },
        sp: (args) => { const t = target(args); ps.splitDown(id, t ? keepChrome(t) : undefined); },
        q: orPane('q', closeSaying(null)),
        wq: orPane('wq', closeSaying('not a file; no file saved')),
        x: orPane('x', closeSaying('not a file; no file saved')),
        w: needsFile('w'),
        mime: needsFile('mime'),
        chrome: orPane('chrome', () => ps.replaceMoment(id, psSetChrome(path, !psChromeOn(path)))),
        // :set wrap, :set nowrap -- vim's spelling, including the ! toggle
        // and the ? query, so the pane line answers what vim's own :set
        // answers inside the editor rather than a second dialect
        set: (args) => {
          const el = ps.contentOf(id);
          const fv = el && el._fv;
          const raw = (args[0] || '').trim();
          if (!raw) { toast('usage: :set wrap | :set nowrap', true); return; }
          const ask = raw.endsWith('?'), flip = raw.endsWith('!');
          let name = raw.replace(/[?!]$/, ''), want = true;
          if (name.indexOf('no') === 0) { want = false; name = name.slice(2); }
          const cur = fv && typeof fv.option === 'function' ? fv.option(name) : undefined;
          if (cur === undefined) { toast(psNs(path) + ' — not an option: ' + name, true); return; }
          if (ask) { toast(name + ' = ' + (cur ? 'on' : 'off')); return; }
          fv.option(name, flip ? !cur : want);
        },
      };
    };
    const table = (p) => verbs(p.id);
    // the moment a pane stands at, as a real path: a declared verb is told
    // where it was typed, and an @name is not somewhere a tool can read
    const momentOf = async (p) => {
      const ns = psNs(ps.pathOf(p.id) || '/');
      try { return await psResolve(ns); } catch (_) { return ns; }
    };
    // the app whose verbs this pane can speak, or null where none declares any
    const appOf = async (p) => psVerbApp(await momentOf(p));
    // a verb the pane's own table does not answer: the app you are standing
    // in may declare it. Its catalogue is what says whether it does — an
    // undeclared name is a typo, and firing a tool call at one would answer
    // a misspelling with a timeout instead of "not a command".
    const nexusVerb = async (p, verb, argString) => {
      const label = ':' + verb + (argString ? ' ' + argString : '');
      // the panel goes up BEFORE the lookup, not after: finding which app
      // declares a verb means reading up the tree, and a prompt that answers
      // nothing at all while that happens reads as a command that did nothing
      output(p, label, 'looking up ' + verb + '…', false);
      const moment = await momentOf(p);
      const app = await psVerbApp(moment);
      const known = app && app.verbs.some((v) => v && v.name === verb);
      if (!known) { output(p, label, 'not a command: ' + verb, true); return; }
      output(p, label, 'running…', false);
      try {
        const up = await psRunVerb(app, verb, argString, moment);
        if (up.type === 'error') output(p, label, String(up.message || 'failed'), true);
        else if (up.type === 'text') output(p, label, String(up.text || ''), false);
        else output(p, label, up.type + ' answer (' + (up.media_type || '?') + ') — not shown here', true);
      } catch (e) { output(p, label, String((e && e.message) || e), true); }
    };
    const run = (lineText) => {
      const m = String(lineText || '').trim().match(/^([a-z]+)(!?)\s*(.*)$/i);
      if (!m) return;
      const p = ps.cursor; if (!p) return;
      const fn = table(p)[m[1]];
      if (!fn) { nexusVerb(p, m[1], (m[2] ? '!' : '') + (m[3] || '')); return; }
      const args = m[3] ? m[3].split(/\s+/) : [];
      if (m[2]) args.unshift('!');
      try { fn(args, { argString: (m[2] ? '!' : '') + (m[3] || '') }); } catch (e) { toast(String(e), true); }
    };
  }
  // the editor's command line (:e :sp :vs :q) acts on ITS pane. Paths are
  // relative to the file's dir, like vim's.
  const exHost = (ps, paneId, ns, route) => {
    const rel = (u) => psRel(ns.replace(/\/[^/]*$/, '') || '/', u);   // absolute, @name and ./ ../ spellings all resolve here
    // the pane's working directory (:cd), which a bare name in :e opens
    // from. It lives on the moment, so it is linkable, it survives a
    // reload and a split carries it — the same place ?chrome= lives.
    const cwd = () => { const c = psArgs(ps.pathOf(paneId) || '').cd; return c ? String(c) : ''; };
    const setCwd = (p) => {
      const spell = String(p || '/');
      // a relative spelling moves the working directory from where it
      // already is, the way a shell's cd does — not from the file on screen.
      // With no working directory yet there is nowhere to move from, so the
      // file's own directory is where it starts.
      const from = cwd() || (ns.replace(/\/[^/]*$/, '') || '/');
      // only a slash and a name are absolute. Everything else moves from
      // where you are: `..` up, `hatchery.desk` down into it — a shell's
      // reading, and the one a bare name already gets in :e.
      // A name is left as written: @forge/repos is already portable, which
      // is the whole point of it, and resolving it here would freeze it.
      const abs = /^[/@]/.test(spell)
        ? (psNs(spell).replace(/\/+$/, '') || '/')
        : (psNs(psRel(from, './' + spell.replace(/^\.\//, ''))).replace(/\/+$/, '') || '/');
      ps.replaceMoment(paneId, psSetArg(ps.pathOf(paneId) || '', 'cd', abs));
    };
    // sticky here too: vim's :e carries a SET chrome state along, and leaves
    // a default pane's next moment bare rather than stamping the setting on it
    const keepChrome = (t) => { const c = psArgs(ps.pathOf(paneId) || '').chrome; return c == null ? t : psSetChrome(t, c !== '0'); };
    // and the working directory, for the same reason and more so: a :cd that
    // lasted one :e would be no working directory at all. Set once, it rides
    // every open the pane makes until it is changed or cleared.
    const keepCwd = (t) => { const c = cwd(); return c ? psSetArg(t, 'cd', c) : t; };
    const keep = (t) => keepCwd(keepChrome(t));
    return { open: (u) => route(keep(rel(u)), null, null),
             cwd, setCwd,
             close: () => ps.closeActiveTab(paneId),
             // a pane split off this one starts where this one works: the
             // directory travels, the rest of the moment's args do not
             splitRight: (u) => ps.splitRight(paneId, u ? keepCwd(psNs(rel(u))) : undefined),
             splitDown: (u) => ps.splitDown(paneId, u ? keepCwd(psNs(rel(u))) : undefined) };
  };
  const TREE_JS = PREFIX + '/apps/shell/ui/explorer/tree-viewer.js';           // the explorer's own tree, a stock viewer
  // a pane's waiting state: `text` over an optional `sub` line (what is being
  // fetched); psWaitFail turns the same block into the failure it ended in
  const psWait = (el, text, sub) => {
    psChrome();                                                               // its styles ride with the workspace chrome: make sure they are in
    el.innerHTML = ''; el.className = 'ps-wait'; el.style.cssText = 'height:100%';
    const ring = document.createElement('div'); ring.className = 'ps-wait-ring';
    const t = document.createElement('div'); t.className = 'ps-wait-text'; t.textContent = text;
    el.append(ring, t);
    if (sub) { const s = document.createElement('div'); s.className = 'ps-wait-sub'; s.textContent = sub; s.title = sub; el.appendChild(s); }
  };
  const psWaitFail = (el, text, sub) => { psWait(el, text, sub); el.classList.add('fail'); };
  // back to a bare content element once the answer is in
  const psClear = (el) => { el.innerHTML = ''; el.className = ''; el.style.cssText = 'height:100%;overflow:auto'; };
  // a tab is its name; no glyph guessed from kind. A moment with ?page= (a
  // rendering's own sub-page: the docs pane) is named by that page, so the
  // history reads as the pages visited, not the same grub nine times
  // What the app declares a moment's tab should wear, by moment: a url, or
  // '' for a path whose rule names no icon -- which is most of them, and is
  // why the absence is RECORDED rather than left to mean "not looked up
  // yet". Filled when a pane resolves its viewer (the declaration is in hand
  // there, see paneContentAt) and read here, where the bar is drawn and
  // nothing may wait. A moment the walk has not reached yet wears nothing
  // and gains its icon on the redraw that follows.
  const psIcons = new Map();
  function psSetIcon(ps, path, url) {
    const k = psNs(path).replace(/\/$/, '') || '/';
    if (psIcons.get(k) === (url || '')) return;                            // nothing moved: no redraw
    psIcons.set(k, url || '');
    ps.redrawBars();
  }
  // asking, once, for a moment the bar has drawn but nothing has rendered.
  // Only a pane's ACTIVE tab renders, so its other tabs would otherwise
  // never put their moment to the rules -- they would wear the icon they
  // were last seen with, or nothing at all if they have never been open.
  // The bar is the one place that sees every tab, so it is the one place
  // that can ask. A name resolves first; a moment spelled without its slash
  // is tried as a directory too, since that is how an app root is written.
  const psIconAsked = new Set();
  function psAskIcon(ps, path) {
    const key = psNs(path).replace(/\/$/, '') || '/';
    if (psIconAsked.has(key) || psIcons.has(key)) return;
    psIconAsked.add(key);
    const ns = psNs(path);
    psResolve(ns)
      .then(async (abs) => {
        const url = psUrl(abs), view = psArgs(path).view || null;
        const first = psIsDir(ns) ? 'dir' : 'file';
        return (await declaredIcon(url, first, view))
            || (await declaredIcon(url, first === 'dir' ? 'file' : 'dir', view));
      })
      .then((u) => psSetIcon(ps, path, u))
      .catch(() => { psIconAsked.delete(key); });          // let a later draw try again
  }
  function paneTabInfo(ps, p) {
    const pg = psArgs(p).page;
    return {
      icon: '',
      // '' is "the rules give this moment none"; undefined is "not asked
      // yet", which a restored workspace is full of. The bar keeps the last
      // icon it drew for a tab and needs to know which of the two it has.
      img: (() => {
        const k = psNs(p).replace(/\/$/, '') || '/';
        if (psIcons.has(k)) return psIcons.get(k);
        psAskIcon(ps, p);                                  // not known: ask, and redraw when it lands
        return undefined;
      })(),
      label: pg ? (pg.split('/').filter(Boolean).pop() || pg) : psLabel(p),
      dead: psDead.has(psNs(p).replace(/\/$/, '') || '/'),
    };
  }
  // ---- deletion: a moment whose path is gone is DEAD, not closed ----
  // Every content moment follows its parent dir, folded (one event when a
  // direct child is made or culled). On that event the moment's own path is
  // checked: gone → its rendering is torn down and replaced by the failed
  // wait block, its follows dropped, its path marked in psDead, and the tab
  // chips redrawn. Only the leaf: a layout tab above it is a container, not
  // a path, and says nothing of its own (its inner tabs do). A path that
  // comes back revives the moment with a fresh render. Nothing closes by
  // itself: the user does.
  // The watch is per KIND, and never on a parent (a parent can be the root or
  // an app dir, and a fold keep there diffs the whole namespace on every write;
  // that wedges the ship). A file moment keeps its own file, one grub: `del`
  // kills it, `new` revives it. A dir moment keeps nothing extra: its listing
  // already follows the dir, and a refresh that finds it gone renders dead.
  const psDead = new Set();
  // `why` is what the block says: 'deleted' when the stream saw it go (a
  // del event), 'does not exist' when it was simply never there (a 404 on
  // the first look, a layout naming a dir nothing has made yet)
  function psMarkDead(ps, el, ns, why) {
    const key = ns.replace(/\/$/, '');
    if (el._dead) return;
    el._dead = true;
    try { if (el._live) el._live(); } catch (_) {} el._live = null;
    try { if (el._fv && el._fv.destroy) el._fv.destroy(); } catch (_) {} el._fv = null;
    el._menu = null; el._dirUrl = null;
    psWaitFail(el, why || 'does not exist', key);
    psDead.add(key);
    ps.redrawBars();
  }
  // +psNoVersion: a pane standing in a version that will not resolve.
  //
  //   NOT the same as a path that does not exist, and must not borrow that
  //   treatment: `psMarkDead` strikes the path through, reddens it, and
  //   installs a watcher waiting for it to be made -- all of which is a lie
  //   about a path that is alive right now and simply cannot be read at the
  //   version asked for. This says what happened and stops.
  //
  //   The file viewer has the same state (#unviewable); this is the one for
  //   a directory pane, which has no viewer to put it in.
  //   `head` is the pane's own header -- the past bar and the crumbs. It is
  //   built here because the listing never got far enough to build one, and
  //   WHERE YOU ARE is the first thing you need when a pane says no: which
  //   path, and which version of it.
  function psNoVersion(el, title, why, head) {
    try { if (el._live) el._live(); } catch (_) {} el._live = null;
    try { if (el._fv && el._fv.destroy) el._fv.destroy(); } catch (_) {} el._fv = null;
    el._menu = null; el._dirUrl = null;
    el.innerHTML = '';
    el.className = '';
    el.style.cssText = 'height:100%;display:flex;flex-direction:column;overflow:auto';
    (head || []).forEach((h) => { if (h) el.appendChild(h); });
    // the ordinary failed-pane look, in a box that fills what the header
    // leaves -- .ps-wait centres its children, so it cannot be the pane
    // itself once the pane also carries a header
    const box = document.createElement('div');
    box.className = 'ps-wait fail';
    box.style.cssText = 'flex:1;min-height:0';
    const ring = document.createElement('div'); ring.className = 'ps-wait-ring';
    const t = document.createElement('div'); t.className = 'ps-wait-text'; t.textContent = title;
    box.append(ring, t);
    if (why) {
      const sub = document.createElement('div');
      sub.className = 'ps-wait-sub'; sub.textContent = why; sub.title = why;
      // the reason is what gets pasted into a bug report, so it is
      // selectable and the pane's drag gesture does not start on it
      sub.style.cssText = 'user-select:text;-webkit-user-select:text;white-space:pre-wrap;max-width:68ch;text-align:center';
      sub.addEventListener('mousedown', (e) => e.stopPropagation());
      box.appendChild(sub);
    }
    el.appendChild(box);
  }
  // +psAlive: this path just answered, so it is not dead any more.
  //
  //   psDead is process-wide and the ONLY thing that ever cleared a key was
  //   psWatchFile's `new` event — a watch that a 404 never installed. So a
  //   moment that missed once stayed red and struck through for the life of
  //   the page: after the thing was made, after a manual refresh, after
  //   navigating back to it. Marking dead had no inverse.
  //
  function psAlive(ps, ns) {
    const key = ns.replace(/\/$/, '');
    if (!psDead.has(key)) return;
    psDead.delete(key);
    ps.redrawBars();
  }
  // psPaneId: which pane this element is in NOW. A split hands the mounted
  // element to the new side and close/moveTabs carry it elsewhere again, so
  // the pane an element was BUILT for is not the pane it sits in. Anything
  // that acts on the pane after mount -- a refresh, a route, a menu -- asks
  // the DOM; the id it mounted under is only the answer while it is detached.
  const psPaneId = (el) => { const p = el.closest('.ps-pane'); return p ? p.dataset.paneId : null; };
  // ns is the moment's path (symbolic under an @name: the dead key the tab
  // chips look up); abs is the place actually kept
  function psWatchFile(ps, el, ns, abs) {
    if (!abs || abs === '/') return () => {};
    const key = ns.replace(/\/$/, '');
    const idOf = () => psPaneId(el);
    return live([{ road: abs.replace(/\/$/, '') }], (ev) => {
      if (ev.kind === 'del') psMarkDead(ps, el, ns, 'deleted');
      else if (el._dead) { psDead.delete(key); ps.redrawBars(); ps.refresh(idOf()); }
    }, null);
  }
  // an @name moment follows its name's dest.lanes: a re-claim or a move of
  // the app drops the cached lanes and re-renders the pane where it sits
  function psWatchLink(ps, el, ns) {
    const l = psLink(ns);
    if (!l) return () => {};
    const idOf = () => psPaneId(el);
    return live([{ road: psLinkRoad(l.name) }], () => { psLanes.delete(l.name); psResolved.delete(ns); ps.refresh(idOf()); }, null);
  }
  // live: the page's one SSE stream and the follow set behind it. Every
  // rendered instance registers the roads it depends on (a dir road ends in
  // '/', a file road does not); the union is POSTed to the ship whenever it
  // changes, and each incoming `new|upd|del <path>` is routed to the instances
  // whose road covers that path. An instance with onUpdate gets every event
  // as it comes and patches itself; one without is refetched, debounced so a
  // burst under its road costs one redraw. The stream reconnects on its own
  // and re-sends the set, since a fresh session starts with nothing followed.
  const live = (() => {
    const insts = new Set();
    let sid = null, lastSent = null, backoff = 1000, started = false;
    // The host framing this page, when it offers its own stream to follow
    // through. A connection is held open for as long as anything follows a
    // road, and this is one per DOCUMENT -- so a pane page opening its own
    // costs a socket for the life of the pane, and a browser gives an origin
    // six over http/1.1. The sixth pane took the last one and everything
    // after it queued behind streams that never end. Following through the
    // host puts the whole workspace back on one.
    const upward = () => {
      try {
        const h = window.frameElement && window.frameElement._psHost;
        return (h && typeof h.follow === 'function') ? h : null;
      } catch (_) { return null; }
    };
    let letGo = null;                                                       // how to stop following through the host
    const SSE = PREFIX.replace(/\/ball$/, '/explorer') + '/sse', FOLLOW = PREFIX.replace(/\/ball$/, '/explorer') + '/follow';
    function want() {
      const m = new Map();
      // the same road wanted two ways takes the richer: body beats names,
      // and names (per-file events) beats fold (one event for the dir)
      for (const i of insts) for (const f of i.follow) { const p = m.get(f.road); m.set(f.road, { road: f.road, body: !!(f.body || (p && p.body)), fold: !!(f.fold && (!p || p.fold)) }); }
      return [...m.values()].sort((a, b) => a.road < b.road ? -1 : 1);
    }
    async function sync() {
      const up = upward();
      if (up) {
        const roads = want(), key = JSON.stringify(roads);
        if (key === lastSent) return;
        lastSent = key;
        if (letGo) { try { letGo(); } catch (_) {} letGo = null; }
        if (roads.length) letGo = up.follow(roads, (ev) => dispatch(ev.kind, ev.path, ev.body));
        return;
      }
      if (!sid) return;
      const roads = want(), key = JSON.stringify(roads);
      if (key === lastSent) return;
      lastSent = key;
      try { await fetch(FOLLOW, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ s: sid, roads }) }); }
      catch (_) { lastSent = null; }
    }
    function covers(road, path) { return road.endsWith('/') ? path.startsWith(road) : path === road; }
    function dispatch(kind, path, body) {
      for (const i of insts) for (const f of i.follow) if (covers(f.road, path)) { i.hit({ road: f.road, kind, path, body }); break; }
    }
    function parse(block) {
      let ev = null; const data = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event: ')) ev = line.slice(7);
        else if (line.startsWith('data: ')) data.push(line.slice(6));
        else if (line.startsWith('data:')) data.push(line.slice(5));
      }
      if (!ev) return;
      if (ev.startsWith('session ') || ev === 'session') { sid = data.join('\n').trim(); lastSent = null; backoff = 1000; sync(); return; }
      const sp = ev.indexOf(' '); if (sp < 0) return;
      const kind = ev.slice(0, sp), path = ev.slice(sp + 1), text = data.join('\n');
      let body = null; if (text) { try { body = JSON.parse(text); } catch (_) { body = text; } }
      if (kind !== 'old') dispatch(kind, path, body);          // old = replay on follow; the instance already fetched that state
    }
    async function connect() {
      if (upward()) return;                                                 // the host's stream is this page's stream
      if (started) return; started = true;
      for (;;) {
        try {
          const r = await fetch(SSE, { headers: { Accept: 'text/event-stream' }, cache: 'no-store' });
          if (!r.ok || !r.body) throw new Error('sse ' + r.status);
          const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
          for (;;) {
            const c = await rd.read(); if (c.done) break;
            buf += dec.decode(c.value, { stream: true });
            const blocks = buf.split('\n\n'); buf = blocks.pop();
            for (const b of blocks) if (b.trim()) parse(b);
          }
        } catch (_) { /* fall through to reconnect */ }
        sid = null;
        await new Promise((res) => setTimeout(res, backoff)); backoff = Math.min(backoff * 2, 15000);
      }
    }
    // register: follow = [{road, body?}]; onEvent(ev) patches in place, or
    // null → refetch() (debounced); gate(ev) optionally drops events the
    // instance does not care about. Returns the unregister.
    // TODO(perf): refetches are debounced per instance only; a burst under a
    // busy dir (a turn writing log + status + runs) makes several panes
    // refetch the same URL at once. One shared in-flight fetch per URL
    // would dedupe that.
    return function register(follow, onEvent, refetch, gate) {
      if (!follow || !follow.length) return () => {};
      let timer = null;
      const inst = { follow, hit(ev) {
        if (gate && !gate(ev)) return;
        if (onEvent) { try { onEvent(ev); } catch (_) {} return; }
        clearTimeout(timer); timer = setTimeout(() => { timer = null; try { refetch(); } catch (_) {} }, 120);
      } };
      insts.add(inst); connect(); sync();
      return () => { clearTimeout(timer); insts.delete(inst); sync(); };
    };
  })();
  // wire a mounted pane content to live: the viewer's declared follow, or the
  // built-in rendering's own path. A viewer's onUpdate (on what mount returned)
  // takes the events; without one, the pane re-renders
  // content just mounted in a pane: if it is the active pane and the
  // keyboard is not somewhere on purpose (nothing focused, or focus sat on
  // this pane's bare content while it loaded), land the keyboard on it:
  // the chat's message box, a navigator's list. Covers page load, where
  // the active pane's content arrives after the workspace is built.
  function psLanded(ps, el) {
    const id = psPaneId(el);
    if (!ps.cursor) return;
    // the active pane, or a container selected above it (a layout whose
    // first leaf this is)
    if (ps.cursor.id !== id) { const cdom = ps.querySelector('.ps-pane[data-pane-id="' + ps.cursor.id + '"]'); if (!cdom || !cdom.contains(el)) return; }
    const a = document.activeElement;
    if (a && a !== document.body && a !== ps && a !== el && !el.contains(a)) return;   // ps itself: the host's own focus on load
    ps.focusContent(id);
  }
  function paneLive(ps, el, follow, gate) {
    if (!el.isConnected) return;                                   // the pane moved on while we fetched: nothing to keep live
    const fv = el._fv, on = (fv && typeof fv.onUpdate === 'function') ? (ev) => fv.onUpdate(ev) : null;
    const idOf = () => psPaneId(el);
    el._live = live(follow, on, () => ps.refresh(idOf()), gate);
  }
  // ---- workspace actions: right-click menus and inline asks, no modals ----
  // A rendering owns its menu: a viewer exposes contextMenu(e) → [{label, run,
  // danger}] on what mount returned, a built-in rendering sets el._menu. The
  // workspace owns one popup and one inline strip. Server writes POST to the
  // item's own dir; the stream refreshes whatever shows it, so nothing reloads.
  let psCtx = null, psCss = false;
  function psChrome() {
    if (!psCss) {
      psCss = true;
      const s = document.createElement('style');
      s.textContent =
        /* an action view: one card, centered, the same bones every time:
           header (verb, then the path it acts on) · body (fields) · footer (cancel, then the verb) */
        /* the card survives a squeeze: the wrap is a container, and below 440px the
           padding tightens, footers and pickers wrap, the weir grid stacks, and
           nothing keeps a fixed width. Vertically the pane scrolls; the top padding is
           capped so a short pane shows the card, not its margin. */
        /* a pane waiting on the ship (a layout being fetched): a quiet ring and a
           label, centered; the same block names a failure with the ring stopped */
        /* shown only after a beat, so a fast answer never flashes it */
        /* a pane waiting on its file: the viewer is laid out but not shown,
           and the spinner sits over whatever ground the pane already has */
        '.ps-cover{position:absolute;inset:0;z-index:5;background:none}' +
        '.ps-unready > *:not(.ps-cover){visibility:hidden}' +
        /* The ground belongs to the SURFACE a wait is drawn on -- the pane
           body behind it in the workspace, the frame's own body (dressed by
           +dress) in a framed pane, the tile on a phone. All three already
           carry the room's --ws-pane, so painting it here again mixed it
           twice and a loading pane came out darker than a settled one:
           0.4 over 0.4 is 0.64. */
        /* another ship's tree, read over ames (+psFarMount). It wears the
           workspace's own tokens, because a remote grub is not a different
           kind of thing to look at -- only a further one. */
        '.ps-far{height:100%;overflow:auto;font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink,#1f2328)}' +
        '.ps-far-head{position:sticky;top:0;z-index:1;display:flex;align-items:baseline;gap:8px;padding:8px 12px;background:var(--ws-raise,#f6f8fa);border-bottom:1px solid var(--ws-line,#d0d7de)}' +
        '.ps-far-ship{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-link,#0969da)}' +
        '.ps-far-path{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-dim,#8b949e);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.ps-far-meta{padding:6px 12px;font:11px ui-monospace,Menlo,monospace;color:var(--ws-dim,#8b949e);border-bottom:1px solid var(--ws-line,#d0d7de)}' +
        '.ps-far-why{padding:18px 12px;color:var(--ws-dim,#8b949e)}' +
        '.ps-far-list{display:flex;flex-direction:column;padding:4px 0}' +
        '.ps-far-row{all:unset;cursor:pointer;display:flex;gap:6px;padding:5px 12px;font:13px ui-monospace,SFMono-Regular,Menlo,monospace}' +
        '.ps-far-row:hover{background:var(--ws-hover,#eaeef2)}' +
        '.ps-far-kind{width:8px;color:var(--ws-dim,#8b949e)}' +
        '.ps-far-body{margin:0;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}' +
        '.ps-wait{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:var(--ws-dim,#8b949e);font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:transparent;user-select:none;animation:ps-wait-in .25s .2s both}' +
        /* the exception: the veil covers a FRAME, and what is behind it is
           the room itself, so it carries the pane's ground the way the frame
           it is hiding does */
        '.ps-wait.veil{background:color-mix(in srgb, var(--ws-ground,#fff) calc(var(--ws-pane, 1) * 100%), transparent)}' +
        '@keyframes ps-wait-in{from{opacity:0}to{opacity:1}}' +
        '.ps-wait.fail{animation:none}' +
        '.ps-wait-ring{width:22px;height:22px;border-radius:50%;border:2px solid var(--ws-line,#eaeef2);border-top-color:var(--ws-dim,#8b949e);animation:ps-spin .9s linear infinite}' +
        '.ps-wait-text{letter-spacing:.01em}.ps-wait-sub{font:11px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-dim,#8b949e);max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.ps-wait.fail .ps-wait-ring{animation:none;border-color:color-mix(in srgb, var(--ws-bad,#cf222e) 35%, var(--ws-line,#ffcecb));border-top-color:var(--ws-bad,#cf222e)}.ps-wait.fail .ps-wait-text{color:var(--ws-bad,#cf222e)}' +
        '@keyframes ps-spin{to{transform:rotate(360deg)}}' +
        '.ps-form-wrap{min-height:100%;box-sizing:border-box;padding:min(48px,6vh) 24px 24px;display:flex;justify-content:center;align-items:flex-start;background:var(--ws-raise, #f6f8fa);font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink, #24292f);container-type:inline-size}' +
        /* a floor: below 260px the pane scrolls the card sideways instead of crushing it;
           every text run inside is one line, clipped with an ellipsis, full value on hover */
        '.ps-form{width:100%;max-width:520px;min-width:260px;background:var(--ws-ground, #fff);border:1px solid var(--ws-line, #d0d7de);border-radius:10px;box-shadow:0 1px 3px rgba(31,35,40,.06)}' +
        '.ps-form-wrap{overflow-x:auto}' +
        '.ps-form-verb,.ps-form-path,.ps-form label span,.ps-weir-k,.ps-file > span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}' +
        '.ps-form-path{word-break:normal}' +
        '.ps-form-foot{flex-wrap:wrap}.ps-form-foot button{white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}' +
        '.ps-weir-road{max-width:100%;min-width:0}.ps-weir-road > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}' +
        '.ps-drop{overflow:hidden}.ps-drop > span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '@container (max-width:440px){.ps-form-wrap{padding:10px 8px}.ps-form-head{padding:12px 14px 10px}.ps-form-body{padding:12px 14px;gap:10px}.ps-form-foot{padding:10px 14px}.ps-form-foot button{flex:1 1 auto}' +
        '.ps-weir-cat{grid-template-columns:1fr;gap:4px}.ps-weir-k{padding-top:0}.ps-weir-roads input{width:100%}.ps-drop{padding:16px 10px}.ps-drop-acts{flex-wrap:wrap}.ps-drop-acts button{flex:1 1 auto}.ps-form button.ghost-danger{margin-right:0}}' +
        '.ps-form-head{padding:16px 20px 14px;border-bottom:1px solid var(--ws-hover, #eaeef2)}.ps-form-verb{font-weight:600;font-size:15px;line-height:1.3}.ps-form-path{margin-top:4px;font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-mid, #57606a);word-break:break-all}' +
        '.ps-form-body{padding:16px 20px;display:flex;flex-direction:column;gap:14px}.ps-form-note{color:var(--ws-mid, #57606a);line-height:1.5}' +
        '.ps-noversion{padding:40px 32px;color:var(--ws-mid, #57606a);font:13px/1.6 -apple-system,BlinkMacSystemFont,sans-serif;user-select:text;-webkit-user-select:text;cursor:text}' +
        '.ps-noversion .hd{font-size:18px;color:var(--ws-ink, #1f2328);margin-bottom:8px}' +
        '.ps-noversion .wy{max-width:68ch;white-space:pre-wrap}' +
                /* A version bar is a WARNING (you are reading the past) or a
           reassurance (you are at now), and both were a fixed wash that
           only works on white -- a cream band across a dark pane. The hue
           is the meaning and is kept; the ground it sits on is the room's.
           Mixed here rather than in nautilus, which had it for #viewer and
           so not for a pane page standing on its own. */
        '.ps-past{display:flex;align-items:center;gap:10px;padding:5px 10px;background:color-mix(in srgb, #d4a72c 18%, var(--ws-raise, #fff8c5));border-bottom:1px solid color-mix(in srgb, #d4a72c 45%, var(--ws-line, #d4a72c));font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink, #7d4e00)}' +
        '.ps-past .what{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        // the two steps sit together as one control, browser-style
        // the label editor: the set sits in its own row ABOVE the input and
        // is only redrawn when it changes, so typing never moves it
        '.ps-tags{display:flex;flex-direction:column;align-items:flex-start;gap:9px;min-width:0}' +
        '.ps-tags .row{display:flex;flex-wrap:wrap;gap:6px}' +
        '.ps-tags .none{font:11px -apple-system,BlinkMacSystemFont,sans-serif;color:var(--ws-dim, #8b949e)}' +
        // NO fixed height and NO line-height tied to it: a mono face with
        // zero slack would not centre. Padding sizes the pill, line-height
        // is 1, and flex does the centring.
        '.ps-tags .tag{display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;' +
          'background:var(--ws-raise, #f6f8fa);border:1px solid var(--ws-line, #d0d7de);border-radius:999px;padding:4px 5px 4px 11px;' +
          'font:11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-ink, #24292f)}' +
        '.ps-tags .tag.dup{border-color:#d4a72c;background:#fff8c5}' +
        '.ps-tags .tag .n{display:block;line-height:1;max-width:28ch;overflow:hidden;' +
          'text-overflow:ellipsis;white-space:nowrap}' +
        '.ps-tags .tag button{all:unset;cursor:pointer;color:var(--ws-dim, #8b949e);flex:none;' +
          'width:15px;height:15px;display:flex;align-items:center;justify-content:center;' +
          'border-radius:999px;font:13px/1 -apple-system,BlinkMacSystemFont,sans-serif}' +
        '.ps-tags .tag button:hover{background:#e2e7ee}' +
        '.ps-tags .warn{font:11px -apple-system,BlinkMacSystemFont,sans-serif;color:#9a6700}' +
        '.ps-tags input.add{all:unset;box-sizing:border-box;width:280px;max-width:100%;' +
          'border:1px solid var(--ws-line, #d0d7de);border-radius:7px;padding:5px 9px;background:var(--ws-ground, #fff);' +
          'font:11px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-ink, #24292f)}' +
        '.ps-tags input.add:focus{border-color:var(--ws-link, #0969da)}' +
        '.ps-past .step{display:inline-flex;gap:0}' +
        // a section of its own: fixed width, ruled off, scrolls sideways.
        // Never grows, never shrinks, never reflows the steps.
        '.ps-past .tagbox{flex:0 0 220px;display:flex;align-items:center;gap:7px;min-width:0;' +
          'padding-left:10px;border-left:1px solid rgba(125,78,0,.35)}' +
        '.ps-past .tagbox .cap{flex:none;font-size:9px;text-transform:uppercase;letter-spacing:.06em;opacity:.6}' +
        '.ps-past .tagbox .scroll{flex:1;min-width:0;overflow-x:auto;overflow-y:hidden;white-space:nowrap;' +
          'font:11px/1.8 ui-monospace,SFMono-Regular,Menlo,monospace;scrollbar-width:thin}' +
        '.ps-past .tagbox .scroll::-webkit-scrollbar{height:4px}' +
        '.ps-past .tagbox .scroll::-webkit-scrollbar-thumb{background:rgba(125,78,0,.3);border-radius:2px}' +
        '.ps-past.now .tagbox{border-left-color:rgba(61,90,69,.35)}' +
        '.ps-past.now .tagbox .scroll::-webkit-scrollbar-thumb{background:rgba(61,90,69,.3)}' +
        '.ps-past button+button{margin-left:-1px}' +
        '.ps-past button{all:unset;cursor:pointer;padding:2px 8px;border:1px solid #d4a72c;border-radius:5px;background:var(--ws-ground, #fff);color:#7d4e00;font:inherit}' +
        '.ps-past button:hover{background:#fffbe6}' +
        '.ps-past button:disabled,.ps-past button:disabled:hover{opacity:.35;cursor:default;background:var(--ws-ground, #fff)}' +
        // at now: the same bar, saying this path HAS a past, without
        // claiming you are standing in it
        // the pane's command line: `:` on any pane's content opens it
        // the pane's foot: the answer, then the prompt under it. The prompt
        // holds the floor; the answer grows upward off it and scrolls itself
        '.ps-foot{position:absolute;left:0;right:0;bottom:0;z-index:6;display:flex;flex-direction:column;min-height:0}' +
        '.ps-cmdline{position:absolute;left:0;right:0;bottom:0;z-index:5;display:flex;align-items:center;gap:4px;padding:3px 12px;border-top:1px solid var(--ws-line, #d0d7de);background:var(--ws-ground, #fff);font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-ink, #24292f)}' +
        '.ps-foot>.ps-cmdline{position:static;flex:none}' +
        '.ps-cmdline[hidden]{display:none}' +
        '.ps-cmdline input{flex:1;border:none;outline:none;background:transparent;font:inherit;color:inherit;padding:0}' +
        // what Tab could complete to: a quiet row of names after the input
        '.ps-cmdline .hint{flex:none;max-width:50%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ws-dim, #8b949e);font-size:11px}' +
        // what a verb answered: the pane's foot, dark, and as tall as it
        // needs up to half the pane. It scrolls; the pane behind it does not.
        '.ps-out{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;max-height:min(60vh,420px);background:#0d1117;color:#c9d1d9;border-top:1px solid #30363d;font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;outline:none}' +
        '.ps-out[hidden]{display:none}' +
        '.ps-out .oh{flex:none;display:flex;align-items:center;gap:8px;padding:4px 12px;border-bottom:1px solid #21262d;color:var(--ws-dim, #8b949e)}' +
        '.ps-out .oh .cmd{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#58a6ff}' +
        '.ps-out .oh button{flex:none;border:none;background:transparent;color:var(--ws-dim, #8b949e);font:inherit;font-size:14px;line-height:1;cursor:pointer;padding:0 2px}' +
        '.ps-out .oh button:hover{color:#c9d1d9}' +
        '.ps-out .ob{flex:1;min-height:0;margin:0;padding:8px 12px;overflow:auto;white-space:pre;color:inherit}' +
        '.ps-out.err .ob{color:#ff7b72}' +
        '.ps-past.now{background:color-mix(in srgb, #3d8a55 16%, var(--ws-raise, #f2f8f3));border-bottom-color:color-mix(in srgb, #3d8a55 40%, var(--ws-line, #b7cfbc));color:var(--ws-ink, #3d5a45)}' +
        '.ps-past.now button{border-color:#b7cfbc;color:#3d5a45}' +
        '.ps-past.now button:hover{background:#eaf3ec}' +

        '.ps-tang{margin:0;padding:10px 12px;background:var(--ws-raise, #f6f8fa);border:1px solid var(--ws-hover, #eaeef2);border-radius:6px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ws-bad, #cf222e);white-space:pre;overflow:auto;max-height:min(60vh,520px)}' +
        '.ps-form label{display:block}.ps-form label span{display:block;font-size:12px;font-weight:600;color:var(--ws-mid, #57606a);margin-bottom:5px}' +
        '.ps-form input,.ps-form select{width:100%;box-sizing:border-box;font:13px ui-monospace,SFMono-Regular,Menlo,monospace;padding:7px 10px;border:1px solid var(--ws-line, #d0d7de);border-radius:6px;background:var(--ws-ground, #fff);color:var(--ws-ink, #24292f)}' +
        '.ps-form input:focus,.ps-form select:focus{outline:none;border-color:var(--ws-link, #0969da);box-shadow:0 0 0 3px rgba(9,105,218,.15)}.ps-form input::placeholder{color:var(--ws-dim, #8b949e)}' +
        '.ps-form-foot{display:flex;justify-content:flex-end;gap:8px;padding:12px 20px;border-top:1px solid var(--ws-hover, #eaeef2);background:var(--ws-raise, #f6f8fa);border-radius:0 0 10px 10px}' +
        '.ps-form button{font:inherit;font-weight:500;padding:6px 14px;border:1px solid var(--ws-line, #d0d7de);border-radius:6px;background:var(--ws-ground, #fff);color:var(--ws-ink, #24292f);cursor:pointer;line-height:1.3}.ps-form button:hover{background:#f3f4f6}' +
        '.ps-form button.go{background:var(--ws-link, #0969da);color:var(--ws-ground, #fff);border-color:var(--ws-link, #0969da)}.ps-form button.go:hover{background:#0860ca}.ps-form button.danger{background:var(--ws-bad, #cf222e);color:var(--ws-ground, #fff);border-color:var(--ws-bad, #cf222e)}.ps-form button.danger:hover{background:#a40e26}.ps-form button:disabled{opacity:.5;cursor:default}' +
        /* a destructive action that is not the card\'s point (clear weir): quiet, left, red on hover */
        '.ps-form button.ghost-danger{color:var(--ws-bad, #cf222e);background:var(--ws-ground, #fff);margin-right:auto}.ps-form button.ghost-danger:hover{background:#ffebe9;border-color:var(--ws-bad, #cf222e)}' +
        '.ps-weir-cat{display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:start}.ps-weir-k{font-weight:600;font-size:12px;color:var(--ws-mid, #57606a);padding-top:6px;text-transform:uppercase;letter-spacing:.04em}.ps-weir-roads{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
        '.ps-weir-road{display:inline-flex;align-items:center;gap:6px;padding:3px 4px 3px 9px;border:1px solid var(--ws-line, #d0d7de);border-radius:12px;background:var(--ws-raise, #f6f8fa);font:12px ui-monospace,SFMono-Regular,Menlo,monospace}.ps-weir-road button{all:unset;cursor:pointer;color:var(--ws-dim, #8b949e);padding:0 4px;border-radius:8px;line-height:1}.ps-weir-road button:hover{color:var(--ws-bad, #cf222e);background:var(--ws-ground, #fff)}' +
        '.ps-weir-roads input{width:180px;padding:4px 8px;font-size:12px}' +
        /* upload: a drop zone, the chosen files, a progress bar */
        '.ps-drop{border:2px dashed var(--ws-line, #d0d7de);border-radius:8px;padding:26px 16px;text-align:center;color:var(--ws-mid, #57606a);background:var(--ws-raise, #f6f8fa);transition:border-color .12s,background .12s}.ps-drop.over{border-color:var(--ws-link, #0969da);background:var(--ws-sel, #ddf4ff);color:var(--ws-link, #0969da)}' +
        '.ps-drop-acts{display:flex;justify-content:center;gap:8px;margin-top:10px}' +
        '.ps-files{max-height:min(220px,40vh);overflow:auto;border:1px solid var(--ws-hover, #eaeef2);border-radius:6px}.ps-file{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:5px 10px;border-bottom:1px solid var(--ws-hover, #eaeef2);font:12px ui-monospace,SFMono-Regular,Menlo,monospace}.ps-file:last-child{border-bottom:0}.ps-file > span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.ps-file .size{color:var(--ws-dim, #8b949e)}.ps-file button{all:unset;cursor:pointer;color:var(--ws-dim, #8b949e);padding:0 4px}.ps-file button:hover{color:var(--ws-bad, #cf222e)}' +
        // a moment row IS the link to that version: the whole row takes the click
        '.ps-file.ps-moment{cursor:pointer}.ps-file.ps-moment:hover{background:var(--ws-raise, #f6f8fa)}' +
        '.ps-file.ps-moment.gone{color:var(--ws-dim, #8b949e)}' +
        '.ps-file.ps-moment.broke{color:var(--ws-bad, #cf222e)}' +
        '.ps-prog{height:6px;border-radius:3px;background:var(--ws-hover, #eaeef2);overflow:hidden}.ps-prog > div{height:100%;width:0;background:var(--ws-link, #0969da);transition:width .15s}' +
        '.ps-menu .mi{display:block;width:100%;text-align:left;font:13px -apple-system,BlinkMacSystemFont,sans-serif;padding:5px 12px;border:0;background:none;cursor:pointer;white-space:nowrap}.ps-menu .mi:hover{background:var(--ws-hover, #eaeef2)}.ps-menu .mi.danger{color:var(--ws-bad, #cf222e)}';
      document.head.appendChild(s);
    }
    if (!psCtx) {
      psCtx = document.createElement('drop-menu');
      psCtx.className = 'ps-menu';
      psCtx.style.cssText = 'position:fixed;display:none;z-index:60';
      const t = document.createElement('button'); t.setAttribute('slot', 'trigger'); t.style.display = 'none';
      psCtx.appendChild(t);
      psCtx.addEventListener('dm-close', () => { psCtx.style.display = 'none'; });
      root.appendChild(psCtx);
    }
    return psCtx;
  }
  function showMenu(items, x, y) {
    const m = psChrome();
    m.querySelectorAll('.mi').forEach((b) => b.remove());
    for (const it of items) {
      const b = document.createElement('button');
      b.className = 'mi' + (it.danger ? ' danger' : ''); b.textContent = it.label;
      b.addEventListener('click', () => { m.close(); try { it.run(); } catch (e) { toast(String(e), true); } });
      m.appendChild(b);
    }
    m.style.display = ''; m.style.left = x + 'px'; m.style.top = y + 'px'; m.removeAttribute('flip');
    m.open();
  }
  async function psPost(dir, params) {
    try {
      const r = await fetch(dir, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual', body: new URLSearchParams(params) });
      if (r.status >= 400) { toast(await r.text() || 'failed (' + r.status + ')', true); return false; }
      toast('done ✓'); return true;
    } catch (e) { toast('failed: ' + e, true); return false; }
  }
  // every interface an action needs is a RENDERING of a path: <dir>?view=new,
  // <item>?view=rename, <item>?view=delete, <dir>?view=weir. The menu routes
  // there like any link, so it opens in the pane's target (or in place), sits
  // in history, and back returns. Nothing pops over the pane you are in.
  const ACTION_VIEWS = { new: 1, rename: 1, delete: 1, weir: 1, upload: 1, run: 1, history: 1, 'term-new': 1, 'drop-version': 1, label: 1, keep: 1, gain: 1 };
  // THE MODE. Desktop and mobile are distinct modes, not one layout at two
  // widths: mobile is the focused, fat-thumb context — fewer things, bigger
  // targets, less granular control — and an app is entitled to answer a
  // request differently because of it, the way it already answers differently
  // for kind, blot, neck and view. Set once, where the client is chosen.
  let PS_MODE = PS_MOBILE ? 'mobile' : 'desktop';
  function go(el, href, kind) { const r = el._ctx && el._ctx.route; if (r) r(href, kind, null); }
  // the menu for a listing-like rendering (table, grid, tree): the row's item
  // under the cursor, or the rendering's own dir on whitespace
  // +psChipRow: the old explorer's top bar, as a strip on the listing it
  // describes — the nexus this dir runs, how many items it holds, and whether
  // it is sandboxed, with the sandbox chip opening the weir where links open
  // (a rendering of the path, not a modal, which is how gmux does actions).
  //
  //   STICKY rather than a sibling above a scrolling table: the PANE is the
  //   scroller here (file-table does not scroll itself, and the phone restores
  //   el.scrollTop), so moving the scroll into a wrapper would break both.
  //
  function psChipRow(el, d, ns, url, route, path, trace) {
    const row = document.createElement('div');
    row.className = 'ps-chips';
    const neck = d.nexus && d.nexus.display;
    if (neck && neck !== '-') {
      let v = neck;
      if (d.nexus.url) {
        // the nexus's own source, opened IN the workspace. A bare href here
        // left gmux entirely — the one link on the bar that abandoned the
        // session it was describing.
        const a = document.createElement('a');
        a.href = d.nexus.url; a.textContent = neck;
        a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); route(d.nexus.url, 'file', null); });
        v = a;
      }
      row.appendChild(chip('nexus', v));
    }
    row.appendChild(chip('items', String((d.children || []).filter((c) => !c.ghost).length)));
    const open = d.root || !d.weir;
    const sb = chip('sandbox', open ? 'unrestricted' : 'restricted', open);
    const here = ns.replace(/\/$/, '') || '/';
    const PROTECTED = ['/apps', '/apps/shell'];
    if (PROTECTED.includes(here)) {
      sb.classList.add('locked');
      sb.querySelector('.v').append(' \ud83d\udd12');
      sb.title = 'load-bearing: restricting this directory would make grubbery painfully difficult to interface with from the outside — the server refuses it';
    } else if (!d.root) {
      sb.classList.add('click');
      sb.title = 'manage this sandbox';
      sb.addEventListener('click', () => route(here + '?view=weir', 'dir', null));
    }
    row.appendChild(sb);
    // Trace is the only thing on this row: History is what the version
    // bar's arrows already hold (press and hold one for the list), and
    // Retention is a policy you SET, which belongs with the actions.
    const btn = (glyph, label, title, on) => {
      const b = document.createElement('button');
      b.className = 'ps-chip-btn' + (on ? ' on' : '');
      b.title = title;
      const g = document.createElement('span'); g.className = 'g'; g.textContent = glyph;
      b.appendChild(g);
      if (label) { const t = document.createElement('span'); t.className = 't'; t.textContent = label; b.appendChild(t); }
      return b;
    };
    const acts = document.createElement('div');
    acts.className = 'ps-chip-acts';
    // Trace: the names that WERE here, shown faint beside what is. Per
    // view, carried in the moment's own args, so one pane can be tracing
    // while another is not and a saved workspace remembers which.
    //
    // Only at now: a trace is read from peak against what is here, which
    // is a fact about the present. Standing in a version there is nothing
    // to toggle, and the button would promise what the page cannot show.
    const vargs = path ? psArgs(path) : {};
    if (trace && !vargs.case && !vargs.asof) {
      const draw = (b) => {
        const on = trace.on();
        b.classList.toggle('on', on);
        b.title = on ? 'stop showing what was here' : 'show what was here and is not';
      };
      const tr = btn('\ud83d\udc63', '', '');
      draw(tr);
      tr.addEventListener('click', async (e) => {
        e.stopPropagation();
        await trace.toggle();
        draw(tr);
      });
      acts.appendChild(tr);
    }
    // Manage: new folder/nexus/file/symlink, upload, download, reload nexus —
    // the legacy bar's button. They are all in the right-click menu, which is
    // unreachable on a phone, so the row carries the same menu as a button.
    const more = document.createElement('button');
    more.className = 'ps-chip-more'; more.textContent = '\u22ef'; more.title = 'manage this directory';
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      const r = more.getBoundingClientRect();
      showMenu(dirMenu(el, url, !!(d.nexus && d.nexus.display && d.nexus.display !== '-')), r.left, r.bottom + 4);
    });
    acts.appendChild(more);
    row.appendChild(acts);
    return row;
  }
  // +psCrumbRow: where this listing sits, ABSOLUTELY. Built from the resolved
  // place, never the moment: under an @name the moment reads @itinerary/x,
  // which is the right thing for the path field (where the chip says the name
  // and you can tap it for the place) but the wrong thing here — the crumb's
  // whole job is to say concretely where you are standing. Clicking one goes
  // to that absolute path, so what it shows and what it does agree.
  //
  //   Never wraps: it scrolls sideways, like the file view's.
  //
  function psCrumbRow(abs, route) {
    const row = document.createElement('div');
    row.className = 'ps-crumbs';
    const segs = abs.replace(/\/+$/, '').split('/').filter(Boolean);
    const link = (text, to) => {
      const a = document.createElement('a');
      a.href = to; a.textContent = text;
      a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); route(to, 'dir', null); });
      return a;
    };
    row.appendChild(segs.length ? link('/', '/') : Object.assign(document.createElement('span'), { className: 'cur', textContent: '/' }));
    let acc = '';
    segs.forEach((seg, i) => {
      acc += '/' + seg;
      if (i === segs.length - 1) row.appendChild(Object.assign(document.createElement('span'), { className: 'cur', textContent: seg === '$' ? '[unnamed]' : seg }));
      else row.appendChild(link(seg + '/', acc));
    });
    return row;
  }
  // the sticky head of a directory rendering: where you are, then what it is
  function psDirHead(el, d, ns, abs, url, route, path, trace) {
    const head = document.createElement('div');
    head.className = 'ps-dirhead';
    const past = psPastBar(ns, path, 'dir', route);
    if (past) head.appendChild(past);
    head.append(psCrumbRow(abs, route), psChipRow(el, d, ns, url, route, path, trace));
    return head;
  }
  // +psPastBar: a pane looking at ?case= is LOOKING AT THE PAST, and that
  // has to be unmissable rather than a badge. The explorer has an editor in
  // it; an old version that reads as current is the dangerous failure here,
  // not a confusing one.
  //
  // Returns null when the moment carries no case, so every caller can append
  // it unconditionally.
  function psPastBar(ns, path, kind, route) {
    const args = path ? psArgs(path) : {};
    // The bar is not a past-only thing. A path WITH A PAST should say so
    // while you are standing in the present too -- otherwise the only way
    // to learn history exists is to go looking for it. At now it is quiet
    // (green) and offers the way back; in the past it is loud (yellow).
    const atNow = !args.asof && !args.case;
    // ?asof=<path>:<ud> -- this path AS IT WAS inside a version of an
    // ancestor. ?case=<ud> -- this path's own version. The bar is the same
    // bar; what differs is whose version you are standing in, which is the
    // thing it has to say out loud.
    const asof = args.asof ? String(args.asof) : null;
    // every path here is normalised to NO trailing slash. Concatenating
    // onto an ns that already ends in one grew a slash per click
    // (/apps/x//////) and then the born lookup for the owner missed.
    const bare = (p) => (String(p || '').replace(/\/+$/, '') || '/');
    const owner = bare(asof ? asof.slice(0, asof.lastIndexOf(':')) : ns);
    const cs = asof ? asof.slice(asof.lastIndexOf(':') + 1) : (args.case || null);
    const bar = document.createElement('div');
    bar.className = atNow ? 'ps-past now' : 'ps-past';
    // hidden until born answers: the bar has nothing to say without a
    // version number, and an empty strip reads as broken chrome.
    // A traced name usually stays hidden: retention off releases every
    // version on the cull, so it has a place and no past.
    bar.hidden = true;
    // NO trailing slash on the target. `kind` already tells the pane this
    // is a directory, and the slash made `back to now` land on
    // /apps/x/ which does not resolve.
    const here = bare(ns);
    // a directory's label carries its slash; a file's must not. The
    // nameless grub ($) is named for the reader.
    const nameless = kind !== 'dir' && !asof && psUnnamed(psNs(ns));
    const ownerLabel = nameless ? owner.replace(/\/\$$/, '/[unnamed]')
                     : owner === '/' ? '/'
                     : owner + ((kind === 'dir' || asof) ? '/' : '');
    // WHOSE versions these are. A path has its own history, and a fold's
    // version resolves its whole subtree, so "version 14" is meaningless
    // without saying 14 of what -- especially when you walked down into
    // this file from a past directory and are seeing ITS version, not the
    // file's own.
    const what = document.createElement('span');
    what.className = 'what';
    // labels get their own SECTION: a fixed-width box, divided off from
    // the info line, that scrolls sideways. Inside the info text they were
    // the first thing the ellipsis ate; as chips they read as buttons.
    const tagStrip = document.createElement('span');
    tagStrip.className = 'tagbox';
    const tagCap = document.createElement('span');
    tagCap.className = 'cap'; tagCap.textContent = 'labels';
    const tagScroll = document.createElement('span');
    tagScroll.className = 'scroll';
    tagStrip.append(tagCap, tagScroll);
    // the pane's own drag gesture eats mousedown, which would make the box
    // unscrollable and the text unselectable
    tagScroll.addEventListener('mousedown', (e) => e.stopPropagation());
    // a trackpad's horizontal swipe arrives as wheel; a plain vertical
    // wheel over the box scrolls it sideways rather than doing nothing
    tagScroll.addEventListener('wheel', (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      const max = tagScroll.scrollWidth - tagScroll.clientWidth;
      if (max <= 0) return;
      e.preventDefault(); e.stopPropagation();
      tagScroll.scrollLeft = Math.max(0, Math.min(max, tagScroll.scrollLeft + d));
    }, { passive: false });
    const say = () => atNow
      ? 'now · ' + ownerLabel
      : 'past · ' + (asof ? 'inside ' : '') + ownerLabel + ' · read only';
    what.textContent = say();
    // stepping keeps the anchor: you move the DIRECTORY's version and stay
    // on the same path inside it
    const at = (ud) => route(here + (asof ? '?asof=' + owner + ':' + ud : '?case=' + ud), kind, null);
    // Browser back/forward: the arrow steps, holding it opens the list of
    // everywhere it could go. Two arrows side by side, and the version you
    // are on is spelled out in the bar rather than inside a menu.
    let cur = cs ? String(cs) : '';
    let tagsHere = '';                       // this version's labels, once born answers
    let newestUd = null;                     // which row is `now`, for the held menu
    // ?fold=1 when this is a directory: born must answer about the same
    // thing the navigation resolves against, or the list and the places it
    // goes are two different histories
    const bornUrl = '/grubbery/api/born' + (owner === '/' ? '' : owner) +
                    ((kind === 'dir' || asof) ? '?fold=1' : '');
    // READ FRESH, ALWAYS. These histories churn: most entries are %temp,
    // so each write deletes the one it replaces. Stepping from the list
    // fetched when the bar was built walked into versions that had since
    // been deleted -- the "unlisted version" you kept landing on.
    const fetchRows = () => fetch(bornUrl, { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      // EVERY version, broken ones included. A version you cannot step
      // to is a version you cannot drop, and hiding a broken one hides
      // the fault. The pane says honestly what each one is.
      .then((ms) => Array.isArray(ms)
        ? ms.slice().sort((a, b) => (b.ud || 0) - (a.ud || 0))
        : [])
      .catch(() => []);
    const older = document.createElement('button');
    older.textContent = '←'; older.disabled = true;
    older.title = 'older version — hold for the list';
    const newer = document.createElement('button');
    newer.textContent = '→'; newer.disabled = true;
    newer.title = 'newer version — hold for the list';
    // NO firm/temp HERE. A %temp version is deleted by the write that
    // replaces it, so any version below the top that is still here
    // survived being replaced and is necessarily firm -- saying so on
    // every row is tautology. The one place it answers something is the
    // PRESENT version, and the bar says it there, as firm or as temp.
    // This list is for stepping to a version, not for reading its state.
    const vlabel = (m, isNow) => 'v' + m.ud + '   ' + psWhen(m.da) +
                                 (isNow ? '   · now' : '') +
                                 (m.broken ? '   · broken' : '') +
                                 ((m.tags || []).length ? '   · ' + m.tags.join(' ') : '');
    // +arm: give a step button its click and its held menu. `side` picks
    // the direction: +1 is older (further down a newest-first list), -1 is
    // newer. Both re-read the history first, so a version deleted since the
    // bar was drawn is never a destination.
    // Partitioned by VERSION NUMBER, never by index. The version we are
    // on is routinely deleted while we stand on it -- every %temp write
    // replaces the top -- and a version that is gone has no index, so
    // index arithmetic made `older` return the whole list (jumping to the
    // NEWEST) and `newer` return nothing. A number still orders.
    const sideRows = async (side) => {
      const rows = await fetchRows();
      if (!rows.length) return [];
      const ref = Number(cur || cs || (rows[0] && rows[0].ud));
      return side > 0
        ? rows.filter((m) => Number(m.ud) < ref)                  // older: nearest first
        : rows.filter((m) => Number(m.ud) > ref).reverse();       // newer: nearest first
    };
    const arm = (btn, side) => {
      let timer = null, held = false;
      const open = async () => {
        held = true;
        const list = await sideRows(side);
        if (!list.length || !btn.isConnected) return;
        const r = btn.getBoundingClientRect();
        showMenu(list.map((m) => ({ label: vlabel(m, m.ud === newestUd), run: () => at(m.ud) })),
                 r.left, r.bottom + 4);
      };
      const stop = () => { if (timer) clearTimeout(timer); timer = null; };
      btn.addEventListener('mousedown', (e) => {
        e.stopPropagation();                 // not the pane's drag gesture
        if (e.button !== 0 || btn.disabled) return;
        held = false; timer = setTimeout(open, 400);
      });
      btn.addEventListener('mouseup', stop);
      btn.addEventListener('mouseleave', stop);
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (!btn.disabled) open(); });
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        if (held) { held = false; return; }
        const list = await sideRows(side);
        if (list.length) at(list[0].ud);
      });
    };
    const now = document.createElement('button');
    now.textContent = 'back to now';
    now.title = 'the same path in the present';
    // dropping the arg, keeping the path: you land on this thing as it is,
    // not back where you came from
    now.addEventListener('click', () => route(here, kind, null));
    // Dropping a version is destructive, so it goes where every other
    // destructive thing in here goes: its own page, saying what will
    // happen, with the verb on the button. Not a question mark in a bar.
    // &kind= is how an action view learns what it is looking at -- the
    // path alone no longer says, since the target carries no trailing
    // slash. Without it a directory was acted on as if it were a grub.
    const kq = '&kind=' + (kind === 'dir' ? 'dir' : 'file');
    const act = (label, title, build) => {
      const b = document.createElement('button');
      b.textContent = label; b.title = title;
      b.addEventListener('click', (e) => { e.stopPropagation(); const u = build(); if (u) route(u, kind, null); });
      return b;
    };
    const drop = act('drop', 'delete this version',
      () => cur && here + '?view=drop-version&case=' + cur + kq);
    // labels live on a version; at now that is the live one, with no case
    const label = act('label', 'set this version\u2019s labels',
      () => here + '?view=label' + (atNow ? '' : '&case=' + cur) + kq +
            (tagsHere ? '&tags=' + encodeURIComponent(tagsHere) : ''));
    // COMMIT in the button, %firm in the tooltip. `firm` is the model's
    // word and means nothing on sight; `keep` was taken (a keep is the
    // subscription primitive). Only meaningful at now -- the dart always
    // promotes whichever version is current.
    const keep = act('commit',
      'commit this version: marks it firm, so later writes do not delete it',
      () => here + '?view=keep' + kq);
    // +drawTags: the first few as chips, the rest behind a count. The
    // full set is on the title of every piece, so hovering anywhere in
    // the strip reads them all without widening the bar.
    const drawTags = (list) => {
      if (!list.length) { tagStrip.hidden = true; tagScroll.textContent = ''; return; }
      tagStrip.hidden = false;
      const all = list.join('  ');
      tagScroll.textContent = all;
      tagStrip.title = list.length + (list.length === 1 ? ' label: ' : ' labels: ') + list.join(' ');
      tagScroll.scrollLeft = 0;
    };
    drawTags([]);
    arm(older, 1); arm(newer, -1);
    // `back to now` sits LEFT of the steps: it comes and goes with the
    // state, and the arrows must not move under the cursor when it does.
    bar.append(what, tagStrip, label);
    if (atNow) bar.append(keep); else bar.append(drop, now);
    bar.append(older, newer);
    // The bar IS the history: stepping and jumping both live here, so
    // walking a path's past never means a round trip to the moments card.
    // The moments arrive after the bar is on screen, so it fills itself in.
    // NOT gated on bar.isConnected: the caller appends this bar AFTER we
    // return, so a fast answer would find it detached and silently leave
    // it empty -- which looks exactly like the history failing to load.
    fetchRows()
      .then((rows) => {
        if (!rows.length) return;
        // at now we are on the newest readable version; nobody told us its
        // number, so it is simply the first row
        const i = atNow ? 0 : rows.findIndex((m) => String(m.ud) === String(cs));
        // ASKING FOR THE NEWEST VERSION IS ASKING FOR NOW. Carrying a case
        // that names the live version made the pane read-only and the bar
        // say "past" about the present. Drop the arg and everything else
        // follows: green bar, editor live, url honest. i === 0 is the
        // newest row, so this cannot loop.
        if (!atNow && i === 0) { route(here, kind, null); return; }
        // shown even at 1 of 1: the version, its date and its labels are
        // worth saying, and `keep` / `label` are only reachable here --
        // without the bar a single-version path could not be marked at all
        bar.hidden = false;
        // The number in the url may name no version: most entries are
        // %temp, so each write deletes the one it replaces and a busy
        // directory churns them in seconds. It is NOT a version with
        // something missing -- there is no such version -- so it gets no
        // row of its own. The bar says so and lists the ones that are.
        const gone = i < 0;
        newestUd = rows[0].ud;
        cur = gone ? '' : String(rows[i].ud);
        tagsHere = gone ? '' : (rows[i].tags || []).join(' ');
        what.textContent = gone
          ? 'no version ' + cs + ' of ' + ownerLabel + ' · ' + rows.length + ' survive'
          : say() + ' · version ' + cur + ' · ' + psWhen(rows[i].da) +
            ' · ' + (i + 1) + ' of ' + rows.length +
            (i === 0 ? (rows[i].firm ? ' · firm' : ' · temp') : '') +
            (rows[i].tomb ? ' · dropped' : '') +
            (rows[i].broken ? ' · broken: its object is not in the silo' : '');
        drawTags(gone ? [] : (rows[i].tags || []));
        // rows are newest-first, so OLDER is further along and NEWER is
        // back toward the head. These counts are only the LABELS -- the
        // steps themselves re-read the history when pressed.
        const ref = Number(cur || cs);
        const nOlder = rows.filter((m) => Number(m.ud) < ref).length;
        const nNewer = rows.filter((m) => Number(m.ud) > ref).length;
        older.disabled = !nOlder;
        newer.disabled = !nNewer;
        if (nOlder) older.title = nOlder + ' older — hold for the list';
        if (nNewer) newer.title = nNewer + ' newer — hold for the list';
      })
      .catch(() => {});
    return bar;
  }
  function listingMenu(e, el, dirUrl) {
    const hit = e.composedPath().find((x) => x && x.__item);
    const item = hit ? hit.__item : null;
    if (item) return itemMenu(el, item);
    return dirMenu(el, dirUrl, !!el._dirNexus);
  }
  // reloading a nexus re-runs its on-load, so the pane is refetched after
  function reloadNexus(el, dirUrl) {
    return {
      label: 'Reload nexus',
      run: async () => {
        if (!await psPost(dirUrl, { action: 'reload-nexus' })) return;
        const c = el._ctx;
        if (c && c.ps && c.paneId) try { c.ps.refresh(c.paneId); } catch (_) {}
      },
    };
  }
  function dirMenu(el, dirUrl, hasNexus) {
    if (dirUrl === PREFIX + SESSIONS.replace(/\/$/, '')) return [       // the dill sessions: terminals
      { label: 'Terminal', run: () => go(el, dirUrl + '?view=term', 'dir') },
      { label: 'New terminal…', run: () => go(el, dirUrl + '?view=term-new', 'dir') },
    ];
    const items = [
      { label: 'New…', run: () => go(el, dirUrl + '?view=new', 'dir') },
      { label: 'Weir…', run: () => go(el, dirUrl + '?view=weir', 'dir') },
      { label: 'Upload…', run: () => go(el, dirUrl + '?view=upload', 'dir') },
      { label: 'Download', run: () => { location.href = dirUrl + '?download=tar'; } },
      { label: 'Set retention policy…', run: () => go(el, dirUrl + '?view=gain&kind=dir', 'dir') },
    ];
    if (hasNexus) items.push(reloadNexus(el, dirUrl));
    return items;
  }
  // the browser's file picker, no dialog of ours: files or a whole directory
  function pickFiles(dir, cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; if (dir) inp.webkitdirectory = true;
    inp.style.display = 'none'; document.body.appendChild(inp);
    inp.addEventListener('change', () => { const fs = [...inp.files]; inp.remove(); if (fs.length) cb(fs); });
    inp.click();
  }
  // onPage: this menu belongs to the OPEN file, whose version bar already
  // holds its history -- press and hold an arrow for the list. A listing
  // row has no bar, so there History stays in the menu.
  function itemMenu(el, item, onPage) {
    const dir = item.__dir, isDir = item.kind === 'dir' || item.isDir, base = dir.replace(/\/$/, '') + '/' + item.name;
    const items = [];
    if (isDir) items.push(...dirMenu(el, base, !!(item.neck && item.neck !== '-')));
    else items.push(
      { label: 'Download', run: () => { const l = document.createElement('a'); l.href = base + '?raw=1'; l.download = item.name; l.click(); } },
    );
    if (!isDir && !onPage) items.push(
      { label: 'History…', run: () => go(el, base + '?view=history', 'file') },
    );
    if (!isDir) items.push(
      { label: 'Set retention policy…', run: () => go(el, base + '?view=gain&kind=file', 'file') },
    );
    // move/copy go to the pane's TARGET: the dir the target pane shows is the
    // destination. That is what a target is for. No target → ask for a path.
    const ctx = el._ctx || {};
    const tgtDir = () => { const t = ctx.ps && ctx.ps.routeTargetId && ctx.ps.routeTargetId(ctx.paneId); const p = t && ctx.ps.pathOf(t); return p ? psNs(p).replace(/\/$/, '') : null; };
    const send = (verb) => () => {
      const act = isDir ? verb + '-folder' : verb + '-grub', key = isDir ? 'foldername' : 'filename';
      const d = tgtDir();
      if (d != null) { psPost(dir, { action: act, [key]: item.name, dest: (d || '') + '/' + item.name }); return; }
      toast('no target: set this pane\'s target (⇒ in its bar) to the pane showing the destination', true);
    };
    const k = isDir ? 'dir' : 'file';
    items.push(
      { label: 'Move to target', run: send('move') },
      { label: 'Copy to target', run: send('copy') },
      { label: 'Rename…', run: () => go(el, base + '?view=rename&kind=' + k, k) },
      { label: 'Delete…', danger: true, run: () => go(el, base + '?view=delete&kind=' + k, k) },
    );
    return items;
  }
  // the action views. Each is a small form over the path it was opened on;
  // submit posts to the server and steps the pane back (the form was a moment,
  // so back is cancel too). The stream refreshes whatever showed the item.
  // abs: the place the moment stands for (differs from its path under an @name)
  function actionView(ps, paneId, el, path, abs) {
    const args = psArgs(path), ns = psNs(path), view = args.view;
    abs = abs || ns;
    const own = psOwn(abs);
    const url = psUrl(abs), name = own.name, parentUrl = own.dir;
    const isDir = args.kind === 'dir';
    psChrome();
    const wrap = document.createElement('div'); wrap.className = 'ps-form-wrap';
    const form = document.createElement('div'); form.className = 'ps-form'; wrap.appendChild(form); el.appendChild(wrap);
    const head = document.createElement('div'); head.className = 'ps-form-head';
    const body = document.createElement('div'); body.className = 'ps-form-body';
    form.append(head, body);
    // the nameless grub ($) is named for the reader
    const shown = (p) => psUnnamed(p) ? p.replace(/\/\$$/, '/[unnamed]') : p;
    const h = (verb, p) => { head.textContent = ''; const v = document.createElement('div'); v.className = 'ps-form-verb'; v.textContent = verb; const d = document.createElement('div'); d.className = 'ps-form-path'; d.textContent = shown(p); d.title = shown(p); head.append(v, d); };
    const note = (t) => { const d = document.createElement('div'); d.className = 'ps-form-note'; d.textContent = t; body.appendChild(d); };
    const field = (label, value, ph) => { const l = document.createElement('label'); const s = document.createElement('span'); s.textContent = label; const i = document.createElement('input'); i.value = value || ''; i.placeholder = ph || ''; i.spellcheck = false; l.append(s, i); body.appendChild(l); return i; };
    const buttons = (ok, danger, run) => { const foot = document.createElement('div'); foot.className = 'ps-form-foot'; const c = document.createElement('button'); c.textContent = 'cancel'; c.addEventListener('click', () => ps.back(paneId)); const b = document.createElement('button'); b.className = danger ? 'danger' : 'go'; b.textContent = ok; b.addEventListener('click', async () => { b.disabled = true; const okd = await run(); b.disabled = false; if (okd) ps.back(paneId); }); foot.append(c, b); form.appendChild(foot); return b; };
    const onEnter = (inp, btn) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); else if (e.key === 'Escape') ps.back(paneId); });
    // the field the keyboard lands on, IF this pane is the one selected and
    // nothing else holds it: a form opening in another pane never steals
    // the keys from the pane you are in (psLanded is the one judge of that)
    const want = (x) => { x.setAttribute('data-focus', ''); psLanded(ps, el); };
    if (view === 'make') {
      // nothing at this path yet: make it. The name is the path's own; the
      // kind defaults from the spelling (a trailing slash is a folder).
      const dirSpelled = /\/$/.test(ns);
      const base = ns.replace(/\/$/, '').split('/').filter(Boolean).pop() || '';
      const parent = PREFIX + (ns.replace(/\/$/, '').replace(/\/[^/]*$/, '') || '');
      h('Not here', ns);
      note('Nothing at this path. Make it:');
      const kind = document.createElement('select'); ['file', 'folder', 'nexus', 'symlink'].forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = k; kind.appendChild(o); });
      kind.value = dirSpelled ? 'folder' : 'file';
      const kl = document.createElement('label'); const ks = document.createElement('span'); ks.textContent = 'kind'; kl.append(ks, kind); body.appendChild(kl);
      const extra = field('', '', '');
      const EXTRA = {
        file: { label: 'blot', ph: '/json, /txt, /hoon …' },
        folder: null,
        nexus: { label: 'neck', ph: '/git/repo' },
        symlink: { label: 'target', ph: '/path/to/target' },
      };
      const applyKind = () => { const x = EXTRA[kind.value]; const l = extra.parentElement; l.style.display = x ? '' : 'none'; if (x) { l.querySelector('span').textContent = x.label; extra.placeholder = x.ph; } };
      kind.addEventListener('change', applyKind); applyKind();
      const b = buttons('make', false, async () => {
        const x = extra.value.trim(), k = kind.value;
        if (k !== 'folder' && !x) { extra.focus(); return false; }
        const params = k === 'folder' ? { action: 'create-folder', foldername: base }
          : k === 'nexus' ? { action: 'create-nexus', foldername: base, neck: x }
          : k === 'symlink' ? { action: 'create-symlink', linkname: base, target: x }
          : { action: 'create-file', filename: base, blot: x };
        await psPost(parent, params);
        return false;                                                  // the pane stays: the watch re-renders it as what was made
      });
      onEnter(extra, b); want(kind.value === 'folder' ? b : extra);
    } else if (view === 'new') {
      h('New', ns);
      const kind = document.createElement('select'); ['file', 'folder', 'nexus', 'symlink'].forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = k; kind.appendChild(o); });
      const kl = document.createElement('label'); const ks = document.createElement('span'); ks.textContent = 'kind'; kl.append(ks, kind); body.appendChild(kl);
      const nm = field('name', '', 'name');
      // the second field is the kind's: a file's blot (optional), a nexus's
      // neck, a symlink's target; a folder has none
      const extra = field('', '', '');
      const EXTRA = {
        file: { label: 'blot (optional)', ph: '/json, /txt, /hoon … or leave empty for mime' },
        folder: null,
        nexus: { label: 'neck', ph: '/git/repo' },
        symlink: { label: 'target', ph: '/path/to/target' },
      };
      const applyKind = () => { const x = EXTRA[kind.value]; const l = extra.parentElement; l.style.display = x ? '' : 'none'; if (x) { l.querySelector('span').textContent = x.label; extra.placeholder = x.ph; } };
      kind.addEventListener('change', applyKind); applyKind();
      const b = buttons('create', false, () => {
        const n = nm.value.trim(); if (!n) return false; const x = extra.value.trim();
        const k = kind.value;
        if ((k === 'nexus' || k === 'symlink') && !x) { extra.focus(); return false; }
        const params = k === 'folder' ? { action: 'create-folder', foldername: n }
          : k === 'nexus' ? { action: 'create-nexus', foldername: n, neck: x }
          : k === 'symlink' ? { action: 'create-symlink', linkname: n, target: x }
          : { action: 'create-file', filename: n, ...(x ? { blot: x } : {}) };
        return psPost(url, params);
      });
      onEnter(nm, b); onEnter(extra, b); want(nm);
    } else if (view === 'term-new') {
      // a new dill session on hood's dojo; the pane becomes its terminal
      h('New terminal', ns);
      note('A new dojo session. The name is one word: letters, digits, dashes.');
      const nm = field('session', '', 'name');
      const b = buttons('open', false, async () => {
        const n = nm.value.trim();
        if (!/^[a-z][a-z0-9-]*$/.test(n)) { toast('a session name is lowercase letters, digits and dashes', true); nm.focus(); return false; }
        try {
          const r = await fetch(TERM, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: n, open: true }) });
          if (!r.ok) { let why = 'open failed (' + r.status + ')'; try { why = (await r.json()).error || why; } catch (_) {} throw new Error(why); }
        } catch (e) { toast('terminal: ' + (e && e.message || e), true); return false; }
        ps.openFrom(paneId, SESSIONS + n);
        return false;                                                  // the pane moved on to the session; nothing to go back to
      });
      onEnter(nm, b); want(nm);
    } else if (view === 'rename') {
      h('Rename', ns + (isDir ? '/' : ''));
      const nm = field('new name', name);
      const b = buttons('rename', false, () => { const n = nm.value.trim(); if (!n || n === name) return false; return psPost(parentUrl, isDir ? { action: 'rename-folder', foldername: name, newname: n } : { action: 'rename-grub', filename: name, newname: n }); });
      onEnter(nm, b); want(nm); if (document.activeElement === nm) { const dot = name.lastIndexOf('.'); nm.setSelectionRange(0, dot > 0 ? dot : name.length); }
    } else if (view === 'delete') {
      h('Delete', ns + (isDir ? '/' : ''));
      note(isDir ? 'The directory and everything in it will be removed. This cannot be undone.' : 'The file will be removed. This cannot be undone.');
      const b = buttons('delete', true, () => psPost(parentUrl, isDir ? { action: 'delete-folder', foldername: name } : { action: 'delete-grub', filename: name }));
      want(b);
    } else if (view === 'label' || view === 'keep') {
      // Labels are a SET, in their own stable row ABOVE the input. Only
      // the row ever redraws, never the field, so nothing moves while you
      // type. `keep` is the same editor: %firm carries tags, so a commit
      // can name itself in one write.
      const committing = view === 'keep';
      const cs = psArgs(path).case || '';
      h(committing ? 'Commit version' : 'Label', ns + (isDir ? '/' : ''));
      note(committing
        ? 'The version live now will be marked firm, so later writes do not delete it. ' +
          'Any labels below are set on it in the same write. ' +
          'This commits one version; it does not change the retention policy of the path.'
        : (cs ? 'Labels on version ' + cs + '.' : 'Labels on the version live now.'));
      const set = [];
      if (!committing) {
        (psArgs(path).tags || '').split(/\s+/).filter(Boolean)
          .forEach((t) => { if (!set.includes(t)) set.push(t); });
      }
      const wrapT = document.createElement('div'); wrapT.className = 'ps-tags';
      const rowT = document.createElement('div'); rowT.className = 'row';
      const none = document.createElement('div'); none.className = 'none';
      none.textContent = committing ? 'no labels — optional' : 'no labels';
      const inp = document.createElement('input');
      inp.className = 'add'; inp.placeholder = 'type a label, press enter';
      inp.spellcheck = false;
      // a <label> with no `for` activates its FIRST labelable descendant,
      // which is a tag's × button -- clicking the input pressed it
      inp.id = 'ps-tag-add';
      const warn = document.createElement('div'); warn.className = 'warn'; warn.hidden = true;
      wrapT.append(rowT, none, inp, warn);
      let flash = null;
      const drawRow = () => {
        rowT.textContent = '';
        none.hidden = !!set.length;
        rowT.hidden = !set.length;
        set.forEach((t, i) => {
          const c = document.createElement('span'); c.className = 'tag';
          if (t === flash) c.classList.add('dup');
          const n = document.createElement('span'); n.className = 'n'; n.textContent = t;
          const x = document.createElement('button'); x.type = 'button';
          x.textContent = '\u00d7'; x.title = 'remove ' + t;
          x.addEventListener('click', (e) => { e.preventDefault(); set.splice(i, 1); drawRow(); inp.focus(); });
          c.append(n, x); rowT.appendChild(c);
        });
      };
      const say = (m) => {
        warn.textContent = m || ''; warn.hidden = !m;
        if (m) setTimeout(() => { warn.hidden = true; flash = null; drawRow(); }, 1800);
      };
      const add = () => {
        const parts = inp.value.split(/[\s,]+/).filter(Boolean);
        const dup = parts.filter((t) => set.includes(t));
        let grew = false;
        parts.forEach((t) => { if (!set.includes(t)) { set.push(t); grew = true; } });
        inp.value = '';
        // a label already on the set is not an error worth stopping for,
        // but saying nothing looks like the keystroke was swallowed
        flash = dup.length ? dup[dup.length - 1] : null;
        if (grew || dup.length) drawRow();
        say(dup.length ? '\u201c' + dup.join('\u201d, \u201c') + '\u201d already added' : '');
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
        else if (e.key === 'Escape') ps.back(paneId);
      });
      const lab = document.createElement('label');
      lab.htmlFor = inp.id;
      const sp = document.createElement('span'); sp.textContent = 'labels';
      lab.append(sp, wrapT); body.appendChild(lab);
      drawRow();
      const b = buttons(committing ? 'commit it' : 'set labels', false, () => {
        add();                               // whatever is still typed counts
        return psPost(url, committing
          ? { action: 'keep-version', tags: set.join(' '), kind: isDir ? 'dir' : 'file' }
          : Object.assign({ action: 'tag-version', tags: set.join(' '),
                            kind: isDir ? 'dir' : 'file' }, cs ? { case: cs } : {}));
      });
      inp.focus();
    } else if (view === 'gain') {
      // the PATH's policy, not one version's
      h('Retention', ns + (isDir ? '/' : ''));
      note('Gain on: every write is kept and the history accumulates. ' +
           'Gain off: each write deletes the version it replaces, so only the present survives.' +
           (isDir ? ' On a directory this applies to everything beneath it.' : ''));
      // two states, so a segmented pair rather than a dropdown that hides
      // one behind the other. The consequence sits under the choice and
      // changes with it -- that sentence is the whole decision.
      let flag = '1';
      const WHY = {
        '1': 'Every write is firm and the versions accumulate. A cull leaves the record, so the path is still readable afterwards.',
        '0': 'Each write deletes the version it replaces, and a cull releases everything. Only the present survives.',
      };
      const seg = document.createElement('div');
      seg.className = 'ps-seg';
      const why = document.createElement('div');
      why.className = 'ps-seg-why';
      [['1', 'Keep history'], ['0', 'Do not keep']].forEach(([v, t], i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = t;
        if (i === 0) b.classList.add('on');
        b.addEventListener('click', () => {
          flag = v;
          [...seg.children].forEach((c) => c.classList.toggle('on', c === b));
          why.textContent = WHY[v];
        });
        seg.appendChild(b);
      });
      why.textContent = WHY['1'];
      body.append(seg, why);
      const b = buttons('set retention', false, () =>
        psPost(url, { action: 'set-gain', flag, kind: isDir ? 'dir' : 'file' }));
      b.focus();
    } else if (view === 'drop-version') {
      // the same shape as Delete: a page that says what goes and asks
      const cs = psArgs(path).case || '';
      h('Drop version', ns + (isDir ? '/' : ''));
      note('Version ' + cs + ' of this ' + (isDir ? 'directory' : 'grub') +
           ' will be deleted, and the object it names released. ' +
           'Nothing else in the history changes. This cannot be undone.');
      // not `back`: back is the version we just deleted. Land on the
      // NEAREST SURVIVING version instead -- older first, since that is
      // the direction you were reading, else newer, else the path itself.
      // Dropping one version should not throw you out of the past.
      const b = buttons('drop v' + cs, true, async () => {
        const okd = await psPost(url, { action: 'drop-version', case: cs, kind: isDir ? 'dir' : 'file' });
        if (!okd) return false;
        const bare = ns.replace(/\/+$/, '') || '/';
        let to = bare;
        try {
          const r = await fetch('/grubbery/api/born' + (bare === '/' ? '' : bare) +
                                (isDir ? '?fold=1' : ''), { cache: 'no-store' });
          const ms = r.ok ? await r.json() : [];
          const live = (Array.isArray(ms) ? ms : []).filter((m) => !m.tomb)
                         .map((m) => Number(m.ud)).sort((a, b) => b - a);
          const ref = Number(cs);
          const older = live.find((u) => u < ref);
          const newer = live.filter((u) => u > ref).pop();        // nearest above
          const pick = older != null ? older : newer;
          if (pick != null && pick !== live[0]) to = bare + '?case=' + pick;  // live[0] IS now
        } catch (_) {}
        ps.openFrom(paneId, to);
        return false;                       // we navigated; buttons must not also go back
      });
      b.focus();
    } else if (view === 'history') {
      h('History', ns + (isDir ? '/' : ''));
      historyView(ps, paneId, form, body, note, ns, url, isDir);
    } else if (view === 'run') {
      h('Run', ns + (isDir ? '/' : ''));
      runView(ps, paneId, form, body, note, url, isDir);
    } else if (view === 'weir') {
      h('Weir', ns);
      weirView(ps, paneId, el, form, body, ns, url);
    } else if (view === 'upload') {
      h('Upload', ns);
      uploadView(ps, paneId, form, body, url);
    }
  }
  // +historyView: a path's SURVIVING MOMENTS, as a rendering of the path.
  //
  //    History here is per-grub and per-directory, not global: there is no
  //    commit. Every write bumps every ancestor fold, and a fold's tree
  //    ject names each child's jobe, so a directory at a cass really is
  //    its whole subtree as it stood -- which is why this works for dirs
  //    as well as files, and why directories usually have the richer past.
  //
  //    DATE-LED on purpose. An app directory's casses run to five figures
  //    and are not contiguous, because every write anywhere beneath bumps
  //    them; "version 34976" tells a reader nothing and the date tells them
  //    everything. The number is still shown, small, because it is what the
  //    ?case= argument takes.
  //
  //    The list is SPARSE and that is normal: the past is mostly collected,
  //    and what survives is what was kept.
  function historyView(ps, paneId, form, body, note, ns, url, isDir) {
    const list = document.createElement('div');
    list.className = 'ps-files';
    list.style.display = 'none';
    body.appendChild(list);
    const foot = document.createElement('div'); foot.className = 'ps-form-foot';
    const back = document.createElement('button'); back.textContent = 'back';
    back.addEventListener('click', () => ps.back(paneId));
    foot.appendChild(back); form.appendChild(foot);

    const when = psWhen;

    fetch(url.replace('/api/peek', '/api/born').replace('/grubbery/ball', '/grubbery/api/born'), { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error('born ' + r.status)))
      .then((moments) => {
        if (!Array.isArray(moments) || !moments.length) { note('No history recorded for this path.'); return; }
        // newest first: the question is almost always "what was this before"
        const rows = moments.slice().sort((a, b) => (b.ud || 0) - (a.ud || 0));
        note(rows.length + (rows.length === 1 ? ' moment survives' : ' moments survive') + ' of this ' + (isDir ? 'directory' : 'grub') + '.');
        list.style.display = '';
        rows.forEach((mo, i) => {
          // an EMPTY version is one where the path held nothing: the one a
          // path opens with, and the one deleting it closes with. A real
          // version of the path with nothing to read, so it is shown and
          // not opened. That is what makes a deleted-and-remade path read
          // as one history with a gap in it.
          // a version always references content, so there is no "held
          // nothing" row: either it reads, or its object is missing.
          const broke = !!mo.broken;
          const row = document.createElement('div');
          row.className = 'ps-file ps-moment' + (mo.tomb ? ' gone' : '') + (broke ? ' broke' : '');
          const left = document.createElement('span');
          left.textContent = when(mo.da) + (i === 0 ? '  · now' : '');
          const mid = document.createElement('span');
          mid.className = 'size';
          const marks = [];
          if (i === 0 && mo.firm) marks.push('firm');
          if ((mo.tags || []).length) marks.push(mo.tags.join(' '));
          if (mo.tomb) marks.push('dropped');
          else if (broke) marks.push('broken');
          mid.textContent = marks.join(' · ');
          const ver = document.createElement('span');
          ver.className = 'size';
          ver.textContent = 'v' + mo.ud;
          row.append(left, mid, ver);
          row.title = mo.tomb ? 'this version was dropped'
                    : broke ? 'this version names an object the silo does not have — open it to drop it'
                    : 'open this version';
          // the row is the only thing on it, so the row takes the click. An
          // action view has no `route` -- it navigates the pane itself, the
          // way term-new does
          row.addEventListener('click', () => {
            ps.openFrom(paneId, ns + (isDir ? '/' : '') + '?case=' + mo.ud);
          });
          list.appendChild(row);
        });
      })
      .catch((e) => note('could not read the history: ' + ((e && e.message) || e)));
  }
  // +runView: a grub's run state as a rendering of its path (?view=run).
  //
  //    The crash used to be a `showBoom` modal over whatever pane you were
  //    in; this is the same content as an action view, so it opens where
  //    links open, sits in history and `back` returns -- the rule the rest
  //    of the actions already follow.
  //
  //    The tang comes from ?info=1, which carries `bang` for a grub and
  //    `boom` for one that failed to convert. A directory has no tang of
  //    its own: its `bang` only says something below is banged, so it says
  //    that and sends you down rather than pretending to show a crash.
  function runView(ps, paneId, form, body, note, url, isDir) {
    if (isDir) {
      note('Something below this directory is banged. Open it and follow the Run column down to the grub that holds the crash.');
      return;
    }
    const pre = document.createElement('pre');
    pre.className = 'ps-tang';
    pre.textContent = 'reading…';
    body.appendChild(pre);
    const foot = document.createElement('div'); foot.className = 'ps-form-foot';
    const back = document.createElement('button'); back.textContent = 'back';
    back.addEventListener('click', () => ps.back(paneId));
    foot.appendChild(back); form.appendChild(foot);
    fetch(url + '?info=1', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error('info ' + r.status)))
      .then((d) => {
        const text = d.boom || d.bang;
        if (!text) { pre.remove(); note('Not banged. This grub has no crash to show.'); return; }
        pre.textContent = text;
      })
      .catch((e) => { pre.textContent = 'could not read the crash: ' + ((e && e.message) || e); });
  }
  // upload as a rendering of its dir: drop files or a folder onto the card, or
  // pick them; see the list (relative paths kept for a folder); one request
  // with a progress bar; done steps back. The stream shows the new files.
  function uploadView(ps, paneId, form, body, url) {
    let files = [];
    const drop = document.createElement('div'); drop.className = 'ps-drop'; const dropText = document.createElement('span'); dropText.textContent = 'drop files or a folder here'; drop.appendChild(dropText);
    const acts = document.createElement('div'); acts.className = 'ps-drop-acts';
    const pickBtn = (t, dir) => { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', () => pickFiles(dir, (fs) => add(fs))); return b; };
    acts.append(pickBtn('choose files', false), pickBtn('choose folder', true)); drop.appendChild(acts);
    const list = document.createElement('div'); list.className = 'ps-files'; list.style.display = 'none';
    const prog = document.createElement('div'); prog.className = 'ps-prog'; prog.style.display = 'none'; const bar = document.createElement('div'); prog.appendChild(bar);
    const note = document.createElement('div'); note.className = 'ps-form-note'; note.style.display = 'none';
    body.append(drop, list, prog, note);
    const fmt = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
    const nameOf = (f) => f.__path || f.webkitRelativePath || f.name;
    const draw = () => {
      list.textContent = ''; list.style.display = files.length ? '' : 'none';
      files.forEach((f, i) => { const row = document.createElement('div'); row.className = 'ps-file'; const n = document.createElement('span'); n.textContent = nameOf(f); const s = document.createElement('span'); s.className = 'size'; s.textContent = fmt(f.size); const x = document.createElement('button'); x.textContent = '×'; x.title = 'remove'; x.addEventListener('click', () => { files.splice(i, 1); draw(); }); row.append(n, s, x); list.appendChild(row); });
      go.disabled = !files.length; go.textContent = files.length ? 'upload ' + files.length + (files.length === 1 ? ' file' : ' files') : 'upload';
    };
    const add = (fs) => { files = files.concat(fs); draw(); };
    // drag and drop: files, or a dropped directory walked through the entry api
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', async (e) => {
      const out = [];
      const walk = (entry, prefix) => new Promise((res) => {
        if (entry.isFile) entry.file((f) => { f.__path = prefix + f.name; out.push(f); res(); }, res);
        else if (entry.isDirectory) { const rd = entry.createReader(); const all = []; const next = () => rd.readEntries(async (es) => { if (!es.length) { for (const s of all) await walk(s, prefix + entry.name + '/'); res(); } else { all.push(...es); next(); } }, res); next(); }
        else res();
      });
      const items = [...(e.dataTransfer.items || [])];
      const entries = items.map((it) => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
      if (entries.length) { for (const en of entries) await walk(en, ''); }
      else out.push(...e.dataTransfer.files);
      add(out);
    });
    const foot = document.createElement('div'); foot.className = 'ps-form-foot';
    const cancel = document.createElement('button'); cancel.textContent = 'cancel'; cancel.addEventListener('click', () => ps.back(paneId));
    const go = document.createElement('button'); go.className = 'go'; go.disabled = true; go.textContent = 'upload';
    go.addEventListener('click', () => {
      const fd = new FormData(); for (const f of files) fd.append('file', f, nameOf(f));
      const xhr = new XMLHttpRequest(); xhr.open('POST', url);
      prog.style.display = ''; note.style.display = ''; note.textContent = 'uploading…'; go.disabled = true; cancel.disabled = true;
      xhr.upload.addEventListener('progress', (ev) => { if (ev.lengthComputable) bar.style.width = Math.round(ev.loaded / ev.total * 100) + '%'; });
      xhr.addEventListener('load', () => { cancel.disabled = false; if (xhr.status >= 400) { note.textContent = 'upload failed: ' + (xhr.responseText || xhr.status); go.disabled = false; return; } bar.style.width = '100%'; toast('uploaded ' + files.length + ' ✓'); ps.back(paneId); });
      xhr.addEventListener('error', () => { note.textContent = 'upload failed'; go.disabled = false; cancel.disabled = false; });
      xhr.send(fd);
    });
    foot.append(cancel, go); form.appendChild(foot);
    draw();
  }
  // the weir editor as a rendering of its dir: roads by category, add/remove,
  // restrict/clear. Follows the dir (fold) so an edit redraws from the ship.
  function weirView(ps, paneId, el, form, body, ns, url) {
    let weir = null;
    let foot = null;
    const draw = () => {
      body.textContent = ''; if (foot) { foot.remove(); foot = null; }
      foot = document.createElement('div'); foot.className = 'ps-form-foot';
      const btn = (t, cls, run) => { const b = document.createElement('button'); if (cls) b.className = cls; b.textContent = t; b.addEventListener('click', run); return b; };
      if (!weir) {
        const p = document.createElement('div'); p.className = 'ps-form-note'; p.textContent = 'Unrestricted: this directory has no weir. Restricting it starts fully closed; open it road by road.'; body.appendChild(p);
        foot.append(btn('done', null, () => ps.back(paneId)), btn('restrict this directory', 'danger', () => psPost(url, { action: 'make-weir' })));
        form.appendChild(foot);
        return;
      }
      for (const cat of ['write', 'poke', 'read']) {
        const row = document.createElement('div'); row.className = 'ps-weir-cat';
        const k = document.createElement('span'); k.className = 'ps-weir-k'; k.textContent = cat; row.appendChild(k);
        const rs = document.createElement('div'); rs.className = 'ps-weir-roads';
        for (const rd of (weir[cat] || [])) { const s = document.createElement('span'); s.className = 'ps-weir-road'; s.title = rd; const t = document.createElement('span'); t.textContent = rd; s.appendChild(t); const x = document.createElement('button'); x.textContent = '×'; x.title = 'remove road'; x.addEventListener('click', () => psPost(url, { action: 'del-weir-road', category: cat, 'road-path': rd })); s.appendChild(x); rs.appendChild(s); }
        const inp = document.createElement('input'); inp.placeholder = 'add /path or /path/'; inp.spellcheck = false;
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && inp.value.trim()) { psPost(url, { action: 'add-weir-road', category: cat, 'road-path': inp.value.trim() }); inp.value = ''; } });
        rs.appendChild(inp); row.appendChild(rs); body.appendChild(row);
      }
      foot.append(btn('clear weir', 'ghost-danger', () => psPost(url, { action: 'clear-weir' })), btn('done', 'go', () => ps.back(paneId)));
      form.appendChild(foot);
    };
    const load = () => fetch(url + '?list=1', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((d) => { if (!el.isConnected) return; weir = (d && d.weir) || null; draw(); }).catch(() => {});
    load();
    el._fv = { destroy() {}, onUpdate() { load(); } };
    paneLive(ps, el, [{ road: ns === '/' ? '/' : ns.replace(/\/$/, '') + '/', fold: true }]);
  }
  // re-read a layout file and reapply it to the pane showing it (a refresh
  // on a layout pane, or a followed source that changed)
  // a layout's source is the MOMENT it was opened as (path + ?args), so a
  // restored pane keeps ?follow=1
  function psReloadLayout(ps, paneId, src) {
    psResolve(psNs(src)).then((abs) => fetch(psUrl(abs), { cache: 'no-store' })).then((r) => r.ok ? r.json() : Promise.reject(r.status))
      .then((spec) => { if (ps.srcOf(paneId) === src) ps.reapplyLayout(paneId, spec, src); })
      .catch((e) => ps.hint('could not re-read the layout: ' + e));
  }
  // a hint that goes away on its own, and that a click can dismiss early
  let hintGone = null;
  function saidFor(msg, ms) {
    clearTimeout(hintGone);
    ps.hint(msg);
    hintGone = setTimeout(() => ps.hint(''), ms);
  }

  // follow a layout pane's source for as long as the pane shows it. By
  // default a shown layout is the user's (their resizes, folds and tabs): a
  // change to the file only says so in the hint, and ↻ or ⌃B R re-applies
  // it. `?follow=1` on the moment re-applies on every change, live leaves
  // kept where their address and moment match. Called when a pane lands on
  // a layout, and again for every layout pane a restored workspace holds.
  function psFollowLayout(ps, paneId, src) {
    const ns = psNs(src), follow = psArgs(src).follow === '1';
    psResolve(ns).then((abs) => {
      const un = live([{ road: abs }], (ev) => {
        if (ps.srcOf(paneId) !== src) { un(); return; }                 // the pane moved on: this follow is done
        // gmux's hint() takes no duration, and #flashHint only sets a
        // clear-timer when given one -- so a hint raised this way stays up
        // for good, and .ps-hint is pointer-events:none so it cannot be
        // clicked away either. Say it, then take it back.
        if (ev.kind === 'del') { un(); saidFor('layout source deleted: ' + ns, 6000); return; }
        if (follow) psReloadLayout(ps, paneId, src);
        else saidFor('layout source changed · ↻ or ⌃B R to re-apply · ' + ns, 8000);
      }, null);
    }).catch(() => {});
  }
  // ---- frame: a page on this ship inside a pane ----
  // A moment is a namespace path, or a URL this ship serves spelled
  // `url:/grubbery/forge`: the host tells them apart by spelling and frames
  // the second. ?view=frame on a path frames the thing itself as the ship
  // serves it (an html grub as a page); an app answers {view: 'frame',
  // args: {url}} for a path it wants looked at that way. Only a path on
  // this ship: a url carrying a scheme or a host is refused. The page
  // inside keeps its own history and liveness; the pane's follows never
  // reach it.
  const psIsUrl = (p) => typeof p === 'string' && p.startsWith('url:');
  // ---- a moment on ANOTHER SHIP -------------------------------------------
  //
  // urb://~ship/path, the spelling lattice publishes under. Every other
  // moment in this file addresses the local namespace and is framed at a
  // route; this one has no route, because the thing it names is not here.
  // So it is answered in place, by the one endpoint that can reach across
  // ames (/grubbery/explorer/far, see +handle-far).
  //
  // The trailing slash is the kind, as everywhere else: urb://~ship/a/b/ is
  // the directory and urb://~ship/a/b is the file in it.
  const PS_FAR = /^urb:\/\/(~[a-z][a-z-]*)(\/.*)?$/;
  const psIsFar = (p) => typeof p === 'string' && PS_FAR.test(p.trim());
  const psFarParse = (p) => {
    const m = PS_FAR.exec(String(p).trim());
    if (!m) return null;
    const rest = m[2] || '/';
    if (rest.endsWith('/')) return { ship: m[1], path: rest.replace(/\/+$/, '') || '/', name: null };
    const cut = rest.lastIndexOf('/');
    return { ship: m[1], path: rest.slice(0, cut) || '/', name: rest.slice(cut + 1) };
  };
  const psFarUrl = (far) => {
    const q = new URLSearchParams({ ship: far.ship, path: far.path });
    if (far.name) q.set('name', far.name);
    return '/grubbery/explorer/far?' + q.toString();
  };
  // ---- frame pool: frames live here, never inside a pane ----
  //
  // A frame is destroyed and reloaded when its PARENT changes, and gmux moves
  // a pane's content element on split, on move and on tab (gmux.js:1331, :979)
  // -- so a frame kept inside the pane is torn down by the very operations the
  // workspace exists for, losing its scroll, its state and its connections.
  //
  // Frames live in one container instead, made once per host and never
  // reparented, holding one absolutely positioned box per framed pane. The
  // pane keeps its content element as an empty SLOT, and that is what gmux
  // goes on moving; the box is placed over wherever the slot landed. Resizing
  // and transforming a frame do not reload it, so the whole layout becomes
  // numbers changing.
  //
  // Rects are read every animation frame rather than on notification. A pane
  // moves for reasons no observer reports -- a css transition, a nautilus room
  // scale, an ancestor scrolling -- and a missed move strands a frame
  // somewhere wrong. Reading is cheap; the write happens only when the rect
  // actually changed.
  //
  // A slot out of the document is a pane whose tab is hidden (gmux stashes the
  // element), so the box hides and keeps its frame alive rather than dropping
  // it. Only +drop, from the pane's own teardown, destroys one.
  const psFrames = (() => {
    const RING = 2;                       // .ps-pane.ps-active::after, gmux.js:77
    const pools = new Map();                                                  // host → pool element
    const live = [];
    let raf = 0;
    const tick = () => {
      raf = 0;
      if (!live.length) return;
      for (const e of live) {
        if (!e.slot.isConnected) {
          if (e.shown) { e.shown = false; e.box.style.display = 'none'; }
          continue;
        }
        const base = e.pool.getBoundingClientRect(), r = e.slot.getBoundingClientRect();
        // RING px of the pane is left to the pane. The active pane's ring is
        // drawn by .ps-pane::after, and a nested pane's body isolates
        // (gmux.js:70), so that ring is trapped in a stacking context the
        // pool can never be under -- no z-index here can put it on top. The
        // frame gives the edge back instead: it stops short of the pane's
        // outermost pixels, so the ring has somewhere to show. The gutter is
        // the pane's own ground when nothing is focused, so it costs nothing
        // to look at.
        const x = Math.round(r.left - base.left) + RING, y = Math.round(r.top - base.top) + RING;
        const w = Math.max(0, Math.round(r.width) - RING * 2), h = Math.max(0, Math.round(r.height) - RING * 2);
        if (!e.shown) { e.shown = true; e.box.style.display = ''; e.x = e.y = e.w = e.h = NaN; }
        if (x !== e.x || y !== e.y) { e.x = x; e.y = y; e.box.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
        if (w !== e.w || h !== e.h) { e.w = w; e.h = h; e.box.style.width = w + 'px'; e.box.style.height = h + 'px'; }
      }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && live.length) raf = requestAnimationFrame(tick); };
    return {
      box(given, slot) {
        // a pool only works where it is IN the document. The phone client
        // hands paneContent a host that is a bare element carrying methods
        // and is never appended (see +mobileWorkspace), so a pool parented
        // to it would hold every frame somewhere nothing is drawn -- heads
        // with no content under them. The body is always in the document.
        const host = (given && given.isConnected) ? given : document.body;
        let pool = pools.get(host);
        if (!pool) {
          pool = document.createElement('div');
          pool.className = 'ps-frame-pool';
          // z-index 3 puts the frames over a pane's content (z-index auto)
          // and under the chrome that has to sit on top of them: the active
          // pane's ring is 4 (gmux.js:73), the mark and select boxes 19 and
          // 20, the menus 30 and 31. Left at auto the frames covered the
          // ring on every side but the bar, so a focused framed pane looked
          // half-outlined.
          pool.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:3';
          if (!host.style.position) host.style.position = 'relative';
          host.appendChild(pool);
          pools.set(host, pool);
        }
        const box = document.createElement('div');
        box.style.cssText = 'position:absolute;top:0;left:0;pointer-events:auto;overflow:hidden';
        pool.appendChild(box);
        live.push({ slot, box, pool, shown: true, x: NaN, y: NaN, w: NaN, h: NaN });
        wake();
        return box;
      },
      drop(box) {
        const i = live.findIndex((e) => e.box === box);
        if (i >= 0) live.splice(i, 1);
        box.remove();
      },
    };
  })();
  function frameSrc(moment, args) {
    const u = psIsUrl(moment) ? moment.slice(4)
      : (typeof args.url === 'string' && args.url) ? args.url
      : psUrl(psNs(moment)) + '?raw=1';
    return (u.startsWith('/') && !u.startsWith('//')) ? u : null;
  }
  function frameMount(root, opts) {
    root.innerHTML = '';
    const moment = String(opts.url || '');
    const args = (opts.args && typeof opts.args === 'object') ? opts.args : {};
    const src = frameSrc(moment, args);
    if (!src) { psWaitFail(root, 'frame refused: only a path on this ship (url:/…) can be framed', moment); return { destroy() { root.innerHTML = ''; } }; }
    // the frame goes in the pool and the pane keeps `root` as its empty slot,
    // so gmux can move the pane without the frame noticing. opts.ps is the
    // gmux host; root is not in the document yet, so it cannot be found from
    // there. Without a host (a bare ?view=frame mount) the pool rides the
    // body, which is still never reparented.
    // the pool belongs to the HOST: a pool on the body is a sibling of the
    // workspace rather than part of it, so the panes paint over it and the
    // frames vanish -- invisibly, for as long as the pane backdrop happens
    // to be translucent enough to see them through. root is not in the
    // document yet, so the host cannot be found from it and the caller has
    // to say. Say so loudly when it does not.
    if (!opts.ps) console.warn('[frame] no host given; pooling on <body>, panes will paint over it:', src);
    const box = psFrames.box((opts.ps && opts.ps.poolHost) || opts.ps || document.body, root);
    const f = document.createElement('iframe');
    // a pane page is ours and belongs to the room: it is dressed in the
    // room's colours and left transparent, so a wallpaper the rest of the
    // room shows through is not blocked by one opaque rectangle. Any
    // other page is somebody else's and gets the stock white.
    const ours = src.startsWith(PANE_PAGE + '/');
    // what the page inside is following through us, so a frame that goes
    // away does not leave the host following roads for nobody
    const follows = [];
    // What the page in the frame cannot do for itself.
    //
    // A dir can declare that it opens AS A LAYOUT, and a layout is an
    // arrangement of panes -- an operation on the pane tree, which belongs
    // to the host, not to the one pane being replaced. The page's own stub
    // can only say so and stop, which left the pane spinning on "opening
    // layout" forever: it had asked the only host it could reach, itself.
    //
    // On the ELEMENT, not on the content window, and before src is set. A
    // child reaches its own frame element synchronously (window.frameElement,
    // same origin), so this is already there the moment the page's script
    // runs -- where hanging it on the loaded window raced the page and lost
    // whenever a subresource was slower than the layout, which on a busy
    // ship is most of the time.
    //
    // Opening is here for the same reason. A layout routes what a pane opens
    // -- clanker's sidebar says {open:{to:'#content'}} -- and that routing is
    // the HOST's: it knows the other panes. A page that opened into itself
    // instead would swallow every click the sidebar made.
    if (ours && opts.ps && opts.paneId) {
      f._psHost = {
        becomeLayout: (spec, from) => opts.ps.replaceWithLayout(opts.paneId, spec, from),
        openFrom: (m, name) => opts.ps.openFrom(opts.paneId, m, name),
        closeFrom: (m) => opts.ps.closeFrom(opts.paneId, m),
        //  a moment that turned out to be a directory is spelled with its
        //  slash from then on, and THEN ON means the pane, which the host
        //  keeps. Respelled only inside the frame, the correction died with
        //  the document: every later render started from the unspelt moment
        //  again and resolved the pane's links from one level too high.
        respell: (m) => opts.ps.respell(opts.paneId, m),
        //  ONE STREAM FOR THE WORKSPACE.
        //
        //  +live holds a connection open for as long as anything follows a
        //  road, and it is one per DOCUMENT -- so once every pane became a
        //  document, every pane held a connection of its own. A browser
        //  allows six to an origin over http/1.1 and localhost has no h2 to
        //  lift that, so the sixth pane took the last socket and everything
        //  afterwards -- a new pane page, a listing, the explorer's own
        //  script -- queued behind streams that never end. That is why a
        //  fresh tab was quick and the one you had been working in was not.
        //
        //  So a framed page follows through here instead: the host's one
        //  stream carries the whole workspace, as it did when the workspace
        //  was one document.
        follow: (roads, sink) => {
          const off = live(roads, (ev) => { try { sink(ev); } catch (_) {} }, () => {}, null);
          follows.push(off);
          return () => { const i = follows.indexOf(off); if (i >= 0) follows.splice(i, 1); off(); };
        },
      };
    }
    f.src = src; f.title = src; f.referrerPolicy = 'same-origin';
    // Dress it the moment there is something to dress, not on `load`.
    //
    // `load` waits for every subresource, and a pane page's scripts are the
    // whole explorer -- seconds, on a ship with a queue. All that time the
    // frame paints its OWN ground at full strength (pane.html's fallback,
    // which is what a bare tab wants), so a translucent veil over it showed
    // an opaque pane and the room's opacity looked ignored for exactly as
    // long as the wait lasted. The document exists long before its scripts
    // do; this catches it then, and the load handler dresses again anyway.
    const dressEarly = () => {
      let n = 0;
      const tick = () => {
        let d = null;
        try { d = f.contentDocument; } catch (_) { return; }              // not ours: nothing to dress
        // A frame starts life on about:blank -- which already HAS a body,
        // so waiting for a body alone dressed the blank one, stopped, and
        // left the real document to arrive undressed and paint its own
        // ground at full strength for the whole load. Wait for the document
        // this frame was pointed at.
        const arrived = d && d.URL && d.URL !== 'about:blank';
        if (arrived && d.body) { dress(); return; }
        if (++n < 600) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (ours) dressEarly();
    // Clear until there is something to show. A page that is not ours gets
    // the stock white -- it was not written to be seen through -- but only
    // once it is THERE: painted from the start, that white is what showed
    // through the veil for the whole wait, so a loading pane was a white
    // rectangle whatever the room's opacity said.
    f.style.cssText = 'display:block;width:100%;height:100%;border:0;background:transparent';
    if (!ours) f.addEventListener('load', () => { f.style.background = 'var(--ws-ground, #fff)'; }, { once: true });
    if (ours) f.setAttribute('allowtransparency', 'true');
    box.appendChild(f);
    // A frame was the one pane that showed NOTHING while it worked: a blank
    // white rectangle reads as a dead pane rather than a busy one, and it is
    // worst on goTo, where back or forward repoints the frame and the old
    // page sits there and then empties with no signal. A veil over the
    // frame, not psWait, which would replace the frame it is waiting for.
    //
    // DELAYED, so a local page that paints at once never flashes a ring;
    // and CAPPED, because `load` does not always arrive -- past the cap
    // whatever the frame has drawn beats a ring that spins forever.
    let veil = null, soon = null, cap = null;
    const unveil = () => {
      clearTimeout(soon); clearTimeout(cap); soon = null; cap = null;
      if (veil) { veil.remove(); veil = null; }
    };
    //  What a pane is waiting FOR, as a reader would say it: the moment.
    //  A pane page's address is this workspace's own plumbing -- the
    //  /grubbery/explorer/p route and the psmom/psroot/psmode it carries are
    //  how the pane is rendered, not what is being opened.
    const unplumb = (u) => {
      let m = u.startsWith(PANE_PAGE + '/') ? (u.slice(PANE_PAGE.length) || '/') : u;
      const cut = m.indexOf('?');
      if (cut < 0) return m;
      const keep = [];
      for (const kv of m.slice(cut + 1).split('&')) {
        const k = decodeURIComponent((kv.split('=')[0] || ''));
        if (kv && k !== 'psmode' && k !== 'psmom' && k !== 'psroot' && k !== 'chrome') keep.push(kv);
      }
      return m.slice(0, cut) + (keep.length ? '?' + keep.join('&') : '');
    };
    const veiling = (u, says) => {
      const said = says || unplumb(u);
      unveil();
      soon = setTimeout(() => {
        psChrome();                                                           // .ps-wait rides with the workspace chrome
        veil = document.createElement('div');
        veil.className = 'ps-wait veil';
        //  the ground is the stylesheet's, so the room's theme and its
        //  opacity reach a waiting frame the same as a live one
        veil.style.cssText = 'position:absolute;inset:0';
        const ring = document.createElement('div'); ring.className = 'ps-wait-ring';
        const t = document.createElement('div'); t.className = 'ps-wait-text'; t.textContent = 'loading';
        const b = document.createElement('div'); b.className = 'ps-wait-sub'; b.textContent = said; b.title = said;
        veil.append(ring, t, b);
        box.appendChild(veil);                                                // in the box, not the pane: the frame paints above the pane
      }, 300);
      cap = setTimeout(unveil, 15000);
    };
    root.style.position = 'relative';
    veiling(src, opts.says);
    // Links inside the page, by kind. A link to this ship navigates the
    // frame, and the pane's moment follows it (`url:` + where it went, as
    // history, so back works). A link the page marks for a new tab
    // (target=_blank) to this ship is a moment the pane OPENS, routed by
    // its layout like any link. A link off the ship goes to the browser's
    // own new tab: nothing off the ship inside the workspace.
    let shown = src;                                                        // where the frame is, as the pane knows it
    const wire = (doc) => {
      if (!doc || doc._psWired) return; doc._psWired = true;
      doc.addEventListener('click', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
        let u; try { u = new URL(a.getAttribute('href'), doc.location.href); } catch (_) { return; }
        if (u.origin !== location.origin) { e.preventDefault(); window.open(u.href, '_blank', 'noopener'); return; }
        if (a.target !== '_blank') return;                                   // in the frame, the page's own way
        e.preventDefault();
        const m = 'url:' + u.pathname + u.search, name = (a.textContent || '').trim().slice(0, 40) || undefined;
        if (opts.open) opts.open(m, { name }); else if (opts.ps && opts.paneId) opts.ps.openFrom(opts.paneId, m, name);
      }, true);
    };
    // the room's look, carried across the document boundary. A framed
    // pane has a document of its own, so it inherits none of the
    // workspace's custom properties and would render opaque over a
    // wallpaper the rest of the room shows through. Written on load and
    // same-origin only, so a page that is not ours is left alone; the
    // page's own fallbacks are what a bare tab gets.
    const dress = () => {
      if (!ours) return;
      let d = null;
      try { d = f.contentDocument; } catch (_) { return; }
      if (!d || !d.documentElement) return;
      // the room, as this pane sees it. Not the document element: nautilus
      // writes --ws-pane and the rest onto the ROOM (app.js:709), and the
      // stylesheet's :root carries only the defaults -- so reading the
      // document gave every pane the default opacity whatever the room's
      // sliders said. The phone client has no gmux-host over its tiles (its
      // one is a hidden model parked on the body, outside the room), which
      // is where that showed: the pane itself is in the room and inherits
      // from it, and is what +dressWatch below already walks up from.
      const from = getComputedStyle(root.closest('gmux-host')
        || (root.isConnected ? root : document.documentElement));
      // every --ws- the room actually defines, read off the room rather
      // than from a list kept in step by hand. A room names more of them
      // than any one view reads, and a name missed is a pane quietly
      // ignoring a setting the rest of the room obeys. WS_VARS is the
      // fallback for where custom properties do not enumerate.
      const names = [];
      // --cm- as well as --ws-: the editor's tokens are the room's too. A
      // highlighter is the one thing in a pane that is nearly all colour,
      // and left behind it rendered a light page inside a dark room.
      try {
        for (const k of from) {
          const was = String(k);
          if (was.indexOf('--ws-') === 0 || was.indexOf('--cm-') === 0) names.push(was);
        }
      } catch (_) {}
      for (const k of (names.length ? names : WS_VARS)) {
        const v = from.getPropertyValue(k);
        if (v) d.documentElement.style.setProperty(k, v.trim());
      }
      // the pane's backdrop, which in the workspace comes from the pane
      // body behind the content. A frame covers that, so it carries the
      // same ground itself and a wallpaper shows through exactly as far
      // as it does in every other pane.
      //
      // --ws-pane, which is how much of the room shows through a PANE
      // (nautilus style.css:1802 mixes the pane body the same way). Not
      // --ws-surface, which is the explorer's own surface setting and
      // left a converted pane ignoring the room's opacity entirely.
      if (d.body) {
        d.body.style.background =
          'color-mix(in srgb, var(--ws-ground) calc(var(--ws-pane, 1) * 100%), transparent)';
      }
    };
    // the room's look is not fixed: nautilus writes --ws-pane and the rest
    // onto the room as you move its sliders, and a frame that copied them
    // once keeps whatever they were when it mounted -- so a pane turned
    // fully transparent stays as opaque as it loaded. Watch the style of
    // everything between the frame and the document and dress again when
    // any of it moves. Dressing is a handful of setProperty calls, so
    // doing it again is cheaper than deciding whether it was needed.
    let dressWatch = null;
    const watchRoom = () => {
      if (!ours || dressWatch) return;
      dressWatch = new MutationObserver(() => dress());
      for (let n = root.closest('gmux-host') || root; n; n = n.parentElement) {
        dressWatch.observe(n, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
      }
    };
    // the workspace's keys. gmux listens on the host element and on window
    // (gmux.js:442-443), both in the OUTER document, so a prefix pressed
    // while a framed pane has focus reaches neither and ⌃b stops steering
    // the panes. Hand every keydown out to the host; the frame keeps the
    // event too (nothing is prevented here), so typing still types, and
    // gmux ignores what it has no binding for.
    const relayKeys = () => {
      if (!ours) return;
      let d = null;
      try { d = f.contentDocument; } catch (_) { return; }
      if (!d || d._psKeyRelay) return;
      d._psKeyRelay = true;
      // clicking a pane is what makes it the active one (gmux.js:503, a
      // mousedown on the pane calls focusPane) -- and a click inside a
      // frame is not a mousedown out here, so the workspace went on
      // thinking the last pane it saw clicked was still the one. Keys
      // then acted on that pane: ⌃b arrows looked right because they move
      // relative to it, ⌃b w closed somebody else's tab.
      const mine = () => {
        try { if (opts.ps && opts.paneId && opts.ps.focusPane) opts.ps.focusPane(opts.paneId); } catch (_) {}
      };
      d.addEventListener('pointerdown', mine, true);
      d.addEventListener('focusin', mine, true);
      d.addEventListener('keydown', (e) => {
        const host = root.closest('gmux-host');
        if (!host) return;
        host.dispatchEvent(new KeyboardEvent('keydown', {
          key: e.key, code: e.code, location: e.location,
          ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey,
          bubbles: true, cancelable: true,
        }));
      }, true);
    };
    f.addEventListener('load', () => {
      unveil();
      dress();
      watchRoom();
      relayKeys();
      let here; try { here = f.contentWindow.location.pathname + f.contentWindow.location.search; wire(f.contentDocument); } catch (_) { return; }
      if (here === shown) return;
      shown = here;
      if (opts.ps && opts.paneId) opts.ps.navigate(opts.paneId, 'url:' + here);   // the pane follows the frame; updateContent keeps this element
    });
    return {
      destroy() {
        unveil();
        while (follows.length) { try { follows.pop()(); } catch (_) {} }
        if (dressWatch) { dressWatch.disconnect(); dressWatch = null; }
        psFrames.drop(box);
      },
      // the roads this pane follows moved. A page of ours is told, and
      // updates in place; anything else is somebody's own page and is
      // left alone. Note what this is NOT: a reload. +paneLive falls back
      // to refreshing the whole pane when a rendering has no onUpdate,
      // and for a frame that would tear down the document the pool
      // exists to keep.
      onUpdate(ev) {
        if (!ours) return;
        try {
          const w = f.contentWindow;
          if (w && w.__psPane && typeof w.__psPane.update === 'function') w.__psPane.update(ev);
        } catch (_) {}
      },
      // the pane moved (back, forward, a typed url:): point the frame there,
      // unless it is already there because it moved itself
      goTo(u) { if (u === shown) return; shown = u; veiling(u); f.src = u; },
    };
  }
  // ---- primes: what a restore fetched up front, by url ----
  // A session's spec names every moment on screen before any pane mounts,
  // so the distinct files are fetched once, here, and every pane on one of
  // them mounts from memory, however late it renders. An entry lives ten
  // seconds: a pane that renders later than that fetches afresh.
  const PRIMES = new Map();
  function primeFor(url) { const p = PRIMES.get(url); if (!p) return null; if (Date.now() - p.at > 10000) { PRIMES.delete(url); return null; } return p.snap; }
  // Directories warm separately. A file's prime is handed to the viewer as
  // opts.prime; a listing has no such slot -- the pane fetches it itself --
  // so the warm answer is kept here and that one fetch looks here first.
  // Same ten seconds: a pane that renders later reads afresh.
  const DIRS = new Map();
  function dirFor(key) { const p = DIRS.get(key); if (!p) return null; if (Date.now() - p.at > 10000) { DIRS.delete(key); return null; } return p.data; }
  function prefetchSpec(spec) {
    const urls = new Set();
    const dirs = new Set();
    const pane = (p) => { if (!p || !Array.isArray(p.tabs)) return; for (const t of p.tabs) { const e = t && Array.isArray(t.entries) ? t.entries[t.cursor] : null; if (e) entry(e); } };
    const entry = (e) => {
      if (e.div) { pane(e.div.a); pane(e.div.b); return; }
      if (e.pane) { pane(e.pane); return; }
      if (typeof e.path !== 'string' || psIsUrl(e.path)) return;
      const ns = psNs(e.path), a = psArgs(e.path);
      if (psSym(ns) || a.asof || a.case) return;   // a symbolic head, a past version: the pane does those itself
      if (ns.endsWith('/')) { dirs.add(psUrl(ns) + '?list=1'); return; }
      urls.add(psUrl(ns));
    };
    pane(spec);
    // one already warm and still live needs no second fetch: a host that
    // warmed this spec before the walk has done this work already
    const wantDirs = [...dirs].filter((k) => !dirFor(k));
    const jobs = wantDirs.map((k) =>
      fetch(k, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d && Array.isArray(d.children)) DIRS.set(k, { data: d, at: Date.now() }); })
        .catch(() => {}));
    if (urls.size && window.FileView && window.FileView.prefetch) {
      for (const u of [...urls].filter((x) => !primeFor(x))) {
        jobs.push(window.FileView.prefetch(u).then((snap) => { if (snap) PRIMES.set(u, { snap, at: Date.now() }); }));
      }
    }
    return jobs.length ? Promise.all(jobs) : Promise.resolve();
  }
  // +psChromeOn / +psSetChrome: is this moment showing the pane's own
  // chrome? (+psChrome is the workspace's stylesheet, further up.)
  // Absent means "whatever explorer.json says", so the setting is the
  // default and a link can still pin either state. Written explicitly in
  // both directions: leaning on absence for one of them would make the
  // written state depend on the config too. Read it NOWHERE else -- '0' is
  // a truthy string, so a plain `if (args.chrome)` reads "hide" as "show".
  function chromeOn(a) { const v = a && a.chrome; return v == null ? CFG.chrome === 'shown' : v !== '0'; }
  function psChromeOn(p) { return chromeOn(psArgs(p)); }
  function psSetChrome(p, on) { return psSetArg(p, 'chrome', on ? '1' : '0'); }
  // +psSetArg: a moment with one ?arg set (v) or dropped (null); the rest kept
  function psSetArg(p, k, v) {
    const a = psArgs(p); if (v == null) delete a[k]; else a[k] = v;
    const q = Object.keys(a).map((x) => encodeURIComponent(x) + '=' + encodeURIComponent(a[x])).join('&');
    return psNs(p) + (q ? '?' + q : '');
  }
  // +psFarMount: draw another ship's grub in a pane.
  //
  // It renders here rather than in a framed page because a remote moment
  // has no route to frame: /grubbery/explorer/p/<moment> addresses this
  // ship's namespace, and the thing this names is not in it.
  //
  // What comes back is already shaped like a listing or a file (see
  // +handle-far), so this draws the two shapes and nothing else. A child
  // is a moment in the same spelling, so walking into one is an ordinary
  // navigate and the pane's history works as it does anywhere.
  function psFarMount(ps, paneId, el, moment) {
    const far = psFarParse(moment);
    el.textContent = '';
    psWait(el, 'reading', far.ship);
    const go = (m) => { try { ps.navigate(paneId, m); } catch (_) {} };
    const base = 'urb://' + far.ship + (far.path === '/' ? '' : far.path);

    fetch(psFarUrl(far), { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (el._dead) return;
        psClear(el);
        // after +psClear, which assigns className to clear the waiting
        // cover: set before, the class is wiped and the pane draws unstyled
        el.className = 'ps-far';
        const head = document.createElement('div');
        head.className = 'ps-far-head';
        const who = document.createElement('span');
        who.className = 'ps-far-ship';
        who.textContent = far.ship;
        head.append(who, Object.assign(document.createElement('span'),
          { className: 'ps-far-path', textContent: far.path + (far.name ? '/' + far.name : '') }));
        el.appendChild(head);

        // the ship answered, and said no, or nothing, or too slowly. Each
        // is a fact about that ship and is said as one.
        if (!ok) {
          const why = document.createElement('div');
          why.className = 'ps-far-why';
          why.textContent = (d && d.error) || 'that ship did not answer';
          el.appendChild(why);
          return;
        }

        if (Array.isArray(d.children)) {
          const list = document.createElement('div');
          list.className = 'ps-far-list';
          if (!d.children.length) {
            list.appendChild(Object.assign(document.createElement('div'),
              { className: 'ps-far-why', textContent: 'nothing published here' }));
          }
          for (const c of d.children) {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'ps-far-row';
            const dir = c.kind === 'dir';
            row.append(
              Object.assign(document.createElement('span'), { className: 'ps-far-kind', textContent: dir ? '/' : '' }),
              Object.assign(document.createElement('span'), { className: 'ps-far-name', textContent: c.name }));
            row.addEventListener('click', () => go(base + '/' + c.name + (dir ? '/' : '')));
            list.appendChild(row);
          }
          el.appendChild(list);
          return;
        }

        // a file. Text is shown; anything the marks could not render to
        // text says so rather than showing the bytes as mojibake.
        const meta = document.createElement('div');
        meta.className = 'ps-far-meta';
        meta.textContent = [d.blot, d.mime, d.size == null ? null : d.size + ' bytes']
          .filter(Boolean).join(' \u00b7 ');
        el.appendChild(meta);
        const body = document.createElement('pre');
        body.className = 'ps-far-body';
        if (typeof d.text === 'string' && d.text !== '') body.textContent = d.text;
        else { body.className = 'ps-far-why'; body.textContent = 'not text on this ship'; }
        el.appendChild(body);
      })
      .catch((e) => { if (!el._dead) psWaitFail(el, (e && e.message) || String(e), far.ship); });
  }
  function paneContent(ps, paneId, path, from) {
    const el = document.createElement('div');
    el.style.cssText = 'height:100%;overflow:auto';
    el._moment = path;                                                        // what this content shows (updateContent compares against it)
    el._primeFrom = from || null;                                             // a live element on this same moment (a split's original) to start from
    const raw = !!(ps.viewOf && ps.viewOf(paneId) === 'raw');                 // the mode this element is FOR, fixed now
    if (psIsUrl(path)) { el._fv = frameMount(el, { url: path, ps, paneId }); psLanded(ps, el); return el; }   // a served page, framed
    if (psIsFar(path)) { psFarMount(ps, paneId, el, path); psLanded(ps, el); return el; }       // another ship's tree, read over ames
    // EVERY moment as a page. A rule says `page` for the views that declare
    // one, but the built-in renderings -- a listing, the file viewer, a
    // layout -- declare nothing, so there is nowhere to say it. This says it
    // for all of them at once: the workspace frames the pane page and the
    // page, standing alone, renders what it would have rendered here. A
    // workspace holds frames and places them; it draws no pane itself.
    //
    // The cost of a document per pane turned out not to be one. Each loads
    // the whole explorer, but they load the SAME url, so it is parsed once
    // and the rest take the compiled copy -- a dozen panes, a dozen streams
    // fanned out of the host's one, a dozen rects tracked, and it is as
    // quick as drawing them in the one document was.
    const ns = psNs(path);
    const framed = PS_FRAMES && !STANDALONE;
    // the pane page is addressed by a REAL path. A symbolic moment is not
    // one yet: psNs of `room:/todo/` is `room:/todo/`, and hung off the
    // route that spells /grubbery/explorer/proom:/todo/ -- no route at all,
    // and the workspace's own 404. So a symbol is resolved first, below,
    // and framed at the place it stands for.
    // the render mode rides with it. raw is the HOST's per-pane toggle
    // (ps.viewOf), not anything the moment says, so a page addressed by
    // the moment alone cannot know it -- and a pane switched to raw would
    // quietly keep rendering, with no way to reach the editor.
    //
    // `mom` is the moment AS THE PANE SPELLS IT, when that is not the path
    // being framed at. A symbol has no route of its own, so the frame is
    // addressed by what it resolved to -- but the page inside must still
    // know it is at @itinerary, because that is what every link in it
    // resolves against and what the address says. Told only the resolved
    // path, it spelled relative links from there (losing the symbol) and
    // carried the framing's own ?chrome into everything it opened.
    const frameAt = (m, mom) => {
      let to = raw ? m + (m.indexOf('?') > -1 ? '&' : '?') + 'psmode=raw' : m;
      if (mom && mom !== m) to += (to.indexOf('?') > -1 ? '&' : '?') + 'psmom=' + encodeURIComponent(mom);
      //  and where the host is STANDING, which is the other half of being
      //  able to spell a moment. `room:` resolves against the room the page
      //  is in (see PsRoot) and nothing in a framed document knows that on
      //  its own -- so a pane handed room:/states/ to resolve for itself
      //  answered that it was not in a room at all.
      if (ROOTED) to += (to.indexOf('?') > -1 ? '&' : '?') + 'psroot=' + encodeURIComponent(ROOTED);
      //  and which client is framing it, when that was FORCED rather than
      //  worked out. A page in a frame reads the pointer and the screen for
      //  itself and gets the right answer on a real phone -- but ?m=1 on a
      //  desktop puts the host in the phone's client and leaves every page
      //  it frames reading a pointer. An app's narrow layout then never
      //  showed in the one place anyone tries it, which reads as the app
      //  not having one.
      const made = /[?&]m=([01])/.exec(location.search);
      if (made) to += (to.indexOf('?') > -1 ? '&' : '?') + 'm=' + made[1];
      //  `says` is what a reader is waiting for. The frame's url is the
      //  machinery that renders it -- /grubbery/explorer/p/... is this
      //  workspace's own plumbing and means nothing to anyone watching a
      //  pane load.
      el._fv = frameMount(el, { url: 'url:' + PANE_PAGE + to, ps, paneId, says: mom || m });
      psLanded(ps, el);
    };
    if (!psSym(ns)) {
      if (framed) { frameAt(psMoment(path)); return el; }
      paneContentAt(ps, paneId, el, path, ns, ns, raw);
      return el;
    }
    // a symbolic moment (@name, room:): resolve the head first, then render
    // at the place it stands for. A name is followed for the life of this
    // content; a room is where the host stands and does not move under it
    psWait(el, 'resolving', ns);
    el._link = psWatchLink(ps, el, ns);
    psResolve(ns).then((abs) => {
      if (el._dead) return;
      psClear(el);
      ps.redrawBars();
      //  resolved: the symbol stood for this path, and the page is
      //  addressed by it. The ?args the moment carried ride along.
      if (framed) {
        const q = psSplit(path).query;
        //  A symbol learned to be a DIRECTORY is spelled with its slash,
        //  the way ps.respell does it for a real path. The spelling is the
        //  kind here: route() resolves './x' from the moment itself when it
        //  is a directory and from its PARENT when it is not, so a symbol
        //  handed down bare made every relative link in the pane land one
        //  level too high -- which is nothing, and reads as "nothing here".
        let mom = psMoment(path);
        const mp = psSplit(mom);
        if (psIsDir(abs) && !psIsDir(mp.path)) mom = mp.path + '/' + (mp.query ? '?' + mp.query : '');
        frameAt(abs + (q ? '?' + q : ''), mom);
        return;
      }
      paneContentAt(ps, paneId, el, path, ns, abs, raw);
    })
      .catch((e) => psWaitFail(el, (e && e.message ? e.message : e), ns));
    return el;
  }
  // mount FileView holding a loading block over the pane until its first
  // load settles. The viewer draws its chrome at once and fetches the bytes
  // after, so without this the pane shows an empty editor until they land.
  // psWait fades in after a beat, so a primed or instant open never flashes
  // a spinner; onReady (see file-view.js) is the cue that the bytes are in.
  function mountFileCovered(el, opts, ns) {
    let ready = false;
    // The viewer draws its bar at once and the bytes land after, so until
    // they do its chrome is a claim about a file that is not here yet. The
    // answer is to not SHOW the chrome rather than to hide it behind
    // something: an opaque block has to be some colour, and whatever colour
    // it is, it is not whatever ground the pane is standing on.
    //
    // So the viewer is held invisible -- it still lays out, so nothing jumps
    // when it appears -- and the spinner sits over the pane as it is.
    //
    // psWait ASSIGNS className, so the cover is marked AFTER it is built and
    // not before: marked first, the mark is wiped, and the rule that hides
    // everything but the cover then hides the cover too, leaving a pane that
    // waits with nothing in it at all.
    const cover = document.createElement('div');
    psWait(cover, 'loading', ns);
    cover.classList.add('ps-cover');
    opts.onReady = () => { ready = true; cover.remove(); el.classList.remove('ps-unready'); };
    const fv = window.FileView.mount(el, opts);
    if (!ready) { el.style.position = 'relative'; el.classList.add('ps-unready'); el.appendChild(cover); }
    return fv;
  }
  // render a moment whose place is known: ns is the moment's own path (what
  // links under it are spelled with, what the tab chips show), abs the place
  // fetched and followed; they differ only under an @name
  function paneContentAt(ps, paneId, el, path, ns, abs, raw) {
    const url = psUrl(abs);
    // route a link: the view says WHAT (a moment, maybe with an offered name);
    // the layout this pane sits in says WHERE (its routing table; in place by
    // default). ⌘-click is the user's own override: a new pane beside.
    // +psCarry: the past travels DOWN. Standing in a version of a directory,
    // everything opened from it must be that thing as it was then -- without
    // this, one click on a child silently returns you to the present, which
    // is the whole point of being able to stand in a version at all.
    //
    // A ?case= on a directory becomes an ?asof= anchored AT that directory
    // the moment you step out of it: below the anchor you are no longer
    // looking at a path's own history, you are looking inside the
    // directory's. An existing ?asof= rides along unchanged. Stepping above
    // the anchor drops it, and so does any destination that already names a
    // version of its own -- which is how `back to now` and the bar's own
    // jumps get out.
    const psCarry = (h) => {
      const a = psArgs(path);
      const asof = a.asof ? String(a.asof) : null;
      const anchor = asof ? (asof.slice(0, asof.lastIndexOf(':')).replace(/\/+$/, '') || '/')
                   : a.case ? (psNs(path).replace(/\/+$/, '') || '/') : null;
      const ver = asof ? asof.slice(asof.lastIndexOf(':') + 1) : a.case;
      if (!anchor || !ver) return h;
      const dest = psNs(h).replace(/\/+$/, '') || '/', da = psArgs(h);
      if (da.asof || da.case) return h;
      if (dest === (psNs(path).replace(/\/+$/, '') || '/')) return h;       // this path itself: back to now
      const base = anchor === '/' ? '/' : anchor + '/';
      if (!(dest === anchor || dest.startsWith(base))) return h;            // left the subtree
      return h + (h.indexOf('?') >= 0 ? '&' : '?') + 'asof=' + anchor + ':' + ver;
    };
    const idOf = () => psPaneId(el);
    // The spelling is the kind -- but a moment can ARRIVE unspelled. A layout
    // entry './projects' says nothing about being a directory and neither
    // does the path it resolves to; the pane only learns when the listing
    // answers, and that is AFTER this closes over it. So the learned
    // spelling is kept here and the listing writes it below.
    let spelt = ns;
    const route = (href, kind, mods, name) => {
      const bare = (typeof href === 'string' && href.startsWith(PREFIX)) ? (href.slice(PREFIX.length) || '/') : href;
      // './x' from a pane showing a FILE means x beside that file, not x
      // under it: a file is not a directory, and resolving against it
      // builds a path through a name nothing lives under. A directory
      // moment resolves from itself, as spelled.
      const from = psIsDir(spelt) ? spelt : (spelt.replace(/\/[^/]*$/, '') || '/');
      let h = psCarry(psMoment(psRel(from, bare)));                         // relative to this moment, as spelled
      if (kind === 'dir') { const m = psSplit(h); if (!/\/$/.test(m.path)) h = m.path + '/' + (m.query ? '?' + m.query : ''); }   // a directory is spelled with its slash
      if (mods && (mods.meta || mods.ctrl)) { ps.open(h, 'beside'); return; }   // ⌘-click → new pane
      ps.openFrom(idOf(), h, name);
    };
    const unroute = (href) => ps.closeFrom(idOf(), psMoment(psRel(ns, href)));   // the view says a moment is gone
    el._ctx = { ps, get paneId() { return idOf(); }, route };               // menus route through the pane's target via this
    // `raw` arrives from paneContent: the mode this element was BUILT for, so
    // an @name that renders after its link resolves still renders that mode
    if (ACTION_VIEWS[psArgs(path).view]) { actionView(ps, paneId, el, path, abs); return; }   // a form over this path
    if (psArgs(path).view === 'frame') { el._fv = frameMount(el, { url: path, ps, paneId }); psLanded(ps, el); return; }   // a page on this ship, framed
    if (!raw && /\.layout$/.test(abs)) {                                   // this pane landed ON a layout → become it
      psWait(el, 'opening layout', ns);
      fetch(url).then((r) => r.ok ? r.json() : Promise.reject('x')).then((spec) => {
        ps.replaceWithLayout(paneId, spec, path);                        // the source is the moment, ?args and all
        psFollowLayout(ps, paneId, path);
      }).catch((e) => psWaitFail(el, 'not a valid layout: ' + ((e && e.message) || e), ns));   // the file, or applying it
      return;
    }
    // viewers get open(url, {name}) and close(url) over moments; onNavigate(url,
    // kind, {name}) is the same open with a kind hint, kept for every viewer
    // written against it
    // {beside: true} is the keyboard's ⌘-click: open in a new pane beside
    const mods = (o) => (o && o.beside) ? { meta: true } : null;
    const onNav = (u, k, o) => route(u, k === 'file' ? 'file' : 'dir', mods(o), o && o.name);
    const vopen = (u, o) => route(u, null, mods(o), o && o.name);
    // what this moment's tab wears, asked once the KIND is settled and
    // recorded -- including the '' that most paths get, so the bar can tell
    // "nothing here" from "not asked yet". The kind cannot be read off the
    // spelling here: an @name moment arrives without its slash and gains it
    // only when the listing answers, so asking before that would put every
    // app's root to the rules as a file and match none of their dir rules.
    // Not awaited anywhere: the tab redraws when it lands.
    const markTab = (kind) => declaredIcon(url, kind, psArgs(path).view || null)
      .then((u) => psSetIcon(ps, path, u));
    psWait(el, 'loading', ns);                                                // until the first answer lands (fades in after a beat)
    const vclose = (u) => unroute(u);
    // THE LISTING IS READ AT THE VERSION THE PANE IS ON. The server takes
    // ?case= / ?asof= on the listing, but this fetch never sent one -- so a
    // past directory listed the PRESENT files, and every row linked to a
    // file that was not there then.
    const dArgs = psArgs(path);
    const listQ = '?list=1' + (dArgs.asof ? '&asof=' + encodeURIComponent(dArgs.asof)
                             : dArgs.case ? '&case=' + encodeURIComponent(dArgs.case) : '');
    const warm = dirFor(url + listQ);
    (warm ? Promise.resolve(warm)
          : fetch(url + listQ).then((r) => r.ok ? r.json() : Promise.reject(r.status))).then(async (d) => {
      if (!d || !Array.isArray(d.children)) throw 'f';
      psClear(el);
      psAlive(ps, ns);                                                     // it answered: clear any stale dead mark
      markTab('dir');                                                      // it lists: the rules see a directory
      // it lists, so it is a directory: spelled with its slash from here on
      if (!psIsDir(ns)) { const m = psSplit(path); const np = m.path + '/' + (m.query ? '?' + m.query : ''); el._moment = np; spelt = psNs(np); ps.respell(paneId, np); }
      el._dirUrl = url;                                                    // whitespace right-click: this dir's actions
      // does this dir RUN a nexus? The old explorer showed Reload nexus only
      // when it did (data.nexus.display !== '-'); gmux dropped the item
      // entirely, so a nexus could only be reloaded from the legacy page.
      el._dirNexus = !!(d.nexus && d.nexus.display && d.nexus.display !== '-');
      // ?view= says how this dir is looked at: tree (the stock tree viewer),
      // grid, or rows. Absent, a viewer the app declares for the dir wins,
      // else rows. raw ignores all of it: the plain listing.
      const want = raw ? null : (psArgs(path).view || null);
      if (want === 'term' && abs === SESSIONS) { psTerminal(ps, paneId, el, ns, abs, '', psArgs(path)); return; }   // the default session's terminal
      const hostView = want === 'tree' || want === 'grid' || want === 'rows';
      if (want === 'tree') {
        const tv = await stockViewer('tree', TREE_JS);
        // mounted whether or not el is in the document: an inactive tab's
        // content is stashed off-document and shown later, and falling
        // through here would render it as rows instead
        // follows its root dir in fold mode like the rows view does, so a
        // file made or removed under it redraws the tree; without this the
        // tree pane was the one pane subscribed to nothing
        if (tv) { el._fv = tv.mount(el, { url, args: { root: abs }, onNavigate: onNav, open: vopen, close: vclose }); el._menu = (e) => listingMenu(e, el, url); paneLive(ps, el, [{ road: abs === '/' ? '/' : abs.replace(/\/$/, '') + '/', fold: true }]); psLanded(ps, el); return; }
      }
      // the app is asked for the bare dir and for any view name of its own;
      // the host's own views (rows, grid, tree) never reach it
      let viewer = null;
      if (!raw && !hostView) { try { viewer = await viewerFor(url, 'dir', '', want); } catch (_) {} }
      if (viewer && viewer.layout) {                                       // the app opens this dir as a layout rooted here
        psWait(el, 'opening layout', ns);
        // a layout's relative entries ('./x', './', './?args', '../y') resolve
        // against the opened dir as spelled (psRel); absolute and @name
        // entries stay as written
        const rebase = (o) => Array.isArray(o) ? o.map(rebase)
          : (o && typeof o === 'object') ? Object.fromEntries(Object.keys(o).map((k) => [k, (k === 'path' && typeof o[k] === 'string') ? psRel(ns, o[k]) : rebase(o[k])]))
          : o;
        fetch(viewer.layout, { cache: 'no-store' }).then((r) => r.ok ? r.text() : Promise.reject('x'))
          .then((txt) => JSON.parse(layoutVars(txt, viewer.vars)))
          // the source is the moment, ?args and all.
          //
          // A spec that lands while the element is PARKED is not a spec to
          // throw away. The phone's pane pool keys on the path and hands the
          // same element back for it, so one dropped here came back still
          // wearing its spinner, with nothing left to ask again: an
          // "opening layout" that never ends. It is the same path that will
          // reclaim it, so waiting for it is right -- and giving up says so,
          // rather than spinning on.
          .then((spec) => new Promise((done) => {
            let tries = 0;
            const put = () => {
              if (el.isConnected) { ps.replaceWithLayout(paneId, rebase(spec), path); done(); return; }
              // said here rather than thrown, because the catch below is for
              // a layout that would not parse and this one parsed fine
              if (++tries > 40) { psWaitFail(el, 'the pane this layout opened in is gone', viewer.layout); done(); return; }
              setTimeout(put, 250);
            };
            put();
          }))
          .catch((e) => psWaitFail(el, 'not a valid layout: ' + ((e && e.message) || e), viewer.layout));
        return;
      }
      if (viewer && !viewer.blocked && viewer.mount) { el._fv = viewer.mount(el, { url, ps, paneId, mode: PS_MODE, onNavigate: onNav, open: vopen, close: vclose, query: psArgs(path) }); paneLive(ps, el, viewer.follow); psLanded(ps, el); return; }
      await cfgReady;                                                        // explorer.json decides what absent args mean
      const t = document.createElement(want === 'grid' ? 'file-grid' : 'file-table');
      t.style.height = '100%';
      el._chrome = true;                                                    // a listing answers the chrome toggle (see psDirHead)
      // ?scope: this listing is the top of what the pane may show. A layout
      // names a dir as `./files?scope=1` and the listing has no `../`;
      // links to child dirs carry `?scope=<that top>` so a descent stays
      // fenced: `../` climbs back up to the top and no further. The scope
      // is a moment arg, so it is how the dir is looked at, not where it is
      const scopeArg = psArgs(path).scope;
      const scope = scopeArg === '1' ? ns.replace(/\/$/, '') : (scopeArg || null);
      const atTop = scope != null && ns.replace(/\/$/, '') === scope;
      const scoped = (p) => scope != null ? p + '?scope=' + encodeURIComponent(scope) : p;
      const up = psUp(ns, abs);
      if (want === 'grid') t.baseHref = ns.replace(/\/$/, '');
      else {
        if (ns !== '/' && !atTop) t.parentHref = scoped((up || '/').replace(/\/?$/, '/'));     // ../ row → up in place; top-level dirs go to root; none at a scope's top
          t.columns = ft.columns.map((c) => c.key === 'name' ? Object.assign({}, c, { link: (item) => { const h = ns.replace(/\/$/, '') + '/' + (item.kind === 'dir' ? item.name + '/' : item.name === '' ? '$' : item.name); return item.kind === 'dir' ? scoped(h) : h; } })
          // the weir tag opens that dir's weir view where links open
          : c.key === 'weir' ? Object.assign({}, c, { decorate: (cell, item) => { if (item.kind !== 'dir') return; cell.style.cursor = 'pointer'; cell.style.color = item.weir ? '#9a6700' : '#1a7f37'; cell.title = "this directory's weir"; cell.addEventListener('click', (e) => { e.stopPropagation(); route(ns.replace(/\/$/, '') + '/' + item.name + '?view=weir', 'dir', null); }); } })
          // same reason as weir: this pane's ns and route, not the page's
          : c.key === 'bang' ? Object.assign({}, c, { decorate: (cell, item) => { const text = item.kind === 'boom' ? item.boom : item.bang; if (!text) return; cell.style.color = 'var(--ws-bad, #cf222e)'; cell.style.fontWeight = '700'; cell.style.cursor = 'pointer'; cell.title = item.kind === 'dir' ? 'something below here is banged — open to drill down' : 'the crash, in full'; cell.addEventListener('click', (e) => { e.stopPropagation(); route(ns.replace(/\/$/, '') + '/' + item.name + '?view=run', item.kind === 'dir' ? 'dir' : 'file', null); }); } })
          : c);
      }
      t.addEventListener('ft-navigate', (e) => { const { item, href, mods } = e.detail; route(href, item ? item.kind : 'dir', mods); });
      el._menu = (e) => listingMenu(e, el, url);                            // right-click: the row's item, or this dir
      // TRACE paints in place. It is a way of LOOKING at this listing, not
      // a different listing, so toggling it must not throw the pane away
      // and fetch it again -- the rows you were reading would jump. The
      // names that were here are fetched once, then kept beside the live
      // ones and welded in or left out.
      let live = d.children;
      let gone = null;
      const paint = () => {
        const rows = el._trace && gone ? live.concat(gone) : live;
        rows.forEach((c) => { c.__dir = url; });
        t.items = rows;
      };
      const trace = {
        on: () => !!el._trace,
        toggle: async () => {
          el._trace = !el._trace;
          if (el._trace && !gone) gone = await psGhosts(url, { ...dArgs, trace: '1' });
          paint();
        },
      };
      el.appendChild(t);
      // the listing's own column header is sticky too, so tell it how much
      // chrome stands above it — otherwise the two stick to the same line and
      // the columns ride over the crumbs
      let head = null;
      const seatHeader = () => { const h = head ? head.offsetHeight : 0; t.style.setProperty('--ft-header-top', h + 'px'); };
      // the listing's chrome: where you are and what it is. Gone when the
      // moment is bare, the way a file's crumbs and bar go -- this is the
      // same header, over the other kind of thing. Put up and taken down in
      // place, so the toggle does not refetch the listing.
      const setHead = (want) => {
        if (!want === !head) return;
        if (!want) {
          if (el._headRO) { try { el._headRO.disconnect(); } catch (_) {} el._headRO = null; }
          head.remove(); head = null; seatHeader();
          return;
        }
        head = psDirHead(el, d, ns, abs, url, route, path, trace);
        el.insertBefore(head, t);
        seatHeader();
        requestAnimationFrame(seatHeader);                                // again once it has actually laid out
        if (window.ResizeObserver) { const ro = new ResizeObserver(seatHeader); ro.observe(head); el._headRO = ro; }
      };
      setHead(psChromeOn(path));
      paint();
      psLanded(ps, el);                                            // the keyboard lands on the table if this pane is the one chosen
      // the listing follows its dir in FOLD mode: one event whenever anything
      // under it moves. The answer is a row refresh on the SAME table, never a
      // pane re-render: a dir with busy nexuses beneath it (/apps) moves
      // constantly, and a listing that rebuilt itself on each move could not
      // be clicked. Refreshes coalesce to at most one every 500ms.
      let timer = null;
      const refreshRows = () => fetch(url + listQ, { cache: 'no-store' }).then((r) => { if (r.status === 404) { psMarkDead(ps, el, ns, 'deleted'); return null; } return r.ok ? r.json() : null; }).then((nd) => {
        if (!nd || !Array.isArray(nd.children) || !el.isConnected) return;
        live = nd.children;
        if (!el._trace) { paint(); return; }
        // tracing, so re-read what is gone alongside what is here: the
        // very change that woke us may BE a deletion, and the name it
        // removed should appear faint rather than simply vanish.
        return psGhosts(url, { ...dArgs, trace: '1' }).then((g) => { gone = g; paint(); });
      }).catch(() => {});
      el._fv = {
        destroy() { clearTimeout(timer); },
        onUpdate() { if (timer) return; timer = setTimeout(() => { timer = null; refreshRows(); }, 500); },
        // ?chrome is taken in place: the head goes up or comes down and the
        // rows stay as they are, scroll and all. Any other arg is a
        // different listing, so the host rebuilds.
        onArgs(args) {
          const rest = { ...args }; delete rest.chrome;
          const mine = { ...psArgs(path) }; delete mine.chrome;
          if (JSON.stringify(rest) !== JSON.stringify(mine)) return false;
          setHead(chromeOn(args));
          return true;
        },
      };
      paneLive(ps, el, [{ road: abs === '/' ? '/' : abs.replace(/\/$/, '') + '/', fold: true }]);
    }).catch(async (why) => {
      // a 404 keeps watching: the path may yet be made, and `new` revives it
      if (why === 404) {
        // ONLY a 404. Any other failure here is how this pane learns the
        // path is a FILE, not a listing -- intercepting it sent every
        // versioned file to the directory's no-version page instead of
        // rendering the file.
        const vArgs = psArgs(path);
        const vAt = vArgs.asof ? ('asof=' + vArgs.asof) : vArgs.case ? ('case=' + vArgs.case) : '';
        if (vAt) {
          // standing in a version, a 404 is about THAT VERSION, never about
          // the path: it is alive, so it is not struck through and not
          // watched for creation. Ask the version-aware endpoint why.
          const probe = PREFIX.replace('/ball', '/api/peek') + ns.replace(/\/+$/, '') + '/';
          let said = '';
          try { const r = await fetch(probe + '?' + vAt, { cache: 'no-store' }); if (!r.ok) said = await r.text(); } catch (_) {}
          psNoVersion(el, 'nothing to show', said || 'this path could not be read at that version',
                      [psPastBar(ns, path, 'dir', route), psCrumbRow(abs, route)]);
          return;
        }
        psMarkDead(ps, el, ns);
        // A missing path is a path about to be. The pane asks what it should
        // become -- file (with its blot, said outright), folder, nexus,
        // symlink -- and makes it; the trailing slash only picks the default.
        // The watch below re-renders the pane as the real thing once made.
        if (!psLink(psNs(path))) {
          psClear(el);
          el.style.cssText = 'height:100%;display:flex;flex-direction:column;overflow:auto';
          const bar = psPastBar(ns, path, 'file', route); if (bar) el.appendChild(bar);
          el.appendChild(psCrumbRow(abs, route));
          actionView(ps, paneId, el, psSetArg(path, 'view', 'make'), abs);
          psLanded(ps, el);
          el._gone = psWatchFile(ps, el, ns, abs);
          return;
        }
        // A path that is not here still has a PLACE and may still have a
        // PAST -- a ghost is exactly that. So draw the ordinary pane:
        // crumbs saying where this is, and the version bar, which stays
        // hidden by itself when born has nothing to offer. Without it the
        // only way into a deleted path's history was to already know the
        // version and type it.
        //
        // 'file', not 'dir', though we may be looking at either: the bar
        // asks born with ?fold=1 for a dir, and a dir's fold hist is the
        // ONLY thing that answers then. Without it born resolves
        // file-first and falls back to the fold, which is right for a
        // ghost of unknown kind -- a gone grub finds its grub history, a
        // gone directory finds its fold's. The pane re-learns the real
        // kind from the next listing either way.
        psNoVersion(el, 'nothing here', 'this path is not here',
                    [psPastBar(ns, path, 'file', route), psCrumbRow(abs, route)]);
        el._gone = psWatchFile(ps, el, ns, abs);                   // not there YET: `new` brings it back by itself
        return;
      }
      psClear(el);
      psAlive(ps, ns);                                                     // it answered: clear any stale dead mark
      markTab('file');                                                     // it did not list: the rules see a file
      el._gone = psWatchFile(ps, el, ns, abs);                      // its own file, one keep: del → dead, new → back
      // rendered = JUST the declared viewer's rendering (no FileView chrome);
      // raw = the full Source|Preview|Build package. The viewer never rides
      // along inside raw — the two are separate panes you toggle between.
      // a dill session is a terminal, the ship's own for the default
      // session, whose grub has the empty name (spelled $)
      if (!raw && abs.startsWith(SESSIONS) && !abs.slice(SESSIONS.length).includes('/')) { const sn = abs.slice(SESSIONS.length); psTerminal(ps, paneId, el, ns, abs, sn === '$' ? '' : sn, psArgs(path)); return; }
      // A PAST version never goes to a declared viewer. The viewer fetches
      // the path itself, with no version on it, so it would render either
      // the present content under a past label or -- when the version does
      // not resolve -- the server's error body as if it were the file.
      // FileView is the component that carries a version and tells the two
      // apart, and its Preview pane still renders markdown.
      const pastArgs = psArgs(path);
      const atPast = pastArgs.asof || pastArgs.case;
      await cfgReady;                                                        // explorer.json decides what absent args mean
      const chrome = psChromeOn(path);                                       // the pane's own chrome, or none of it
      // every fetch this view makes carries the version it is being read at
      // -- a ?case= of its own, or the ?asof= it inherited walking down
      // from a past directory
      const atCase = pastArgs.asof ? ('asof=' + pastArgs.asof)
                   : pastArgs.case ? ('case=' + pastArgs.case) : '';
      if (!raw && !atPast) {
        let v = null; try { v = await viewerFor(url, 'file', '', psArgs(path).view || null); } catch (_) {}
        if (v && !v.blocked && v.mount) {
          // the moment's ?args ride along as `query`: a viewer may read how it
          // is being looked at (a docs pane's ?page=, say) without parsing urls
          el._chrome = !!v.chrome;                                        // the pane said whether it answers the chrome toggle
          try { el._fv = v.mount(el, { url, ps, paneId, onNavigate: onNav, open: vopen, close: vclose, query: psArgs(path) }); paneLive(ps, el, v.follow); psLanded(ps, el); } catch (e) { el.textContent = 'viewer failed: ' + e; }
          return;                                                         // rendered: the rendering alone
        }
      }
      // No app declared one, but the kind renders itself: markdown, svg, html,
      // json, an image. The stock rendering for a file, the way rows is the
      // stock rendering for a directory -- FileView mounted for that one pane,
      // following the file, so a save in an editor pane beside this one
      // redraws it. A past version reaches this and not a declared viewer:
      // this IS FileView, so it carries the version and wears the version bar.
      if (!raw && window.FilePreview && FilePreview.kind(psOwn(abs).name)) {
        try {
          el._chrome = true;                                               // FileView answers the chrome toggle
          el._fv = mountFileCovered(el, {
            url, view: 'preview', crumbBase: ROOT, onNavigate: onNav,
            open: vopen, close: vclose, query: psArgs(path),
            chrome, setChrome: (on) => ps.replaceMoment(paneId, psSetChrome(path, on)),
            surface: CFG.surface, wrap: CFG.wrap, nums: CFG.nums, vim: CFG.vim,
            readOnly: !!atCase, at: atCase ? '&' + atCase : '',
            versions: psPastBar(ns, path, 'file', onNav),
            host: exHost(ps, paneId, ns, route) }, ns);
          paneLive(ps, el, [{ road: abs }]); psLanded(ps, el);
          return;
        } catch (e) { el.textContent = 'open failed: ' + e; return; }
      }
      const opts = { url, crumbBase: ROOT, onNavigate: onNav, open: vopen, close: vclose,
                     readOnly: !!atCase, at: atCase ? '&' + atCase : '',
                     chrome, query: psArgs(path),
                     setChrome: (on) => ps.replaceMoment(paneId, psSetChrome(path, on)),
                     surface: CFG.surface, wrap: CFG.wrap, nums: CFG.nums, vim: CFG.vim,
                     host: exHost(ps, paneId, ns, route) };   // raw, or no renderer → the raw package
      // right-click anywhere in the file: the file's own actions
      el._menu = () => { const o = psOwn(abs); return itemMenu(el, { kind: 'file', name: o.name, __dir: o.dir }, true); };
      // and the same menu on a button, the way a listing carries one: History
      // is otherwise reachable only by right-click or by typing ?view=history
      opts.menu = (x, y) => showMenu(el._menu(), x, y);
      // A PAST version is read-only, and has to look it. The viewer carries a
      // full editor -- Edit / Save / Live -- and an old version that offers to
      // save would write it back as the present, so opts.readOnly withholds
      // saving while still showing the file.
      //
      // The version bar is the viewer's chrome (opts.versions): it goes above
      // the crumbs and leaves with them in ?bare=1.
      opts.versions = psPastBar(ns, path, 'file', onNav);
      // a split's sibling starts from what the original already holds: the
      // file's info and text, so it shows at once and skips the two fetches
      const pf = el._primeFrom && el._primeFrom._fv && el._primeFrom._fv.snapshot ? el._primeFrom._fv.snapshot() : null;
      if (pf && pf.url === url) opts.prime = pf;
      else if (!atCase) { const pre = primeFor(url); if (pre) opts.prime = pre; }   // a restore's up-front fetch
      el._primeFrom = null;
      try {
        el._chrome = true;                                                 // FileView answers the chrome toggle
        el._fv = mountFileCovered(el, opts, ns);
        paneLive(ps, el, [{ road: abs }]); psLanded(ps, el);
      }   // the raw package follows its file
      catch (e) { el.textContent = 'open failed: ' + e; }
    });
  }
  function saveTabs() {
    const panels = tabPanels().filter((p) => !p._panes);   // the panes scratchpad is ephemeral
    const act = panels.find((p) => !p.hidden);
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify({
        tabs: panels.map((p) => ({ path: p.dataset.path, kind: (p._hist.stack[p._hist.idx] || p._init || {}).kind || 'dir' })),
        active: act ? panels.indexOf(act) : 0,
      }));
    } catch (_) {}
  }

  finderTabs.addEventListener('tg-close', (e) => {
    const panel = e.detail.panel;
    if (panel._fv) panel._fv.destroy();
    panel.remove();
    finderTabs.refresh();
    if (!tabPanels().length) { seedTab(here); return; } // never leave zero tabs
    const act = activePanel();
    if (act) { ensureRendered(act); markActiveInTree(act.dataset.path); }
    saveTabs();
  });
  finderTabs.addEventListener('tg-change', (e) => {
    const panel = tabPanels()[e.detail.index];
    if (!panel) return;
    ensureRendered(panel);
    markActiveInTree(panel.dataset.path);
    saveTabs();
  });

  function seedTab(path) {
    mountTabPanel(path, 'dir');
    finderTabs.refresh();
    const panel = tabPanels()[tabPanels().length - 1];
    const settle = () => { selectPanel(panel); ensureRendered(panel); };
    settle(); queueMicrotask(settle);
  }

  // restore persisted tabs (or seed one at `here`); only the active tab renders
  // now, the rest on first select — keeps N tabs from firing N fetches up front
  (function restoreTabs() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(TABS_KEY) || 'null'); } catch (_) { saved = null; }
    const tabs = (saved && Array.isArray(saved.tabs) ? saved.tabs : []).filter((t) => t && typeof t.path === 'string');
    if (!tabs.length) { seedTab(here); return; }
    tabs.forEach((t) => mountTabPanel(t.path, t.kind || 'dir'));
    finderTabs.refresh();
    const panels = tabPanels();
    const ai = (typeof saved.active === 'number' && saved.active >= 0 && saved.active < panels.length) ? saved.active : 0;
    const settle = () => { finderTabs.select(ai); ensureRendered(tabPanels()[ai]); };
    settle(); queueMicrotask(settle);
    // the url names a place below the root: that place is the tab you see,
    // whatever was open last time
    if (here !== ROOT) openOrFocusTab(here, 'dir');
  })();

  // refresh the active tab's listing in place after an action changed data —
  // re-render its current dir location without pushing history (a file tab
  // refreshes through its own FileView)
  function refreshActiveTab() {
    const panel = activePanel();
    if (!panel || !panel._rendered) return;
    const cur = panel._hist.stack[panel._hist.idx];
    if (cur && cur.kind === 'dir') navigateTab(panel, cur.path, 'dir', false);
  }

  // ---- view toggle ----
  const vList = $('v-list');
  const vGrid = $('v-grid');
  const vCols = $('v-cols');
  // an embedder can fix the view (opts.view): that view, and no toggle.
  // Otherwise this browser's last choice, else explorer.json's. The settings
  // land after this runs, so a page that opens on the config's shape is told
  // again once it is in.
  let view = opts.view || localStorage.getItem(K + '-view') || CFG_DEFAULTS.finderView;
  if (opts.view) $('view-toggle').style.display = 'none';
  else cfgReady.then(() => {
    try { if (localStorage.getItem(K + '-view') != null) return; } catch (_) {}
    if (CFG.finderView && CFG.finderView !== view) setView(CFG.finderView);
  });

  function setView(v) {
    view = v;
    try { localStorage.setItem(K + '-view', v); } catch (_) {}
    ft.style.display = v === 'list' ? '' : 'none';
    fg.style.display = v === 'grid' ? '' : 'none';
    finder.style.display = v === 'cols' ? 'grid' : 'none';
    root.classList.toggle('cols', v === 'cols'); // a fixed column in the finder view
    if (PAGE) document.body.classList.toggle('cols', v === 'cols'); // and the page with it
    vList.classList.toggle('on', v === 'list');
    vGrid.classList.toggle('on', v === 'grid');
    vCols.classList.toggle('on', v === 'cols');
    if (v === 'cols' && data) renderFinderTree();
  }
  vList.addEventListener('click', () => setView('list'));
  vGrid.addEventListener('click', () => setView('grid'));
  vCols.addEventListener('click', () => setView('cols'));
  $('finder-collapse').addEventListener('click', () => finder.toggle());
  $('finder-new-tab').addEventListener('click', () => {
    const a = activePanel();
    const cur = a && a._hist.stack[a._hist.idx];
    openInNewTab(a ? a.dataset.path : here, (cur && cur.kind) || 'dir');
  });
  setView(view);

  // ---- navigation (shared by both views) ----
  function handleNavigate(e) {
    const { item, href } = e.detail;
    if (!item) { nav(href); return; }
    if (item.kind === 'dir') { nav(href); return; }
    location.href = href;
  }
  ft.addEventListener('ft-navigate', (e) => {
    const { item, href, column } = e.detail;
    if (!item) { nav(href); return; }
    if (item.kind === 'dir' && column === 'name') { nav(href); return; }
    location.href = href;
  });
  fg.addEventListener('ft-navigate', handleNavigate);

  function handleAction(e) {
    const { action, item } = e.detail;
    // item.__dir is the directory this item actually lives in — set by the
    // tree for nested items; ft/fg only ever show `here`'s own children, so
    // it's absent there and `here` is correct. Actions always POST to the
    // item's OWN directory (that's what the server-side handler resolves
    // bare names against), never blindly to the page's current root.
    const itemDir = item.__dir || here;
    const itemDirDisp = rel(itemDir);
    const base = itemDir.replace(/\/$/, '') + '/' + item.name;
    if (item.kind === 'dir') {
      switch (action) {
        case 'new-folder': openModal('folder-modal', 'm-folder', base); break;
        case 'new-nexus': openModal('nexus-modal', 'm-nexus-name', base); break;
        case 'new-file': openModal('file-modal', 'm-file-name', base); break;
        case 'new-symlink': openModal('symlink-modal', 'm-link', base); break;
        case 'download': location.href = base + '?download=tar'; break;
        case 'rename': ask('rename ' + item.name, item.name, nn =>
          post({ action: 'rename-folder', foldername: item.name, newname: nn }, itemDir)); break;
        case 'move': ask('move ' + item.name + ' to', itemDirDisp + '/' + item.name, d =>
          post({ action: 'move-folder', foldername: item.name, dest: d }, itemDir)); break;
        case 'copy': ask('copy ' + item.name + ' to', itemDirDisp + '/' + item.name + '-copy', d =>
          post({ action: 'copy-folder', foldername: item.name, dest: d }, itemDir)); break;
        case 'delete': if (confirm('Delete ' + item.name + '/?'))
          post({ action: 'delete-folder', foldername: item.name }, itemDir); break;
      }
      return;
    }
    switch (action) {
      case 'download': {
        const l = document.createElement('a');
        l.href = base + '?raw=1'; l.download = item.name; l.click();
      } break;
      case 'rename': ask('rename ' + item.name, item.name, nn =>
        post({ action: 'rename-grub', filename: item.name, newname: nn }, itemDir)); break;
      case 'move': ask('move ' + item.name + ' to', itemDirDisp + '/' + item.name, d =>
        post({ action: 'move-grub', filename: item.name, dest: d }, itemDir)); break;
      case 'copy': ask('copy ' + item.name + ' to', itemDirDisp + '/' + item.name, d =>
        post({ action: 'copy-grub', filename: item.name, dest: d }, itemDir)); break;
      case 'delete': if (confirm('Delete ' + item.name + '?'))
        post({ action: 'delete-grub', filename: item.name }, itemDir); break;
    }
  }
  ft.addEventListener('ft-action', handleAction);
  fg.addEventListener('ft-action', handleAction);

  // ---- fetch + render ----
  renderCrumbs();
  setTitle();
  // a mounting app's explorer wears that app's icon, not the explorer app's
  if (PAGE && MOUNT && typeof MOUNT.icon === 'string' && OWN_ROUTE.test(MOUNT.icon)) {
    const link = document.querySelector('link[rel="icon"]');
    if (link) link.href = MOUNT.icon;
  }

  async function load() {
    try {
      const r = await fetch(here + '?list=1');
      if (!r.ok) throw new Error(r.status);
      data = await r.json();
    } catch (e) {
      toast('listing failed: ' + e, true);
      // say it is empty rather than spinning forever -- stepping into a
      // ghost lands here, and a pane that never stops loading reads as a
      // hang instead of as a path that is not there
      ft.items = []; fg.items = [];
      return;
    }
    if (data && Array.isArray(data.children)) data.children = data.children.concat(await psGhosts(here, { trace: traceOn ? '1' : '0' }));
    renderChips();
    renderBang();
    // the way up stops at the scope's root
    ft.parentHref = dirPath !== '/' ? here.slice(0, here.lastIndexOf('/')) : null;
    ft.items = data.children;
    fg.baseHref = here;
    fg.items = data.children;
    renderFinderTree(); // re-points the tree at the new root; drops stale caches
    refreshActiveTab(); // an action may have changed the active tab's listing
    renderManage();
    if ($('weir-modal').hasAttribute('open')) weirRefresh();
  }

  function renderCrumbs() {
    const c = $('crumbs');
    c.textContent = '';
    const segs = dirPath === '/' ? [] : dirPath.slice(1).split('/');
    const base = (here === ROOT || here.startsWith(ROOT + '/')) ? ROOT : PREFIX;
    const a = document.createElement('a');
    a.href = base;
    // a scoped root shows its own name as the root crumb
    a.textContent = base === ROOT && SCOPE ? SCOPE_NAME + '/' : '/';
    a.dataset.nav = '1';
    c.appendChild(a);
    let acc = '';
    segs.forEach((s, i) => {
      acc += '/' + s;
      if (i === segs.length - 1) {
        const sp = document.createElement('span');
        sp.className = 'here';
        sp.textContent = s + '/';
        c.appendChild(sp);
      } else {
        const l = document.createElement('a');
        l.href = base + acc;
        l.textContent = s + '/';
        l.dataset.nav = '1';
        c.appendChild(l);
      }
    });
  }

  function chip(k, v, warn) {
    const s = document.createElement('span');
    s.className = 'chip' + (warn ? ' warn' : '');
    const kk = document.createElement('span'); kk.className = 'k'; kk.textContent = k;
    const vv = document.createElement('span'); vv.className = 'v';
    if (v instanceof Node) vv.appendChild(v); else vv.textContent = v;
    s.append(kk, vv);
    return s;
  }

  function renderChips() {
    const c = $('chips');
    c.textContent = '';
    if (data.nexus && data.nexus.display !== '-') {
      let v = data.nexus.display;
      if (data.nexus.url) {
        const a = document.createElement('a');
        a.href = data.nexus.url;
        a.textContent = data.nexus.display;
        v = a;
      }
      c.appendChild(chip('nexus', v));
    }
    c.appendChild(chip('items', String(data.children.filter((x) => !x.ghost).length)));
    const open = data.root || !data.weir;
    const sb = chip('sandbox', open ? 'unrestricted' : 'restricted', open);
    const PROTECTED = ['/apps', '/apps/shell'];
    if (!data.root && !PROTECTED.includes(dirPath)) {
      sb.classList.add('click');
      sb.title = 'manage this sandbox';
      sb.addEventListener('click', () => {
        weirRefresh = () => renderWeir();
        renderWeir();
        $('weir-modal').show();
      });
    } else if (PROTECTED.includes(dirPath)) {
      sb.classList.add('locked');
      sb.querySelector('.v').append(' 🔒');
      sb.title = 'load-bearing: restricting this directory would make grubbery painfully difficult to interface with from the outside — the server refuses it';
    }
    c.appendChild(sb);
  }

  // which dir the open weir modal writes to (the top bar edits the current dir;
  // the column edits the clicked row's dir). Reset by every renderWeir call.
  let weirEndpoint = here;
  // how to re-render the open modal after a load() — the top bar re-reads the
  // current dir; the column re-reads its row from the freshly loaded children.
  let weirRefresh = () => renderWeir();

  // renderWeir(weir, dpath, editable, endpoint): the top bar calls it with no
  // args — the current dir's weir, editable, writing to `here`. The per-directory
  // column calls it with that row's weir and URL, so edits target that dir.
  function renderWeir(weir, dpath, editable, endpoint) {
    if (weir === undefined) weir = data.weir;
    if (dpath === undefined) dpath = dirPath;
    if (editable === undefined) editable = true;
    weirEndpoint = endpoint || here;
    $('w-path').textContent = dpath;
    const roads = $('m-weir-roads');
    roads.textContent = '';
    $('m-weir-clear').style.display = (editable && weir) ? '' : 'none';
    $('m-weir-make').style.display = (editable && !weir) ? '' : 'none';
    if (!weir) {
      const p = document.createElement('div');
      p.className = 'w-none';
      p.textContent = editable
        ? 'unrestricted — no weir. Restricting starts fully closed; open it road by road.'
        : 'unrestricted — no weir on this directory.';
      roads.appendChild(p);
      return;
    }
    for (const cat of ['write', 'poke', 'read']) {
      const row = document.createElement('div');
      row.className = 'w-cat';
      const k = document.createElement('span');
      k.className = 'w-k';
      k.textContent = cat;
      const rs = document.createElement('div');
      rs.className = 'w-roads';
      for (const rd of (weir[cat] || [])) {
        const s = document.createElement('span');
        s.className = 'weir-road';
        s.append(rd);
        if (editable) {
          const x = document.createElement('button');
          x.textContent = '×';
          x.title = 'remove road';
          x.addEventListener('click', () =>
            post({ action: 'del-weir-road', category: cat, 'road-path': rd }, weirEndpoint));
          s.appendChild(x);
        }
        rs.appendChild(s);
      }
      if (editable) {
        const plus = document.createElement('button');
        plus.className = 'w-plus';
        plus.textContent = '+';
        plus.title = 'add ' + cat + ' road';
        plus.addEventListener('click', () => {
          const inp = document.createElement('input');
          inp.className = 'w-inline';
          inp.placeholder = '/path or /path/';
          inp.spellcheck = false;
          rs.replaceChild(inp, plus);
          inp.focus();
          const done = () => { if (inp.parentNode) rs.replaceChild(plus, inp); };
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && inp.value.trim()) {
              post({ action: 'add-weir-road', category: cat, 'road-path': inp.value.trim() }, weirEndpoint);
              done();
            }
            if (e.key === 'Escape') done();
          });
          inp.addEventListener('blur', done);
        });
        rs.appendChild(plus);
      }
      row.append(k, rs);
      roads.appendChild(row);
    }
  }

  function renderBang() {
    const b = $('bang');
    if (!data.bang) { b.style.display = 'none'; return; }
    b.style.display = '';
    b.textContent = 'nexus crashed — click for details';
    b.onclick = () => showBoom(data.bang);
  }

  // ---- actions ----
  async function post(params, dir) {
    try {
      const r = await fetch(dir || here, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        redirect: 'manual',
        body: new URLSearchParams(params),
      });
      if (r.status >= 400) { toast(await r.text() || 'failed (' + r.status + ')', true); return; }
      toast('done ✓');
      load();
    } catch (e) { toast('failed: ' + e, true); }
  }

  async function upload(files, withPaths) {
    if (!files.length) return;
    const fd = new FormData();
    for (const f of files)
      fd.append('file', f, (withPaths && f.webkitRelativePath) || f.name);
    toast('uploading…');
    try {
      const r = await fetch(here, { method: 'POST', redirect: 'manual', body: fd });
      if (r.status >= 400) { toast(await r.text() || 'upload failed', true); return; }
      toast('uploaded ✓');
      load();
    } catch (e) { toast('upload failed: ' + e, true); }
  }

  // ---- dialogs ----
  function ask(title, initial, fn) {
    $('ask-title').textContent = title;
    const inp = $('ask-input');
    inp.value = initial;
    const go = $('ask-go');
    const done = () => { $('ask-modal').close(); fn(inp.value.trim()); };
    go.onclick = done;
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(); };
    $('ask-modal').show();
    inp.focus();
    inp.select();
  }

  function showBoom(text) {
    $('boom-text').textContent = text;
    $('boom-modal').show();
  }

  function renderManage() {
    $('mi-reload').style.display = (data.nexus && data.nexus.display !== '-') ? '' : 'none';
    $('mi-ghosts').textContent = traceOn ? 'Stop trace' : 'Trace';
  }

  // create-modals default to `here`; a directory's own right-click actions
  // (new-folder/new-nexus/new-file/new-symlink) pass that directory's own
  // path instead, so the thing they create lands under the row you clicked,
  // not under whatever directory the page happens to be showing
  let createTarget = here;
  const CREATE_TITLES = {
    'folder-modal': 'new folder', 'nexus-modal': 'new nexus',
    'file-modal': 'new file', 'symlink-modal': 'new symlink',
  };
  function openModal(id, focus, targetDir) {
    createTarget = targetDir || here;
    const label = CREATE_TITLES[id];
    if (label) {
      $(id).querySelector('.m-title').textContent = createTarget === here
        ? label : label + ' in ' + rel(createTarget);
    }
    $(id).show();
    if (focus) { $(focus).focus(); }
  }
  $('mi-folder').addEventListener('click', () => openModal('folder-modal', 'm-folder'));
  $('mi-nexus').addEventListener('click', () => openModal('nexus-modal', 'm-nexus-name'));
  $('mi-file').addEventListener('click', () => openModal('file-modal', 'm-file-name'));
  $('mi-symlink').addEventListener('click', () => openModal('symlink-modal', 'm-link'));
  $('mi-upload').addEventListener('click', () => openModal('upload-modal'));
  $('mi-upload-dir').addEventListener('click', () => openModal('upload-dir-modal'));
  $('mi-download').addEventListener('click', () => { location.href = here + '?download=tar'; });
  $('mi-ghosts').addEventListener('click', () => { traceOn = !traceOn; load(); });
  $('mi-reload').addEventListener('click', () => post({ action: 'reload-nexus' }));
  $('m-weir-make').addEventListener('click', () => post({ action: 'make-weir' }, weirEndpoint));
  $('m-weir-clear').addEventListener('click', () =>
    confirm('Remove weir? This gives unrestricted access.') &&
    post({ action: 'clear-weir' }, weirEndpoint));
  $('m-folder-go').addEventListener('click', () => {
    const n = $('m-folder').value.trim();
    if (!n) return;
    post({ action: 'create-folder', foldername: n }, createTarget);
    $('m-folder').value = '';
    $('folder-modal').close();
  });
  $('m-folder').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-folder-go').click(); });
  $('m-nexus-go').addEventListener('click', () => {
    const n = $('m-nexus-name').value.trim();
    const neck = $('m-nexus-neck').value.trim();
    if (!n) return;
    post({ action: 'create-nexus', foldername: n, ...(neck ? { neck } : {}) }, createTarget);
    $('m-nexus-name').value = '';
    $('m-nexus-neck').value = '';
    $('nexus-modal').close();
  });
  $('m-nexus-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-nexus-go').click(); });
  $('m-nexus-neck').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-nexus-go').click(); });
  $('m-file-go').addEventListener('click', () => {
    const n = $('m-file-name').value.trim();
    if (!n) return;
    const blot = $('m-file-blot').value.trim();
    post({ action: 'create-file', filename: n, ...(blot ? { blot } : {}) }, createTarget);
    $('m-file-name').value = '';
    $('m-file-blot').value = '';
    $('file-modal').close();
  });
  $('m-file-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-file-go').click(); });
  $('m-file-blot').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('m-file-go').click(); });
  $('m-link-go').addEventListener('click', () => {
    const n = $('m-link').value.trim(), t = $('m-target').value.trim();
    if (!(n && t)) return;
    post({ action: 'create-symlink', linkname: n, target: t }, createTarget);
    $('symlink-modal').close();
  });
  function wirePicker(pick, input, label, what) {
    $(pick).addEventListener('click', () => $(input).click());
    $(input).addEventListener('change', () => {
      const n = $(input).files.length;
      $(label).textContent = n === 0 ? 'nothing chosen'
        : n === 1 ? $(input).files[0].name
        : n + ' ' + what;
    });
  }
  wirePicker('m-files-pick', 'm-files', 'm-files-n', 'files');
  wirePicker('m-dir-pick', 'm-dir', 'm-dir-n', 'files in directory');
  $('m-files-go').addEventListener('click', () => {
    upload([...$('m-files').files], false);
    $('upload-modal').close();
  });
  $('m-dir-go').addEventListener('click', () => {
    upload([...$('m-dir').files], true);
    $('upload-dir-modal').close();
  });

  // ---- context menu ----
  const ctx = $('ctx-menu');
  const CTX_MAP = {
    folder: 'folder-modal', nexus: 'nexus-modal', file: 'file-modal',
    symlink: 'symlink-modal', upload: 'upload-modal', 'upload-dir': 'upload-dir-modal',
  };
  const CTX_FOCUS = {
    folder: 'm-folder', nexus: 'm-nexus-name', file: 'm-file-name', symlink: 'm-link',
  };
  ctx.querySelectorAll('[data-ctx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.ctx;
      openModal(CTX_MAP[k], CTX_FOCUS[k]);
    });
  });

  function showCtx(x, y) {
    ctx.style.display = '';
    ctx.style.left = x + 'px';
    ctx.style.top = y + 'px';
    ctx.removeAttribute('flip');
    ctx.open();
  }

  function showItemCtx(item, x, y) {
    const acts = ft.actions(item);
    if (!acts || !acts.length) return;
    ctx.querySelectorAll('[data-item-act]').forEach(b => b.remove());
    ctx.querySelectorAll('[data-ctx]').forEach(b => { b.style.display = 'none'; });
    const target = view === 'list' ? ft : fg;
    for (const a of acts) {
      const b = document.createElement('button');
      b.className = 'mi';
      if (a.danger) b.classList.add('danger');
      b.textContent = a.label;
      b.setAttribute('data-item-act', '');
      b.addEventListener('click', () => {
        target.dispatchEvent(new CustomEvent('ft-action', {
          bubbles: true, composed: true,
          detail: { action: a.action, item },
        }));
      });
      ctx.appendChild(b);
    }
    showCtx(x, y);
  }

  root.addEventListener('contextmenu', (e) => {
    // only a listing gets the explorer's menu; anywhere else (a rendered
    // viewer, a pane bar, whitespace) keeps the browser's own right-click
    if (!e.target.closest('file-table, file-grid') || e.target.closest('drop-menu, modal-dialog, #bar')) return;
    e.preventDefault();
    const hit = e.composedPath().find(el => el.__item);
    if (hit) {
      showItemCtx(hit.__item, e.clientX, e.clientY);
      return;
    }
    // whitespace: show dir actions, hide any leftover item actions
    ctx.querySelectorAll('[data-item-act]').forEach(b => b.remove());
    ctx.querySelectorAll('[data-ctx]').forEach(b => { b.style.display = ''; });
    showCtx(e.clientX, e.clientY);
  });
  ctx.addEventListener('dm-close', () => {
    ctx.style.display = 'none';
    // clean up item actions on close
    ctx.querySelectorAll('[data-item-act]').forEach(b => b.remove());
    ctx.querySelectorAll('[data-ctx]').forEach(b => { b.style.display = ''; });
  });

  // ---- snaps: pictures of the page for tools on the ship ----
  // A tool writes snaps/<id>.json {session, moment} under the explorer; the
  // page attached to that session, the only thing that can see it, renders
  // the pane showing that moment (or the whole workspace when none does) to
  // a PNG. It uploads <id>.answer.json first, saying what it drew
  // ({session, client, wanted, found, pictured, width, height}), then
  // <id>.png; the tool awaits the png, reads the answer, and culls all
  // three. One session has one attached client, so one page answers; a
  // passive mirror and every other session stay quiet.
  const SNAPS = '/apps/shell/explorer/snaps/';
  let h2c = null;
  function html2canvasLoad() {
    if (h2c) return h2c;
    return h2c = new Promise((res, rej) => {
      if (window.html2canvas) return res(window.html2canvas);
      const s = document.createElement('script');
      s.src = PREFIX + '/apps/shell/ui/explorer/html2canvas.min.js';
      s.onload = () => res(window.html2canvas);
      s.onerror = () => { h2c = null; rej(new Error('html2canvas did not load')); };
      document.head.appendChild(s);
    });
  }
  // the pane whose content shows `moment`: the exact moment first, else the
  // same place under other ?args
  function psPaneShowing(ps, moment) {
    if (!moment) return null;
    const want = psNs(moment);
    let near = null;
    for (const body of ps.querySelectorAll('.ps-pane-body')) {
      const el = body.firstChild; if (!el || !el._moment) continue;
      const pane = body.closest('.ps-pane');
      if (el._moment === moment) return pane;
      if (!near && psNs(el._moment) === want) near = pane;
    }
    return near;
  }
  function psSnaps(ps, mine) {
    const upload = async (name, blob) => {
      const fd = new FormData(); fd.append('file', blob, name);
      const r = await fetch(PREFIX + SNAPS.replace(/\/$/, ''), { method: 'POST', body: fd, redirect: 'manual' });
      if (r.status >= 400) throw new Error('upload ' + name + ' ' + r.status);
    };
    live([{ road: SNAPS, body: true }], async (ev) => {
      if (ev.kind !== 'new' || !ev.path.endsWith('.json') || ev.path.endsWith('.answer.json')) return;
      const id = ev.path.slice(SNAPS.length, -5);
      const req = ev.body && typeof ev.body === 'object' ? ev.body : {};
      const session = String(req.session || '');
      const client = mine(session);
      if (!client) return;
      const moment = String(req.moment || '');
      try {
        const render = await html2canvasLoad();
        const pane = psPaneShowing(ps, moment);
        const target = pane || ps;
        const w = target.getBoundingClientRect().width || 1;
        const canvas = await render(target, { useCORS: true, logging: false, backgroundColor: 'var(--ws-ground, #ffffff)', scale: Math.min(1, 1600 / w) });
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        const answer = { session, client, wanted: moment, found: !!pane, pictured: pane ? moment : 'workspace', width: canvas.width, height: canvas.height };
        await upload(id + '.answer.json', new Blob([JSON.stringify(answer)], { type: 'application/json' }));
        await upload(id + '.png', blob);
      } catch (e) { toast('snap failed: ' + (e && e.message || e), true); }
    }, null);
  }

  // ---- terminal panes: a dill session as a document of lines (explorer.hoon +handle-term) ----
  // A session grub /sys/dill/sessions/<name> holds one version per blit batch
  // dill emitted. dill's output is line-oriented: drum edits the ONE line
  // the cursor is on (hop sets the column, put/klr write at it, wyp wipes
  // it) and commits it with nel. So a session renders as what it is: a
  // scrollable document of committed lines, wrapping to the pane, with the
  // live line last and the cursor in it. No grid, no emulator, nothing to
  // size — the browser lays out, wraps, scrolls, selects and copies.
  // The pane replays the last batches for history (with the slogs from the
  // same span of time), then follows the grub and fetches each new batch BY
  // VERSION, so none is missed when several land between stream events.
  // Slogs — dill's %logs told for a named session, and the runtime's
  // /~_~/slog stream for every pane (~&, printfs, crash traces: those go to
  // the tty and that stream, never through dill) — go in above the live
  // line, grey italic. Keys go back as belts through /grubbery/explorer/term.
  const TERM = PREFIX.replace(/\/ball$/, '/explorer') + '/term';
  const SESSIONS = '/sys/dill/sessions/';
  const LOGS = '/sys/dill/logs.dill-told';
  const termUrl = (session, q) => TERM + '?session=' + encodeURIComponent(session) + q;
  // the runtime's slog stream: one connection per page, every terminal pane
  // hears it; the stream has no history, so a pane shows them from when it
  // opened. (vere drops the priority, so there is no red/yellow/green.)
  const slogStream = (() => {
    const subs = new Set(); let started = false;
    async function connect() {
      if (started) return; started = true;
      let backoff = 1000;
      for (;;) {
        try {
          const r = await fetch('/~_~/slog', { headers: { Accept: 'text/event-stream' }, cache: 'no-store' });
          if (!r.ok || !r.body) throw new Error('slog ' + r.status);
          backoff = 1000;
          const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
          for (;;) {
            const c = await rd.read(); if (c.done) break;
            buf += dec.decode(c.value, { stream: true });
            const blocks = buf.split('\n\n'); buf = blocks.pop();
            for (const b of blocks) {
              const lines = b.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, ''));
              if (lines.length) for (const s of subs) { try { s(lines); } catch (_) {} }
            }
          }
        } catch (_) { /* reconnect */ }
        await new Promise((res) => setTimeout(res, backoff)); backoff = Math.min(backoff * 2, 15000);
      }
    }
    return (fn) => { subs.add(fn); connect(); return () => subs.delete(fn); };
  })();
  // a styled run's css, from the dill-blit mark's stye {deco, back, fore}
  const TINT = { k: 'var(--ws-ink, #1f2328)', r: 'var(--ws-bad, #cf222e)', g: '#1a7f37', y: '#9a6700', b: 'var(--ws-link, #0969da)', m: '#8250df', c: '#1b7c83', w: '#6e7781' };
  const tintCss = (t) => t == null ? null : typeof t === 'string' ? (TINT[t] || null) : 'rgb(' + ((t.r || 0) % 256) + ',' + ((t.g || 0) % 256) + ',' + ((t.b || 0) % 256) + ')';
  function styleOf(s) {
    if (!s) return '';
    const parts = [];
    (s.deco || []).forEach((d) => { if (d === 'br') parts.push('font-weight:600'); else if (d === 'un') parts.push('text-decoration:underline'); else if (d === 'bl') parts.push('opacity:.7'); });
    const f = tintCss(s.fore), b = tintCss(s.back);
    if (f) parts.push('color:' + f);
    if (b) parts.push('background:' + b);
    return parts.join(';');
  }
  const SLOG_CSS = 'color:#6e7781;font-style:italic';
  const toldLines = (told) => {
    if (!told || typeof told !== 'object') return [];
    let lines = told.type === 'text' ? [String(told.text || '')] : (told.lines || []).map(String);
    if (told.type === 'crud') { if (!lines.length) return []; lines = ['ERROR [' + (told.tag || '') + ']:'].concat(lines); }   // the grub's seed is an empty crud
    return lines;
  };
  // the screen: committed lines, the live line last, a cursor column in it.
  // Each line is cells {ch, css}; a slog line is marked. Renders into `doc`
  // incrementally: only lines from the first changed one are redrawn.
  function makeScreen(doc, host) {
    const MAX = 5000;
    const lines = [];                                         // {cells, slog?, dom?}
    let col = 0, dirty = 0, focused = false;
    const live = () => { if (!lines.length) { lines.push({ cells: [] }); touch(lines.length - 1); } return lines[lines.length - 1]; };
    const touch = (i) => { if (i < dirty) dirty = i; };
    const write = (text, css) => {
      const l = live(); touch(lines.length - 1);
      while (l.cells.length < col) l.cells.push({ ch: ' ', css: '' });
      for (const ch of [...text]) { l.cells[col] = { ch, css }; col++; }
    };
    const apply = (b) => {
      if (!b || typeof b !== 'object') return;
      switch (b.type) {
        case 'mor': (b.blits || []).forEach(apply); break;
        case 'hop': { const p = b.pos; col = typeof p === 'number' ? p : ((p && p.x) || 0); live(); touch(lines.length - 1); break; }
        case 'put': write(b.text || '', ''); break;
        case 'klr': (b.stub || []).forEach((s) => write(s.text || '', styleOf(s.stye))); break;
        case 'wyp': live().cells.length = 0; col = 0; touch(lines.length - 1); break;
        case 'nel': live(); lines.push({ cells: [] }); col = 0; touch(lines.length - 2); break;
        case 'clr': live(); break;                            // dill clears on resize/open and redraws the prompt: a document has nothing to clear
        case 'url': if (b.url) try { window.open(b.url); } catch (_) {} break;
        default: break;                                       // bel, sag, sav
      }
    };
    const slog = (text) => { live(); lines.splice(lines.length - 1, 0, { cells: [...text].map((ch) => ({ ch, css: SLOG_CSS })), slog: true }); touch(lines.length - 2); };
    const render = (l, isLive) => {
      const d = l.dom || (l.dom = document.createElement('div'));
      d.className = 'tm-line' + (l.slog ? ' tm-slog' : '') + (isLive ? ' tm-live' : '');
      d.textContent = '';
      const cells = l.cells, n = isLive ? Math.max(cells.length, col + 1) : cells.length;
      let i = 0;
      while (i < n) {
        const c = cells[i] || { ch: ' ', css: '' };
        if (isLive && i === col) { const cur = document.createElement('span'); cur.className = 'tm-cursor' + (focused ? '' : ' tm-blur'); cur.textContent = c.ch; d.appendChild(cur); i++; continue; }
        let j = i, text = '';
        while (j < n && !(isLive && j === col) && (cells[j] || { css: '' }).css === c.css) { text += (cells[j] || { ch: ' ' }).ch; j++; }
        const sp = document.createElement('span'); if (c.css) sp.style.cssText = c.css; sp.textContent = text; d.appendChild(sp);
        i = j;
      }
      if (!n) d.appendChild(document.createTextNode('​'));   // an empty line keeps its height
      return d;
    };
    const flush = () => {
      const pinned = host.scrollHeight - host.scrollTop - host.clientHeight < 24;
      if (lines.length > MAX) { const drop = lines.splice(0, lines.length - MAX); drop.forEach((l) => l.dom && l.dom.remove()); dirty = 0; }
      for (let i = dirty; i < lines.length; i++) {
        const d = render(lines[i], i === lines.length - 1);
        const before = i + 1 < lines.length ? lines[i + 1].dom : null;
        if (d.parentNode !== doc || (before && d.nextSibling !== before)) doc.insertBefore(d, before && before.parentNode === doc ? before : null);
      }
      dirty = lines.length;
      if (pinned) host.scrollTop = host.scrollHeight;
    };
    const clear = () => { lines.forEach((l) => l.dom && l.dom.remove()); lines.length = 0; col = 0; dirty = 0; };
    const focus = (f) => { focused = f; if (lines.length) { touch(lines.length - 1); flush(); } };
    return { apply, slog, flush, clear, focus };
  }
  // a key as a belt: dill's shapes (see explorer.hoon +json-to-belt).
  // ⌘ stays the browser's (copy, paste, tabs); ⌥ is dill's %met; ctrl is
  // %ctl except ctrl-d, which would end the session.
  function keyBelt(e) {
    if (e.isComposing) return null;
    const k = e.key;
    if (e.metaKey) return null;
    if (k === 'Enter') return 'ret';
    if (k === 'Backspace') return e.altKey ? { mod: { mod: 'met', key: 'bac' } } : 'bac';
    if (k === 'Delete') return 'del';
    if (k === 'Tab') return { txt: '  ' };
    if (k === 'ArrowUp') return { aro: 'u' };
    if (k === 'ArrowDown') return { aro: 'd' };
    if (k === 'ArrowLeft') return { aro: 'l' };
    if (k === 'ArrowRight') return { aro: 'r' };
    if (k === 'Escape') return null;
    if (k.length === 1) {
      if (e.ctrlKey) { const c = k.toLowerCase(); return c === 'd' ? null : { mod: { mod: 'ctl', key: c } }; }
      if (e.altKey) return { mod: { mod: 'met', key: k } };
      return k;
    }
    return null;
  }
  let termCss = false;
  function termChrome() {
    if (termCss) return; termCss = true;
    const s = document.createElement('style');
    s.textContent =
      '.tm-doc{min-height:100%;box-sizing:border-box;padding:6px 10px 8px;display:flex;flex-direction:column;justify-content:flex-end;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328);font:13px/1.4 "SF Mono",Menlo,Consolas,"Roboto Mono","Courier New",monospace;cursor:text}' +
      '.tm-line{white-space:pre-wrap;word-break:break-all;min-height:1.4em}' +
      '.tm-cursor{background:var(--ws-ink, #1f2328);color:var(--ws-ground, #fff);border-radius:1px}' +
      '.tm-cursor.tm-blur{background:transparent;color:inherit;box-shadow:inset 0 0 0 1px var(--ws-dim, #8c959f)}' +
      '.tm-input{position:absolute;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;resize:none;overflow:hidden}';
    document.head.appendChild(s);
  }
  function psTerminal(ps, paneId, el, ns, abs, session, args) {
    termChrome();
    psClear(el);
    el.style.overflow = 'auto';
    el.style.position = 'relative';
    const doc = document.createElement('div'); doc.className = 'tm-doc';
    const inp = document.createElement('textarea'); inp.className = 'tm-input'; inp.setAttribute('aria-label', 'terminal input'); inp.autocapitalize = 'off'; inp.spellcheck = false;
    inp.dataset.focus = '1';                                        // gmux lands the keyboard here when the pane is selected (focusContent); arrows then reach dill, not the workspace
    el.append(inp, doc);
    const screen = makeScreen(doc, el);
    const own = session !== '';                                    // a named session: this pane sizes it, once
    const post = (body) => fetch(TERM, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ session }, body)) })
      .then(async (r) => { if (!r.ok) { let why = 'term ' + r.status; try { why = (await r.json()).error || why; } catch (_) {} throw new Error(why); } });
    // dill's own width, for how drum lays the live line out: wide, so dill
    // does not fold lines the document wraps anyway. ?cols= overrides.
    const cols = (() => { const n = parseInt(args && args.cols, 10); return n >= 20 && n <= 500 ? n : 160; })();
    if (own) post({ blew: { w: cols, h: 40 } }).catch(() => {});
    const batch = (blits) => { blits.forEach(screen.apply); screen.flush(); };
    const slog = (told) => { const ls = toldLines(told); if (!ls.length) return; ls.forEach(screen.slog); screen.flush(); };
    // history, then each new batch by version; reads are serialized so a
    // burst of events is one read after another, never two at once
    let cur = 0, chain = Promise.resolve();
    const play = (d) => {
      // dill prints the slogs into the default session itself; a grey copy
      // there would double every line. A named session sees them only here.
      const items = (d.versions || []).map((v) => ({ da: v.da || 0, v })).concat(own ? (d.logs || []).map((l) => ({ da: l.da || 0, l })) : []);
      items.sort((a, b) => a.da - b.da);
      items.forEach((it) => { if (it.v) { cur = Math.max(cur, it.v.ud || 0); (it.v.blits || []).forEach(screen.apply); } else toldLines(it.l.told).forEach(screen.slog); });
      if (typeof d.cur === 'number') cur = Math.max(cur, d.cur);
      screen.flush();
    };
    const pull = (first) => chain = chain.then(async () => {
      if (el._dead) return;
      const r = await fetch(termUrl(session, first ? '&last=300' : '&from=' + (cur + 1)), { cache: 'no-store' });
      if (r.status === 404) { psMarkDead(ps, el, ns, 'no such session'); return; }
      if (!r.ok) throw new Error('term ' + r.status);
      play(await r.json());
      if (first) el.scrollTop = el.scrollHeight;
    }).catch((e) => { if (first) toast('terminal: ' + (e && e.message || e), true); });
    pull(true);
    const send = (belts) => belts.forEach((b) => post({ belt: b }).catch((e) => toast('terminal: ' + (e && e.message || e), true)));
    // the keyboard is either IN the prompt (arrows are dojo's history) or
    // on the pane (arrows scroll the document): Escape steps out, prefix+i
    // or a click steps back in; PageUp/PageDown scroll from either place
    el.tabIndex = -1;
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); inp.blur(); el.focus({ preventScroll: true }); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); el.scrollBy({ top: (e.key === 'PageUp' ? -1 : 1) * el.clientHeight * 0.9 }); return; }
      const b = keyBelt(e); if (b == null) return; e.preventDefault(); send([b]);
    });
    inp.addEventListener('compositionend', (e) => { if (e.data) send([{ txt: e.data }]); inp.value = ''; });
    inp.addEventListener('input', () => { if (!inp.value) return; const v = inp.value; inp.value = ''; if (v.length) send([v.length === 1 ? v : { txt: v }]); });   // what keydown did not take: dead keys, mobile
    inp.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text'); if (t) send([{ txt: t.replace(/\r?\n/g, ' ') }]); });
    inp.addEventListener('focus', () => screen.focus(true));
    inp.addEventListener('blur', () => screen.focus(false));
    // a click focuses the input unless it is selecting text; the pane keeps
    // native selection and copy
    el.addEventListener('mouseup', () => { const sel = window.getSelection(); if (!sel || sel.isCollapsed) inp.focus({ preventScroll: true }); });
    const unslog = slogStream((lines) => { lines.forEach(screen.slog); screen.flush(); });
    el._fv = {
      destroy() { el._dead = true; unslog(); },
      onUpdate(ev) {
        if (ev.road === LOGS) { if (own && ev.body && typeof ev.body === 'object') slog(ev.body); return; }
        if (!own || ev.path === abs) pull(false);                      // a named session follows its own grub; the default follows the dir
      },
    };
    el._menu = () => [
      { label: 'New terminal…', run: () => go(el, PREFIX + SESSIONS.replace(/\/$/, '') + '?view=term-new', 'dir') },
      { label: 'Clear', run: () => { screen.clear(); screen.flush(); } },
      own ? { label: 'Close session', danger: true, run: () => post({ shut: true }).then(() => ps.back(paneId)).catch((e) => toast('terminal: ' + (e && e.message || e), true)) } : null,
    ].filter(Boolean);
    // the session's grub by name (the default session's is the empty name
    // under the dir, so the dir is followed for it) and the slog stream
    paneLive(ps, el, own ? [{ road: abs }, { road: LOGS, body: true }] : [{ road: SESSIONS }]);
    // the keystrokes go to the hidden input: mark it, and psLanded decides
    // whether this pane may take the keyboard (not a terminal restoring
    // beside the pane you are in)
    inp.setAttribute('data-focus', '');
    psLanded(ps, el);
  }

  // ---- toast ----
  let toastTimer = null;
  function toast(msg, err) {
    // the pane workspace drops the finder's chrome; the toast is the one piece
    // the workspace keeps, so it is rebuilt here when missing
    let s = $('status');
    if (!s) { s = document.createElement('div'); s.id = 'status'; root.appendChild(s); }
    // an error sits for six seconds, and a workspace stacks one toast per pane
    // over the same spot, so a click takes one away now. The element arrives
    // either from the component's markup or from the line above, so the
    // handler is bound on first use rather than where it is built
    if (!s.dataset.dismissable) {
      s.dataset.dismissable = '1';
      s.title = 'dismiss';
      s.addEventListener('click', () => { clearTimeout(toastTimer); s.style.display = 'none'; });
    }
    s.textContent = msg;
    s.className = err ? 'err' : '';
    s.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { s.style.display = 'none'; }, err ? 6000 : 2000);
  }

  // the workspace endpoint (/grubbery/explorer): the sessions page, and a
  // session's panes full-screen under /s/<name>
  const SESSION_API = PREFIX.replace(/\/ball$/, '/explorer') + '/session';
  const SESSIONS_DIR = '/apps/shell/explorer/sessions/';
  // ---- the session protocol: every client of a workspace speaks it ----
  // The session grub is the record. A client attaches (taking over whoever
  // held it), restores the spec, applies the ops waiting in it, and from then
  // on writes back every change its model announces, carrying the ids of the
  // ops it applied. The grub is followed: a change brings either ops to apply
  // or the news that someone else attached, and then this client goes passive
  // and mirrors what the driver writes until it takes over again.
  // `settled` is the renderer's cue that the model changed under it.
  // A session belongs to a room when nautilus is the host: the record lives
  // in the room, not under /explorer/sessions, and the room is what names
  // it. Everything else about the protocol is the same, so only where the
  // record sits and how the api addresses it differ.
  function sessionClient(ps, root, sessionName, settled, room) {
    settled = settled || function () {};
    // The session grub is the record. We attach (taking over any other tab),
    // restore its spec, apply the ops waiting in it, and from then on: every
    // change gmux announces is written back (debounced) with the ids of the
    // ops applied; the grub is followed, and a change of it brings either
    // ops to apply (an agent's, another sender's) or the news that another
    // client attached — then this tab goes passive until it takes over again.
    const clientId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    const sessionRoad = room
      ? '/apps/shell/nautilus/at/' + room + '/session.json'
      : SESSIONS_DIR + sessionName + '.json';
    const whose = room ? { room } : { name: sessionName };
    const api = (body) => fetch(SESSION_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, whose, body)) })
      .then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
    let attached = false, passive = false, ver = 0, mirrored = null;
    const appliedIds = new Set(); let toReport = [];
    const banner = document.createElement('div');
    banner.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:50;background:#fff8c5;color:#4d2d00;border:1px solid #d4a72c;border-radius:8px;padding:8px 14px;font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.12);display:none;gap:12px;align-items:center';
    root.appendChild(banner);
    const say = (text, action, run) => { banner.textContent = ''; banner.style.display = 'flex'; banner.appendChild(document.createTextNode(text)); if (action) { const b = document.createElement('button'); b.textContent = action; b.style.cssText = 'font:inherit;font-weight:600;padding:3px 10px;border-radius:6px;border:1px solid #b08800;background:var(--ws-ground, #fff);cursor:pointer'; b.addEventListener('click', run); banner.appendChild(b); } const x = document.createElement('button'); x.textContent = '×'; x.title = 'dismiss'; x.style.cssText = 'font:inherit;border:0;background:none;cursor:pointer;color:inherit'; x.addEventListener('click', () => { banner.style.display = 'none'; }); banner.appendChild(x); };
    const doOp = (op) => {
      const t = op && op.type;
      if (t === 'open' && typeof op.path === 'string') { if (op.where === 'here') ps.navigate(null, op.path); else ps.open(op.path, 'beside'); }
      else if (t === 'close' && typeof op.path === 'string') { const want = psNs(op.path); for (const p of ps.querySelectorAll('.ps-pane[data-pane-id]')) { const id = p.dataset.paneId, cur = ps.pathOf(id); if (cur && psNs(cur) === want) { ps.closeLeaf(id); break; } } }
      else if (t === 'layout' && op.spec && typeof op.spec === 'object') { ps.restore(op.spec); settled(); }
      else if (t === 'split') { if (op.dir === 'down') ps.splitDown(); else ps.splitRight(); }
      else if (t === 'collapse') ps.collapse();
    };
    const applyOps = (ops) => {
      if (!Array.isArray(ops)) return;
      for (const op of ops) { if (!op || typeof op.id !== 'number' || appliedIds.has(op.id)) continue; appliedIds.add(op.id); toReport.push(op.id); try { doOp(op); } catch (e) { toast('session op failed: ' + (e && e.message || e), true); } }
      if (toReport.length) writeBack();
    };
    let wbTimer = null, wbChain = Promise.resolve();
    const writeBack = () => { if (!attached || passive) return; clearTimeout(wbTimer); wbTimer = setTimeout(() => { wbChain = wbChain.then(async () => {
      if (!attached || passive) return;
      const applied = toReport; toReport = [];
      const r = await api({ client: clientId, spec: ps.serialize(), applied });
      if (r.status === 409) { goPassive(r.json); return; }
      if (r.status !== 200 || !r.json) { toast('session: write failed (' + r.status + ')', true); toReport = applied.concat(toReport); return; }
      ver = r.json.ver || ver;
    }).catch(() => {}); }, 250); };
    const goPassive = (st) => {
      if (passive) return;
      passive = true;
      // what this tab shows IS the spec it last wrote: a mirror that finds
      // the same spec in the grub has nothing to rebuild
      if (mirrored == null) mirrored = sansCursor(ps.serialize());
      const who = st && st.client && st.client.since ? new Date(st.client.since).toLocaleTimeString() : '';
      say('This session is now open in another tab' + (who ? ' (since ' + who + ')' : '') + '. This tab is passive.', 'Take over', attach);
    };
    // while attaching, the workspace sits under the same waiting block a pane
    // shows while it fetches; a failed attach leaves it there, stopped
    const cover = document.createElement('div');
    const covering = (text, sub, fail) => { (fail ? psWaitFail : psWait)(cover, text, sub); cover.style.cssText = 'position:absolute;inset:0;z-index:40'; if (!cover.parentNode) root.appendChild(cover); };
    root.style.position = 'relative';
    // the spec without the selection, keys in one order (the ship writes
    // json in its own order): what a rebuild would change
    const canon = (o) => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']'
      : (o && typeof o === 'object') ? '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}'
      : JSON.stringify(o);
    const sansCursor = (sp) => { const c = Object.assign({}, sp); delete c.cursor; return canon(c); };
    const attach = async () => {
      banner.style.display = 'none';
      // a passive tab taking over already shows the spec it mirrored: no
      // cover, no rebuild, it just becomes the driver where it stands
      const standing = mirrored != null;
      if (!standing) covering('attaching', sessionName);
      const r = await api({ attach: clientId });
      if (r.status !== 200 || !r.json) { covering('could not attach to this session', 'http ' + r.status, true); say('Could not attach to session "' + sessionName + '" (' + r.status + ').', 'Sessions', () => { location.href = '/grubbery/explorer'; }); return; }
      cover.remove();
      const st = r.json;
      const same = standing && st.spec && typeof st.spec === 'object' && sansCursor(st.spec) === mirrored;
      passive = false; attached = true; ver = st.ver || 0; mirrored = null;
      if (same) { if (typeof st.spec.cursor === 'string' && st.spec.cursor !== ps.cursorAddr()) ps.cursorToAddr(st.spec.cursor); }
      else if (st.spec && typeof st.spec === 'object') { await prefetchSpec(st.spec); ps.restore(st.spec); }
      else if (typeof st.layout === 'string' && st.layout) {
        ps.open('/', 'here');
        try { const spec = await fetch(psUrl(st.layout), { cache: 'no-store' }).then((x) => x.ok ? x.json() : Promise.reject(x.status)); ps.replaceWithLayout(ps.cursor.id, spec, st.layout); } catch (e) { toast('layout did not load: ' + e, true); }
      } else ps.open('/', 'here');
      settled();
      applyOps(st.ops);
      writeBack();
    };
    ps.addEventListener('gmux-change', () => writeBack());
    live([{ road: sessionRoad, body: true }], (ev) => {
      if (ev.kind === 'del') { attached = false; say('Session "' + sessionName + '" was deleted.', 'Sessions', () => { location.href = '/grubbery/explorer'; }); return; }
      const st = ev.body; if (!st || typeof st !== 'object') return;
      if (st.client && st.client.id && st.client.id !== clientId) {
        // another tab drives: this one mirrors what it writes, read-only
        goPassive(st);
        if (!st.spec || typeof st.spec !== 'object') return;
        // only the selection moved → hop; anything else → rebuild from the spec
        const key = sansCursor(st.spec);
        if (key !== mirrored) { mirrored = key; ps.restore(st.spec); settled(); }
        else if (typeof st.spec.cursor === 'string' && st.spec.cursor !== ps.cursorAddr()) ps.cursorToAddr(st.spec.cursor);
        return;
      }
      if (!passive && attached) applyOps(st.ops);
    }, null);
    // leaving: the spec rides out WITH the detach. writeBack is debounced, so
    // a change made in the last quarter second before a reload or a close
    // would otherwise go with the timer and the session would come back a
    // move behind. One beacon, because a detach and a write are two different
    // pokes and only the last of them would hold.
    window.addEventListener('pagehide', () => {
      if (!attached || passive) return;
      clearTimeout(wbTimer);
      const body = { name: sessionName, detach: clientId, spec: ps.serialize() };
      try { navigator.sendBeacon(SESSION_API, new Blob([JSON.stringify(body)], { type: 'application/json' })); } catch (_) {}
    });
    return { attach: attach, writeBack: writeBack, active: () => (attached && !passive ? clientId : null) };
  }
  // ---- mobile: the palace through a phone-sized aperture ----
  // The same palace and the same session, walked instead of surveyed. A phone
  // cannot tile a workspace, so it shows ONE NODE of the tree at a time: a
  // leaf renders its content full screen, a container renders its subtree
  // stacked evenly down the phone. You swipe between the two sides of a
  // division (the left/top side is a left swipe, the right/bottom side a
  // right one), descend into what you are on, and climb back out.
  //
  // A tile drops a rung of fidelity as it gets smaller: content, then a name,
  // then the owning app's icon over its colour, then the colour alone. Below
  // the top rung a tile is a target, not a thing you use, so a tap descends
  // into it rather than reaching the content under your finger.
  //
  // It is a full client, not a viewer. Two choices a phone has no use for are
  // simply made for it: a division's orientation (everything stacks) and its
  // ratio (always even). Flipping the two sides still matters, since it
  // decides which way you swipe to reach them.
  //
  // The model is a HEADLESS gmux: it owns the tree, the splits, the history
  // and serialize/restore exactly as the desktop does, and never draws. Only
  // the drawing and the gestures here are new, so there is one implementation
  // of what a split is.
  const MB_LIVE = 140, MB_NAME = 36, MB_ICON = 20;      // rungs, by tile height
  const MB_BAR = 26;                                    // what a pane's own bar costs the body below it
  let mbCss = false;
  function mobileChrome() {
    if (mbCss) return; mbCss = true;
    const s = document.createElement('style');
    s.textContent =
            /* The field the tiles sit on, and a tile itself. The room shows through
         the field entirely and through a pane by --ws-pane, which is how the
         desktop is layered: the workspace behind the panes is the room, and
         every .ps-pane-body carries the mixed ground. Mobile had it the other
         way about -- the field mixed and the leaf a flat --ws-ground -- so a
         pane was opaque however the room's slider was set, and mixing BOTH
         would not have fixed it either: 0.82 over 0.82 is 0.97. */
      '.mb-body{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:pan-y;overscroll-behavior-x:none;background:transparent}' +
      // the swipe strip: the lateral gesture lives HERE, not over the content.
      // Across the body it fought everything at once — a scroller underneath,
      // a map that pans itself, and Chrome's own horizontal overscroll, which
      // navigates back and so (through popstate) moved the seat somewhere
      // unrelated. A strip we own takes none of that: touch-action none, no
      // content beneath it, nothing else that can claim it.
      '.mb-swipe{flex:none;height:26px;display:flex;align-items:center;justify-content:center;touch-action:none;overscroll-behavior:contain;background:var(--ws-raise, #f8f8f8);border-bottom:1px solid var(--ws-line, #e8e8e8);cursor:grab}' +
      '.mb-swipe:active{cursor:grabbing}' +
      '.mb-swipe .mb-dots{position:static;height:auto;gap:10px}' +
      // a division is a BOX its children sit inside, tinted a step darker with
      // depth, so three levels read as three levels and not as four stripes
      '.mb-split{position:relative;display:flex;flex-direction:column;gap:5px;height:100%;min-height:0;padding:5px;border-radius:11px;box-sizing:border-box}' +
      '.mb-split>*{flex:1;min-height:0}' +
      '.mb-leaf{position:relative;display:flex;flex-direction:column;overflow:hidden;height:100%;background:color-mix(in srgb, var(--ws-ground, #fff) calc(var(--ws-pane, 1) * 100%), transparent);border-radius:8px;border:1px solid var(--ws-line, #cdd5dd);box-sizing:border-box}' +
      // a pane that only holds other panes has no card of its own: its bar sits
      // straight on top of what it holds
      '.mb-leaf.mb-group{background:transparent;border:0;border-radius:0}' +
      '.mb-leaf.mb-group > .mb-head{border-radius:6px 6px 0 0}' +
      '.mb-leaf.mb-group > .mb-split{flex:1;min-height:0}' +
      // what a pane IS, said in colour: the owning app's tile colour, carried
      // on a strip when the content is live and over the whole tile when not
      // the pane head is part of the container, not a label stuck on content:
      // the same ground, border and ink as the bar at the bottom of the screen
      '.mb-head{position:relative;flex:0 0 auto;display:flex;align-items:stretch;gap:0;padding:0 7px;background:var(--ws-raise, #f6f8fa);border-bottom:1px solid var(--ws-line, #d0d7de);color:var(--ws-ink, #1f2328);font:600 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow-x:auto;scrollbar-width:none}' +
      '.mb-head::-webkit-scrollbar{display:none}' +
      '.mb-head .mb-g,.mb-head .mb-n{align-self:center;padding:4px 0}' +
      '.mb-head .mb-g{margin-right:6px}' +
      '.mb-tab{font-family:ui-monospace,Menlo,monospace;flex:0 0 auto;padding:6px 10px 4px;border-bottom:2px solid transparent;color:var(--ws-dim, #57606a);white-space:nowrap;max-width:42vw;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
      '.mb-tab.on{color:var(--ws-ink, #1f2328);border-bottom-color:var(--ws-ink, #1f2328)}' +
      '.mb-head .mb-g{font-size:12px;opacity:.9}' +
      '.mb-head .mb-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,Menlo,monospace}' +
      '.mb-content{flex:1;min-height:0;overflow:hidden;position:relative}' +
      '.mb-content>*{height:100%;overflow:auto}' +
      '.mb-tap{position:absolute;inset:0;z-index:5}' +
      '.mb-tile{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;overflow:hidden;color:var(--ws-ink,#fff);font:600 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:center;padding:6px}' +
      '.mb-tile .mb-sub{font:400 11px ui-monospace,Menlo,monospace;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:94%}' +
      '.mb-tile.mb-empty{background:var(--ws-raise, #f6f8fa);color:var(--ws-dim, #8c959f);border:1px dashed var(--ws-line, #cdd5dd);border-radius:7px;font-weight:400}' +
      '.mb-glyph{font-size:20px;line-height:1}' +
      '.mb-head .mb-tabn{margin-left:auto;flex:0 0 auto;font-weight:700;opacity:.9}' +

      '.mb-bars{flex:0 0 auto;border-top:1px solid var(--ws-line, #d0d7de);background:var(--ws-raise, #f6f8fa);font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.mb-row{position:relative;display:flex;align-items:center;gap:4px;padding:7px 9px}' +
      '.mb-row.mb-pathrow{padding-top:0;gap:6px}' +
      '.mb-bars button{font:inherit;font-size:15px;line-height:1;padding:8px 11px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328)}' +
      '.mb-bars button:disabled{opacity:.3}' +
      // which of a division's two sides you are on, and swipe is how you move
      '.mb-dots{display:flex;align-items:center;justify-content:center;gap:8px;pointer-events:none}' +
      '.mb-gap{flex:1}' +
      '.mb-dots button{width:9px;height:9px;padding:0;border:0;border-radius:50%;background:var(--ws-raise, #cdd5dd);pointer-events:none}' +
      '.mb-dots button.on{background:var(--ws-mid, #57606a)}' +
      '.mb-kind{flex:0 0 auto;width:10px;height:10px;border-radius:3px;background:var(--ws-raise, #cdd5dd)}' +
      '.mb-path{flex:1;min-width:0;font:12px ui-monospace,Menlo,monospace;padding:8px 9px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328)}' +
      '.mb-field{flex:1;min-width:0;display:flex;align-items:center}' +
      '.mb-field.ps-chipped{gap:5px;padding-left:5px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);overflow-x:auto;scrollbar-width:none}' +
      '.mb-field.ps-chipped::-webkit-scrollbar{display:none}' +
      '.mb-field.ps-chipped .mb-path{flex:1 0 auto;min-width:90px}' +
      '.mb-field.ps-chipped .mb-path{border:0;border-radius:0;padding-left:0}' +
      '.mb-field .ps-chip{font-size:12px;padding:6px 8px;border-radius:6px}' +
      '.mb-bars button.danger{color:var(--ws-ink, #1f2328)}' +
      '.mb-tabrow{display:flex;gap:6px;padding:8px 9px 0;overflow-x:auto;scrollbar-width:none}' +
      '.mb-tabrow::-webkit-scrollbar{display:none}' +
      '.mb-tabchip{flex:0 0 auto;font:600 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:6px 12px;border:1px solid var(--ws-line, #d0d7de);border-radius:999px;background:var(--ws-ground, #fff);color:var(--ws-dim, #57606a);max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.mb-tabchip.on{background:var(--ws-ink, #1f2328);border-color:var(--ws-ink, #1f2328);color:var(--ws-ground, #fff)}' +
      '.mb-tabs{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:8px 10px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);font:600 12px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink, #1f2328)}' +
      // the tab grid: every tab of this pane, drawn by the same renderer at
      // the size a card has, so each one looks like what it is
      '.mb-sheet{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;background:var(--ws-raise, #eaeef2)}' +
      '.mb-sheet-head{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--ws-raise, #f6f8fa);border-bottom:1px solid var(--ws-line, #d0d7de);font:600 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.mb-sheet-head .t{flex:1;color:var(--ws-dim, #57606a);font-weight:400}' +
      '.mb-sheet-head button{font:inherit;padding:7px 11px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328)}' +
      '.mb-hist{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}' +
      '.mb-menu{position:absolute;z-index:40;display:flex;flex-direction:column;min-width:170px;padding:5px;background:var(--ws-ground, #fff);border:1px solid var(--ws-line, #d0d7de);border-radius:10px;box-shadow:0 8px 26px rgba(0,0,0,.18)}' +
      '.mb-menu button{text-align:left;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:11px 12px;border:0;border-radius:7px;background:none;color:var(--ws-ink, #1f2328);white-space:nowrap}' +
      '.mb-menu button:disabled{opacity:.35}' +
      '.mb-more{flex:0 0 auto;font:inherit;font-size:15px;line-height:1;padding:8px 10px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328)}' +
      '.mb-hist button.on{border-color:var(--ws-mid, #57606a);background:var(--ws-raise, #f6f8fa);font-weight:600}' +
      '.mb-hist button:disabled{opacity:.35}' +
      '.mb-histrow{display:flex;gap:6px;align-items:stretch}' +
      '.mb-histrow > button:first-child{flex:1;min-width:0}' +
      // the same bare glyph the desktop dropdown uses: no border, no box — the
      // sheet's button rule would otherwise make it a bordered card. Padding
      // rather than a width gives it a thumb's worth of room without drawing one.
      '.mb-histrow .x{flex:0 0 auto;border:0;background:none;padding:0 14px;font-size:18px;line-height:1;color:var(--ws-dim, #8b949e)}' +
      '.mb-histrow .x:active{color:var(--ws-bad, #cf222e)}' +
      '.mb-hist button{text-align:left;font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:12px 12px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.mb-card .cap .cap-edit{flex:1;min-width:0;font:inherit;padding:2px 6px;border:1px solid var(--ws-link, #0969da);border-radius:6px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328);outline:none}' +
      '.mb-grid{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;align-content:start}' +
      '.mb-card{position:relative;display:flex;flex-direction:column;border-radius:10px;overflow:hidden;background:var(--ws-ground, #fff);border:1px solid var(--ws-line, #cdd5dd)}' +
      '.mb-card.on{box-shadow:0 0 0 2px var(--ws-link, #0969da)}' +
      '.mb-card .shot{height:150px;position:relative;overflow:hidden;pointer-events:none}' +
      '.mb-card .cap{display:flex;align-items:center;gap:6px;padding:7px 8px;border-top:1px solid var(--ws-line, #eaeef2);font:600 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.mb-n.named,.mb-tab.named,.mb-card .cap .t.named{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.mb-card .cap .t{cursor:text;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.mb-card .x{position:absolute;top:6px;right:6px;z-index:2;width:23px;height:23px;padding:0;border:0;border-radius:50%;background:rgba(31,35,40,.5);color:var(--ws-ground, #fff);font-size:13px;line-height:1}' +
      '.mb-confirm{display:flex;align-items:center;gap:8px;padding:9px 10px;background:#fff8c5;border-top:1px solid #d4a72c;font:13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.mb-confirm .t{flex:1;color:#4d2d00}' +
      '.mb-confirm button{font:inherit;font-weight:600;padding:7px 12px;border:1px solid var(--ws-line, #d0d7de);border-radius:8px;background:var(--ws-ground, #fff);color:var(--ws-ink, #1f2328)}' +
      '.mb-confirm button.danger{background:var(--ws-ink, #1f2328);border-color:var(--ws-ink, #1f2328);color:var(--ws-ground, #fff)}' +
      '.mb-newtab{display:flex;align-items:center;justify-content:center;min-height:130px;border:1px dashed #b9c2cc;border-radius:10px;background:var(--ws-ground, #fff);color:var(--ws-dim, #57606a);font:600 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}';
    document.head.appendChild(s);
  }
  function mobileWorkspace(root, sessionName, opts = {}) {
    pageNav = false;               // this client owns the page and its history
    mobileChrome();
    while (root.firstChild) root.removeChild(root.firstChild);
    // dvh, not vh: on mobile Chrome 100vh is the viewport with the URL bar
    // RETRACTED, so a column that tall pushes the bars below the fold — the
    // phone client renders with no bottom toolbar at all. dvh tracks what is
    // actually visible; vh stays as the fallback for anything without dvh.
    root.style.cssText = 'display:flex;flex-direction:column;height:100vh;height:100dvh;position:relative;'
      //  no ground of its own: the ROOM is the ground, and this client
      //  is laid on it the way the tiled one is (nautilus style.css
      //  does the same for .ps-pane-body). An opaque container here
      //  hid the room's wallpaper behind every phone workspace.
      + 'background:transparent';
    document.title = sessionName + ' · gmux';
    // the model, never shown
    const model = document.createElement('gmux-host');
    model.renderPath = () => document.createElement('div');
    model.viewModes = [{ id: 'rendered', glyph: '▣', title: 'rendered' }, { id: 'raw', glyph: '◰', title: 'raw' }];
    model.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:700px;visibility:hidden;pointer-events:none';
    document.body.appendChild(model);

    const body = document.createElement('div'); body.className = 'mb-body';
    const bars = document.createElement('div'); bars.className = 'mb-bars';
    const tabRow = document.createElement('div'); tabRow.className = 'mb-tabrow';
    const bar = document.createElement('div'); bar.className = 'mb-row';
    const pathRow = document.createElement('div'); pathRow.className = 'mb-row mb-pathrow';
    const swipe = document.createElement('div'); swipe.className = 'mb-swipe';
    const dots = document.createElement('div'); dots.className = 'mb-dots'; swipe.appendChild(dots);
    swipe.title = 'the panes at this level — tap one, or drag sideways';
    bars.append(swipe, tabRow, bar, pathRow);
    root.append(body, bars);

    // what paneContent expects of a workspace
    const host = document.createElement('div');
    Object.assign(host, {
      // where this client's frames are pooled. The stub above is a bare
      // element carrying methods and is never appended, so a pool parented
      // to it would hold frames nowhere -- and a pool parented to the body
      // instead is positioned against the viewport, clipped by nothing and
      // torn down with nothing, which is how a pane went on hovering over
      // the workspace that replaced it. `root` is this client's own
      // container: it is in the document, and when the client goes, so do
      // the frames.
      poolHost: root,
      cursor: null, redrawBars() {}, refresh() { schedule(); }, focusContent() {},
      //  +restore / +serialize: the arrangement, read and written. A host
      //  swaps these when you walk from one room to another -- the rooms
      //  keep their own -- and it had no way to ask this client for either,
      //  so a phone carried the last room's panes into the next one and
      //  never wrote down what it had done with them.
      restore(spec) {
        model.restore(spec);
        const at = typeof model.cursorAddr === 'function' ? model.cursorAddr() : null;
        if (at) goTo(at); else redraw();
      },
      serialize() { return model.serialize(); },
      //  +respell: the same moment, spelled properly.
      //
      //  A path is not known to be a directory until it LISTS -- the ship's
      //  dest.lanes answers `@itinerary` with a bare path and says nothing
      //  about its kind, and the resolver refuses to probe. So a pane learns
      //  it from the listing and says so here, and the moment gains its
      //  trailing slash (see +paneContentAt).
      //
      //  This client had no such arm, and the framed page's hook calls it
      //  unguarded -- so the call THREW, inside the listing's own .then. The
      //  catch that caught it reads any non-404 as "this path is a file, not
      //  a listing" (it says so), and handed the directory to the file
      //  viewer, which said "that is a directory". Typed bare, `@itinerary`
      //  did that on a phone and not on a pointer.
      //
      //  The element on screen already IS this moment, so the pool entry
      //  moves with the name rather than being abandoned under the old one:
      //  re-keyed, +contentFor finds it again and nothing reloads.
      respell(addr, p) {
        const n = find(tree, addr);
        const was = n ? poolKey(n) : null;
        if (!model.cursorToAddr(addr)) return;
        model.respell(model.cursor && model.cursor.id, p);
        if (was !== null && pool.has(was)) {
          //  the key is path + NUL + mode (see +poolKey): only the path part
          //  changes, and the mode it was rendered for is kept
          const now = p + '\u0000' + (was.split('\u0000')[1] || '');
          if (now !== was) {
            const list = pool.get(was);
            pool.delete(was);
            pool.set(now, (pool.get(now) || []).concat(list));
          }
        }
        schedule();
      },
      //  +reveal: the pane ALREADY showing this moment, sat on.
      //
      //  The model is a whole gmux and knows how to find one (it walks
      //  every pane and every tab, and turns each tab on the way). What it
      //  cannot do is SIT somewhere -- that is this client's idea, one
      //  moment filling the screen -- so the model is asked where it landed
      //  and the seat is moved there.
      //
      //  Without this a host fell through to +opened and a phone opened a
      //  second copy of whatever was already on screen, while a pointer
      //  went to the one that was there.
      reveal(p) {
        if (!model.reveal(p)) return false;
        const at = typeof model.cursorAddr === 'function' ? model.cursorAddr() : null;
        if (at) goTo(at); else redraw();
        return true;
      },
      //  +opened: open a moment in this workspace, wherever the seat is.
      //  A host outside the explorer -- a room, with a desktop of its own --
      //  has no panes to name and no way to find this client: the phone's
      //  model is headless and parked off the page, so looking for a
      //  gmux-host in the stage the way a room does finds nothing. This is
      //  the thing it can reach. See window.PsWorkspace below.
      opened(p) { routeOpen(seat, p); },
      pathOf() { return null; },
      viewOf(addr) { const n = find(tree, addr); return (n && n.spec && n.spec.view) || null; },
      back() {}, layoutSources() { return []; },
      // a view that opens a moment is ROUTED by the layout, exactly as on the
      // desktop: it lands in the pane the table names, not on top of the
      // navigator that opened it. The aperture then follows it there.
      open(p) { routeOpen(seat, p); },
      openFrom(addr, p, name) { routeOpen(addr, p, name); },
      closeFrom(addr, p) { if (model.cursorToAddr(addr)) { model.closeFrom(model.cursor && model.cursor.id, p); redraw(); } },
      // a dir an app opens as a layout becomes a real subtree in the model,
      // the same as it would on a desktop; the aperture stays where it is
      replaceWithLayout(addr, spec, src) { if (model.cursorToAddr(addr)) { model.replaceWithLayout(model.cursor.id, spec, src); redraw(); } },
    });
    // What a host AROUND this client opens a moment through. The tiled
    // client is a gmux-host sitting in the stage and a room finds it by
    // looking; this one is a facade over a headless model parked off the
    // page, and looking finds nothing -- which is why a phone's desktop had
    // icons that did nothing at all when tapped.
    try { window.PsWorkspace = host; } catch (_) {}

    // ---- the tree: ONE node per pane in the spec, addressed as gmux
    // addresses it. A pane's active tab holds one entry, and that entry is
    // what the pane IS: a division of two panes, a single pane held inside
    // it, or a moment. Nothing is folded away, so every pane is a level you
    // can stand on and every address gmux hands us names a node.
    const emptyPane = () => ({ tabs: [{ entries: [], cursor: -1 }], activeTab: 0 });
    const treeOf = (spec) => mkNode(spec || emptyPane(), '.', null, null);
    // addresses here have to match gmux's own exactly — a/b for a division
    // slot, * for a nested-pane hold (no slot to choose), never a tab index:
    // gmux's #descend always follows whatever tab is live right now, so an
    // address that pinned one in would just go stale the next time it changed.
    function mkNode(ps, addr, parent, slot) {
      const tabs = (ps && ps.tabs) || [];
      const ti = (ps && ps.activeTab) || 0;
      const tab = tabs[ti] || tabs[0] || { entries: [], cursor: -1 };
      const e = (tab.cursor >= 0) ? tab.entries[tab.cursor] : null;
      const n = { spec: ps, addr, parent, slot, tabs, tab, entry: e, kids: [] };
      const down = (seg) => (addr === '.' ? '' : addr + '/') + seg;
      if (e && e.div) { n.kind = 'div'; n.div = e.div; n.kids = [mkNode(e.div.a || emptyPane(), down('a'), n, 'a'), mkNode(e.div.b || emptyPane(), down('b'), n, 'b')]; }
      else if (e && e.pane) { n.kind = 'hold'; n.kids = [mkNode(e.pane, down('*'), n, 'a')]; }
      else { n.kind = 'leaf'; n.path = e ? e.path : null; n.name = (e && e.name) || null; }
      return n;
    }
    const find = (n, addr) => { if (n.addr === addr) return n; for (const k of n.kids) { const f = find(k, addr); if (f) return f; } return null; };
    const nearest = (addr) => {
      const segs = addr === '.' ? [] : addr.split('/');
      for (let i = segs.length; i >= 0; i -= 1) {
        const n = find(tree, i === 0 ? '.' : segs.slice(0, i).join('/'));
        if (n) return n;
      }
      return tree;
    };
    // the other side of the division this pane is in — this level's own pair,
    // never an ancestor's: a level with no sibling has nowhere lateral to go
    const sibling = (n, slot) => { const p = n.parent; if (!p || p.kind !== 'div') return null; const k = p.kids.find((x) => x.slot === slot); return (k && k !== n) ? k : null; };

    // ---- rendering ----
    // THE SEAT: where this client sits in the tree. The phone shows one level,
    // so it needs no selector — nothing to disambiguate — and it must not write
    // the workspace's cursor, which says what is SELECTED and belongs to the
    // desktop along with its nested per-context zooms. The seat is the phone's
    // alone, carried in session state so a session resumes where you were
    // sitting, and never in the URL.
    let seat = '.', seeded = false;
    let drag = null;                 // an in-flight swipe: the two levels on a track
    let tree = treeOf(model.serialize());
    // what opened a container: a division carries it on the div, a held pane on the entry
    const srcOf = (n) => (n.entry ? (n.entry.div ? n.entry.div.src : (n.entry.pane ? n.entry.src : null)) : null) || null;
    const countLeaves = (n) => n.kind === 'leaf' ? 1 : n.kids.reduce((a, k) => a + countLeaves(k), 0);
    // a container is named the way gmux names one: what opened it, else 'layout'
    const labelOf = (n) => n.kind === 'leaf' ? (n.name || (n.path ? psLabel(n.path) : 'empty')) : tabLabel(n.tab);
    // the user's name for a tab, else the name the content offered when it
    // opened, else what it is — the same order gmux uses on the desktop
    const tabLabel = (t) => {
      if (!t) return 'empty';
      if (t.label) return t.label;
      const e = t.cursor >= 0 ? t.entries[t.cursor] : null;
      if (!e) return 'empty';
      if (e.name) return e.name;
      if (e.div || e.pane) { const src = (e.div && e.div.src) || e.src; return src ? psBase(src) : 'layout'; }
      return psLabel(e.path) || 'empty';
    };
    const tabIcon = (t) => {
      const e = t && t.cursor >= 0 ? t.entries[t.cursor] : null;
      return e && (e.div || e.pane) ? '▣' : null;
    };
    // the user's word for it, or the name a click or layout offered — either
    // way a NAME, as against a tab that is just describing what it holds
    const tabNamed = (t) => {
      if (!t) return false;
      if (t.label) return true;
      const e = t.cursor >= 0 ? t.entries[t.cursor] : null;
      return !!(e && e.name);
    };
    // ---- one way to draw a pane, at every level ----
    // BAR: its tabs when it holds more than one, else its name. The bar is
    // also the handle: tapping it steps into that pane, the way clicking a
    // pane's bar selects it on the desktop.
    function barEl(n, standing) {
      const many = n.tabs.length > 1;
      // A pane that is one of a division's two sides ALWAYS wears its bar,
      // standing on it or not: climbing onto it takes you from one dot to two,
      // and that has to show on the screen and not only in the dots. Only a
      // pane with no sibling at all can go bare, and only when it has no tabs
      // to show — the bar at the bottom of the screen names that one.
      const half = !!(n.parent && n.parent.kind === 'div');
      if (standing && !many && !half) return null;
      const strip = document.createElement('div'); strip.className = 'mb-head';
      strip.addEventListener('pointerup', (e) => { e.stopPropagation(); });
      strip.addEventListener('click', (e) => { e.stopPropagation(); goTo(n.addr); });
      if (many) {
        const active = (n.spec && n.spec.activeTab) || 0;
        n.tabs.forEach((t, i) => {
          const tabEl = document.createElement('div'); tabEl.className = 'mb-tab' + (i === active ? ' on' : '') + (tabNamed(t) ? ' named' : '');
          tabEl.textContent = tabLabel(t);
          tabEl.addEventListener('pointerup', (e) => e.stopPropagation());
          // a tab switch changes what this pane HOLDS, not where you stand:
          // the aperture stays exactly where it is. It only moves if you were
          // standing inside the subtree that just went away, and then only as
          // far as this pane (draw falls back to the nearest level alive).
          tabEl.addEventListener('click', (e) => {
            e.stopPropagation();
            if (i === active) { goTo(n.addr); return; }                // already on it: the only thing left to do is go in
            if (!model.cursorToAddr(n.addr)) return;
            model.selectTab(model.cursor && model.cursor.id, i);
            redraw();
          });
          strip.appendChild(tabEl);
        });
      } else {
        const named = tabNamed(n.tab);
        const glyph = named ? null : tabIcon(n.tab);                   // a name needs no glyph: it is already a word
        if (glyph) { const g = document.createElement('span'); g.className = 'mb-g'; g.textContent = glyph; strip.appendChild(g); }
        const nm = document.createElement('span'); nm.className = 'mb-n' + (named ? ' named' : ''); nm.textContent = tabLabel(n.tab);
        strip.appendChild(nm);
      }
      return strip;
    }
    // BODY: a division draws its two panes stacked evenly, a holder draws the
    // pane it holds, a moment draws itself — live when there is room for it,
    // its app's colour when there is not.
    function levelEl(n, h, cursorAddr, depth, standing, noBar) {
      const el = document.createElement('div');
      el.className = 'mb-leaf' + (n.kind === 'leaf' ? '' : ' mb-group');
      el.dataset.addr = n.addr;
      // no cursor ring: the phone sits (the seat), it does not select. The
      // workspace's cursor belongs to the desktop and marking it here points
      // at a pane for a reason the phone has no way to act on.
      // A tab card already names the tab in its caption, so the pane's own
      // strip on top of the preview says it twice. Only the TOP level drops
      // it: the nested strips are what make the preview show structure.
      const bar = (!noBar && h >= MB_NAME) ? barEl(n, standing) : null;
      if (bar) el.appendChild(bar);
      const inner = h - (bar ? MB_BAR : 0);
      if (showsSrc(n) && inner >= MB_LIVE) {
        const box = document.createElement('div'); box.className = 'mb-content';
        box.appendChild(contentFor(n));
        el.appendChild(box);
      } else if (n.kind === 'div') {
        const box = document.createElement('div'); box.className = 'mb-split';
        box.style.background = 'rgba(31,35,40,' + Math.min(0.05 + depth * 0.045, 0.2) + ')';
        const half = (inner - 15) / 2;                                 // padding 10 + gap 5
        box.append(levelEl(n.kids[0], half, cursorAddr, depth + 1, false), levelEl(n.kids[1], half, cursorAddr, depth + 1, false));
        el.appendChild(box);
      } else if (n.kind === 'hold') {
        const held = levelEl(n.kids[0], inner, cursorAddr, depth, false);
        held.style.flex = '1'; held.style.minHeight = '0';
        el.appendChild(held);
      } else if (inner >= MB_LIVE && n.path) {
        const box = document.createElement('div'); box.className = 'mb-content';
        box.appendChild(contentFor(n));
        el.appendChild(box);
      } else {
        // Too small to use, so it is a TARGET: something to tap and descend
        // into. It has to look like one. A bar overhead already says the
        // name, so repeating it is noise -- but saying nothing left a blank
        // rectangle under a strip, which reads as a pane that failed rather
        // than as a pane you open. The mark is what it has instead.
        const t = document.createElement('div'); t.className = 'mb-tile' + (n.path ? '' : ' mb-empty');
        if (n.path) t.appendChild(Object.assign(document.createElement('div'), { className: 'mb-glyph', textContent: '\u25a3' }));
        if (!bar) {                                                    // no bar, so the block carries the name
          if (inner >= MB_NAME) t.appendChild(Object.assign(document.createElement('div'), { textContent: n.path ? labelOf(n) : 'empty' }));
        } else if (n.path && inner >= MB_LIVE - 40) {
          // the bar says what it is CALLED; this says what it is OF -- and
          // only when those are different words. A pane named for the thing
          // it shows (most of them) would otherwise say it twice, once in
          // the strip and once under the mark.
          const of = psBase(n.path);
          if (of && of !== labelOf(n)) {
            t.appendChild(Object.assign(document.createElement('div'), { className: 'mb-sub', textContent: of }));
          }
        }
        el.appendChild(t);
        wireTarget(el, n);
      }
      return el;
    }
    // a tap on a moment goes to that moment; a drag is a swipe or a scroll
    function wireTarget(el, n) {
      let sx = 0, sy = 0;
      el.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
      el.addEventListener('pointerup', (e) => {
        if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) return;
        e.preventDefault(); e.stopPropagation();
        el.addEventListener('click', (c) => { c.preventDefault(); c.stopPropagation(); }, { capture: true, once: true });
        goTo(n.addr);
      });
    }
    // Mounted content is KEPT, and it is keyed by WHAT A PANE SHOWS, not by
    // where the pane sits. Flipping two panes swaps their addresses, and an
    // address key would remount both for no reason; two panes on the same
    // moment are interchangeable anyway, so a pool per path is enough. A
    // mount is dropped only when the workspace stops holding that moment.
    const pool = new Map();                 // path + mode -> [content elements]
    const scrollOf = new Map();             // element -> where it was scrolled
    let claimed = new Set();
    // the mode is part of the identity: a path shown raw and the same path
    // shown rendered are two different renderings, both worth keeping
    const showsSrc = (n) => !!(n.spec && n.spec.view && (n.kind === 'div' || n.kind === 'hold') && srcOf(n));
    const contentPathOf = (n) => showsSrc(n) ? srcOf(n) : (n.kind === 'leaf' ? n.path : null);
    const poolKey = (n) => (contentPathOf(n) || '') + '\u0000' + ((n.spec && n.spec.view) || '');
    // the first mode is the default and is stored as no view at all
    const poolModes = () => (model.viewModes || []).map((v, i) => (i ? v.id : '')).concat((model.viewModes || []).length ? [] : ['']);
    const contentFor = (n) => {
      const path = poolKey(n);
      let list = pool.get(path);
      if (!list) { list = []; pool.set(path, list); }
      let el = list.find((e) => !claimed.has(e));
      if (!el) { el = paneContent(host, n.addr, contentPathOf(n)); list.push(el); }
      claimed.add(el);
      if (scrollOf.has(el)) { const y = scrollOf.get(el); requestAnimationFrame(() => { el.scrollTop = y; }); }
      return el;
    };
    // the viewer a node's content is being held by, if one is mounted. The
    // pool is keyed by what the content shows, so this finds the element
    // already on screen rather than making one the way +contentFor would.
    const liveFv = (n) => {
      const list = pool.get(poolKey(n)) || [];
      const el = list.find((e) => claimed.has(e)) || list[0];
      return el && el._fv;
    };
    const destroyEl = (el) => {
      try { if (el._live) el._live(); } catch (_) {}
      try { if (el._gone) el._gone(); } catch (_) {}
      try { if (el._link) el._link(); } catch (_) {}
      try { if (el._headRO) el._headRO.disconnect(); } catch (_) {}
      try { if (el._fv && el._fv.destroy) el._fv.destroy(); } catch (_) {}
    };
    // how many panes show each moment, across EVERY tab of every pane: a tab
    // you are not looking at is still a tab, and its content is still wanted
    const pathCounts = (ps, acc) => {
      const tabs = (ps && ps.tabs) || [];
      tabs.forEach((t) => {
        const e = t && t.cursor >= 0 ? t.entries[t.cursor] : null;
        const add = (k) => { for (const m of poolModes()) acc.set((k || '') + '\u0000' + m, (acc.get((k || '') + '\u0000' + m) || 0) + 1); };
        const src = e ? (e.div ? e.div.src : e.pane ? e.src : null) : null;
        // A pane showing its source keeps the structure underneath ALIVE, the
        // way the desktop does: count the source AND the subtree, so flipping
        // back returns what was already built instead of fetching it again.
        if (e && (e.div || e.pane) && src) add(src);                   // both faces stay built, whichever is on show
        if (e && e.div) { pathCounts(e.div.a, acc); pathCounts(e.div.b, acc); }
        else if (e && e.pane) pathCounts(e.pane, acc);
        else add(e && e.path);
      });
      return acc;
    };
    const prune = () => {
      const need = pathCounts(model.serialize(), new Map());
      for (const [path, list] of [...pool]) {
        const want = need.get(path) || 0;
        while (list.length > want) { const el = list.pop(); destroyEl(el); scrollOf.delete(el); }
        if (!list.length) pool.delete(path);
      }
    };
    let drawn = '', drawnBody = '', orphan = null;
    function draw() {
      if (drag) return;                             // a swipe owns the body until it settles
      const spec = model.serialize();
      tree = treeOf(spec);
      // resume where the session says we were, and make that the baseline entry
      // so the first back has somewhere to land instead of leaving the session
      if (!seeded) { seeded = true; seat = (typeof model.seat === 'string' && model.seat) || '.'; }
      // An address names a tab index at every level, so switching an ancestor's
      // tab takes yours out of the tree. Fall back to the nearest surviving
      // ancestor, but REMEMBER where you were: switching that tab back puts
      // you there again instead of leaving you at the top.
      let node = find(tree, seat);
      if (!node) { if (!orphan) orphan = seat; node = nearest(seat); seat = node.addr; }
      else if (orphan) { const back = find(tree, orphan); if (back) { seat = orphan; node = back; } orphan = null; }
      const key = JSON.stringify(spec) + '|' + seat;
      if (key === drawn) return;
      // selecting a pane changes only the cursor: move the mark and redo the
      // bar, and leave the panes standing
      const bodyKey = JSON.stringify(Object.assign({}, spec, { cursor: null, seat: null })) + '|' + seat;
      if (bodyKey === drawnBody && body.firstChild) {
        drawn = key;
        const c = spec && spec.cursor;
        drawBar(node);
        return;
      }
      drawn = key; drawnBody = bodyKey;
      const cursorAddr = spec && spec.cursor;
      for (const list of pool.values()) for (const el of list) if (el.isConnected) scrollOf.set(el, el.scrollTop);   // a rebuild moves them; keep their place
      claimed = new Set();
      body.textContent = '';
      const h = body.clientHeight || window.innerHeight - 90;
      body.appendChild(levelEl(node, h, cursorAddr, 0, true));        // standing here: the bar at the bottom is this pane's bar
      prune();
      drawBar(node);
      // The dots live on the strip, not in the bar: the thing that says which
      // of the pair you are on is the thing you drag to change it. One dot
      // means this level holds one pane, which is the whole of "nothing to
      // swipe to" — no separate dimmed state needed.
      dots.textContent = '';
      const up2 = node.parent;
      const kids = (up2 && up2.kind === 'div') ? up2.kids : [node];
      for (const k of kids) {
        const d = document.createElement('button');
        d.title = kids.length === 1 ? 'this level holds one pane'
                : k.slot === 'a' ? 'the left or top pane' : 'the right or bottom pane';
        if (k === node) d.classList.add('on'); else d._addr = k.addr;
        dots.appendChild(d);
      }
      shapeNav();
      sitHere();
    }
    // the seat rides in the workspace, so a session resumes where you sat. Set
    // it where the draw settles, and tell the session to save when it moved.
    const sitHere = () => {
      if (model.seat === seat) return;
      model.seat = seat;
      try { model.dispatchEvent(new CustomEvent('gmux-change')); } catch (_) {}
    };
    let pending = null;
    const schedule = () => { if (pending) return; pending = setTimeout(() => { pending = null; draw(); }, 0); };
    const redraw = () => { drawn = ''; drawnBody = ''; draw(); };

    function drawBar(node) {
      bar.textContent = ''; pathRow.textContent = ''; tabRow.textContent = '';
      const ask = bars.querySelector('.mb-confirm'); if (ask) ask.remove();
      tabRow.style.display = 'none';                                  // tabs belong to the pane's own strip, not down here
      const b = (glyph, title, on, fn, cls) => { const x = document.createElement('button'); x.textContent = glyph; x.title = title; if (cls) x.className = cls; x.disabled = !on; if (on) x.addEventListener('click', fn); return x; };
      const up = node.parent, tab = node.tab || { entries: [], cursor: -1 };
      const canBack = tab.cursor > 0, canFwd = tab.cursor >= 0 && tab.cursor < tab.entries.length - 1;
      bar.append(
        b('▲', 'climb out', !!up, () => goTo(up.addr)),
        b('◀', 'back', canBack, () => withCursor(() => { model.back(model.cursor && model.cursor.id); redraw(); })),
        b('▶', 'forward', canFwd, () => withCursor(() => { model.forward(model.cursor && model.cursor.id); redraw(); })),
        b('↻', 'load this again', true, () => refreshAt(node)));
      bar.appendChild(Object.assign(document.createElement('div'), { className: 'mb-gap' }));
      // flip swaps the two panes you are LOOKING AT: the children of the
      // container you are in, or, standing on a leaf, it and its sibling
      const flipAt = node.kind === 'div' ? (node.kids[0] && node.kids[0].addr) : (up && up.kind === 'div' ? node.addr : null);
      bar.append(
        viewBtn(node),
        // the aperture STAYS on the pane that was split, which now holds the
        // division: you watch it become two and then dive into one
        b('⬓', 'split this pane in two', true, () => withCursor(() => { model.splitDown(); redraw(); })),
        b('⇄', 'flip the two panes here', !!flipAt, () => {
          const inner = node.kind === 'div';
          if (model.cursorToAddr(flipAt) && model.flip()) { if (!inner) seat = model.cursorAddr() || seat; redraw(); }
        }),
        b('×', 'close this pane', true, () => askClose(node), 'danger'));
      // the path this pane shows, editable; a container takes one too, and
      // back brings the division it was holding straight back
      // a container shows the path of the LAYOUT it is holding, exactly as the
      // desktop navbar does: a layout is a moment, so @clanker stays @clanker
      const shown = node.kind === 'leaf' ? node.path : srcOf(node);
      const kind = document.createElement('span'); kind.className = 'mb-kind';
      const field = document.createElement('span'); field.className = 'mb-field';
      const inp = document.createElement('input'); inp.className = 'mb-path'; inp.type = 'text'; inp.spellcheck = false;
      inp.placeholder = node.kind === 'leaf' ? 'path…' : 'layout';
      field.appendChild(inp);
      // same chip as the desktop navbar, same rules: tap it to read where the
      // @name lands, backspace at the head to edit it as text
      const chip = window.attachPathChip ? window.attachPathChip(inp, { parse: psChipParse, alt: psChipAlt }) : null;
      // the WHOLE moment, ?args and all. psNs keeps only the path, which was
      // harmless while this field merely displayed one — but Enter commits
      // what the field holds, so showing a stripped moment quietly threw the
      // view argument away and the pane fell back to a plain listing.
      if (chip) chip.set(shown || ''); else inp.value = shown || '';
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const v = (chip ? chip.get() : inp.value).trim(); if (v) navTo(v); inp.blur(); } });
      const tabs = document.createElement('button'); tabs.className = 'mb-tabs';
      tabs.title = node.tabs.length + ' tab' + (node.tabs.length === 1 ? '' : 's') + ' in this pane';
      tabs.append(Object.assign(document.createElement('span'), { textContent: '⧉' }), document.createTextNode(String(node.tabs.length)));
      tabs.addEventListener('click', () => openTabs(node));
      const more = document.createElement('button'); more.className = 'mb-more'; more.textContent = '⋮';
      more.title = 'more';
      more.addEventListener('click', (e) => { e.stopPropagation(); openMore(node, more); });
      pathRow.append(kind, field, tabs, more);
    }
    // a pane showing nothing has nothing to lose: it closes on the tap, the
    // way gmux closes an empty one without arming the ask
    const isEmpty = (n) => n.kind === 'leaf' && !n.tabs.some((t) => t.cursor >= 0);
    function closeNode(node) {
      if (!model.cursorToAddr(node.addr)) return;
      model.closeLeaf(model.cursor && model.cursor.id, true);
      seat = model.cursorAddr() || '.';
      redraw();
    }
    // closing a pane with content is asked for first: gmux asks with Enter,
    // which a phone has no way to send, so the ask lives here and the close
    // is forced
    // the name the MODEL currently holds for a tab. Anything drawn from a
    // spec snapshot is only true until the next write.
    const liveLabel = (node, i, fallback) => {
      if (!model.cursorToAddr(node.addr)) return (fallback && fallback.label) || '';
      const p = model.cursor, t = p && p.tabs && p.tabs[i];
      return (t && t.label) || '';
    };
    // a sheet of rows under a head that takes you back, which is the shape
    // the tab grid already uses. Everything the phone opens over the pane
    // looks and leaves the same way.
    function openSheet(titleText, fill) {
      const sheet = document.createElement('div'); sheet.className = 'mb-sheet';
      const head = document.createElement('div'); head.className = 'mb-sheet-head';
      const back = document.createElement('button'); back.textContent = '‹'; back.title = 'back to the pane';
      back.addEventListener('click', () => sheet.remove());
      const title = document.createElement('div'); title.className = 't'; title.textContent = titleText;
      head.append(back, title);
      const list = document.createElement('div'); list.className = 'mb-hist';
      sheet.append(head, list);
      fill(list, () => sheet.remove());
      root.appendChild(sheet);
      return sheet;
    }
    // the rarer things a pane can do. They were a long press on the buttons
    // that already had a tap, which on a phone fights the browser's own
    // selection and context menu — so they get a button that is only theirs.
    function openMore(node, anchor) {
      const old = root.querySelector('.mb-menu');
      if (old) { old.__off && old.__off(); old.remove(); if (old.__for === anchor) return; }   // same button again: that was a close
      const menu = document.createElement('div'); menu.className = 'mb-menu';
      const row = (label, on, fn) => {
        const x = document.createElement('button'); x.textContent = label; x.disabled = !on;
        if (on) x.addEventListener('click', (e) => { e.stopPropagation(); menu.__off && menu.__off(); menu.remove(); fn(); });
        menu.appendChild(x);
      };
      const tab = node.tab || { entries: [], cursor: -1 };
      // the pane's own trim, the desktop toggle's twin. A phone has the least
      // room for it and had no way to drop it. The state is the moment's
      // (?chrome=0), so it is linkable and survives a reload, exactly as on
      // the desktop — hence navTo rather than reaching into the element.
      const here = node.kind === 'leaf' ? node.path : srcOf(node);
      row(psChromeOn(here || '') ? 'hide chrome' : 'show chrome', !!here,
          () => navTo(psSetChrome(here, !psChromeOn(here))));
      // wrap belongs to the viewer, not the moment: the pane holding this
      // moment is asked directly. Called with nothing it answers the query,
      // which is how the label knows which way it reads.
      const fv = liveFv(node);
      const wrapped = fv && fv.option ? fv.option('wrap') : null;
      row(wrapped ? 'stop wrapping lines' : 'wrap long lines', wrapped != null,
          () => { try { fv.option('wrap', !wrapped); } catch (_) {} });
      row('history', tab.entries.length > 1, () => openHist(node));
      row('go to root', seat !== '.', () => goTo('.'));
      menu.__for = anchor;
      root.appendChild(menu);
      // sit above the button it came from, pinned to the right edge like it
      const r = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
      menu.style.right = Math.max(6, rr.right - r.right) + 'px';
      menu.style.bottom = (rr.bottom - r.top + 6) + 'px';
      const away = (e) => { if (!menu.contains(e.target) && e.target !== anchor) { menu.__off(); menu.remove(); } };
      menu.__off = () => document.removeEventListener('pointerdown', away, true);
      setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
    }
    // the whole line of this tab, newest first, with where you are marked.
    // Tapping a row goes straight there.
    function openHist(node) {
      if (!model.cursorToAddr(node.addr)) return;
      const id = model.cursor && model.cursor.id;
      const rows = model.historyList(id).slice().reverse();
      if (!rows.length) return;
      openSheet('history', (list, close) => {
        const draw = (rows) => {
          list.textContent = '';
          rows.forEach((r) => {
            const row = document.createElement('div'); row.className = 'mb-histrow';
            const go = document.createElement('button');
            go.textContent = r.label || '—';
            if (r.current) go.classList.add('on');
            go.addEventListener('click', () => {
              close();
              withCursor(() => { model.goTo(model.cursor && model.cursor.id, r.i); redraw(); });
            });
            // forget this step. No hover on a phone, so it is always visible
            // and thumb-sized rather than appearing under a cursor.
            const del = document.createElement('button');
            del.className = 'x'; del.textContent = '×'; del.title = 'forget this step';
            del.addEventListener('click', (e) => {
              e.stopPropagation();
              if (!model.cursorToAddr(node.addr)) return;
              if (!model.dropEntry(model.cursor && model.cursor.id, r.i)) return;
              redraw();
              const left = model.historyList(model.cursor && model.cursor.id).slice().reverse();
              if (!left.length) { close(); return; }
              draw(left);                                  // the list, one step shorter
            });
            row.append(go, del);
            list.appendChild(row);
          });
        };
        draw(rows);
      });
    }
    // the rendering mode, as an ACTION: the glyph is the mode it switches TO,
    // so it reads the same as the desktop bar's. Without it there is no way to
    // reach the raw file or the plain listing from a phone at all.
    function viewBtn(node) {
      const modes = model.viewModes || [];
      const x = document.createElement('button');
      if (modes.length < 2) { x.disabled = true; x.textContent = '▣'; return x; }
      const spec = node.spec || {};
      const cur = spec.view || modes[0].id;
      const next = modes[(modes.findIndex((v) => v.id === cur) + 1) % modes.length];
      x.textContent = next.glyph; x.title = 'show it ' + (next.title || next.id);
      x.addEventListener('click', () => withCursor(() => { model.cycleView(model.cursor && model.cursor.id); redraw(); }));
      return x;
    }
    function askClose(node) {
      if (isEmpty(node)) { closeNode(node); return; }
      const old = bars.querySelector('.mb-confirm'); if (old) old.remove();
      const c = document.createElement('div'); c.className = 'mb-confirm';
      const t = document.createElement('div'); t.className = 't';
      t.textContent = node.kind === 'leaf' ? 'Close this pane?' : 'Close this pane and all its descendants?';
      const no = document.createElement('button'); no.textContent = 'cancel';
      no.addEventListener('click', () => c.remove());
      const yes = document.createElement('button'); yes.className = 'danger'; yes.textContent = 'close';
      yes.addEventListener('click', () => { c.remove(); closeNode(node); });
      c.append(t, no, yes);
      bars.insertBefore(c, bar);
    }
    // every tab of this pane as a card, each drawn by the same renderer at the
    // card's size: a tab holding a split looks like a split, a leaf like its
    // content's rung. Tapping one selects it, × closes it, + opens another.
    function openTabs(node) {
      const sheet = document.createElement('div'); sheet.className = 'mb-sheet';
      const head = document.createElement('div'); head.className = 'mb-sheet-head';
      const title = document.createElement('div'); title.className = 't';
      title.textContent = node.tabs.length + ' tab' + (node.tabs.length === 1 ? '' : 's');
      const back = document.createElement('button'); back.textContent = '‹'; back.title = 'back to the pane';
      back.addEventListener('click', () => sheet.remove());
      head.append(back, title);                                        // leaves by the back button; + to add is the last card
      const grid = document.createElement('div'); grid.className = 'mb-grid';
      node.tabs.forEach((t, i) => {
        const preview = mkNode(Object.assign({}, node.spec, { activeTab: i }), node.addr, node.parent, node.slot);
        const card = document.createElement('div'); card.className = 'mb-card' + (i === (node.spec.activeTab || 0) ? ' on' : '');
        const shot = document.createElement('div'); shot.className = 'shot';
        shot.appendChild(levelEl(preview, 150, null, 0, false, true));
        const cap = document.createElement('div'); cap.className = 'cap';
        const dot = document.createElement('span'); dot.className = 'mb-kind';
        const label = document.createElement('span'); label.className = 't' + (tabNamed(t) ? ' named' : '');
        label.textContent = t.label || labelOf(preview);
        // naming sits WITH the name, in the caption, rather than floating over
        // the preview where it covers the thing it is describing
        // The NAME is the handle: tapping it edits it in place. A button
        // beside it would only be a second way to reach the same word.
        label.title = 'tap to name this tab';
        label.addEventListener('click', (e) => {
          e.stopPropagation();
          const inp = document.createElement('input');
          inp.className = 'cap-edit'; inp.type = 'text'; inp.spellcheck = false;
          // the MODEL holds the name, not `t`. The sheet is built once and
          // survives the redraws that follow a rename, so the tab spec it
          // captured goes stale the moment you save — reading it back would
          // load the name you just replaced, and blurring would write it over
          // the new one.
          inp.value = liveLabel(node, i, t);
          inp.placeholder = labelOf(preview);                          // empty clears it: the tab describes its entry again
          let done = false;
          const finish = (keep) => {
            if (done) return; done = true;
            const v = inp.value.trim();
            inp.replaceWith(label);
            if (!keep) return;
            if (v === liveLabel(node, i, t)) { label.textContent = v || labelOf(preview); return; }   // nothing changed: nothing to write
            label.textContent = v || labelOf(preview);
            if (!model.cursorToAddr(node.addr)) return;
            model.setTabLabel(model.cursor && model.cursor.id, i, v);
            redraw();                                                  // the sheet sits over the body and survives it
          };
          inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); finish(true); } else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); } });
          inp.addEventListener('blur', () => finish(true));
          inp.addEventListener('click', (ev) => ev.stopPropagation());
          label.replaceWith(inp); inp.focus(); inp.select();
        });
        cap.append(dot, label);
        const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.title = 'close this tab';
        x.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!model.cursorToAddr(node.addr)) return;
          model.closeTab(model.cursor && model.cursor.id, i);
          sheet.remove(); redraw();
          const again = find(tree, node.addr);                  // stay in the grid, one card fewer
          if (again) openTabs(again);
        });
        card.append(x, shot, cap);
        card.addEventListener('click', () => { if (model.cursorToAddr(node.addr)) { model.selectTab(model.cursor && model.cursor.id, i); sheet.remove(); redraw(); } });
        grid.appendChild(card);
      });
      const more = document.createElement('div'); more.className = 'mb-newtab'; more.textContent = '+ new tab';
      more.addEventListener('click', () => { if (model.cursorToAddr(node.addr)) { model.newTab(model.cursor && model.cursor.id, '/'); sheet.remove(); redraw(); } });
      grid.appendChild(more);
      sheet.append(head, grid);
      root.appendChild(sheet);                                       // over everything, and not wiped by a redraw of the body
    }
    // drop this pane's cached content (and anything under it) and build again
    function refreshAt(node) {
      const drop = (n) => {
        if (n.kind === 'leaf') for (const k of [...pool.keys()]) {
          if (k.slice(0, k.indexOf('\u0000')) !== (n.path || '')) continue;
          pool.get(k).forEach((el) => { destroyEl(el); scrollOf.delete(el); });
          pool.delete(k);
        }
        n.kids.forEach(drop);
      };
      drop(node);
      redraw();
    }
    // actions BORROW the model's cursor for the length of the call — gmux acts
    // on a cursor — but nothing persists it: walking never selects.
    const withCursor = (fn) => { if (model.cursorToAddr(seat)) fn(); };
    // Walking in pushes a history entry, so the back gesture climbs back out
    // instead of abandoning the session — and the Android edge-swipe, which no
    // page can intercept, becomes the right gesture rather than a hazard. The
    // position rides in history.state, NOT in the URL: the session's own state
    // stays the system of record and the link stays clean.
    function goTo(addr) {
      orphan = null; seat = addr;
      redraw();                                          // draw re-shapes the history for where we land
    }
    // Back/forward BECOME THE SEATED TAB'S HISTORY. The edge swipe cannot be
    // prevented on a phone — it is the system's gesture, and Chrome also
    // navigates on horizontal overscroll — so rather than fight it we give it
    // the meaning it already looks like it has: swipe back goes back through
    // the moments of the tab you are sitting in, swipe forward goes forward.
    // Leaving the app takes a back from a tab with nothing behind it, which
    // is what back means everywhere else.
    //
    // The shape that makes it work is three entries of our own with the caret
    // parked in the MIDDLE, so there is always one to fall onto in either
    // direction. Landing on an outer one says which way the gesture went; we
    // act on it and re-centre. Re-centring is itself a history move, so every
    // pop it causes is swallowed by `navFix`.
    let navFix = 0;                                        // pops still owed to our own re-centring
    let navAt = null;                                      // the index we believe we are parked on
    const NAV_MID = 1;
    const shapeNav = () => {
      if (navFix) return;
      const st = history.state || {};
      if (typeof st.nav === 'number') { navAt = st.nav; return; }
      try {
        // claim three of our own and sit in the middle. The entry before the
        // first is the page we came from: two backs from centre, and the
        // first of those is ours to intercept.
        history.replaceState({ nav: 0 }, '');
        history.pushState({ nav: 1 }, '');
        history.pushState({ nav: 2 }, '');
        navFix = 1; navAt = NAV_MID;
        history.go(-1);
      } catch (_) { navAt = null; }
    };
    const recentre = (from) => {
      // step back to the middle from whichever side we landed on
      const d = NAV_MID - from;
      if (!d) return;
      navFix = 1; navAt = NAV_MID;
      try { history.go(d); } catch (_) { navFix = 0; }
    };
    window.addEventListener('popstate', (e) => {
      if (navFix) { navFix--; return; }                    // our own re-centring landing
      const st = (e && e.state) || history.state || {};
      if (typeof st.nav !== 'number') { navAt = null; return; }   // not one of ours: let it be
      const was = navAt == null ? NAV_MID : navAt;
      navAt = st.nav;
      if (st.nav === was) return;
      // back is a smaller index, forward a larger one
      withCursor(() => {
        const id = model.cursor && model.cursor.id;
        if (st.nav < was) model.back(id); else model.forward(id);
        redraw();
      });
      recentre(st.nav);
    });
    function routeOpen(addr, path, name) {
      if (!model.cursorToAddr(addr)) return;
      // spell the destination the way the pane that opened it is spelled, so
      // walking down from @clanker stays under @clanker instead of turning
      // into the place the name resolves to
      const from = find(tree, addr);
      const here = from && from.path ? psNs(from.path) : null;
      const to = here ? psMoment(psRel(here, path)) : path;
      model.openFrom(model.cursor && model.cursor.id, to, name);
      const dest = model.cursorAddr();
      if (dest) seat = dest;
      redraw();
    }
    function navTo(path) { withCursor(() => { model.navigate(null, path); redraw(); }); }

    // ---- gestures: a swipe is lateral, between the two sides of a division ----
    // Judging the gesture at its END is too late on a phone: `touch-action:
    // pan-y` lets the browser claim it for a vertical scroll the moment the
    // finger drifts, and it then fires pointercancel — the swipe is simply
    // lost, which is why it only ever worked on content too short to scroll.
    // So claim it as soon as it reads horizontal: preventDefault() in
    // touchmove stops the browser starting a scroll, and takes Chrome's
    // horizontal overscroll back/forward navigation out of the running too.
    // The gesture is PHYSICAL: the content follows your finger. Dragging left
    // pulls the right/bottom side in from the right; dragging right pulls the
    // left/top side in. Both levels ride a track that tracks the finger, so you
    // are grabbing the screen and pulling the other one through — released past
    // a quarter width it carries on and commits, short of that it springs back.
    const SWIPE_MIN = 10;                                  // px before we claim the gesture
    // Gestures belong to content that asks for them, the same way menus do. A
    // rendering declares the axes it pans with data-pan ("x", "y", "xy") on
    // itself or any ancestor inside the body, and the swipe will not claim an
    // axis the content owns — a map takes both, and you change panes with the
    // dots instead. This has to be a DECLARATION rather than an event: the
    // claim happens before the browser commits the gesture, so there is no
    // waiting to see whether the content handled it.
    const ownsAxis = (t, axis) => {
      for (let n = t; n && n !== body; n = n.parentElement) {
        const v = n.dataset && n.dataset.pan;
        if (v) return v === 'xy' || v.indexOf(axis) >= 0;
      }
      return false;
    };
    const destFor = (dx) => {
      const node = find(tree, seat); if (!node) return null;
      return sibling(node, dx < 0 ? 'b' : 'a');            // left → the side to your right
    };
    const beginDrag = (dx) => {
      const node = find(tree, seat); if (!node) return null;
      const dest = destFor(dx); if (!dest) return null;
      const w = body.clientWidth; if (!w) return null;
      const h = body.clientHeight || window.innerHeight - 90;
      const cursorAddr = (model.serialize() || {}).cursor;
      const cell = (el) => { const c = document.createElement('div'); c.style.cssText = 'flex:0 0 ' + w + 'px;width:' + w + 'px;height:100%;position:relative'; c.appendChild(el); return c; };
      const cur = cell(levelEl(node, h, cursorAddr, 0, true));
      const nxt = cell(levelEl(dest, h, cursorAddr, 0, true));
      const destIsRight = dx < 0;
      const track = document.createElement('div');
      track.style.cssText = 'position:absolute;top:0;left:0;height:100%;display:flex;width:' + (2 * w) + 'px;will-change:transform';
      track.append(destIsRight ? cur : nxt, destIsRight ? nxt : cur);
      const base = destIsRight ? 0 : -w;                   // keep the pane you are on in view
      track.style.transform = 'translateX(' + base + 'px)';
      body.textContent = '';
      body.appendChild(track);
      return { dest, track, w, base, destIsRight, t0: Date.now() };
    };
    const dragMove = (dx) => {
      if (!drag) return;
      const lim = drag.destIsRight ? Math.min(0, dx) : Math.max(0, dx);   // no rubber-banding past the edge
      drag.track.style.transform = 'translateX(' + (drag.base + lim) + 'px)';
    };
    const dragEnd = (dx) => {
      const d = drag; if (!d) return;
      // A flick counts as much as a haul. Distance alone wanted a quarter of
      // the pane — about a hundred px across a strip a couple of fingers tall —
      // so an ordinary quick swipe sprang back and you had to do it twice.
      // Either travelling far enough OR moving fast enough carries it over.
      const dt = Math.max(1, Date.now() - d.t0);
      const speed = Math.abs(dx) / dt;                     // px per ms
      const past = Math.abs(dx) > d.w * 0.12 || speed > 0.3;
      const to = past ? (d.destIsRight ? d.base - d.w : d.base + d.w) : d.base;
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        drag = null;
        if (!past) { redraw(); return; }
        // Ask what is beside me NOW, rather than trusting the address taken when
        // the finger went down: an address names a tab index at every level, so
        // a workspace that moved mid-swipe (a streaming log, a pane closing)
        // leaves that address pointing elsewhere — and committing it drops the
        // seat somewhere unrelated, which shows up as the level's dots changing
        // under you.
        const fresh = find(treeOf(model.serialize()), seat);
        const to = fresh && sibling(fresh, d.destIsRight ? 'b' : 'a');
        if (to) goTo(to.addr); else redraw();
      };
      d.track.addEventListener('transitionend', finish, { once: true });
      setTimeout(finish, 320);                             // transitionend can be skipped if nothing moves
      d.track.style.transition = 'transform ' + (speed > 0.6 ? '.13s' : '.2s') + ' cubic-bezier(.22,.61,.36,1)';
      requestAnimationFrame(() => { d.track.style.transform = 'translateX(' + to + 'px)'; });
    };
    // Tap and drag share the strip. Under SWIPE_MIN the gesture never became
    // a drag, so it was a tap: go to whichever dot the finger was nearest.
    const tapDot = (x) => {
      let best = null, bestD = Infinity;
      for (const d of dots.children) {
        const r = d.getBoundingClientRect(), gap = Math.abs(x - (r.left + r.width / 2));
        if (gap < bestD) { bestD = gap; best = d; }
      }
      if (best && best._addr) goTo(best._addr);
    };
    // A drag ends with a ghost click on mobile; swallow exactly one so the
    // commit does not also read as a tap on a dot.
    const eatClick = () => {
      const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
      swipe.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => swipe.removeEventListener('click', stop, { capture: true }), 400);
    };
    let sx = 0, sy = 0, swiping = false, touching = false, tracking = false;
    swipe.addEventListener('touchstart', (e) => {
      if (drag || e.touches.length !== 1) { touching = false; return; }   // a pinch is not a swipe
      const t = e.touches[0]; sx = t.clientX; sy = t.clientY; swiping = false; touching = true;
    }, { passive: true });
    swipe.addEventListener('touchmove', (e) => {
      if (!touching || e.touches.length !== 1) return;
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (!swiping && Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
        swiping = true;
        drag = beginDrag(dx);                              // no sibling that way → nothing to drag
        if (!drag) touching = false;
      }
      if (swiping) { e.preventDefault(); dragMove(dx); }   // the gesture is ours: no scroll, no back-swipe
    }, { passive: false });
    swipe.addEventListener('touchend', (e) => {
      if (!touching) return;
      touching = false;
      const t = e.changedTouches && e.changedTouches[0];
      if (!swiping) { tapDot(t ? t.clientX : sx); return; }
      swiping = false;
      e.preventDefault(); eatClick();                      // the drag was the gesture, not a tap
      dragEnd(t ? t.clientX - sx : 0);
    });
    swipe.addEventListener('touchcancel', () => { touching = false; swiping = false; if (drag) dragEnd(0); });
    // mouse / trackpad: same physics, nothing competing for the gesture
    swipe.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || drag) return; sx = e.clientX; sy = e.clientY; tracking = true; });
    swipe.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !tracking) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!drag && Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) { drag = beginDrag(dx); if (!drag) tracking = false; }
      if (drag) dragMove(dx);
    });
    swipe.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' || !tracking) return;
      tracking = false;
      if (!drag) { tapDot(e.clientX); return; }
      dragEnd(e.clientX - sx);
    });
    swipe.addEventListener('pointercancel', () => { tracking = false; if (drag) dragEnd(0); });

    model.addEventListener('gmux-change', schedule);
    // Android fires `resize` when the soft keyboard opens, because the viewport
    // height shrinks. A redraw rebuilds the bars from scratch, which destroys
    // the very input you just focused — the keyboard appears and instantly
    // closes again. Only a WIDTH change is a relayout we care about (rotation,
    // a resized window); a height-only change is the keyboard, so leave it be.
    let lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      if (w === lastW) return;
      lastW = w;
      redraw();
    });
    // ---- hosted: the host holds the arrangement, so there is no client ----
    // The same case the tiled client has below, which this one never got: it
    // was written when a workspace was only ever a session, so it took the
    // name it was handed and attached. Nautilus hands it a ROOM name, and a
    // room is not a session -- so every room whose name did not happen to
    // match one answered 404, and only on a phone, because only a phone
    // comes through here.
    if (typeof opts.onLayout === 'function' || (opts.spec && typeof opts.spec === 'object')) {
      psSnaps(model, () => null);
      (async () => {
        if (opts.spec && typeof opts.spec === 'object') {
          await prefetchSpec(opts.spec);
          model.restore(opts.spec);
        } else {
          model.open('/', 'here');
        }
        redraw();
      })();
      if (typeof opts.onLayout === 'function') {
        model.addEventListener('gmux-change', () => opts.onLayout(model.serialize()));
        opts.onLayout(model.serialize());
      }
      return;
    }
    sessionClient(model, root, sessionName, redraw).attach();
  }
  // ---- one moment, standing on its own ----
  //
  // /grubbery/explorer/p/<path> shows what a gmux pane shows, by running
  // the same +paneContent: the declarations governing the path pick the
  // view, so one view's code answers for every path it claims and the
  // path is the only thing that differs between two of them.
  //
  // What a page has not got is a workspace, so it brings a stub. The few
  // things a rendering asks of its host are answered the way a page can
  // answer them -- going somewhere is the tab's own address -- and what
  // only means something inside a tiling workspace does nothing. A null
  // cursor is what stops +psLanded, which otherwise moves focus on behalf
  // of a pane that is not there.
  if (typeof opts.moment === 'string' && opts.moment) {
    while (root.firstChild) root.removeChild(root.firstChild);
    root.style.cssText = 'display:block;height:100%';
    const pageFor = (m) => '/grubbery/explorer/p' + psMoment(m);
    const go = (m) => { location.href = pageFor(m); };
    let shown = null;
    // the host that frames this page, if one does: left on the frame element
    // before this document existed, so it is here from the first line of
    // script and never has to be waited for
    const upHost = () => {
      try {
        const h = window.frameElement && window.frameElement._psHost;
        return (h && typeof h.openFrom === 'function') ? h : null;
      } catch (_) { return null; }
    };
    const stub = {
      cursor: null,
      //  the render mode the host was in, carried over as ?psmode (see
      //  +frameAt). Without it a framed pane is always the default view
      //  and raw -- the editor -- is unreachable.
      viewOf: () => (typeof opts.mode === 'string' ? opts.mode : ''),
      redrawBars: () => {},
      focusContent: () => {},
      querySelector: () => null,
      // a moment respelled (a dir that turned out to be a grub) is the
      // same page, so correct the address rather than reloading it
      respell: (id, m) => {
        //  the host keeps the pane, so it keeps the spelling; this page's
        //  own address follows either way
        const up = upHost();
        if (up && typeof up.respell === 'function') up.respell(m);
        try { history.replaceState(null, '', pageFor(m)); } catch (_) {}
      },
      // Opening belongs to whoever holds the other panes.
      //
      // A layout says where a pane's opens land ({open:{to:'#content'}}),
      // and only the host can put something there. Framed, these go up; in
      // a tab of its own there is nowhere else to put a moment, so the page
      // goes there itself.
      open: (m, o) => { const h = upHost(); if (h) { h.openFrom(m, o && o.name); return; } go(m); },
      openFrom: (id, m, name) => { const h = upHost(); if (h) { h.openFrom(m, name); return; } go(m); },
      closeFrom: (id, m) => { const h = upHost(); if (h) h.closeFrom(m); },
      // A layout is an arrangement of panes, and there is one pane here.
      //
      // Framed, the host that owns the pane tree is one call away and this
      // pane is the one the layout replaces, so it is asked (+offerHost).
      // In a bare tab there is nobody to ask: say so, rather than leave the
      // spinner turning on a layout that will never open -- which is what
      // doing nothing here used to do, framed or not.
      // A layout is an arrangement of panes, and there is one pane here.
      //
      // Framed, the host owns the pane tree and this pane is the one the
      // layout replaces, so it is handed back up. The host leaves the way
      // to do that on the frame element itself, which is reachable from
      // here the moment this runs -- no waiting, nothing to race.
      replaceWithLayout: (id, spec, src) => {
        const host = upHost();
        if (host && typeof host.becomeLayout === 'function') { host.becomeLayout(spec, src); return; }
        // a tab of its own, with no workspace around it. A layout names
        // several places at once and this page draws one, so say which it
        // is and that the panes are the part that cannot be drawn here.
        if (shown) {
          psWaitFail(shown,
            'this place opens as several panes at once, which a single page cannot show',
            opts.moment);
        }
      },
      refresh: () => {
        try { if (shown && shown._fv && shown._fv.destroy) shown._fv.destroy(); } catch (_) {}
        if (shown) { shown._dead = true; shown.remove(); }
        shown = paneContent(stub, 'p', opts.moment);
        if (shown) root.appendChild(shown);
      },
    };
    stub.refresh();
    // what a host framing this page calls when the roads it follows move.
    // The view updates itself if it knows how, and the page is rebuilt if
    // it does not -- either way the document stays, which is the whole
    // reason the workspace keeps the frame rather than remounting it.
    try {
      window.__psPane = {
        update: (ev) => {
          const fv = shown && shown._fv;
          if (fv && typeof fv.onUpdate === 'function') { try { fv.onUpdate(ev); return; } catch (_) {} }
          stub.refresh();
        },
      };
    } catch (_) {}
    return;
  }
  if (opts.panes) {
    // /grubbery/explorer: the SESSIONS page — the workspaces the ship holds,
    // open one (attaching this tab to it, taking it over from another), or
    // start one. /grubbery/explorer/s/<name>: attached to that session.
    // Nothing else is a workspace: a session is the ship's record, and a
    // name is one keystroke away on the sessions page.
    while (root.firstChild) root.removeChild(root.firstChild);
    // A workspace page, or a workspace inside somebody else's page.
    //
    // The explorer's own page owns the window: it fills the viewport, marks
    // up <body>, finds its session in the url and talks to the ship about
    // it. A HOST instead names the session, sizes the element, and holds
    // the arrangement itself -- which is what lets a workspace be a place
    // rather than a session. A session needs a protocol because it is flat
    // and anonymous and two tabs may claim it; something with a name, a
    // place and an owner needs none of that.
    //
    // Both are this function. Nothing below asks which it is except where
    // the answer actually differs.
    const hosted = typeof opts.session === 'string' && opts.session !== '';
    if (hosted) {
      root.style.cssText = 'display:block;height:100%';
    } else {
      root.style.cssText = 'display:block;height:100vh;height:100dvh';
      document.body.classList.add('cols');
    }
    const here = location.pathname.replace(/\/+$/, '');
    const sm = here.match(/^\/grubbery\/explorer\/s\/([a-z][a-z0-9-]*)$/);
    const sessionName = hosted ? opts.session : (sm ? sm[1] : null);
    if (!sessionName) { sessionsPage(root, SESSION_API, psWait, psWaitFail); return; }
    // A phone walks the palace instead of tiling it. What makes it a phone is
    // the POINTER, not the width: a finger cannot hit a pane bar or drag a
    // divider at any size, a phone held sideways is wider than plenty of
    // desktop windows, and one asked to "request desktop site" reports a
    // width it does not have. A touchscreen laptop keeps its mouse, so it
    // keeps the tiled client. A narrow window still gets the phone client so
    // it can be worked on from a desktop, and ?m=1 / ?m=0 force either way.
    // "Request desktop site" defeats BOTH of those: it reports a fine pointer
    // AND a ~980px viewport, so a real phone reads as a desktop. What it does
    // not fake is the hardware — maxTouchPoints is a device capability, and
    // screen.width is the physical screen rather than the layout viewport. A
    // touch device whose SCREEN is phone-sized is a phone whatever it claims,
    // while a touchscreen laptop still has a big screen and keeps the tiling.
    const mq = (q) => { try { return window.matchMedia(q).matches; } catch (_) { return false; } };
    const finger = mq('(pointer: coarse)') && !mq('(any-pointer: fine)');
    const touch = (navigator.maxTouchPoints || 0) > 0;
    const smallScreen = ((window.screen && window.screen.width) || 9999) <= 900;
    const MOBILE = PS_MOBILE;
    PS_MODE = MOBILE ? 'mobile' : 'desktop';                            // what every viewer request below now carries
    // ?diag=1: what THIS device actually reports, so a phone that picks the
    // wrong client can say why without anyone guessing at its media queries.
    if (/[?&]diag=1/.test(location.search)) {
      const pre = document.createElement('pre');
      pre.style.cssText = 'margin:0;padding:16px;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-all';
      pre.textContent = JSON.stringify({
        decision: MOBILE ? 'PHONE client' : 'TILED client',
        sessionName, finger, touch, smallScreen,
        pointerCoarse: mq('(pointer: coarse)'), anyPointerFine: mq('(any-pointer: fine)'),
        maxWidth720: mq('(max-width: 720px)'),
        innerWidth: window.innerWidth, screenWidth: window.screen && window.screen.width,
        devicePixelRatio: window.devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints,
        ua: navigator.userAgent,
      }, null, 2);
      root.appendChild(pre);
      return;
    }
    // Published BEFORE the client is chosen. These are what a host
    // reaches for -- the waiting block and the listing menus -- and the
    // phone client returns below, so setting them further down handed
    // them to the tiled client alone. A host on a phone then had no
    // menus at all, silently: +deskMenu reads window.PsMenu and bails.
    // What a host can reach that has no panes of its own: the waiting block
    // (a ring over a line, so it says "still reading" in the same hand the
    // panes do) and the listing menus. dirMenu/itemMenu route every action
    // through el._ctx.route, so a shim whose route() is the host's opener
    // gets the same menu doing the same things somewhere there are none.
    window.PsWait = psWait;
    // What a host can reach to make a walk instant: the same up-front fetch
    // a restore does, run early on a spec the host already holds. The primes
    // it leaves are the ones +restore would otherwise go and get, so warming
    // costs nothing twice and a spec warmed too long ago simply isn't.
    window.PsPrefetch = prefetchSpec;
    // A host that knows which directory it is about to show can warm that
    // listing directly: a desktop is a directory, and its contents are what
    // the walk renders. Same store and same ten seconds as a spec's.
    window.PsPrefetchDir = (dirUrl) => {
      const key = String(dirUrl).replace(/\?.*$/, '') + '?list=1';
      if (dirFor(key)) return Promise.resolve();
      return fetch(key, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d && Array.isArray(d.children)) DIRS.set(key, { data: d, at: Date.now() }); })
        .catch(() => {});
    };
    window.PsMenu = {
      dir: (dirUrl, route) => dirMenu({ _ctx: { route } }, dirUrl),
      item: (it, dirUrl, route) => itemMenu({ _ctx: { route } }, { ...it, __dir: dirUrl }),
      // The menu is one element, made once and parked in the mount root --
      // which for a host is the workspace, and a host may hide that. It is
      // position:fixed, so where it hangs costs it nothing and the caller
      // says where: somewhere not hidden, carrying the colours it should
      // be wearing.
      show: (items, x, y, into) => {
        const m = psChrome();
        const home = into || document.body;
        if (m.parentNode !== home) home.appendChild(m);
        showMenu(items, x, y);
      },
    };
    if (sessionName && MOBILE) { mobileWorkspace(root, sessionName, opts); return; }
    const ps = document.createElement('gmux-host');
    // the same handle the phone client publishes: a host opens through this
    // rather than finding a host element for itself
    try { window.PsWorkspace = ps; } catch (_) {}
    // the pane gmux seeds before the workspace has restored is not empty, it
    // is waiting: until the session is in,
    // a pane with nothing in it shows the same ring every fetching pane
    // shows. After that, an empty pane says so.
    let booting = true;
    ps.leafFactory = () => {
      const el = document.createElement('div');
      if (booting) { psWait(el, 'loading', sessionName || 'workspace'); return el; }
      el.className = 'ps-empty'; el.textContent = 'empty pane'; el.style.cssText = 'height:100%';
      return el;
    };
    const booted = () => { if (!booting) return; booting = false; for (const w of ps.querySelectorAll('.ps-pane-body > .ps-wait')) { const p = w.closest('.ps-pane'); if (p && ps.pathOf(p.dataset.paneId) == null) ps.refresh(p.dataset.paneId); } };
    ps.style.cssText = 'display:block;height:100%';
    ps.renderPath = (path, paneId, from) => paneContent(ps, paneId, path, from);
    ps.tabInfo = (p) => paneTabInfo(ps, p);          // the workspace is the host's, not this function's
    // a symbolic moment's tooltip: where it landed
    ps.pathHint = (p) => {
      const ns = psNs(p);
      if (psRoom(ns)) return psRoomAt(ns) || 'said against a room, and this is not one';
      return psLink(ns) ? (psResolved.get(ns) || 'resolving ' + ns) : '';
    };
    ps.pathChip = psChipParse;
    ps.pathChipAlt = psChipAlt;
    // the same path with new ?args: a viewer that takes args (onArgs on what
    // mount returned) is handed them and stays mounted, so a docs pane turns
    // the page without a remount, a wait block, or a refetch of its nav.
    // Anything else (another path, a built-in rendering, an action view, a
    // viewer without onArgs) is rebuilt as before.
    ps.reloadLayout = (id, src) => psReloadLayout(ps, id, src);           // ↻ on a layout pane re-reads its file
    ps.updateContent = (el, path) => {
      if (!el || el._dead || !el._fv) return false;
      // a framed page moving to another url: the frame goes there (or is there already)
      if (psIsUrl(path) && psIsUrl(el._moment || '') && typeof el._fv.goTo === 'function') { el._moment = path; el._fv.goTo(path.slice(4)); return true; }
      if (typeof el._fv.onArgs !== 'function') return false;
      if (psNs(el._moment || '') !== psNs(path)) return false;
      // a viewer that answers false to the new args wants a fresh mount
      const was = el._moment; el._moment = path;
      let kept = true; try { kept = el._fv.onArgs(psArgs(path)) !== false; } catch (_) { kept = false; }
      if (!kept) el._moment = was;
      return kept;
    };
    ps.viewModes = [{ id: 'rendered', glyph: '▣', title: 'rendered' }, { id: 'raw', glyph: '◰', title: 'raw file / plain listing' }];
    // explorer.json's `keys`: your bindings over gmux's, key to command name
    // (the names are in the keys list, and `null` drops one). Applied when the
    // settings land -- the defaults are already in force before that.
    cfgReady.then(() => {
      if (CFG.keys && Object.keys(CFG.keys).length) ps.keymap = CFG.keys;
      if (CFG.hoverBars === false) ps.toggleBars();          // a hidden bar stays hidden
      if (CFG.highlight !== 2) ps.highlight = CFG.highlight;  // 2 box and dim, 1 outline, 0 nothing
    });
    // the thing in the pane, without its own chrome. The state is the
    // moment's (?chrome=0), so it is linkable, it survives a reload and a
    // split carries it -- which is why gmux asks us for it instead of
    // keeping it. Offered only where the pane said it can answer (el._chrome).
    ps.paneToggles = PANE_TOGGLES.map((t) => Object.assign({}, t, {
      shows: (id) => { const el = ps.contentOf && ps.contentOf(id); return !!(el && el._chrome); },
      get: (id) => psChromeOn(ps.pathOf(id) || ''),
      set: (id, on) => ps.replaceMoment(id, psSetChrome(ps.pathOf(id) || '', on)),
    }));
    ps.onDestroy = (id, body) => { const c = body.firstChild; try { if (c && c._live) c._live(); } catch (_) {} try { if (c && c._gone) c._gone(); } catch (_) {} try { if (c && c._link) c._link(); } catch (_) {} try { if (c && c._headRO) c._headRO.disconnect(); } catch (_) {} try { if (c && c._fv) c._fv.destroy(); } catch (_) {} };
    root.appendChild(ps);
    paneCmdline(ps);
    // right-click: the rendering under the cursor answers (a viewer's
    // contextMenu, a built-in's _menu); nothing to say → the browser's own
    // menu. Capture, so the finder's handler never sees workspace clicks.
    root.addEventListener('contextmenu', (e) => {
      e.stopPropagation();
      if (e.target.closest('.ps-bar, drop-menu, .ps-form')) return;
      const body = e.target.closest('.ps-pane-body'); const el = body && body.firstChild;
      if (!el) return;
      let items = null;
      try {
        if (el._fv && typeof el._fv.contextMenu === 'function') items = el._fv.contextMenu(e);
        else if (typeof el._menu === 'function') items = el._menu(e);
        // a rendering with no menu of its own, whose rows still say what they
        // are (__item): the item's actions, or its dir's on whitespace
        if (!items || !items.length) { const hit = e.composedPath().find((x) => x && x.__item); if (hit) items = itemMenu(el, hit.__item); else if (el._dirUrl) items = dirMenu(el, el._dirUrl); }
      } catch (_) { items = null; }
      if (!items || !items.length) return;
      e.preventDefault();
      showMenu(items, e.clientX, e.clientY);
    }, true);
    const settled = () => { booted(); ps.layoutSources().forEach(({ id, src }) => psFollowLayout(ps, id, src)); };
    if (hosted) {
      // ---- hosted: the host holds the arrangement, so there is no client ----
      // No attach, no ops queue, no write-back, nobody to be passive to. The
      // host hands the arrangement in and takes it back out; the title is
      // the host's too, because what this workspace IS belongs to it.
      psSnaps(ps, () => null);
      (async () => {
        if (opts.spec && typeof opts.spec === 'object') {
          await prefetchSpec(opts.spec);
          ps.restore(opts.spec);
        } else {
          ps.open('/', 'here');
        }
        settled();
      })();
      // what the host saves, whenever the arrangement moves
      if (typeof opts.onLayout === 'function') {
        ps.addEventListener('gmux-change', () => opts.onLayout(ps.serialize()));
        opts.onLayout(ps.serialize());
      }
      return;
    }
    // ---- a session: this tab is its one client ----
    document.title = sessionName + ' · gmux';
    const client = sessionClient(ps, root, sessionName, settled);
    psSnaps(ps, (session) => session === sessionName ? client.active() : null);   // the attached client's id, or nothing
    client.attach();
    return;
  }
  load();
}

// the sessions page (/grubbery/explorer): the workspaces the ship holds.
// Each row: name, who holds it (a client attached, since when) or free, when
// it last changed; open attaches this tab (taking over). The list scrolls;
// the new-session form stays put. New: a name, and either an empty
// workspace or a layout file to start from.
// The pane switches this explorer offers, as they read. The workspace adds
// what they do (get/set/shows, over the moment); this page-level half is
// what a reference needs, and the sessions page has no workspace to ask.
const PANE_TOGGLES = [{
  id: 'chrome', glyph: '\u25a4', key: 'C',
  label: 'the pane\u2019s own chrome, or none of it',
  on: 'Show this pane\u2019s chrome', off: 'Hide this pane\u2019s chrome',
}];

// What the page opens with when the file says nothing. Beside the fields that
// describe them, so the form can fall back to the same value the page does --
// reading the file raw left a setting the file has never held with no value at
// all, and its control blank.
const CFG_DEFAULTS = { chrome: 'hidden', surface: 'editor', dirMode: 'table', badges: true,
                       hoverBars: true, highlight: 2, wrap: false, nums: true,
                       vim: true, finderView: 'list' };

// The settings explorer.json holds, as a form: what each one is called, what
// it means, and what it may be. Declared beside CFG_DEFAULTS -- a new setting
// is a default and a line here, and the panel grows by itself.
const CFG_FIELDS = [
  ['Opening', 'surface', 'A file opens in', 'the editor, or the reader (no vim, but the browser can find in it)',
   [['editor', 'the editor'], ['reader', 'the reader']]],
  ['Opening', 'dirMode', 'In a pane, a directory opens as', 'rows down the pane, or a grid of icons',
   [['table', 'rows'], ['grid', 'the grid']]],
  ['Opening', 'chrome', 'A pane starts with its own trim', 'the path crumbs, the tab bar and the buttons a pane draws around what it holds \u2014 hidden leaves the content alone on screen',
   [['hidden', 'hidden'], ['shown', 'shown']]],
  ['Panes', 'hoverBars', 'Hover brings a hidden bar back', 'with a pane\u2019s bar hidden, its top edge drops the bar in for a moment',
   'bool'],
  ['Panes', 'highlight', 'The keyboard\u2019s selection shows as', 'how plainly the chosen pane is marked, and a chosen GROUP of panes especially',
   [[2, 'a box, and the rest dimmed'], [1, 'an outline on the pane'], [0, 'nothing']]],
  ['Listings', 'badges', 'Tags in the sidebar tree', 'a shield on a directory that is restricted, and a chip naming a directory\u2019s neck or a file\u2019s blot \u2014 click one to open it',
   'bool'],
  ['Listings', 'finderView', 'Outside a workspace, a directory opens as', 'the page at a directory\u2019s own url, where the explorer is the whole window rather than a pane',
   [['list', 'rows down the page'], ['grid', 'a grid of icons'], ['cols', 'columns you walk rightward']]],
  ['Editing', 'vim', 'Vim keybindings', 'off on a touch device whatever this says \u2014 a finger has no keyboard to map',
   'bool'],
  ['Editing', 'wrap', 'Wrap long lines', 'in the reader and the editor alike', 'bool'],
  ['Editing', 'nums', 'Line numbers', 'down the left of the source', 'bool'],
];

// What a pane's own `:` verbs are for. Declared beside nothing in
// particular because two pages show them and only one of them has panes;
// the verbs themselves are in `verbs` inside paneCmdline.
const VERB_HELP = [
  ['e <path>', 'open that path in this pane; bare :e re-reads the file'],
  ['vs <path>', 'split right, the path there (or empty)'],
  ['sp <path>', 'split down, the path there (or empty)'],
  ['q', 'close this tab \u2014 in a file with unsaved text it refuses, and :q! drops them'],
  ['wq / x', 'save if the file changed, then close \u2014 with no file, closes anyway and says so'],
  ['w', 'save \u2014 needs a file; with a changed mime type, saves that too'],
  ['mime <type>', 'set the mime type \u2014 needs a file; bare :mime says what it is'],
  ['chrome', 'the pane\u2019s own chrome, or none of it \u2014 in a file, the editor alone'],
  ['\u2026 and the app\u2019s own', 'an app declares its verbs in verb.json at its root \u2014 :git status in a repo. Tab lists whichever the moment offers; the answer opens at the pane\u2019s foot, Esc closes it'],
];

// +prefsModal: one panel for everything about how this explorer behaves --
// the settings, the prefixed keys (which it also lets you rebind) and the `:`
// verbs. Built
// rather than written into the page template -- the panes workspace empties
// the element it mounts into, so anything in a template is gone there.
//
// Both lists come from where the things are defined: gmux's command table
// and VERB_HELP.
function prefsModal(host, verbs, cfg, url, vimFor, vimUrl) {
  const md = document.createElement('modal-dialog');
  md.style.cssText = '--md-width: 780px';
  const title = document.createElement('h3'); title.className = 'm-title'; title.textContent = 'explorer';
  const tabs = document.createElement('div'); tabs.className = 'kh-tabs';
  const bSet = document.createElement('button'); bSet.className = 'kh-tab on'; bSet.textContent = 'settings';
  const bKeys = document.createElement('button'); bKeys.className = 'kh-tab'; bKeys.textContent = '\u2303B keys';
  const bVim = document.createElement('button'); bVim.className = 'kh-tab'; bVim.textContent = 'vim';
  const bVerbs = document.createElement('button'); bVerbs.className = 'kh-tab'; bVerbs.textContent = ': commands';
  tabs.append(bSet, bKeys, bVim, bVerbs);
  const boxSet = document.createElement('div'); boxSet.className = 'kh-body';
  const boxKeys = document.createElement('div'); boxKeys.className = 'kh-body'; boxKeys.hidden = true;
  const boxVim = document.createElement('div'); boxVim.className = 'kh-body'; boxVim.hidden = true;
  const boxVerbs = document.createElement('div'); boxVerbs.className = 'kh-body'; boxVerbs.hidden = true;
  const note = document.createElement('div'); note.className = 'kh-note';
  const actions = document.createElement('div'); actions.className = 'm-actions';
  const reset = document.createElement('button'); reset.textContent = 'back to the defaults';
  const save = document.createElement('button'); save.className = 'primary'; save.textContent = 'save';
  actions.append(reset, save);
  md.append(title, tabs, boxSet, boxKeys, boxVim, boxVerbs, note, actions);
  host.appendChild(md);
  const rows = (box, groups, note, bothEnds) => {
    box.textContent = '';
    const say = (text) => {
      const n = document.createElement('div'); n.className = 'kh-note'; n.textContent = text;
      box.appendChild(n);
    };
    if (note && bothEnds) say(note);
    for (const [name, list] of groups) {
      if (!list || !list.length) continue;
      // an unnamed group is just the rows: one flat list needs no heading
      if (name) { const h = document.createElement('div'); h.className = 'kh-grp'; h.textContent = name; box.appendChild(h); }
      for (const [k, d, name, then, after] of list) {
        const r = document.createElement('div'); r.className = 'kh-row';
        // the key column: what comes before, the key itself, what finishes it.
        // A sequence reads as a sequence rather than as a sentence about one.
        const cell = document.createElement('span'); cell.className = 'kh-keys';
        if (after) cell.append(Object.assign(document.createElement('span'), { className: 'kh-k kh-dim', textContent: after }),
                               Object.assign(document.createElement('span'), { className: 'kh-then', textContent: '\u2026' }));
        // a command's key is a button you can press a key into; a range or
        // the arrows are not ours to move, so they stay as text
        const g2 = G();
        const pinned = !name || (g2 && g2.RESERVED && g2.RESERVED[keyOf(name)]);
        cell.appendChild((name && k && !pinned && !/[\u2013\u2190]/.test(k)) ? keyBtn(name)
                 : Object.assign(document.createElement('span'), { className: 'kh-k', textContent: k }));
        if (then) cell.append(Object.assign(document.createElement('span'), { className: 'kh-then', textContent: 'then' }),
                              Object.assign(document.createElement('span'), { className: 'kh-k kh-dim', textContent: then }));
        const de = document.createElement('span'); de.className = 'kh-d'; de.textContent = d;
        r.append(cell, de); box.appendChild(r);
      }
    }
    if (note) say(note);
  };
  // which tab, and what the buttons at the foot mean on it: the `:` verbs are
  // a reference with nothing to save, so the actions go away there
  let shown = 'settings';
  const tab = (which) => {
    shown = which;
    bSet.classList.toggle('on', which === 'settings');
    bKeys.classList.toggle('on', which === 'keys');
    bVim.classList.toggle('on', which === 'vim');
    bVerbs.classList.toggle('on', which === 'verbs');
    boxSet.hidden = which !== 'settings';
    boxKeys.hidden = which !== 'keys';
    boxVim.hidden = which !== 'vim';
    boxVerbs.hidden = which !== 'verbs';
    actions.hidden = which === 'verbs';
    reset.hidden = which !== 'keys';
    reset.textContent = 'back to the default keys';
    note.textContent = '';
  };
  bSet.addEventListener('click', () => tab('settings'));
  bVim.addEventListener('click', () => tab('vim'));
  bKeys.addEventListener('click', () => tab('keys'));
  bVerbs.addEventListener('click', () => tab('verbs'));
  // ---- the settings ----
  const inputs = new Map();
  {
    let group = null;
    for (const [grp, key, label, about, kind] of CFG_FIELDS) {
      if (grp !== group) {
        group = grp;
        const h = document.createElement('div'); h.className = 'kh-grp'; h.textContent = grp;
        boxSet.appendChild(h);
      }
      const row = document.createElement('div'); row.className = 'cfg-row';
      const l = document.createElement('label'); l.textContent = label;
      let input;
      if (kind === 'bool') { input = document.createElement('input'); input.type = 'checkbox'; }
      else {
        input = document.createElement('select');
        for (const [v, text] of kind) {
          const o = document.createElement('option'); o.value = String(v); o.textContent = text;
          input.appendChild(o);
        }
      }
      const d = document.createElement('div'); d.className = 'cfg-about'; d.textContent = about;
      row.append(l, input); boxSet.append(row, d);
      inputs.set(key, [input, kind]);
    }
  }
  const fillSettings = () => {
    const c = Object.assign({}, CFG_DEFAULTS, cfg ? cfg() : {});
    for (const [key, [input, kind]] of inputs) {
      if (kind === 'bool') input.checked = c[key] !== false;
      else input.value = String(c[key]);
    }
  };
  const settingsOut = () => {
    const out = {};
    for (const [key, [input, kind]] of inputs) {
      if (kind === 'bool') { out[key] = input.checked; continue; }
      // the value off the option, not the string in the field: `highlight` is
      // a number, and a config that has never held it cannot say so
      const hit = kind.find(([v]) => String(v) === input.value);
      out[key] = hit ? hit[0] : input.value;
    }
    return out;
  };

  // ---- the editor's own config ----
  // vim-editor.json: the palette, and the mappings VimEditor hands to
  // CodeMirror.Vim at load. `options` is a free map passed straight to
  // Vim.setOption, so there is no set of controls to draw for it -- it stays
  // in the file, and this panel keeps whatever is there.
  let vimCfg = {};
  const vimTheme = document.createElement('select');
  for (const [v, t] of [['room', 'the room\u2019s own'], ['github-light', 'github light'], ['default', 'codemirror default']]) {
    const o = document.createElement('option'); o.value = v; o.textContent = t; vimTheme.appendChild(o);
  }
  {
    const h = document.createElement('div'); h.className = 'kh-grp'; h.textContent = 'Colours';
    const row = document.createElement('div'); row.className = 'cfg-row';
    const l = document.createElement('label'); l.textContent = 'Highlighting';
    row.append(l, vimTheme);
    const d = document.createElement('div'); d.className = 'cfg-about';
    d.textContent = 'the palette, for reading and editing alike \u2014 both use the same highlighter';
    boxVim.append(h, row, d);
  }
  const mapHead = document.createElement('div'); mapHead.className = 'kh-grp'; mapHead.textContent = 'Mappings';
  const mapList = document.createElement('div');
  const addMap = document.createElement('button'); addMap.className = 'cfg-add'; addMap.textContent = '+ a mapping';
  const mapNote = document.createElement('div'); mapNote.className = 'cfg-about';
  mapNote.textContent = 'typed in the editor: a key sequence, what it stands for, and the mode it applies in. Taken at load, so a change needs a reload.';
  boxVim.append(mapHead, mapList, addMap, mapNote);

  const mapRow = (m) => {
    const row = document.createElement('div'); row.className = 'cfg-map';
    const lhs = document.createElement('input'); lhs.placeholder = 'jj'; lhs.value = m.lhs || '';
    const rhs = document.createElement('input'); rhs.placeholder = '<Esc>'; rhs.value = m.rhs || '';
    const mode = document.createElement('select');
    for (const v of ['insert', 'normal', 'visual']) {
      const o = document.createElement('option'); o.value = v; o.textContent = v; mode.appendChild(o);
    }
    mode.value = m.mode || 'insert';
    const del = document.createElement('button'); del.className = 'cfg-del'; del.textContent = '\u00d7';
    del.title = 'drop this mapping';
    del.addEventListener('click', () => row.remove());
    row.append(lhs, rhs, mode, del);
    mapList.appendChild(row);
  };
  addMap.addEventListener('click', () => mapRow({}));
  const fillVim = () => {
    vimCfg = vimFor ? (vimFor() || {}) : {};
    vimTheme.value = vimCfg.theme || 'room';
    mapList.textContent = '';
    for (const m of (Array.isArray(vimCfg.mappings) ? vimCfg.mappings : [])) mapRow(m);
  };
  const vimOut = () => {
    const maps = [];
    for (const row of mapList.children) {
      const [lhs, rhs, mode] = row.children;
      if (!lhs.value.trim() || !rhs.value.trim()) continue;        // half a mapping is not one
      maps.push({ lhs: lhs.value.trim(), rhs: rhs.value.trim(), mode: mode.value });
    }
    return Object.assign({}, vimCfg, { theme: vimTheme.value, mappings: maps });
  };

  // ---- remapping ----
  // The keys tab IS the editor: a key is a button, pressing a key into it
  // rebinds the command, and what you change is written to explorer.json as
  // key-to-command. Nothing is saved until you say so, and reset empties the
  // override rather than writing the defaults out -- a default that is
  // recorded stops following the code.
  // `binds` is the whole map being edited, not a diff: the file holds the
  // bindings in force, so this holds them too and the save writes them out.
  let binds = {};
  let listening = null;
  const G = () => customElements.get('gmux-host');
  const defaults = () => {
    const g = G();
    const out = Object.assign({}, (g && g.KEYMAP) || {});
    for (const t of PANE_TOGGLES) if (t.key && t.id) out[t.key] = t.id;
    return out;
  };
  const bindings = () => binds;
  const keyOf = (name) => {
    for (const k of Object.keys(binds)) if (binds[k] === name) return k;
    return '';
  };
  // one at a time, and it gives up on its own. Restoring the TEXT is the
  // point: dropping only the class left a button still saying "press a key"
  // while another one listened, so every one you had clicked looked armed.
  const stopListening = (why) => {
    if (!listening) return;
    clearTimeout(listening.timer);
    listening.el.classList.remove('kh-listen');
    listening.el.textContent = G() ? G().keyName(keyOf(listening.name)) : '';
    listening = null;
    if (why) note.textContent = why;
  };
  const rebind = (name, k) => {
    const g = G();
    const held = g && g.RESERVED ? g.RESERVED[k] : null;
    if (held) return 'that key is ' + held + '\u2019s, and not through the keymap';
    const taken = binds[k];
    if (taken && taken !== name) return 'that key runs ' + taken;
    for (const old of Object.keys(binds)) if (binds[old] === name) delete binds[old];
    binds[k] = name;
    return null;
  };
  const keyBtn = (name) => {
    const b = document.createElement('button');
    b.className = 'kh-k kh-edit';
    b.textContent = G() ? G().keyName(keyOf(name)) : '';
    b.title = 'press a key to rebind';
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (listening && listening.el === b) { stopListening(); return; }   // clicking it again backs out
      stopListening();
      note.textContent = 'press a key \u2014 Esc or click away to leave it alone (Esc itself cannot be assigned)';
      listening = { el: b, name, timer: setTimeout(() => stopListening('nothing pressed \u2014 the key is unchanged'), 5000) };
      b.classList.add('kh-listen');
      b.textContent = 'press a key';
    });
    return b;
  };
  // captured here, not on the button: the key has to be ours before the
  // modal's own Esc-to-close takes it
  md.addEventListener('click', () => stopListening());
  md.addEventListener('keydown', (ev) => {
    if (!listening) return;
    ev.preventDefault(); ev.stopPropagation();
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;      // the prefix is the chord; this is one key
    const { el, name } = listening;
    // Esc is the way out of listening, so it is the one key you cannot
    // assign. It costs nothing: Esc already runs `escape`, and moving that
    // somewhere else is not a thing anyone wants.
    if (ev.key === 'Escape') { stopListening(); return; }
    const why = rebind(name, ev.key);
    stopListening();
    if (why) { note.textContent = why; return; }
    note.textContent = 'changed \u2014 save to keep it';
    render();
  }, true);

  // writing them: the override only, the rest of the settings kept as they
  // are. Reset EMPTIES it rather than writing today's defaults out -- a
  // default recorded in the file stops following the code.
  const writeTo = async (where, out) => {
    note.textContent = 'saving\u2026';
    try {
      const r = await fetch(where, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ action: 'write-text', content: JSON.stringify(out, null, 2) + '\n' }),
      });
      note.textContent = r.ok ? 'saved \u2014 taken when a workspace next opens'
                              : 'could not save: ' + (await r.text());
      return r.ok;
    } catch (e) { note.textContent = 'could not save: ' + e.message; return false; }
  };
  const write = (patch, dropKeys) => {
    const out = Object.assign({}, cfg ? cfg() : {}, patch || {});
    if (dropKeys) delete out.keys;
    return writeTo(url, out);
  };
  save.addEventListener('click', () => {
    if (shown === 'settings') { write(settingsOut()); return; }
    if (shown === 'vim') { writeTo(vimUrl, vimOut()); return; }
    write({ keys: binds });
  });
  reset.addEventListener('click', async () => {
    binds = defaults();
    if (await write({ keys: binds })) render();
  });
  let render = () => {};
  return (which) => {
    const fileKeys = cfg && cfg().keys;
    binds = (fileKeys && Object.keys(fileKeys).length) ? Object.assign({}, fileKeys) : defaults();
    fillSettings();
    fillVim();
    render = () => {
    const by = new Map();
    const g = G();
    const rowsIn = (g && g.keyHelp ? g.keyHelp() : [])
      .concat(PANE_TOGGLES.filter((t) => t.id)
        .map((t) => ({ name: t.id, k: g ? g.keyName(keyOf(t.id)) : t.key, group: 'View', label: t.label })));
    for (const e of rowsIn) {
      if (!by.has(e.group)) by.set(e.group, []);
      // the prerequisite's key as THIS editor has it, pending edits included
      const after = e.afterName ? (g ? g.keyName(keyOf(e.afterName)) : e.after) : e.after;
      by.get(e.group).push([e.k, e.label, e.name, e.then, after]);
    }
    rows(boxKeys, by, '\u2303B then the key \u2014 the prefix waits a moment, so it is two presses and not a chord.', true);
    };
    render();
    rows(boxVerbs, new Map([['', verbs()]]),
         'Typed at a pane\u2019s : prompt (\u2303B :) and, in a file, at vim\u2019s own. The ones that need a file say so, and answer nowhere else.');
    note.textContent = '';
    tab(which || 'settings');
    md.show();
  };
}

function sessionsPage(root, api, wait, waitFail) {
  const css = document.createElement('style');
  css.textContent = '.ss-wrap{max-width:720px;margin:0 auto;padding:40px 24px 24px;height:100%;box-sizing:border-box;display:flex;flex-direction:column;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ws-ink, #1f2328)}' +
    '.ss-wrap h1{font-size:20px;font-weight:600;margin:0 0 4px}.ss-sub{color:var(--ws-mid, #57606a);margin:0 0 24px}' +
    '.ss-list{border:1px solid var(--ws-line, #d0d7de);border-radius:8px;overflow:auto;margin-bottom:28px;flex:0 1 auto;min-height:0}.ss-list.loading{border-color:transparent;min-height:96px}.ss-row,.ss-row:hover,.ss-row *{text-decoration:none}.ss-row{display:flex;align-items:center;gap:14px;padding:12px 16px;border-top:1px solid var(--ws-line, #d0d7de);color:inherit}.ss-row:first-child{border-top:0}.ss-row:hover{background:var(--ws-raise, #f6f8fa)}' +
    '.ss-name{font:600 14px ui-monospace,Menlo,monospace;min-width:140px;overflow-wrap:anywhere}.ss-meta{color:var(--ws-mid, #57606a);flex:1;min-width:0}.ss-held{color:#9a6700}.ss-free{color:#1a7f37}.ss-del{border:0;background:none;color:var(--ws-dim, #8c959f);cursor:pointer;font-size:16px;padding:0 4px}.ss-del:hover{color:var(--ws-bad, #cf222e)}' +
    '.ss-empty{padding:20px 16px;color:var(--ws-mid, #57606a)}' +
    '.ss-gear{margin-left:auto;background:none;border:1px solid transparent;border-radius:8px;color:var(--ws-dim, #8c959f);cursor:pointer;padding:5px;line-height:0;display:inline-flex}' +
    '.ss-gear:hover{color:var(--ws-ink, #24292f);background:var(--ws-raise, #f6f8fa);border-color:var(--ws-line, #d0d7de)}' +
    '.ss-new{border:1px solid var(--ws-line, #d0d7de);border-radius:8px;padding:16px;flex:0 0 auto}.ss-hint{color:var(--ws-mid, #57606a);font-size:13px;margin:0 0 10px}.ss-hint code{font:12px ui-monospace,Menlo,monospace;background:var(--ws-raise, #f6f8fa);padding:1px 5px;border-radius:4px;overflow-wrap:anywhere}.ss-new h2{font-size:14px;font-weight:600;margin:0 0 12px}.ss-new label{display:flex;gap:10px;align-items:center;margin:10px 0 2px}.ss-new label span{min-width:90px;color:var(--ws-mid, #57606a)}.ss-new input[type=text]{flex:1;font:13px ui-monospace,Menlo,monospace;padding:6px 8px;border:1px solid var(--ws-line, #d0d7de);border-radius:6px}.ss-help{margin:0 0 6px 100px;color:var(--ws-mid, #57606a);font-size:12px}' +
    '.ss-new button{font:inherit;font-weight:600;padding:6px 14px;border-radius:6px;border:1px solid #1f883d;background:#2da44e;color:var(--ws-ground, #fff);cursor:pointer;margin-top:12px}.ss-err{color:var(--ws-bad, #cf222e);margin-top:8px}' +
    // a phone: the page is the same page, with the room it actually has. The
    // label column and the indent under it are desktop furniture, so a field
    // becomes a label above its input, and everything a finger hits grows.
    '@media (max-width:560px){' +
      '.ss-wrap{padding:20px 14px 14px}' +
      '.ss-sub{margin-bottom:18px}' +
      '.ss-list{margin-bottom:20px}' +
      '.ss-row{flex-wrap:wrap;gap:4px 10px;padding:14px}' +
      '.ss-name{min-width:0;flex:1 1 100%}' +
      '.ss-meta{flex:1 1 auto;font-size:13px}' +
      '.ss-del{padding:4px 8px;font-size:18px}' +
      '.ss-new label{flex-direction:column;align-items:stretch;gap:5px}' +
      '.ss-new label span{min-width:0}' +
      '.ss-new input[type=text]{width:100%;font-size:16px;padding:9px 10px}' +   // 16px: iOS zooms a smaller field on focus
      '.ss-help{margin-left:0}' +
      '.ss-new button{width:100%;padding:11px 14px;font-size:15px}' +
    '}';
  document.head.appendChild(css);
  root.style.cssText = 'display:block;height:100vh;height:100dvh;overflow:hidden;background:var(--ws-ground, #fff)';
  const wrap = document.createElement('div'); wrap.className = 'ss-wrap'; root.appendChild(wrap);
  const h1 = document.createElement('h1'); h1.textContent = 'gmux sessions'; wrap.appendChild(h1);
  const sub = document.createElement('p'); sub.className = 'ss-sub'; sub.textContent = 'A workspace the ship keeps. One tab holds a session at a time; opening it here takes it over.'; wrap.appendChild(sub);
  // the keys and commands, from here: this page is where you arrive, and a
  // workspace gives no other place to ask. With no panes of its own, the
  // verbs it can speak for are the pane's and the file viewer's.
  // read fresh whenever either opens: the file is the setting, and this page
  // is the only place that edits it
  let cfg = {}, vim = {};
  const readCfg = async () => {
    const one = async (u) => { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : {}; } catch (_) { return {}; } };
    [cfg, vim] = await Promise.all([one(CFG_URL), one(VIM_URL)]);
  };
  const openPrefs = prefsModal(root, () => VERB_HELP, () => cfg, CFG_URL, () => vim, VIM_URL);
  const gear = document.createElement('button');
  gear.className = 'ss-gear';
  gear.title = 'settings, keys and commands';
  gear.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
    + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    + '<circle cx="12" cy="12" r="3"/>'
    + '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33'
    + ' 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06'
    + 'a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09'
    + 'A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6'
    + 'a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06'
    + 'a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09'
    + 'a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  gear.addEventListener('click', async () => { await readCfg(); openPrefs('settings'); });
  // the gear sits with the title, not in the prose under it
  h1.style.cssText = 'display:flex;align-items:center;gap:10px';
  h1.appendChild(gear);
  const list = document.createElement('div'); list.className = 'ss-list'; wrap.appendChild(list);
  const when = (ms) => { if (!ms) return ''; const d = new Date(ms); const today = new Date(); return d.toDateString() === today.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(); };
  let known = [];                                                  // the names in the list, for a default that is new
  // ?m=1 / ?m=0 forces which client a session opens in; carry it through, so
  // trying the phone client from a desktop survives opening a session
  const force = /[?&]m=[01]/.test(location.search) ? ('?m=' + (/[?&]m=1/.test(location.search) ? '1' : '0')) : '';
  const load = async () => {
    list.textContent = ''; list.classList.add('loading');
    const w = document.createElement('div'); list.appendChild(w); wait(w, 'loading sessions'); w.style.cssText = 'height:96px';
    let rows = [], failed = false;
    try { const r = await fetch(api, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const j = await r.json(); rows = Array.isArray(j.sessions) ? j.sessions : []; } catch (e) { failed = true; }
    if (failed) { waitFail(w, 'could not list sessions', api); w.style.cssText = 'height:96px'; return; }
    list.textContent = ''; list.classList.remove('loading');
    known = rows.map((r) => r.name);
    rows.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    if (!rows.length) { const e = document.createElement('div'); e.className = 'ss-empty'; e.textContent = 'No sessions yet. Start one below.'; list.appendChild(e); return; }
    for (const s of rows) {
      const a = document.createElement('a'); a.className = 'ss-row'; a.href = '/grubbery/explorer/s/' + encodeURIComponent(s.name) + force;
      const n = document.createElement('div'); n.className = 'ss-name'; n.textContent = s.name;
      const m = document.createElement('div'); m.className = 'ss-meta';
      const held = s.client && s.client.id;
      const st = document.createElement('span'); st.className = held ? 'ss-held' : 'ss-free'; st.textContent = held ? 'held since ' + when(s.client.since) : 'free';
      m.appendChild(st);
      if (s.updated) m.appendChild(document.createTextNode(' · changed ' + when(s.updated)));
      if (s.layout) m.appendChild(document.createTextNode(' · from ' + s.layout));
      const del = document.createElement('button'); del.className = 'ss-del'; del.title = 'delete this session'; del.textContent = '×';
      del.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); if (del.dataset.armed) { await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: s.name, delete: true }) }); load(); } else { del.dataset.armed = '1'; del.textContent = 'delete?'; setTimeout(() => { delete del.dataset.armed; del.textContent = '×'; }, 2500); } });
      a.append(n, m, del); list.appendChild(a);
    }
  };
  const form = document.createElement('div'); form.className = 'ss-new'; wrap.appendChild(form);
  const h2 = document.createElement('h2'); h2.textContent = 'New session'; form.appendChild(h2);
  const code = (t) => { const c = document.createElement('code'); c.textContent = t; return c; };
  const field = (label, ...help) => { const l = document.createElement('label'); const sp = document.createElement('span'); sp.textContent = label; const i = document.createElement('input'); i.type = 'text'; i.spellcheck = false; l.append(sp, i); form.appendChild(l); const h = document.createElement('div'); h.className = 'ss-help ss-hint'; h.append(...help); form.appendChild(h); return i; };
  const name = field('name', 'One word: lowercase letters, digits, dashes. Empty picks one.');
  name.placeholder = 'main';
  const layout = field('layout', 'Optional. A ', code('.layout'), ' file in the namespace to start from, such as ', code('@forge/layout.json'), '. Empty starts at the root.');
  const go = document.createElement('button'); go.textContent = 'start'; form.appendChild(go);
  const err = document.createElement('div'); err.className = 'ss-err'; form.appendChild(err);
  const start = async () => {
    err.textContent = '';
    let n = name.value.trim();
    if (!n) { n = 'main'; for (let i = 2; known.includes(n); i++) n = 'main-' + i; }   // just "start": the first free name
    if (!/^[a-z][a-z0-9-]*$/.test(n)) { err.textContent = 'a session name is lowercase letters, digits and dashes'; name.focus(); return; }
    const body = { name: n, create: true };
    const lay = layout.value.trim(); if (lay) body.layout = lay;
    go.disabled = true;
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) { let why = 'could not create (' + r.status + ')'; try { why = (await r.json()).error || why; } catch (_) {} throw new Error(why); }
      location.href = '/grubbery/explorer/s/' + encodeURIComponent(n) + force;
    } catch (e) { err.textContent = e && e.message || String(e); go.disabled = false; }
  };
  go.addEventListener('click', start);
  [name, layout].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); }));
  load();
  name.focus();
}

// the component. mount() builds the explorer's markup inside the element (light
// DOM) and wires it; the stylesheet goes into <head> once per document.
const EXPLORER_CSS = `/* the explorer's own look. body > #bar in the page became namespace-explorer > #bar:
   the mounted FileView (light DOM) has its OWN #bar / #crumbs / #status
   inside a tab, and an unscoped rule made its bar sticky + z-indexed too. */
namespace-explorer { display: block; }
namespace-explorer.cols { display: flex; flex-direction: column; height: 100%; min-height: 0; }
namespace-explorer modal-dialog:not(:defined), namespace-explorer drop-menu:not(:defined), namespace-explorer file-grid:not(:defined) { display: none; }
namespace-explorer > #bar { position: sticky; top: 0; height: 38px; flex: none; display: flex; align-items: center; gap: 8px; padding: 0 14px; background: var(--ws-raise, #f6f8fa); border-bottom: 1px solid var(--ws-line, #d0d7de); z-index: 20; min-width: max-content; }
namespace-explorer > #bar > #crumbs { display: flex; align-items: center; gap: 2px; font: 600 13px ui-monospace, SFMono-Regular, Menlo, monospace; }
namespace-explorer > #bar > #crumbs a { color: var(--ws-dim, #57606a); padding: 2px 4px; border-radius: 5px; }
namespace-explorer > #bar > #crumbs a:hover { color: var(--ws-ink, #24292f); background: var(--ws-hover, #eaeef2); text-decoration: none; }
namespace-explorer > #bar > #crumbs .here { color: var(--ws-ink, #24292f); padding: 2px 4px; }
namespace-explorer .grow { flex: 1; }
namespace-explorer #chips { display: inline-flex; align-items: center; gap: 7px; }
.ps-dirhead { position: sticky; top: 0; left: 0; z-index: 5; background: var(--ws-raise, #f6f8fa); border-bottom: 1px solid var(--ws-line, #e2e7ee); }
.ps-chips { display: flex; gap: 6px; align-items: center; padding: 6px 8px; }
.ps-crumbs { padding: 6px 8px 0; overflow-x: auto; overflow-y: hidden; white-space: nowrap; font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; scrollbar-width: none; }
.ps-crumbs::-webkit-scrollbar { display: none; }
.ps-crumbs a { color: var(--ws-dim, #57606a); padding: 2px 4px; border-radius: 5px; text-decoration: none; }
.ps-crumbs a:hover { color: var(--ws-ink, #24292f); background: var(--ws-hover, #eaeef2); }
.ps-crumbs .cur { color: var(--ws-ink, #24292f); padding: 2px 4px; }
.ps-chips .chip.click, .ps-chips .ps-chip-more { min-height: 26px; }
.ps-seg { display: flex; margin: 12px 0 0; border: 1px solid var(--ws-line, #d0d7de); border-radius: 8px; overflow: hidden; }
.ps-seg button { all: unset; flex: 1; text-align: center; cursor: pointer; padding: 8px 12px;
  font: 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--ws-dim, #57606a); background: var(--ws-raise, #f6f8fa); }
.ps-seg button + button { border-left: 1px solid var(--ws-line, #d0d7de); }
.ps-seg button:hover { background: var(--ws-hover, #eaeef2); color: var(--ws-ink, #24292f); }
.ps-seg button.on { background: var(--ws-link, #0969da); color: var(--ws-ground, #fff); font-weight: 600; }
.ps-seg-why { font: 12px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: var(--ws-dim, #57606a); margin: 8px 2px 2px; }
.ps-chips .ps-chip-acts { margin-left: auto; display: flex; gap: 6px; align-items: center; }
.ps-chips .ps-chip-btn {
  display: inline-flex; align-items: center; gap: 5px; min-height: 26px;
  font: 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  padding: 2px 9px; border: 1px solid var(--ws-line, #e2e7ee); border-radius: 6px;
  background: var(--ws-raise, #eef1f4); color: var(--ws-ink, #24292f); cursor: pointer;
}
.ps-chips .ps-chip-btn:hover { border-color: var(--ws-line, #d0d7de); background: var(--ws-raise, #e2e7ee); }
.ps-chips .ps-chip-btn .g { font: 13px/1 ui-monospace, Menlo, monospace; color: var(--ws-dim, #57606a); }
.ps-chips .ps-chip-btn.on { background: var(--ws-sel, #dbe9f6); border-color: #b6d2ec; }
.ps-chips .ps-chip-btn.on .g { color: var(--ws-link, #0969da); }
.ps-chips .ps-chip-more { font: 15px/1 ui-monospace, Menlo, monospace; padding: 2px 10px; border: 1px solid var(--ws-line, #e2e7ee); border-radius: 6px; background: var(--ws-raise, #eef1f4); color: var(--ws-ink, #24292f); cursor: pointer; }
.ps-chips .ps-chip-more:hover { border-color: var(--ws-line, #d0d7de); background: var(--ws-raise, #e2e7ee); }
.ps-chips .chip, namespace-explorer .chip { display: inline-flex; align-items: center; gap: 5px; background: var(--ws-raise, #eef1f4); border: 1px solid var(--ws-line, #e2e7ee); border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
.ps-chips .chip.click, namespace-explorer .chip.click { cursor: pointer; }
.ps-chips .chip.click:hover, namespace-explorer .chip.click:hover { border-color: var(--ws-line, #d0d7de); background: var(--ws-raise, #e2e7ee); }
.ps-chips .chip.locked, namespace-explorer .chip.locked { cursor: not-allowed; }
.ps-chips .chip .k, namespace-explorer .chip .k { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: var(--ws-dim, #8b949e); }
.ps-chips .chip .v, namespace-explorer .chip .v { font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--ws-ink, #24292f); }
.ps-chips .chip .v a, namespace-explorer .chip .v a { font: inherit; }
.ps-chips .chip.warn .v, namespace-explorer .chip.warn .v { color: #bc4c00; font-weight: 600; }
namespace-explorer > #bar button:not(.mi), namespace-explorer .btn { all: unset; cursor: pointer; padding: 4px 12px; border-radius: 7px; font-size: 12px; color: var(--ws-ink, #24292f); border: 1px solid var(--ws-line, #d0d7de); background: var(--ws-ground, #fff); }
namespace-explorer > #bar button:not(.mi):hover, namespace-explorer .btn:hover { background: var(--ws-raise, #f6f8fa); }

namespace-explorer #bang { margin: 12px 20px; padding: 10px 14px; background: #fff8f8; border: 1px solid #ffcecb; border-radius: 8px; cursor: pointer; color: var(--ws-bad, #cf222e); }
namespace-explorer #bang:hover { background: #ffebe9; }
namespace-explorer .dload { display: inline-block; animation: dpulse 1.1s ease-in-out infinite; }
@keyframes dpulse { 50% { opacity: .2; } }
namespace-explorer > #status { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); background: var(--ws-ink, #24292f); color: var(--ws-ground, #fff); font-size: 12px; padding: 7px 16px; border-radius: 8px; box-shadow: 0 8px 24px rgba(31,35,40,.25); display: none; max-width: 70vw; white-space: pre-wrap; z-index: 50; cursor: pointer; }
namespace-explorer > #status.err { background: var(--ws-bad, #cf222e); }

namespace-explorer file-table { margin: 0 20px; --ft-header-top: auto; }
namespace-explorer file-table:not(:defined) { display: none; }
/* the list-view table keeps its intrinsic width (page scrolls for it); the
   element itself does NOT, so the finder's editor content can't inflate it */
namespace-explorer #ft { min-width: max-content; }
namespace-explorer file-grid { margin: 8px 16px; }
namespace-explorer #view-toggle button.on { background: var(--ws-sel, #ddf4ff); border-color: #54aeff; color: var(--ws-link, #0969da); font-weight: 600; }

/* finder view: listing on the left, a read-only quick-look on the right.
   The element is a fixed column here (bar + finder fill it, only the panes
   scroll); the page gives it the window's height (see browse.html). */
namespace-explorer > #finder { flex: 1; min-height: 0; }
namespace-explorer #finder-list { height: 100%; overflow: auto; }
namespace-explorer #finder-lhead { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 4px; padding: 4px 6px; background: var(--ws-ground, #fff); border-bottom: 1px solid var(--ws-line, #eaeef2); }
namespace-explorer #finder-collapse { all: unset; cursor: pointer; padding: 1px 9px; border-radius: 6px; color: var(--ws-dim, #57606a); font-size: 15px; line-height: 1.2; }
namespace-explorer #finder-collapse:hover { background: var(--ws-hover, #eaeef2); color: var(--ws-ink, #24292f); }
namespace-explorer .ft-all button { all: unset; cursor: pointer; padding: 2px 8px; border-radius: 6px; font-size: 11px; color: var(--ws-dim, #57606a); }
namespace-explorer .ft-all button:hover { color: var(--ws-ink, #24292f); background: var(--ws-hover, #eaeef2); }
/* <tree-view> is shadow DOM — its own defaults already match this
   look, so no --tv-* overrides are needed here (see lib/ui/tree-view.js) */
namespace-explorer #finder-tree { display: block; padding: 4px 4px 10px; }
namespace-explorer #finder-tree:not(:defined) { display: none; }
namespace-explorer #finder-preview { height: 100%; overflow: hidden; background: var(--ws-ground, #fff); display: flex; flex-direction: column; }
namespace-explorer #finder-tabs { flex: 1; min-height: 0; }
namespace-explorer #finder-tabs[hidden] { display: none; }
/* the hidden attribute is only the UA's display:none, which any rule setting
   display beats -- and all:unset on a button wipes even that. Two places in
   this page already needed their own [hidden] rule; this makes the attribute
   mean what it says for everything under the component. */
namespace-explorer [hidden] { display: none !important; }
namespace-explorer #finder-preview .finder-empty { flex: 1; }
namespace-explorer #finder-tabs [tab-label] { overflow: auto; }
/* gmux workspace: tab strip auto-hides at one tab (pane chrome is gmux's own) */
tab-group[data-one]::part(strip) { display: none; }
namespace-explorer #finder-dir { height: 100%; overflow: auto; }
namespace-explorer #finder-dir-ft { margin: 0; min-width: max-content; }
namespace-explorer .finder-pbody { flex: 1; min-height: 0; overflow: auto; }
namespace-explorer .finder-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 10px; padding: 8px 16px; background: var(--ws-raise, #f6f8fa); border-bottom: 1px solid var(--ws-line, #d0d7de); font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--ws-ink, #24292f); white-space: nowrap; }
namespace-explorer .finder-head a { font: inherit; color: var(--ws-link, #0969da); }
namespace-explorer .finder-src { margin: 0; padding: 14px 18px; font: 12.5px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ws-ink, #24292f); }
namespace-explorer .finder-empty { padding: 48px 24px; text-align: center; color: var(--ws-dim, #9aa0a6); }
namespace-explorer .finder-dl { display: inline-block; margin: 24px; color: var(--ws-link, #0969da); }

/* modal internals */
namespace-explorer .m-title { margin: 0 0 12px; font-size: 15px; overflow-wrap: anywhere; }
namespace-explorer #w-path { word-break: break-all; }
namespace-explorer .m-sec { margin-bottom: 14px; }
namespace-explorer .m-sec h4 { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--ws-dim, #8b949e); margin: 0 0 6px; }
namespace-explorer .kh-tabs { display:flex; gap:2px; margin:0 0 12px; border-bottom:1px solid var(--ws-line, #e2e7ee); }
namespace-explorer .kh-tab { all:unset; cursor:pointer; padding:7px 14px; font:13px -apple-system,BlinkMacSystemFont,sans-serif; color:var(--ws-dim, #57606a); border-bottom:2px solid transparent; }
namespace-explorer .kh-tab:hover { color:var(--ws-ink, #24292f); }
namespace-explorer .kh-tab.on { color:var(--ws-link, #0969da); border-bottom-color:var(--ws-link, #0969da); font-weight:600; }
namespace-explorer .kh-body { height:58vh; min-height:300px; overflow:auto; overscroll-behavior:contain; padding-right:2px; }
namespace-explorer .kh-grp { font:600 10px -apple-system,sans-serif; text-transform:uppercase; letter-spacing:.06em; color:var(--ws-dim, #8b949e); padding:12px 0 5px; }
namespace-explorer .kh-grp:first-child { padding-top:0; }
namespace-explorer .kh-row { display:grid; grid-template-columns:auto 1fr; gap:12px; align-items:baseline; padding:3px 0; font-size:13px; }
namespace-explorer .kh-keys { display:inline-flex; align-items:baseline; gap:5px; min-width:118px; }
namespace-explorer .kh-k.kh-dim { color:var(--ws-dim, #8b949e); background:var(--ws-ground, #fff); }
namespace-explorer .kh-then { color:var(--ws-dim, #8b949e); font-size:11px; }
namespace-explorer .kh-k { font:12px ui-monospace,SFMono-Regular,Menlo,monospace; color:var(--ws-ink, #24292f); background:var(--ws-raise, #f6f8fa); border:1px solid var(--ws-line, #e2e7ee); border-radius:5px; padding:1px 6px; justify-self:start; white-space:nowrap; }
namespace-explorer .kh-d { color:var(--ws-dim, #57606a); }
namespace-explorer .kh-note { color:var(--ws-dim, #8b949e); font-size:12px; padding:12px 0 0; }
namespace-explorer .kh-note:first-child { padding:0 0 10px; border-bottom:1px solid var(--ws-line, #f0f2f5); margin-bottom:4px; }
namespace-explorer .kh-k.kh-edit { cursor:pointer; }
namespace-explorer .kh-k.kh-edit:hover { border-color:var(--ws-link, #0969da); color:var(--ws-link, #0969da); }
namespace-explorer .kh-k.kh-listen { border-color:var(--ws-link, #0969da); background:var(--ws-sel, #ddf4ff); color:var(--ws-link, #0969da); }
namespace-explorer .cfg-row { display:flex; align-items:center; gap:12px; padding:10px 0 2px; }
namespace-explorer .cfg-row label { flex:1; font-size:13px; color:var(--ws-ink, #1f2328); }
namespace-explorer .cfg-row select, namespace-explorer .cfg-map select { font:13px -apple-system,BlinkMacSystemFont,sans-serif; padding:5px 30px 5px 10px; border:1px solid var(--ws-line, #d0d7de); border-radius:6px; background-color:var(--ws-ground, #fff); color:var(--ws-ink, #1f2328); cursor:pointer;
  appearance:none; -webkit-appearance:none;
  background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%2357606a' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat:no-repeat; background-position:right 10px center; }
namespace-explorer .cfg-row select:hover, namespace-explorer .cfg-map select:hover { border-color:var(--ws-mid, #8c959f); }
namespace-explorer .cfg-row select:focus, namespace-explorer .cfg-map select:focus { border-color:var(--ws-link, #0969da); outline:none; box-shadow:0 0 0 3px var(--ws-sel, #ddf4ff); }
namespace-explorer .cfg-about { color:var(--ws-dim, #8b949e); font-size:12px; padding:0 0 8px; border-bottom:1px solid var(--ws-line, #f0f2f5); }
namespace-explorer .cfg-about:last-child { border-bottom:0; }
namespace-explorer .cfg-map { display:grid; grid-template-columns:1fr 1fr 7.5rem 1.6rem; gap:8px; align-items:center; padding:4px 0; }
namespace-explorer .cfg-map input { font:12px ui-monospace,SFMono-Regular,Menlo,monospace; padding:6px 9px; border:1px solid var(--ws-line, #d0d7de); border-radius:6px; min-width:0; color:var(--ws-ink, #1f2328); }
namespace-explorer .cfg-map input::placeholder { color:var(--ws-dim, #b1b8c0); }
namespace-explorer .cfg-map input:hover { border-color:var(--ws-mid, #8c959f); }
namespace-explorer .cfg-map input:focus { border-color:var(--ws-link, #0969da); outline:none; box-shadow:0 0 0 3px var(--ws-sel, #ddf4ff); }
namespace-explorer .cfg-del { all:unset; cursor:pointer; color:var(--ws-mid, #8c959f); font-size:17px; padding:0 6px; line-height:1 }
namespace-explorer .cfg-del:hover { color:var(--ws-bad, #cf222e) }
namespace-explorer .cfg-add { all:unset; cursor:pointer; color:var(--ws-link, #0969da); font-size:12px; padding:8px 0 2px }
namespace-explorer .cfg-add:hover { color:#0550ae; text-decoration:underline }
namespace-explorer .m-row { display: flex; gap: 6px; align-items: center; margin-bottom: 6px; flex-wrap: wrap; }
namespace-explorer .m-row input[type="text"] { flex: 1; min-width: 120px; font: 12px ui-monospace, Menlo, monospace; padding: 5px 9px; border: 1px solid var(--ws-line, #d0d7de); border-radius: 7px; outline: none; }
namespace-explorer .m-row input[type="text"]:focus { border-color: var(--ws-link, #0969da); }
namespace-explorer .picked { flex: 1; font-size: 12px; color: var(--ws-dim, #8b949e); font-style: italic; }
namespace-explorer .m-row select { font-size: 12px; padding: 4px 6px; border: 1px solid var(--ws-line, #d0d7de); border-radius: 7px; background: var(--ws-ground, #fff); }
namespace-explorer .m-row button, namespace-explorer .m-actions button { all: unset; cursor: pointer; padding: 4px 12px; border-radius: 7px; font-size: 12px; border: 1px solid var(--ws-line, #d0d7de); color: var(--ws-ink, #24292f); }
namespace-explorer .m-row button:hover, namespace-explorer .m-actions button:hover { background: var(--ws-raise, #f6f8fa); }
namespace-explorer .m-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
namespace-explorer .m-actions button.primary { background: var(--ws-link, #0969da); border-color: var(--ws-link, #0969da); color: var(--ws-ground, #fff); }
namespace-explorer .m-actions button.primary:hover { background: #0857b8; }
namespace-explorer #m-weir-roads { display: flex; flex-direction: column; gap: 9px; margin: 6px 0 16px; }
namespace-explorer .w-cat { display: flex; align-items: flex-start; gap: 12px; }
namespace-explorer .w-k { flex: none; width: 40px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--ws-dim, #8b949e); padding-top: 4px; }
namespace-explorer .w-roads { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-height: 24px; }
namespace-explorer .w-none { color: var(--ws-dim, #8b949e); font-size: 12px; padding-top: 2px; }
namespace-explorer .weir-road { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; background: var(--ws-raise, #f6f8fa); border: 1px solid var(--ws-line, #e2e7ee); border-radius: 6px; padding: 2px 4px 2px 9px; font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; color: #8250df; overflow-wrap: anywhere; word-break: break-all; }
namespace-explorer .weir-road button { all: unset; cursor: pointer; color: var(--ws-dim, #8b949e); padding: 0 5px; border-radius: 4px; line-height: 1.2; }
namespace-explorer .weir-road button:hover { background: #ffebe9; color: var(--ws-bad, #cf222e); }
namespace-explorer #m-weir-clear { color: var(--ws-bad, #cf222e); border-color: #ffcecb; }
namespace-explorer #m-weir-clear:hover { background: #fff8f8; }
namespace-explorer .w-plus { all: unset; cursor: pointer; width: 20px; height: 20px; display: grid; place-items: center; border-radius: 6px; border: 1px dashed var(--ws-line, #d0d7de); color: var(--ws-dim, #8b949e); font-size: 13px; }
namespace-explorer .w-plus:hover { background: var(--ws-hover, #eef1f4); color: var(--ws-ink, #24292f); border-style: solid; }
namespace-explorer .w-inline { font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; padding: 3px 8px; border: 1px solid var(--ws-link, #0969da); border-radius: 6px; outline: none; width: 160px; }
namespace-explorer #boom-text { white-space: pre-wrap; font: 12px/1.5 ui-monospace, Menlo, monospace; max-height: 60vh; overflow: auto; background: #fff8f8; padding: 10px; border-radius: 8px; margin: 0; }`;
const EXPLORER_HTML = (K) => `  <div id="bar">
    <div id="crumbs"></div>
    <span class="grow"></span>
    <span id="chips"></span>
    <span id="view-toggle" style="display:inline-flex; gap:2px;">
      <button id="v-list" class="on" title="list view">&#9776;</button>
      <button id="v-grid" title="grid view">&#9638;</button>
      <button id="v-cols" title="finder view">&#9707;</button>
    </span>
    <drop-menu align="end" id="manage-menu">
      <button slot="trigger" id="manage-btn" title="manage this directory">manage &#9662;</button>
      <button class="mi" id="mi-folder">New folder&hellip;</button>
      <button class="mi" id="mi-nexus">New nexus&hellip;</button>
      <button class="mi" id="mi-file">New file&hellip;</button>
      <button class="mi" id="mi-symlink">New symlink&hellip;</button>
      <button class="mi" id="mi-upload">Upload files&hellip;</button>
      <button class="mi" id="mi-upload-dir">Upload directory&hellip;</button>
      <button class="mi" id="mi-download">Download as tarball</button>
      <button class="mi" id="mi-ghosts">Trace</button>
      <button class="mi" id="mi-reload" style="display:none">Reload nexus</button>
    </drop-menu>
  </div>
  <div id="bang" style="display:none"></div>
  <file-table id="ft"></file-table>
  <file-grid id="fg" style="display:none"></file-grid>
  <split-view id="finder" orientation="horizontal" primary="start"
              size="300px" min="180" max="560" persist="${K}-finder" style="display:none">
    <div slot="start" id="finder-list">
      <div id="finder-lhead">
        <button id="finder-collapse" title="collapse sidebar">&#8676;</button>
        <span style="display:flex; gap:4px; align-items:center;">
          <span class="ft-all"><button id="finder-new-tab" title="open a new tab">+ tab</button></span>
          <span class="ft-all"><button id="finder-badges-toggle" title="show/hide row badges"></button></span>
          <span class="ft-all"><button id="finder-tree-toggle" title="expand/collapse all"></button></span>
        </span>
      </div>
      <tree-view id="finder-tree"></tree-view>
    </div>
    <div slot="end" id="finder-preview">
      <!-- tabs are seeded by browse.js: each is a uniform location tab (a dir
           listing or a FileView) carrying its own ◀▶ history. -->
      <tab-group id="finder-tabs" closable></tab-group>
    </div>
  </split-view>
  <div id="status"></div>
  <drop-menu id="ctx-menu" style="position:fixed; display:none; z-index:50;">
    <button slot="trigger" style="display:none"></button>
    <button class="mi" data-ctx="folder">New folder&hellip;</button>
    <button class="mi" data-ctx="nexus">New nexus&hellip;</button>
    <button class="mi" data-ctx="file">New file&hellip;</button>
    <button class="mi" data-ctx="symlink">New symlink&hellip;</button>
    <button class="mi" data-ctx="upload">Upload files&hellip;</button>
    <button class="mi" data-ctx="upload-dir">Upload directory&hellip;</button>
  </drop-menu>

  <modal-dialog id="folder-modal">
    <h3 class="m-title">new folder</h3>
    <div class="m-row"><input type="text" id="m-folder" placeholder="folder-name"></div>
    <div class="m-actions"><button class="primary" id="m-folder-go">create</button></div>
  </modal-dialog>

  <modal-dialog id="nexus-modal">
    <h3 class="m-title">new nexus</h3>
    <div class="m-row"><input type="text" id="m-nexus-name" placeholder="folder-name"></div>
    <div class="m-row"><input type="text" id="m-nexus-neck" placeholder="neck path (e.g. /tools, /wallet/account)"></div>
    <div class="m-actions"><button class="primary" id="m-nexus-go">create</button></div>
  </modal-dialog>

  <modal-dialog id="file-modal">
    <h3 class="m-title">new file</h3>
    <div class="m-row"><input type="text" id="m-file-name" placeholder="filename.ext"></div>
    <div class="m-row"><input type="text" id="m-file-blot" placeholder="mark path (e.g. /hoon, /json) — optional"></div>
    <div class="m-actions"><button class="primary" id="m-file-go">create</button></div>
  </modal-dialog>

  <modal-dialog id="symlink-modal">
    <h3 class="m-title">new symlink</h3>
    <div class="m-row"><input type="text" id="m-link" placeholder="link-name"></div>
    <div class="m-row"><input type="text" id="m-target" placeholder="target-path"></div>
    <div class="m-actions"><button class="primary" id="m-link-go">create</button></div>
  </modal-dialog>

  <modal-dialog id="upload-modal">
    <h3 class="m-title">upload files</h3>
    <div class="m-row">
      <button id="m-files-pick">choose files&hellip;</button>
      <span class="picked" id="m-files-n">nothing chosen</span>
      <input type="file" id="m-files" multiple hidden>
    </div>
    <div class="m-actions"><button class="primary" id="m-files-go">upload</button></div>
  </modal-dialog>

  <modal-dialog id="upload-dir-modal">
    <h3 class="m-title">upload directory</h3>
    <div class="m-row">
      <button id="m-dir-pick">choose directory&hellip;</button>
      <span class="picked" id="m-dir-n">nothing chosen</span>
      <input type="file" id="m-dir" webkitdirectory directory hidden>
    </div>
    <div class="m-actions"><button class="primary" id="m-dir-go">upload</button></div>
  </modal-dialog>

  <modal-dialog id="weir-modal" style="--md-width: 480px">
    <h3 class="m-title">sandbox <span id="w-path" style="font: 600 13px ui-monospace, Menlo, monospace; color: var(--ws-mid, #57606a)"></span></h3>
    <div id="m-weir-roads"></div>
    <div class="m-actions" style="justify-content: flex-start">
      <button id="m-weir-make" style="display:none">restrict this directory</button>
      <button id="m-weir-clear" style="display:none">clear weir</button>
    </div>
  </modal-dialog>

  <modal-dialog id="ask-modal">
    <h3 class="m-title" id="ask-title"></h3>
    <div class="m-row"><input type="text" id="ask-input"></div>
    <div class="m-actions">
      <button class="primary" id="ask-go">ok</button>
    </div>
  </modal-dialog>

  <modal-dialog id="boom-modal" style="--md-width: 640px">
    <h3 class="m-title" style="color:var(--ws-bad, #cf222e)">crash details</h3>
    <pre id="boom-text"></pre>
  </modal-dialog>`;
class NamespaceExplorer extends HTMLElement {
  mount(opts) {
    if (this._mounted) return this;
    this._mounted = true;
    opts = opts || {};
    const K = opts.storageKey || 'explorer';
    if (!document.getElementById('namespace-explorer-css')) {
      const s = document.createElement('style');
      s.id = 'namespace-explorer-css';
      s.textContent = EXPLORER_CSS;
      document.head.appendChild(s);
    }
    this.innerHTML = EXPLORER_HTML(K);
    setup(this, opts);
    return this;
  }
}
if (!customElements.get('namespace-explorer')) customElements.define('namespace-explorer', NamespaceExplorer);
