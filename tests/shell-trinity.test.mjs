import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL_UI = path.join(ROOT, 'desk/gub/nex/shell/ui');

const trinityJs = fs.readFileSync(path.join(SHELL_UI, 'trinity-bar.js'), 'utf8');
const trinityCss = fs.readFileSync(path.join(SHELL_UI, 'trinity-bar.css'), 'utf8');
const homeHtml = fs.readFileSync(path.join(SHELL_UI, 'home.html'), 'utf8');
const permitsHtml = fs.readFileSync(path.join(SHELL_UI, 'permits.html'), 'utf8');
const appJs = fs.readFileSync(path.join(SHELL_UI, 'app.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(SHELL_UI, 'style.css'), 'utf8');
const shellHoon = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell.hoon'), 'utf8');

// Minimal Shadow DOM + CustomElement harness so we can mount and exercise
// <grubbery-topbar> and <grubbery-trinity> directly in Node with zero deps.
function makeWebComponentEnv(fetchImpl) {
  const VOID = new Set(['input', 'img', 'br', 'hr', 'meta', 'link']);

  function decodeEnt(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  class ClassList {
    constructor(el) { this.el = el; }
    _set() { return new Set(String(this.el._attrs.class || '').split(/\s+/).filter(Boolean)); }
    _save(s) { this.el._attrs.class = Array.from(s).join(' '); }
    add(...cs) { const s = this._set(); cs.forEach((c) => { if (c) s.add(c); }); this._save(s); }
    remove(...cs) { const s = this._set(); cs.forEach((c) => s.delete(c)); this._save(s); }
    contains(c) { return this._set().has(c); }
    toggle(c, force) {
      const s = this._set();
      const on = force === undefined ? !s.has(c) : !!force;
      if (on) s.add(c); else s.delete(c);
      this._save(s);
      return on;
    }
  }

  class DomNode {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag || 'div').toUpperCase();
      this._attrs = {};
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.dataset = {};
      this.classList = new ClassList(this);
      this._listeners = {};
      this._text = '';
      this.value = '';
      this.disabled = false;
      this.scrollTop = 0;
      this.scrollHeight = 0;
    }
    get id() { return this._attrs.id || ''; }
    set id(v) { this._attrs.id = String(v); }
    get className() { return this._attrs.class || ''; }
    set className(v) { this._attrs.class = String(v); }
    get href() { return this._attrs.href || ''; }
    set href(v) { this._attrs.href = String(v); }
    get title() { return this._attrs.title || ''; }
    set title(v) { this._attrs.title = String(v); }
    get textContent() {
      if (!this.children.length) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = v == null ? '' : String(v);
    }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) {
      this.children = [];
      this._text = '';
      this._html = String(v || '');
      parseHtml(this, this._html);
    }
    setAttribute(k, v) {
      const prev = this._attrs[k] ?? null;
      this._attrs[k] = String(v);
      if (k.startsWith('data-') && k !== 'data-theme') {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = String(v);
      }
      if (typeof this.attributeChangedCallback === 'function') {
        const obs = this.constructor.observedAttributes || [];
        if (obs.includes(k)) this.attributeChangedCallback(k, prev, String(v));
      }
    }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k); }
    removeAttribute(k) {
      const prev = this._attrs[k] ?? null;
      delete this._attrs[k];
      if (typeof this.attributeChangedCallback === 'function') {
        const obs = this.constructor.observedAttributes || [];
        if (obs.includes(k)) this.attributeChangedCallback(k, prev, null);
      }
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    addEventListener(ev, fn) {
      (this._listeners[ev] = this._listeners[ev] || []).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this._listeners[ev];
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }
    dispatchEvent(evt) {
      evt.target = evt.target || this;
      const list = (this._listeners[evt.type] || []).slice();
      for (const fn of list) fn.call(this, evt);
      if (evt.bubbles && this.parentNode && this.parentNode.dispatchEvent) {
        this.parentNode.dispatchEvent(evt);
      }
      return !evt.defaultPrevented;
    }
    click() {
      const ev = new FakeEvent('click', { bubbles: true, cancelable: true });
      return this.dispatchEvent(ev);
    }
    focus() { this._focused = true; }
    blur() { this._focused = false; }
    getBoundingClientRect() { return { top: 8, bottom: 44, left: 880, right: 980, width: 100, height: 36 }; }
    getElementById(id) {
      for (const c of this.children) {
        if (c.id === id) return c;
        const found = c.getElementById(id);
        if (found) return found;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (matchesSel(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    attachShadow() {
      this.shadowRoot = new DomNode('#shadow-root');
      return this.shadowRoot;
    }
    cloneNode(deep) {
      const copy = new DomNode(this.tagName);
      copy._attrs = Object.assign({}, this._attrs);
      copy.dataset = Object.assign({}, this.dataset);
      copy._text = this._text;
      if (deep) {
        for (const c of this.children) copy.appendChild(c.cloneNode(true));
      }
      return copy;
    }
  }

  function matchesSel(node, sel) {
    if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
    if (sel.startsWith('#')) return node.id === sel.slice(1);
    const attrM = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(sel);
    if (attrM) {
      return attrM[2] !== undefined ? node.getAttribute(attrM[1]) === attrM[2] : node.hasAttribute(attrM[1]);
    }
    return node.tagName === sel.toUpperCase();
  }

  function parseHtml(parent, html) {
    // Strip <style>...</style> blocks before parsing markup
    const cleaned = String(html || '').replace(/<style>[\s\S]*?<\/style>/gi, '');
    const stack = [parent];
    const tokenRe = /<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = tokenRe.exec(cleaned))) {
      const cur = stack[stack.length - 1];
      if (m[1]) {
        const closeTag = m[1].toUpperCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === closeTag) { stack.length = i; break; }
        }
      } else if (m[2]) {
        const el = new DomNode(m[2]);
        const attrStr = m[3] || '';
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
        let a;
        while ((a = attrRe.exec(attrStr))) {
          const val = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '';
          el.setAttribute(a[1], decodeEnt(val));
        }
        cur.appendChild(el);
        if (!m[4] && !VOID.has(m[2].toLowerCase())) stack.push(el);
      } else if (m[5]) {
        const txt = decodeEnt(m[5]);
        if (txt) {
          const tn = new DomNode('#text');
          tn._text = txt;
          cur.appendChild(tn);
        }
      }
    }
  }

  class FakeEvent {
    constructor(type, opts = {}) {
      this.type = type;
      this.bubbles = !!opts.bubbles;
      this.composed = !!opts.composed;
      this.cancelable = !!opts.cancelable;
      this.detail = opts.detail;
      this.defaultPrevented = false;
    }
    preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  }

  const registry = new Map();
  const docListeners = {};
  const winListeners = {};
  const storage = new Map();
  const clipboardWrites = [];
  const docEl = new DomNode('html');
  const body = new DomNode('body');
  const document = {
    documentElement: docEl,
    body,
    createElement: (tag) => {
      if (tag === 'template') {
        const t = new DomNode('template');
        t.content = new DomNode('#fragment');
        Object.defineProperty(t, 'innerHTML', {
          set(v) { t.content.innerHTML = v; },
          get() { return t.content.innerHTML; }
        });
        return t;
      }
      const Ctor = registry.get(String(tag).toLowerCase());
      if (Ctor) {
        const inst = new Ctor();
        inst.tagName = String(tag).toUpperCase();
        return inst;
      }
      return new DomNode(tag);
    },
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    removeEventListener: (ev, fn) => {
      const list = docListeners[ev];
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    }
  };

  const sandbox = {
    HTMLElement: DomNode,
    CustomEvent: FakeEvent,
    customElements: {
      define: (name, ctor) => registry.set(name, ctor),
      get: (name) => registry.get(name)
    },
    document,
    location: { pathname: '/apps/calendar', href: 'https://ship.test/apps/calendar' },
    innerWidth: 1200,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    navigator: {
      clipboard: {
        writeText: (txt) => { clipboardWrites.push(txt); return Promise.resolve(); }
      }
    },
    fetch: fetchImpl || (() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })),
    addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    removeEventListener: (ev, fn) => {
      const list = winListeners[ev];
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatchEvent: (ev) => {
      for (const fn of (winListeners[ev.type] || []).slice()) fn(ev);
      return true;
    },
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {},
    clearInterval: () => {},
    console, Promise, Date, Object, Array, String, Number, Math, JSON,
    encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(trinityJs, sandbox, { filename: 'trinity-bar.js' });
  return { sandbox, document, docEl, docListeners, winListeners, storage, clipboardWrites, FakeEvent };
}

test('trinity-bar.js compiles cleanly and shell.hoon serves trinity-bar.{js,css} with utility seeds', () => {
  assert.doesNotThrow(() => new vm.Script(trinityJs, { filename: 'trinity-bar.js' }));
  assert.match(trinityCss, /--gtb-height:/);
  assert.match(trinityCss, /grubbery-topbar/);
  assert.match(trinityCss, /grubbery-trinity/);

  // shell.hoon imports, loads, and serves both Trinity assets with right content types
  assert.match(shellHoon, /\/<\s+trinity-bar-js\s+shell\/ui\/trinity-bar\.js/);
  assert.match(shellHoon, /\/<\s+trinity-bar-css\s+shell\/ui\/trinity-bar\.css/);
  assert.match(shellHoon, /\[%over %& \[\/ui %'trinity-bar\.js'\] \[\[\/ %mime\] trinity-bar-js\]\]/);
  assert.match(shellHoon, /\[%over %& \[\/ui %'trinity-bar\.css'\] \[\[\/ %mime\] trinity-bar-css\]\]/);
  assert.match(shellHoon, /\?=\(\[%'trinity-bar\.js' ~\] suffix\)/);
  assert.match(shellHoon, /\?=\(\[%'trinity-bar\.css' ~\] suffix\)/);

  // seed-tile-kinds block specifically includes long-tail utilities Hawk, Terminal, Obelisk
  const seedBlock = shellHoon.match(/\+\+\s+seed-tile-kinds[\s\S]*?\|=\(n=@t \[n s\+'utility'\]\)/);
  assert.ok(seedBlock, 'seed-tile-kinds arm found in shell.hoon');
  assert.match(seedBlock[0], /'hawk'/);
  assert.match(seedBlock[0], /'terminal'/);
  assert.match(seedBlock[0], /'webterm'/);
  assert.match(seedBlock[0], /'obelisk'/);

  // home.html and permits.html both mount the shared component (with fallback on Home)
  assert.match(homeHtml, /href="\/apps\/grubbery\/trinity-bar\.css"/);
  assert.match(homeHtml, /src="\/apps\/grubbery\/trinity-bar\.js"/);
  assert.match(homeHtml, /<grubbery-trinity\b[^>]*id="trinity-bar"[^>]*allow-manage/);
  assert.match(homeHtml, /class="trinity-fallback"/);
  assert.match(homeHtml, /id="call-btn"/);
  assert.match(homeHtml, /id="pinned-section"/);
  assert.doesNotMatch(homeHtml, /id="daily-actions"/);
  assert.doesNotMatch(homeHtml, /id="ship-avatar"/);
  assert.match(homeHtml, /id="helper-title"[^>]*>Ask AI</);
  assert.match(homeHtml, /id="ask-view"/);
  assert.match(homeHtml, /id="ask-usage-dock"/);
  assert.match(permitsHtml, /href="\/apps\/grubbery\/trinity-bar\.css"/);
  assert.match(permitsHtml, /src="\/apps\/grubbery\/trinity-bar\.js"/);
  assert.match(permitsHtml, /<grubbery-trinity\b[^>]*active-href="\/apps\/grubbery\/permits"/);

  // helper-prompt.md documents the assistant (configurable name), 3x3 App Drawer, and Pinned Apps


  // Prose/comment convention: no em-dashes in new Trinity files or docs
  assert.doesNotMatch(trinityJs, /\u2014/);
  assert.doesNotMatch(trinityCss, /\u2014/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'docs/trinity-topbar.md'), 'utf8'), /\u2014/);
});

test('Trinity pure helpers partition the 3x3 App Matrix, match active apps, sanitize URLs/markdown, and format assistant titles', () => {
  const { sandbox } = makeWebComponentEnv();
  const T = sandbox.grubberyTrinity;
  assert.ok(T, 'window.grubberyTrinity exported');

  // 3x3 matrix partitioning & ordering
  const tiles = [
    { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', href: '/apps/calendar' },
    { name: 'lattice', title: 'Lattice', info: 'Wiki & memory', kind: 'app', href: '/apps/lattice/rune' },
    { name: 'auspex', title: 'Auspex', info: 'Email', kind: 'app', href: '/apps/auspex' },
    { name: 'hawk', title: 'Hawk', info: 'Hoon notebook', kind: 'utility', href: '/apps/hawk' },
    { name: 'terminal', title: 'Terminal', info: 'Dojo shell', kind: 'utility', href: '/apps/webterm' },
    { name: 'obelisk', title: 'Obelisk', info: 'SQL database', kind: 'utility', href: '/apps/obelisk' },
    { name: 'secret', title: 'Secret', info: 'Hidden app', kind: 'app', hidden: true, href: '/apps/secret' }
  ];
  const partitioned = T.partitionMatrixTiles(tiles, { pinned: ['lattice'], order: ['auspex', 'calendar'] }, '');
  assert.deepEqual(Array.from(partitioned.apps.map((t) => t.name)), ['lattice', 'auspex', 'calendar']);
  assert.deepEqual(Array.from(partitioned.utilities.map((t) => t.name)), ['hawk', 'obelisk', 'terminal']);

  // Filtering searches across apps, utilities, and hidden tiles
  const filtered = T.partitionMatrixTiles(tiles, {}, 'obelisk');
  assert.equal(filtered.apps.length, 0);
  assert.deepEqual(Array.from(filtered.utilities.map((t) => t.name)), ['obelisk']);

  const hiddenMatch = T.partitionMatrixTiles(tiles, {}, 'secret');
  assert.deepEqual(Array.from(hiddenMatch.apps.map((t) => t.name)), ['secret']);

  // Active tile matching handles subpaths in either direction without false-matching /apps/grubbery on /apps/grubbery/permits
  assert.equal(T.isActiveTile({ href: '/apps/lattice' }, '/apps/lattice/rune/home'), true);
  assert.equal(T.isActiveTile({ href: '/apps/lattice/rune' }, '/apps/lattice'), true);
  assert.equal(T.isActiveTile({ href: '/apps/calendar' }, '/apps/calendar'), true);
  assert.equal(T.isActiveTile({ href: '/apps/grubbery' }, '/apps/grubbery'), true);
  assert.equal(T.isActiveTile({ href: '/apps/grubbery' }, '/apps/grubbery/permits'), false);
  assert.equal(T.isActiveTile({ href: '/' }, '/apps/lattice'), false);

  // URL, patp, dollar-amount, and Markdown XSS hardening
  assert.equal(T.safeUrl('/apps/lattice'), true);
  assert.equal(T.safeUrl('https://urbit.org'), true);
  assert.equal(T.safeUrl('javascript:alert(1)'), false);
  assert.equal(T.safeUrl('data:text/html,<svg onload=alert(1)>'), false);
  assert.equal(T.safeUrl('//evil.example/x'), false);
  assert.equal(T.safeUrl('/\\evil.example/x'), false);
  assert.equal(T.safeUrl('\\\\evil.example/x'), false);
  const md = T.renderMarkdown('Check [Permits](/apps/grubbery/permits), [bs](/\\evil.com) and [bad](javascript:alert(1)) & `<script>`');
  assert.match(md, /<a href="\/apps\/grubbery\/permits">Permits<\/a>/);
  assert.doesNotMatch(md, /javascript:/);
  assert.doesNotMatch(md, /evil\.com/);
  assert.match(md, /<code>&lt;script&gt;<\/code>/);

  assert.equal(T.isValidPatp('~zod'), true);
  assert.equal(T.isValidPatp('~sampel-palnet'), true);
  assert.equal(T.isValidPatp('~mister-botter-dozzod-nisfeb'), true);
  assert.equal(T.isValidPatp('~abc'), false);
  assert.equal(T.isValidPatp('~abcdef-ghijkl'), false);
  assert.equal(T.isValidPatp('hello world'), false);
  assert.equal(T.isValidPatp('~1234'), false);
  assert.equal(T.isValidPatp(''), false);

  assert.equal(T.parseDollarsToMicro('$5'), 5000000);
  assert.equal(T.parseDollarsToMicro('12.50'), 12500000);
  assert.equal(T.parseDollarsToMicro('5abc'), null);
  assert.equal(T.parseDollarsToMicro('1e9'), null);
  assert.equal(T.parseDollarsToMicro('99999'), null);
  assert.equal(T.parseDollarsToMicro('-5'), null);

  // Custom assistant name renders "Ask <Name>" while default "Assistant" renders "Ask AI"
  assert.equal(T.assistantTitle(''), 'Ask AI');
  assert.equal(T.assistantTitle('Assistant'), 'Ask AI');
  assert.equal(T.assistantTitle('Nova'), 'Ask Nova');
  assert.equal(T.resolveDailyActions, undefined, 'dead resolveDailyActions helper removed');
});

test('<grubbery-topbar> renders App Drawer + Profile controls (no AI icon), pinning, hidden management, theme sync, and Billing quick top-up modal', async () => {
  const fetchCalls = [];
  const env = makeWebComponentEnv((url, opts) => {
    fetchCalls.push({ url, opts });
    if (url === '/apps/grubbery/helper/stream' || url === '/apps/grubbery/helper/ask') {
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: () => Promise.resolve({ answer: 'Open [Permissions](/apps/grubbery/permits).', model: 'claude-sonnet' })
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
  });

  const bar = env.document.createElement('grubbery-topbar');
  bar.setAttribute('app', 'Calendar');
  bar.setAttribute('active-href', '/apps/calendar');
  bar.setAttribute('no-auto-fetch', '');
  bar.connectedCallback();

  // Verify the 2 persistent upper-right controls (AI icon dropped everywhere): Matrix and Profile
  const trinityBtns = bar.shadowRoot.querySelectorAll('[data-trinity]');
  assert.deepEqual(trinityBtns.map((b) => b.getAttribute('data-trinity')), ['matrix', 'profile']);
  assert.equal(bar.$('gtb-ai-btn'), null, 'top-right AI sparkle icon is removed');
  assert.equal(bar.$('gtb-app-name').textContent, 'Calendar');

  // Inject live ship data (including a hidden tile)
  bar.setData({
    ship: '~sampel-palnet',
    profile: { nickname: 'Alice', color: '#5b46c4', avatar: '' },
    tiles: [
      { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', href: '/apps/calendar', color: '#2b6cb0' },
      { name: 'lattice', title: 'Lattice', info: 'Wiki', kind: 'app', href: '/apps/lattice/rune', color: '#5b46c4', root: '/apps/lattice' },
      { name: 'hawk', title: 'Hawk', info: 'Notebook', kind: 'utility', href: '/apps/hawk', color: '#272b36' },
      { name: 'terminal', title: 'Terminal', info: 'Dojo', kind: 'utility', href: '/apps/webterm', color: '#272b36' },
      { name: 'obelisk', title: 'Obelisk', info: 'SQL', kind: 'utility', href: '/apps/obelisk', color: '#272b36' },
      { name: 'secret', title: 'Secret', info: 'Hidden app', kind: 'app', hidden: true, href: '/apps/secret', color: '#333333' }
    ],
    prefs: { pinned: ['lattice'] },
    pendingAsks: { '/apps/lattice': true },
    pendingCount: 1,
    unreadInbox: 2,
    helperStatus: {
      ready: true, configured: true, funded: true, free: false,
      balance_micro: 4820000, balance_text: '$4.82', mode: 'proxy', vendor: '~nisfeb', model: 'claude-sonnet'
    }
  });

  // Profile button reflects nickname initial, alert pip, and dynamic aria-label
  assert.equal(bar.$('gtb-avatar-wrap').textContent, 'A');
  assert.equal(bar.$('gtb-profile-pip').classList.contains('show'), true);
  assert.equal(bar.$('gtb-profile-pip').classList.contains('warn'), true);
  assert.match(bar.$('gtb-profile-btn').getAttribute('aria-label'), /1 permission pending, 2 unread/);

  // Narrow viewport clamps 3x3 App Matrix left >= 10px instead of overflowing off-screen
  env.sandbox.innerWidth = 360;
  bar.$('gtb-matrix-btn').getBoundingClientRect = () => ({ top: 8, bottom: 44, left: 268, right: 304, width: 36, height: 36 });
  bar.$('gtb-matrix-btn').click();
  assert.equal(bar.$('gtb-matrix-pop').classList.contains('open'), true);
  assert.equal(bar.$('gtb-matrix-btn').getAttribute('aria-expanded'), 'true');
  assert.ok(parseInt(bar.$('gtb-matrix-pop').style.left, 10) >= 10, 'matrix popover stays inside left viewport margin');
  assert.ok(parseInt(bar.$('gtb-matrix-pop').style.width, 10) <= 340, 'matrix popover width fits 360px viewport');
  env.sandbox.innerWidth = 1200;
  const cells = bar.$('gtb-matrix-body').querySelectorAll('.gtb-m-cell');
  assert.equal(cells.length, 5);
  assert.equal(cells[0].dataset.tile, 'lattice');
  assert.equal(cells[1].dataset.tile, 'calendar');
  assert.equal(cells[1].classList.contains('is-active'), true);
  assert.ok(cells[0].querySelector('.gtb-m-warn'), 'pending permission app gets warning dot');
  assert.match(bar.$('gtb-matrix-body').textContent, /Hawk/);
  assert.match(bar.$('gtb-matrix-body').textContent, /Terminal/);
  assert.match(bar.$('gtb-matrix-body').textContent, /Obelisk/);

  // Pinning a tile from the 3x3 App Drawer updates state, emits trinity-pin-toggle, and POSTs to /grubbery/tiles/launcher
  const pinEvents = [];
  bar.addEventListener('trinity-pin-toggle', (e) => pinEvents.push(e.detail));
  const pinBtns = bar.$('gtb-matrix-body').querySelectorAll('.gtb-m-pin');
  const calPinBtn = pinBtns.find((b) => b.dataset.pinTile === 'calendar');
  assert.ok(calPinBtn, 'every matrix tile has a pin toggle button');
  assert.equal(calPinBtn.getAttribute('aria-pressed'), 'false');
  calPinBtn.click();
  assert.equal(pinEvents.length, 1);
  assert.equal(pinEvents[0].name, 'calendar');
  assert.equal(pinEvents[0].pinned, true);
  assert.deepEqual(Array.from(pinEvents[0].pinnedList), ['lattice', 'calendar']);
  assert.ok(fetchCalls.some((c) => c.url === '/grubbery/tiles/launcher' && c.opts && JSON.stringify(JSON.parse(c.opts.body).pinned) === JSON.stringify(['lattice', 'calendar'])));

  // Hidden (1) toggle in App Drawer footer reveals hidden apps and lets user Unhide directly
  const hiddenBtn = bar.$('gtb-m-hidden');
  assert.equal(hiddenBtn.style.display, '');
  assert.match(bar.$('gtb-m-hidden-lbl').textContent, /Hidden \(1\)/);
  hiddenBtn.click();
  assert.match(bar.$('gtb-matrix-body').textContent, /Secret/);
  const unhideBtn = bar.$('gtb-matrix-body').querySelector('.gtb-m-unhide');
  assert.ok(unhideBtn, 'hidden row has Unhide button');
  unhideBtn.click();
  assert.ok(fetchCalls.some((c) => c.url === '/grubbery/tiles/visibility' && c.opts && JSON.parse(c.opts.body).name === 'secret' && JSON.parse(c.opts.body).hidden === false));
  assert.equal(hiddenBtn.style.display, 'none', 'Hidden footer button hides once no hidden tiles remain');

  // Filter inside 3x3 App Matrix narrows to Obelisk
  const filt = bar.$('gtb-matrix-filter');
  filt.value = 'obe';
  filt.dispatchEvent(new env.FakeEvent('input'));
  const filteredCells = bar.$('gtb-matrix-body').querySelectorAll('.gtb-m-cell');
  assert.equal(filteredCells.length, 1);
  assert.equal(filteredCells[0].dataset.tile, 'obelisk');

  // Opening Profile / Account closes Matrix (mutually exclusive) and shows keys, settings, billing, theme
  bar.$('gtb-profile-btn').click();
  assert.equal(bar.$('gtb-matrix-pop').classList.contains('open'), false);
  assert.equal(bar.$('gtb-profile-pop').classList.contains('open'), true);
  assert.equal(bar.$('gtb-p-nick').textContent, 'Alice');
  assert.equal(bar.$('gtb-p-ship-txt').textContent, '~sampel-palnet');
  assert.equal(bar.$('gtb-p-asks-badge').textContent, '1 pending');
  assert.equal(bar.$('gtb-p-bal-badge').textContent, '$4.82');
  assert.equal(bar.$('gtb-p-inbox-badge').textContent, '3');
  assert.match(bar.$('gtb-profile-pop').textContent, /Keys & Permissions/);
  assert.match(bar.$('gtb-profile-pop').textContent, /Settings/);
  assert.match(bar.$('gtb-profile-pop').textContent, /Billing & Subscriptions/);
  assert.match(bar.$('gtb-profile-pop').textContent, /Theme/);

  // Copy ship @p copies to clipboard
  bar.$('gtb-p-ship').click();
  assert.deepEqual(env.clipboardWrites, ['~sampel-palnet']);

  // Theme toggle updates document theme, private host attr, localStorage, launcher POST, and emits trinity-theme-change
  const themeEvents = [];
  bar.addEventListener('trinity-theme-change', (e) => themeEvents.push(e.detail.theme));
  bar.$('gtb-theme-dark').click();
  assert.equal(env.docEl.getAttribute('data-theme'), 'dark');
  assert.equal(bar.getAttribute('data-gtb-theme'), 'dark');
  assert.equal(bar.getAttribute('data-theme'), null, 'host data-theme is not polluted');
  assert.equal(env.storage.get('grubbery-theme'), 'dark');
  assert.deepEqual(themeEvents, ['dark']);
  assert.ok(fetchCalls.some((c) => c.url === '/grubbery/tiles/launcher' && c.opts && JSON.parse(c.opts.body).theme === 'dark'));

  // Standalone AI modal (programmatic / Billing quick top-up) opens, answers, and restores focus to input afterwards
  bar.openAssistant('');
  assert.equal(bar.$('gtb-profile-pop').classList.contains('open'), false);
  assert.equal(bar.$('gtb-ai-back').classList.contains('open'), true);
  const starters = bar.$('gtb-ai-body').querySelectorAll('.gtb-starter');
  assert.ok(starters.length >= 3, 'welcome mode shows starter prompts');
  bar.$('gtb-ai-input')._focused = false;
  starters[0].click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(fetchCalls.some((c) => c.url === '/apps/grubbery/helper/stream' || c.url === '/apps/grubbery/helper/ask'));
  assert.match(bar.$('gtb-ai-body').textContent, /Permissions/);
  assert.equal(bar.$('gtb-ai-input')._focused, true, 'input focus restored after response');

  // Escape closes the open panel and restores state
  for (const fn of env.docListeners.keydown || []) fn({ key: 'Escape', preventDefault: () => {} });
  assert.equal(bar.$('gtb-ai-back').classList.contains('open'), false);

  // <grubbery-trinity> defaults to mode="controls", respects no-document-theme, and supports host interception
  env.docEl.removeAttribute('data-theme');
  const tri = env.document.createElement('grubbery-trinity');
  tri.setAttribute('no-auto-fetch', '');
  tri.setAttribute('no-document-theme', '');
  tri.connectedCallback();
  assert.equal(tri.getAttribute('mode'), 'controls');
  tri.setTheme('dark', false);
  assert.equal(tri.getAttribute('data-gtb-theme'), 'dark');
  assert.equal(env.docEl.getAttribute('data-theme'), null, 'no-document-theme leaves host <html> untouched');
  let intercepted = false;
  tri.addEventListener('trinity-ai-open', (e) => { intercepted = true; e.preventDefault(); });
  tri.openAssistant('');
  assert.equal(intercepted, true);
  assert.equal(tri.$('gtb-ai-back').classList.contains('open'), false, 'preventDefault lets host app handle AI open');

  // Repeated setData() with identical data preserves avatar, matrix cells, and AI body nodes (no flicker/focus drop)
  bar.setData({ profile: { nickname: 'Alice', color: '#5b46c4', avatar: '/apps/grubbery/avatar.png' } });
  const avatarImgBefore = bar.$('gtb-avatar-wrap').children[0];
  assert.equal(avatarImgBefore.tagName, 'IMG');
  bar.$('gtb-matrix-filter').value = '';
  bar.$('gtb-matrix-btn').click();
  const matrixCellBefore = bar.$('gtb-matrix-body').querySelectorAll('.gtb-m-cell')[0];
  bar.setData({
    profile: { nickname: 'Alice', color: '#5b46c4', avatar: '/apps/grubbery/avatar.png' },
    tiles: bar._state.tiles
  });
  assert.equal(bar.$('gtb-avatar-wrap').children[0], avatarImgBefore, 'avatar <img> is preserved across identical setData');
  assert.equal(bar.$('gtb-matrix-body').querySelectorAll('.gtb-m-cell')[0], matrixCellBefore, 'matrix cells are preserved across identical setData');

  // Closing AI modal mid-checkout closes any pending pre-opened checkout tab
  let resolveCheckout;
  const pendingTab = { closed: false, document: {}, close() { this.closed = true; }, location: { replace() {} } };
  env.sandbox.open = () => pendingTab;
  env.sandbox.fetch = () => new Promise((r) => { resolveCheckout = r; });
  bar.openAssistant('');
  const aiBodyFirstBefore = bar.$('gtb-ai-body').children[0];
  bar.setData({ helperStatus: bar._state.helperStatus });
  assert.equal(bar.$('gtb-ai-body').children[0], aiBodyFirstBefore, 'AI modal body is preserved across identical setData');
  bar._startTopup({ rail: 'stripe', amount: 5000000 }, '$5.00');
  assert.equal(pendingTab.closed, false);
  bar.closePanels(false);
  assert.equal(pendingTab.closed, true, 'closing AI modal mid-checkout closes pre-opened blank tab');
  resolveCheckout({ ok: true, status: 200, json: () => Promise.resolve({ url: 'https://checkout.stripe.com/x' }) });
  await new Promise((r) => setTimeout(r, 10));

  // Explicit theme="light" attribute is respected even when prefs.theme is dark
  const forcedLight = env.document.createElement('grubbery-trinity');
  forcedLight.setAttribute('no-auto-fetch', '');
  forcedLight.setAttribute('no-document-theme', '');
  forcedLight.setAttribute('theme', 'light');
  forcedLight.connectedCallback();
  assert.equal(forcedLight.getAttribute('data-gtb-theme'), 'light');
  forcedLight.setData({ prefs: { theme: 'dark' } });
  assert.equal(forcedLight.getAttribute('data-gtb-theme'), 'light', 'explicit theme="light" is not overridden by prefs.theme');
  forcedLight.disconnectedCallback();

  // Top-up failure closes pre-opened blank tab cleanly
  const fakeTab = { closed: false, document: {}, close() { this.closed = true; }, location: { replace() {} } };
  env.sandbox.open = () => fakeTab;
  env.sandbox.fetch = () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ error: { message: 'boom' } }) });
  bar._startTopup({ rail: 'stripe', amount: 5000000 }, '$5.00');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(fakeTab.closed, true, 'failed checkout closes pre-opened blank tab');
  assert.match(bar.$('gtb-tu-status').textContent, /boom/);

  // Pinning without loaded prefs.pinned is guarded so external apps never wipe saved pins
  const unguardedBar = env.document.createElement('grubbery-topbar');
  unguardedBar.setAttribute('no-auto-fetch', '');
  unguardedBar.connectedCallback();
  unguardedBar.setData({
    tiles: [{ name: 'calendar', title: 'Calendar', kind: 'app', href: '/apps/calendar' }],
    prefs: {}
  });
  unguardedBar.$('gtb-matrix-btn').click();
  assert.equal(unguardedBar.$('gtb-matrix-body').querySelectorAll('.gtb-m-pin').length, 0,
    'pin buttons stay hidden until prefs.pinned array has loaded');
  const prevFetchForGuard = env.sandbox.fetch;
  let guardedPinPosts = 0;
  env.sandbox.fetch = () => { guardedPinPosts++; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); };
  unguardedBar._toggleMatrixPin({ name: 'calendar', title: 'Calendar', kind: 'app' });
  assert.equal(guardedPinPosts, 0, '_toggleMatrixPin refuses to overwrite missing prefs.pinned');
  assert.equal(unguardedBar._state.prefs.pinned, undefined, 'prefs.pinned stays undefined when guarded');
  env.sandbox.fetch = prevFetchForGuard;
  unguardedBar.disconnectedCallback();

  // Failed pin or unhide POST rolls back optimistic UI state, restores focus on toggle, and omits pin buttons on hidden search rows
  const rbBar = env.document.createElement('grubbery-topbar');
  rbBar.setAttribute('no-auto-fetch', '');
  rbBar.connectedCallback();
  rbBar.setData({
    tiles: [
      { name: 'calendar', title: 'Calendar', kind: 'app', href: '/apps/calendar' },
      { name: 'secret', title: 'Secret', kind: 'app', hidden: true, href: '/apps/secret' }
    ],
    prefs: { pinned: [] }
  });
  const savedFetch = env.sandbox.fetch;
  env.sandbox.fetch = () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
  rbBar.$('gtb-matrix-btn').click();
  // Searching a hidden tile in App Drawer does NOT show a misleading pin button
  rbBar.$('gtb-matrix-filter').value = 'secret';
  rbBar.$('gtb-matrix-filter').dispatchEvent(new env.FakeEvent('input'));
  assert.equal(rbBar.$('gtb-matrix-body').querySelectorAll('.gtb-m-pin').length, 0,
    'hidden tiles in search results do not show pin buttons');
  rbBar.$('gtb-matrix-filter').value = '';
  rbBar.$('gtb-matrix-filter').dispatchEvent(new env.FakeEvent('input'));

  rbBar.$('gtb-matrix-body').querySelectorAll('.gtb-m-pin')[0].click();
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), ['calendar'], 'optimistically pinned');
  const refocusedPin = rbBar.$('gtb-matrix-body').querySelectorAll('.gtb-m-pin')[0];
  assert.equal(refocusedPin._focused, true, 'focus restored to pin button after matrix re-render');
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), [], 'failed pin POST rolls back prefs.pinned');

  // Overlapping pin toggles: a stale earlier failure must not roll back a newer succeeding toggle
  const pinResolvers = [];
  env.sandbox.fetch = () => new Promise((resolve) => { pinResolvers.push(resolve); });
  rbBar._toggleMatrixPin({ name: 'calendar', title: 'Calendar', kind: 'app' }); // seq 1 -> ['calendar']
  rbBar._toggleMatrixPin({ name: 'calendar', title: 'Calendar', kind: 'app' }); // seq 2 -> []
  rbBar._toggleMatrixPin({ name: 'calendar', title: 'Calendar', kind: 'app' }); // seq 3 -> ['calendar']
  pinResolvers[2]({ ok: true, status: 200, json: () => Promise.resolve({}) });
  pinResolvers[1]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  pinResolvers[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), ['calendar'], 'stale pin failures do not roll back newer succeeding pin');

  // Multi-tile overlapping pin rollbacks always converge to the last server-confirmed list
  rbBar.setData({
    tiles: [
      { name: 'a', title: 'A', kind: 'app', href: '/apps/a' },
      { name: 'b', title: 'B', kind: 'app', href: '/apps/b' },
      { name: 'h1', title: 'H1', kind: 'app', hidden: true, href: '/apps/h1' },
      { name: 'h2', title: 'H2', kind: 'app', hidden: true, href: '/apps/h2' }
    ],
    prefs: { pinned: [] }
  });
  // Case 1: pin A, pin B, A fails then B fails -> UI restores [] (confirmed)
  const mp1 = [];
  env.sandbox.fetch = () => new Promise((resolve) => { mp1.push(resolve); });
  rbBar._toggleMatrixPin({ name: 'a', title: 'A', kind: 'app' });
  rbBar._toggleMatrixPin({ name: 'b', title: 'B', kind: 'app' });
  mp1[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  mp1[1]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), [], 'pin A + pin B both failing restores confirmed []');
  // Case 2: pin A, pin B, A fails while B is still in flight -> UI stays ['a', 'b'] (no premature flash), then B succeeds -> ['a', 'b']
  const mp2 = [];
  env.sandbox.fetch = () => new Promise((resolve) => { mp2.push(resolve); });
  rbBar._toggleMatrixPin({ name: 'a', title: 'A', kind: 'app' });
  rbBar._toggleMatrixPin({ name: 'b', title: 'B', kind: 'app' });
  mp2[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), ['a', 'b'], 'older failure while newer pin is in flight does not revert optimistic list');
  mp2[1]({ ok: true, status: 200, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), ['a', 'b'], 'newer full-list success confirms [a, b]');
  // Case 3: unpin A, pin A, both fail -> restores confirmed ['a', 'b']
  const mp3 = [];
  env.sandbox.fetch = () => new Promise((resolve) => { mp3.push(resolve); });
  rbBar._toggleMatrixPin({ name: 'a', title: 'A', kind: 'app' });
  rbBar._toggleMatrixPin({ name: 'a', title: 'A', kind: 'app' });
  mp3[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  mp3[1]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(Array.from(rbBar._state.prefs.pinned), ['a', 'b'], 'overlapping toggle pair both failing restores last confirmed list');

  // Case 4: unhide h1, unhide h2, both fail -> BOTH revert to hidden: true
  const mu1 = [];
  env.sandbox.fetch = () => new Promise((resolve) => { mu1.push(resolve); });
  rbBar._unhideMatrixTile(rbBar._state.tiles.find((t) => t.name === 'h1'));
  rbBar._unhideMatrixTile(rbBar._state.tiles.find((t) => t.name === 'h2'));
  mu1[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  mu1[1]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rbBar._state.tiles.find((t) => t.name === 'h1').hidden, true, 'h1 reverts to hidden on failure');
  assert.equal(rbBar._state.tiles.find((t) => t.name === 'h2').hidden, true, 'h2 reverts to hidden on failure');

  // Restore secret tile for single-tile unhide tests
  rbBar.setData({
    tiles: [
      { name: 'calendar', title: 'Calendar', kind: 'app', href: '/apps/calendar' },
      { name: 'secret', title: 'Secret', kind: 'app', hidden: true, href: '/apps/secret' }
    ],
    prefs: { pinned: [] }
  });
  env.sandbox.fetch = () => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
  rbBar.$('gtb-m-hidden').click();
  rbBar.$('gtb-matrix-body').querySelector('.gtb-m-unhide').click();
  assert.equal(rbBar._state.tiles.find((t) => t.name === 'secret').hidden, false, 'optimistically unhidden');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rbBar._state.tiles.find((t) => t.name === 'secret').hidden, true, 'failed unhide POST rolls back hidden state');

  // Overlapping unhide toggles: stale failure does not revert newer succeeding unhide
  const unhideResolvers = [];
  env.sandbox.fetch = () => new Promise((resolve) => { unhideResolvers.push(resolve); });
  rbBar._unhideMatrixTile(rbBar._state.tiles.find((t) => t.name === 'secret')); // seq 1
  rbBar._state.tiles.find((t) => t.name === 'secret').hidden = true;
  rbBar._unhideMatrixTile(rbBar._state.tiles.find((t) => t.name === 'secret')); // seq 2
  unhideResolvers[1]({ ok: true, status: 200, json: () => Promise.resolve({}) });
  unhideResolvers[0]({ ok: false, status: 500, json: () => Promise.resolve({}) });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rbBar._state.tiles.find((t) => t.name === 'secret').hidden, false, 'stale unhide failure does not roll back newer unhide');
  env.sandbox.fetch = savedFetch;
  rbBar.disconnectedCallback();

  // safeUrl rejects double-quotes, angle brackets, and embedded whitespace while allowing RFC-3986 apostrophes
  assert.equal(env.sandbox.grubberyTrinity.safeUrl('https://evil.com" onclick="alert(1)'), false);
  assert.equal(env.sandbox.grubberyTrinity.safeUrl('https://evil.com/<svg>'), false);
  assert.equal(env.sandbox.grubberyTrinity.safeUrl("https://cdn.example/o'brien.png"), true);
  assert.equal(env.sandbox.grubberyTrinity.safeUrl('https://example.com/ok?a=1&b=2#top'), true);

  bar.disconnectedCallback();
  tri.disconnectedCallback();
});

test('Home surface renders Pinned Apps above Today, wires App Drawer pin/unhide events, fuzzy Call dialer with Recents, and hash deep links', async () => {
  const byId = new Map();
  class ClassList {
    constructor() { this.set = new Set(); }
    add(...cs) { cs.forEach((c) => { if (c) this.set.add(c); }); }
    remove(...cs) { cs.forEach((c) => this.set.delete(c)); }
    contains(c) { return this.set.has(c); }
    toggle(c, f) { const on = f === undefined ? !this.set.has(c) : !!f; if (on) this.set.add(c); else this.set.delete(c); return on; }
  }
  class StubNode {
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
      this.value = '';
      this.checked = false;
      this.disabled = false;
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text; }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v || ''); }
    get firstChild() { return this.children[0] || null; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; }
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
    dispatch(ev, evt) { for (const fn of this._listeners[ev] || []) fn.call(this, evt || {}); }
    focus() { this._focused = true; }
    blur() { this._focused = false; }
    contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parentNode; } return false; }
    querySelectorAll() { return []; }
    querySelector() { return null; }
  }

  const root = new StubNode('body');
  const reg = (id, tag = 'div') => {
    const n = new StubNode(tag);
    n.id = id;
    byId.set(id, n);
    root.appendChild(n);
    return n;
  };
  // Deliberately omit removed legacy header & bottom-grid IDs (#ship-avatar, #daily-actions, #utilities-dock, #tile-tabs, #hidden-btn)
  // to verify app.js null-guards them cleanly in the new Pinned Home layout.
  for (const id of [
    'pinned-section', 'pinned-empty', 'pinned-add-btn', 'tiles', 'loading-tile',
    'bento-section', 'bento-grid', 'bento-subtitle',
    'cmd-bar', 'cmd-input', 'cmd-ask', 'cmd-clear', 'cmd-results', 'call-btn',
    'bell-backdrop', 'bell-notes', 'bell-ack-all',
    'profile-backdrop', 'set-menu', 'set-window', 'set-back', 'set-title', 'pref-solo', 'prof-ship', 'prof-copied',
    'me-backdrop', 'me-form', 'me-facets', 'me-saved',
    'get-backdrop', 'get-panel', 'get-title', 'peer-ship', 'peer-suggest', 'peer-lists',
    'app', 'ask-view', 'ask-scroll', 'ask-model-chip', 'ask-usage-dock', 'ask-usage-pill', 'ask-token-meter', 'ask-stop',
    'helper-title', 'helper-body', 'helper-balance', 'helper-meta', 'pref-assistant-name',
    'helper-topup', 'helper-topup-btn', 'helper-topup-presets', 'helper-topup-input', 'helper-topup-go', 'helper-topup-status',
    'helper-followup', 'helper-send',
    'dialer-backdrop', 'dialer-panel', 'dialer-picker', 'dialer-input', 'dialer-status', 'dialer-recents', 'dialer-contacts',
    'call-stage', 'call-peer-av', 'call-peer-name', 'call-peer-ship', 'call-state', 'call-timer',
    'call-notice', 'call-io', 'call-mic-select', 'call-spk-select', 'call-spk-row',
    'call-mute-btn', 'call-mute-lbl', 'call-hangup-btn', 'call-retry-btn', 'call-back-btn',
    'call-remote-audio',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status', 'edit-close', 'edit-save',
    'edit-raw', 'edit-edit', 'edit-uninstall', 'edit-hide', 'edit-preview', 'edit-preview-title',
    'edit-fields', 'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick', 'f-image', 'f-kind'
  ]) {
    reg(id);
  }

  const trinityEl = reg('trinity-bar', 'grubbery-trinity');
  const syncedPayloads = [];
  trinityEl.setData = (patch) => syncedPayloads.push(patch);

  // Load real grubberyTrinity helpers into the sandbox
  const trEnv = makeWebComponentEnv();
  const docListeners = {};
  const document = {
    body: root,
    documentElement: new StubNode('html'),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new StubNode(tag),
    createTextNode: (t) => { const n = new StubNode('#text'); n._text = String(t); return n; },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
  };

  const storage = new Map();
  const clipboardWrites = [];
  const launcherPosts = [];
  let tlonAllFetches = 0;
  const sandbox = {
    document,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    location: { hash: '#settings', pathname: '/apps/grubbery', search: '' },
    history: { replaceState: () => {} },
    navigator: { clipboard: { writeText: (t) => { clipboardWrites.push(t); return Promise.resolve(); } } },
    window: { requestIdleCallback: () => {}, grubberyTrinity: trEnv.sandbox.grubberyTrinity },
    console,
    fetch: (url, init) => {
      if (url === '/grubbery/tiles/launcher' && init && init.method === 'POST') {
        launcherPosts.push(JSON.parse(init.body));
        return Promise.resolve({ ok: true, text: () => Promise.resolve('ok') });
      }
      if (url === '/grubbery/contacts/api/overlays') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            '~zod': { nickname: 'Bestie' },
            '~ricsul-bilwyt': { nickname: 'My Boss' }
          })
        });
      }
      if (url === '/grubbery/contacts/api/profiles') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            '~zod': { nickname: 'Galactic Zod' },
            '~sampel-palnet': { nickname: 'Sammy Published' }
          })
        });
      }
      if (url === '/~/scry/contacts/v1/book.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            '~lodpel-bonhut': [
              { nickname: { type: 'text', value: 'Alpen Konig' } },
              { nickname: { type: 'text', value: 'Andrea' } }
            ]
          })
        });
      }
      if (url === '/~/scry/pals/json.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            outgoing: { 'finned-palmer': { lists: ['catholic', 'patrick'], ack: true } },
            incoming: { 'tirlux-ragnum': true }
          })
        });
      }
      if (url === '/~/scry/contacts/all.json') {
        tlonAllFetches++;
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            '~zod': { nickname: 'Tlon Zod', avatar: 'https://cdn.example/zod.png' },
            '~finned-palmer': { nickname: 'Patrick' },
            '~stranger-ship': { nickname: 'Random Group Member' },
            '~fipbur-ripnel': { nickname: 'Sammy' }
          })
        });
      }
      if (url === '/grubbery/contacts/api/book') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      if (url === '/~/scry/trunk/ice.json') {
        return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(null) });
      }
      if (url === '/apps/grubbery/profile.json') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ ship: '~bus' }) });
      }
      if (url === '/apps/grubbery/helper/status') {
        return Promise.resolve({ ok: false, json: () => Promise.resolve(null) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    },
    setInterval: () => 0,
    setTimeout: () => 0,
    clearInterval: () => {},
    clearTimeout: () => {},
    Promise, Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sandbox.window.document = document;
  vm.createContext(sandbox);
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });

  // #settings deep link opened the Settings modal automatically on load
  assert.equal(byId.get('profile-backdrop').classList.contains('open'), true);
  // Let initial startup fetches settle before driving tile state
  await new Promise((r) => setTimeout(r, 15));

  // Async helperStatus updates open Ask AI view out of loading state
  vm.runInContext(`
    helperStatusLoaded = false;
    openAskJake('');
  `, sandbox);
  assert.equal(byId.get('ask-view').classList.contains('open'), true);
  assert.match(byId.get('helper-body').textContent, /Checking Armillary status/);
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: true, balance_micro: 0, balance_text: 'Free (self-hosted)', mode: 'proxy', vendor: '~bus', model: 'qwen' });
  `, sandbox);
  assert.doesNotMatch(byId.get('helper-body').textContent, /Checking Armillary status/, 'async helperStatus re-renders open view out of loading spinner');
  assert.match(byId.get('helper-body').textContent, /Ask AI/);
  vm.runInContext(`
    closeHelperNow();
    prefs.pinned = ['calendar', 'lattice'];
    renderTiles([
      { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', href: '/apps/calendar', color: '#2b6cb0' },
      { name: 'lattice', title: 'Lattice', info: 'Wiki', kind: 'app', href: '/apps/lattice', color: '#5b46c4' },
      { name: 'orrery', title: 'Orrery', info: 'Digest', kind: 'app', href: '/apps/orrery', color: '#176b46' }
    ]);
  `, sandbox);

  // Pinned section shows ONLY pinned tiles (Calendar, Lattice), NOT unpinned Orrery
  const tileChildren = byId.get('tiles').children;
  assert.deepEqual(tileChildren.map((c) => c.dataset.tile), ['calendar', 'lattice']);
  assert.equal(byId.get('pinned-empty').style.display, 'none');

  // Pinning Orrery via 3x3 App Drawer event adds it immediately to Home's Pinned row
  let pinPrevented = false;
  trinityEl.dispatch('trinity-pin-toggle', {
    detail: { name: 'orrery', pinned: true, pinnedList: ['calendar', 'lattice', 'orrery'] },
    preventDefault: () => { pinPrevented = true; }
  });
  assert.equal(pinPrevented, true);
  assert.deepEqual(byId.get('tiles').children.map((c) => c.dataset.tile), ['calendar', 'lattice', 'orrery']);
  assert.ok(launcherPosts.some((p) => Array.isArray(p.pinned) && p.pinned.includes('orrery')));

  // Unpinning all tiles reveals the compact empty state with "Pin apps" button
  vm.runInContext(`prefs.pinned = []; paintTiles();`, sandbox);
  assert.equal(byId.get('tiles').children.length, 0);
  assert.equal(byId.get('pinned-empty').style.display, '');

  // Opening Call dialer merges overlays (pet name) + profiles (published nick), fuzzy-finds across all 3, and records Recents
  vm.runInContext('openQuickDialer();', sandbox);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(byId.get('dialer-backdrop').classList.contains('open'), true);
  // Unfiltered browse mode hides Tlon directory strangers (~stranger-ship) and incoming-only %pals (~tirlux-ragnum)
  // while showing saved Grubbery + Tlon book + outgoing %pals contacts
  assert.doesNotMatch(byId.get('dialer-contacts').textContent, /~stranger-ship/, 'unfiltered Contacts hides Tlon directory strangers');
  assert.doesNotMatch(byId.get('dialer-contacts').textContent, /~tirlux-ragnum/, 'unfiltered Contacts hides incoming-only %pals');
  assert.match(byId.get('dialer-contacts').textContent, /Andrea/, 'Tlon v1/book.json overlay pet name loads as saved contact');
  assert.match(byId.get('dialer-contacts').textContent, /Patrick/, 'outgoing %pals ship enriched from Tlon all.json loads as saved contact');

  // Re-opening dialer reuses cached /~/scry/contacts/all.json instead of hammering the ship again
  assert.equal(tlonAllFetches, 1, 'all.json fetched once on first dialer open');
  vm.runInContext('openQuickDialer();', sandbox);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(tlonAllFetches, 1, 'all.json reused from module cache on subsequent dialer open');

  // Fuzzy find by @p ignoring ~ and - ("ricbil" -> ~ricsul-bilwyt / pet name "My Boss")
  byId.get('dialer-input').value = 'ricbil';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /My Boss/);
  assert.match(byId.get('dialer-contacts').textContent, /~ricsul-bilwyt/);
  // Partial @p without leading ~ ("lodpel" -> ~lodpel-bonhut) and with leading ~ ("~finned" -> ~finned-palmer)
  byId.get('dialer-input').value = 'lodpel';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~lodpel-bonhut/);
  byId.get('dialer-input').value = '~finned';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~finned-palmer/);
  // Transposition typo ("lodple" -> ~lodpel-bonhut, which ONLY editDistanceAtMost1 matches) and pal list tag ("catholic")
  byId.get('dialer-input').value = 'lodple';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~lodpel-bonhut/);
  byId.get('dialer-input').value = 'catholic';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~finned-palmer/);
  // Saved contact ("Sammy Published") strictly outranks exact-match unsaved Tlon directory stranger ("Sammy")
  const matchSammy = vm.runInContext(
    `dialerUtil.pickBestDialMatch([], dialerContacts, 'sammy', isValidShipPatp)`,
    sandbox
  );
  assert.equal(matchSammy.ship, '~sampel-palnet', 'saved contact always outranks exact-match unsaved Tlon directory ship');
  // Searching explicitly finds Tlon directory ships (~stranger-ship) for click, but Enter will NOT auto-dial an unsaved stranger
  byId.get('dialer-input').value = 'stranger';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~stranger-ship/);
  const enterStranger = vm.runInContext(
    `dialerUtil.pickBestDialMatch([], dialerContacts, 'stranger', isValidShipPatp)`,
    sandbox
  );
  assert.equal(enterStranger, null, 'Enter never auto-dials an unsaved Tlon directory stranger');
  // Bare 3- or 6-letter words without ~ (like "ben" or "marzod") never auto-dial a galaxy or star when no contact matches
  assert.equal(vm.runInContext(`dialerUtil.pickBestDialMatch([], [], 'ben', isValidShipPatp)`, sandbox), null);
  assert.equal(vm.runInContext(`dialerUtil.pickBestDialMatch([], [], 'marzod', isValidShipPatp)`, sandbox), null);
  // Typing a valid planet @p WITHOUT a leading ~ offers a Direct @p suggestion and pickBestDialMatch resolves it
  byId.get('dialer-input').value = 'marzod-waclux';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /~marzod-waclux/);
  assert.match(byId.get('dialer-contacts').textContent, /Direct @p/);
  const directNoTilde = vm.runInContext(
    `dialerUtil.pickBestDialMatch([], dialerContacts, 'marzod-waclux', isValidShipPatp)`,
    sandbox
  );
  assert.equal(directNoTilde.ship, '~marzod-waclux', 'valid planet @p without leading ~ resolves directly');
  // Fuzzy find by published nickname ("smypub" -> Sammy Published / ~sampel-palnet)
  byId.get('dialer-input').value = 'smypub';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /Sammy Published/);
  assert.match(byId.get('dialer-contacts').textContent, /~sampel-palnet/);
  // Fuzzy find by local pet name ("bst" -> Bestie / Galactic Zod / ~zod)
  byId.get('dialer-input').value = 'bst';
  byId.get('dialer-input').oninput();
  assert.match(byId.get('dialer-contacts').textContent, /Bestie/);
  assert.match(byId.get('dialer-contacts').textContent, /Galactic Zod/);

  // Known contact is enriched from Tlon all.json metadata; Tlon stranger and incoming pal stay saved=false
  const mergedZod = vm.runInContext(`dialerContacts.find(function(c){ return c.ship === '~zod'; })`, sandbox);
  assert.equal(mergedZod.avatar, 'https://cdn.example/zod.png', 'known contact enriched from Tlon all.json metadata');
  const mergedStranger = vm.runInContext(`dialerContacts.find(function(c){ return c.ship === '~stranger-ship'; })`, sandbox);
  assert.equal(mergedStranger.saved, false, 'Tlon directory stranger is marked saved=false');
  const mergedIncoming = vm.runInContext(`dialerContacts.find(function(c){ return c.ship === '~tirlux-ragnum'; })`, sandbox);
  assert.equal(mergedIncoming.saved, false, 'incoming-only %pal is marked saved=false');
  byId.get('dialer-input').value = '';
  byId.get('dialer-input').oninput();
  assert.doesNotMatch(byId.get('dialer-contacts').textContent, /~stranger-ship/, 'clearing filter hides saved=false directory strangers again');

  // pickBestDialMatch: unprefixed "ben" matches contact instead of dialing ~ben; leading ~ forces literal @p; exact contact beats loose recent
  const matchBen = vm.runInContext(
    `dialerUtil.pickBestDialMatch([], [{ ship: '~sampel-palnet', petName: 'Ben', nick: '' }], 'ben', isValidShipPatp)`,
    sandbox
  );
  assert.equal(matchBen.ship, '~sampel-palnet', 'pet name "ben" must not be hijacked as literal ~ben');
  const matchLiteral = vm.runInContext(
    `dialerUtil.pickBestDialMatch([], [{ ship: '~sampel-palnet', petName: 'Ben', nick: '' }], '~ben', isValidShipPatp)`,
    sandbox
  );
  assert.equal(matchLiteral.ship, '~ben', 'leading ~ dials literal valid @p');
  const matchRank = vm.runInContext(
    `dialerUtil.pickBestDialMatch(
      [{ ship: '~dannyb-ritfel', petName: '', nick: '', ts: 1000 }],
      [{ ship: '~sampel-palnet', petName: 'Anna', nick: '' }],
      'an', isValidShipPatp
    )`,
    sandbox
  );
  assert.equal(matchRank.ship, '~sampel-palnet', 'exact prefix contact match outranks looser recent match');

  // Rendered filtered Matches list puts the exact same top row first as Enter calls
  vm.runInContext(`
    recordCallRecent({ ship: '~dannyb-ritfel', petName: '', nick: '' });
    dialerContacts.push({ ship: '~annabel-sampel', petName: 'Anna', nick: '', saved: true });
    renderDialerContacts('an');
  `, sandbox);
  const matchRows = byId.get('dialer-contacts').children.filter((c) => c.classList.contains('dialer-row'));
  assert.ok(matchRows.length >= 2, 'unified Matches renders both Anna and recent ~dannyb-ritfel');
  assert.match(matchRows[0].textContent, /Anna/, 'top displayed row matches Enter target');
  assert.equal(byId.get('dialer-recents').children.length, 0, 'Recents container yields to unified Matches while filtering');
  vm.runInContext(`clearCallRecents();`, sandbox);

  // Home rollback: failed pin POST reverts prefs.pinned, #tiles, and #trinity-bar; failed unhide POST re-syncs #trinity-bar
  const origFetch = sandbox.fetch;
  let syncsBeforeFail = syncedPayloads.length;
  sandbox.fetch = (url, init) => {
    if (url === '/grubbery/tiles/launcher' && init && init.method === 'POST') {
      return Promise.resolve({ ok: false, status: 500, text: () => Promise.resolve('nope') });
    }
    if (url === '/grubbery/tiles/visibility' && init && init.method === 'POST') {
      return Promise.resolve({ ok: false, status: 500, text: () => Promise.resolve('nope') });
    }
    return origFetch(url, init);
  };
  vm.runInContext(`prefs.pinned = ['calendar']; paintTiles();`, sandbox);
  trinityEl.dispatch('trinity-pin-toggle', {
    detail: { name: 'orrery', pinned: true, pinnedList: ['calendar', 'orrery'] },
    preventDefault: () => {}
  });
  assert.deepEqual(byId.get('tiles').children.map((c) => c.dataset.tile), ['calendar', 'orrery']);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(byId.get('tiles').children.map((c) => c.dataset.tile), ['calendar'], 'failed Home pin POST rolls back #tiles');
  assert.deepEqual(Array.from(syncedPayloads[syncedPayloads.length - 1].prefs.pinned), ['calendar'], 'failed Home pin POST re-syncs #trinity-bar');

  syncsBeforeFail = syncedPayloads.length;
  vm.runInContext(`tileData['secret-h'] = { name: 'secret-h', title: 'Secret', hidden: true };`, sandbox);
  trinityEl.dispatch('trinity-unhide', { detail: { name: 'secret-h' }, preventDefault: () => {} });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(syncedPayloads.length > syncsBeforeFail, 'failed Home unhide POST re-syncs #trinity-bar');
  sandbox.fetch = origFetch;
  // Clean up notice dialog from failed unhide test
  const dlg = root.children.find((c) => c.classList.contains('dlg-back'));
  if (dlg) dlg.remove();

  // tilesState === 'error' does not falsely show "No pinned apps yet"
  vm.runInContext(`var _savedTiles = allTiles.slice(); allTiles = []; tilesState = 'error'; paintTiles();`, sandbox);
  assert.equal(byId.get('pinned-empty').style.display, 'none', 'error state hides empty pinned prompt');
  vm.runInContext(`allTiles = _savedTiles; tilesState = 'ready'; paintTiles();`, sandbox);

  // Opening tile menu from <grubbery-trinity> does not set aria-expanded on the custom element host
  vm.runInContext(`tileData['calendar'] = { name: 'calendar', title: 'Calendar', kind: 'app', href: '/apps/calendar' };`, sandbox);
  trinityEl.dispatch('trinity-tile-manage', { detail: { tile: { name: 'calendar' } }, preventDefault: () => {} });
  assert.equal(trinityEl.getAttribute('aria-expanded'), null, 'custom element host does not get aria-expanded');
  vm.runInContext(`closeTileMenu(false);`, sandbox);

  // Invalid @p with no fuzzy matches is rejected without starting a call
  byId.get('dialer-input').value = 'zzzznotamatch';
  vm.runInContext('submitQuickDial({ preventDefault: function(){} });', sandbox);
  assert.equal(byId.get('dialer-status').classList.contains('bad'), true);
  assert.equal(byId.get('call-stage').style.display, 'none');

  // Submitting fuzzy query "bst" enters Call Stage for ~zod, records Recents, and handles missing WebRTC/Trunk cleanly
  byId.get('dialer-input').value = 'bst';
  vm.runInContext('submitQuickDial({ preventDefault: function(){} });', sandbox);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(byId.get('call-stage').style.display, '');
  assert.equal(byId.get('dialer-picker').style.display, 'none');
  assert.equal(byId.get('call-peer-name').textContent, 'Bestie');
  assert.equal(byId.get('call-peer-ship').textContent, '~zod');
  assert.match(byId.get('dialer-recents').textContent, /Recents/);
  assert.match(byId.get('dialer-recents').textContent, /Bestie/);
  assert.ok(storage.has('grubbery-call-recents'), 'call recents persisted in localStorage');
  // Copy @p fallback button inside #call-notice works cleanly in Call Stage
  const copyBtn = byId.get('call-notice').children.find((c) => c.tagName === 'button');
  assert.ok(copyBtn, 'Copy @p fallback button rendered inside #call-notice');
  copyBtn.onclick();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(clipboardWrites, ['~zod']);

  // Escape closes Call dialer
  for (const fn of docListeners.keydown || []) fn({ key: 'Escape', preventDefault: () => {} });
  assert.equal(byId.get('dialer-backdrop').classList.contains('open'), false);

  // Trinity bar receives live synced state and routes trinity-ai-open to Home's Ask AI view
  assert.ok(syncedPayloads.length > 0);
  const lastSync = syncedPayloads[syncedPayloads.length - 1];
  assert.equal(lastSync.helperStatus.free, true);
  assert.equal(lastSync.tiles.length, 3);

  let aiPrevented = false;
  trinityEl.dispatch('trinity-ai-open', {
    detail: { prompt: '', openTopup: false },
    preventDefault: () => { aiPrevented = true; }
  });
  assert.equal(aiPrevented, true);
  assert.equal(byId.get('ask-view').classList.contains('open'), true);
  vm.runInContext('closeHelperNow();', sandbox);

  // Typing '/' inside a Shadow DOM input does not hijack focus to #cmd-input
  byId.get('cmd-input')._focused = false;
  let slashPrevented = false;
  for (const fn of docListeners.keydown || []) {
    fn({
      key: '/',
      target: trinityEl,
      composedPath: () => [new StubNode('input'), trinityEl],
      preventDefault: () => { slashPrevented = true; }
    });
  }
  assert.equal(slashPrevented, false);
  assert.equal(byId.get('cmd-input')._focused, false);

  // style.css defines the single-row top header, call icon button, and pinned section
  assert.match(styleCss, /#header\s*\{[^}]*display:\s*flex;/);
  assert.match(styleCss, /\.call-icon-btn\s*\{/);
  assert.match(styleCss, /\.pinned-section\s*\{/);
});

test('Trinity auto-fetch refresh deduplicates pending permission notes with grubberyInboxUtil', async () => {
  const inboxUtilPath = path.join(SHELL_UI, 'inbox-util.js');
  const inboxUtilSrc = fs.existsSync(inboxUtilPath) ? fs.readFileSync(inboxUtilPath, 'utf8') : '';
  const permitSummarySrc = fs.readFileSync(path.join(SHELL_UI, 'permit-summary.js'), 'utf8');
  const fetchMock = async (url) => {
    if (url === '/apps/grubbery/asks.json') {
      return { ok: true, json: async () => ([{ app: '/apps/lattice', roads: [{ path: '/sys/iris', kind: 'poke' }] }]) };
    }
    if (url === '/apps/grubbery/approved.json') {
      return { ok: true, json: async () => ({}) };
    }
    if (url === '/grubbery/ball/apps/shell/notifications/inbox.inbox?blot=/json') {
      return {
        ok: true,
        json: async () => ([
          {
            id: 'perm-1',
            app: 'permissions',
            from: '/apps/shell/sync/main.sig',
            mack: null,
            metadata: { target: 'lattice', app_path: '/apps/lattice', title: 'lattice wants permissions' }
          },
          {
            id: 'dm-1',
            app: 'talk',
            from: '/apps/talk/main.sig',
            mack: null,
            metadata: { title: 'New message from ~zod' }
          }
        ])
      };
    }
    if (url === '/apps/grubbery/profile.json') return { ok: true, json: async () => ({ ship: '~sampel-palnet' }) };
    return { ok: true, json: async () => ({}) };
  };
  const env = makeWebComponentEnv(fetchMock);
  vm.runInContext(permitSummarySrc, env.sandbox);
  vm.runInContext(inboxUtilSrc, env.sandbox);
  const Ctor = env.sandbox.customElements.get('grubbery-topbar');
  const bar = new Ctor();
  bar.setAttribute('no-auto-fetch', '');
  bar.connectedCallback();
  await bar.refresh();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(bar._state.pendingCount, 1);
  assert.equal(bar._state.unreadInbox, 1, 'duplicate permission note must be deduped against live pending ask');
  bar.disconnectedCallback();
});

test('trinity-bar.css preserves Shadow DOM dark mode and compact mobile sizing, and <grubbery-topbar> adopts host themes with WCAG contrast', () => {
  // trinity-bar.css must not set --gtb-bg/--gtb-text/--gtb-font-sans on :root,
  // which would override :host([data-gtb-theme="dark"]) in apps using no-document-theme (e.g. Lattice).
  assert.doesNotMatch(trinityCss, /--gtb-bg\s*:/, 'trinity-bar.css must not set --gtb-bg on :root');
  assert.doesNotMatch(trinityCss, /--gtb-surface\s*:/, 'trinity-bar.css must not set --gtb-surface on :root');
  assert.doesNotMatch(trinityCss, /--gtb-text\s*:/, 'trinity-bar.css must not set --gtb-text on :root');
  assert.doesNotMatch(trinityCss, /--gtb-font-sans\s*:/, 'trinity-bar.css must not set --gtb-font-sans on :root');
  assert.doesNotMatch(trinityCss, /--gtb-radius\s*:/, 'unused --gtb-radius token removed');
  assert.match(trinityCss, /--gtb-height:\s*40px;/);
  assert.match(trinityCss, /--gtb-height-mobile:\s*39px;/);

  // CSS specificity and mobile hit-target invariants
  assert.match(trinityJs, /\.gtb-center\s*\{\s*display:\s*none;/);
  assert.match(trinityJs, /:host\(\[mode="controls"\]\)\s+\.gtb-bar\.has-center\s+\.gtb-center\s*\{\s*display:\s*none;\s*\}/);
  assert.match(trinityJs, /:host\(:not\(\[mode="controls"\]\)\)\s+\.gtb-matrix-btn\[aria-expanded="true"\]/);
  assert.match(trinityJs, /:host\(:not\(\[mode="controls"\]\)\)\s+\.gtb-btn::after\s*\{\s*content:\s*"";\s*position:\s*absolute;\s*inset:\s*-3px;\s*\}/);
  assert.match(trinityJs, /@media \(max-width: 640px\)[\s\S]*?\.gtb-ship-sub\s*\{\s*display:\s*none;\s*\}/);

  const env = makeWebComponentEnv();
  const api = env.sandbox.grubberyTrinity;

  const composite = (fgHex, alpha, bgHex) => {
    const f = api.parseCssColor(fgHex);
    const b = api.parseCssColor(bgHex);
    return {
      r: Math.round(b.r + (f.r - b.r) * alpha),
      g: Math.round(b.g + (f.g - b.g) * alpha),
      b: Math.round(b.b + (f.b - b.b) * alpha),
      a: 1
    };
  };

  const assertWcagFloor = (tokens, dark, label) => {
    assert.ok(tokens, `${label}: tokens derived`);
    const surfEntries = [
      ['bg', tokens['--_host-bg']],
      ['surface', tokens['--_host-surface']],
      ['surface-hover', tokens['--_host-surface-hover']],
      ['surface-muted', tokens['--_host-surface-muted']]
    ];
    const text = api.parseCssColor(tokens['--_host-text']);
    const muted = api.parseCssColor(tokens['--_host-text-muted']);
    const sec = api.parseCssColor(tokens['--_host-text-secondary']);
    for (const [name, hex] of surfEntries) {
      const s = api.parseCssColor(hex);
      assert.ok(api.contrastRatio(text, s) >= 4.5, `${label}: text on ${name} >= 4.5`);
      assert.ok(api.contrastRatio(muted, s) >= 4.5, `${label}: muted on ${name} >= 4.5`);
      assert.ok(api.contrastRatio(sec, s) >= 4.5, `${label}: secondary on ${name} >= 4.5`);
    }
    if (tokens['--_host-accent']) {
      const acc = api.parseCssColor(tokens['--_host-accent']);
      const onAcc = api.parseCssColor(tokens['--_host-on-accent']);
      const accHover = api.parseCssColor(tokens['--_host-accent-hover']);
      const softAlpha = dark ? 0.16 : 0.10;
      for (const [name, hex] of surfEntries) {
        const s = api.parseCssColor(hex);
        assert.ok(api.contrastRatio(acc, s) >= 4.5, `${label}: accent on ${name} >= 4.5`);
        assert.ok(api.contrastRatio(acc, composite(tokens['--_host-accent'], softAlpha, hex)) >= 4.5, `${label}: accent on soft ${name} >= 4.5`);
      }
      assert.ok(api.contrastRatio(onAcc, acc) >= 4.5, `${label}: on-accent on accent >= 4.5`);
      assert.ok(api.contrastRatio(onAcc, accHover) >= 4.5, `${label}: on-accent on accent-hover >= 4.5`);
    }
    if (tokens['--_host-red']) {
      const red = api.parseCssColor(tokens['--_host-red']);
      const errAlpha = dark ? 0.14 : 0.09;
      for (const [name, hex] of surfEntries) {
        const s = api.parseCssColor(hex);
        assert.ok(api.contrastRatio(red, s) >= 4.5, `${label}: red on ${name} >= 4.5`);
        assert.ok(api.contrastRatio(red, composite(tokens['--_host-red'], errAlpha, hex)) >= 4.5, `${label}: red on red-soft ${name} >= 4.5`);
      }
    }
  };

  // Lattice default light theme (muted #8a8a8a and green #4a7c59 are adjusted to >= 4.5:1)
  const latLight = api.deriveHostThemeTokens({
    bg: '#fafafa',
    text: '#1a1a1a',
    muted: '#8a8a8a',
    border: '#8886',
    borderSoft: '#8883',
    accent: '',
    green: '#4a7c59',
    accentHover: '#3a6347',
    err: '#c0392b',
    font: 'system-ui, sans-serif'
  }, false);
  assertWcagFloor(latLight, false, 'Lattice light');
  assert.equal(latLight['--_host-bg'], '#fafafa');
  assert.equal(latLight['--_host-text'], '#1a1a1a');
  assert.equal(latLight['--_host-font'], 'system-ui, sans-serif');

  // Lattice default dark theme (lifted green gets dark on-accent, #c0392b error lifted >= 4.5:1)
  const latDark = api.deriveHostThemeTokens({
    bg: '#1a1a1a',
    text: '#e6e6e6',
    muted: '#8a8a8a',
    border: '#8886',
    borderSoft: '#8883',
    green: '#4a7c59',
    err: '#c0392b'
  }, true);
  assertWcagFloor(latDark, true, 'Lattice dark');
  assert.equal(latDark['--_host-bg'], '#1a1a1a');
  assert.equal(latDark['--_host-on-accent'], '#14161c', 'lifted light green picks dark ink for primary button contrast');
  assert.notEqual(latDark['--_host-surface'], '#1a1a1a', 'dark popover surface is lifted above bar bg');

  // Bright custom coral accent on light theme and Nord dark custom theme both meet 4.5:1
  const coralLight = api.deriveHostThemeTokens({
    bg: '#fafafa',
    text: '#1a1a1a',
    accent: '#e07a5f'
  }, false);
  assertWcagFloor(coralLight, false, 'Coral light');

  const nord = api.deriveHostThemeTokens({
    bg: '#2e3440',
    text: '#eceff4',
    muted: '#a3be8c',
    accent: '#88c0d0',
    onAccent: '#1c1917',
    err: '#bf616a',
    font: '"JetBrains Mono", monospace'
  }, true);
  assertWcagFloor(nord, true, 'Nord dark');
  assert.equal(nord['--_host-bg'], '#2e3440');
  assert.equal(nord['--_host-font'], '"JetBrains Mono", monospace');

  // High-contrast dark theme keeps host accent and onAccent verbatim when already >= 4.5:1
  const highContrastDark = api.deriveHostThemeTokens({
    bg: '#0f1116',
    text: '#f0f2f7',
    accent: '#88c0d0',
    onAccent: '#1c1917'
  }, true);
  assertWcagFloor(highContrastDark, true, 'High-contrast dark');
  assert.equal(highContrastDark['--_host-accent'], '#88c0d0');
  assert.equal(highContrastDark['--_host-on-accent'], '#1c1917');

  // Font sanitization strips CSS injection characters
  const dirtyFont = api.deriveHostThemeTokens({
    bg: '#fafafa',
    text: '#1a1a1a',
    font: 'Inter; } body { color: red }'
  }, false);
  assert.ok(!/[;{}]/.test(dirtyFont['--_host-font']));

  // Host-supplied mid-luminance on-accent (#8fa3c8 on navy #1b2a4a) preserves >= 4.5:1 on hover
  const navyHost = api.deriveHostThemeTokens({
    bg: '#fafafa',
    text: '#1a1a1a',
    accent: '#1b2a4a',
    onAccent: '#8fa3c8'
  }, false);
  assertWcagFloor(navyHost, false, 'Navy with light-blue on-accent');

  // Mid-gray background (#808080) that cannot reach 4.5:1 returns null to keep built-in palette
  assert.equal(api.deriveHostThemeTokens({ bg: '#808080', text: '#ffffff' }, true), null);

  // Mismatched polarity returns null so light host never poisons dark bar or vice versa
  assert.equal(api.deriveHostThemeTokens({ bg: '#fafafa', text: '#1a1a1a' }, true), null);
  assert.equal(api.deriveHostThemeTokens({ bg: '#1a1a1a', text: '#e6e6e6' }, false), null);

  // Mock MutationObserver and matchMedia to exercise real connect/disconnect/update paths
  let obsDisconnected = false;
  let obsCallback = null;
  env.sandbox.MutationObserver = class {
    constructor(cb) { obsCallback = cb; }
    observe() {}
    disconnect() { obsDisconnected = true; }
  };
  let mqMatches = false;
  const mqListeners = [];
  env.sandbox.matchMedia = (q) => ({
    matches: q === '(prefers-color-scheme: dark)' ? mqMatches : false,
    addEventListener: (_ev, fn) => mqListeners.push(fn),
    removeEventListener: (_ev, fn) => {
      const i = mqListeners.indexOf(fn);
      if (i >= 0) mqListeners.splice(i, 1);
    }
  });

  // Live host-theme sync writes into shadow <style id="gtb-host-theme"> (not bar.style)
  let inheritedVars = {
    '--bg': '#1a1a1a',
    '--text': '#e6e6e6',
    '--muted': '#8a8a8a',
    '--green': '#4a7c59',
    '--font': 'system-ui, sans-serif'
  };
  let bodyStyle = { backgroundColor: 'rgb(26, 26, 26)', color: 'rgb(230, 230, 230)', fontFamily: 'Times New Roman' };
  env.sandbox.getComputedStyle = (el) => {
    if (el === env.document.body) {
      return { getPropertyValue: () => '', ...bodyStyle };
    }
    return {
      getPropertyValue: (k) => (inheritedVars[k] || ''),
      backgroundColor: '',
      color: '',
      fontFamily: ''
    };
  };

  const bar = env.document.createElement('grubbery-topbar');
  bar.setAttribute('app', 'Lattice');
  bar.setAttribute('theme', 'dark');
  bar.setAttribute('no-document-theme', '');
  bar.setAttribute('no-auto-fetch', '');
  bar.connectedCallback();

  const hostStyleEl = bar.$('gtb-host-theme');
  assert.match(hostStyleEl.textContent, /--_host-bg:#1a1a1a/);
  assert.match(hostStyleEl.textContent, /--_host-font:system-ui, sans-serif/);
  assert.equal(Object.keys(bar.style).length, 0, 'host element inline style is not polluted');
  assert.equal(bar.$('gtb-bar').classList.contains('has-center'), false, 'empty center slot stays collapsed');

  // Assigning content to center slot toggles .has-center
  const centerSlot = bar.$('gtb-center-slot');
  centerSlot.assignedNodes = () => [{ nodeType: 1 }];
  bar._syncSlots();
  assert.equal(bar.$('gtb-bar').classList.contains('has-center'), true);

  // Body fallback (rune.html case and unparseable --bg like oklch()) adopts body rgb() and ignores generic Times New Roman
  inheritedVars = { '--bg': 'oklch(0.2 0.01 250)' };
  bodyStyle = { backgroundColor: 'rgb(26, 26, 26)', color: 'rgb(230, 230, 230)', fontFamily: 'Times New Roman' };
  for (const fn of env.winListeners.lattheme || []) fn();
  assert.match(hostStyleEl.textContent, /--_host-bg:#1a1a1a/, 'unparseable --bg falls back to body rgb()');
  assert.doesNotMatch(hostStyleEl.textContent, /Times New Roman/, 'generic default serif body font is not adopted');

  // Real-element polarity mismatch clears shadow host-theme style
  inheritedVars = { '--bg': '#fafafa', '--text': '#1a1a1a' };
  bodyStyle = { backgroundColor: 'rgb(250, 250, 250)', color: 'rgb(26, 26, 26)', fontFamily: 'system-ui' };
  for (const fn of env.winListeners.lattheme || []) fn();
  assert.equal(hostStyleEl.textContent, '', 'light host clears tokens while bar theme is dark');

  // Switching custom dark theme via MutationObserver updates shadow style
  inheritedVars = {
    '--bg': '#2e3440',
    '--text': '#eceff4',
    '--accent': '#88c0d0',
    '--font': '"Atkinson Hyperlegible", sans-serif'
  };
  obsCallback([{ attributeName: 'style' }]);
  assert.match(hostStyleEl.textContent, /--_host-bg:#2e3440/);
  assert.match(hostStyleEl.textContent, /--_host-accent:#[0-9a-f]{6}/);

  // Saved ship theme from launcher.json (prefs.theme) survives html style mutations and light OS preference
  bar.removeAttribute('theme');
  mqMatches = false;
  bar.setData({ prefs: { theme: 'dark' } });
  obsCallback([{ attributeName: 'style' }]);
  for (const fn of mqListeners.slice()) fn();
  assert.equal(bar.getAttribute('data-gtb-theme'), 'dark', 'prefs.theme is preserved across style mutations and OS changes');

  // prefers-color-scheme switches bar mode when no explicit theme, stored preference, or prefs.theme is set
  bar.setData({ prefs: {} });
  mqMatches = true;
  for (const fn of mqListeners.slice()) fn();
  assert.equal(bar.getAttribute('data-gtb-theme'), 'dark');
  assert.match(hostStyleEl.textContent, /--_host-bg:#2e3440/);

  // Opting out via no-host-theme clears shadow host-theme style
  bar.setAttribute('no-host-theme', '');
  assert.equal(hostStyleEl.textContent, '');

  // <grubbery-trinity> (mode="controls") does not adopt host bar tokens
  const tri = env.document.createElement('grubbery-trinity');
  tri.setAttribute('theme', 'dark');
  tri.setAttribute('no-auto-fetch', '');
  tri.connectedCallback();
  assert.equal(tri.$('gtb-host-theme').textContent, '');

  // Disconnecting removes lattheme, matchMedia, slotchange listeners and disconnects MutationObserver
  const latBefore = (env.winListeners.lattheme || []).length;
  const mqBefore = mqListeners.length;
  const slotBefore = (centerSlot._listeners.slotchange || []).length;
  bar.disconnectedCallback();
  assert.equal(obsDisconnected, true);
  assert.equal((env.winListeners.lattheme || []).length, latBefore - 1);
  assert.equal(mqListeners.length, mqBefore - 1);
  assert.equal((centerSlot._listeners.slotchange || []).length, slotBefore - 1);
  tri.disconnectedCallback();
});

test('Voice call dialer initiates %trunk WebRTC call with DTLS verification, device I/O switching, mute, hangup, and Trunk-missing fallback', async () => {
  const byId = new Map();
  class ClassList {
    constructor() { this.set = new Set(); }
    add(...cs) { cs.forEach((c) => { if (c) this.set.add(c); }); }
    remove(...cs) { cs.forEach((c) => this.set.delete(c)); }
    contains(c) { return this.set.has(c); }
    toggle(c, f) { const on = f === undefined ? !this.set.has(c) : !!f; if (on) this.set.add(c); else this.set.delete(c); return on; }
  }
  class StubNode {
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
      this.value = '';
      this.disabled = false;
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text; }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v || ''); }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; }
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
    focus() {}
    blur() {}
    contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parentNode; } return false; }
    querySelectorAll() { return []; }
    querySelector() { return null; }
  }

  const root = new StubNode('body');
  const reg = (id, tag = 'div') => {
    const n = new StubNode(tag);
    n.id = id;
    byId.set(id, n);
    root.appendChild(n);
    return n;
  };
  for (const id of [
    'pinned-section', 'pinned-empty', 'pinned-add-btn', 'tiles', 'loading-tile',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status', 'edit-close', 'edit-save',
    'edit-raw', 'edit-edit', 'edit-uninstall', 'edit-hide', 'edit-preview', 'edit-preview-title',
    'edit-fields', 'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick', 'f-image', 'f-kind',
    'dialer-backdrop', 'dialer-panel', 'dialer-picker', 'dialer-input', 'dialer-status', 'dialer-recents', 'dialer-contacts',
    'call-stage', 'call-peer-av', 'call-peer-name', 'call-peer-ship', 'call-state', 'call-timer',
    'call-notice', 'call-io', 'call-mic-select', 'call-spk-select', 'call-spk-row',
    'call-mute-btn', 'call-mute-lbl', 'call-hangup-btn', 'call-retry-btn', 'call-back-btn'
  ]) {
    reg(id);
  }
  const remoteAudio = reg('call-remote-audio', 'audio');
  const sinkHistory = [];
  remoteAudio.setSinkId = (id) => { sinkHistory.push(id); return Promise.resolve(); };
  remoteAudio.play = () => Promise.resolve();

  const OFFER_FPR = 'sha-256 11:22:33:44:55';
  const OFFER_SDP = `v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\na=fingerprint:${OFFER_FPR}\r\n`;
  const ANSWER_FPR = 'sha-256 AA:BB:CC:DD:EE';
  const ANSWER_SDP = `v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\na=fingerprint:${ANSWER_FPR}\r\n`;

  const channelPuts = [];
  const esInstances = [];
  const pcInstances = [];
  const gumCalls = [];
  const replacedTracks = [];
  const winListeners = {};
  let failNextReplaceTrack = false;
  let iceMode = 'ok';
  let iceResponse = {
    ok: true,
    status: 200,
    json: () => Promise.resolve([
      { url: 'stun:stun.example.org:3478', user: '', cred: '' },
      { url: 'turn:turn.example.org:3478', user: 'u1', cred: 'p1' }
    ])
  };

  class FakeTrack {
    constructor(id, devId) { this.id = id; this.devId = devId || ''; this.kind = 'audio'; this.enabled = true; this.stopped = false; }
    stop() { this.stopped = true; }
    getSettings() { return { deviceId: this.devId }; }
  }
  class FakeStream {
    constructor(track) { this.track = track; }
    getTracks() { return [this.track]; }
    getAudioTracks() { return [this.track]; }
  }
  let sseEventSeq = 100;
  class FakeEventSource {
    constructor(url) { this.url = url; this.closed = false; esInstances.push(this); }
    close() { this.closed = true; }
    emit(obj, lastEventId) {
      const idStr = lastEventId != null ? String(lastEventId) : String(++sseEventSeq);
      if (this.onmessage) this.onmessage({ data: JSON.stringify(obj), lastEventId: idStr });
    }
  }
  class FakeRTCPeerConnection {
    constructor(cfg) {
      this.cfg = cfg;
      this.iceGatheringState = 'complete';
      this.signalingState = 'stable';
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.localDescription = null;
      this.remoteDescription = null;
      this.remoteDescCalls = 0;
      this.deferRemoteDesc = false;
      this.closed = false;
      this.senders = [];
      pcInstances.push(this);
    }
    addTrack(track) {
      const sender = {
        track,
        replaceTrack: (next) => {
          if (failNextReplaceTrack) {
            failNextReplaceTrack = false;
            return Promise.reject(new Error('device busy'));
          }
          replacedTracks.push({ from: sender.track.id, to: next.id });
          sender.track = next;
          return Promise.resolve();
        }
      };
      this.senders.push(sender);
      return sender;
    }
    getSenders() { return this.senders; }
    createOffer() { return Promise.resolve({ type: 'offer', sdp: OFFER_SDP }); }
    setLocalDescription(desc) {
      this.localDescription = desc;
      if (desc && desc.type === 'offer') this.signalingState = 'have-local-offer';
      return Promise.resolve();
    }
    setRemoteDescription(desc) {
      this.remoteDescCalls++;
      if (this.signalingState !== 'have-local-offer') {
        return Promise.reject(new Error('InvalidStateError: already stable'));
      }
      const apply = () => {
        this.remoteDescription = desc;
        this.signalingState = 'stable';
      };
      if (this.deferRemoteDesc) {
        return new Promise((resolve) => setTimeout(() => { apply(); resolve(); }, 10));
      }
      apply();
      return Promise.resolve();
    }
    close() { this.closed = true; }
  }

  let trackSeq = 0;
  const storage = new Map();
  const trEnv = makeWebComponentEnv();
  const document = {
    body: root,
    documentElement: new StubNode('html'),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new StubNode(tag),
    createTextNode: (t) => { const n = new StubNode('#text'); n._text = String(t); return n; },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  const sandbox = {
    document,
    RTCPeerConnection: FakeRTCPeerConnection,
    EventSource: FakeEventSource,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    location: { hash: '', pathname: '/apps/grubbery', search: '' },
    history: { replaceState: () => {} },
    navigator: {
      mediaDevices: {
        getUserMedia: (constraints) => {
          gumCalls.push(constraints);
          const devId = constraints && constraints.audio && constraints.audio.deviceId && constraints.audio.deviceId.exact;
          return Promise.resolve(new FakeStream(new FakeTrack('mic-track-' + (++trackSeq), devId || 'mic-1')));
        },
        enumerateDevices: () => Promise.resolve([
          { kind: 'audioinput', deviceId: 'mic-1', label: 'USB Mic' },
          { kind: 'audioinput', deviceId: 'mic-2', label: 'Headset Mic' },
          { kind: 'audiooutput', deviceId: 'spk-1', label: 'Desk Speakers' },
          { kind: 'audiooutput', deviceId: 'spk-2', label: 'Headphones' }
        ]),
        addEventListener: () => {},
        removeEventListener: () => {}
      },
      clipboard: { writeText: () => Promise.resolve() }
    },
    window: {
      requestIdleCallback: () => {},
      grubberyTrinity: trEnv.sandbox.grubberyTrinity,
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); }
    },
    console,
    fetch: (url, init) => {
      if (url === '/apps/grubbery/profile.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ship: '~bus' }) });
      }
      if (url === '/~/scry/trunk/ice.json') {
        if (iceMode === 'network-err') return Promise.reject(new Error('offline'));
        return Promise.resolve(iceResponse);
      }
      if (String(url).startsWith('/~/channel/')) {
        const body = JSON.parse(init.body);
        channelPuts.push({ url, body, keepalive: !!init.keepalive });
        const es = esInstances[esInstances.length - 1];
        for (const act of body) {
          if (act.action === 'poke' && es) {
            setTimeout(() => es.emit({ id: act.id, response: 'poke', ok: 'ok' }), 0);
          }
        }
        return Promise.resolve({ ok: true, status: 204, text: () => Promise.resolve('') });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
    clearTimeout,
    Promise, Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sandbox.window.document = document;
  vm.createContext(sandbox);
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });
  await new Promise((r) => setTimeout(r, 15));

  // Verify pure dialer helpers: SDP fingerprint, empty ICE never leaks Google STUN, timer format
  assert.equal(vm.runInContext(`dialerUtil.sdpFingerprint(${JSON.stringify(OFFER_SDP)})`, sandbox), OFFER_FPR);
  assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext(`dialerUtil.normalizeIceServers([])`, sandbox))), []);
  assert.equal(vm.runInContext(`dialerUtil.formatCallDuration(65000)`, sandbox), '01:05');

  // 1. Place call to ~zod
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));

  const actions = channelPuts.flatMap((p) => p.body);
  const subAct = actions.find((a) => a.action === 'subscribe');
  assert.ok(subAct, 'subscribed to Eyre channel');
  assert.equal(subAct.app, 'trunk');
  assert.equal(subAct.path, '/calls');
  assert.equal(subAct.ship, 'bus');

  const pokes = actions.filter((a) => a.action === 'poke' && a.mark === 'trunk-action');
  assert.equal(pokes.length, 2, 'sent ring and offer pokes');
  assert.equal(pokes[0].json.send.ship, '~zod');
  const callId = pokes[0].json.send.sig.ring.id;
  assert.equal(pokes[1].json.send.sig.offer.id, callId);
  assert.equal(pokes[1].json.send.sig.offer.sdp, OFFER_SDP);
  assert.equal(pokes[1].json.send.sig.offer.fpr, OFFER_FPR);

  assert.equal(pcInstances.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(pcInstances[0].cfg.iceServers)), [
    { urls: 'stun:stun.example.org:3478' },
    { urls: 'turn:turn.example.org:3478', username: 'u1', credential: 'p1' }
  ]);
  assert.equal(byId.get('call-state').textContent, 'Ringing\u2026');
  assert.equal(byId.get('call-mic-select').children.length, 2);
  assert.equal(byId.get('call-spk-select').children.length, 2);

  // 2. Spoofed accept from wrong ship is ignored; real peer accept moves to Connecting..., then PC connected moves to Connected
  esInstances[0].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~evil-ship', sig: { accept: { id: callId, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } }
  }, 550);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(pcInstances[0].remoteDescription, null, 'accept from non-peer ship is ignored');

  esInstances[0].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~zod', sig: { accept: { id: callId, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } }
  }, 551);
  await new Promise((r) => setTimeout(r, 20));
  // Verify Eyre ack used SSE ev.lastEventId (551), NOT JSON msg.id (1)
  const acks = channelPuts.flatMap((p) => p.body).filter((a) => a.action === 'ack');
  assert.ok(acks.some((a) => a['event-id'] === 551), 'Eyre ack uses SSE ev.lastEventId');
  assert.ok(!acks.some((a) => a['event-id'] === 1), 'Eyre ack must not use JSON request id');

  assert.equal(pcInstances[0].remoteDescription.type, 'answer');
  assert.equal(byId.get('call-state').textContent, 'Connecting\u2026');

  // PeerConnection reaches connected -> Connected; second duplicate accept from another callee device is safely ignored
  pcInstances[0].connectionState = 'connected';
  pcInstances[0].onconnectionstatechange();
  assert.equal(byId.get('call-state').textContent, 'Connected');

  esInstances[0].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~zod', sig: { accept: { id: callId, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } }
  }, 552);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(pcInstances[0].closed, false, 'duplicate accept does not drop live call');
  assert.equal(byId.get('call-state').textContent, 'Connected');

  // Transient disconnected state shows reconnecting notice without hanging up
  pcInstances[0].connectionState = 'disconnected';
  pcInstances[0].onconnectionstatechange();
  assert.match(byId.get('call-notice').textContent, /reconnecting/i);
  assert.equal(pcInstances[0].closed, false);
  pcInstances[0].connectionState = 'connected';
  pcInstances[0].onconnectionstatechange();
  assert.equal(byId.get('call-notice').style.display, 'none');

  // 3. Mute toggles live audio track and button state
  vm.runInContext(`toggleCallMute();`, sandbox);
  assert.equal(pcInstances[0].senders[0].track.enabled, false);
  assert.equal(byId.get('call-mute-btn').getAttribute('aria-pressed'), 'true');
  assert.equal(byId.get('call-mute-lbl').textContent, 'Unmute');

  // 4. Failed replaceTrack keeps original track active so mute still controls the actual sender track
  failNextReplaceTrack = true;
  vm.runInContext(`switchCallMic('mic-2');`, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(pcInstances[0].senders[0].track.id, 'mic-track-1');
  assert.equal(pcInstances[0].senders[0].track.stopped, false, 'original track stays live when replaceTrack fails');
  assert.equal(vm.runInContext(`callState.localStream.getAudioTracks()[0].id`, sandbox), 'mic-track-1');
  assert.match(byId.get('call-notice').textContent, /Could not switch microphone/);

  // 5. Successful mic switch uses getUserMedia exact deviceId + replaceTrack and keeps mute state
  vm.runInContext(`switchCallMic('mic-2');`, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(JSON.parse(JSON.stringify(gumCalls[gumCalls.length - 1])), { audio: { deviceId: { exact: 'mic-2' } } });
  assert.equal(replacedTracks.length, 1);
  assert.equal(replacedTracks[0].from, 'mic-track-1');
  assert.equal(replacedTracks[0].to, 'mic-track-3');
  assert.equal(pcInstances[0].senders[0].track.enabled, false, 'mute state preserved across mic switch');

  // 6. Switching speaker applies setSinkId on remote audio element
  vm.runInContext(`applyCallSpeaker('spk-2');`, sandbox);
  assert.deepEqual(sinkHistory, ['spk-2']);

  // 7. Hangup sends hangup poke, closes PC + EventSource, stops tracks, deletes Eyre channel
  vm.runInContext(`hangupVoiceCall();`, sandbox);
  const allActionsAfter = channelPuts.flatMap((p) => p.body);
  assert.ok(allActionsAfter.some((a) => a.action === 'poke' && a.json && a.json.send && a.json.send.sig.hangup && a.json.send.sig.hangup.id === callId));
  assert.ok(allActionsAfter.some((a) => a.action === 'delete'));
  assert.equal(pcInstances[0].closed, true);
  assert.equal(esInstances[0].closed, true);
  assert.equal(pcInstances[0].senders[0].track.stopped, true);

  // 8. Legacy Trunk reject with id === 'unknown' ends call immediately instead of timing out
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  esInstances[esInstances.length - 1].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~zod', sig: { reject: { id: 'unknown', reason: 'unreachable' } } } }
  }, 560);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(byId.get('call-notice').textContent, /unreachable/i);
  assert.equal(vm.runInContext(`callState.active`, sandbox), false);

  // 9. Handled on another device + channel quit + peer hangup + pagehide bfcache reset
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const callIdHandled = vm.runInContext(`callState.callId`, sandbox);
  esInstances[esInstances.length - 1].emit({ id: 1, response: 'diff', json: { handled: callIdHandled } }, 561);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(byId.get('call-notice').textContent, /Handled on another device/);

  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  esInstances[esInstances.length - 1].emit({ id: 1, response: 'quit' }, 562);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(byId.get('call-notice').textContent, /signaling channel was closed/i);

  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const callIdPeerHang = vm.runInContext(`callState.callId`, sandbox);
  esInstances[esInstances.length - 1].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~zod', sig: { hangup: { id: callIdPeerHang } } } }
  }, 563);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(byId.get('call-notice').textContent, /Call ended by Bestie/);

  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const putsBeforePagehide = channelPuts.length;
  for (const fn of winListeners.pagehide || []) fn();
  assert.equal(vm.runInContext(`callState.active`, sandbox), false, 'pagehide clears active state for bfcache');
  assert.equal(vm.runInContext(`callState.phase`, sandbox), 'ended');
  assert.equal(channelPuts[putsBeforePagehide].keepalive, true, 'pagehide hangup uses keepalive');

  // 10. DTLS fingerprint mismatch on accept aborts call with security notice
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const callId2 = vm.runInContext(`callState.callId`, sandbox);
  esInstances[esInstances.length - 1].emit({
    id: 1,
    response: 'diff',
    json: { recv: { from: '~zod', sig: { accept: { id: callId2, sdp: ANSWER_SDP, fpr: 'sha-256 00:00:00' } } } }
  }, 570);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(byId.get('call-notice').textContent, /DTLS fingerprint mismatch/);
  assert.equal(pcInstances[pcInstances.length - 1].closed, true);

  // 11. Network error on ICE scry reports connection problem (not "Trunk is not installed")
  iceMode = 'network-err';
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 25));
  assert.match(byId.get('call-notice').textContent, /Could not reach your ship/);
  assert.doesNotMatch(byId.get('call-notice').textContent, /Trunk is not installed/);

  // 12. Missing Trunk (404 on /~/scry/trunk/ice.json) surfaces install guidance cleanly
  iceMode = 'ok';
  iceResponse = { ok: false, status: 404, json: () => Promise.resolve(null) };
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 25));
  assert.match(byId.get('call-notice').textContent, /Trunk is not installed/);
  assert.ok(byId.get('call-notice').children.some((c) => c.tagName === 'button' && c.textContent === 'Copy ~zod'));

  // 13. Concurrent duplicate accept while setRemoteDescription is still in-flight (signalingState === 'have-local-offer')
  // is blocked by callState.answerApplied guard alone
  iceResponse = {
    ok: true,
    status: 200,
    json: () => Promise.resolve([{ url: 'stun:stun.example.org:3478' }])
  };
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const pcInFlight = pcInstances[pcInstances.length - 1];
  const esInFlight = esInstances[esInstances.length - 1];
  const cidInFlight = vm.runInContext(`callState.callId`, sandbox);
  pcInFlight.deferRemoteDesc = true;
  esInFlight.emit({ id: 1, response: 'diff', json: { recv: { from: '~zod', sig: { accept: { id: cidInFlight, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } } }, 580);
  esInFlight.emit({ id: 1, response: 'diff', json: { recv: { from: '~zod', sig: { accept: { id: cidInFlight, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } } }, 581);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(pcInFlight.remoteDescCalls, 1, 'answerApplied guard blocks second accept while first setRemoteDescription is still in-flight');
  vm.runInContext(`hangupVoiceCall();`, sandbox);

  // 14. signalingState !== 'have-local-offer' guard independently blocks accept even when answerApplied is false
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const pcStable = pcInstances[pcInstances.length - 1];
  const esStable = esInstances[esInstances.length - 1];
  const cidStable = vm.runInContext(`callState.callId`, sandbox);
  pcStable.signalingState = 'stable';
  vm.runInContext(`callState.answerApplied = false;`, sandbox);
  esStable.emit({ id: 1, response: 'diff', json: { recv: { from: '~zod', sig: { accept: { id: cidStable, sdp: ANSWER_SDP, fpr: ANSWER_FPR } } } } }, 582);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(pcStable.remoteDescCalls, 0, 'signalingState guard ignores accept when PC is already stable');
  vm.runInContext(`hangupVoiceCall();`, sandbox);

  // 15. Eyre subscribe rejection ({ response: 'subscribe', ok: false }) ends call cleanly
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 40));
  const esSubFail = esInstances[esInstances.length - 1];
  esSubFail.emit({ id: 1, response: 'subscribe', ok: false }, 583);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(vm.runInContext(`callState.active`, sandbox), false, 'failed Eyre subscribe ends active call');
  assert.match(byId.get('call-notice').textContent, /Trunk|subscribe/i);

  // 16. Switching microphone during call setup (before RTCPeerConnection is created) wires the switched stream into the PC
  vm.runInContext(`callState.micId = 'mic-1';`, sandbox);
  let holdNextPoke = true;
  const origChannelFetch = sandbox.fetch;
  sandbox.fetch = (url, init) => {
    if (holdNextPoke && typeof url === 'string' && url.startsWith('/~/channel/') && init && init.method === 'PUT') {
      const body = JSON.parse(init.body);
      const ringPoke = body.find((a) => a.action === 'poke' && a.json && a.json.send && a.json.send.sig && a.json.send.sig.ring);
      if (ringPoke) {
        holdNextPoke = false;
        channelPuts.push({ url, body, keepalive: !!init.keepalive });
        const es = esInstances[esInstances.length - 1];
        setTimeout(() => {
          vm.runInContext(`switchCallMic('mic-2')`, sandbox).then(() => {
            if (es) es.emit({ id: ringPoke.id, response: 'poke', ok: 'ok' });
          });
        }, 5);
        return Promise.resolve({ ok: true, status: 204, text: () => Promise.resolve('') });
      }
    }
    return origChannelFetch(url, init);
  };
  vm.runInContext(`startVoiceCall('~zod', 'Bestie');`, sandbox);
  await new Promise((r) => setTimeout(r, 60));
  sandbox.fetch = origChannelFetch;
  const pcEarlySwitch = pcInstances[pcInstances.length - 1];
  assert.equal(pcEarlySwitch.senders[0].track.getSettings().deviceId, 'mic-2', 'early mic switch before PC creation binds the switched mic track to RTCPeerConnection');
  vm.runInContext(`hangupVoiceCall();`, sandbox);
});
