import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL_UI = path.join(ROOT, 'desk/gub/nex/shell/ui');
const IU = fs.existsSync(path.join(SHELL_UI, 'inbox-util.js')) ? (await import(path.join(SHELL_UI, 'inbox-util.js'))).default : undefined;

const homeHtml = fs.readFileSync(path.join(SHELL_UI, 'home.html'), 'utf8');
const appJs = fs.readFileSync(path.join(SHELL_UI, 'app.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(SHELL_UI, 'style.css'), 'utf8');

// Minimal DOM stub sufficient to execute app.js and inspect rendered tiles,
// tab visibility, section banners, and modal fields.
function makeDom() {
  class ClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...cs) { cs.forEach((c) => { if (c) this.set.add(c); }); }
    remove(...cs) { cs.forEach((c) => this.set.delete(c)); }
    toggle(c, force) {
      if (force === undefined) {
        if (this.set.has(c)) { this.set.delete(c); return false; }
        this.set.add(c); return true;
      }
      if (force) this.set.add(c); else this.set.delete(c);
      return !!force;
    }
    contains(c) { return this.set.has(c); }
    toString() { return Array.from(this.set).join(' '); }
  }

  class Node {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.dataset = {};
      this.style = {};
      this.classList = new ClassList(this);
      this._text = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
    }
    get className() { return this.classList.toString(); }
    set className(v) {
      this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }
    get firstChild() { return this.children[0] || null; }
    get textContent() {
      if (!this.children.length) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = v == null ? '' : String(v);
    }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v || ''); }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      const i = this.children.indexOf(ref);
      if (i < 0) this.children.push(child); else this.children.splice(i, 0, child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    addEventListener(ev, fn) {
      this._listeners = this._listeners || {};
      (this._listeners[ev] = this._listeners[ev] || []).push(fn);
    }
    dispatch(ev, evt) {
      const list = (this._listeners && this._listeners[ev]) || [];
      for (const fn of list) fn.call(this, evt || {});
    }
    focus() {}
    blur() {}
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel === '.tile' && cur.classList.contains('tile')) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (matches(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  function matches(node, sel) {
    if (sel === 'img') return node.tagName === 'img';
    if (sel === '.tile .tile-link') {
      return node.classList.contains('tile-link') && !!(node.parentNode && node.parentNode.classList.contains('tile'));
    }
    if (sel === '.util-pill') return node.classList.contains('util-pill');
    const m = /^#tile-tabs \.ttab(?:\[data-kind="([^"]+)"\])?$/.exec(sel);
    if (m) {
      if (!node.classList.contains('ttab')) return false;
      return m[1] ? node.getAttribute('data-kind') === m[1] : true;
    }
    return false;
  }

  const byId = new Map();
  const root = new Node('body');
  const reg = (id, tag = 'div') => {
    const n = new Node(tag);
    n.id = id;
    byId.set(id, n);
    root.appendChild(n);
    return n;
  };

  for (const id of [
    'pinned-section', 'pinned-empty', 'pinned-add-btn', 'tiles', 'loading-tile',
    'bell', 'bell-count', 'bell-backdrop', 'bell-notes', 'bell-ack-all',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status',
    'edit-close', 'edit-save', 'edit-raw', 'edit-edit', 'edit-uninstall',
    'edit-hide', 'edit-preview', 'edit-preview-title', 'edit-fields',
    'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick',
    'f-image', 'f-kind', 'peer-ship', 'peer-suggest', 'peer-lists',
    'get-backdrop', 'get-panel', 'get-title'
  ]) {
    reg(id);
  }

  const document = {
    body: root,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new Node(tag),
    createTextNode: (t) => { const n = new Node('#text'); n._text = String(t); return n; },
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener: () => {}
  };

  const sandbox = {
    document,
    window: { requestIdleCallback: () => {}, grubberyInboxUtil: IU },
    console,
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
    setInterval: () => 0,
    setTimeout: () => 0,
    Promise,
    Date,
    Object,
    Array,
    String,
    Math,
    JSON,
    encodeURIComponent,
    parseInt
  };
  sandbox.window.document = document;
  vm.createContext(sandbox);
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });
  return { sandbox, document, byId };
}

test('app.js compiles with valid JS syntax', () => {
  assert.doesNotThrow(() => new vm.Script(appJs, { filename: 'app.js' }));
});

test('home.html uses single-row top bar, pinned apps above Today, and drops duplicate bottom grid', () => {
  assert.doesNotMatch(homeHtml, /class="ship-id"/);
  assert.doesNotMatch(homeHtml, /id="ship-avatar"/);
  assert.doesNotMatch(homeHtml, /id="daily-actions"/);
  assert.doesNotMatch(homeHtml, /id="apps-section"/);
  assert.doesNotMatch(homeHtml, /id="utilities-dock"/);
  assert.doesNotMatch(homeHtml, /data-kind="utility"/);
  assert.doesNotMatch(homeHtml, /data-kind="other"/);
  assert.doesNotMatch(homeHtml, /<option value="other">/);
  assert.match(homeHtml, /<option value="utility">Utilities<\/option>/);
  assert.doesNotMatch(homeHtml, /Boiler Room/);
  assert.match(homeHtml, /id="call-btn"/);
  assert.match(homeHtml, /id="pinned-section"/);
  assert.match(homeHtml, /id="pinned-empty"/);
  assert.ok(homeHtml.indexOf('id="pinned-section"') < homeHtml.indexOf('id="bento-section"'),
    'Pinned apps section sits above Today');
  assert.doesNotMatch(styleCss, /\.util-grid\s*\{[^}]*overflow-x:\s*auto/);
});

test('Pinned Home renders only saved pinned tiles in order while utility classification still distinguishes apps from infrastructure', () => {
  const { sandbox, byId } = makeDom();

  vm.runInContext(`
    prefs = { pinned: ['lattice.json', 'forge', 'calendar.json'] };
    renderTiles([
      { name: 'calendar.json', title: 'Calendar', kind: 'app', color: '#1E1B4B' },
      { name: 'lattice.json', title: 'Lattice', color: '#101541' },
      { name: 'legacy.json', title: 'Legacy App', kind: 'other', color: '#333' },
      { name: 'trunk', title: 'Trunk', kind: 'utility', source: 'docket', color: '#222' },
      { name: 'gevolut', title: 'Gevolut', kind: 'infra', source: 'docket', color: '#222' },
      { name: 'gabulote', title: 'Gabulote', kind: 'infrastructure', source: 'docket', color: '#222' },
      { name: 'forge', title: 'Forge', kind: 'utility', own: true, source: 'grubbery', color: '#272b36' },
      { name: 'explorer', title: 'Explorer', kind: 'system', own: true, source: 'grubbery', color: '#272b36' }
    ]);
  `, sandbox);

  // Home #tiles renders only pinned tiles in saved pin order (including pinned utilities)
  const pinnedNames = byId.get('tiles').children
    .filter((c) => c.dataset.tile)
    .map((c) => c.dataset.tile);
  assert.deepEqual(pinnedNames, ['lattice.json', 'forge', 'calendar.json']);
  assert.equal(byId.get('pinned-empty').style.display, 'none');

  // tabOf still separates infrastructure/utilities from primary apps
  assert.equal(vm.runInContext(`tabOf({ name: 'calendar.json', kind: 'app' })`, sandbox), 'app');
  assert.equal(vm.runInContext(`tabOf({ name: 'legacy.json', kind: 'other' })`, sandbox), 'app');
  assert.equal(vm.runInContext(`tabOf({ name: 'trunk', kind: 'utility' })`, sandbox), 'utility');
  assert.equal(vm.runInContext(`tabOf({ name: 'gevolut', kind: 'infra' })`, sandbox), 'utility');
  assert.equal(vm.runInContext(`tabOf({ name: 'gabulote', kind: 'infrastructure' })`, sandbox), 'utility');
  assert.equal(vm.runInContext(`tabOf({ name: 'explorer', kind: 'system' })`, sandbox), 'utility');

  // Clearing pins reveals the compact "Pin apps" prompt
  vm.runInContext(`prefs = { pinned: [] }; paintTiles();`, sandbox);
  assert.equal(byId.get('tiles').children.length, 0);
  assert.equal(byId.get('pinned-empty').style.display, '');
});

test('tile info card uses clean Section and Source labels', () => {
  const { sandbox, byId } = makeDom();
  vm.runInContext(`
    fillCard({ name: 'trunk', title: 'Trunk', kind: 'utility', source: 'docket', color: '#222' });
  `, sandbox);
  const fields1 = byId.get('edit-fields').children.map((c) => c.textContent);
  assert.ok(fields1.includes('Section'));
  assert.ok(fields1.includes('Utilities'));
  assert.ok(fields1.includes('Urbit app'));
  assert.ok(!fields1.includes('docket app'));

  vm.runInContext(`
    fillCard({ name: 'forge', title: 'Forge', kind: 'utility', own: true, source: 'grubbery', color: '#272b36' });
  `, sandbox);
  const fields2 = byId.get('edit-fields').children.map((c) => c.textContent);
  assert.ok(fields2.includes('Built-in'));
});

test('light background detection gives readable contrast on light third-party tiles', () => {
  const { sandbox } = makeDom();
  assert.equal(vm.runInContext(`isLightColor('#ffffff')`, sandbox), true);
  assert.equal(vm.runInContext(`isLightColor('#dedede')`, sandbox), true);
  assert.equal(vm.runInContext(`isLightColor('#fff')`, sandbox), true);
  assert.equal(vm.runInContext(`isLightColor('#272b36')`, sandbox), false);
  assert.equal(vm.runInContext(`isLightColor('#1E1B4B')`, sandbox), false);

  const lightTile = vm.runInContext(`buildTile({ name: 'white-app', title: 'White', color: '#ffffff' })`, sandbox);
  assert.equal(lightTile.classList.contains('light-bg'), true);

  const darkTile = vm.runInContext(`buildTile({ name: 'dark-app', title: 'Dark', color: '#272b36', own: true })`, sandbox);
  assert.equal(darkTile.classList.contains('light-bg'), false);
  assert.equal(darkTile.classList.contains('tile-core'), true);

  assert.match(styleCss, /\.tile\.light-bg:not\(\.has-img\) \.tile-title/);
  assert.match(styleCss, /\.tile::after\s*\{/);
});

test('core shell utility SVG icons share unified Utilities theme without double-rounded corners', () => {
  const icons = [
    'desk/gub/nex/shell/ui/explorer/icon.svg',
    'desk/gub/nex/shell/ui/tools/icon.svg',
    'desk/gub/nex/git/forge/icon.svg',
    'desk/gub/nex/github/icon.svg',
    'desk/gub/nex/shell/ui/contacts/icon.svg'
  ];
  for (const rel of icons) {
    const svg = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(svg, /^<svg\b[^>]*viewBox="0 0 64 64"/, `${rel} should use 64x64 viewBox`);
    assert.match(svg, /<rect width="64" height="64" fill="#272b36"\/>/, `${rel} should use full-bleed #272b36 background with no conflicting rx`);
    assert.match(svg, /<\/svg>\s*$/, `${rel} should be well-formed SVG`);
  }
});

test('Bento Today surface, pinned Home header, command filter, and mobile breakpoints wire cleanly', () => {
  assert.match(homeHtml, /id="bento-grid"/);
  assert.match(homeHtml, /id="cmd-input"/);
  assert.match(homeHtml, /id="call-btn"/);
  assert.match(homeHtml, /id="pinned-section"/);
  assert.match(homeHtml, /<grubbery-trinity\b[^>]*id="trinity-bar"[^>]*allow-manage/);
  assert.match(styleCss, /@media\s*\(max-width:\s*900px\)/);
  assert.match(styleCss, /@media\s*\(max-width:\s*640px\)/);
  assert.match(styleCss, /@media\s*\(max-width:\s*420px\)/);

  const { sandbox, byId } = makeDom();
  const add = (id) => {
    const el = byId.get('tiles').constructor ? new (byId.get('tiles').constructor)('div') : null;
    if (el) { el.id = id; byId.set(id, el); }
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');

  vm.runInContext(`
    prefs = { pinned: ['orrery'] };
    bellNotes = [{
      id: 'ask:/apps/shell/desks/calendar.desk/desk/data/calendar',
      app: 'calendar',
      ask: true,
      mack: null,
      metadata: { url: '/apps/grubbery/permits?app=calendar' },
      summary: { items: [{ label: 'Serve web pages' }] }
    }];
    widgetData = {
      orrery: {
        title: 'Orrery',
        stat: '2 active',
        items: [{ title: 'Ship release', subtitle: 'PR #38', tag: 'active', tone: 'green' }],
        badge: { text: '2 active', tone: 'green' }
      }
    };
    renderTiles([
      { name: 'orrery', title: 'Orrery', info: 'Situations', kind: 'app', color: '#2f855a', href: '/apps/orrery' },
      { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', color: '#2b6cb0', href: '/apps/calendar' },
      { name: 'forge', title: 'Forge', info: 'git repos', kind: 'utility', own: true, color: '#272b36', href: '/grubbery/forge' }
    ]);
  `, sandbox);

  // Bento grid rendered unified Inbox (with calendar permission ask) + Orrery app widget = 2 cards
  assert.equal(byId.get('bento-grid').children.length, 2);
  assert.match(byId.get('bento-grid').textContent, /Orrery/);
  assert.match(byId.get('bento-grid').textContent, /Calendar wants permissions/i);
  assert.match(byId.get('bento-grid').textContent, /Inbox/);

  // Command search renders matches directly in cmdResultItems while leaving pinned #tiles undisturbed
  vm.runInContext(`cmdQuery = 'cal'; renderCmdResults();`, sandbox);
  const filteredApps = vm.runInContext(`cmdResultItems.filter(function(x){ return x.kind === 'tile'; }).map(function(x){ return x.tile.name; })`, sandbox);
  assert.deepEqual(Array.from(filteredApps), ['calendar']);
  assert.deepEqual(byId.get('tiles').children.map((c) => c.dataset.tile), ['orrery']);
  vm.runInContext(`cmdQuery = ''; renderCmdResults();`, sandbox);
  assert.equal(vm.runInContext(`cmdResultItems.length`, sandbox), 0);
});

test('widget hardening: malformed payloads, tone allowlist, same-origin + ungranted gating, stale clear, and drag deferral', async () => {
  const fetchCalls = [];
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const add = (id) => {
    const el = new NodeCtor('div');
    el.id = id;
    byId.set(id, el);
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');

  // Let initial startup loadTiles()/bellFetch() microtasks settle before swapping fetch
  await new Promise((r) => setTimeout(r, 0));

  // Wire custom fetch & location so loadWidgets exercises real origin + redirect + failure paths
  sandbox.location = { origin: 'https://ship.example', href: 'https://ship.example/apps/grubbery' };
  sandbox.URL = URL;
  let nextResp = {
    ok: true,
    json: () => Promise.resolve({
      title: 'SPOOFED TITLE',
      stat: '3 open',
      badge: { text: '3 open', tone: 'dlg-back' },
      items: [null, 'bad', { title: 'Real item', tag: 'hi', tone: 'dlg-back', href: '/apps/safe/1' }],
      metrics: [null, { value: 7, label: 'Count' }]
    })
  };
  sandbox.fetch = (url, opts) => {
    fetchCalls.push({ url, opts });
    return Promise.resolve(nextResp);
  };

  vm.runInContext(`
    prefs = { pinned: ['safe'] };
    needsGrant = { '/apps/ungranted': true };
    renderTiles([
      { name: 'safe', title: 'Safe App', kind: 'app', color: '#2f855a', href: '/apps/safe', widget: '/apps/safe/widget.json' },
      { name: 'evil', title: 'Evil App', kind: 'app', color: '#333', href: '/apps/evil', widget: 'https://evil.example/widget.json' },
      { name: 'proto', title: 'Proto App', kind: 'app', color: '#333', href: '/apps/proto', widget: '//evil.example/widget.json' },
      { name: 'ungranted', title: 'Ungranted', kind: 'app', root: '/apps/ungranted', color: '#333', href: '/apps/ungranted', widget: '/apps/ungranted/widget.json' }
    ]);
  `, sandbox);

  await new Promise((r) => setTimeout(r, 20));

  // M1: Only same-origin, granted app widget was fetched, with redirect: 'error'
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, '/apps/safe/widget.json');
  assert.equal(fetchCalls[0].opts.redirect, 'error');

  // H1 + LOW: Malformed null items/metrics did not throw, and title stayed 'Safe App' (not 'SPOOFED TITLE')
  const grid = byId.get('bento-grid');
  assert.equal(grid.children.length, 1); // Safe App widget only (Inbox hidden when empty)
  assert.match(grid.textContent, /Safe App/);
  assert.doesNotMatch(grid.textContent, /SPOOFED TITLE/);
  assert.match(grid.textContent, /Real item/);

  // H2: Hostile tone 'dlg-back' was rejected at badge, dot, and tag
  const walkClasses = (n, out = []) => {
    out.push(n.className);
    for (const c of n.children) walkClasses(c, out);
    return out;
  };
  assert.ok(!walkClasses(grid).some((c) => c.includes('dlg-back')));
  assert.ok(!walkClasses(byId.get('tiles')).some((c) => c.includes('dlg-back')));

  // M2: External/target=_blank links set rel="noopener"
  const safeTile = byId.get('tiles').children.find((c) => c.dataset.tile === 'safe');
  const tileLink = safeTile.children.find((c) => c.classList.contains('tile-link'));
  assert.equal(tileLink.target, '_blank');
  assert.equal(tileLink.rel, 'noopener');

  // M10: Dragging defers widget repaint until clearDragUI()
  vm.runInContext(`
    dragState = { name: 'safe' };
    pendingWidgetRepaint = false;
  `, sandbox);
  nextResp = { ok: false, json: () => Promise.resolve(null) };
  vm.runInContext(`loadWidgets();`, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(vm.runInContext(`pendingWidgetRepaint`, sandbox), true);
  // Stale widget data deleted (M6), and flushing clearDragUI() hides empty Today/Inbox section
  assert.equal(vm.runInContext(`'safe' in widgetData`, sandbox), false);
  vm.runInContext(`clearDragUI();`, sandbox);
  assert.equal(vm.runInContext(`pendingWidgetRepaint`, sandbox), false);
  assert.equal(byId.get('bento-grid').children.length, 0);
  assert.equal(byId.get('bento-section').classList.contains('is-hidden'), true);
});

test('search spans apps and utilities, Ship Pulse avoids stale defaults, and UI/CSS review fixes hold', () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const add = (id) => {
    const el = new NodeCtor('div');
    el.id = id;
    byId.set(id, el);
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');

  vm.runInContext(`
    bellNotes = [{ id: 'n1', app: 'mail', created_ms: Date.now(), mack: null, metadata: { title: 'Hello' } }];
    renderTiles([
      { name: 'pack/a.json', title: 'Alpha App', kind: 'app', root: '/apps/shell/desks/pack.desk/desk/data/a', color: '#2f855a', href: '/apps/a' },
      { name: 'forge', title: 'Forge', kind: 'utility', own: true, color: '#272b36', href: '/grubbery/forge' }
    ]);
  `, sandbox);

  // Inbox renders cleanly without static Ship Pulse card
  const gridText = byId.get('bento-grid').textContent;
  assert.match(gridText, /Inbox/);
  assert.doesNotMatch(gridText, /Ship Pulse/);

  // LOW: Inbox rows are keyboard-accessible <button type="button">
  const inboxButtons = [];
  const findBtns = (n) => {
    if (n.tagName === 'button' && n.classList.contains('bento-row')) inboxButtons.push(n);
    for (const c of n.children) findBtns(c);
  };
  findBtns(byId.get('bento-grid'));
  assert.equal(inboxButtons.length, 1);
  assert.equal(inboxButtons[0].type, 'button');

  // Search finds both utilities and apps in dropdown
  vm.runInContext(`cmdQuery = 'forge'; renderCmdResults();`, sandbox);
  const utilSearch = vm.runInContext(`cmdResultItems.filter(function(x){ return x.kind === 'tile'; }).map(function(x){ return x.tile.name; })`, sandbox);
  assert.deepEqual(Array.from(utilSearch), ['forge']);

  vm.runInContext(`cmdQuery = 'alpha'; renderCmdResults();`, sandbox);
  const appSearch = vm.runInContext(`cmdResultItems.filter(function(x){ return x.kind === 'tile'; }).map(function(x){ return x.tile.name; })`, sandbox);
  assert.deepEqual(Array.from(appSearch), ['pack/a.json']);

  // M3: Broken tile image removes has-img so fallback initial remains visible
  const brokenTile = vm.runInContext(`buildTile({ name: 'broken', title: 'Broken', color: '#333', image: '/missing.png' })`, sandbox);
  assert.equal(brokenTile.classList.contains('has-img'), true);
  const img = brokenTile.querySelector('img');
  img.onerror.call(img);
  assert.equal(brokenTile.classList.contains('has-img'), false);
  assert.equal(brokenTile.classList.contains('loaded'), true);

  // CSS & HTML structural invariants for H3, M3, M5, M8
  assert.match(styleCss, /\.tile\.has-img\.loaded \.tile-initial/);
  assert.match(styleCss, /color-scheme:\s*dark/);
  assert.match(styleCss, /--on-accent:/);
  assert.doesNotMatch(styleCss, /\.tile-label\s*\{[^}]*z-index\s*:/);
  assert.match(homeHtml, /id="pinned-section"[\s\S]*?id="tiles"/);
});

test('command bar Enter on zero-match query never opens stale utilities (N2)', () => {
  const { byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const listeners = {};
  const cmdInput = new NodeCtor('input');
  cmdInput.id = 'cmd-input';
  cmdInput.addEventListener = (ev, fn) => { listeners[ev] = fn; };
  byId.set('cmd-input', cmdInput);
  const cmdClear = new NodeCtor('button');
  cmdClear.id = 'cmd-clear';
  byId.set('cmd-clear', cmdClear);

  const opened = [];
  const doc = {
    body: byId.get('tiles').parentNode,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new NodeCtor(tag),
    createTextNode: (t) => { const n = new NodeCtor('#text'); n._text = String(t); return n; },
    querySelector: (sel) => byId.get('tiles').parentNode.querySelector(sel),
    querySelectorAll: (sel) => byId.get('tiles').parentNode.querySelectorAll(sel),
    addEventListener: () => {}
  };
  const sb2 = {
    document: doc,
    window: { requestIdleCallback: () => {}, open: (u, t, f) => opened.push({ u, t, f }) },
    console,
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
    setInterval: () => 0,
    setTimeout: () => 0,
    Promise, Date, Object, Array, String, Math, JSON, encodeURIComponent, parseInt
  };
  sb2.window.document = doc;
  vm.createContext(sb2);
  vm.runInContext(appJs, sb2, { filename: 'app.js' });

  vm.runInContext(`
    renderTiles([
      { name: 'orrery', title: 'Orrery', kind: 'app', href: '/apps/orrery' },
      { name: 'forge', title: 'Forge', kind: 'utility', own: true, href: '/grubbery/forge' }
    ]);
  `, sb2);

  // Type a zero-match query and press Enter
  cmdInput.value = 'zzzz-no-match';
  listeners.input();
  listeners.keydown({ key: 'Enter', preventDefault: () => {} });
  assert.equal(opened.length, 0, 'Enter on empty search must not launch stale utility');

  // Type a matching utility query and press Enter -- launches it with noopener
  cmdInput.value = 'forge';
  listeners.input();
  listeners.keydown({ key: 'Enter', preventDefault: () => {} });
  assert.deepEqual(opened, [{ u: '/grubbery/forge', t: '_blank', f: 'noopener' }]);
});

test('Bento Inbox hides completely when only read history exists, and bellClearRead clears only read notifications', async () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const add = (id) => {
    const el = new NodeCtor('div');
    el.id = id;
    byId.set(id, el);
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');
  add('bell-clear-read');

  await new Promise((r) => setTimeout(r, 0));

  const pokes = [];
  sandbox.fetch = (url, opts) => {
    if (opts && opts.method === 'POST') pokes.push(JSON.parse(opts.body));
    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
  };

  // Seed 2 already-read historical notifications (0 unread)
  vm.runInContext(`
    bellNotes = [
      { id: 'old1', app: 'permissions', created_ms: Date.now() - 7 * 86400000, mack: 1000, metadata: { title: 'armillary/armillary wants permissions' } },
      { id: 'old2', app: 'permissions', created_ms: Date.now() - 25 * 86400000, mack: 1001, metadata: { title: 'armillary/armillary wants permissions' } }
    ];
    renderTiles([{ name: 'orrery', title: 'Orrery', kind: 'app', href: '/apps/orrery' }]);
    bellRender();
  `, sandbox);

  // Dashboard Inbox hides completely when there are 0 unread items (read history stays in bell modal)
  const grid = byId.get('bento-grid');
  assert.equal(grid.children.length, 0);
  assert.equal(byId.get('bento-section').classList.contains('is-hidden'), true);
  assert.doesNotMatch(grid.textContent, /armillary\/armillary wants permissions/);
  assert.equal(byId.get('bell-clear-read').style.display, '');

  // bellClearRead sends clear ONLY for acked non-ask notifications
  vm.runInContext(`
    bellNotes.push(
      { id: 'unread1', app: 'mail', created_ms: Date.now(), mack: null, metadata: { title: 'Fresh' } },
      { id: 'ask:/apps/x', app: 'x', ask: true, mack: null, metadata: { title: 'Ask' }, summary: { items: [] } }
    );
    bellClearRead();
  `, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(pokes, [
    { action: 'clear', id: 'old1' },
    { action: 'clear', id: 'old2' }
  ]);
});

test('suspended apps show Suspended badge on pinned tiles and details modal, and hidden suspended apps stay off pinned Home', () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const add = (id) => {
    const el = new NodeCtor('div');
    el.id = id;
    byId.set(id, el);
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');

  vm.runInContext(`
    prefs = { pinned: ['groups', 'talk', 'trunk'] };
    renderTiles([
      { name: 'groups', title: 'Groups', kind: 'app', source: 'docket', color: '#2b6cb0', href: '/apps/groups/', suspended: true, hidden: true },
      { name: 'talk', title: 'Talk', kind: 'app', source: 'docket', color: '#2b6cb0', href: '/apps/talk/', suspended: true, hidden: false },
      { name: 'trunk', title: 'Trunk', kind: 'utility', source: 'docket', color: '#222', href: '/apps/trunk/', suspended: true, hidden: false }
    ]);
  `, sandbox);

  // Hidden suspended app stays off pinned Home; visible pinned suspended tiles carry the Suspended badge
  const mainTiles = byId.get('tiles').children.filter((c) => c.dataset.tile);
  assert.deepEqual(mainTiles.map((c) => c.dataset.tile), ['talk', 'trunk']);
  assert.equal(mainTiles[0].classList.contains('suspended'), true);
  assert.match(mainTiles[0].textContent, /Suspended/);
  assert.equal(mainTiles[1].classList.contains('suspended'), true);
  assert.match(mainTiles[1].textContent, /Suspended/);

  // Details modal shows Status: Suspended
  vm.runInContext(`fillCard({ name: 'groups', title: 'Groups', kind: 'app', source: 'docket', suspended: true });`, sandbox);
  const fields = byId.get('edit-fields').children.map((c) => c.textContent);
  assert.ok(fields.includes('Status'));
  assert.ok(fields.includes('Suspended'));

  // tileSig changes when suspended flips so cached DOM rebuilds
  assert.notEqual(
    vm.runInContext(`tileSig({ name: 'groups', title: 'Groups', suspended: true })`, sandbox),
    vm.runInContext(`tileSig({ name: 'groups', title: 'Groups', suspended: false })`, sandbox)
  );
});

test('ship profile loads from contacts/facets and syncs to the upper-right trinity bar with @ux color parsing', async () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const trinityEl = new NodeCtor('grubbery-trinity');
  trinityEl.id = 'trinity-bar';
  const synced = [];
  trinityEl.setData = (patch) => synced.push(patch);
  byId.set('trinity-bar', trinityEl);

  await new Promise((r) => setTimeout(r, 0));

  sandbox.fetch = (url) => {
    if (url === '/grubbery/contacts/api/facets') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ '/public': {} }) });
    }
    if (url === '/~/scry/contacts/v1/self.json') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          avatar: { type: 'look', value: 'https://cdn.example/avatar.png' },
          color: { type: 'tint', value: '0x2b.6cb0' },
          nickname: { type: 'text', value: 'Sneagan' }
        })
      });
    }
    return Promise.resolve({ ok: false, json: () => Promise.resolve(null) });
  };

  vm.runInContext(`profShip = '~ricsul-bilwyt'; loadShipAvatar();`, sandbox);
  await new Promise((r) => setTimeout(r, 15));

  assert.ok(synced.length > 0, 'profile syncs to #trinity-bar');
  const last = synced[synced.length - 1];
  assert.equal(last.profile.avatar, 'https://cdn.example/avatar.png');
  assert.equal(last.profile.color, '#2b6cb0');
  assert.equal(last.profile.nickname, 'Sneagan');
  assert.doesNotMatch(homeHtml, /class="brand-mark"[\s\S]*?\/apps\/grubbery\/icon\.svg/);

  // Short @ux colors (leading zeros omitted) and emoji nicknames parse cleanly
  assert.equal(vm.runInContext(`parseProfileHex('0xa.1234')`, sandbox), '#0a1234');
  assert.equal(vm.runInContext(`parseProfileHex('0xff')`, sandbox), '#0000ff');
  assert.equal(vm.runInContext(`parseProfileHex('0x0')`, sandbox), '#000000');
  vm.runInContext(`renderShipAvatar({ nickname: '🚀Ship', color: '0xa.1234' });`, sandbox);
  const last2 = synced[synced.length - 1];
  assert.equal(last2.profile.color, '#0a1234');
  assert.equal(last2.profile.nickname, '🚀Ship');
});

test('Today Calendar card loads live events from both nisfeb/calendar (/apps/calendar) and default Grubbery calendar (/grubbery/calendar)', async () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const add = (id) => {
    const el = new NodeCtor('div');
    el.id = id;
    byId.set(id, el);
    return el;
  };
  add('bento-section');
  add('bento-grid');
  add('bento-subtitle');

  await new Promise((r) => setTimeout(r, 0));

  sandbox.location = { origin: 'https://ship.example', href: 'https://ship.example/apps/grubbery' };
  sandbox.URL = URL;

  // Use a fixed local-noon anchor (distant month) for deterministic timed event assertions (M1)
  const noon = new Date(2026, 5, 15, 12, 0, 0, 0).getTime();
  const nisfebBuilt = vm.runInContext(`buildCalendarWidget(${JSON.stringify({
    rows: [
      { id: '1', cat: 'timed', all: false, done: false, l: noon - 10 * 60000, r: noon + 20 * 60000, meta: { name: 'Core Sync', location: 'Gather' } },
      { id: '2', cat: 'timed', all: false, done: false, l: noon + 90 * 60000, r: noon + 120 * 60000, meta: { name: 'Design Review' } },
      { id: '3', cat: 'todo', all: false, done: true, l: noon + 1000, r: noon + 1000, meta: { name: 'Already Finished Todo' } }
    ]
  })}, ${noon}, '/apps/calendar')`, sandbox);
  assert.equal(nisfebBuilt.stat, '2 today');
  assert.equal(nisfebBuilt.highlight.eyebrow, 'NOW');
  assert.equal(nisfebBuilt.highlight.title, 'Core Sync');
  assert.equal(nisfebBuilt.items.length, 1);
  assert.equal(nisfebBuilt.items[0].title, 'Design Review');

  const defaultBuilt = vm.runInContext(`buildCalendarWidget(${JSON.stringify({
    rows: [
      { id: 'g1', all: false, l: noon + 45 * 60000, r: noon + 75 * 60000, meta: { name: 'Default Cal Standup' } }
    ]
  })}, ${noon}, '/grubbery/calendar')`, sandbox);
  assert.equal(defaultBuilt.stat, '1 today');
  assert.equal(defaultBuilt.highlight.eyebrow, 'UP NEXT');
  assert.equal(defaultBuilt.highlight.title, 'Default Cal Standup');

  // Verify live fetch URL wiring for both /apps/calendar and /grubbery/calendar + M4 unchanged-payload dedupe
  const urls = [];
  sandbox.fetch = (url) => {
    urls.push(url);
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ rows: [] }) });
  };
  vm.runInContext(`
    prefs = { pinned: ['calendar/calendar.json'] };
    renderTiles([
      { name: 'calendar/calendar.json', title: 'Calendar', kind: 'app', color: '#2b6cb0', href: '/apps/calendar' }
    ]);
  `, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(urls.some((u) => u.startsWith('/apps/calendar/window.json?from=')), 'should fetch nisfeb/calendar window.json');
  assert.equal(byId.get('bento-grid').children.length, 1); // Calendar only (Inbox hidden when empty)
  assert.match(byId.get('bento-grid').textContent, /Clear today/);

  // M4: Identical refetch leaves tileEls cache intact (no unnecessary DOM rebuild)
  const cachedBefore = vm.runInContext(`tileEls['calendar/calendar.json']`, sandbox);
  assert.ok(cachedBefore);
  vm.runInContext(`loadWidgets();`, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(vm.runInContext(`tileEls['calendar/calendar.json']`, sandbox), cachedBefore);

  // Default Grubbery calendar URL fetch
  urls.length = 0;
  vm.runInContext(`
    widgetData = {};
    prefs = { pinned: ['hatchery/calendar.json'] };
    renderTiles([
      { name: 'hatchery/calendar.json', title: 'Calendar', kind: 'app', color: '#2b6cb0', href: '/grubbery/calendar' }
    ]);
  `, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(urls.some((u) => u.startsWith('/grubbery/calendar/window.json?from=')), 'should fetch default Grubbery calendar window.json');

  // 3. UTC-midnight all-day events: today matches, yesterday/tomorrow excluded
  const todayUtc = Date.UTC(2026, 5, 15);
  const tomorrowUtc = Date.UTC(2026, 5, 16);
  const yesterdayUtc = Date.UTC(2026, 5, 14);
  const built = vm.runInContext(`buildCalendarWidget(${JSON.stringify({
    rows: [
      { id: 'y', cat: 'allday', all: true, l: yesterdayUtc, r: todayUtc, meta: { name: 'Yesterday Holiday' } },
      { id: 't', cat: 'allday', all: true, l: todayUtc, r: tomorrowUtc, meta: { name: 'Today Conference' } },
      { id: 'n', cat: 'allday', all: true, l: tomorrowUtc, r: tomorrowUtc + 86400000, meta: { name: 'Tomorrow Flight' } }
    ]
  })}, ${noon}, '/apps/calendar')`, sandbox);
  assert.equal(built.stat, '1 today');
  assert.equal(built.highlight.title, 'Today Conference');
  assert.equal(built.items, undefined);

  assert.doesNotMatch(homeHtml, /id="ship-avatar"/);
  assert.doesNotMatch(homeHtml, /id="profile-btn"/);
  assert.doesNotMatch(homeHtml, /Live ship pulse/);
});

test('command bar renders matching apps, utilities, and Ask Jake directly under the search bar', async () => {
  const { byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;

  const root = byId.get('tiles').parentNode;
  const reg = (id, tag = 'div', parent = root) => {
    const el = new NodeCtor(tag);
    el.id = id;
    byId.set(id, el);
    parent.appendChild(el);
    return el;
  };
  const docListeners = {};
  const cmdBar = reg('cmd-bar', 'div');
  const cmdInput = reg('cmd-input', 'input', cmdBar);
  reg('cmd-ask', 'button', cmdBar);
  reg('cmd-clear', 'button', cmdBar);
  const cmdResults = reg('cmd-results', 'div', cmdBar);
  cmdResults.style.display = 'none';
  const origQueryAll = NodeCtor.prototype.querySelectorAll;
  NodeCtor.prototype.querySelectorAll = function(sel) {
    if (sel === '[data-cmd-idx]') {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (c.dataset && c.dataset.cmdIdx != null) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    return origQueryAll.call(this, sel);
  };
  reg('app', 'div');
  reg('ask-view', 'section');
  reg('ask-scroll', 'div');
  reg('ask-model-chip', 'span');
  reg('ask-usage-dock', 'aside');
  reg('ask-usage-pill', 'div');
  reg('ask-token-meter', 'span');
  reg('ask-stop', 'button');
  reg('helper-title', 'span');
  reg('helper-body', 'div');
  reg('helper-balance', 'a');
  reg('helper-meta', 'div');
  reg('helper-topup', 'div');
  reg('helper-topup-btn', 'button');
  reg('helper-topup-presets', 'div');
  reg('helper-topup-input', 'input');
  reg('helper-topup-go', 'button');
  reg('helper-topup-status', 'div');
  reg('helper-followup', 'textarea');
  reg('helper-send', 'button');

  const opened = [];
  const asked = [];
  const timers = [];
  const doc = {
    body: root,
    documentElement: new NodeCtor('html'),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new NodeCtor(tag),
    createTextNode: (t) => { const n = new NodeCtor('#text'); n._text = String(t); return n; },
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
  };
  const sb = {
    document: doc,
    window: { requestIdleCallback: () => {}, open: (u, t, f) => opened.push({ u, t, f }) },
    console,
    fetch: (url, opts) => {
      if (url === '/apps/grubbery/helper/stream' || url === '/apps/grubbery/helper/ask') {
        asked.push(JSON.parse(opts.body));
        return Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: () => Promise.resolve({ answer: 'Use [Permissions](/apps/grubbery/permits).' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    },
    setInterval: () => 0,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearInterval: () => {},
    clearTimeout: () => {},
    Promise, Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sb.window.document = doc;
  vm.createContext(sb);
  vm.runInContext(appJs, sb, { filename: 'app.js' });

  // HTML & CSS anchor #cmd-results directly inside centered .cmd-bar inside #home-hero
  assert.match(homeHtml, /id="home-hero"[\s\S]*?class="cmd-bar" id="cmd-bar"[\s\S]*?id="cmd-results" class="cmd-results"/);
  assert.match(homeHtml, /interactive-widget=resizes-content/);
  assert.match(styleCss, /#header\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*50;/);
  assert.match(styleCss, /\.home-hero\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*40;/);
  assert.match(styleCss, /\.cmd-results\s*\{[^}]*position:\s*absolute;[^}]*top:\s*calc\(100%\s*\+\s*8px\);/);
  assert.doesNotMatch(styleCss, /\.helper-prompt-card/);

  vm.runInContext(`
    renderTiles([
      { name: 'local-notes', title: 'Local Notes', info: 'Quick local notes', kind: 'app', color: '#2b6cb0', href: '/apps/notes' },
      { name: 'calendar', title: 'Calendar', info: 'Events and schedules', kind: 'app', color: '#2f855a', image: '/cal.png', href: '/apps/calendar' },
      { name: 'forge', title: 'Forge', info: 'Git forge', kind: 'utility', own: true, color: '#272b36', href: '/grubbery/forge' },
      { name: 'bad', title: 'Bad Link', info: 'Cal bad', kind: 'app', href: 'javascript:alert(1)' }
    ]);
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: false,
      balance_micro: 5000000, balance_text: '$5.00', mode: 'proxy',
      vendor: '~nisfeb', model: 'anthropic/claude-sonnet-4'
    });
  `, sb);

  // Empty query keeps dropdown hidden
  assert.equal(cmdResults.style.display, 'none');
  assert.equal(cmdInput.getAttribute('aria-expanded'), 'false');

  // Prefix match ranks Calendar ahead of substring match Local Notes, plus Ask Jake in pinned footer
  cmdInput.value = 'cal';
  cmdInput.dispatch('input');
  assert.equal(cmdResults.style.display, '');
  assert.equal(cmdInput.getAttribute('aria-expanded'), 'true');
  const opts = cmdResults.querySelectorAll('[data-cmd-idx]');
  assert.equal(opts.length, 5); // Calendar, Local Notes, Call someone (command), Bad Link (info-only), Ask Jake
  assert.equal(opts[0].dataset.tile, 'calendar');
  assert.equal(opts[0].classList.contains('is-active'), true);
  assert.equal(opts[1].dataset.tile, 'local-notes');
  assert.equal(opts[2].dataset.cmdKind, 'command');
  assert.match(opts[2].textContent, /Call someone/);
  assert.equal(opts[3].dataset.tile, 'bad');
  assert.equal(opts[3].tagName, 'div', 'unsafe href must not render as an anchor');
  assert.equal(opts[3].getAttribute('aria-disabled'), 'true');
  assert.equal(opts[4].classList.contains('cmd-res-helper'), true);
  assert.match(opts[4].textContent, /Ask about .cal./);
  assert.ok(opts.every((o) => o.tabIndex === -1), 'all combobox options stay out of Tab order');
  assert.ok(cmdResults.children.some((c) => c.classList.contains('cmd-res-footer') && c.classList.contains('has-list')));

  // Unchanged status poll does NOT rebuild DOM nodes
  const firstChildBefore = cmdResults.children[0];
  vm.runInContext(`
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: false,
      balance_micro: 5000000, balance_text: '$5.00', mode: 'proxy',
      vendor: '~nisfeb', model: 'anthropic/claude-sonnet-4'
    });
  `, sb);
  assert.equal(cmdResults.children[0], firstChildBefore, 'identical status must not tear down dropdown DOM');

  // Image onload marks icon loaded and broken tile icon keeps initial visible
  const calImg = opts[0].querySelector('img');
  assert.ok(calImg);
  calImg.onload.call(calImg);
  assert.equal(calImg.parentNode.classList.contains('loaded'), true);
  calImg.onerror.call(calImg);
  assert.equal(calImg.style.display, 'none');
  assert.equal(calImg.parentNode.classList.contains('loaded'), false);
  assert.match(opts[0].textContent, /^C/);

  // ArrowUp from 0 wraps to last item (Ask Jake); ArrowDown wraps back to 0
  cmdInput.dispatch('keydown', { key: 'ArrowUp', preventDefault: () => {} });
  assert.equal(opts[4].classList.contains('is-active'), true);
  assert.equal(cmdInput.getAttribute('aria-activedescendant'), 'cmd-opt-4');
  cmdInput.dispatch('keydown', { key: 'ArrowDown', preventDefault: () => {} });
  assert.equal(opts[0].classList.contains('is-active'), true);

  // IME composing events (including Safari keyCode 229) are ignored
  cmdInput.dispatch('keydown', { key: 'ArrowDown', isComposing: true, preventDefault: () => {} });
  cmdInput.dispatch('keydown', { key: 'Enter', isComposing: true, preventDefault: () => {} });
  cmdInput.dispatch('keydown', { key: 'Enter', keyCode: 229, preventDefault: () => {} });
  assert.equal(opts[0].classList.contains('is-active'), true);
  assert.equal(opened.length, 0);

  // mousemove updates active highlight and mousedown on #cmd-results prevents input blur
  opts[1].dispatch('mousemove', {});
  assert.equal(opts[1].classList.contains('is-active'), true);
  let mdPrevented = false;
  cmdResults.dispatch('mousedown', { preventDefault: () => { mdPrevented = true; } });
  assert.equal(mdPrevented, true, 'mousedown inside #cmd-results must preventDefault to keep input focus');
  opts[0].dispatch('mousemove', {});
  assert.equal(opts[0].classList.contains('is-active'), true);

  // Highlight Local Notes, reload tiles with a new prefix match ahead of it -> Local Notes stays active by key
  cmdInput.dispatch('keydown', { key: 'ArrowDown', preventDefault: () => {} });
  assert.equal(opts[1].classList.contains('is-active'), true);
  vm.runInContext(`
    renderTiles([
      { name: 'cal-new', title: 'Cal New', info: 'New', kind: 'app', href: '/apps/cal-new' },
      { name: 'local-notes', title: 'Local Notes', info: 'Quick local notes', kind: 'app', color: '#2b6cb0', href: '/apps/notes' },
      { name: 'calendar', title: 'Calendar', info: 'Events and schedules', kind: 'app', color: '#2f855a', href: '/apps/calendar' },
      { name: 'bad', title: 'Bad Link', info: 'Cal bad', kind: 'app', href: 'javascript:alert(1)' }
    ]);
  `, sb);
  const reloadedOpts = cmdResults.querySelectorAll('[data-cmd-idx]');
  const activeAfterReload = reloadedOpts.find((o) => o.classList.contains('is-active'));
  assert.equal(activeAfterReload.dataset.tile, 'local-notes', 'active tile survives tile reload by key');

  // Modifier click on tile link keeps dropdown open; normal click defers reset via setTimeout
  timers.length = 0;
  activeAfterReload.dispatch('click', { metaKey: true });
  assert.equal(timers.length, 0, 'Cmd+click keeps search dropdown open');
  assert.equal(cmdResults.style.display, '');
  activeAfterReload.dispatch('click', {});
  assert.equal(timers.length, 1, 'normal click defers reset until after link activation');
  assert.equal(cmdResults.style.display, '', 'dropdown stays mounted during click dispatch');
  timers.shift()();
  assert.equal(cmdResults.style.display, 'none');
  assert.equal(cmdInput.value, '');

  // Unsafe-link row on Enter never calls window.open, falls through to Ask Jake when ready
  cmdInput.value = 'cal bad';
  cmdInput.dispatch('input');
  const badOpts = cmdResults.querySelectorAll('[data-cmd-idx]');
  assert.equal(badOpts[0].dataset.tile, 'bad');
  cmdInput.dispatch('keydown', { key: 'Enter', preventDefault: () => {} });
  assert.equal(opened.length, 0, 'Enter on unsafe href must never call window.open');
  assert.equal(byId.get('ask-view').classList.contains('open'), true);
  assert.equal(byId.get('app').classList.contains('is-ask-open'), true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].prompt, 'cal bad');
  vm.runInContext('closeHelperNow();', sb);

  // Shift+Enter while tile matches are showing asks Ask Jake directly
  cmdInput.value = 'calendar';
  cmdInput.dispatch('input');
  cmdInput.dispatch('keydown', { key: 'Enter', shiftKey: true, preventDefault: () => {} });
  assert.equal(opened.length, 0);
  assert.equal(asked.length, 2);
  assert.equal(asked[1].prompt, 'calendar');
  vm.runInContext('closeHelperNow();', sb);

  // Clicking the Ask Jake row triggers askFromCmdBar
  cmdInput.value = 'how do permissions work';
  cmdInput.dispatch('input');
  const qOpts = cmdResults.querySelectorAll('[data-cmd-idx]');
  assert.equal(qOpts.length, 1);
  assert.equal(qOpts[0].classList.contains('cmd-res-helper'), true);
  qOpts[0].dispatch('click', {});
  assert.equal(byId.get('ask-view').classList.contains('open'), true);
  assert.equal(asked.length, 3);
  assert.equal(asked[2].prompt, 'how do permissions work');
  vm.runInContext('closeHelperNow();', sb);

  // pointerdown outside #cmd-bar dismisses and resets active index; focus reopens; focusout outside dismisses
  cmdInput.value = 'cal';
  cmdInput.dispatch('input');
  cmdInput.dispatch('keydown', { key: 'ArrowDown', preventDefault: () => {} });
  for (const fn of docListeners.pointerdown || []) fn({ target: root });
  assert.equal(cmdResults.style.display, 'none');
  cmdInput.dispatch('focus');
  assert.equal(cmdResults.style.display, '');
  assert.equal(cmdResults.querySelectorAll('[data-cmd-idx]')[0].classList.contains('is-active'), true, 'dismiss resets active highlight to 0');
  // focusout to an element inside #cmd-bar keeps dropdown open; focusout outside dismisses
  cmdBar.dispatch('focusout', { relatedTarget: byId.get('cmd-clear') });
  assert.equal(cmdResults.style.display, '', 'focusout inside #cmd-bar must keep dropdown open');
  cmdBar.dispatch('focusout', { relatedTarget: root });
  assert.equal(cmdResults.style.display, 'none');
  cmdInput.dispatch('focus');

  // Searching surfaces hidden tiles by name with a Hidden badge, ranked after visible apps
  vm.runInContext(`
    renderTiles([
      { name: 'secret-app', title: 'Secret App', kind: 'app', hidden: true, href: '/apps/secret' },
      { name: 'calendar', title: 'Calendar', kind: 'app', hidden: false, href: '/apps/calendar' }
    ]);
  `, sb);
  cmdInput.value = 'secret';
  cmdInput.dispatch('input');
  const secretRows = cmdResults.querySelectorAll('[data-cmd-idx]').filter((el) => el.dataset.tile === 'secret-app');
  assert.equal(secretRows.length, 1);
  assert.match(secretRows[0].textContent, /Hidden/);
  cmdInput.value = 'cal';
  cmdInput.dispatch('input');
  assert.equal(cmdResults.querySelectorAll('[data-cmd-idx]')[0].dataset.tile, 'calendar');

  // Empty Armillary balance: Enter on Top-Up row opens Top-Up drawer
  vm.runInContext(`
    applyHelperStatus({
      ready: false, configured: true, funded: false, free: false,
      balance_micro: 0, balance_text: '$0.00', mode: 'proxy',
      vendor: '~nisfeb', model: ''
    });
  `, sb);
  cmdInput.value = '?forge';
  cmdInput.dispatch('input');
  const topupOpts = cmdResults.querySelectorAll('[data-cmd-idx]');
  assert.equal(topupOpts.length, 1);
  assert.match(topupOpts[0].textContent, /Top up Armillary/);
  cmdInput.dispatch('keydown', { key: 'Enter', preventDefault: () => {} });
  assert.equal(byId.get('ask-view').classList.contains('open'), true);
  assert.equal(byId.get('helper-topup').style.display, '');
  vm.runInContext('closeHelperNow();', sb);

  // Unconfigured Armillary with zero tile matches shows role="status" empty note
  vm.runInContext(`
    applyHelperStatus({
      ready: false, configured: false, funded: false, free: false,
      balance_micro: 0, balance_text: '', mode: 'none', vendor: '', model: ''
    });
  `, sb);
  cmdInput.value = 'zzzz-none';
  cmdInput.dispatch('input');
  assert.equal(cmdResults.querySelectorAll('[data-cmd-idx]').length, 0);
  assert.equal(cmdResults.children[0].getAttribute('role'), 'status');
  assert.match(cmdResults.textContent, /No matches for/);

  // Result list caps at 50 tiles on broad queries
  vm.runInContext(`
    var many = [];
    for (var i = 0; i < 65; i++) many.push({ name: 'app-' + i, title: 'App ' + i, kind: 'app', href: '/apps/a' + i });
    renderTiles(many);
  `, sb);
  cmdInput.value = 'app';
  cmdInput.dispatch('input');
  assert.equal(cmdResults.querySelectorAll('[data-cmd-idx]').length, 50);

  // Escape clears search and hides dropdown
  cmdInput.dispatch('keydown', { key: 'Escape' });
  assert.equal(cmdInput.value, '');
  assert.equal(cmdResults.style.display, 'none');
});


function extractMediaBlock(css, query) {
  const esc = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(esc + '\\s*\\{', 'g');
  const blocks = [];
  let m;
  while ((m = re.exec(css)) !== null) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    for (let i = open; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') {
        depth--;
        if (depth === 0) {
          blocks.push(css.slice(open + 1, i));
          re.lastIndex = i + 1;
          break;
        }
      }
    }
  }
  return blocks.join('\n');
}

test('home dashboard B1 layout centers hero composer above pinned launchpad dock and Today, with live greeting', () => {
  // B1 markup hierarchy: whisper-quiet corners -> centered hero composer -> pinned dock -> Today (no flex spacers that jump)
  assert.match(homeHtml, /id="header"[\s\S]*?id="call-btn"[\s\S]*?id="trinity-bar"[\s\S]*?<\/header>/);
  assert.doesNotMatch(homeHtml, /<header id="header">[\s\S]*?id="cmd-bar"[\s\S]*?<\/header>/);
  assert.doesNotMatch(homeHtml, /home-spacer-top|home-spacer-mid/);
  assert.match(homeHtml, /id="pinned-add-btn"[^>]*aria-label="Pin favorite apps to Home"><span aria-hidden="true">\+<\/span>/);
  assert.ok(homeHtml.indexOf('id="home-hero"') < homeHtml.indexOf('id="pinned-section"'),
    'Centered hero composer sits above Pinned apps');
  assert.ok(homeHtml.indexOf('id="pinned-section"') < homeHtml.indexOf('id="bento-section"'),
    'Pinned apps sit above Today');

  // Centered flex launchpad dock proportions, WCAG contrast tokens, static Ask usage dock, and trinity theme sync
  assert.match(styleCss, /--green:\s*#047857;/);
  assert.match(styleCss, /--red:\s*#b91c1c;/);
  assert.match(styleCss, /--surface-composer:\s*#171920;/);
  assert.match(styleCss, /#trinity-bar\s*\{[^}]*--gtb-bg:\s*var\(--bg\);/);
  assert.match(styleCss, /\.ask-usage-dock\s*\{[^}]*position:\s*static;/);
  assert.match(styleCss, /\.bento-card\.col-4,\s*\.bento-card\.col-5,\s*\.bento-card\.col-6,\s*\.bento-card\.col-7\s*\{\s*grid-column:\s*span 6;\s*\}/);
  assert.match(styleCss, /#tiles\s*\{[^}]*display:\s*flex;[^}]*justify-content:\s*center;/);
  assert.match(styleCss, /\.tile\s*\{[^}]*flex-direction:\s*column;[^}]*align-items:\s*center;[^}]*min-height:\s*112px;/);
  assert.match(styleCss, /\.tile:focus-within::after\s*\{\s*box-shadow:\s*inset 0 0 0 2px var\(--accent\);\s*\}/);
  assert.match(styleCss, /\.tile-icon\s*\{[^}]*width:\s*50px;[^}]*height:\s*50px;[^}]*border-radius:\s*14px;/);
  assert.match(styleCss, /\.tile-actions\s*\{[^}]*position:\s*absolute;/);
  assert.match(styleCss, /\.tile-pin-btn\s*\{\s*margin-right:\s*auto;\s*\}/);
  assert.match(styleCss, /\.call-icon-btn\s*\{[^}]*border-radius:\s*50%;/);

  const mq1024 = extractMediaBlock(styleCss, '@media (max-width: 1024px)');
  assert.ok(mq1024.length > 0, '1024px breakpoint should exist');
  assert.doesNotMatch(mq1024, /#tiles\b/, '1024px breakpoint must not revert #tiles to wide 2-column bars');

  // Touch breakpoint removes .tile-pin-btn completely (no invisible accidental Unpin tap zone)
  const mqTouch = extractMediaBlock(styleCss, '@media (hover: none), (max-width: 720px)');
  assert.match(mqTouch, /\.tile-pin-btn\s*\{\s*display:\s*none;\s*\}/);
  assert.doesNotMatch(mqTouch, /\.tile\.is-pinned\s+\.tile-pin-btn\s*\{\s*opacity:\s*0;\s*\}/);

  const mq640 = extractMediaBlock(styleCss, '@media (max-width: 640px)');
  assert.match(mq640, /\.tile-icon\s*\{\s*width:\s*46px;\s*height:\s*46px;/);
  assert.match(mq640, /#cmd-input\s*\{\s*font-size:\s*16px;\s*\}/);

  // trinity-bar.css pre-upgrade placeholder matches 87x40 circular controls
  const trinityCss = fs.readFileSync(path.join(SHELL_UI, 'trinity-bar.css'), 'utf8');
  assert.match(trinityCss, /min-width:\s*87px;\s*min-height:\s*40px;/);

  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const dateEl = new NodeCtor('div'); dateEl.id = 'home-date'; byId.set('home-date', dateEl);
  const greetEl = new NodeCtor('h1'); greetEl.id = 'home-greeting-text'; byId.set('home-greeting-text', greetEl);
  const cmdBar = new NodeCtor('div'); cmdBar.id = 'cmd-bar'; cmdBar.getBoundingClientRect = () => ({ bottom: 260 }); byId.set('cmd-bar', cmdBar);
  const cmdRes = new NodeCtor('div'); cmdRes.id = 'cmd-results'; cmdRes.style.display = ''; byId.set('cmd-results', cmdRes);
  sandbox.window.visualViewport = { height: 480 };
  vm.runInContext(`positionCmdResults();`, sandbox);
  assert.equal(cmdRes.style.maxHeight, '204px', 'positionCmdResults clamps dropdown maxHeight to remaining visualViewport height');

  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 9, 15, 0));`, sandbox);
  assert.equal(dateEl.textContent, 'Saturday, Dec 19');
  assert.equal(greetEl.textContent, 'Good morning');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 11, 59, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good morning');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 12, 0, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good afternoon');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 14, 0, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good afternoon');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 16, 59, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good afternoon');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 17, 0, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good evening');
  vm.runInContext(`updateHomeGreeting(new Date(2026, 11, 19, 20, 30, 0));`, sandbox);
  assert.equal(greetEl.textContent, 'Good evening');

  vm.runInContext(`
    widgetData = {
      orrery: { badge: { text: '3 active', tone: 'green' } },
      paused: { badge: { text: '9 stale', tone: 'amber' } }
    };
  `, sandbox);

  const tile = vm.runInContext(`
    buildTile({
      name: 'orrery',
      title: 'Orrery',
      info: 'Situations, tasks, and working memory',
      kind: 'app',
      color: '#2f855a',
      href: '/apps/orrery'
    })
  `, sandbox);
  const lbl = tile.children.find((c) => c.classList.contains('tile-label'));
  const acts = tile.children.find((c) => c.classList.contains('tile-actions'));
  const link = tile.children.find((c) => c.classList.contains('tile-link'));

  assert.ok(lbl.children.some((c) => c.classList.contains('tile-chip') && c.textContent === '3 active'),
    'widget badge chip should render cleanly inside .tile-label');
  assert.ok(!acts.children.some((c) => c.classList.contains('tile-chip')),
    '.tile-actions should only carry corner buttons so they stay clear of the centered icon');
  assert.equal(link.title, 'Orrery \u00b7 Situations, tasks, and working memory');
  assert.equal(link.getAttribute('aria-label'), 'Orrery');

  // Empty info falls back to full title for tooltip so ellipsised names stay readable on hover
  const noInfoTile = vm.runInContext(`
    buildTile({
      name: 'longapp',
      title: 'Very Long Application Name',
      kind: 'app',
      href: '/apps/longapp'
    })
  `, sandbox);
  const noInfoLink = noInfoTile.children.find((c) => c.classList.contains('tile-link'));
  assert.equal(noInfoLink.title, 'Very Long Application Name');

  // Suspended tile without href suppresses stale widget badge, shows Suspended pill, and sets container title
  const pausedTile = vm.runInContext(`
    buildTile({
      name: 'paused',
      title: 'Paused App',
      info: 'Paused description',
      kind: 'app',
      suspended: true
    })
  `, sandbox);
  const pausedLbl = pausedTile.children.find((c) => c.classList.contains('tile-label'));
  assert.ok(!pausedLbl.children.some((c) => c.classList.contains('tile-chip')));
  assert.ok(pausedLbl.children.some((c) => c.classList.contains('tile-suspended')));
  assert.equal(pausedTile.title, 'Paused App \u00b7 Paused description');
});
