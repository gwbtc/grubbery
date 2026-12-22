import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const appJs = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/app.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/style.css'), 'utf8');
const trinityJs = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/trinity-bar.js'), 'utf8');
const inboxUtilPath = path.join(repoRoot, 'desk/gub/nex/shell/ui/inbox-util.js');
const inboxUtilJs = fs.existsSync(inboxUtilPath) ? fs.readFileSync(inboxUtilPath, 'utf8') : '';
const permitSummaryJs = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/permit-summary.js'), 'utf8');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function todayLocalKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function createHomeHarness(opts = {}) {
  const byId = new Map();
  const midFadeReappends = [];

  class ClassList {
    constructor() { this.set = new Set(); }
    add(...cs) { cs.forEach((c) => { if (c) this.set.add(c); }); }
    remove(...cs) { cs.forEach((c) => this.set.delete(c)); }
    contains(c) { return this.set.has(c); }
    toggle(c, f) { const on = f === undefined ? !this.set.has(c) : !!f; if (on) this.set.add(c); else this.set.delete(c); return on; }
  }
  class Node {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.dataset = {};
      this.attributes = {};
      this.classList = new ClassList();
      this._listeners = {};
      this._text = '';
      this._html = '';
      this.value = '';
      this.draggable = false;
      this.src = '';
      this.href = '';
    }
    get firstChild() { return this.children[0] || null; }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text; }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v || ''); }
    appendChild(c) {
      if (this.id === 'tiles' && c.classList && c.classList.contains('tile-enter') && c._wasMountedInTiles) {
        midFadeReappends.push(c.dataset.tile || '');
      }
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.children.push(c);
      if (this.id === 'tiles') c._wasMountedInTiles = true;
      if (c.id) byId.set(c.id, c);
      return c;
    }
    insertBefore(c, ref) {
      if (!ref) return this.appendChild(c);
      if (this.id === 'tiles' && c.classList && c.classList.contains('tile-enter') && c._wasMountedInTiles) {
        midFadeReappends.push(c.dataset.tile || '');
      }
      if (c.parentNode) c.parentNode.removeChild(c);
      const idx = this.children.indexOf(ref);
      c.parentNode = this;
      if (idx < 0) this.children.push(c);
      else this.children.splice(idx, 0, c);
      if (this.id === 'tiles') c._wasMountedInTiles = true;
      if (c.id) byId.set(c.id, c);
      return c;
    }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; }
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
    removeEventListener(ev, fn) {
      if (!this._listeners[ev]) return;
      this._listeners[ev] = this._listeners[ev].filter((f) => f !== fn);
    }
    dispatch(ev, evt) { for (const fn of (this._listeners[ev] || []).slice()) fn.call(this, evt || { target: this }); }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (sel.startsWith('.') && c.classList.contains(sel.slice(1))) out.push(c);
          else if (sel === c.tagName) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const root = new Node('body');
  const docEl = new Node('html');
  const reg = (id, tag = 'div', parent = root) => {
    const n = new Node(tag);
    n.id = id;
    parent.appendChild(n);
    byId.set(id, n);
    return n;
  };

  const tilesDiv = reg('tiles');
  reg('loading-tile', 'div', tilesDiv);
  const pinnedEmpty = reg('pinned-empty');
  pinnedEmpty.style.display = 'none';
  const bentoSec = reg('bento-section');
  bentoSec.classList.add('is-hidden');
  reg('bento-grid', 'div', bentoSec);
  reg('bento-subtitle', 'span', bentoSec);
  reg('bento-toggle', 'button', bentoSec);
  const cmdBar = reg('cmd-bar');
  reg('cmd-input', 'input', cmdBar);
  reg('cmd-clear', 'button', cmdBar);
  reg('cmd-ask', 'button', cmdBar);
  const cmdResults = reg('cmd-results', 'div', cmdBar);
  cmdResults.style.display = 'none';
  reg('cmd-live', 'div', cmdBar);
  ['f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick', 'f-image', 'f-kind', 'edit-json', 'peer-ship', 'src-name', 'src-code'].forEach((id) => reg(id, 'input'));
  ['bell-btn', 'bell-badge', 'bell-panel', 'bell-notes', 'edit-backdrop', 'edit-raw', 'edit-edit', 'edit-close', 'edit-save', 'get-backdrop', 'get-panel', 'get-title', 'profile-backdrop', 'ask-view', 'helper-body'].forEach((id) => reg(id));
  const trinityEl = reg('trinity-bar');
  trinityEl.setData = () => {};

  const storage = new Map(Object.entries(opts.storage || {}));
  const fetchCounts = Object.create(null);
  const intervals = [];

  const document = {
    body: root,
    documentElement: docEl,
    hidden: false,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new Node(tag),
    createElementNS: (_ns, tag) => new Node(tag),
    createTextNode: (t) => { const n = new Node('#text'); n._text = String(t); return n; },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  const sandbox = {
    document,
    window: {
      document,
      innerWidth: 1200,
      innerHeight: 800,
      open: () => ({}),
      addEventListener: () => {},
      requestIdleCallback: (fn) => setTimeout(fn, 0).unref(),
      location: { hash: '', pathname: '/apps/grubbery', search: '' },
      history: { replaceState: () => {} }
    },
    location: { hash: '', pathname: '/apps/grubbery', search: '' },
    history: { replaceState: () => {} },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    fetch: (url, init) => {
      fetchCounts[url] = (fetchCounts[url] || 0) + 1;
      if (opts.onFetch) {
        const custom = opts.onFetch(url, init);
        if (custom) return custom;
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
    clearTimeout,
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: () => {},
    Promise, Date: opts.Date || Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(permitSummaryJs, sandbox, { filename: 'permit-summary.js' });
  sandbox.window.grubberyPermitSummary = sandbox.grubberyPermitSummary;
  if (inboxUtilJs) vm.runInContext(inboxUtilJs, sandbox, { filename: 'inbox-util.js' });
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });
  return { sandbox, byId, docEl, storage, fetchCounts, midFadeReappends, intervals };
}

test('homeCacheUtil sanitizes tiles/widgets/prefs, blocks __proto__, enforces date boundary, and drops ungranted widgets', () => {
  const h = createHomeHarness();
  const util = h.sandbox.homeCacheUtil;
  const now = Date.now();
  const today = util.localDateKey(new Date(now));

  const encoded = util.encodeSnapshot(
    { pinned: ['calendar', 'lattice'], order: ['calendar'], 'bento-collapsed': false, theme: 'dark', 'assistant-name': 'Helper' },
    [
      { name: 'calendar', title: 'Calendar', href: '/apps/calendar', color: '#2b6cb0', widget: 'https://evil.com/w.json' },
      { name: 'bad', title: 'XSS', href: 'javascript:alert(1)', image: 'javascript:alert(1)' },
      { name: 'jailed', title: 'Jailed', href: '/apps/jailed', root: '/apps/jailed' },
      { name: '__proto__', title: 'Proto', href: '/apps/proto' }
    ],
    {
      calendar: { highlight: { title: 'Design Review', meta: '10:00 AM', href: '/apps/calendar' }, badge: { text: '2', tone: 'accent' }, items: ['bad-primitive', { title: 'Sync' }] },
      badWidget: 'not-an-object',
      jailed: { stat: 'secret', badge: { text: '5', tone: 'accent' } },
      __proto__: { stat: 'polluted' }
    },
    now,
    today,
    { '/apps/jailed': true }
  );

  // Same-day read sanitizes widgets via sanitizeWidgetData, blocks __proto__, and excludes jailed widgets
  const snapSameDay = util.readSnapshot(encoded, now + 1000, today);
  assert.ok(snapSameDay);
  assert.equal(snapSameDay.tiles.length, 3, '__proto__ tile dropped');
  assert.equal(snapSameDay.tiles[0].widget, '', 'cross-origin widget URL stripped');
  assert.equal(snapSameDay.tiles[1].href, '', 'javascript: href stripped');
  assert.equal(snapSameDay.tiles[1].image, '', 'javascript: image stripped');
  assert.deepEqual(Array.from(snapSameDay.prefs.pinned), ['calendar', 'lattice']);
  assert.equal(snapSameDay.widgets.calendar.highlight.title, 'Design Review');
  assert.equal(snapSameDay.widgets.calendar.items.length, 1, 'non-object widget items stripped by sanitizeWidgetData');
  assert.equal(snapSameDay.widgets.badWidget, undefined, 'non-object widget payload rejected by sanitizeWidgetData');
  assert.equal(snapSameDay.widgets.jailed, undefined, 'ungranted app widget never persisted or restored');
  assert.equal(Object.getPrototypeOf(snapSameDay.widgets), null, 'widgets map has null prototype (L5)');
  assert.deepEqual(Array.from(snapSameDay.needsGrant), ['/apps/jailed']);

  // Next-day read keeps tiles/prefs but drops yesterday's widgets
  const snapNextDay = util.readSnapshot(encoded, now + 3600000, '2099-01-01');
  assert.ok(snapNextDay);
  assert.equal(snapNextDay.tiles.length, 3);
  assert.deepEqual(Object.keys(snapNextDay.widgets), [], 'yesterday widgets dropped on new day');

  // Expired (>7d), future (>+60s), wrong version, and malformed JSON return null
  assert.equal(util.readSnapshot(encoded, now + 8 * 24 * 60 * 60 * 1000, today), null);
  assert.equal(util.readSnapshot(encoded, now - 120000, today), null);
  assert.equal(util.readSnapshot('not-json', now, today), null);
  assert.equal(util.readSnapshot(JSON.stringify({ v: 99, ts: now, tiles: [{ name: 'a' }] }), now, today), null);
});

test('Hydration paints apps & Calendar at 0ms with fade-in, updates tile badge chips (B1), avoids mid-fade restarts (B3), and updates cache', async () => {
  const now = Date.now();
  const today = todayLocalKey(now);
  const cachedTiles = [
    { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', color: '#2b6cb0', href: '/apps/calendar' },
    { name: 'foo', title: 'Foo', info: 'App', kind: 'app', color: '#5b46c4', href: '/apps/foo', widget: '/apps/foo/widget.json' }
  ];
  const cachedSnap = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['calendar', 'foo'], theme: 'dark' },
    tiles: cachedTiles,
    needsGrant: [],
    widgets: {
      calendar: { highlight: { eyebrow: 'UP NEXT', title: 'Standup', meta: '10:00 AM', href: '/apps/calendar' }, items: [] },
      foo: { stat: '3 items', badge: { text: '3', tone: 'accent' } }
    }
  });

  let releaseTiles;
  const tilesGate = new Promise((r) => { releaseTiles = r; });

  const h = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': cachedSnap },
    onFetch: (url) => {
      if (url === '/grubbery/tiles/tiles.json') return tilesGate;
      if (url === '/apps/grubbery/launcher.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['calendar', 'foo'], theme: 'dark' }) });
      }
      if (url === '/apps/foo/widget.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: '9 items', badge: { text: '9', tone: 'accent' } }) });
      }
      if (typeof url === 'string' && url.startsWith('/apps/calendar/window.json?')) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ rows: [] }) });
      }
      if (url === '/apps/grubbery/asks.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      }
      return null;
    }
  });

  // Synchronously hydrated BEFORE slow tiles.json resolves
  const tilesDiv = h.byId.get('tiles');
  const bentoSec = h.byId.get('bento-section');
  assert.equal(h.docEl.getAttribute('data-theme'), 'dark', 'theme hydrated immediately from snapshot');
  assert.equal(tilesDiv.children.length, 2, 'pinned tiles painted at 0ms');
  assert.equal(tilesDiv.children[0].classList.contains('tile-enter'), true);
  assert.equal(tilesDiv.children[1].classList.contains('tile-enter'), true);
  assert.equal(tilesDiv.children[1].style.animationDelay, '24ms');
  assert.equal(tilesDiv.children[1].querySelector('.tile-chip').textContent, '3', 'cached badge chip rendered at 0ms');
  assert.equal(bentoSec.classList.contains('is-hidden'), false);
  assert.equal(bentoSec.classList.contains('home-fade-in'), true);

  // Calendar window.json started in parallel BEFORE tiles.json resolves
  const calFetchesBefore = Object.keys(h.fetchCounts).filter((u) => u.startsWith('/apps/calendar/window.json?')).reduce((a, u) => a + h.fetchCounts[u], 0);
  assert.equal(calFetchesBefore, 1, 'Calendar fetched in parallel at 0ms');

  // Let live widget (badge 3 -> 9) and calendar resolve while calendar tile is STILL mid-fade!
  const calNodeBefore = tilesDiv.children[0];
  await wait(25);

  // B1: Foo tile rebuilt with live badge "9", WITHOUT re-arming tile-enter (entered tracked by name!)
  assert.equal(tilesDiv.children[1].querySelector('.tile-chip').textContent, '9', 'live widget badge updated from 3 to 9 (B1)');
  assert.equal(tilesDiv.children[1].classList.contains('tile-enter'), false, 'rebuilt tile does NOT re-fade (B3)');

  // B3: Calendar tile stayed untouched in place (zero mid-fade detach/re-append!)
  assert.equal(tilesDiv.children[0], calNodeBefore, 'unchanged tile DOM node preserved in place');
  assert.deepEqual(h.midFadeReappends, [], 'no mid-fade node re-appended during early repaints (B3)');

  // Live widget change persisted to localStorage cache
  const savedAfterWidget = JSON.parse(h.storage.get('grubbery-home-cache-v1'));
  assert.equal(savedAfterWidget.widgets.foo.badge.text, '9', 'updated widget persisted to cache');

  // Resolve tiles.json with identical tiles -> calendar still preserved, no duplicate calendar fetch, animationend cleans up
  tilesDiv.children[0].dispatch('animationend', { target: tilesDiv.children[0] });
  assert.equal(tilesDiv.children[0].classList.contains('tile-enter'), false);
  releaseTiles({ ok: true, status: 200, json: () => Promise.resolve(cachedTiles) });
  await wait(25);
  assert.equal(tilesDiv.children[0], calNodeBefore);
  assert.equal(tilesDiv.children[0].classList.contains('tile-enter'), false);
  const calFetchesAfter = Object.keys(h.fetchCounts).filter((u) => u.startsWith('/apps/calendar/window.json?')).reduce((a, u) => a + h.fetchCounts[u], 0);
  assert.equal(calFetchesAfter, 1, 'Calendar window.json deduped across hydrate->revalidate');

  // Empty live tile list clears localStorage cache cleanly
  vm.runInContext('renderTiles([]);', h.sandbox);
  assert.equal(h.storage.has('grubbery-home-cache-v1'), false, 'empty tile list removes cached snapshot');
});

test('B1 cold load updates tile badge chip when widget arrives after initial tile paint', async () => {
  let releaseWidget;
  const widgetGate = new Promise((r) => { releaseWidget = r; });

  const h = createHomeHarness({
    onFetch: (url) => {
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo'] }) });
      if (url === '/grubbery/tiles/tiles.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ name: 'foo', title: 'Foo', kind: 'app', color: '#333', href: '/apps/foo', widget: '/apps/foo/widget.json' }]) });
      }
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url === '/apps/foo/widget.json') return widgetGate;
      return null;
    }
  });

  await wait(20);
  assert.equal(h.byId.get('tiles').children[0].querySelector('.tile-chip'), null);
  releaseWidget({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'ok', badge: { text: '7', tone: 'accent' } }) });
  await wait(20);
  assert.equal(h.byId.get('tiles').children[0].querySelector('.tile-chip').textContent, '7', 'cold-load badge chip appears when widget resolves (B1)');
  assert.equal(h.byId.get('tiles').children[0].classList.contains('tile-enter'), false, 'badge rebuild does not re-fade tile (B3)');
});

test('B2 renderBento updates inbox app icons when tiles arrive and updates relative timestamps on 60s poll', async () => {
  let fakeNow = 1797700000000;
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fakeNow])); }
    static now() { return fakeNow; }
  }

  let releaseTiles;
  const tilesGate = new Promise((r) => { releaseTiles = r; });

  const h = createHomeHarness({
    Date: FakeDate,
    onFetch: (url) => {
      if (url === '/grubbery/tiles/tiles.json') return tilesGate;
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: [] }) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url.includes('inbox.inbox')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve([{ id: 'n1', app: 'foo', created_ms: 1797700000000, mack: null, metadata: { title: 'New message', body: 'hello' } }])
        });
      }
      return null;
    }
  });

  await wait(20);
  // Before tiles.json arrives: inbox row renders generic icon with "now"
  assert.equal(h.byId.get('bento-grid').querySelector('img'), null);
  assert.match(h.byId.get('bento-grid').textContent, /now/);

  // After tiles.json arrives: inbox row icon updates to Foo's real app icon & color (B2)
  releaseTiles({
    ok: true,
    status: 200,
    json: () => Promise.resolve([{ name: 'foo', title: 'Foo', kind: 'app', color: '#ff0000', image: '/apps/foo/icon.png', href: '/apps/foo' }])
  });
  await wait(20);
  const iconImg = h.byId.get('bento-grid').querySelector('img');
  assert.ok(iconImg, 'inbox row icon updates once tiles arrive (B2)');
  assert.equal(iconImg.src, '/apps/foo/icon.png');

  // 2 hours later, 60s poll updates relative timestamp from "now" to "2h" (B2)
  fakeNow += 2 * 60 * 60 * 1000;
  vm.runInContext('bellFetch();', h.sandbox);
  await wait(20);
  assert.match(h.byId.get('bento-grid').textContent, /2h/, 'relative time updates on poll (B2)');
});

test('M1 & L1: pin actions before launcher.json replay onto live server prefs without lost updates, and failed POST rollback updates cache', async () => {
  const now = Date.now();
  const today = todayLocalKey(now);
  const tiles = [
    { name: 'a', title: 'A', kind: 'app', href: '/apps/a' },
    { name: 'b', title: 'B', kind: 'app', href: '/apps/b' },
    { name: 'c', title: 'C', kind: 'app', href: '/apps/c' }
  ];
  const cachedSnap = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['a', 'b'] },
    tiles,
    needsGrant: [],
    widgets: {}
  });

  let releasePrefs;
  const prefsGate = new Promise((r) => { releasePrefs = r; });
  const postedBodies = [];
  let failNextPost = false;

  const h = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': cachedSnap },
    onFetch: (url, init) => {
      if (url === '/apps/grubbery/launcher.json') return prefsGate;
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(tiles) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url === '/grubbery/tiles/launcher' && init && init.method === 'POST') {
        postedBodies.push(JSON.parse(init.body));
        if (failNextPost) {
          failNextPost = false;
          return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
        }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      }
      return null;
    }
  });

  // Before launcher.json resolves, tiles are not draggable and unpinning 'b' is queued (no premature POST)
  assert.equal(h.byId.get('tiles').children[0].draggable, false, 'drag disabled while prefs are from cache');
  vm.runInContext(`setPinTile('b', false);`, h.sandbox);
  assert.equal(postedBodies.length, 0, 'no POST sent before live launcher.json lands (M1)');

  // Live launcher.json arrives with server-side pin 'c' -> unpin 'b' replays onto ['a','b','c'] -> ['a','c']!
  releasePrefs({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['a', 'b', 'c'] }) });
  await wait(25);
  assert.equal(postedBodies.length, 1);
  assert.deepEqual(postedBodies[0].pinned, ['a', 'c'], 'server pin c preserved when replaying unpin b (M1)');
  assert.deepEqual(Array.from(vm.runInContext('getPinned()', h.sandbox)), ['a', 'c']);
  assert.equal(h.byId.get('tiles').children[0].draggable, true, 'drag enabled once live prefs arrive');

  // savePrefs saves updated pins to localStorage cache
  const afterSave = JSON.parse(h.storage.get('grubbery-home-cache-v1'));
  assert.deepEqual(afterSave.prefs.pinned, ['a', 'c']);

  // L1: Failed POST rolls back both in-memory prefs AND localStorage cache
  failNextPost = true;
  vm.runInContext(`setPinTile('b', true);`, h.sandbox);
  await wait(25);
  assert.deepEqual(Array.from(vm.runInContext('getPinned()', h.sandbox)), ['a', 'c']);
  const afterRollback = JSON.parse(h.storage.get('grubbery-home-cache-v1'));
  assert.deepEqual(afterRollback.prefs.pinned, ['a', 'c'], 'failed POST rollback updates cached prefs (L1)');
});

test('M2: ungranted app widgets are never fetched, cached, or flashed on cold load or hydrated reload', async () => {
  let releaseAsks;
  const asksGate = new Promise((r) => { releaseAsks = r; });
  const fooTile = { name: 'foo', title: 'Foo', kind: 'app', color: '#5b46c4', href: '/apps/foo', root: '/apps/foo', widget: '/apps/foo/widget.json' };
  const pendingAsk = [{ app: '/apps/foo', poke: [{ road: '/sys/eyre/main.server-state', why: 'Serve UI' }], peek: [], make: [], groups: [], names: [] }];

  // 1. Cold load where asks are slower than tiles.json
  const h1 = createHomeHarness({
    onFetch: (url) => {
      if (url === '/apps/grubbery/asks.json') return asksGate;
      if (url === '/apps/grubbery/approved.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([fooTile]) });
      if (url === '/apps/foo/widget.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'secret', badge: { text: '5', tone: 'accent' } }) });
      return null;
    }
  });

  await wait(20);
  // Pinned tile already painted without blocking on asks, AND zero widget fetch for root tile while asks pending!
  assert.equal(h1.byId.get('tiles').children.length, 1);
  assert.equal(h1.fetchCounts['/apps/foo/widget.json'] || 0, 0, 'root widget deferred while asks pending (M2)');

  releaseAsks({ ok: true, status: 200, json: () => Promise.resolve(pendingAsk) });
  await wait(25);
  assert.equal(h1.fetchCounts['/apps/foo/widget.json'] || 0, 0, 'ungranted app widget never fetched after asks resolve (M2)');
  const savedSnap = JSON.parse(h1.storage.get('grubbery-home-cache-v1'));
  assert.deepEqual(Object.keys(savedSnap.widgets), [], 'ungranted widget never persisted');
  assert.deepEqual(savedSnap.needsGrant, ['/apps/foo'], 'needsGrant persisted for next hydrate');
  assert.equal(h1.byId.get('tiles').children[0].classList.contains('tile-enter'), false, 'grant rebuild does not re-fade tile (B3)');

  // 2. Hydrated reload with persisted snapshot: still 0 widget fetches and 0 flash!
  const h2 = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': h1.storage.get('grubbery-home-cache-v1') },
    onFetch: (url) => {
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(pendingAsk) });
      if (url === '/apps/grubbery/approved.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([fooTile]) });
      if (url === '/apps/foo/widget.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'secret' }) });
      return null;
    }
  });
  await wait(25);
  assert.equal(h2.fetchCounts['/apps/foo/widget.json'] || 0, 0, 'hydrated reload skips ungranted widget fetch (M2)');
  assert.equal(h2.byId.get('tiles').children[0].querySelector('.tile-chip'), null);
});

test('L7 & L8: failed hydrate calendar fetch retries on tiles.json, overnight widgetDateKey is not stamped as today, and non-array tiles.json is rejected', async () => {
  const now = Date.now();
  const today = todayLocalKey(now);
  const calTile = { name: 'calendar', title: 'Calendar', kind: 'app', color: '#2b6cb0', href: '/apps/calendar' };
  const cachedSnap = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['calendar'] },
    tiles: [calTile],
    needsGrant: [],
    widgets: {}
  });

  let releaseTiles;
  const tilesGate = new Promise((r) => { releaseTiles = r; });
  let failFirstCal = true;

  const h = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': cachedSnap },
    onFetch: (url) => {
      if (url === '/grubbery/tiles/tiles.json') return tilesGate;
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['calendar'] }) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (typeof url === 'string' && url.startsWith('/apps/calendar/window.json?')) {
        if (failFirstCal) {
          failFirstCal = false;
          return Promise.resolve({ ok: false, status: 502, json: () => Promise.resolve({}) });
        }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ rows: [] }) });
      }
      return null;
    }
  });

  await wait(20);
  // First calendar fetch failed (502) -> dedupe entry cleared so resolving tiles.json retries immediately!
  releaseTiles({ ok: true, status: 200, json: () => Promise.resolve([calTile]) });
  await wait(25);
  const calCount = Object.keys(h.fetchCounts).filter((u) => u.startsWith('/apps/calendar/window.json?')).reduce((a, u) => a + h.fetchCounts[u], 0);
  assert.equal(calCount, 2, 'failed hydrate calendar fetch is not suppressed by 5s dedupe (L7)');

  // L8: Overnight hidden tab (widgetDateKey is yesterday) must NOT stamp yesterday's widgets as today
  vm.runInContext(`widgetDateKey = '2020-01-01'; saveHomeCache();`, h.sandbox);
  const savedOvernight = JSON.parse(h.storage.get('grubbery-home-cache-v1'));
  assert.deepEqual(savedOvernight.widgets, {}, 'yesterday widgets omitted instead of re-stamped with today (L8)');

  // Non-array tiles.json response is rejected rather than corrupting allTiles
  const hBad = createHomeHarness({
    onFetch: (url) => {
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ error: 'bad' }) });
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      return null;
    }
  });
  await wait(25);
  assert.equal(vm.runInContext('tilesState', hBad.sandbox), 'failed');
  assert.equal(vm.runInContext('allTiles.length', hBad.sandbox), 0);
});

test('Trinity bar seeds tiles (without stale prefs) from Home cache before live tiles.json resolves', async () => {
  const now = Date.now();
  const cachedSnap = JSON.stringify({
    v: 1,
    ts: now,
    date: todayLocalKey(now),
    prefs: { pinned: ['stale-pin'] },
    tiles: [{ name: 'lattice', title: 'Lattice', kind: 'app', href: '/apps/lattice' }],
    widgets: {}
  });

  let releaseLive;
  const liveGate = new Promise((r) => { releaseLive = r; });

  const storage = new Map([['grubbery-home-cache-v1', cachedSnap]]);
  const defined = {};
  class HTMLElement {
    constructor() {
      this._attrs = {};
      this.shadowRoot = null;
    }
    attachShadow() {
      this.shadowRoot = { innerHTML: '', appendChild() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
      return this.shadowRoot;
    }
    getAttribute(k) { return this._attrs[k] ?? null; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k); }
    setAttribute(k, v) { this._attrs[k] = String(v); }
    dispatchEvent() {}
  }

  const sandbox = {
    window: null,
    HTMLElement,
    customElements: {
      define: (name, cls) => { defined[name] = cls; },
      get: (name) => defined[name]
    },
    document: {
      documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
      createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, addEventListener() {} }),
      addEventListener() {},
      querySelector: () => null
    },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem() {} },
    location: { pathname: '/apps/lattice', hash: '' },
    fetch: (url) => {
      if (url === '/grubbery/tiles/tiles.json') return liveGate;
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Promise, Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, isFinite
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(trinityJs, sandbox, { filename: 'trinity-bar.js' });

  const Topbar = defined['grubbery-topbar'];
  assert.ok(Topbar);
  const el = new Topbar();
  el._renderAll = () => {};
  const refreshPromise = el.refresh();

  // Immediately before live tiles.json resolves: tiles are seeded, _confirmedPinned is NOT polluted by stale cached prefs (M1)!
  assert.equal(el._state.tiles.length, 1, 'Trinity bar seeded tiles immediately from Home cache');
  assert.equal(el._state.tiles[0].name, 'lattice');
  assert.deepEqual(Array.from(el._confirmedPinned || []), [], 'Trinity seed must NOT write stale cached prefs into _confirmedPinned (M1)');

  releaseLive({ ok: true, status: 200, json: () => Promise.resolve([{ name: 'lattice', title: 'Lattice' }, { name: 'calendar', title: 'Calendar' }]) });
  await refreshPromise;
  assert.equal(el._state.tiles.length, 2, 'live tiles.json updates Trinity bar cleanly');
});

test('N1, N2, N3 & mutation-gap coverage: grant drift (p9/p15), HTTP 500 calendar clear, constructor/prototype tiles, togglePinTile delta, launcher failure, and widgetDateKey', async () => {
  const now = Date.now();
  const today = todayLocalKey(now);
  const fooTile = { name: 'foo', title: 'Foo', kind: 'app', color: '#5b46c4', href: '/apps/foo', root: '/apps/foo', widget: '/apps/foo/widget.json' };
  const barTile = { name: 'bar', title: 'Bar', kind: 'app', color: '#2b6cb0', href: '/apps/bar', root: '/apps/bar', widget: '/apps/bar/widget.json' };
  const fooAsk = [{ app: '/apps/foo', poke: [{ road: '/sys/eyre/main.server-state', why: 'Serve UI' }], peek: [], make: [], groups: [], names: [] }];
  const barAsk = [{ app: '/apps/bar', poke: [{ road: '/sys/eyre/main.server-state', why: 'Serve UI' }], peek: [], make: [], groups: [], names: [] }];

  // 1. N1 forward drift (p15): snapshot had needsGrant: [] & foo widget cached, now foo & new bar are ungranted
  let releaseAsksF;
  const asksGateF = new Promise((r) => { releaseAsksF = r; });
  const snapF = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['foo', 'bar'] },
    tiles: [fooTile],
    needsGrant: [],
    widgets: { foo: { stat: 'old-cached', badge: { text: '2', tone: 'accent' } } }
  });
  const hF = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': snapF },
    onFetch: (url) => {
      if (url === '/apps/grubbery/asks.json') return asksGateF;
      if (url === '/apps/grubbery/approved.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo', 'bar'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([fooTile, barTile]) });
      if (url === '/apps/foo/widget.json' || url === '/apps/bar/widget.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'secret', badge: { text: '5', tone: 'accent' } }) });
      }
      return null;
    }
  });
  await wait(20);
  // Neither foo nor newly installed bar fetched their widget while asks were pending
  assert.equal(hF.fetchCounts['/apps/foo/widget.json'] || 0, 0, 'foo root widget deferred while asks pending (N1)');
  assert.equal(hF.fetchCounts['/apps/bar/widget.json'] || 0, 0, 'new bar root widget deferred while asks pending (N1)');
  releaseAsksF({ ok: true, status: 200, json: () => Promise.resolve(fooAsk.concat(barAsk)) });
  await wait(25);
  assert.equal(hF.fetchCounts['/apps/foo/widget.json'] || 0, 0, 'newly ungranted foo never fetched');
  assert.equal(hF.fetchCounts['/apps/bar/widget.json'] || 0, 0, 'new ungranted bar never fetched');
  assert.equal(vm.runInContext(`widgetData['foo']`, hF.sandbox), undefined, 'asks handler prunes stale cached foo widget');
  const savedF = JSON.parse(hF.storage.get('grubbery-home-cache-v1'));
  assert.equal(savedF.widgets.foo, undefined, 'pruned foo widget removed from cache');

  // 2. N1 backward drift (p9): snapshot had needsGrant: ['/apps/foo'], now foo is granted (asks slower than tiles.json)
  let releaseAsksB;
  const asksGateB = new Promise((r) => { releaseAsksB = r; });
  const snapB = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['foo'] },
    tiles: [fooTile],
    needsGrant: ['/apps/foo'],
    widgets: {}
  });
  const hB = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': snapB },
    onFetch: (url) => {
      if (url === '/apps/grubbery/asks.json') return asksGateB;
      if (url === '/apps/grubbery/approved.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([fooTile]) });
      if (url === '/apps/foo/widget.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'live', badge: { text: '5', tone: 'accent' } }) });
      return null;
    }
  });
  await wait(20);
  assert.equal(hB.fetchCounts['/apps/foo/widget.json'] || 0, 0);
  releaseAsksB({ ok: true, status: 200, json: () => Promise.resolve([]) });
  await wait(25);
  assert.equal(hB.fetchCounts['/apps/foo/widget.json'], 1, 'newly granted foo fetches widget as soon as asks land (N1)');
  assert.equal(hB.byId.get('tiles').children[0].querySelector('.tile-chip').textContent, '5');

  // 3. N2: Calendar HTTP 500 clears stale cached calendar card & removes from cache; network error clears dedupe
  const calTile = { name: 'calendar', title: 'Calendar', kind: 'app', color: '#2b6cb0', href: '/apps/calendar' };
  const snapCal = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['calendar'] },
    tiles: [calTile],
    needsGrant: [],
    widgets: { calendar: { highlight: { eyebrow: 'UP NEXT', title: 'Old Meeting', meta: '9:00 AM', href: '/apps/calendar' }, items: [] } }
  });
  const hCal500 = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': snapCal },
    onFetch: (url) => {
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['calendar'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([calTile]) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (typeof url === 'string' && url.startsWith('/apps/calendar/window.json?')) {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      }
      return null;
    }
  });
  await wait(25);
  assert.equal(hCal500.byId.get('bento-section').classList.contains('is-hidden'), true, 'HTTP 500 clears stale cached calendar card (N2)');
  assert.equal(JSON.parse(hCal500.storage.get('grubbery-home-cache-v1')).widgets.calendar, undefined, 'HTTP 500 removes stale calendar from cache (N2)');

  // 4. N3: Valid @tas desk tiles named constructor and prototype survive renderTiles & homeCacheUtil
  const hNames = createHomeHarness();
  await wait(15);
  vm.runInContext(`
    prefs = { pinned: ['constructor', 'prototype'] };
    renderTiles([
      { name: 'constructor', title: 'Constructor', kind: 'app', href: '/apps/constructor' },
      { name: 'prototype', title: 'Prototype', kind: 'app', href: '/apps/prototype' }
    ]);
  `, hNames.sandbox);
  assert.equal(hNames.byId.get('tiles').children.length, 2, 'constructor and prototype tiles render cleanly (N3)');
  assert.equal(Object.getPrototypeOf(vm.runInContext('tileData', hNames.sandbox)), null);
  assert.equal(Object.getPrototypeOf(vm.runInContext('widgetData', hNames.sandbox)), null);

  // 5. M1 togglePinTile delta before launcher.json & launcher.json 500 clearing prefsFromCache
  let releasePrefsT;
  const prefsGateT = new Promise((r) => { releasePrefsT = r; });
  const postedT = [];
  const snapT = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: { pinned: ['a', 'b'] },
    tiles: [
      { name: 'a', title: 'A', kind: 'app', href: '/apps/a' },
      { name: 'b', title: 'B', kind: 'app', href: '/apps/b' },
      { name: 'c', title: 'C', kind: 'app', href: '/apps/c' }
    ],
    needsGrant: [],
    widgets: {}
  });
  const hT = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': snapT },
    onFetch: (url, init) => {
      if (url === '/apps/grubbery/launcher.json') return prefsGateT;
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ name: 'a', title: 'A', href: '/apps/a' }, { name: 'b', title: 'B', href: '/apps/b' }, { name: 'c', title: 'C', href: '/apps/c' }]) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url === '/grubbery/tiles/launcher' && init && init.method === 'POST') {
        postedT.push(JSON.parse(init.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      }
      return null;
    }
  });
  vm.runInContext(`togglePinTile('b');`, hT.sandbox);
  assert.equal(postedT.length, 0, 'togglePinTile holds POST while prefsFromCache');
  releasePrefsT({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['a', 'b', 'c'] }) });
  await wait(25);
  assert.deepEqual(postedT[0].pinned, ['a', 'c'], 'togglePinTile delta replays onto live server pins');

  // launcher.json 500 clears prefsFromCache so subsequent pref saves still POST
  const postedFail = [];
  const hFail = createHomeHarness({
    storage: { 'grubbery-home-cache-v1': snapT },
    onFetch: (url, init) => {
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ name: 'a', title: 'A', href: '/apps/a' }, { name: 'b', title: 'B', href: '/apps/b' }]) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url === '/grubbery/tiles/launcher' && init && init.method === 'POST') {
        postedFail.push(JSON.parse(init.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      }
      return null;
    }
  });
  await wait(25);
  assert.equal(vm.runInContext('prefsFromCache', hFail.sandbox), false, 'launcher.json 500 clears prefsFromCache');
  vm.runInContext(`setPinTile('b', false);`, hFail.sandbox);
  await wait(15);
  assert.equal(postedFail.length, 1, 'later pref save works after launcher.json failure');

  // 6. readSnapshot directly drops tampered ungranted widget even when encodeSnapshot did not filter it,
  //    and cold-load widget fetch sets widgetDateKey so widget is persisted to localStorage
  const rawTampered = JSON.stringify({
    v: 1,
    ts: now,
    date: today,
    prefs: {},
    tiles: [fooTile],
    needsGrant: ['/apps/foo'],
    widgets: { foo: { stat: 'tampered-secret' } }
  });
  const readTampered = hNames.sandbox.homeCacheUtil.readSnapshot(rawTampered, now, today);
  assert.equal(readTampered.widgets.foo, undefined, 'readSnapshot drops ungranted widget independently of encodeSnapshot');

  const hColdW = createHomeHarness({
    onFetch: (url) => {
      if (url === '/apps/grubbery/launcher.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pinned: ['foo'] }) });
      if (url === '/grubbery/tiles/tiles.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([fooTile]) });
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      if (url === '/apps/foo/widget.json') return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ stat: 'fresh-cold', badge: { text: '4', tone: 'accent' } }) });
      return null;
    }
  });
  await wait(30);
  const coldSaved = JSON.parse(hColdW.storage.get('grubbery-home-cache-v1'));
  assert.equal(coldSaved.widgets.foo.stat, 'fresh-cold', 'cold-load widget sets widgetDateKey and persists to cache (L8)');

  // 7. armFadeOnce ignores bubbled child animationend and removes listener cleanly on target animationend
  const dummyEl = hNames.byId.get('pinned-empty');
  vm.runInContext(`armFadeOnce(document.getElementById('pinned-empty'), 'home-fade-in', 0);`, hNames.sandbox);
  assert.equal(dummyEl.classList.contains('home-fade-in'), true);
  dummyEl.dispatch('animationend', { target: {} });
  assert.equal(dummyEl.classList.contains('home-fade-in'), true, 'bubbled child animationend ignored');
  dummyEl.dispatch('animationend', { target: dummyEl });
  assert.equal(dummyEl.classList.contains('home-fade-in'), false, 'target animationend cleans up class');
  assert.equal((dummyEl._listeners.animationend || []).length, 0, 'animationend listener removed after cleanup');
});

test('CSS defines smooth fade-in keyframes and disables tile/bento/loading animations under reduced motion', () => {
  assert.match(styleCss, /@keyframes homeFadeIn\b/);
  assert.match(styleCss, /\.tile\.tile-enter\s*\{[^}]*homeFadeIn/);
  assert.match(styleCss, /\.home-fade-in\s*\{[^}]*homeFadeIn/);
  assert.match(styleCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.tile\.tile-enter[\s\S]*?\.home-fade-in[\s\S]*?#loading-tile\s*\{\s*animation:\s*none;\s*\}/);
});
