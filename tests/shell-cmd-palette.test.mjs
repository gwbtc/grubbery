import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const appJs = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/app.js'), 'utf8');
const homeHtml = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/home.html'), 'utf8');
const inboxUtilPath = path.join(repoRoot, 'desk/gub/nex/shell/ui/inbox-util.js');
const inboxUtilJs = fs.existsSync(inboxUtilPath) ? fs.readFileSync(inboxUtilPath, 'utf8') : '';
const permitSummaryJs = fs.readFileSync(path.join(repoRoot, 'desk/gub/nex/shell/ui/permit-summary.js'), 'utf8');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function createCmdHarness(opts = {}) {
  const byId = new Map();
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
      this.tabIndex = 0;
      this.href = '';
    }
    get className() { return Array.from(this.classList.set).join(' '); }
    set className(v) { this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text; }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    get innerHTML() { return this._html || this.textContent; }
    set innerHTML(v) { this.children = []; this._text = ''; this._html = String(v || ''); }
    appendChild(c) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.children.push(c);
      if (c.id) byId.set(c.id, c);
      return c;
    }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; }
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
    dispatch(ev, evt) { for (const fn of this._listeners[ev] || []) fn.call(this, evt || {}); }
    click() { if (this.onclick) this.onclick({ preventDefault() {}, stopPropagation() {} }); this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
    focus() { this._focused = true; }
    blur() { this._focused = false; }
    contains(n) { let cur = n; while (cur) { if (cur === this) return true; cur = cur.parentNode; } return false; }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (sel === '[data-cmd-idx]' && c.dataset.cmdIdx !== undefined) out.push(c);
          else if (sel.startsWith('.') && c.classList.contains(sel.slice(1))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getBoundingClientRect() { return { top: 180, bottom: 234, left: 40, right: 640 }; }
  }

  const root = new Node('body');
  const docEl = new Node('html');
  docEl.setAttribute('data-theme', opts.theme || 'light');
  const reg = (id, tag = 'div', parent = root) => {
    const n = new Node(tag);
    n.id = id;
    parent.appendChild(n);
    byId.set(id, n);
    return n;
  };

  const cmdBar = reg('cmd-bar');
  const cmdInput = reg('cmd-input', 'input', cmdBar);
  reg('cmd-clear', 'button', cmdBar);
  reg('cmd-ask', 'button', cmdBar);
  const cmdResults = reg('cmd-results', 'div', cmdBar);
  cmdResults.style.display = 'none';
  const cmdLive = reg('cmd-live', 'div', cmdBar);
  cmdLive.classList.add('sr-only');
  cmdLive.setAttribute('role', 'status');
  cmdLive.setAttribute('aria-live', 'polite');
  cmdLive.setAttribute('aria-atomic', 'true');
  reg('tiles');
  reg('pinned-empty');
  reg('today-section');
  reg('today-cards');
  reg('dialer-backdrop');
  reg('dialer-picker');
  reg('call-stage');
  reg('dialer-input', 'input');
  reg('dialer-recents');
  reg('dialer-contacts');
  reg('dialer-status');
  reg('get-backdrop');
  reg('get-panel');
  reg('stock-list');
  reg('stock-intro');
  reg('profile-backdrop');
  reg('pref-assistant-name', 'input');
  reg('set-menu');
  reg('set-window');
  reg('set-back');
  reg('set-title');
  reg('prof-copied');
  reg('prof-ship');
  reg('ask-view');
  reg('helper-body');
  ['f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick', 'f-image', 'f-kind', 'edit-json', 'peer-ship', 'src-name', 'src-code'].forEach((id) => reg(id, 'input'));
  ['bell-btn', 'bell-badge', 'bell-panel', 'bell-notes', 'get-slider', 'get-title', 'get-back', 'desks-list', 'forge-list', 'peer-lists', 'peer-suggest', 'inst-screen', 'inst-foot', 'pub-sheet', 'pub-groups', 'edit-backdrop', 'edit-form', 'edit-status', 'edit-raw', 'edit-edit', 'edit-close', 'edit-save'].forEach((id) => reg(id));
  const trinityEl = reg('trinity-bar');
  const trinityPanels = [];
  trinityEl.openPanel = (p) => trinityPanels.push(p);
  trinityEl.setData = () => {};

  const openedUrls = [];
  const clipboardWrites = [];
  const fetchCounts = Object.create(null);
  const abortedSignals = [];
  const storage = new Map();

  class FakeAbortController {
    constructor() { this.signal = { aborted: false }; }
    abort() { this.signal.aborted = true; abortedSignals.push(this.signal); }
  }

  const document = {
    body: root,
    documentElement: docEl,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new Node(tag),
    createTextNode: (t) => { const n = new Node('#text'); n._text = String(t); return n; },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  const clipboardObj = opts.clipboard === null
    ? undefined
    : (opts.clipboard || { writeText: (txt) => { clipboardWrites.push(txt); return Promise.resolve(); } });

  const sandbox = {
    document,
    window: {
      document,
      innerWidth: 1200,
      innerHeight: 800,
      open: (u) => { openedUrls.push(u); return {}; },
      addEventListener: () => {},
      location: { hash: '', pathname: '/apps/grubbery', search: '' },
      history: { replaceState: () => {} }
    },
    location: { hash: '', pathname: '/apps/grubbery', search: '' },
    history: { replaceState: () => {} },
    navigator: clipboardObj ? { clipboard: clipboardObj } : {},
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v))
    },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    AbortController: FakeAbortController,
    fetch: (url, init) => {
      fetchCounts[url] = (fetchCounts[url] || 0) + 1;
      if (opts.onFetch) {
        const custom = opts.onFetch(url, init);
        if (custom) return custom;
      }
      if (url === '/grubbery/contacts/api/overlays') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            '~zod': { nickname: 'Lionel Gold' },
            '~nec': { nickname: 'Paloma Gomez' }
          })
        });
      }
      if (url === '/grubbery/contacts/api/profiles') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ '~sampel-palnet': { nickname: 'Sammy Published' } }) });
      }
      if (url === '/~/scry/contacts/v1/book.json') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ '~lodpel-bonhut': [{ nickname: { type: 'text', value: 'Alpen' } }, { nickname: { type: 'text', value: 'Andrea' } }] })
        });
      }
      if (url === '/~/scry/pals/json.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ outgoing: { 'finned-palmer': { lists: ['friends'] } }, incoming: {} }) });
      }
      if (url === '/~/scry/contacts/all.json') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            '~finned-palmer': { nickname: 'Patrick' },
            '~sorwyl-dalnut': { nickname: 'Random Stranger' }
          })
        });
      }
      if (url === '/grubbery/tiles/desks/stock') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve([
            { name: 'orrery', title: 'Orrery', info: 'Daily briefing and digest', category: 'productivity', color: '#176b46', synced: false },
            { name: 'synced-only', title: 'Synced Tracker', info: 'Already synced app without local tile', category: 'productivity', color: '#2b6cb0', synced: true }
          ])
        });
      }
      if (url === '/apps/lattice/page-tree') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            nodes: [
              { path: 'articles', page: false },
              { path: 'articles/rust-guide', page: true, dname: 'Rust Ownership Guide', kind: 'md', share: 'shared' },
              { path: 'blog/public-notes', page: true, dname: 'Public Release Notes', kind: 'md', share: 'clearweb' },
              { path: 'notes/grubbery-roadmap', page: true, kind: 'md', share: 'private' },
              { path: 'links/external-doc', page: true, kind: 'md', link: { kind: 'remote', ship: '~zod', path: '/doc' } },
              { path: 'dev/app-ideas', page: true, dname: 'App Ideas', kind: 'md', share: 'private' }
            ]
          })
        });
      }
      if (url === '/apps/grubbery/asks.json') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve([
            {
              app: '/apps/vault',
              poke: [
                { road: '/sys/eyre/main.server-state', why: 'Serve the vault web UI' },
                { road: '/sys/iris/main.iris-state', why: 'Sync remote backups' }
              ],
              peek: [],
              make: [{ road: '/sys/eyre/requests', why: 'Handle browser requests' }],
              groups: ['/friends'],
              names: []
            }
          ])
        });
      }
      if (url === '/apps/grubbery/approved.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      if (typeof url === 'string' && url.startsWith('/apps/calendar/window.json')) {
        const now = Date.now();
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve([
            { cat: 'event', l: now + 600000, r: now + 3600000, meta: { name: 'Design Standup', location: 'Room B' } },
            { cat: 'event', l: now + 7200000, r: now + 10800000, meta: { name: 'Dentist Visit', location: 'Downtown' } }
          ])
        });
      }
      if (typeof url === 'string' && url.startsWith('/apps/lattice/content-search?')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            ok: true,
            terms: ['grubbery'],
            rows: [
              ['knowledge', '/project/grubbery/release', '5', 'grubbery'],
              ['private', 'notes/grubbery-roadmap', '4', 'grubbery'],
              ['clearweb', 'blog/grubbery-launch', '3', 'grubbery'],
              ['urbit', 'shared/grubbery-notes', '2', 'grubbery']
            ]
          })
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Promise, Date, Object, Array, String, Number, Math, JSON, encodeURIComponent, parseInt, parseFloat, isFinite
  };
  sandbox.open = sandbox.window.open;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(permitSummaryJs, sandbox, { filename: 'permit-summary.js' });
  sandbox.window.grubberyPermitSummary = sandbox.grubberyPermitSummary;
  if (inboxUtilJs) vm.runInContext(inboxUtilJs, sandbox, { filename: 'inbox-util.js' });
  vm.runInContext(appJs, sandbox, { filename: 'app.js' });
  return { sandbox, byId, cmdInput, cmdResults, docEl, openedUrls, clipboardWrites, fetchCounts, abortedSignals, trinityPanels };
}

test('cmdUtil.evalMath handles arithmetic, precision, precedence, currency, and rejects dates/phones/ranges', () => {
  const h = createCmdHarness();
  const evalMath = (s) => h.sandbox.cmdUtil.evalMath(s);

  assert.equal(evalMath('2 + 3 * 4').value, 14);
  assert.equal(evalMath('(2 + 3) * 4').value, 20);
  assert.equal(evalMath('2 ^ 3 ^ 2').value, 512);
  assert.equal(evalMath('-2^2').value, -4, 'unary minus binds looser than exponentiation');
  assert.equal(evalMath('(-2)^2').value, 4);
  assert.equal(evalMath('2^-3').value, 0.125);
  assert.equal(evalMath('0.1 + 0.2').copyText, '0.3');
  assert.equal(evalMath('1234567890123 + 1').copyText, '1234567890124', 'safe integers keep full precision');
  assert.equal(evalMath('9007199254 * 1000').copyText, '9007199254000');
  assert.equal(evalMath('1,250 * 4').display, '5,000');
  assert.equal(evalMath('12 x 4').value, 48);
  assert.equal(evalMath('15 \u00f7 3').value, 5);
  assert.equal(evalMath('$48.50 * 1.07').display, '$51.90');
  assert.equal(evalMath('$48.50 * 1.07').copyText, '$51.90');
  assert.equal(evalMath('-(3 + 4) * 2').value, -14);
  assert.equal(evalMath('24 / 7').display, '3.42857142857143', 'spaced division evaluates');
  assert.equal(evalMath('9 - 5').value, 4, 'spaced subtraction evaluates');

  // Non-math, dates, phones (including +international), ranges/ratios, and hostile inputs must return null
  for (const bad of [
    '42', '-5', '24/7', '9-5', '555-1234', '2024-25', '0x10+1',
    '2026-12-19', '555-123-4567', '1-800-555-1234', '+1-800-555-1234', '+44-20-7946-0958',
    '12/25/2026', '10/10/24', '2026/12/19', '3-2-1', '4-6-8',
    '127.0.0.1', 'sampel-palnet', '10 / 0', '10 % 0', '2 ^ 10000',
    '('.repeat(25) + '1+1' + ')'.repeat(25), 'process.exit(1)', '1 + alert(1)'
  ]) {
    assert.equal(evalMath(bad), null, `expected null for ${bad}`);
  }
});

test('cmdUtil.parseDirectJump accepts safe paths/URLs and blocks XSS or protocol-relative URLs', () => {
  const h = createCmdHarness();
  const jump = (s) => vm.runInContext(`cmdUtil.parseDirectJump(${JSON.stringify(s)}, safeUrl, inboxUtil.safeLocalUrl)`, h.sandbox);

  assert.equal(jump('/apps/lattice').badge, 'Path');
  assert.equal(jump('/grubbery/explorer').href, '/grubbery/explorer');
  assert.equal(jump('https://urbit.org/docs').badge, 'URL');
  assert.equal(jump('http://localhost:8080/v1').badge, 'URL');

  assert.equal(jump('/'), null);
  assert.equal(jump('//evil.com/x'), null);
  assert.equal(jump('/\\evil.com'), null);
  assert.equal(jump('javascript:alert(1)'), null);
  assert.equal(jump('data:text/html,<script>'), null);
  assert.equal(jump('https://evil.com" onclick="x'), null);
  assert.equal(jump('https://'), null);
});

test('Cmd+K without AI supports fuzzy apps, real commands, calc copy, Today, real PS Inbox, Catalog, People, and Lattice', async () => {
  assert.match(homeHtml, /id="cmd-live"[^>]*aria-live="polite"/, 'home.html ships static #cmd-live region');
  const h = createCmdHarness();
  await wait(15);
  // Build real pending ask through real pendingAsksResult + permit-summary.js (V1, T4)
  const askCount = await vm.runInContext(`
    (async () => {
      applyHelperStatus({ ready: false, configured: false, funded: false, free: false, balance_micro: 0, balance_text: '' });
      renderTiles([
        { name: 'calendar', title: 'Calendar', info: 'Events and schedules', kind: 'app', href: '/apps/calendar', color: '#2b6cb0' },
        { name: 'lattice', title: 'Lattice', info: 'Wiki and memory', kind: 'app', href: '/apps/lattice', color: '#5b46c4' },
        { name: 'explorer', title: 'Explorer', info: 'Namespace browser', kind: 'utility', href: '/grubbery/explorer', color: '#333' },
        { name: 'mempool', title: 'The Mempool', info: 'Bitcoin explorer', kind: 'app', href: '/apps/mempool', color: '#111' },
        { name: 'theme-park', title: 'Theme Park', info: 'Hidden theme app', kind: 'app', hidden: true, href: '/apps/theme-park', color: '#222' },
        { name: 'secret', title: 'Secret Vault', info: 'Hidden vault', kind: 'app', hidden: true, href: '/apps/secret', color: '#222' }
      ]);
      widgetData = {
        calendar: {
          highlight: { title: 'Design Standup', subtitle: 'Room B', meta: '10:00 AM', href: '/apps/calendar' },
          items: [{ title: 'Dentist Visit', subtitle: 'Downtown', meta: '3:00 PM', href: '/apps/calendar' }]
        }
      };
      var askRes = await pendingAsksResult();
      bellNotes = askRes.items.concat([
        { id: 'perm-dup', app: 'permissions', from: '/apps/shell', mack: null, metadata: { title: 'vault wants permissions', body: 'A new access request', url: '/apps/grubbery/permits?app=%2Fapps%2Fvault' } },
        { id: 'note-1', app: 'chat', mack: null, metadata: { title: 'Dinner plans tonight', body: 'Meet at the zebra cafe', url: '/apps/chat/dm' } },
        { id: 'note-read', app: 'chat', mack: 1700000000000, metadata: { title: 'Already Read Message', body: 'ignore' } }
      ]);
      return askRes.items.length;
    })();
  `, h.sandbox);
  assert.equal(askCount, 1, 'real pendingAsksResult + permit-summary.js produced 1 pending ask');

  assert.match(h.cmdInput.placeholder, /Search apps, people, commands, or math/);

  // Focus warms contacts, stock catalog, and Lattice page-tree once within TTL
  h.cmdInput.dispatch('focus');
  await wait(25);
  h.cmdInput.dispatch('blur');
  h.cmdInput.dispatch('focus');
  await wait(25);
  assert.equal(h.fetchCounts['/apps/lattice/page-tree'], 1);
  assert.equal(h.fetchCounts['/grubbery/tiles/desks/stock'], 1);
  assert.equal(h.fetchCounts['/~/scry/contacts/all.json'] || 0, 0, 'focus alone does not trigger heavy all.json directory scry');

  // 1. Inline calculator + Enter copies asynchronously, shows Copied badge, and updates persistent #cmd-live region
  h.cmdInput.value = '48 * 7.5';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'calc');
  assert.match(h.cmdResults.textContent, /= 360/);
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(h.clipboardWrites, ['360']);
  assert.match(h.cmdResults.textContent, /Copied/);
  const liveEl = h.byId.get('cmd-live');
  assert.ok(liveEl, 'persistent #cmd-live live region exists outside #cmd-results');
  assert.equal(liveEl.getAttribute('aria-live'), 'polite');
  assert.match(liveEl.textContent, /Copied 360/);

  // 2. Fuzzy app search (typo) + hidden app surfaced with Hidden tag
  h.cmdInput.value = 'Calnedar';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'calendar');

  h.cmdInput.value = 'secret';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'secret');
  assert.match(h.cmdResults.textContent, /Hidden/);

  // 3. Built-in commands execute real shell modals (B1), strong commands outrank weak/hidden tiles (N12), and modals blur #cmd-input (N16)
  h.cmdInput.value = 'theme';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'command', 'exact theme command outranks both weak "The Mempool" and hidden "Theme Park"');
  assert.equal(h.sandbox.cmdResultItems[0].id, 'theme');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.docEl.getAttribute('data-theme'), 'dark');

  h.cmdInput.value = '> install';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].id, 'install');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('get-backdrop').classList.contains('open'), true, '> install opens real Install modal');
  h.byId.get('get-backdrop').classList.remove('open');

  // N16 & V4: Opening Settings blurs #cmd-input (without focusing #pref-assistant-name) and ignores palette typing/Enter behind modal
  h.cmdInput.focus();
  h.cmdInput.value = '> settings';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].id, 'settings');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('profile-backdrop').classList.contains('open'), true, '> settings opens real Settings modal');
  assert.equal(h.cmdInput._focused, false, '#cmd-input is blurred when Settings modal opens');
  assert.notEqual(h.byId.get('pref-assistant-name')._focused, true, 'openSettings does not auto-focus text input (V4)');
  const themeBefore = h.docEl.getAttribute('data-theme');
  h.cmdInput.value = 'theme';
  h.cmdInput.dispatch('input');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.docEl.getAttribute('data-theme'), themeBefore, 'palette does not flip theme behind open Settings modal');
  h.byId.get('profile-backdrop').classList.remove('open');

  h.cmdInput.value = '> pin link';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].id, 'pin-link');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('get-backdrop').classList.contains('open'), true, '> pin link opens Pin a link dialog');
  assert.equal(h.byId.get('get-panel').classList.contains('pin'), true);
  h.byId.get('get-backdrop').classList.remove('open');

  // Click path on button row (> drawer)
  h.cmdInput.value = '> drawer';
  h.cmdInput.dispatch('input');
  const drawerBtn = h.cmdResults.querySelectorAll('[data-cmd-idx]')[0];
  assert.equal(drawerBtn.tagName, 'button');
  drawerBtn.click();
  assert.deepEqual(h.trinityPanels, ['matrix'], 'clicking > drawer opens App Drawer via openAppDrawer()');

  h.cmdInput.value = 'explorer';
  h.cmdInput.dispatch('input');
  const expCmds = h.sandbox.cmdResultItems.filter((x) => x.kind === 'command' && x.id === 'explorer');
  assert.equal(expCmds.length, 0, 'built-in Explorer command deduplicated when Explorer tile is already shown');

  // 4. Today calendar event search
  h.cmdInput.value = 'standup';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'today');
  assert.equal(h.sandbox.cmdResultItems[0].title, 'Design Standup');

  // 5. Real PS-built Inbox data shapes (B2, N4, N10, V1, R16): body search, mack filter, dedupe, no boilerplate match, ack on Enter & click
  vm.runInContext('var __ackedIds = []; bellAck = function(id){ __ackedIds.push(id); };', h.sandbox);
  h.cmdInput.value = 'zebra cafe';
  h.cmdInput.dispatch('input');
  const bodyHit = h.sandbox.cmdResultItems.find((x) => x.kind === 'inbox');
  assert.ok(bodyHit, 'unread inbox note body text is searchable');
  assert.equal(bodyHit.title, 'Dinner plans tonight');
  assert.equal(bodyHit.subtitle, 'Meet at the zebra cafe', 'real copy.subtitle shown');
  assert.equal(bodyHit.href, '/apps/chat/dm');
  // Click path on inbox anchor also acks (kills R16)
  const inboxAnchor = h.cmdResults.querySelectorAll('[data-cmd-idx]')[0];
  assert.equal(inboxAnchor.tagName, 'a');
  inboxAnchor.click();
  await wait(5);
  assert.deepEqual(Array.from(vm.runInContext('__ackedIds.slice()', h.sandbox)), ['note-1'], 'clicking unread inbox row acks it (kills R16)');
  vm.runInContext('__ackedIds.length = 0;', h.sandbox);
  // Enter path on inbox row also acks (kills R15)
  h.cmdInput.value = 'zebra cafe';
  h.cmdInput.dispatch('input');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.deepEqual(Array.from(vm.runInContext('__ackedIds.slice()', h.sandbox)), ['note-1'], 'opening unread inbox row via Enter acks it');

  h.cmdInput.value = 'already read';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'inbox').length, 0, 'note with mack timestamp is excluded');

  // N4 & V1: boilerplate words "things" / "these" from real pendingAsksResult must NOT match pending asks (kills R5)
  h.cmdInput.value = 'things';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'inbox').length, 0, 'boilerplate "things" does not match asks');
  h.cmdInput.value = 'these';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'inbox').length, 0, 'boilerplate "these" does not match asks');

  // N4 & V1: permission note + real pending ask for Vault deduplicate to ONE ask row with real PS summary (kills R6, R29)
  h.cmdInput.value = 'vault';
  h.cmdInput.dispatch('input');
  const vaultInboxHits = h.sandbox.cmdResultItems.filter((x) => x.kind === 'inbox');
  assert.equal(vaultInboxHits.length, 1, 'duplicate shell permission note and pending ask deduplicate to one row');
  assert.equal(vaultInboxHits[0].badge, 'Permission');
  assert.equal(vaultInboxHits[0].noteId, '', 'surviving deduplicated row is the real ask, not the shell note');
  assert.equal(vaultInboxHits[0].href, '/apps/grubbery/permits?app=%2Fapps%2Fvault');
  assert.match(vaultInboxHits[0].title, /vault wants permissions/i);
  assert.match(vaultInboxHits[0].subtitle, /Serve web pages and handle HTTP requests \+2 more/, 'real PS summary shown on ask row');

  // Secondary capability label hidden behind "+2 more" is also searchable on the real ask
  h.cmdInput.value = 'usergroup';
  h.cmdInput.dispatch('input');
  const secAskHit = h.sandbox.cmdResultItems.find((x) => x.kind === 'inbox');
  assert.ok(secAskHit, 'secondary PS capability label hidden behind +2 more is searchable');
  assert.equal(secAskHit.href, '/apps/grubbery/permits?app=%2Fapps%2Fvault');

  // 6. Recommended catalog (M14): synced-only stock app (NOT in allTiles!) is excluded by `it.synced`, uninstalled Orrery included
  h.cmdInput.value = 'synced tracker';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'stock').length, 0, 'synced stock item excluded even without matching installed tile');

  h.cmdInput.value = 'digest';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'stock');
  assert.equal(h.sandbox.cmdResultItems[0].name, 'orrery');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('get-backdrop').classList.contains('open'), true, 'stock row opens real Install modal');
  h.byId.get('get-backdrop').classList.remove('open');

  // 7. People & real Stranger guard end-to-end (I1, T1)
  h.cmdInput.value = 'andrea';
  h.cmdInput.dispatch('input');
  const personRow = h.sandbox.cmdResultItems.find((x) => x.kind === 'person');
  assert.ok(personRow);
  assert.equal(personRow.directCall, false);
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('dialer-backdrop').classList.contains('open'), true);
  assert.equal(h.byId.get('dialer-input').value, '~lodpel-bonhut');
  vm.runInContext('closeDialerNow(false);', h.sandbox);

  // T1: Stub REAL startVoiceCall and invoke REAL submitQuickDial to prove follow-up dialer Enter cannot dial stranger
  vm.runInContext('var __voiceCalls = []; startVoiceCall = function(s){ __voiceCalls.push(s); };', h.sandbox);
  h.cmdInput.value = 'call random';
  h.cmdInput.dispatch('input');
  await wait(25);
  assert.equal(h.fetchCounts['/~/scry/contacts/all.json'], 1, 'call prefix triggers cached all.json load');
  const callStranger = h.sandbox.cmdResultItems.find((x) => x.kind === 'person' && x.contact.ship === '~sorwyl-dalnut');
  assert.ok(callStranger);
  assert.equal(callStranger.canEnterCall, false);
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.byId.get('dialer-backdrop').classList.contains('open'), true);
  assert.equal(h.byId.get('dialer-input').value, 'random', 'stranger Enter seeds query, never literal @p');
  vm.runInContext('submitQuickDial({ preventDefault: function(){} });', h.sandbox);
  assert.deepEqual(Array.from(vm.runInContext('__voiceCalls.slice()', h.sandbox)), [], 'real submitQuickDial after stranger Enter places NO call');
  // Prove the assertion is non-vacuous: seeding the literal @p WOULD dial through submitQuickDial
  h.byId.get('dialer-input').value = '~sorwyl-dalnut';
  vm.runInContext('submitQuickDial({ preventDefault: function(){} });', h.sandbox);
  assert.deepEqual(Array.from(vm.runInContext('__voiceCalls.slice()', h.sandbox)), ['~sorwyl-dalnut'], 'submitQuickDial dials when literal @p is present');
  vm.runInContext('__voiceCalls.length = 0; closeDialerNow(false);', h.sandbox);

  // Active call guard: Cmd+K person execution never hangs up an in-progress call
  vm.runInContext('callState.active = true;', h.sandbox);
  h.cmdInput.value = 'call andrea';
  h.cmdInput.dispatch('input');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.deepEqual(Array.from(vm.runInContext('__voiceCalls.slice()', h.sandbox)), [], 'active call is not interrupted');
  vm.runInContext('callState.active = false; closeDialerNow(false);', h.sandbox);

  // 8. Lattice wiki local page-tree with real share modes (shared, clearweb, private, link node) + content-search scopes
  h.cmdInput.value = 'rust ownership';
  h.cmdInput.dispatch('input');
  const wikiShared = h.sandbox.cmdResultItems.find((x) => x.kind === 'lattice');
  assert.equal(wikiShared.href, '/apps/lattice/app?name=articles%2Frust-guide');
  assert.equal(wikiShared.badge, 'Shared Wiki');

  h.cmdInput.value = 'public release';
  h.cmdInput.dispatch('input');
  const wikiClearweb = h.sandbox.cmdResultItems.find((x) => x.kind === 'lattice');
  assert.equal(wikiClearweb.badge, 'Public Wiki');
  assert.match(wikiClearweb.subtitle, /^Public \u00b7 /);

  h.cmdInput.value = 'roadmap';
  h.cmdInput.dispatch('input');
  const wikiPrivate = h.sandbox.cmdResultItems.find((x) => x.kind === 'lattice');
  assert.equal(wikiPrivate.badge, 'Private Wiki');
  assert.match(wikiPrivate.subtitle, /^Private \u00b7 /);

  h.cmdInput.value = 'external-doc';
  h.cmdInput.dispatch('input');
  const wikiLink = h.sandbox.cmdResultItems.find((x) => x.kind === 'lattice');
  assert.equal(wikiLink.badge, 'Wiki Link', 'link node without share is NOT falsely labeled Private Wiki');

  h.cmdInput.value = 'wiki grubbery';
  h.cmdInput.dispatch('input');
  await wait(500);
  const wikiHits = h.sandbox.cmdResultItems.filter((x) => x.kind === 'lattice');
  const wikiKeys = wikiHits.map((x) => x.key);
  assert.ok(wikiKeys.includes('notes/grubbery-roadmap'), 'private scope preserved in content-search');
  assert.ok(wikiKeys.includes('blog/grubbery-launch'), 'clearweb scope preserved in content-search');
  assert.ok(wikiKeys.includes('shared/grubbery-notes'), 'urbit scope preserved in content-search');
  assert.equal(wikiHits.find((x) => x.key === 'blog/grubbery-launch').badge, 'Public Wiki');
  assert.equal(wikiHits.find((x) => x.key === 'shared/grubbery-notes').badge, 'Shared Wiki');

  h.cmdInput.value = 'memory grubbery';
  h.cmdInput.dispatch('input');
  await wait(500);
  const memRow = h.sandbox.cmdResultItems.find((x) => x.kind === 'lattice' && x.scope === 'knowledge');
  assert.ok(memRow);
  assert.equal(memRow.href, '/apps/lattice/app?view=know&key=%2Fproject%2Fgrubbery%2Frelease');
  assert.equal(memRow.badge, 'Private Memory');

  // Direct path jump opens in new tab on Enter
  h.cmdInput.value = '/apps/calendar';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'jump');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.openedUrls[h.openedUrls.length - 1], '/apps/calendar');
});

test('Cmd+K handles missing/rejected clipboard honestly without false Copied badge', async () => {
  const h1 = createCmdHarness({ clipboard: null });
  h1.cmdInput.value = '10 + 5';
  h1.cmdInput.dispatch('input');
  h1.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  await wait(10);
  assert.doesNotMatch(h1.cmdResults.textContent, /Copied/);

  const h2 = createCmdHarness({ clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
  h2.cmdInput.value = '10 + 5';
  h2.cmdInput.dispatch('input');
  h2.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  await wait(10);
  assert.doesNotMatch(h2.cmdResults.textContent, /Copied/);
});

test('Cmd+K retries after transient 500s, preserves contacts on failed TTL refresh (N2), expires content-search TTL (N8), and handles all.json 200/404/500 cleanly (T2, N9)', async () => {
  let failTransient = true;
  let failPartialBook = false;
  let contentVersion = 1;
  let releaseAll200;
  const allGate200 = new Promise((r) => { releaseAll200 = r; });
  let slowResolve;
  const slowContentPromise = new Promise((r) => { slowResolve = r; });

  const h = createCmdHarness({
    onFetch: (url) => {
      if (failTransient && (url === '/grubbery/tiles/desks/stock' || url === '/apps/lattice/page-tree' || url.startsWith('/grubbery/contacts/api') || url.startsWith('/~/scry/contacts/v1') || url.startsWith('/~/scry/pals'))) {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      }
      if (failPartialBook && url === '/~/scry/contacts/v1/book.json') {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      }
      if (failTransient && url.startsWith('/apps/lattice/content-search?q=grubbery')) {
        return Promise.resolve({ ok: false, status: 502, json: () => Promise.resolve(null) });
      }
      if (url === '/apps/lattice/content-search?q=grubbery' && contentVersion === 2) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ ok: true, rows: [['knowledge', '/project/grubbery/new-memory', '9', 'grubbery']] })
        });
      }
      if (url === '/apps/lattice/content-search?q=slowquery') {
        return slowContentPromise;
      }
      if (url === '/apps/lattice/content-search?q=fastquery') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ ok: true, rows: [['private', 'notes/fast-hit', '4', 'fastquery']] })
        });
      }
      if (url === '/~/scry/contacts/all.json') {
        return allGate200;
      }
      return null;
    }
  });

  vm.runInContext(`
    renderTiles([{ name: 'lattice', title: 'Lattice', kind: 'app', href: '/apps/lattice' }]);
  `, h.sandbox);

  // I2 & M7: Transient 500 on first focus is NOT cached; second focus recovers stock, page-tree, AND contacts
  h.cmdInput.dispatch('focus');
  await wait(25);
  failTransient = false;
  h.cmdInput.dispatch('blur');
  h.cmdInput.dispatch('focus');
  await wait(25);
  assert.equal(h.fetchCounts['/grubbery/tiles/desks/stock'], 2);
  assert.equal(h.fetchCounts['/apps/lattice/page-tree'], 2);
  assert.equal(h.fetchCounts['/grubbery/contacts/api/overlays'], 2);
  h.cmdInput.value = 'digest';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'stock').length, 1);
  h.cmdInput.value = 'andrea';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'person').length, 1, 'contacts recover after initial 500 (kills M7)');

  // N2: Failed TTL refresh (all 5 endpoints return 500) must NOT wipe good contacts from palette or dialerContacts,
  // and V5: persistent outage backs off for 15s instead of refetching 5 endpoints on every keystroke
  vm.runInContext('cmdContactsFastAt = Date.now() - 120000;', h.sandbox);
  failTransient = true;
  h.cmdInput.dispatch('blur');
  h.cmdInput.dispatch('focus');
  await wait(25);
  const overlaysAfterOutageFocus = h.fetchCounts['/grubbery/contacts/api/overlays'];
  for (const s of ['a', 'an', 'and', 'andr', 'andre', 'andrea']) {
    h.cmdInput.value = s;
    h.cmdInput.dispatch('input');
    await wait(5);
  }
  assert.equal(h.fetchCounts['/grubbery/contacts/api/overlays'], overlaysAfterOutageFocus, 'persistent contacts outage backs off during typing (V5)');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'person').length, 1, 'failed TTL refresh keeps good contacts in palette');
  assert.ok(vm.runInContext('dialerContacts.length', h.sandbox) > 0, 'failed TTL refresh keeps good dialerContacts');

  // N2 & V2 partial failure: wait for any pending load to settle first, then run a real partial refresh
  // where v1/book.json returns 500 while overlays returns 200 -> assert overlays updated AND tlonBook kept ~lodpel-bonhut (kills R4)
  await wait(25);
  failTransient = false;
  failPartialBook = true;
  vm.runInContext('cmdContactsFastAt = Date.now() - 120000; cmdContactsFastFailAt = 0;', h.sandbox);
  const overlaysBeforePartial = h.fetchCounts['/grubbery/contacts/api/overlays'];
  const bookBeforePartial = h.fetchCounts['/~/scry/contacts/v1/book.json'];
  h.cmdInput.dispatch('blur');
  h.cmdInput.dispatch('focus');
  await wait(30);
  assert.equal(h.fetchCounts['/grubbery/contacts/api/overlays'], overlaysBeforePartial + 1, 'partial refresh ran overlays fetch');
  assert.equal(h.fetchCounts['/~/scry/contacts/v1/book.json'], bookBeforePartial + 1, 'partial refresh ran failing v1/book.json fetch');
  assert.ok(vm.runInContext(`!!(cmdContactsFastCache && cmdContactsFastCache.tlonBook && cmdContactsFastCache.tlonBook['~lodpel-bonhut'])`, h.sandbox), 'partial refresh failure preserves tlonBook entry (kills R4)');
  h.cmdInput.value = 'andrea';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems.filter((x) => x.kind === 'person').length, 1, 'Andrea remains searchable after partial v1/book.json 500');
  failPartialBook = false;

  // I2 & N8: Transient 502 on content-search is NOT cached; after TTL expiry, new memory is picked up
  failTransient = true;
  h.cmdInput.value = 'memory grubbery';
  h.cmdInput.dispatch('input');
  await wait(500);
  failTransient = false;
  h.cmdInput.value = '';
  h.cmdInput.dispatch('input');
  h.cmdInput.value = 'memory grubbery';
  h.cmdInput.dispatch('input');
  await wait(500);
  assert.equal(h.fetchCounts['/apps/lattice/content-search?q=grubbery'], 2);
  assert.ok(h.sandbox.cmdResultItems.some((x) => x.key === '/project/grubbery/release'));

  // Age content-search cache past 60s TTL (N8) and verify fresh fetch picks up new memory
  contentVersion = 2;
  vm.runInContext(`cmdLatticeSearchCache['memory:grubbery'].at = Date.now() - 120000;`, h.sandbox);
  h.cmdInput.value = '';
  h.cmdInput.dispatch('input');
  h.cmdInput.value = 'memory grubbery';
  h.cmdInput.dispatch('input');
  await wait(500);
  assert.equal(h.fetchCounts['/apps/lattice/content-search?q=grubbery'], 3);
  assert.ok(h.sandbox.cmdResultItems.some((x) => x.key === '/project/grubbery/new-memory'), 'content-search refreshes after TTL');

  // AbortController aborts in-flight content-search and ignores out-of-order stale response
  h.cmdInput.value = 'wiki slowquery';
  h.cmdInput.dispatch('input');
  await wait(500);
  h.cmdInput.value = 'wiki fastquery';
  h.cmdInput.dispatch('input');
  assert.ok(h.abortedSignals.length >= 1, 'prior in-flight content-search aborted via AbortController');
  await wait(500);
  assert.ok(h.sandbox.cmdResultItems.some((x) => x.key === 'notes/fast-hit'));
  slowResolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, rows: [['private', 'notes/stale-hit', '9', 'slowquery']] }) });
  await wait(20);
  assert.ok(!h.sandbox.cmdResultItems.some((x) => x.key === 'notes/stale-hit'), 'stale out-of-order response must not overwrite current results');

  // I3: Typing ~ in general mode NEVER fetches all.json
  for (const s of ['~s', '~sa', '~sam', '~samp', '~sampe']) {
    h.cmdInput.value = s;
    h.cmdInput.dispatch('input');
  }
  assert.equal(h.fetchCounts['/~/scry/contacts/all.json'] || 0, 0, '~ in general mode does not fetch all.json');

  // T2 & M2: Pending all.json across 6 call-mode keystrokes resolves with 200 contact and runs mergeContacts EXACTLY ONCE
  vm.runInContext('var __merges = 0; var __origMerge = dialerUtil.mergeContacts; dialerUtil.mergeContacts = function(s){ __merges++; return __origMerge(s); };', h.sandbox);
  for (const s of ['call b', 'call bu', 'call bus', 'call busb', 'call busby', 'call busby ']) {
    h.cmdInput.value = s;
    h.cmdInput.dispatch('input');
  }
  const mergesBefore = vm.runInContext('__merges', h.sandbox);
  releaseAll200({ ok: true, status: 200, json: () => Promise.resolve({ '~bus': { nickname: 'Busby' } }) });
  await wait(25);
  assert.equal(vm.runInContext('__merges', h.sandbox) - mergesBefore, 1, 'pending all.json resolution triggers exactly 1 merge (kills M2)');

  // N9 & I3: Separate harness for 404 caching and 500 backoff on all.json
  const h404 = createCmdHarness({
    onFetch: (url) => url === '/~/scry/contacts/all.json' ? Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) }) : null
  });
  for (const s of ['call a', 'call ab', 'call abc']) {
    h404.cmdInput.value = s;
    h404.cmdInput.dispatch('input');
    await wait(10);
  }
  assert.equal(h404.fetchCounts['/~/scry/contacts/all.json'], 1, '404 all.json cached without refetching');

  const h500 = createCmdHarness({
    onFetch: (url) => url === '/~/scry/contacts/all.json' ? Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) }) : null
  });
  for (const s of ['call a', 'call ab', 'call abc', 'call abcd', 'call abcde', 'call abcdef']) {
    h500.cmdInput.value = s;
    h500.cmdInput.dispatch('input');
    await wait(10);
  }
  assert.equal(h500.fetchCounts['/~/scry/contacts/all.json'], 1, '500 all.json backs off instead of refetching on every keystroke (N9)');
  // Once 15s backoff expires, next call-mode query retries all.json
  vm.runInContext('dialerTlonAllFailAt = Date.now() - 20000;', h500.sandbox);
  h500.cmdInput.value = 'call retry';
  h500.cmdInput.dispatch('input');
  await wait(15);
  assert.equal(h500.fetchCounts['/~/scry/contacts/all.json'], 2, 'all.json retries after 15s 5xx backoff expires');
});

test('Cmd+K ranks strong tiles ahead of fuzzy people/pages in prefix modes (N3, N14) and keeps Ask AI / Shift+Enter', async () => {
  const asked = [];
  const h = createCmdHarness({
    onFetch: (url, init) => {
      if (url === '/apps/grubbery/helper/status') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ready: true, configured: true, funded: true, free: false, balance_micro: 5000000, balance_text: '$5.00', mode: 'proxy' }) });
      }
      if (url === '/apps/grubbery/helper/stream' || url === '/apps/grubbery/helper/ask') {
        asked.push(JSON.parse(init.body));
        return Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: () => Promise.resolve({ answer: 'ok' }) });
      }
      return null;
    }
  });
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: false, balance_micro: 5000000, balance_text: '$5.00', mode: 'proxy' });
    renderTiles([
      { name: 'lattice', title: 'Lattice', info: 'Wiki', kind: 'app', href: '/apps/lattice' },
      { name: 'notes-app', title: 'Notes App', info: 'Scratch pad', kind: 'app', href: '/apps/notes-app' },
      { name: 'local-notes', title: 'Local Notes', info: 'Quick local notes', kind: 'app', href: '/apps/local-notes' },
      { name: 'call-log', title: 'Call Log', info: 'Recent calls', kind: 'app', href: '/apps/call-log' },
      { name: 'hidden-call-log', title: 'Call History', info: 'Hidden call app', kind: 'app', hidden: true, href: '/apps/call-history' },
      { name: 'weak-andrea-info', title: 'Workspace', info: 'Call Andrea notes', kind: 'app', href: '/apps/workspace' },
      { name: 'mem-stats', title: 'Mem Stats', info: 'Memory usage', kind: 'app', href: '/apps/mem-stats' }
    ]);
    var __calls = [];
    startVoiceCall = function(s){ __calls.push(s); };
  `, h.sandbox);

  // Warm contacts (includes Lionel Gold & Paloma Gomez whose names subsequence-match "log") and Lattice page-tree (includes dev/app-ideas)
  h.cmdInput.dispatch('focus');
  await wait(25);

  // N3: `call log` + Enter MUST open Call Log tile and place ZERO calls despite Lionel Gold / Paloma Gomez
  h.cmdInput.value = 'call log';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile', 'exact "Call Log" tile ranks ahead of subsequence-matched Lionel Gold');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'call-log');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.deepEqual(Array.from(vm.runInContext('__calls.slice()', h.sandbox)), [], 'call log + Enter never dials Lionel Gold');
  assert.equal(h.openedUrls[h.openedUrls.length - 1], '/apps/call-log');

  // V3: Even when a Call tile is hidden, exact title `call history` beats any contact and places ZERO calls (kills R21)
  vm.runInContext(`
    allTiles.forEach(function(t){ if (t.name === 'call-log') t.hidden = true; });
  `, h.sandbox);
  h.cmdInput.value = 'call log';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile', 'hidden exact "Call Log" tile still beats Lionel Gold in call mode (V3)');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'call-log');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.deepEqual(Array.from(vm.runInContext('__calls.slice()', h.sandbox)), [], 'hidden Call Log + Enter never dials Lionel Gold');
  vm.runInContext(`
    allTiles.forEach(function(t){ if (t.name === 'call-log') t.hidden = false; });
  `, h.sandbox);

  // R28: Weak description-only tile ("Call Andrea notes" in info) MUST NOT beat strong person "Call Andrea"
  h.cmdInput.value = 'call andrea';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'person', 'strong person match beats weak info-only tile (kills R28)');
  assert.equal(h.sandbox.cmdResultItems[0].contact.ship, '~lodpel-bonhut');

  // N14: `notes app` + Enter MUST open Notes App tile ahead of Lattice page `dev/app-ideas`
  h.cmdInput.value = 'notes app';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile', 'exact "Notes App" tile ranks ahead of Lattice page dev/app-ideas');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'notes-app');
  h.cmdInput.dispatch('keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(h.openedUrls[h.openedUrls.length - 1], '/apps/notes-app');

  // I4: keyword-prefixed ordinary app searches still surface matching tiles AND Ask AI row
  for (const [q, tileName] of [['notes app', 'notes-app'], ['notes local', 'local-notes'], ['call log', 'call-log'], ['mem stats', 'mem-stats']]) {
    h.cmdInput.value = q;
    h.cmdInput.dispatch('input');
    assert.ok(h.sandbox.cmdResultItems.some((x) => x.kind === 'tile' && x.tile.name === tileName), `${q} still finds ${tileName}`);
    assert.ok(h.sandbox.cmdResultItems.some((x) => x.kind === 'helper'), `${q} keeps Ask AI row`);
  }

  // I4, N5 & V6: natural AI prompts and dates/phones (including +international) keep Ask row and Enter asks AI
  for (const q of ['memory usage of my ship', 'call my mom please', '> what is grubbery', '24/7', '9-5', '12/25/2026', '1-800-555-1234', '+1-800-555-1234']) {
    h.cmdInput.value = q;
    h.cmdInput.dispatch('input');
    assert.ok(h.sandbox.cmdResultItems.some((x) => x.kind === 'helper'), `${q} keeps Ask AI row`);
    assert.equal(h.sandbox.cmdResultItems.some((x) => x.kind === 'calc'), false, `${q} does not trigger calc`);
  }

  // Shift+Enter forces Ask AI even when a tile is top match
  h.cmdInput.value = 'notes app';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile');
  h.cmdInput.dispatch('keydown', { key: 'Enter', shiftKey: true, preventDefault() {} });
  assert.equal(asked.length, 1, 'Shift+Enter bypasses top tile and asks AI');
  assert.match(JSON.stringify(asked[0]), /notes app/);
});

test('Cmd+K skips Lattice fetches when Lattice is not installed', async () => {
  const h = createCmdHarness();
  vm.runInContext(`
    renderTiles([
      { name: 'calendar', title: 'Calendar', info: 'Events', kind: 'app', href: '/apps/calendar' },
      { name: 'local-notes', title: 'Local Notes', info: 'Scratch pad', kind: 'app', href: '/apps/notes' }
    ]);
  `, h.sandbox);
  h.cmdInput.dispatch('focus');
  h.cmdInput.value = 'wiki roadmap';
  h.cmdInput.dispatch('input');
  await wait(500);
  assert.equal(h.fetchCounts['/apps/lattice/page-tree'] || 0, 0);
  assert.equal(Object.keys(h.fetchCounts).filter((u) => u.includes('content-search')).length, 0);
  assert.match(h.cmdResults.textContent, /Lattice is not installed/);

  // Even without Lattice installed, "notes local" still matches the installed Local Notes tile
  h.cmdInput.value = 'notes local';
  h.cmdInput.dispatch('input');
  assert.equal(h.sandbox.cmdResultItems[0].kind, 'tile');
  assert.equal(h.sandbox.cmdResultItems[0].tile.name, 'local-notes');
});
