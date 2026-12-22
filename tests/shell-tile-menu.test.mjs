import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_JS_PATH = path.join(REPO_ROOT, 'desk/gub/nex/shell/ui/app.js');
const HOME_HTML_PATH = path.join(REPO_ROOT, 'desk/gub/nex/shell/ui/home.html');
const STYLE_CSS_PATH = path.join(REPO_ROOT, 'desk/gub/nex/shell/ui/style.css');
const SHELL_HOON_PATH = path.join(REPO_ROOT, 'desk/gub/nex/shell.hoon');
const UNINSTALL_HOON_PATH = path.join(REPO_ROOT, 'desk/gub/lib/shell/uninstall.hoon');
const UNINSTALL_TEST_HOON_PATH = path.join(REPO_ROOT, 'desk/gub/lib/tests/shell-uninstall.hoon');

const APP_JS_SOURCE = fs.readFileSync(APP_JS_PATH, 'utf8');
const HOME_HTML_SOURCE = fs.readFileSync(HOME_HTML_PATH, 'utf8');
const STYLE_CSS_SOURCE = fs.readFileSync(STYLE_CSS_PATH, 'utf8');
const SHELL_HOON_SOURCE = fs.readFileSync(SHELL_HOON_PATH, 'utf8');
const UNINSTALL_HOON_SOURCE = fs.readFileSync(UNINSTALL_HOON_PATH, 'utf8');
const UNINSTALL_TEST_HOON_SOURCE = fs.readFileSync(UNINSTALL_TEST_HOON_PATH, 'utf8');

class FakeClassList {
  constructor(el) {
    this._el = el;
    this._set = new Set();
  }
  _syncFrom(str) {
    this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
  }
  _toString() {
    return Array.from(this._set).join(' ');
  }
  add(...cls) {
    cls.forEach((c) => c && this._set.add(c));
  }
  remove(...cls) {
    cls.forEach((c) => this._set.delete(c));
  }
  contains(c) {
    return this._set.has(c);
  }
  toggle(c, force) {
    if (force === undefined) {
      if (this._set.has(c)) {
        this._set.delete(c);
        return false;
      }
      this._set.add(c);
      return true;
    }
    if (force) this._set.add(c);
    else this._set.delete(c);
    return !!force;
  }
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this.nodeType = 1;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this.attributes = Object.create(null);
    this.dataset = Object.create(null);
    this.style = Object.create(null);
    this.classList = new FakeClassList(this);
    this._listeners = Object.create(null);
    this._textContent = '';
    this._innerHTML = '';
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.title = '';
    this.href = '';
    this.src = '';
    this.target = '';
    this.type = '';
    this.scrollTop = 0;
    this.scrollLeft = 0;
    this.offsetWidth = 168;
    this.offsetHeight = 120;
    this.onclick = null;
    this.onkeydown = null;
    this.oninput = null;
    this.onchange = null;
    this.onmousedown = null;
    this.onfocus = null;
    this.onblur = null;
    this.onscroll = null;
    this.onload = null;
    this.onerror = null;
    this._rect = { left: 200, top: 100, right: 230, bottom: 130, width: 30, height: 30 };
  }
  [Symbol.for('nodejs.util.inspect.custom')]() {
    return `<${this.tagName.toLowerCase()}${this.id ? '#' + this.id : ''}${this.className ? '.' + this.className.split(' ').join('.') : ''}>`;
  }
  get id() {
    return this.attributes.id || '';
  }
  set id(v) {
    if (v) this.attributes.id = String(v);
    else delete this.attributes.id;
  }
  get className() {
    return this.classList._toString();
  }
  set className(v) {
    this.classList._syncFrom(v);
  }
  get firstChild() {
    return this.children[0] || null;
  }
  get textContent() {
    if (this.children.length === 0) return this._textContent;
    return this.children.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    this.children = [];
    this._textContent = v == null ? '' : String(v);
  }
  get innerHTML() {
    return this._innerHTML || this.textContent;
  }
  set innerHTML(v) {
    this.children = [];
    this._textContent = '';
    this._innerHTML = v == null ? '' : String(v);
  }
  setAttribute(name, value) {
    const val = String(value);
    this.attributes[name] = val;
    if (name === 'class') this.className = val;
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[key] = val;
    }
  }
  getAttribute(name) {
    if (name === 'class') return this.className;
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (key in this.dataset) return this.dataset[key];
    }
    return name in this.attributes ? this.attributes[name] : null;
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  insertBefore(child, ref) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    const idx = ref ? this.children.indexOf(ref) : -1;
    if (idx < 0) this.children.push(child);
    else this.children.splice(idx, 0, child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(type, fn) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(fn);
  }
  removeEventListener(type, fn) {
    if (!this._listeners[type]) return;
    this._listeners[type] = this._listeners[type].filter((f) => f !== fn);
  }
  dispatchEvent(ev) {
    const event = Object.assign(
      {
        defaultPrevented: false,
        _stopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; },
      },
      ev
    );
    if (!event.target) event.target = this;
    let cur = this;
    while (cur) {
      event.currentTarget = cur;
      const propHandler = cur['on' + event.type];
      if (typeof propHandler === 'function') propHandler.call(cur, event);
      const list = cur._listeners[event.type];
      if (list) {
        for (const fn of list.slice()) fn.call(cur, event);
      }
      if (event._stopped) break;
      cur = cur.parentNode;
    }
    return !event.defaultPrevented;
  }
  click() {
    return this.dispatchEvent({ type: 'click', target: this });
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  blur() {
    if (this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }
  getBoundingClientRect() {
    return this._rect;
  }
  matches(selector) {
    return selector.split(',').some((raw) => {
      const s = raw.trim();
      if (!s) return false;
      // Handle simple compound selectors like #id, .cls, [attr="val"], .a.b
      let rem = s;
      const idMatch = rem.match(/^#([a-zA-Z0-9_-]+)/);
      if (idMatch) {
        if (this.id !== idMatch[1]) return false;
        rem = rem.slice(idMatch[0].length);
      }
      while (rem.length) {
        const clsMatch = rem.match(/^\.([a-zA-Z0-9_-]+)/);
        if (clsMatch) {
          if (!this.classList.contains(clsMatch[1])) return false;
          rem = rem.slice(clsMatch[0].length);
          continue;
        }
        const attrMatch = rem.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/);
        if (attrMatch) {
          const got = this.getAttribute(attrMatch[1]);
          if (attrMatch[2] === undefined) {
            if (got === null) return false;
          } else if (got !== attrMatch[2]) {
            return false;
          }
          rem = rem.slice(attrMatch[0].length);
          continue;
        }
        const tagMatch = rem.match(/^([a-zA-Z0-9]+)/);
        if (tagMatch) {
          if (this.tagName !== tagMatch[1].toUpperCase()) return false;
          rem = rem.slice(tagMatch[0].length);
          continue;
        }
        return false;
      }
      return true;
    });
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const parts = selector.trim().split(/\s+/);
    const matchDescendant = (el, idx) => {
      if (!el.matches(parts[idx])) return false;
      if (idx === 0) return true;
      let p = el.parentNode;
      while (p && p.nodeType === 1) {
        if (matchDescendant(p, idx - 1)) return true;
        p = p.parentNode;
      }
      return false;
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.nodeType === 1) {
          if (matchDescendant(ch, parts.length - 1)) out.push(ch);
          walk(ch);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class FakeTextNode {
  constructor(text) {
    this.nodeType = 3;
    this.parentNode = null;
    this.children = [];
    this.textContent = String(text);
  }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

class FakeDocument {
  constructor() {
    this.nodeType = 9;
    this.children = [];
    this._listeners = Object.create(null);
    this.body = new FakeElement('body', this);
    this.body.parentNode = this;
    this.children.push(this.body);
    this.activeElement = this.body;
  }
  createElement(tag) {
    return new FakeElement(tag, this);
  }
  createTextNode(text) {
    return new FakeTextNode(text);
  }
  getElementById(id) {
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.nodeType === 1) {
          if (ch.id === id) return ch;
          const found = walk(ch);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(this.body);
  }
  querySelectorAll(selector) {
    return this.body.querySelectorAll(selector);
  }
  querySelector(selector) {
    return this.body.querySelector(selector);
  }
  addEventListener(type, fn) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(fn);
  }
  dispatchEvent(ev) {
    const event = Object.assign(
      {
        defaultPrevented: false,
        _stopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this._stopped = true; },
      },
      ev
    );
    const list = this._listeners[event.type];
    if (list) {
      for (const fn of list.slice()) fn.call(this, event);
    }
    return !event.defaultPrevented;
  }
}

function seedHomeDom(doc) {
  // Create every element ID referenced by desk/gub/nex/shell/ui/app.js
  const ids = [
    'app', 'header', 'settings-btn', 'profile-btn', 'bell', 'bell-count',
    'add-btn', 'hidden-btn', 'profile-backdrop', 'profile-panel', 'set-back',
    'set-title', 'set-menu', 'pref-solo', 'prof-ship', 'prof-copied',
    'set-window', 'win-on', 'win-start', 'win-end', 'win-note', 'win-msg',
    'me-backdrop', 'me-panel', 'me-form', 'me-saved', 'me-facets',
    'bell-backdrop', 'bell-panel', 'bell-ack-all', 'bell-notes',
    'get-backdrop', 'get-panel', 'get-back', 'get-title', 'add-tabs',
    'ships-view', 'sub-tabs', 'sub-ship', 'peer-ship', 'peer-suggest',
    'peer-lists', 'sub-forge', 'forge-list', 'sub-stock', 'stock-list',
    'sub-source', 'src-name', 'src-code', 'mine-view', 'desks-list',
    'pub-sheet', 'pub-title', 'pub-groups', 'inst-screen', 'inst-foot',
    'pin-screen', 'edit-form', 'f-title', 'f-href', 'f-info', 'f-color-pick',
    'f-color', 'f-image', 'f-kind', 'edit-json', 'edit-status', 'edit-raw',
    'edit-save', 'edit-backdrop', 'edit-modal', 'edit-title', 'edit-close',
    'edit-preview', 'edit-preview-title', 'edit-fields', 'card-actions',
    'edit-hide', 'edit-move', 'edit-uninstall', 'edit-edit', 'tile-tabs', 'tiles-top',
    'tiles', 'loading-tile',
  ];
  const byId = Object.create(null);
  for (const id of ids) {
    const el = doc.createElement('div');
    el.id = id;
    byId[id] = el;
  }
  doc.body.appendChild(byId.app);
  byId.app.appendChild(byId['tile-tabs']);
  for (const kind of ['suite', 'app', 'utility', 'other']) {
    const tab = doc.createElement('button');
    tab.className = 'ttab' + (kind === 'app' ? ' active' : '');
    tab.setAttribute('data-kind', kind);
    byId['tile-tabs'].appendChild(tab);
  }
  byId.app.appendChild(byId['tiles-top']);
  byId.app.appendChild(byId.tiles);
  byId.tiles.appendChild(byId['loading-tile']);
  byId.app.appendChild(byId['edit-backdrop']);
  byId['edit-backdrop'].appendChild(byId['edit-modal']);
  byId['edit-modal'].appendChild(byId['card-actions']);
  byId['card-actions'].appendChild(byId['edit-hide']);
  byId['card-actions'].appendChild(byId['edit-move']);
  byId['card-actions'].appendChild(byId['edit-uninstall']);
  byId['card-actions'].appendChild(byId['edit-edit']);
  byId['edit-modal'].appendChild(byId['edit-preview']);
  byId['edit-preview'].appendChild(byId['edit-preview-title']);
  byId['edit-modal'].appendChild(byId['edit-fields']);
  byId['edit-modal'].appendChild(byId['edit-title']);
  byId['edit-modal'].appendChild(byId['edit-close']);
  byId.app.appendChild(byId['get-backdrop']);
  byId['get-backdrop'].appendChild(byId['get-panel']);
  for (const id of ids) {
    if (!byId[id].parentNode && id !== 'app') {
      byId.app.appendChild(byId[id]);
    }
  }
  return byId;
}

function createHarness({ tiles = [], desks = [], fetchOverride = null } = {}) {
  const doc = new FakeDocument();
  seedHomeDom(doc);
  const requests = [];
  let currentTiles = tiles.map((t) => ({ ...t }));
  let currentDesks = desks.map((d) => ({ ...d }));
  const timers = [];

  function jsonRes(data, status = 200) {
    return Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(data),
      text: () => Promise.resolve(typeof data === 'string' ? data : JSON.stringify(data)),
    });
  }

  function fakeFetch(url, opts = {}) {
    const req = {
      url,
      method: (opts && opts.method) || 'GET',
      body: opts && opts.body ? JSON.parse(opts.body) : null,
    };
    requests.push(req);
    if (fetchOverride) {
      const custom = fetchOverride(req, { currentTiles, currentDesks, jsonRes });
      if (custom !== undefined) return custom;
    }
    if (url === '/grubbery/inbox/notifications.json') return jsonRes([]);
    if (url === '/apps/grubbery/launcher.json') return jsonRes({ pinned: currentTiles.map((t) => t.name) });
    if (url === '/grubbery/tiles/tiles.json') return jsonRes(currentTiles.map((t) => ({ ...t })));
    if (url === '/apps/grubbery/asks.json') return jsonRes({});
    if (url === '/apps/grubbery/approved.json') return jsonRes({});
    if (url === '/grubbery/tiles/desks/list') return jsonRes(currentDesks.map((d) => ({ ...d })));
    if (url === '/grubbery/tiles/visibility' && req.method === 'POST') {
      currentTiles = currentTiles.map((t) =>
        t.name === req.body.name ? { ...t, hidden: !!req.body.hidden } : t
      );
      return jsonRes('ok', 200);
    }
    if (url === '/grubbery/tiles/uninstall' && req.method === 'POST') {
      const rt = req.body.root;
      if (rt === '/apps/shell') return jsonRes('bad root', 400);
      const m = /^\/apps\/shell\/desks\/([^/]+)(\/|$)/.exec(rt || '');
      if (m) {
        const deskRoot = '/apps/shell/desks/' + m[1];
        currentTiles = currentTiles.filter(
          (t) => !(t.root && (t.root === deskRoot || t.root.startsWith(deskRoot + '/')))
        );
        currentDesks = currentDesks.filter((d) => d.name !== m[1]);
      } else {
        currentTiles = currentTiles.filter((t) => t.root !== rt);
      }
      return jsonRes('ok', 200);
    }
    if (url.startsWith('/grubbery/api/cull/') && req.method === 'DELETE') {
      const m = /\/tiles\/([^/]+)\/tile\.json$/.exec(url);
      if (m) currentTiles = currentTiles.filter((t) => t.name !== m[1]);
      return jsonRes('ok', 200);
    }
    return jsonRes({});
  }

  const winListeners = Object.create(null);
  const windowObj = {
    innerWidth: 1280,
    innerHeight: 800,
    location: { origin: 'http://localhost:8080', pathname: '/apps/grubbery' },
    addEventListener(type, fn) {
      if (!winListeners[type]) winListeners[type] = [];
      winListeners[type].push(fn);
    },
    dispatchEvent(ev) {
      (winListeners[ev.type] || []).forEach((fn) => fn(ev));
    },
    requestIdleCallback: null,
  };

  const sandbox = {
    window: windowObj,
    document: doc,
    fetch: fakeFetch,
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    console,
    Promise,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Math,
    Date,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: (fn, ms) => {
      const entry = { fn, ms, ran: false };
      timers.push(entry);
      return timers.length;
    },
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(APP_JS_SOURCE, sandbox, { filename: 'app.js' });

  async function flush() {
    for (let i = 0; i < 4; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  async function flushTimers() {
    for (const t of timers.slice()) {
      if (!t.ran) {
        t.ran = true;
        t.fn();
      }
    }
    await flush();
  }

  return {
    doc,
    window: windowObj,
    sandbox,
    requests,
    flush,
    flushTimers,
    getTiles: () => currentTiles,
  };
}

const SAMPLE_TILES = [
  {
    name: 'lattice/lattice.json',
    title: 'Lattice',
    info: 'Knowledge base',
    color: '#1e1b4b',
    image: '',
    href: '/apps/lattice',
    kind: 'app',
    source: 'desk',
    own: false,
    root: '/apps/shell/desks/lattice.desk/desk/data/lattice.lattice',
    hidden: false,
  },
  {
    name: 'gw-suite/notes.json',
    title: 'Notes',
    info: 'Suite notes',
    color: '#224466',
    image: '',
    href: '/apps/notes',
    kind: 'app',
    source: 'desk',
    own: false,
    root: '/apps/shell/desks/gw-suite.desk/desk/data/notes.notes',
    hidden: false,
  },
  {
    name: 'gw-suite/chat.json',
    title: 'Chat',
    info: 'Suite chat',
    color: '#226644',
    image: '',
    href: '/apps/chat',
    kind: 'app',
    source: 'desk',
    own: false,
    root: '/apps/shell/desks/gw-suite.desk/desk/data/chat.chat',
    hidden: true,
  },
  {
    name: 'forge',
    title: 'Forge',
    info: 'git repos',
    color: '#3d3a45',
    image: '',
    href: '/grubbery/forge',
    kind: 'app',
    source: 'grubbery',
    own: true,
    root: null,
    hidden: false,
  },
  {
    name: 'groups',
    title: 'Groups',
    info: 'Classic docket app',
    color: '#444444',
    image: '',
    href: '/apps/groups',
    kind: 'app',
    source: 'docket',
    own: false,
    root: null,
    hidden: false,
  },
  {
    name: 'tile-docs',
    title: 'Docs Link',
    info: 'Pinned link',
    color: '#333333',
    image: '',
    href: 'https://urbit.org',
    kind: 'app',
    source: 'link',
    own: false,
    root: null,
    hidden: false,
  },
  {
    name: 'custom.json',
    title: 'Custom Root App',
    info: 'Root app',
    color: '#553311',
    image: '',
    href: '/apps/custom',
    kind: 'app',
    source: 'desk',
    own: false,
    root: '/apps/custom',
    hidden: false,
  },
];

test('installed desk app tile menu includes Hide app and Uninstall app', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  assert.ok(tile, 'Lattice tile rendered');

  const btn = tile.querySelector('.tile-menu-btn');
  assert.ok(btn, 'settings menu button rendered on tile');
  assert.equal(btn.getAttribute('aria-haspopup'), 'menu');
  assert.equal(btn.getAttribute('aria-expanded'), 'false');

  btn.click();

  const menu = h.doc.getElementById('tile-menu');
  assert.ok(menu, 'floating tile menu opened');
  assert.equal(menu.getAttribute('role'), 'menu');
  assert.equal(tile.classList.contains('menu-open'), true);
  assert.equal(btn.getAttribute('aria-expanded'), 'true');

  const items = menu.querySelectorAll('.tile-menu-item');
  assert.deepEqual(
    items.map((el) => ({ action: el.dataset.action, label: el.textContent })),
    [
      { action: 'details', label: 'View details' },
      { action: 'pin', label: 'Unpin from Home' },
      { action: 'move', label: 'Move to Utilities' },
      { action: 'hide', label: 'Hide app' },
      { action: 'uninstall', label: 'Uninstall app' },
    ]
  );
  assert.equal(items[4].classList.contains('danger'), true);

  // Clicking the trigger button a second time toggles the menu closed
  btn.click();
  assert.equal(h.doc.getElementById('tile-menu'), null);
  assert.equal(tile.classList.contains('menu-open'), false);
  assert.equal(btn.getAttribute('aria-expanded'), 'false');

  // Clicking "Unpin from Home" invokes togglePinTile and persists updated pinned list
  btn.click();
  const unpinItem = h.doc.getElementById('tile-menu').querySelector('[data-action="pin"]');
  assert.ok(unpinItem);
  unpinItem.click();
  await h.flush();
  assert.equal(h.doc.querySelector('[data-tile="calendar"]'), null, 'unpinning removes tile from Home pinned grid');
  const launcherPost = h.requests.find((r) => r.url === '/grubbery/tiles/launcher' && r.method === 'POST');
  assert.ok(launcherPost, 'clicking Unpin from Home persists via /grubbery/tiles/launcher');
  assert.ok(!launcherPost.body.pinned.includes('calendar'));

  // Hidden tiles omit the Pin/Unpin action in tileMenuItems
  const hiddenActions = h.sandbox.tileMenuItems({ name: 'secret', title: 'Secret', kind: 'app', hidden: true, href: '/apps/secret' }).map((it) => it.action);
  assert.ok(!hiddenActions.includes('pin'), 'hidden tiles must not offer Pin/Unpin action');
});

test('right-clicking an app tile opens its context menu at pointer coordinates', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  const prevented = !tile.dispatchEvent({ type: 'contextmenu', clientX: 320, clientY: 240 });
  assert.equal(prevented, true, 'native browser context menu prevented');

  const menu = h.doc.getElementById('tile-menu');
  assert.ok(menu, 'context menu opened');
  assert.equal(menu.style.left, '320px');
  assert.equal(menu.style.top, '240px');
  assert.deepEqual(
    menu.querySelectorAll('.tile-menu-item').map((el) => el.textContent),
    ['View details', 'Unpin from Home', 'Move to Utilities', 'Hide app', 'Uninstall app']
  );

  // Escape closes menu and restores focus to the trigger button
  h.doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(h.doc.getElementById('tile-menu'), null);
  assert.equal(h.doc.activeElement, tile.querySelector('.tile-menu-btn'));
});

test('menu keyboard navigation and outside-click dismissal work cleanly', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  tile.querySelector('.tile-menu-btn').click();
  const menu = h.doc.getElementById('tile-menu');
  const items = menu.querySelectorAll('.tile-menu-item');
  assert.equal(h.doc.activeElement, items[0]);

  menu.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
  assert.equal(h.doc.activeElement, items[1]);
  menu.dispatchEvent({ type: 'keydown', key: 'ArrowDown' });
  assert.equal(h.doc.activeElement, items[2]);
  menu.dispatchEvent({ type: 'keydown', key: 'ArrowUp' });
  assert.equal(h.doc.activeElement, items[1]);

  // Outside click closes menu
  h.doc.body.click();
  assert.equal(h.doc.getElementById('tile-menu'), null);
});

test('built-in, docket, pinned-link, and /apps/shell tiles expose only valid actions', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  // Built-in grubbery tile (Forge): Unpin + Hide app, no Uninstall
  const forgeTile = h.doc.querySelector('[data-tile="forge"]');
  forgeTile.querySelector('.tile-menu-btn').click();
  assert.deepEqual(
    h.doc.getElementById('tile-menu').querySelectorAll('.tile-menu-item').map((el) => el.textContent),
    ['View details', 'Unpin from Home', 'Move to Utilities', 'Hide app']
  );

  // Classic docket tile (Groups): Unpin + Hide app, no Uninstall
  const docketTile = h.doc.querySelector('[data-tile="groups"]');
  docketTile.querySelector('.tile-menu-btn').click();
  assert.deepEqual(
    h.doc.getElementById('tile-menu').querySelectorAll('.tile-menu-item').map((el) => el.textContent),
    ['View details', 'Unpin from Home', 'Move to Utilities', 'Hide app']
  );

  // Pinned link tile: View details, Unpin from Home, Edit, Move, Hide tile, Delete tile
  const linkTile = h.doc.querySelector('[data-tile="tile-docs"]');
  linkTile.querySelector('.tile-menu-btn').click();
  assert.deepEqual(
    h.doc.getElementById('tile-menu').querySelectorAll('.tile-menu-item').map((el) => el.textContent),
    ['View details', 'Unpin from Home', 'Edit', 'Move to Utilities', 'Hide tile', 'Delete tile']
  );

  // Guardrail: /apps/shell root is never uninstallable
  assert.equal(
    h.sandbox.canUninstallTile({ name: 'shell.json', root: '/apps/shell', own: false, source: 'desk' }),
    false
  );
  assert.equal(
    h.sandbox.canUninstallTile({ name: 'custom.json', root: '/apps/custom', own: false, source: 'desk' }),
    true
  );
});

test('Hide app and Unhide app actions post to /grubbery/tiles/visibility and refresh grid', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  tile.querySelector('.tile-menu-btn').click();

  const hideBtn = h.doc.getElementById('tile-menu').querySelector('[data-action="hide"]');
  assert.equal(hideBtn.textContent, 'Hide app');
  hideBtn.click();
  await h.flush();

  const visPost = h.requests.find((r) => r.url === '/grubbery/tiles/visibility');
  assert.ok(visPost, 'posted to /grubbery/tiles/visibility');
  assert.deepEqual(visPost.body, { name: 'lattice/lattice.json', hidden: true });

  // Lattice is gone from pinned Home row once hidden
  assert.equal(h.doc.querySelector('[data-tile="lattice/lattice.json"]'), null);

  // Unhiding via toggleHideTile (wired to 3x3 App Drawer's trinity-unhide event) restores it to pinned Home
  h.sandbox.toggleHideTile(h.sandbox.tileData['lattice/lattice.json']);
  await h.flush();

  const unhidePost = h.requests.filter((r) => r.url === '/grubbery/tiles/visibility')[1];
  assert.deepEqual(unhidePost.body, { name: 'lattice/lattice.json', hidden: false });
  assert.ok(h.doc.querySelector('[data-tile="lattice/lattice.json"]'), 'unhidden pinned tile reappears on Home');
});

test('Uninstall app confirms with desk name, handles cancel/mismatch, and posts /grubbery/tiles/uninstall', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();

  // First attempt: wrong non-empty confirmation text -> no POST + cancellation notice
  let dlg = h.doc.querySelector('.dlg-back');
  assert.ok(dlg, 'in-page confirmation dialog opened');
  assert.match(dlg.querySelector('.dlg-msg').textContent, /Type "lattice" to confirm/);
  dlg.querySelector('.dlg-in').value = 'wrong';
  dlg.querySelector('.dlg-danger').click();
  await h.flush();
  assert.equal(h.requests.filter((r) => r.url === '/grubbery/tiles/uninstall').length, 0);
  const mismatchNotice = h.doc.querySelector('.dlg-back');
  assert.ok(mismatchNotice, 'notice dialog shown on mistyped confirmation word');
  assert.match(
    mismatchNotice.querySelector('.dlg-msg').textContent,
    /Uninstall cancelled: expected "lattice"\./
  );
  mismatchNotice.querySelector('.dlg-ok').click();
  await h.flush();
  assert.equal(h.doc.querySelector('.dlg-back'), null);

  // Empty submission aborts silently without showing a notice
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();
  dlg = h.doc.querySelector('.dlg-back');
  dlg.querySelector('.dlg-in').value = '   ';
  dlg.querySelector('.dlg-danger').click();
  await h.flush();
  assert.equal(h.doc.querySelector('.dlg-back'), null, 'empty input aborts silently');
  assert.equal(h.requests.filter((r) => r.url === '/grubbery/tiles/uninstall').length, 0);

  // Second attempt: exact confirmation text -> posts root and reloads tiles
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();
  dlg = h.doc.querySelector('.dlg-back');
  dlg.querySelector('.dlg-in').value = 'lattice';
  dlg.querySelector('.dlg-danger').click();
  await h.flush();

  const unPosts = h.requests.filter((r) => r.url === '/grubbery/tiles/uninstall');
  assert.equal(unPosts.length, 1);
  assert.deepEqual(unPosts[0].body, {
    root: '/apps/shell/desks/lattice.desk/desk/data/lattice.lattice',
  });

  await h.flushTimers();
  assert.equal(h.doc.querySelector('[data-tile="lattice/lattice.json"]'), null);
});

test('multi-app desk uninstall warns about every app shipped by the desk (including hidden ones)', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const notesTile = h.doc.querySelector('[data-tile="gw-suite/notes.json"]');
  notesTile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();

  const dlg = h.doc.querySelector('.dlg-back');
  const msg = dlg.querySelector('.dlg-msg').textContent;
  assert.match(msg, /desk "gw-suite"/);
  assert.match(msg, /Notes/);
  assert.match(msg, /Chat/);
  assert.match(msg, /Type "gw-suite" to confirm/);

  // Cancel aborts silently without calling uninstall or showing a notice
  dlg.querySelector('.dlg-btn').click();
  await h.flush();
  assert.equal(h.doc.querySelector('.dlg-back'), null, 'cancel does not show mismatch notice');
  assert.equal(h.requests.filter((r) => r.url === '/grubbery/tiles/uninstall').length, 0);
});

test('desk-root tile (/apps/shell/desks/<d>) uses desk name and warns the whole desk goes', async () => {
  const deskRootTile = {
    name: 'alpha.json',
    title: 'Alpha Desk',
    info: 'Desk root tile',
    color: '#334455',
    image: '',
    href: '/grubbery/desk/alpha',
    kind: 'app',
    source: 'desk',
    own: false,
    root: '/apps/shell/desks/alpha.desk',
    hidden: false,
  };
  const h = createHarness({ tiles: [...SAMPLE_TILES, deskRootTile] });
  await h.flush();

  assert.equal(h.sandbox.suiteOf(deskRootTile), 'alpha.desk');
  const info = h.sandbox.uninstallConfirmInfo(deskRootTile, h.getTiles());
  assert.equal(info.word, 'alpha');
  assert.match(info.msg, /whole desk "alpha"/);
  assert.match(info.msg, /Type "alpha" to confirm/);

  const tile = h.doc.querySelector('[data-tile="alpha.json"]');
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();

  const dlg = h.doc.querySelector('.dlg-back');
  assert.ok(dlg, 'confirmation dialog opened for desk-root tile');
  assert.match(dlg.querySelector('.dlg-msg').textContent, /whole desk "alpha"/);
  assert.match(dlg.querySelector('.dlg-msg').textContent, /Type "alpha" to confirm/);

  dlg.querySelector('.dlg-in').value = 'alpha';
  dlg.querySelector('.dlg-danger').click();
  await h.flush();

  const unPosts = h.requests.filter((r) => r.url === '/grubbery/tiles/uninstall');
  assert.equal(unPosts.length, 1);
  assert.deepEqual(unPosts[0].body, { root: '/apps/shell/desks/alpha.desk' });

  await h.flushTimers();
  assert.equal(h.doc.querySelector('[data-tile="alpha.json"]'), null);
});

test('uninstall server failure surfaces an in-page error notice dialog', async () => {
  const h = createHarness({
    tiles: SAMPLE_TILES,
    fetchOverride: (req, { jsonRes }) => {
      if (req.url === '/grubbery/tiles/uninstall') return jsonRes('permission denied', 500);
      return undefined;
    },
  });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="custom.json"]');
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="uninstall"]').click();

  const dlg = h.doc.querySelector('.dlg-back');
  dlg.querySelector('.dlg-in').value = 'custom';
  dlg.querySelector('.dlg-danger').click();
  await h.flush();

  const notice = h.doc.querySelector('.dlg-back');
  assert.ok(notice, 'error notice dialog displayed');
  assert.match(notice.querySelector('.dlg-msg').textContent, /uninstall failed \(500\): permission denied/);
});

test('View details modal also exposes Hide app and Uninstall app for installed apps', async () => {
  const h = createHarness({ tiles: SAMPLE_TILES });
  await h.flush();

  const tile = h.doc.querySelector('[data-tile="lattice/lattice.json"]');
  tile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="details"]').click();

  assert.equal(h.doc.getElementById('tile-menu'), null, 'menu closed when details opened');
  assert.equal(h.doc.getElementById('edit-backdrop').classList.contains('open'), true);
  assert.equal(h.doc.getElementById('edit-hide').style.display, '');
  assert.equal(h.doc.getElementById('edit-hide').textContent, 'Hide app');
  assert.equal(h.doc.getElementById('edit-uninstall').style.display, '');
  assert.equal(h.doc.getElementById('edit-uninstall').textContent, 'Uninstall app');
  assert.equal(h.doc.getElementById('edit-edit').style.display, 'none');

  // Clicking Uninstall app in the modal triggers the same confirmation flow
  h.doc.getElementById('edit-uninstall').click();
  assert.equal(h.doc.getElementById('edit-backdrop').classList.contains('open'), false);
  const dlg = h.doc.querySelector('.dlg-back');
  assert.ok(dlg, 'uninstall dialog opened from details modal');
  dlg.querySelector('.dlg-btn').click();
  await h.flush();

  // Built-in tile modal hides Uninstall app
  const forgeTile = h.doc.querySelector('[data-tile="forge"]');
  forgeTile.querySelector('.tile-menu-btn').click();
  h.doc.getElementById('tile-menu').querySelector('[data-action="details"]').click();
  assert.equal(h.doc.getElementById('edit-hide').textContent, 'Hide app');
  assert.equal(h.doc.getElementById('edit-uninstall').style.display, 'none');
});

test('shell CSS and HTML include required tile menu styles and modal buttons', () => {
  assert.match(STYLE_CSS_SOURCE, /\.tile-menu\s*\{/);
  assert.match(STYLE_CSS_SOURCE, /\.tile-menu-item\s*\{/);
  assert.match(STYLE_CSS_SOURCE, /\.tile-menu-item\.danger\s*\{/);
  assert.match(STYLE_CSS_SOURCE, /\.tile-menu-sep\s*\{/);
  assert.match(STYLE_CSS_SOURCE, /\.tile\.menu-open\s+\.tile-actions/);
  assert.match(HOME_HTML_SOURCE, /id="edit-hide"/);
  assert.match(HOME_HTML_SOURCE, /id="edit-uninstall"/);
});

test('server POST /uninstall routes through uninstall-target and guards /apps/shell', () => {
  assert.match(SHELL_HOON_SOURCE, /\/<\s+uninstall\s+\/lib\/shell\/uninstall\.hoon/);
  assert.match(SHELL_HOON_SOURCE, /\(uninstall-target:uninstall rt\)/);
  assert.match(UNINSTALL_HOON_SOURCE, /\+\+\s+protected-roots[\s\S]*\/apps\/shell/);
  assert.match(UNINSTALL_HOON_SOURCE, /\(~\(has in protected-roots\) u\.target\)/);
  assert.match(UNINSTALL_TEST_HOON_SOURCE, /\+\+\s+test-refuses-shell/);
  assert.match(UNINSTALL_TEST_HOON_SOURCE, /uninstall-target:uninstall `\/apps\/shell/);
});
