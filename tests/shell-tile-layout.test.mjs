import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_JS_PATH = path.resolve(__dirname, '../desk/gub/nex/shell/ui/app.js');
const APP_JS_SRC = fs.readFileSync(APP_JS_PATH, 'utf8');

class FakeClassList {
  constructor(el) {
    this.el = el;
    this._set = new Set();
  }
  _syncFromClassName(str) {
    this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
  }
  _toString() {
    return Array.from(this._set).join(' ');
  }
  add(...cls) {
    for (const c of cls) if (c) this._set.add(c);
  }
  remove(...cls) {
    for (const c of cls) this._set.delete(c);
  }
  contains(c) {
    return this._set.has(c);
  }
  toggle(c, force) {
    if (force === undefined) {
      if (this._set.has(c)) { this._set.delete(c); return false; }
      this._set.add(c); return true;
    }
    if (force) { this._set.add(c); return true; }
    this._set.delete(c); return false;
  }
}

class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.classList = new FakeClassList(this);
    this.listeners = new Map();
    this._textContent = '';
    this._innerHTML = '';
    this.id = '';
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.draggable = false;
    this.title = '';
    this.href = '';
    this.src = '';
    this.target = '';
    this.type = '';
    this._rect = { left: 0, top: 0, width: 256, height: 256, right: 256, bottom: 256 };
    this.onclick = null;
    this.oninput = null;
    this.onkeydown = null;
    this.onscroll = null;
    this.onload = null;
    this.onerror = null;
    this.focused = false;
  }
  get className() { return this.classList._toString(); }
  set className(v) { this.classList._syncFromClassName(v); }
  get firstChild() { return this.children[0] || null; }
  get textContent() { return this._textContent; }
  set textContent(v) {
    this._textContent = String(v == null ? '' : v);
    this.children = [];
  }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) {
    this._innerHTML = String(v == null ? '' : v);
    if (v === '') this.children = [];
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k.startsWith('data-')) {
      const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[prop] = String(v);
    }
  }
  getAttribute(k) {
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className;
    if (k.startsWith('data-')) {
      const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (prop in this.dataset) return this.dataset[prop];
    }
    return this.attributes.has(k) ? this.attributes.get(k) : null;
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
    if (idx >= 0) this.children.splice(idx, 0, child);
    else this.children.push(child);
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
  contains(node) {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(ev) {
    ev.target = ev.target || this;
    ev.currentTarget = this;
    if (typeof ev.preventDefault !== 'function') {
      ev.defaultPrevented = false;
      ev.preventDefault = () => { ev.defaultPrevented = true; };
    }
    if (typeof ev.stopPropagation !== 'function') {
      ev.propagationStopped = false;
      ev.stopPropagation = () => { ev.propagationStopped = true; };
    }
    const list = this.listeners.get(ev.type) || [];
    for (const fn of list) fn.call(this, ev);
    if (ev.type === 'click' && typeof this.onclick === 'function') {
      this.onclick.call(this, ev);
    }
    return !ev.defaultPrevented;
  }
  click() {
    this.dispatchEvent({ type: 'click', target: this });
  }
  focus() {
    this.focused = true;
    this.ownerDocument.activeElement = this;
  }
  getBoundingClientRect() {
    return this._rect;
  }
  matches(selector) {
    return selector.split(',').some((part) => matchesSimple(this, part.trim()));
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.tagName) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.tagName && ch.matches(selector)) out.push(ch);
        if (ch.children) walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function matchesSimple(el, sel) {
  if (!sel) return false;
  // Support descendant combinator like "#tile-tabs .ttab"
  const parts = sel.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    if (!matchesCompound(el, parts[parts.length - 1])) return false;
    let cur = el.parentNode;
    let pi = parts.length - 2;
    while (cur && cur.tagName && pi >= 0) {
      if (matchesCompound(cur, parts[pi])) pi--;
      cur = cur.parentNode;
    }
    return pi < 0;
  }
  return matchesCompound(el, parts[0]);
}

function matchesCompound(el, tok) {
  const regex = /(#[^.#[ ]+|\.[^.#[ ]+|\[[^\]]+\]|[a-zA-Z0-9_-]+)/g;
  let m;
  let matchedAny = false;
  while ((m = regex.exec(tok)) !== null) {
    matchedAny = true;
    const seg = m[1];
    if (seg.startsWith('#')) {
      if (el.id !== seg.slice(1)) return false;
    } else if (seg.startsWith('.')) {
      if (!el.classList.contains(seg.slice(1))) return false;
    } else if (seg.startsWith('[')) {
      const inner = seg.slice(1, -1);
      const eq = inner.indexOf('=');
      if (eq >= 0) {
        const k = inner.slice(0, eq).trim();
        const v = inner.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (el.getAttribute(k) !== v) return false;
      } else {
        if (el.getAttribute(inner.trim()) === null) return false;
      }
    } else {
      if (el.tagName !== seg.toUpperCase()) return false;
    }
  }
  return matchedAny;
}

function createHarness(options = {}) {
  const byId = new Map();
  const docListeners = new Map();
  const doc = {
    activeElement: null,
    body: null,
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text), parentNode: null, children: [] };
    },
    getElementById(id) {
      if (!byId.has(id)) {
        const el = new FakeElement('div', doc);
        el.id = id;
        byId.set(id, el);
      }
      return byId.get(id);
    },
    querySelector(sel) {
      return doc.body.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.body.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    elementFromPoint: null
  };
  doc.body = new FakeElement('body', doc);

  // Wire the essential home.html skeleton elements into document.body
  const ids = [
    'tiles', 'tiles-top', 'loading-tile', 'tile-tabs', 'hidden-btn',
    'bell', 'bell-count', 'bell-backdrop', 'bell-notes', 'bell-ack-all',
    'profile-backdrop', 'set-menu', 'set-window', 'set-back', 'set-title',
    'pref-solo', 'reset-layout-btn', 'prof-ship', 'prof-copied',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status', 'edit-form',
    'edit-preview', 'edit-preview-title', 'edit-fields',
    'edit-pin', 'edit-hide', 'edit-uninstall', 'edit-edit', 'edit-close',
    'edit-raw', 'edit-save', 'f-color', 'f-color-pick', 'f-title', 'f-href',
    'f-info', 'f-image', 'f-kind', 'get-backdrop', 'get-panel', 'get-title',
    'peer-ship', 'peer-suggest', 'peer-lists', 'desks-list', 'pub-sheet'
  ];
  for (const id of ids) {
    const el = doc.getElementById(id);
    doc.body.appendChild(el);
  }
  const tileTabs = doc.getElementById('tile-tabs');
  for (const kind of ['suite', 'app', 'utility', 'other']) {
    const b = new FakeElement('button', doc);
    b.className = kind === 'app' ? 'ttab active' : 'ttab';
    b.setAttribute('data-kind', kind);
    tileTabs.appendChild(b);
  }

  const state = {
    launcher: { 'hide-solo-suites': true, pinned: [], order: [], ...(options.launcher || {}) },
    tiles: options.tiles || [],
    desks: options.desks || [],
    posts: [],
    pendingPostResolvers: []
  };

  const fetchMock = (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    if (url === '/apps/grubbery/launcher.json') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(state.launcher)) });
    }
    if (url === '/grubbery/tiles/tiles.json') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(state.tiles)) });
    }
    if (url === '/grubbery/tiles/desks/list') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(state.desks)) });
    }
    if (url === '/grubbery/tiles/launcher' && method === 'POST') {
      const payload = JSON.parse(init.body);
      state.posts.push(payload);
      Object.assign(state.launcher, payload);
      if (options.manualPostFlush) {
        return new Promise((resolve) => {
          state.pendingPostResolvers.push(() => resolve({ ok: true, text: () => Promise.resolve('ok') }));
        });
      }
      return Promise.resolve({ ok: true, text: () => Promise.resolve('ok') });
    }
    if (url === '/apps/grubbery/asks.json') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    }
    if (url === '/apps/grubbery/approved.json') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }
    if (url === '/apps/grubbery/profile.json') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ ship: '~zod' }) });
    }
    if (url.startsWith('/grubbery/ball/')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}), text: () => Promise.resolve('ok') });
  };

  const pendingTimers = [];
  let nextTimerId = 1;
  const sandbox = {
    document: doc,
    fetch: fetchMock,
    console,
    Date,
    Math,
    Array,
    Object,
    Promise,
    JSON,
    RegExp,
    encodeURIComponent,
    parseInt,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      if (options.captureTimers) pendingTimers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout: (id) => {
      const t = pendingTimers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: (fn) => { fn(); return 0; },
    navigator: {},
    location: { href: '/', pathname: '/' },
    Event: Object,
  };
  sandbox.window = sandbox;

  vm.runInNewContext(APP_JS_SRC, sandbox, { filename: 'app.js' });

  return { sandbox, doc, state, pendingTimers };
}

function plain(v) {
  return JSON.parse(JSON.stringify(v));
}

function flushMicrotasks() {
  return new Promise((resolve) => setImmediate(resolve));
}

function renderedTileOrder(doc) {
  return doc.getElementById('tiles').children
    .filter((c) => c.classList && c.classList.contains('tile'))
    .map((c) => c.dataset.tile);
}

function renderedStructure(doc) {
  return doc.getElementById('tiles').children
    .filter((c) => c.id !== 'loading-tile')
    .map((c) => {
      if (c.classList.contains('tiles-sep')) return `SEP:${c.dataset.section}:${c.textContent}`;
      if (c.classList.contains('tile')) return `TILE:${c.dataset.tile}:${c.classList.contains('is-pinned') ? 'pinned' : 'unpinned'}`;
      return `OTHER:${c.className}`;
    });
}

// =========================================================================
// 1. Pure tileLayout unit tests
// =========================================================================

test('tileLayout.cleanNames deduplicates and drops invalid entries', () => {
  const { sandbox } = createHarness();
  const { cleanNames } = sandbox.tileLayout;
  assert.deepEqual(plain(cleanNames(null)), []);
  assert.deepEqual(plain(cleanNames('not-array')), []);
  assert.deepEqual(plain(cleanNames(['a', '', null, 42, 'b', 'a', 'c', 'b'])), ['a', 'b', 'c']);
});

test('tileLayout.partitionAndOrder puts pinned first, then custom order, then alphabetical', () => {
  const { sandbox } = createHarness();
  const { partitionAndOrder } = sandbox.tileLayout;
  const tiles = [
    { name: 'alpha' },
    { name: 'beta' },
    { name: 'gamma' },
    { name: 'delta' },
    { name: 'epsilon' }
  ];
  const res = plain(partitionAndOrder(tiles, ['gamma', 'stale', 'alpha'], ['epsilon', 'ghost', 'beta']));
  assert.deepEqual(res.pinned.map((t) => t.name), ['gamma', 'alpha']);
  assert.deepEqual(res.unpinned.map((t) => t.name), ['epsilon', 'beta', 'delta']);
  assert.deepEqual(res.all.map((t) => t.name), ['gamma', 'alpha', 'epsilon', 'beta', 'delta']);
});

test('tileLayout.mergeGroupOrder preserves other tabs while reordering active tab', () => {
  const { sandbox } = createHarness();
  const { mergeGroupOrder } = sandbox.tileLayout;
  // Global order mixes Apps (a1, a2, a3) and Utilities (u1, u2)
  const merged = plain(mergeGroupOrder(['u1', 'a1', 'u2', 'a2', 'a3'], ['a3', 'a1', 'a2']));
  assert.deepEqual(merged, ['u1', 'a3', 'u2', 'a1', 'a2']);
});

test('tileLayout.togglePin adds and removes pins while preserving custom order', () => {
  const { sandbox } = createHarness();
  const { togglePin } = sandbox.tileLayout;
  const r1 = plain(togglePin('calendar', ['mail'], ['notes', 'calendar', 'tasks']));
  assert.equal(r1.changed, true);
  assert.deepEqual(r1.pinned, ['mail', 'calendar']);
  assert.deepEqual(r1.order, ['notes', 'calendar', 'tasks']);

  const r2 = plain(togglePin('mail', r1.pinned, r1.order));
  assert.equal(r2.changed, true);
  assert.deepEqual(r2.pinned, ['calendar']);
  assert.deepEqual(r2.order, ['notes', 'calendar', 'tasks']);
});

test('tileLayout.reorderByDrop handles all four pinned/unpinned drag transitions', () => {
  const { sandbox } = createHarness();
  const { reorderByDrop } = sandbox.tileLayout;
  const tiles = [
    { name: 'a' },
    { name: 'b' },
    { name: 'c' },
    { name: 'd' },
    { name: 'e' }
  ];

  // 1. Unpinned -> Unpinned (drag e before c)
  const u2u = plain(reorderByDrop('e', 'c', false, tiles, ['a', 'b'], ['c', 'd', 'e']));
  assert.equal(u2u.changed, true);
  assert.deepEqual(u2u.pinned, ['a', 'b']);
  assert.deepEqual(u2u.order, ['e', 'c', 'd']);

  // 2. Pinned -> Pinned (drag b before a)
  const p2p = plain(reorderByDrop('b', 'a', false, tiles, ['a', 'b'], ['c', 'd', 'e']));
  assert.equal(p2p.changed, true);
  assert.deepEqual(p2p.pinned, ['b', 'a']);
  assert.deepEqual(p2p.order, ['c', 'd', 'e']);

  // 3. Unpinned -> Pinned (drag d after a -> becomes pinned between a and b)
  const u2p = plain(reorderByDrop('d', 'a', true, tiles, ['a', 'b'], ['c', 'd', 'e']));
  assert.equal(u2p.changed, true);
  assert.deepEqual(u2p.pinned, ['a', 'd', 'b']);
  assert.deepEqual(u2p.order, ['c', 'd', 'e']);

  // 4. Pinned -> Unpinned (drag a after d -> unpins and lands after d)
  const p2u = plain(reorderByDrop('a', 'd', true, tiles, ['a', 'b'], ['c', 'd', 'e']));
  assert.equal(p2u.changed, true);
  assert.deepEqual(p2u.pinned, ['b']);
  assert.deepEqual(p2u.order, ['c', 'd', 'a', 'e']);

  // 5. No-op drop back into existing slot produces changed: false
  const noop1 = plain(reorderByDrop('c', 'd', false, tiles, ['a', 'b'], []));
  assert.equal(noop1.changed, false);
  const noop2 = plain(reorderByDrop('a', 'a', false, tiles, ['a', 'b'], []));
  assert.equal(noop2.changed, false);
});

test('tileLayout.dropOnSection pins or unpins to top of target section', () => {
  const { sandbox } = createHarness();
  const { dropOnSection } = sandbox.tileLayout;
  const tiles = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];

  const pinTop = plain(dropOnSection('c', 'pinned', tiles, ['a'], ['b', 'c']));
  assert.equal(pinTop.changed, true);
  assert.deepEqual(pinTop.pinned, ['c', 'a']);

  const unpinTop = plain(dropOnSection('a', 'unpinned', tiles, ['a'], ['b', 'c']));
  assert.equal(unpinTop.changed, true);
  assert.deepEqual(unpinTop.pinned, []);
  assert.deepEqual(unpinTop.order, ['a', 'b', 'c']);

  const noop = plain(dropOnSection('a', 'pinned', tiles, ['a'], ['b', 'c']));
  assert.equal(noop.changed, false);
});

test('tileLayout.moveByStep moves within section and clamps at boundaries', () => {
  const { sandbox } = createHarness();
  const { moveByStep } = sandbox.tileLayout;
  const tiles = [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }];

  const leftEdge = plain(moveByStep('a', -1, tiles, ['a', 'b'], ['c', 'd']));
  assert.equal(leftEdge.changed, false);

  const pinRight = plain(moveByStep('a', 1, tiles, ['a', 'b'], ['c', 'd']));
  assert.equal(pinRight.changed, true);
  assert.deepEqual(pinRight.pinned, ['b', 'a']);

  const unpLeft = plain(moveByStep('d', -1, tiles, ['a', 'b'], ['c', 'd']));
  assert.equal(unpLeft.changed, true);
  assert.deepEqual(unpLeft.order, ['d', 'c']);

  const rightEdge = plain(moveByStep('d', 1, tiles, ['a', 'b'], ['c', 'd']));
  assert.equal(rightEdge.changed, false);
});

// =========================================================================
// 2. DOM rendering, pin button, drag-and-drop, keyboard, and persistence tests
// =========================================================================

test('Dashboard renders saved pinned and ordered tiles with section headers and preserves DOM cache on toggle', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha', image: '/img/a.png' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta', image: '/img/b.png' },
    { name: 'gamma', title: 'Gamma', kind: 'app', href: '/apps/gamma', image: '/img/g.png' },
    { name: 'delta', title: 'Delta', kind: 'app', href: '/apps/delta' },
    { name: 'util1', title: 'Util 1', kind: 'utility', href: '/apps/u1' }
  ];
  const { doc, state } = createHarness({
    tiles,
    launcher: { pinned: ['gamma'], order: ['delta', 'alpha', 'beta'] }
  });
  await flushMicrotasks();

  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:gamma:pinned',
    'SEP:unpinned:Apps',
    'TILE:delta:unpinned',
    'TILE:alpha:unpinned',
    'TILE:beta:unpinned'
  ]);

  // Grab the cached DOM node for 'beta' before clicking its pin button
  const betaElBefore = doc.querySelector('[data-tile="beta"]');
  const pinBtn = betaElBefore.querySelector('.tile-pin-btn');
  assert.equal(pinBtn.getAttribute('aria-pressed'), 'false');

  pinBtn.click();
  await flushMicrotasks();

  // 'beta' moved to pinned section, same DOM node reused (no <img> rebuild)
  const betaElAfter = doc.querySelector('[data-tile="beta"]');
  assert.equal(betaElAfter, betaElBefore);
  assert.equal(betaElAfter.classList.contains('is-pinned'), true);
  assert.equal(pinBtn.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:gamma:pinned',
    'TILE:beta:pinned',
    'SEP:unpinned:Apps',
    'TILE:delta:unpinned',
    'TILE:alpha:unpinned'
  ]);
  assert.deepEqual(state.posts[state.posts.length - 1], { pinned: ['gamma', 'beta'] });
});

test('HTML5 drag-and-drop reorders tiles, crosses pinned boundary, and suppresses post-drop click', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' },
    { name: 'gamma', title: 'Gamma', kind: 'app', href: '/apps/gamma' }
  ];
  const { doc, state } = createHarness({ tiles });
  await flushMicrotasks();

  assert.deepEqual(renderedTileOrder(doc), ['alpha', 'beta', 'gamma']);

  const tilesDiv = doc.getElementById('tiles');
  const gammaEl = doc.querySelector('[data-tile="gamma"]');
  const alphaEl = doc.querySelector('[data-tile="alpha"]');
  alphaEl._rect = { left: 100, top: 0, width: 256, height: 256, right: 356, bottom: 256 };

  // Drag gamma onto left half of alpha -> [gamma, alpha, beta]
  const dt = { setData: () => {}, effectAllowed: '', dropEffect: '' };
  tilesDiv.dispatchEvent({ type: 'dragstart', target: gammaEl, dataTransfer: dt });
  assert.equal(tilesDiv.classList.contains('drag-active'), true);
  assert.equal(gammaEl.classList.contains('dragging'), true);

  tilesDiv.dispatchEvent({ type: 'dragover', target: alphaEl, clientX: 120, clientY: 100, dataTransfer: dt });
  assert.equal(alphaEl.classList.contains('drop-before'), true);

  tilesDiv.dispatchEvent({ type: 'drop', target: alphaEl, clientX: 120, clientY: 100, dataTransfer: dt });
  assert.equal(tilesDiv.classList.contains('drag-active'), false);
  assert.equal(alphaEl.classList.contains('drop-before'), false);
  assert.deepEqual(renderedTileOrder(doc), ['gamma', 'alpha', 'beta']);
  assert.deepEqual(state.posts[0], { pinned: [], order: ['gamma', 'alpha', 'beta'] });

  // Immediately clicking the tile link right after drop is suppressed
  const linkEv = { type: 'click', target: gammaEl.querySelector('.tile-link') };
  gammaEl.querySelector('.tile-link').dispatchEvent(linkEv);
  assert.equal(linkEv.defaultPrevented, true);

  // Pin gamma, then drag beta onto right half of gamma -> beta becomes pinned after gamma
  gammaEl.querySelector('.tile-pin-btn').click();
  await flushMicrotasks();
  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:gamma:pinned',
    'SEP:unpinned:Apps',
    'TILE:alpha:unpinned',
    'TILE:beta:unpinned'
  ]);

  const betaEl = doc.querySelector('[data-tile="beta"]');
  gammaEl._rect = { left: 100, top: 0, width: 256, height: 256, right: 356, bottom: 256 };
  tilesDiv.dispatchEvent({ type: 'dragstart', target: betaEl, dataTransfer: dt });
  tilesDiv.dispatchEvent({ type: 'dragover', target: gammaEl, clientX: 300, clientY: 100, dataTransfer: dt });
  assert.equal(gammaEl.classList.contains('drop-after'), true);
  tilesDiv.dispatchEvent({ type: 'drop', target: gammaEl, clientX: 300, clientY: 100, dataTransfer: dt });

  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:gamma:pinned',
    'TILE:beta:pinned',
    'SEP:unpinned:Apps',
    'TILE:alpha:unpinned'
  ]);

  // Dragging from action button is ignored (preventDefault called)
  const btnDrag = { type: 'dragstart', target: gammaEl.querySelector('.tile-pin-btn'), dataTransfer: dt };
  tilesDiv.dispatchEvent(btnDrag);
  assert.equal(btnDrag.defaultPrevented, true);
  assert.equal(tilesDiv.classList.contains('drag-active'), false);
});

test('Keyboard Alt+ArrowLeft / Alt+ArrowRight reorders focused tile and persists', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' },
    { name: 'gamma', title: 'Gamma', kind: 'app', href: '/apps/gamma' }
  ];
  const { doc, state } = createHarness({ tiles });
  await flushMicrotasks();

  const tilesDiv = doc.getElementById('tiles');
  const betaLink = doc.querySelector('[data-tile="beta"] .tile-link');
  tilesDiv.dispatchEvent({ type: 'keydown', target: betaLink, key: 'ArrowLeft', altKey: true });

  assert.deepEqual(renderedTileOrder(doc), ['beta', 'alpha', 'gamma']);
  assert.deepEqual(state.posts[0], { pinned: [], order: ['beta', 'alpha', 'gamma'] });
});

test('Rapid preference updates coalesce while a ship POST is in flight', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' },
    { name: 'gamma', title: 'Gamma', kind: 'app', href: '/apps/gamma' }
  ];
  const { doc, state } = createHarness({ tiles, manualPostFlush: true });
  await flushMicrotasks();

  // First pin sends POST #1 (stays in flight)
  doc.querySelector('[data-tile="alpha"] .tile-pin-btn').click();
  assert.equal(state.posts.length, 1);
  assert.deepEqual(state.posts[0], { pinned: ['alpha'] });

  // Two more pins happen while POST #1 is still in flight -> coalesced into one pending patch
  doc.querySelector('[data-tile="beta"] .tile-pin-btn').click();
  doc.querySelector('[data-tile="gamma"] .tile-pin-btn').click();
  assert.equal(state.posts.length, 1);

  // Resolve POST #1 -> flushes POST #2 with the latest combined state
  state.pendingPostResolvers.shift()();
  await flushMicrotasks();
  assert.equal(state.posts.length, 2);
  assert.deepEqual(state.posts[1], { pinned: ['alpha', 'beta', 'gamma'] });
});

test('View modal offers pin/unpin for visible tiles, hides pin for suites and hidden tiles', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'secret', title: 'Secret', kind: 'app', href: '/apps/secret', hidden: true }
  ];
  const { sandbox, doc, state } = createHarness({ tiles });
  await flushMicrotasks();

  const alphaEl = doc.querySelector('[data-tile="alpha"]');
  sandbox.viewTile(alphaEl, 'alpha');
  const pinBtn = doc.getElementById('edit-pin');
  assert.equal(pinBtn.style.display, '');
  assert.equal(pinBtn.textContent, 'pin');

  pinBtn.click();
  await flushMicrotasks();
  assert.deepEqual(state.launcher.pinned, ['alpha']);

  // Reopen modal: now says 'unpin'
  sandbox.viewTile(alphaEl, 'alpha');
  assert.equal(pinBtn.textContent, 'unpin');

  // Suite modal hides edit-pin
  sandbox.viewSuite({ name: 'test.desk', title: 'Test Suite' }, []);
  assert.equal(pinBtn.style.display, 'none');

  // Hidden tile view hides edit-pin and disables draggable on grid
  sandbox.toggleHiddenView();
  assert.equal(doc.getElementById('tiles').classList.contains('hidden-view'), true);
  const secretEl = doc.querySelector('[data-tile="secret"]');
  assert.equal(secretEl.draggable, false);
  sandbox.viewTile(secretEl, 'secret');
  assert.equal(pinBtn.style.display, 'none');
});

test('Settings shows Reset Tile Order only when customized and clears pinned/order on confirm', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' }
  ];
  const { sandbox, doc, state } = createHarness({ tiles });
  await flushMicrotasks();

  sandbox.openSettings();
  assert.equal(doc.getElementById('reset-layout-btn').style.display, 'none');

  doc.querySelector('[data-tile="beta"] .tile-pin-btn').click();
  await flushMicrotasks();
  sandbox.openSettings();
  assert.equal(doc.getElementById('reset-layout-btn').style.display, '');

  sandbox.resetTileLayout();
  // Confirm dialog OK button
  const okBtn = doc.querySelector('.dlg-danger');
  assert.ok(okBtn);
  okBtn.click();
  await flushMicrotasks();

  assert.deepEqual(state.launcher.pinned, []);
  assert.deepEqual(state.launcher.order, []);
  assert.deepEqual(renderedTileOrder(doc), ['alpha', 'beta']);
});

test('Dropping in grid gap resolves nearest tile and dropping on section header pins/unpins', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' },
    { name: 'gamma', title: 'Gamma', kind: 'app', href: '/apps/gamma' }
  ];
  const { doc } = createHarness({ tiles, launcher: { pinned: ['alpha'], order: ['beta', 'gamma'] } });
  await flushMicrotasks();

  const tilesDiv = doc.getElementById('tiles');
  const alphaEl = doc.querySelector('[data-tile="alpha"]');
  const betaEl = doc.querySelector('[data-tile="beta"]');
  const gammaEl = doc.querySelector('[data-tile="gamma"]');
  alphaEl._rect = { left: 0, top: 0, width: 256, height: 256, right: 256, bottom: 256 };
  betaEl._rect = { left: 0, top: 300, width: 256, height: 256, right: 256, bottom: 556 };
  gammaEl._rect = { left: 276, top: 300, width: 256, height: 256, right: 532, bottom: 556 };

  // Drop gamma in the 20px gap right next to left side of beta (x=266 is 10px from beta.right? Wait: beta.right=256, gamma.left=276; drop at x=260 -> closer to beta right half -> after beta, noop; drop at x=-10 -> 10px left of beta -> before beta!)
  const dt = { setData: () => {}, effectAllowed: '', dropEffect: '' };
  tilesDiv.dispatchEvent({ type: 'dragstart', target: gammaEl, dataTransfer: dt });
  tilesDiv.dispatchEvent({ type: 'drop', target: tilesDiv, clientX: -10, clientY: 400, dataTransfer: dt });
  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:alpha:pinned',
    'SEP:unpinned:Apps',
    'TILE:gamma:unpinned',
    'TILE:beta:unpinned'
  ]);

  // Drop beta onto the Pinned section separator -> pins beta at top of pinned
  const pinSep = doc.querySelector('.tiles-sep[data-section="pinned"]');
  tilesDiv.dispatchEvent({ type: 'dragstart', target: betaEl, dataTransfer: dt });
  tilesDiv.dispatchEvent({ type: 'dragover', target: pinSep, clientX: 50, clientY: 10, dataTransfer: dt });
  assert.equal(pinSep.classList.contains('drop-over'), true);
  tilesDiv.dispatchEvent({ type: 'drop', target: pinSep, clientX: 50, clientY: 10, dataTransfer: dt });
  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:beta:pinned',
    'TILE:alpha:pinned',
    'SEP:unpinned:Apps',
    'TILE:gamma:unpinned'
  ]);
});

test('Touch long-press drag reorders tiles while scrolling cancels the hold timer', async () => {
  const tiles = [
    { name: 'alpha', title: 'Alpha', kind: 'app', href: '/apps/alpha' },
    { name: 'beta', title: 'Beta', kind: 'app', href: '/apps/beta' }
  ];
  const { doc, pendingTimers } = createHarness({ tiles, captureTimers: true });
  await flushMicrotasks();

  const tilesDiv = doc.getElementById('tiles');
  const alphaEl = doc.querySelector('[data-tile="alpha"]');
  const betaEl = doc.querySelector('[data-tile="beta"]');
  alphaEl._rect = { left: 0, top: 0, width: 256, height: 256, right: 256, bottom: 256 };
  betaEl._rect = { left: 276, top: 0, width: 256, height: 256, right: 532, bottom: 256 };

  // Touch start then move > 8px (scrolling) cancels hold timer
  tilesDiv.dispatchEvent({ type: 'touchstart', target: betaEl, touches: [{ clientX: 300, clientY: 100 }] });
  const scrollTimer = pendingTimers.find((t) => t.ms === 350 && !t.cleared);
  assert.ok(scrollTimer);
  tilesDiv.dispatchEvent({ type: 'touchmove', target: betaEl, touches: [{ clientX: 300, clientY: 120 }] });
  assert.equal(scrollTimer.cleared, true);

  // Touch start and hold 350ms -> drag activates -> move over left half of alpha -> touchend reorders
  tilesDiv.dispatchEvent({ type: 'touchstart', target: betaEl, touches: [{ clientX: 300, clientY: 100 }] });
  const holdTimer = pendingTimers.filter((t) => t.ms === 350 && !t.cleared).pop();
  assert.ok(holdTimer);
  holdTimer.fn();
  assert.equal(tilesDiv.classList.contains('drag-active'), true);

  doc.elementFromPoint = () => alphaEl;
  const moveEv = { type: 'touchmove', target: betaEl, touches: [{ clientX: 40, clientY: 100 }] };
  tilesDiv.dispatchEvent(moveEv);
  assert.equal(moveEv.defaultPrevented, true);
  assert.equal(alphaEl.classList.contains('drop-before'), true);

  tilesDiv.dispatchEvent({ type: 'touchend', target: betaEl });
  assert.deepEqual(renderedTileOrder(doc), ['beta', 'alpha']);
});

test('Open suite respects pinned and custom tile order', async () => {
  const tiles = [
    { name: 'a', title: 'A', kind: 'app', root: '/apps/shell/desks/suite.desk/desk/data/a' },
    { name: 'b', title: 'B', kind: 'app', root: '/apps/shell/desks/suite.desk/desk/data/b' },
    { name: 'c', title: 'C', kind: 'app', root: '/apps/shell/desks/suite.desk/desk/data/c' }
  ];
  const desks = [{ name: 'suite.desk', title: 'My Suite', color: '#222' }];
  const { sandbox, doc } = createHarness({
    tiles,
    desks,
    launcher: { pinned: ['c'], order: ['b', 'a'] }
  });
  await flushMicrotasks();

  sandbox.setTileTab('suite');
  // Click the suite card to open it
  const suiteCard = doc.querySelector('.suite-card');
  assert.ok(suiteCard);
  suiteCard.click();

  assert.deepEqual(renderedStructure(doc), [
    'SEP:pinned:Pinned',
    'TILE:c:pinned',
    'SEP:unpinned:More',
    'TILE:b:unpinned',
    'TILE:a:unpinned'
  ]);
});
