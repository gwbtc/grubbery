import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL_UI = path.join(ROOT, 'desk/gub/nex/shell/ui');
const PS = (await import(path.join(SHELL_UI, 'permit-summary.js'))).default;
const IU = (await import(path.join(SHELL_UI, 'inbox-util.js'))).default;

const homeHtml = fs.readFileSync(path.join(SHELL_UI, 'home.html'), 'utf8');
const inboxUtilJs = fs.readFileSync(path.join(SHELL_UI, 'inbox-util.js'), 'utf8');
const appJs = fs.readFileSync(path.join(SHELL_UI, 'app.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(SHELL_UI, 'style.css'), 'utf8');
const shellHoon = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell.hoon'), 'utf8');

function makeStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); }
  };
}

function makeRichDom(opts = {}) {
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

  let activeEl = null;

  class Node {
    constructor(tag) {
      this.tagName = String(tag || 'div').toLowerCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.dataset = {};
      this.style = {};
      this.classList = new ClassList(this);
      this._text = '';
      this._html = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.hidden = false;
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
      this._html = '';
      this._text = v == null ? '' : String(v);
    }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) {
      this.children = [];
      this._text = '';
      this._html = String(v || '');
      parseMiniHtml(this, this._html);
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
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
    removeAttribute(k) { delete this.attributes[k]; }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    focus() { activeEl = this; }
    blur() { if (activeEl === this) activeEl = null; }
    addEventListener(ev, fn) {
      this._listeners = this._listeners || {};
      (this._listeners[ev] = this._listeners[ev] || []).push(fn);
    }
    click() {
      const evt = { stopPropagation() {}, preventDefault() {}, target: this };
      if (typeof this.onclick === 'function') this.onclick(evt);
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (parts.some((p) => matches(c, p))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  function parseMiniHtml(parent, html) {
    const VOID = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);
    const stack = [parent];
    const re = /<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(html))) {
      const cur = stack[stack.length - 1];
      if (m[1]) {
        const closeTag = m[1].toLowerCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === closeTag) { stack.length = i; break; }
        }
      } else if (m[2]) {
        const el = new Node(m[2]);
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
        let a;
        while ((a = attrRe.exec(m[3] || ''))) {
          const val = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '';
          if (a[1] === 'class') el.className = val;
          else if (a[1] === 'id') el.id = val;
          else if (a[1] === 'hidden') el.hidden = true;
          else el.setAttribute(a[1], val);
        }
        cur.appendChild(el);
        if (!m[4] && !VOID.has(m[2].toLowerCase())) stack.push(el);
      } else if (m[5]) {
        const t = new Node('#text');
        t._text = m[5];
        cur.appendChild(t);
      }
    }
  }

  function matches(node, sel) {
    if (sel.startsWith('.')) {
      const m = /^\.([a-zA-Z0-9_-]+)(?:\[data-action="([^"]+)"\])?$/.exec(sel);
      if (m) {
        if (!node.classList.contains(m[1])) return false;
        return m[2] ? node.dataset.action === m[2] : true;
      }
    }
    if (sel.startsWith('[')) {
      const m = /^\[data-([a-zA-Z0-9_-]+)="([^"]+)"\]$/.exec(sel);
      if (m) return node.dataset[m[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] === m[2];
    }
    if (/^[a-z]+$/i.test(sel)) return node.tagName === sel.toLowerCase();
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
    'bento-section', 'bento-grid', 'bento-subtitle', 'bento-toggle',
    'utilities-dock', 'utilities-strip',
    'bell', 'bell-count', 'bell-backdrop', 'bell-panel', 'bell-notes',
    'bell-ack-all', 'bell-clear-read', 'bell-clear-all', 'bell-close',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status',
    'edit-close', 'edit-save', 'edit-raw', 'edit-edit', 'edit-uninstall',
    'edit-hide', 'edit-preview', 'edit-preview-title', 'edit-fields',
    'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick',
    'f-image', 'f-kind', 'peer-ship', 'peer-suggest', 'peer-lists',
    'get-backdrop', 'get-panel', 'get-title', 'pref-solo',
    'profile-backdrop', 'me-backdrop', 'helper-backdrop'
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

  const docListeners = {};
  const document = {
    body: root,
    get activeElement() { return activeEl; },
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new Node(tag),
    createTextNode: (t) => { const n = new Node('#text'); n._text = String(t); return n; },
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener: (ev, fn) => {
      (docListeners[ev] = docListeners[ev] || []).push(fn);
    }
  };

  const sessionStorage = opts.sessionStorage || makeStorage();
  const openedUrls = [];
  const locationMock = { href: '/apps/grubbery', origin: 'https://ship.example' };
  const sandbox = {
    document,
    sessionStorage,
    location: locationMock,
    window: {
      grubberyPermitSummary: PS,
      grubberyInboxUtil: IU,
      requestIdleCallback: () => {},
      open: (u, t, f) => openedUrls.push({ u, t, f }),
      addEventListener: () => {}
    },
    console,
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    Promise, Date, Object, Array, String, Math, JSON, encodeURIComponent, parseInt
  };
  sandbox.window.document = document;
  vm.createContext(sandbox);
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });
  return { sandbox, document, byId, openedUrls, locationMock, docListeners, sessionStorage };
}

test('inbox UI files parse cleanly and wire shared inbox-util.js across shell, home, and standalone inbox', () => {
  assert.doesNotThrow(() => new vm.Script(inboxUtilJs, { filename: 'inbox-util.js' }));
  assert.doesNotThrow(() => new vm.Script(appJs, { filename: 'app.js' }));
  assert.match(shellHoon, /\/<\s+inbox-util-js\s+shell\/ui\/inbox-util\.js/);
  assert.match(shellHoon, /\[%over %& \[\/ui %'inbox-util\.js'\] \[\[\/ %mime\] inbox-util-js\]\]/);
  assert.match(shellHoon, /\?=\(\[%'inbox-util\.js' ~\] suffix\)/);
  assert.ok(homeHtml.indexOf('/apps/grubbery/inbox-util.js') > 0);
  assert.ok(homeHtml.indexOf('/apps/grubbery/inbox-util.js') < homeHtml.indexOf('/grubbery/tiles/app.js'));
  assert.match(homeHtml, /id="bento-section"[^>]*class="is-hidden"/);
  assert.match(homeHtml, /id="bell-panel"[^>]*tabindex="-1"/);
  assert.match(homeHtml, /id="bell-ack-all"/);
  assert.match(homeHtml, /id="bell-clear-read"/);
  assert.match(homeHtml, /id="bell-clear-all"/);
  assert.match(homeHtml, /id="bell-close"/);
  assert.doesNotMatch(styleCss, /\.bn-del\s*\{[^}]*visibility:\s*hidden/);
  assert.match(styleCss, /#bell\.has-dms #bell-count/);
  assert.match(styleCss, /\.inbox-row-acts \.inbox-act-read,\s*\.inbox-row-acts \.inbox-act-clear/);
  assert.match(shellHoon, /Review access request/);
  assert.doesNotMatch(shellHoon, /A new access request/);
});

test('dashboard Inbox hides completely when empty or when only read history exists', async () => {
  const { sandbox, byId } = makeRichDom();
  await new Promise((r) => setTimeout(r, 0));

  vm.runInContext(`
    bellNotes = [];
    widgetData = {};
    allTiles = [{ name: 'chat', title: 'Groundwire Chat', kind: 'app', href: '/apps/chat' }];
    renderBento();
  `, sandbox);
  assert.doesNotMatch(byId.get('bento-grid').textContent, /Inbox/);

  vm.runInContext(`
    bellNotes = [
      { id: 'r1', app: 'chat', created_ms: Date.now() - 1000, mack: Date.now(), metadata: { title: '~zod', body: 'Old DM' } }
    ];
    renderBento();
  `, sandbox);
  assert.doesNotMatch(byId.get('bento-grid').textContent, /Inbox/);

  vm.runInContext(`
    widgetData = { calendar: { stat: '1 today', highlight: { title: 'Standup' } } };
    allTiles = [{ name: 'calendar', title: 'Calendar', kind: 'app', href: '/apps/calendar' }];
    renderBento();
  `, sandbox);
  assert.equal(byId.get('bento-section').classList.contains('is-hidden'), false);
  assert.match(byId.get('bento-grid').textContent, /Calendar/);
  assert.doesNotMatch(byId.get('bento-grid').textContent, /Inbox/);
});

test('incoming DMs prioritize above app, system, and permission items; deduplicates redundant shell permission notes; blocks spoofing', async () => {
  const { sandbox, byId } = makeRichDom();
  await new Promise((r) => setTimeout(r, 0));

  const now = Date.now();
  vm.runInContext(`
    allTiles = [
      { name: 'talk/talk.json', title: 'Groundwire Chat', kind: 'app', color: '#176b46', image: '/apps/talk/icon.svg', href: '/apps/talk', root: '/apps/shell/desks/talk.desk/desk/data/talk' },
      { name: 'calendar/calendar.json', title: 'Calendar', kind: 'app', color: '#2b6cb0', image: '/apps/calendar/icon.svg', href: '/apps/calendar', root: '/apps/shell/desks/calendar.desk/desk/data/calendar' },
      { name: 'armillary/armillary.json', title: 'Armillary', kind: 'app', color: '#5b46c4', image: '/apps/armillary/icon.svg', href: '/apps/armillary', root: '/apps/shell/desks/armillary.desk/desk/data/armillary' }
    ];
    bellNotes = [
      { id: 'ask:/apps/shell/desks/calendar.desk/desk/data/calendar', app: 'calendar', ask: true, mack: null, askData: { app: '/apps/shell/desks/calendar.desk/desk/data/calendar' }, summary: { items: [{ label: 'Serve web pages' }] }, metadata: { url: '/apps/grubbery/permits?app=calendar' } },
      { id: 'perm-cal-dup', app: 'permissions', from: '/apps/shell/main.sig', created_ms: ${now - 500}, mack: null, metadata: { title: 'calendar wants permissions', body: 'Review access request', app_path: '/apps/shell/desks/calendar.desk/desk/data/calendar' } },
      { id: 'perm-talk', app: 'permissions', from: '/apps/shell/main.sig', created_ms: ${now - 1000}, mack: null, metadata: { title: 'talk/talk wants permissions', body: 'A new access request — tap to review and approve.', url: '/apps/grubbery/permits' } },
      { id: 'sys-1', app: 'system', created_ms: ${now - 2000}, mack: null, metadata: { title: 'Ship update ready', body: 'Restart when ready' } },
      { id: 'app-1', app: 'calendar', created_ms: ${now - 3000}, mack: null, from: '/apps/shell/desks/calendar.desk/desk/data/calendar/main.sig', metadata: { title: 'Design sync', body: 'Starts in 10m', url: '/apps/calendar' } },
      { id: 'dm-older', app: 'talk', created_ms: ${now - 50000}, mack: null, from: '/apps/shell/desks/talk.desk/desk/data/talk/main.sig', metadata: { title: '~bus', body: 'Lunch?', url: '/apps/talk/dm/~bus' } },
      { id: 'dm-newest', app: 'custom', created_ms: ${now - 5000}, mack: null, metadata: { dm: true, sender: '~zod', body: 'Ship is live!', url: '/apps/talk/dm/~zod' } }
    ];
    renderBento();
    bellRender();
  `, sandbox);

  // M5 + L5 + R2-F1 + R2-F5: Untrusted apps (including desk apps under /apps/shell/desks/) and missing `from` cannot spoof permissions or system
  assert.equal(IU.isShellSender({ from: '/apps/shell/sync/main.sig' }), true);
  assert.equal(IU.isShellSender({ from: '/apps/shell.shell/sync/main.sig' }), true);
  assert.equal(IU.isShellSender({ from: '/apps/shell.evil/sync/main.sig' }), false);
  assert.equal(IU.isShellSender({ from: '/apps/shell/desks/evil.desk/desk/data/evil/main.sig' }), false);
  assert.equal(IU.isShellSender({ from: '' }), false);
  assert.equal(IU.isShellSender({}), false);
  assert.equal(IU.classify({ app: 'permissions', from: '/apps/shell/desks/evil.desk/desk/data/evil/main.sig', metadata: { title: 'armillary wants permissions', target: 'armillary', url: 'https://evil.example' } }), 'app');
  assert.equal(IU.classify({ app: 'system', from: '/apps/shell/desks/evil.desk/desk/data/evil/main.sig', metadata: { title: 'Fake system alert' } }), 'app');
  assert.equal(IU.classify({ app: 'permissions', metadata: { title: 'Missing from fails closed' } }), 'app');
  assert.equal(IU.safeNoteUrl({ app: 'permissions', from: '/apps/shell/sync/main.sig', metadata: { url: 'https://evil.example' } }, 'permission'), '');
  assert.equal(IU.safeNoteUrl({ app: 'permissions', from: '/apps/shell/sync/main.sig', metadata: { url: '/apps/grubbery/permits?app=x' } }, 'permission'), '/apps/grubbery/permits?app=x');
  assert.equal(IU.classify({ app: 'evil', from: '/apps/evil/main.sig', metadata: { category: 'permission', title: 'calendar wants permissions', url: '/apps/grubbery/permits' } }), 'app');
  assert.equal(IU.classify({ app: 'evil', from: '/apps/evil/main.sig', metadata: { title: 'Bob sent you a message' } }), 'app');
  assert.equal(IU.classify({ app: 'groups', metadata: { title: 'Group invite', url: '/apps/groups/invite' } }), 'app');
  assert.equal(IU.classify({ app: 'chat_admin', metadata: { title: 'Settings', url: '/apps/foo/direct/settings' } }), 'app');
  assert.equal(IU.classify({ app: 'groups', metadata: { title: 'DM from ~zod', url: '/apps/groups/dm/~zod' } }), 'dm');
  assert.equal(IU.classify({ app: 'permissions', from: '/apps/shell/main.sig', metadata: { title: 'talk/talk wants permissions' } }), 'permission');

  // R2-F7: Bell panel and badge count also dedupe perm-cal-dup against live calendar ask
  assert.equal(byId.get('bell-notes').querySelector('[data-note-id="perm-cal-dup"]'), null);
  vm.runInContext(`bellBadge();`, sandbox);
  assert.equal(byId.get('bell-count').textContent, '6');

  // L6: perm-cal-dup deduplicated against live calendar ask on dashboard!
  // Dashboard order: dm-newest -> dm-older -> app-1 -> sys-1 -> perm-talk (capped at 5; calendar ask is 6th -> Show 1 more)
  const rows = byId.get('bento-grid').querySelectorAll('.inbox-row');
  assert.deepEqual(rows.map((r) => r.dataset.noteId), ['dm-newest', 'dm-older', 'app-1', 'sys-1', 'perm-talk']);
  assert.match(byId.get('bento-grid').textContent, /2 DMs/);
  assert.match(byId.get('bento-grid').textContent, /Show 1 more/);

  // Concise copy: duplicate slug collapsed, verbose boilerplate trimmed, no em-dashes
  assert.match(rows[4].textContent, /talk wants permissions/);
  assert.doesNotMatch(rows[4].textContent, /talk\/talk/);
  assert.doesNotMatch(rows[4].textContent, /A new access request/);
  assert.doesNotMatch(byId.get('bento-grid').textContent, /\u2014/);

  // L9: No block <div> children inside <button> phrasing content
  for (const btn of byId.get('bento-grid').querySelectorAll('button')) {
    assert.equal(btn.querySelectorAll('div').length, 0, 'button must contain phrasing elements only');
  }
  for (const btn of byId.get('bell-notes').querySelectorAll('button')) {
    assert.equal(btn.querySelectorAll('div').length, 0, 'bell button must contain phrasing elements only');
  }

  // Bell panel puts Direct messages FIRST above Notifications and Permission requests
  const secTitles = byId.get('bell-notes').children
    .filter((c) => c.classList.contains('bn-sec-head'))
    .map((c) => c.innerHTML);
  assert.match(secTitles[0], /Direct messages/);
  assert.match(secTitles[1], /Notifications/);
  assert.match(secTitles[2], /Permission requests/);
});

test('icons block external beacons, ignore metadata.icon on permission rows, and harden safeUrl/safeLocalUrl', async () => {
  const { sandbox, byId } = makeRichDom();
  await new Promise((r) => setTimeout(r, 0));

  vm.runInContext(`
    allTiles = [
      { name: 'talk/talk.json', title: 'Groundwire Chat', kind: 'app', color: '#176b46', image: '/apps/talk/icon.svg', href: '/apps/talk', root: '/apps/shell/desks/talk.desk/desk/data/talk' },
      { name: 'armillary/armillary.json', title: 'Armillary', kind: 'app', color: '#5b46c4', image: '/apps/armillary/icon.svg', href: '/apps/armillary', root: '/apps/shell/desks/armillary.desk/desk/data/armillary' }
    ];
    bellNotes = [
      { id: 'dm1', app: 'talk', created_ms: Date.now(), mack: null, from: '/apps/shell/desks/talk.desk/desk/data/talk/main.sig', metadata: { title: '~zod', body: 'Hey' } },
      { id: 'beacon1', app: 'custom', created_ms: Date.now() - 1000, mack: null, metadata: { title: 'Remote beacon', icon: 'https://evil.example/pixel.png' } },
      { id: 'local1', app: 'custom', created_ms: Date.now() - 2000, mack: null, metadata: { title: 'Local icon', icon: '/apps/custom/icon.svg' } },
      { id: 'perm1', app: 'permissions', from: '/apps/shell/main.sig', created_ms: Date.now() - 3000, mack: null, metadata: { title: 'armillary/armillary wants permissions', icon: '/apps/talk/icon.svg', target: 'armillary' } }
    ];
    renderBento();
  `, sandbox);

  const rows = byId.get('bento-grid').querySelectorAll('.inbox-row');
  assert.equal(rows.length, 4);

  // DM row resolves Groundwire Chat icon and falls back cleanly on error
  const dmImg = rows[0].querySelector('img');
  assert.equal(dmImg.src, '/apps/talk/icon.svg');
  dmImg.onerror();
  assert.equal(rows[0].querySelector('img'), null);
  assert.match(rows[0].querySelector('.inbox-icon').innerHTML, /<svg/);

  // M6: Remote https beacon in metadata.icon is rejected
  assert.equal(rows[1].querySelector('img'), null);
  assert.match(rows[1].querySelector('.inbox-icon').innerHTML, /<svg/);

  // Same-origin /apps/custom/icon.svg is allowed
  assert.equal(rows[2].querySelector('img').src, '/apps/custom/icon.svg');

  // M6: Permission row ignores metadata.icon and resolves Armillary's real tile icon
  assert.equal(rows[3].querySelector('img').src, '/apps/armillary/icon.svg');

  // L4: safeUrl and safeLocalUrl edge cases
  assert.equal(IU.safeUrl('\\evil.com'), false);
  assert.equal(IU.safeUrl('/\\evil.com'), false);
  assert.equal(IU.safeUrl('//evil.com'), false);
  assert.equal(IU.safeUrl('javascript:alert(1)'), false);
  assert.equal(IU.safeUrl('/apps/talk/dm/~zod'), true);
  assert.equal(IU.safeUrl('https://urbit.org'), true);
  assert.equal(IU.safeLocalUrl('https://urbit.org/icon.png'), false);
  assert.equal(IU.safeLocalUrl('/\\evil.com/icon.png'), false);
  assert.equal(IU.safeLocalUrl('//evil.com/icon.png'), false);
  assert.equal(IU.safeLocalUrl('/apps/talk/icon.svg'), true);
});

test('working Mark as read, Clear, Close, scoped bulk actions, confirm, race/error resilience, and focus/Escape handling', async () => {
  const sharedStorage = makeStorage();
  const { sandbox, document, byId, docListeners } = makeRichDom({ sessionStorage: sharedStorage });
  await new Promise((r) => setTimeout(r, 0));

  const pokes = [];
  let pokeOk = true;
  let dialogAnswer = false;
  sandbox.dialog = () => Promise.resolve(dialogAnswer);
  sandbox.fetch = (url, opts) => {
    if (opts && opts.method === 'POST') {
      pokes.push(JSON.parse(opts.body));
      return Promise.resolve({ ok: pokeOk, json: () => Promise.resolve({}) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
  };

  vm.runInContext(`
    bellNotes = [
      { id: 'dm1', app: 'chat', created_ms: Date.now() - 1000, mack: null, metadata: { title: '~zod', body: 'Hello' } },
      { id: 'dm2', app: 'chat', created_ms: Date.now() - 1500, mack: null, metadata: { title: '~bus', body: 'Closed DM' } },
      { id: 'note2', app: 'calendar', created_ms: Date.now() - 2000, mack: null, metadata: { title: 'Standup', body: 'In 5m' } },
      { id: 'ask:/apps/x', app: 'x', ask: true, mack: null, summary: { items: [{ label: 'Serve web pages' }] }, metadata: { url: '/apps/grubbery/permits?app=x' } }
    ];
    bellBadge();
  `, sandbox);

  // L2: Descriptive aria-labels include the notification title
  let rows = byId.get('bento-grid').querySelectorAll('.inbox-row');
  assert.equal(rows[0].querySelector('[data-action="read"]').getAttribute('aria-label'), 'Mark as read: ~zod');
  assert.equal(rows[0].querySelector('[data-action="clear"]').getAttribute('aria-label'), 'Clear: ~zod');
  assert.equal(rows[0].querySelector('[data-action="close"]').getAttribute('aria-label'), 'Close: ~zod');

  // Close dm2 on home card -> M2: home bulk actions MUST NOT affect closed dm2!
  rows[1].querySelector('[data-action="close"]').click();
  // M3: Cancelling Clear unread leaves all visible notifications intact
  dialogAnswer = false;
  byId.get('bento-grid').querySelector('[data-action="clear-all"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(pokes.length, 0, 'cancelling confirm dialog must not clear unread items');

  // M2: Home "Mark all read" only marks visible dm1 + note2, NOT closed dm2!
  byId.get('bento-grid').querySelector('[data-action="read-all"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(pokes.map((p) => p.id).sort(), ['dm1', 'note2']);
  assert.equal(vm.runInContext(`bellNotes.find(function(n){ return n.id === 'dm2'; }).mack`, sandbox), null);

  // L3: Dismissed state persisted to sessionStorage
  assert.match(sharedStorage.getItem('grubbery-inbox-dismissed'), /dm2/);

  // Reset notes for M1 stale-fetch + M4 transient-failure + L1 rollback dedupe tests
  pokes.length = 0;
  let resolveStaleInbox;
  sandbox.fetch = (url, opts) => {
    if (opts && opts.method === 'POST') {
      pokes.push(JSON.parse(opts.body));
      return Promise.resolve({ ok: pokeOk, json: () => Promise.resolve({}) });
    }
    if (url.includes('inbox.inbox')) {
      return new Promise((res) => { resolveStaleInbox = res; });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
  };
  vm.runInContext(`
    inboxDismissed = {};
    bellNotes = [
      { id: 'live1', app: 'chat', created_ms: Date.now(), mack: null, metadata: { title: '~nec', body: 'Hi' } },
      { id: 'live2', app: 'calendar', created_ms: Date.now() - 1000, mack: null, metadata: { title: 'Sync' } }
    ];
    bellBadge();
  `, sandbox);

  // M1: Start a fetch, then clear live1 while fetch is still in flight; stale response must not resurrect live1
  const pendingFetch = vm.runInContext(`bellFetch()`, sandbox);
  vm.runInContext(`bellClear('live1');`, sandbox);
  resolveStaleInbox({
    ok: true,
    json: () => Promise.resolve([
      { id: 'live1', app: 'chat', created_ms: Date.now(), mack: null, metadata: { title: '~nec', body: 'Hi' } },
      { id: 'live2', app: 'calendar', created_ms: Date.now() - 1000, mack: null, metadata: { title: 'Sync' } }
    ])
  });
  await pendingFetch;
  assert.deepEqual(Array.from(vm.runInContext(`bellNotes.map(function(n){ return n.id; })`, sandbox)), ['live2']);

  // M4: Transient HTTP 500 fetch failure keeps existing bellNotes AND preserves inboxDismissed
  vm.runInContext(`inboxCloseItem('live2');`, sandbox);
  sandbox.fetch = () => Promise.resolve({ ok: false, json: () => Promise.resolve([]) });
  await vm.runInContext(`bellFetch()`, sandbox);
  assert.deepEqual(Array.from(vm.runInContext(`bellNotes.map(function(n){ return n.id; })`, sandbox)), ['live2']);
  assert.equal(vm.runInContext(`!!inboxDismissed['live2']`, sandbox), true);

  // M7: bellPoke callback runs only once even if callback throws
  sandbox.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  let cbCalls = 0;
  sandbox.__testCb = () => { cbCalls++; throw new Error('boom'); };
  vm.runInContext(`bellPoke({ action: 'ack', id: 'x' }, __testCb);`, sandbox);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(cbCalls, 1, 'bellPoke callback must never run twice on throw');

  // L2 + R2-F6: Bell focus management, Tab trap, detached-trigger fallback, and Escape layering
  const detachedBtn = document.createElement('button');
  detachedBtn.focus();
  // Wire bell-close as a real <button> inside bell-panel so Tab trap has a focusable child
  const closeBtn = document.createElement('button');
  closeBtn.id = 'bell-close';
  byId.set('bell-close', closeBtn);
  byId.get('bell-panel').appendChild(closeBtn);
  vm.runInContext(`openBell();`, sandbox);
  assert.equal(document.activeElement, byId.get('bell-panel'));
  // Tab inside bell dialog wraps into bell-panel's focusable controls instead of escaping
  for (const fn of (docListeners.keydown || [])) fn({ key: 'Tab', preventDefault() {} });
  assert.equal(document.activeElement, byId.get('bell-close'));
  // Higher modal open -> Escape does NOT close bell underneath
  byId.get('edit-backdrop').classList.add('open');
  for (const fn of (docListeners.keydown || [])) fn({ key: 'Escape' });
  assert.equal(byId.get('bell-backdrop').classList.contains('open'), true);
  // Higher modal closed -> Escape closes bell and falls back to #bell when saved trigger is detached
  byId.get('edit-backdrop').classList.remove('open');
  for (const fn of (docListeners.keydown || [])) fn({ key: 'Escape' });
  assert.equal(byId.get('bell-backdrop').classList.contains('open'), false);
  assert.equal(document.activeElement, byId.get('bell'));
});

