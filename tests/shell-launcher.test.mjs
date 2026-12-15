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
