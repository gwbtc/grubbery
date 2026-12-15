'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const PS = require('../desk/gub/nex/shell/ui/permit-summary.js');

function readRepo(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// Minimal self-contained DOM implementation sufficient to execute permits.html
// and app.js rendering, event wiring, and DOM queries in Node without deps.
function makeDom() {
  const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);

  function decodeEntities(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&#9888;/g, '\u26a0')
      .replace(/&#9656;/g, '\u25b8')
      .replace(/&#9662;/g, '\u25be')
      .replace(/&#8594;/g, '\u2192');
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  class ClassList {
    constructor(el) {
      this.el = el;
    }
    _set() {
      const cls = this.el.attrs.class || '';
      return new Set(cls.split(/\s+/).filter(Boolean));
    }
    _save(s) {
      this.el.attrs.class = Array.from(s).join(' ');
    }
    add(...names) {
      const s = this._set();
      names.forEach((n) => s.add(n));
      this._save(s);
    }
    remove(...names) {
      const s = this._set();
      names.forEach((n) => s.delete(n));
      this._save(s);
    }
    contains(name) {
      return this._set().has(name);
    }
    toggle(name, force) {
      const s = this._set();
      const on = force === undefined ? !s.has(name) : !!force;
      if (on) s.add(name);
      else s.delete(name);
      this._save(s);
      return on;
    }
  }

  class TextNode {
    constructor(text) {
      this.nodeType = 3;
      this.textContent = String(text);
    }
  }

  class Element {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = String(tag).toUpperCase();
      this.attrs = {};
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.dataset = {};
      this.listeners = {};
      this.classList = new ClassList(this);
      this.checked = false;
      this.disabled = false;
      this.hidden = false;
      this.value = '';
      this.scrollTop = 0;
      this.clientHeight = 600;
    }
    get id() {
      return this.attrs.id || '';
    }
    set id(v) {
      this.attrs.id = String(v);
    }
    get className() {
      return this.attrs.class || '';
    }
    set className(v) {
      this.attrs.class = String(v);
    }
    get title() {
      return this.attrs.title || '';
    }
    set title(v) {
      this.attrs.title = String(v);
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'hidden') this.hidden = true;
      if (k === 'checked') this.checked = true;
      if (k === 'disabled') this.disabled = true;
      if (k === 'value') this.value = String(v);
    }
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      if (this.tagName === 'SELECT' && child.tagName === 'OPTION') {
        if (this.value === '' || child.attrs.selected !== undefined) {
          this.value = child.value || child.textContent;
        }
      }
      return child;
    }
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    }
    dispatchEvent(evt) {
      const e = Object.assign({ target: this, stopPropagation() {}, preventDefault() {} }, evt);
      if (evt.type === 'click' && typeof this.onclick === 'function') this.onclick(e);
      if (evt.type === 'change' && typeof this.onchange === 'function') this.onchange(e);
      (this.listeners[evt.type] || []).forEach((fn) => fn.call(this, e));
    }
    click() {
      this.dispatchEvent({ type: 'click' });
    }
    getBoundingClientRect() {
      return { top: 0, left: 0, height: 100, width: 400 };
    }
    scrollTo() {}
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSimple(cur, sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    get textContent() {
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      this.children = val === '' || val == null ? [] : [new TextNode(String(val))];
    }
    get innerHTML() {
      return this.children
        .map((c) => (c.nodeType === 3 ? escapeHtml(c.textContent) : serializeEl(c)))
        .join('');
    }
    set innerHTML(html) {
      this.children = [];
      parseInto(this, String(html || ''));
    }
    querySelectorAll(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.nodeType !== 1) continue;
          if (parts.some((p) => matchesSelector(ch, p, this))) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  function serializeEl(el) {
    const tag = el.tagName.toLowerCase();
    const attrs = Object.entries(el.attrs)
      .map(([k, v]) => (v === '' ? k : `${k}="${v}"`))
      .join(' ');
    const open = attrs ? `<${tag} ${attrs}>` : `<${tag}>`;
    if (VOID_TAGS.has(tag)) return open;
    return `${open}${el.innerHTML}</${tag}>`;
  }

  function parseInto(parent, html) {
    const stack = [parent];
    const tokenRe = /<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = tokenRe.exec(html))) {
      const cur = stack[stack.length - 1];
      if (m[1]) {
        const closeTag = m[1].toUpperCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tagName === closeTag) {
            stack.length = i;
            break;
          }
        }
      } else if (m[2]) {
        const el = new Element(m[2]);
        const attrStr = m[3] || '';
        const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
        let a;
        while ((a = attrRe.exec(attrStr))) {
          const name = a[1];
          const rawVal = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '';
          el.setAttribute(name, decodeEntities(rawVal));
        }
        cur.appendChild(el);
        if (!m[4] && !VOID_TAGS.has(m[2].toLowerCase())) {
          stack.push(el);
        }
      } else if (m[5]) {
        cur.appendChild(new TextNode(decodeEntities(m[5])));
      }
    }
  }

  function matchesSimple(el, part) {
    if (!el || el.nodeType !== 1) return false;
    let rest = part.trim();
    const attrMatches = [];
    rest = rest.replace(/\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g, (_, k, v1, v2, v3) => {
      const v = v1 !== undefined ? v1 : v2 !== undefined ? v2 : v3;
      attrMatches.push([k.trim(), v]);
      return '';
    });
    let tag = '';
    const classes = [];
    let id = '';
    const mTag = rest.match(/^[a-zA-Z0-9-]+/);
    if (mTag) {
      tag = mTag[0].toUpperCase();
      rest = rest.slice(mTag[0].length);
    }
    const idRe = /#([a-zA-Z0-9_-]+)/g;
    let im;
    while ((im = idRe.exec(rest))) id = im[1];
    const clsRe = /\.([a-zA-Z0-9_-]+)/g;
    let cm;
    while ((cm = clsRe.exec(rest))) classes.push(cm[1]);

    if (tag && el.tagName !== tag) return false;
    if (id && el.id !== id) return false;
    for (const c of classes) {
      if (!el.classList.contains(c)) return false;
    }
    for (const [k, v] of attrMatches) {
      if (v === undefined) {
        if (el.getAttribute(k) === null) return false;
      } else if (el.getAttribute(k) !== v) {
        return false;
      }
    }
    return true;
  }

  function matchesSelector(el, sel, root) {
    const tokens = sel.trim().split(/\s+/);
    if (!matchesSimple(el, tokens[tokens.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = tokens.length - 2; i >= 0; i--) {
      let found = false;
      while (cur && cur !== root.parentNode) {
        if (matchesSimple(cur, tokens[i])) {
          found = true;
          cur = cur.parentNode;
          break;
        }
        cur = cur.parentNode;
      }
      if (!found) return false;
    }
    return true;
  }

  const body = new Element('body');
  const document = {
    body,
    createElement(tag) {
      return new Element(tag);
    },
    getElementById(id) {
      return body.querySelector('#' + id);
    },
    querySelector(sel) {
      return body.querySelector(sel);
    },
    querySelectorAll(sel) {
      return body.querySelectorAll(sel);
    }
  };
  return { document, body, Element };
}

function extractInlineScripts(html) {
  const scripts = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) scripts.push(m[1]);
  return scripts;
}

test('JS files and inline permits.html script parse cleanly with no syntax errors', () => {
  const summarySrc = readRepo('desk/gub/nex/shell/ui/permit-summary.js');
  const appSrc = readRepo('desk/gub/nex/shell/ui/app.js');
  const permitsHtml = readRepo('desk/gub/nex/shell/ui/permits.html');
  const scripts = extractInlineScripts(permitsHtml);

  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(summarySrc, { filename: 'permit-summary.js' }));
  assert.doesNotThrow(() => new vm.Script(appSrc, { filename: 'app.js' }));
  assert.doesNotThrow(() => new vm.Script(scripts[0], { filename: 'permits.html' }));
});

test('shell.hoon, home.html, and permits.html wire permit-summary.js consistently', () => {
  const shellHoon = readRepo('desk/gub/nex/shell.hoon');
  const homeHtml = readRepo('desk/gub/nex/shell/ui/home.html');
  const permitsHtml = readRepo('desk/gub/nex/shell/ui/permits.html');

  assert.match(shellHoon, /\/<\s+permit-summary-js\s+shell\/ui\/permit-summary\.js/);
  assert.match(shellHoon, /\[%over %& \[\/ui %'permit-summary\.js'\] \[\[\/ %mime\] permit-summary-js\]\]/);
  assert.match(shellHoon, /\?=\(\[%'permit-summary\.js' ~\] suffix\)/);

  const homeSummaryPos = homeHtml.indexOf('/apps/grubbery/permit-summary.js');
  const homeAppPos = homeHtml.indexOf('/grubbery/tiles/app.js');
  assert.ok(homeSummaryPos > 0 && homeSummaryPos < homeAppPos);

  const permitsSummaryPos = permitsHtml.indexOf('/apps/grubbery/permit-summary.js');
  const permitsInlinePos = permitsHtml.indexOf('var PS=window.grubberyPermitSummary');
  assert.ok(permitsSummaryPos > 0 && permitsSummaryPos < permitsInlinePos);
});

test('permits.html renders plain-language summary by default and collapses weir details behind Advanced', async () => {
  const permitsHtml = readRepo('desk/gub/nex/shell/ui/permits.html');
  const scriptSrc = extractInlineScripts(permitsHtml)[0];
  const { document, body } = makeDom();

  body.innerHTML =
    '<div id="app">' +
      '<div id="topbar">' +
        '<button id="collapse"></button>' +
        '<div id="modes">' +
          '<button data-mode="pending" class="active">Pending</button>' +
          '<button data-mode="applied">Applied</button>' +
          '<button data-mode="aliases">Aliases</button>' +
        '</div>' +
        '<span id="pending-badge"></span>' +
      '</div>' +
      '<div id="loading"></div>' +
      '<div id="legendbar"></div>' +
      '<div id="body"><div id="sidebar"></div><div id="main"><div id="cards"></div></div></div>' +
    '</div>';

  const calApp = '/apps/shell/desks/calendar.desk/desk/data/calendar';
  const frozenApp = '/apps/shell/desks/sandboxed.desk/desk/data/sandboxed';
  const posted = [];

  const mockData = {
    '/apps/grubbery/asks.json': [
      {
        app: calApp,
        path: calApp,
        poke: [
          { road: '/sys/eyre/main.server-state', why: 'Host the calendar UI' },
          { road: '@notifications/main.sig', why: 'Send event reminders', optional: true }
        ],
        peek: ['/sys/ames/usergroups'],
        make: ['/sys/eyre/requests'],
        groups: ['/public'],
        names: [{ alias: 'calendar', groups: ['/public'] }]
      },
      {
        app: frozenApp,
        path: frozenApp,
        poke: ['/sys/behn/main.behn-state'],
        peek: [],
        make: [],
        groups: [],
        names: []
      }
    ],
    '/apps/grubbery/approved.json': {
      [frozenApp]: {
        at: '~2026.12.14..12.00.00',
        poke: [],
        peek: [],
        make: [],
        groups: [],
        names: [],
        declared: {
          poke: ['/sys/behn/main.behn-state'],
          peek: [],
          make: [],
          groups: [],
          names: []
        }
      }
    },
    '/apps/grubbery/weirs.json': {
      [frozenApp]: {
        poke: [{ road: '/sys/behn/main.behn-state', status: 'denied' }],
        peek: [],
        make: []
      }
    },
    '/apps/grubbery/aliases.json': {
      '@notifications': [{ path: '/apps/shell/notifications', hidden: false }]
    },
    '/apps/grubbery/link.json': {},
    '/apps/grubbery/groups.json': ['/public', '/friends']
  };

  const sandbox = {
    window: {
      grubberyPermitSummary: PS,
      matchMedia: () => ({ matches: false })
    },
    document,
    location: { search: '', href: '/apps/grubbery/permits' },
    URLSearchParams,
    setTimeout: () => 0,
    confirm: () => true,
    fetch: (url, opts) => {
      if (opts && opts.method === 'POST') {
        posted.push({ url, body: JSON.parse(opts.body) });
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve(mockData[url] ?? {}) });
    }
  };
  sandbox.window.document = document;

  vm.runInNewContext(scriptSrc, sandbox, { filename: 'permits.html' });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  const card = document.querySelector(`.card[data-sel="${calApp}"]`);
  assert.ok(card, 'calendar pending card rendered');

  // Plain-language summary is shown by default
  const sumHead = card.querySelector('.sum-head');
  assert.equal(sumHead.textContent, 'This app wants to do these things:');
  const sumItems = card.querySelectorAll('.sum-item');
  const sumLabels = card.querySelectorAll('.sum-label').map((el) => el.textContent);
  assert.ok(sumLabels.some((t) => t.includes('Serve web pages and handle HTTP requests')));
  assert.ok(sumLabels.some((t) => t.includes('Read your usergroups')));
  assert.ok(sumLabels.some((t) => t.includes('Send notifications to your inbox')));
  assert.ok(sumLabels.some((t) => t.includes('Make parts of its data visible to everyone (/public)')));
  assert.ok(sumLabels.some((t) => t.includes('Let everyone (/public) discover @calendar on your ship')));

  // Severe system services (/sys/eyre, /sys/ames*) carry high styling + high privilege tag,
  // while /public shares carry caution styling and neutral aliases stay neutral.
  const eyreItem = sumItems.find((el) => el.textContent.includes('Serve web pages and handle HTTP requests'));
  assert.ok(eyreItem && eyreItem.classList.contains('high'), '/sys/eyre styled as high');
  assert.equal(eyreItem.querySelector('.sum-tag.high').textContent, 'high privilege');
  const amesItem = sumItems.find((el) => el.textContent.includes('Read your usergroups'));
  assert.ok(amesItem && amesItem.classList.contains('high'), '/sys/ames styled as high');
  assert.equal(amesItem.querySelector('.sum-tag.high').textContent, 'high privilege');
  const pubGroupItem = sumItems.find((el) => el.textContent.includes('Make parts of its data visible to everyone (/public)'));
  assert.ok(pubGroupItem && pubGroupItem.classList.contains('caution'), '/public group styled as caution');
  const pubShareItem = sumItems.find((el) => el.textContent.includes('Let everyone (/public) discover @calendar'));
  assert.ok(pubShareItem && pubShareItem.classList.contains('caution'), '/public share styled as caution');
  const notifItem = sumItems.find((el) => el.textContent.includes('Send notifications to your inbox'));
  assert.ok(notifItem && !notifItem.classList.contains('high') && !notifItem.classList.contains('caution'));

  // Author "why" explanation is visible right in the simple summary
  const whys = card.querySelectorAll('.sum-why').map((el) => el.textContent);
  assert.ok(whys.some((w) => w.includes('Host the calendar UI')));

  // Technical weir/road panel is collapsed behind Advanced by default
  const advPanel = card.querySelector('.adv-panel');
  const advBtn = card.querySelector('[data-act="toggle-adv"]');
  assert.equal(advPanel.hidden, true);
  assert.equal(advBtn.getAttribute('aria-expanded'), 'false');

  // Clicking Approve while Advanced is collapsed still grants all default-checked roads/groups/shares
  const approveBtn = card.querySelector('[data-act="approve"]');
  assert.equal(approveBtn.textContent, 'approve');
  approveBtn.click();
  const collapsedApprove = posted.find((p) => p.url === '/apps/grubbery/permits' && p.body.action === 'approve-weir');
  assert.ok(collapsedApprove, 'approve-weir posted while Advanced remained collapsed');
  assert.deepEqual(collapsedApprove.body.granted.poke, ['/sys/eyre/main.server-state', '@notifications/main.sig']);
  assert.deepEqual(collapsedApprove.body.granted.peek, ['/sys/ames/usergroups']);
  assert.deepEqual(collapsedApprove.body.granted.make, ['/sys/eyre/requests']);
  assert.deepEqual(collapsedApprove.body.granted.groups, ['/public']);
  assert.deepEqual(collapsedApprove.body.shares, { calendar: ['/public'] });
  posted.length = 0;

  // Wait for act() -> load() -> re-render so we inspect a fresh enabled card
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const card2 = document.querySelector(`.card[data-sel="${calApp}"]`);
  const advPanel2 = card2.querySelector('.adv-panel');
  const advBtn2 = card2.querySelector('[data-act="toggle-adv"]');
  const approveBtn2 = card2.querySelector('[data-act="approve"]');

  // Toggle Advanced open -> shows raw paths & checkboxes
  advBtn2.click();
  assert.equal(advPanel2.hidden, false);
  assert.equal(advBtn2.getAttribute('aria-expanded'), 'true');
  assert.ok(advPanel2.textContent.includes('/sys/eyre/main.server-state'));

  // Uncheck the optional @notifications road -> button updates to "apply selected" and excludes it
  const notifChk = card2.querySelectorAll('.chk').find((c) => c.getAttribute('data-road') === '@notifications/main.sig');
  assert.ok(notifChk);
  notifChk.checked = false;
  notifChk.dispatchEvent({ type: 'change' });
  assert.equal(approveBtn2.textContent, 'apply selected');

  approveBtn2.click();
  const approvePost = posted.find((p) => p.url === '/apps/grubbery/permits' && p.body.action === 'approve-weir');
  assert.ok(approvePost, 'approve-weir posted after customizing in Advanced');
  assert.deepEqual(approvePost.body.granted.poke, ['/sys/eyre/main.server-state']);
  assert.deepEqual(approvePost.body.granted.peek, ['/sys/ames/usergroups']);
  assert.deepEqual(approvePost.body.granted.make, ['/sys/eyre/requests']);
  assert.deepEqual(approvePost.body.granted.groups, ['/public']);
  assert.deepEqual(approvePost.body.shares, { calendar: ['/public'] });

  // Switch to Applied tab: frozen app shows plain-language frozen message, legend hidden until Advanced opens
  const appliedTab = document.querySelector('#modes button[data-mode="applied"]');
  appliedTab.click();
  assert.equal(document.getElementById('legendbar').innerHTML, '');
  const frozenCard = document.querySelector(`.card[data-sel="${frozenApp}"]`);
  assert.ok(frozenCard);
  assert.equal(frozenCard.querySelector('.sum-head').textContent, 'This app is frozen — no access granted.');
  assert.equal(frozenCard.querySelector('.adv-panel').hidden, true);

  frozenCard.querySelector('[data-act="toggle-adv"]').click();
  assert.equal(frozenCard.querySelector('.adv-panel').hidden, false);
  assert.ok(document.getElementById('legendbar').innerHTML.includes('in force on the weir'));
});

test('permits.html changed ask excludes previously denied roads from summary, notes them, and styles /sys/iris', async () => {
  const permitsHtml = readRepo('desk/gub/nex/shell/ui/permits.html');
  const scriptSrc = extractInlineScripts(permitsHtml)[0];
  const { document, body } = makeDom();

  body.innerHTML =
    '<div id="app">' +
      '<div id="topbar">' +
        '<button id="collapse"></button>' +
        '<div id="modes">' +
          '<button data-mode="pending" class="active">Pending</button>' +
          '<button data-mode="applied">Applied</button>' +
          '<button data-mode="aliases">Aliases</button>' +
        '</div>' +
        '<span id="pending-badge"></span>' +
      '</div>' +
      '<div id="loading"></div>' +
      '<div id="legendbar"></div>' +
      '<div id="body"><div id="sidebar"></div><div id="main"><div id="cards"></div></div></div>' +
    '</div>';

  const appPath = '/apps/shell/desks/sync.desk/desk/data/sync';
  const posted = [];
  const mockData = {
    '/apps/grubbery/asks.json': [
      {
        app: appPath,
        path: appPath,
        poke: [
          '/sys/eyre/main.server-state',
          '@notifications/main.sig',
          '/sys/iris/main.iris-state'
        ],
        peek: ['/sys/clay/desks/base'],
        make: [],
        groups: [],
        names: [{ alias: 'sync', groups: ['/public'] }]
      }
    ],
    '/apps/grubbery/approved.json': {
      [appPath]: {
        at: '~2026.12.14..12.00.00',
        poke: ['/sys/eyre/main.server-state'],
        peek: [],
        make: [],
        groups: [],
        names: [],
        declared: {
          poke: ['/sys/eyre/main.server-state', '@notifications/main.sig'],
          peek: [],
          make: [],
          groups: [],
          names: []
        }
      }
    },
    '/apps/grubbery/weirs.json': {},
    '/apps/grubbery/aliases.json': {
      '@notifications': [{ path: '/apps/shell/notifications', hidden: false }]
    },
    '/apps/grubbery/link.json': {},
    '/apps/grubbery/groups.json': ['/public']
  };

  const sandbox = {
    window: {
      grubberyPermitSummary: PS,
      matchMedia: () => ({ matches: false })
    },
    document,
    location: { search: '', href: '/apps/grubbery/permits' },
    URLSearchParams,
    setTimeout: () => 0,
    confirm: () => true,
    fetch: (url, opts) => {
      if (opts && opts.method === 'POST') {
        posted.push({ url, body: JSON.parse(opts.body) });
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve(mockData[url] ?? {}) });
    }
  };
  sandbox.window.document = document;

  vm.runInNewContext(scriptSrc, sandbox, { filename: 'permits.html' });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  const card = document.querySelector(`.card[data-sel="${appPath}"]`);
  assert.ok(card, 'changed ask card rendered');

  const items = card.querySelectorAll('.sum-item');
  const texts = items.map((el) => el.textContent);
  // Previously denied @notifications is excluded from the summary rather than silently omitted on approve
  assert.ok(!texts.some((t) => t.includes('notifications')), 'previously denied road omitted from summary');
  const note = card.querySelector('.sum-note');
  assert.ok(note && note.textContent.includes('1 previously denied path stays denied'), 'previously denied note shown');

  // Severity warnings for /sys/iris, /sys/eyre, /sys/clay, and /public share
  const irisItem = items.find((el) => el.textContent.includes('Make outbound internet requests'));
  assert.ok(irisItem && irisItem.classList.contains('high'), '/sys/iris styled as high');
  assert.equal(irisItem.querySelector('.sum-tag.high').textContent, 'high privilege');
  const clayItem = items.find((el) => el.textContent.includes('Read files from Urbit desks (Clay)'));
  assert.ok(clayItem && clayItem.classList.contains('caution'), '/sys/clay styled as caution');
  const pubShare = items.find((el) => el.textContent.includes('Let everyone (/public) discover @sync'));
  assert.ok(pubShare && pubShare.classList.contains('caution'), '/public share styled as caution');

  // Approving while collapsed grants exactly the shown roads and keeps the previously denied one denied
  card.querySelector('[data-act="approve"]').click();
  const approvePost = posted.find((p) => p.url === '/apps/grubbery/permits' && p.body.action === 'approve-weir');
  assert.ok(approvePost);
  assert.deepEqual(approvePost.body.granted.poke, ['/sys/eyre/main.server-state', '/sys/iris/main.iris-state']);
  assert.deepEqual(approvePost.body.granted.peek, ['/sys/clay/desks/base']);
});

test('bell panel shows plain-language ask cards with Advanced toggle and clarifies Mark all as read', async () => {
  const appSrc = readRepo('desk/gub/nex/shell/ui/app.js');
  const { document, body } = makeDom();

  // Extract the bell subsystem (lines up to bellFetch() call) so we run the real bell code
  // without needing the entire tile-grid / installer DOM.
  const endMarker = '  bellFetch();';
  const cut = appSrc.indexOf(endMarker);
  assert.ok(cut > 0, 'bell section boundary found in app.js');
  const bellSrc = appSrc.slice(0, cut);

  body.innerHTML =
    '<a id="bell"><span id="bell-count"></span></a>' +
    '<div id="bell-backdrop" class="open">' +
      '<div id="bell-panel">' +
        '<div id="bell-head">' +
          '<span>Notifications</span>' +
          '<div>' +
            '<button id="bell-ack-all" class="hdr-btn">Mark all as read</button>' +
            '<button class="hdr-btn">close</button>' +
          '</div>' +
        '</div>' +
        '<div id="bell-notes"></div>' +
      '</div>' +
    '</div>';

  const pokes = [];
  const calApp = '/apps/shell/desks/calendar.desk/desk/data/calendar';
  const asksResp = [
    {
      app: calApp,
      poke: ['/sys/eyre/main.server-state', '/sys/iris/main.iris-state', '/sys/behn/main.behn-state', '@ghost/main.sig'],
      peek: ['/sys/ames/usergroups'],
      make: ['/sys/eyre/requests'],
      groups: [],
      names: [{ alias: 'calendar', groups: ['/public'] }],
      unresolved: ['@ghost/main.sig']
    }
  ];
  const inboxResp = [
    {
      id: 'note-1',
      app: 'calendar',
      created_ms: Date.now() - 120000,
      mack: null,
      metadata: { title: 'Team standup in 10m', body: 'Room A' }
    }
  ];

  const locationMock = { href: '/apps/grubbery' };
  const sandbox = {
    window: { grubberyPermitSummary: PS, open: () => {} },
    document,
    location: locationMock,
    navigator: {},
    setInterval: () => 0,
    setTimeout: () => 0,
    encodeURIComponent,
    Date,
    Math,
    fetch: (url, opts) => {
      if (opts && opts.method === 'POST') {
        pokes.push({ url, body: JSON.parse(opts.body) });
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      if (url === '/apps/grubbery/asks.json') return Promise.resolve({ json: () => Promise.resolve(asksResp) });
      if (url === '/apps/grubbery/approved.json') return Promise.resolve({ json: () => Promise.resolve({}) });
      return Promise.resolve({ json: () => Promise.resolve(inboxResp) });
    }
  };

  vm.runInNewContext(bellSrc + '\nthis.__exports = { bellFetch, bellRender, bellAckAll, closeBellNow };', sandbox, {
    filename: 'app.js'
  });

  await sandbox.__exports.bellFetch();
  sandbox.__exports.bellRender();

  // Badge counts both the pending ask and the unread notification
  assert.equal(document.getElementById('bell-count').textContent, '2');

  // Dedicated Permission requests section clearly explains why Mark all as read does not dismiss asks
  const secSub = document.querySelector('.bn-sec-sub');
  assert.ok(secSub, 'permission section explanation rendered');
  assert.match(secSub.textContent, /Mark all as read/);
  assert.match(secSub.textContent, /Manual approval required/);

  // Ask card uses plain-language summary, shows Manual approval badge (not 20801d!), and hides raw roads behind Advanced
  const askCard = document.querySelector('.bn-ask');
  assert.ok(askCard, 'permission ask card rendered');
  assert.ok(!askCard.textContent.includes('2080'), 'no bogus 1970 epoch age displayed');
  assert.equal(askCard.querySelector('.bn-req-badge').textContent, 'Manual approval');
  assert.equal(askCard.querySelector('.bn-title').textContent, 'This app wants to do these things:');
  const bulletEls = askCard.querySelectorAll('.bn-sum-item');
  const bullets = bulletEls.map((el) => el.textContent);
  assert.ok(bullets.some((t) => t.includes('Serve web pages and handle HTTP requests')));
  assert.ok(bullets.some((t) => t.includes('Make outbound internet requests')));
  assert.ok(bullets.some((t) => t.includes('Schedule timers and background wake-ups')));
  assert.ok(bullets.some((t) => t.includes('Read your usergroups')));
  assert.ok(bullets.some((t) => t.includes('Let everyone (/public) discover @calendar')));

  // Severity warnings match permits.html: severe -> high + high privilege tag, caution -> caution class
  const bellEyre = bulletEls.find((el) => el.textContent.includes('Serve web pages and handle HTTP requests'));
  assert.ok(bellEyre && bellEyre.classList.contains('high'), 'bell /sys/eyre styled as high');
  assert.equal(bellEyre.querySelector('.bn-sum-tag.high').textContent, 'high privilege');
  const bellIris = bulletEls.find((el) => el.textContent.includes('Make outbound internet requests'));
  assert.ok(bellIris && bellIris.classList.contains('high'), 'bell /sys/iris styled as high');
  assert.equal(bellIris.querySelector('.bn-sum-tag.high').textContent, 'high privilege');
  const bellBehn = bulletEls.find((el) => el.textContent.includes('Schedule timers and background wake-ups'));
  assert.ok(bellBehn && bellBehn.classList.contains('caution'), 'bell /sys/behn styled as caution');
  const bellPub = bulletEls.find((el) => el.textContent.includes('Let everyone (/public) discover @calendar'));
  assert.ok(bellPub && bellPub.classList.contains('caution'), 'bell /public share styled as caution');
  const bellGhost = bulletEls.find((el) => el.textContent.includes('@ghost'));
  assert.ok(bellGhost && bellGhost.classList.contains('high'));
  assert.equal(bellGhost.querySelector('.bn-sum-tag.bad').textContent, 'unresolvable');

  const advPanel = askCard.querySelector('.bn-adv-panel');
  const advBtn = askCard.querySelector('.bn-adv-btn');
  assert.equal(advPanel.hidden, true);
  assert.equal(advBtn.getAttribute('aria-expanded'), 'false');

  // Clicking Advanced expands technical roads without navigating away, and marks unresolved roads
  advBtn.click();
  assert.equal(advPanel.hidden, false);
  assert.equal(advBtn.getAttribute('aria-expanded'), 'true');
  assert.ok(advPanel.textContent.includes('/sys/eyre/main.server-state'));
  const advRows = advPanel.querySelectorAll('.bn-adv-row');
  const ghostRow = advRows.find((r) => r.textContent.includes('@ghost/main.sig'));
  assert.ok(ghostRow, 'unresolved road present in bell Advanced panel');
  assert.equal(ghostRow.querySelector('.bn-adv-tag.bad').textContent, 'unresolvable');
  const eyreRow = advRows.find((r) => r.textContent.includes('/sys/eyre/main.server-state'));
  assert.equal(eyreRow.querySelector('.bn-adv-tag.bad'), null);
  assert.equal(locationMock.href, '/apps/grubbery');

  // Clicking Review navigates to the permissions page for that app
  askCard.querySelector('.bn-review-btn').click();
  assert.equal(locationMock.href, '/apps/grubbery/permits?app=' + encodeURIComponent(calApp));

  // Clicking "Mark all as read" acks ONLY the regular inbox notification and displays an explicit banner
  sandbox.__exports.bellAckAll();
  assert.equal(pokes.length, 1);
  assert.deepEqual(pokes[0].body, { action: 'ack', id: 'note-1' });
  const ackNote = document.querySelector('.bn-ack-note');
  assert.ok(ackNote, 'explicit feedback note rendered when Mark all as read leaves permission requests');
  assert.match(ackNote.textContent, /Permission requests require manual review/);

  // Closing the bell clears the transient feedback banner
  sandbox.__exports.closeBellNow();
  sandbox.__exports.bellRender();
  assert.equal(document.querySelector('.bn-ack-note'), null);

  // When only permission requests remain (no unread inbox notes), Mark all as read is hidden
  // while the section explanation stays visible so the remaining badge count is unambiguous
  inboxResp.length = 0;
  await sandbox.__exports.bellFetch();
  sandbox.__exports.bellRender();
  assert.equal(document.getElementById('bell-ack-all').style.display, 'none');
  assert.equal(document.getElementById('bell-count').textContent, '1');
  assert.match(document.querySelector('.bn-sec-sub').textContent, /Mark all as read/);
});
