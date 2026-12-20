import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL_UI = path.join(ROOT, 'desk/gub/nex/shell/ui');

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
    addEventListener() {}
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
    'tiles', 'tiles-top', 'loading-tile', 'hidden-btn',
    'bell', 'bell-count', 'bell-backdrop', 'bell-notes', 'bell-ack-all',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status',
    'edit-close', 'edit-save', 'edit-raw', 'edit-edit', 'edit-uninstall',
    'edit-hide', 'edit-preview', 'edit-preview-title', 'edit-fields',
    'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick',
    'f-image', 'f-kind', 'peer-ship', 'peer-suggest', 'peer-lists',
    'get-backdrop', 'get-panel', 'get-title', 'pref-solo'
  ]) {
    reg(id);
  }

  const tileTabs = reg('tile-tabs');
  const mkTab = (kind, label, hidden) => {
    const b = new Node('button');
    b.className = kind === 'app' ? 'ttab active' : 'ttab';
    b.setAttribute('data-kind', kind);
    b.textContent = label;
    if (hidden) b.style.display = 'none';
    tileTabs.appendChild(b);
    return b;
  };
  mkTab('app', 'Apps', false);
  mkTab('suite', 'Suites', true);
  mkTab('utility', 'Utilities', false);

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
    window: { requestIdleCallback: () => {} },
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

test('home.html cleans up category labels and removes Other tab', () => {
  assert.match(homeHtml, /data-kind="app"[^>]*>Apps</);
  assert.match(homeHtml, /data-kind="suite"[^>]*style="display:none"[^>]*>Suites</);
  assert.match(homeHtml, /data-kind="utility"[^>]*>Utilities</);
  assert.doesNotMatch(homeHtml, /data-kind="other"/);
  assert.doesNotMatch(homeHtml, /<option value="other">/);
  assert.match(homeHtml, /<option value="utility">Utilities<\/option>/);
  assert.doesNotMatch(homeHtml, /Boiler Room/);
  assert.ok(homeHtml.indexOf('data-kind="app"') < homeHtml.indexOf('data-kind="suite"'));
  assert.ok(homeHtml.indexOf('data-kind="suite"') < homeHtml.indexOf('data-kind="utility"'));
});

test('empty suites (such as empty Groundwire Suite) are always hidden and hide Suites tab', () => {
  const { sandbox, document } = makeDom();
  vm.runInContext(`
    prefs = { 'hide-solo-suites': true };
    deskCards = [
      { name: 'gw-suite.desk', title: 'Groundwire Suite', info: '' },
      { name: 'calendar.desk', title: 'Calendar', info: '' }
    ];
    allTiles = [
      { name: 'calendar/calendar.json', title: 'Calendar', kind: 'app', root: '/apps/shell/desks/calendar.desk/desk/data/calendar.cal' }
    ];
    tilesState = 'ready';
    paintTiles();
  `, sandbox);

  assert.equal(vm.runInContext('suitesShown().length', sandbox), 0);
  const suiteBtn = document.querySelector('#tile-tabs .ttab[data-kind="suite"]');
  assert.equal(suiteBtn.style.display, 'none');

  // Even when Show single-app suites is enabled, empty Groundwire Suite stays hidden
  vm.runInContext(`
    prefs['hide-solo-suites'] = false;
    paintTiles();
  `, sandbox);
  const shown = vm.runInContext('suitesShown().map(function(d){ return d.name; })', sandbox);
  assert.deepEqual(Array.from(shown), ['calendar.desk']);
  assert.equal(suiteBtn.style.display, '');
});

test('multi-app suites show the Suites tab; emptying falls back to Apps', () => {
  const { sandbox, document } = makeDom();
  vm.runInContext(`
    prefs = { 'hide-solo-suites': true };
    deskCards = [
      { name: 'gw-suite.desk', title: 'Groundwire Suite', info: '' },
      { name: 'pack.desk', title: 'App Pack', info: '' }
    ];
    allTiles = [
      { name: 'pack/a.json', title: 'App A', kind: 'app', root: '/apps/shell/desks/pack.desk/desk/data/a.app' },
      { name: 'pack/b.json', title: 'App B', kind: 'app', root: '/apps/shell/desks/pack.desk/desk/data/b.app' }
    ];
    tilesState = 'ready';
    setTileTab('suite');
  `, sandbox);

  const suiteBtn = document.querySelector('#tile-tabs .ttab[data-kind="suite"]');
  assert.equal(suiteBtn.style.display, '');
  assert.equal(vm.runInContext('tileTab', sandbox), 'suite');
  assert.deepEqual(
    Array.from(vm.runInContext('suitesShown().map(function(d){ return d.name; })', sandbox)),
    ['pack.desk']
  );

  // Removing the pack's tiles hides Suites tab and falls back to Apps
  vm.runInContext(`
    allTiles = [];
    paintTiles();
  `, sandbox);
  assert.equal(suiteBtn.style.display, 'none');
  assert.equal(vm.runInContext('tileTab', sandbox), 'app');
});

test('Apps vs Utilities tab filtering segregates infrastructure from primary apps', () => {
  const { sandbox, byId } = makeDom();
  vm.runInContext(`
    prefs = { 'hide-solo-suites': true };
    deskCards = [];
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

  // Main Apps tab shows primary apps (including omitted/other kind), never infrastructure
  const appNames = byId.get('tiles').children
    .filter((c) => c.dataset.tile)
    .map((c) => c.dataset.tile);
  assert.deepEqual(appNames, ['calendar.json', 'lattice.json', 'legacy.json']);
  assert.equal(byId.get('tiles-top').children.length, 0);

  // Utilities tab shows infrastructure & utilities plus its section banner
  vm.runInContext(`setTileTab('utility');`, sandbox);
  const utilityNames = byId.get('tiles').children
    .filter((c) => c.dataset.tile)
    .map((c) => c.dataset.tile);
  assert.deepEqual(utilityNames, ['explorer', 'forge', 'gabulote', 'gevolut', 'trunk']);
  assert.match(byId.get('tiles-top').textContent, /Utilities.*Infrastructure & system utilities/);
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

test('Bento Today surface, Utilities dock, command filter, and mobile breakpoints wire cleanly', () => {
  assert.match(homeHtml, /id="bento-grid"/);
  assert.match(homeHtml, /id="cmd-input"/);
  assert.match(homeHtml, /id="utilities-dock"/);
  assert.match(homeHtml, /id="theme-btn"/);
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
  add('utilities-dock');
  add('utilities-strip');

  vm.runInContext(`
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

  // Bento grid rendered app widget + permissions attention + inbox + ship pulse = 4 cards
  assert.equal(byId.get('bento-grid').children.length, 3);
  assert.match(byId.get('bento-grid').textContent, /Orrery/);
  assert.match(byId.get('bento-grid').textContent, /Inbox[\s\S]*calendar[\s\S]*Review/);
  assert.match(byId.get('bento-grid').textContent, /Ship Pulse/);

  // Utilities dock visible on Apps tab with Forge pill
  assert.equal(byId.get('utilities-dock').style.display, '');
  assert.match(byId.get('utilities-strip').textContent, /Forge/);

  // Command search filters apps live
  vm.runInContext(`cmdQuery = 'cal'; paintTiles();`, sandbox);
  const filteredApps = byId.get('tiles').children.filter((c) => c.classList.contains('tile')).map((c) => c.dataset.tile);
  assert.deepEqual(filteredApps, ['calendar']);

  // Switching to Utilities tab hides Utilities dock to avoid duplication
  vm.runInContext(`cmdQuery = ''; setTileTab('utility');`, sandbox);
  assert.equal(byId.get('utilities-dock').style.display, 'none');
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
  add('utilities-dock');
  add('utilities-strip');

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
  assert.equal(grid.children.length, 2); // Safe App widget + Ship Pulse (empty Inbox hides)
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
  // Stale widget data deleted (M6), and flushing clearDragUI() repaints grid down to Inbox + Ship Pulse
  assert.equal(vm.runInContext(`'safe' in widgetData`, sandbox), false);
  vm.runInContext(`clearDragUI();`, sandbox);
  assert.equal(vm.runInContext(`pendingWidgetRepaint`, sandbox), false);
  assert.equal(byId.get('bento-grid').children.length, 1);
});

test('search spans apps and utilities across tabs, Ship Pulse avoids stale defaults, and UI/CSS review fixes hold', () => {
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
  add('utilities-dock');
  add('utilities-strip');

  vm.runInContext(`
    prefs = { 'hide-solo-suites': false };
    deskCards = [{ name: 'pack.desk', title: 'Pack', info: '' }];
    bellNotes = [{ id: 'n1', app: 'mail', created_ms: Date.now(), mack: null, metadata: { title: 'Hello' } }];
    renderTiles([
      { name: 'pack/a.json', title: 'Alpha App', kind: 'app', root: '/apps/shell/desks/pack.desk/desk/data/a', color: '#2f855a', href: '/apps/a' },
      { name: 'forge', title: 'Forge', kind: 'utility', own: true, color: '#272b36', href: '/grubbery/forge' }
    ]);
  `, sandbox);

  // M6: Before update-window loads, Ship Pulse reports Unknown + Ready (not Always open / Online)
  const gridText = byId.get('bento-grid').textContent;
  assert.match(gridText, /Unknown/);
  assert.match(gridText, /Ready/);
  assert.doesNotMatch(gridText, /Always open/);

  // LOW: Inbox rows are keyboard-accessible <button type="button">
  const inboxButtons = [];
  const findBtns = (n) => {
    if (n.tagName === 'button' && n.classList.contains('bento-row')) inboxButtons.push(n);
    for (const c of n.children) findBtns(c);
  };
  findBtns(byId.get('bento-grid'));
  assert.equal(inboxButtons.length, 1);
  assert.equal(inboxButtons[0].type, 'button');

  // M7: Searching from Suites tab still finds both apps and utilities and hides duplicate dock
  vm.runInContext(`setTileTab('suite'); cmdQuery = 'forge'; paintTiles();`, sandbox);
  const suiteSearch = byId.get('tiles').children.filter((c) => c.dataset.tile).map((c) => c.dataset.tile);
  assert.deepEqual(suiteSearch, ['forge']);
  assert.equal(byId.get('utilities-dock').style.display, 'none');

  // M7: Searching from Utilities tab still finds Apps
  vm.runInContext(`setTileTab('utility'); cmdQuery = 'alpha'; paintTiles();`, sandbox);
  const utilSearch = byId.get('tiles').children.filter((c) => c.dataset.tile).map((c) => c.dataset.tile);
  assert.deepEqual(utilSearch, ['pack/a.json']);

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
  assert.match(homeHtml, /class="picker-left"[\s\S]*?id="hidden-btn"/);

  // N1: Suite cards wrap .tile-bg inside .tile-icon so .tile-label stays readable
  const suiteCard = vm.runInContext(
    `buildSuite({ name: 'pack.desk', title: 'Pack', color: '#2b6cb0', icon: '/pack.png' }, [])`,
    sandbox
  );
  const suiteIco = suiteCard.children.find((c) => c.classList.contains('tile-icon'));
  assert.ok(suiteIco, 'suite card should wrap artwork in .tile-icon');
  assert.ok(suiteIco.children.some((c) => c.classList.contains('tile-bg')), 'suite .tile-bg should live inside .tile-icon');
  assert.ok(!suiteCard.children.some((c) => c.classList.contains('tile-bg')), 'suite .tile-bg must not be a direct child of card');
  const suiteImg = suiteIco.querySelector('img');
  suiteImg.onerror.call(suiteImg);
  assert.equal(suiteCard.classList.contains('has-img'), false);
  assert.equal(suiteCard.classList.contains('loaded'), true);
});

test('command bar Enter on zero-match query never opens stale utilities (N2)', () => {
  const { sandbox, byId } = makeDom();
  const NodeCtor = byId.get('tiles').constructor;
  const listeners = {};
  const cmdInput = new NodeCtor('input');
  cmdInput.id = 'cmd-input';
  cmdInput.addEventListener = (ev, fn) => { listeners[ev] = fn; };
  byId.set('cmd-input', cmdInput);
  const cmdClear = new NodeCtor('button');
  cmdClear.id = 'cmd-clear';
  byId.set('cmd-clear', cmdClear);
  const dock = new NodeCtor('div');
  dock.id = 'utilities-dock';
  byId.set('utilities-dock', dock);
  const strip = new NodeCtor('div');
  strip.id = 'utilities-strip';
  byId.set('utilities-strip', strip);

  // Re-run app.js in a fresh sandbox that already has cmd-input + utilities-strip wired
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
  // Utilities strip now has Forge rendered before search
  assert.equal(strip.children.length, 1);

  // Type a zero-match query and press Enter
  cmdInput.value = 'zzzz-no-match';
  listeners.input();
  listeners.keydown({ key: 'Enter' });
  assert.equal(opened.length, 0, 'Enter on empty search must not launch stale hidden utility');

  // Type a matching utility query and press Enter — launches it with noopener
  cmdInput.value = 'forge';
  listeners.input();
  listeners.keydown({ key: 'Enter' });
  assert.deepEqual(opened, [{ u: '/grubbery/forge', t: '_blank', f: 'noopener' }]);
});
