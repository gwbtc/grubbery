'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const CI = require('../desk/gub/nex/shell/ui/contacts/import.js');

function readRepo(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// Lightweight self-contained DOM implementation for running contacts/app.js in Node
function makeDom() {
  class ClassList {
    constructor(el) { this.el = el; }
    _set() {
      return new Set(String(this.el.className || '').split(/\s+/).filter(Boolean));
    }
    add(...names) {
      const s = this._set();
      names.forEach((n) => s.add(n));
      this.el.className = Array.from(s).join(' ');
    }
    remove(...names) {
      const s = this._set();
      names.forEach((n) => s.delete(n));
      this.el.className = Array.from(s).join(' ');
    }
    toggle(name) {
      const s = this._set();
      if (s.has(name)) { s.delete(name); this.el.className = Array.from(s).join(' '); return false; }
      s.add(name); this.el.className = Array.from(s).join(' '); return true;
    }
    contains(name) { return this._set().has(name); }
  }

  class El {
    constructor(tag, id = '', className = '') {
      this.tagName = tag.toUpperCase();
      this.id = id;
      this.className = className;
      this.classList = new ClassList(this);
      this.children = [];
      this.attrs = {};
      this.listeners = {};
      this._text = '';
      this._html = '';
      this.value = '';
      this.name = '';
      this.type = '';
      this.checked = false;
      this.disabled = false;
      this.files = null;
      this.onclick = null;
      this.onchange = null;
      this.oninput = null;
      this.onsubmit = null;
    }
    get elements() {
      const map = {};
      const walk = (n) => {
        if (n.name) map[n.name] = n;
        for (const c of n.children) walk(c);
      };
      walk(this);
      return map;
    }
    setAttribute(k, v) {
      this.attrs[k] = String(v);
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
      if (k === 'name') this.name = String(v);
    }
    getAttribute(k) { return this.attrs[k] || null; }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    set textContent(v) {
      this._text = v == null ? '' : String(v);
      this._html = this._text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      this.children = [];
    }
    get textContent() {
      if (this.children.length) {
        return this.children.map((c) => c.textContent).join(' ');
      }
      return this._text || this._html.replace(/<[^>]+>/g, '');
    }
    set innerHTML(v) {
      this._html = String(v || '');
      this._text = '';
      this.children = [];
      // Parse simple inputs used in fieldForm's .newkey row so form.elements['__k'] works
      const re = /<input\b([^>]*)>/gi;
      let m;
      while ((m = re.exec(this._html))) {
        const inp = new El('input');
        const nm = /name="([^"]+)"/.exec(m[1]);
        if (nm) inp.name = nm[1];
        this.children.push(inp);
      }
    }
    get innerHTML() {
      if (this.children.length && !this._html) {
        return this.children.map((c) => c.innerHTML).join('');
      }
      return this._html;
    }
    addEventListener(ev, fn) {
      if (!this.listeners[ev]) this.listeners[ev] = [];
      this.listeners[ev].push(fn);
    }
    dispatch(ev, evtObj) {
      const e = Object.assign({ preventDefault() {}, target: this }, evtObj || {});
      const prop = this['on' + ev];
      if (typeof prop === 'function') prop.call(this, e);
      (this.listeners[ev] || []).forEach((fn) => fn.call(this, e));
    }
    click() { this.dispatch('click'); }
    querySelector(sel) {
      const all = this.querySelectorAll(sel);
      return all[0] || null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (sel.startsWith('.') && c.classList.contains(sel.slice(1))) out.push(c);
          else if (sel.startsWith('#') && c.id === sel.slice(1)) out.push(c);
          else if (c.tagName.toLowerCase() === sel.toLowerCase()) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
  }

  const byId = {};
  function reg(tag, id, className = '') {
    const el = new El(tag, id, className);
    byId[id] = el;
    return el;
  }

  // Register every element referenced by contacts/index.html & app.js
  reg('span', 'status');
  reg('span', 'me-ship');
  reg('form', 'facet-form');
  reg('input', 'facet-group');
  reg('datalist', 'group-list');
  reg('div', 'facets');
  reg('form', 'add-form');
  reg('input', 'add-ship');
  reg('button', 'open-import');
  reg('button', 'sync-ames');
  reg('div', 'import-result', 'import-result hidden');
  reg('div', 'import-panel', 'import-panel hidden');
  reg('button', 'import-close');
  reg('div', 'import-drop', 'import-drop');
  reg('input', 'import-file');
  reg('button', 'import-choose');
  reg('button', 'import-paste-toggle');
  reg('div', 'import-paste-wrap', 'import-paste-wrap hidden');
  reg('textarea', 'import-paste');
  reg('button', 'import-parse-btn');
  reg('div', 'import-msg', 'import-msg hidden');
  reg('div', 'import-controls', 'import-controls hidden');
  const sel = reg('select', 'import-mode');
  sel.value = 'skip';
  reg('input', 'import-tag');
  reg('div', 'import-preview', 'import-preview hidden');
  reg('div', 'import-summary');
  reg('button', 'import-select-all');
  reg('button', 'import-select-none');
  reg('tbody', 'import-tbody');
  reg('div', 'import-more', 'import-more hidden');
  reg('span', 'import-more-text');
  reg('button', 'import-more-btn');
  reg('button', 'import-submit');
  reg('button', 'import-cancel');
  reg('div', 'people');

  const document = {
    getElementById(id) { return byId[id] || null; },
    createElement(tag) { return new El(tag); }
  };

  return { document, byId };
}

function bootContactsApp(fetchHandler) {
  const { document, byId } = makeDom();
  const timers = [];
  const windowObj = {
    grubberyContactsImport: CI,
    document
  };
  const ctx = vm.createContext({
    window: windowObj,
    document,
    fetch: fetchHandler,
    setTimeout(fn) { timers.push(fn); return timers.length; },
    Promise,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Error,
    JSON,
    console
  });
  vm.runInContext(readRepo('desk/gub/nex/shell/ui/contacts/app.js'), ctx, {
    filename: 'desk/gub/nex/shell/ui/contacts/app.js'
  });
  return { byId, ctx, timers };
}

async function flush() {
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setImmediate(r));
  }
}

test('contacts/index.html wires import.js before app.js and exposes import controls', () => {
  const html = readRepo('desk/gub/nex/shell/ui/contacts/index.html');
  const impIdx = html.indexOf('/grubbery/contacts/import.js');
  const appIdx = html.indexOf('/grubbery/contacts/app.js');
  assert.ok(impIdx > 0, 'import.js script tag present');
  assert.ok(appIdx > impIdx, 'import.js loads before app.js');
  assert.ok(html.includes('id="open-import"'));
  assert.ok(html.includes('id="import-mode"'));
  assert.ok(html.includes('id="import-file"'));
});

test('contacts UI renders ship and book contacts, previews vCard/CSV, switches duplicate mode, and submits import', async () => {
  const state = {
    facets: { '/public': { nickname: 'Me' } },
    groups: ['/public', '/friends'],
    peers: {},
    overlays: { '~zod': { nickname: 'Zod', source: 'ames' } },
    book: { 'alice-smith': { nickname: 'Alice Smith', email: 'alice@example.com', labels: ['Work'] } }
  };
  const requests = [];

  const fetchMock = async (url, opts = {}) => {
    requests.push({ url, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    if (url === '/~/host') return { ok: true, text: async () => '~mun' };
    if (url === '/grubbery/contacts/api/facets') return { ok: true, json: async () => state.facets };
    if (url === '/apps/grubbery/groups.json') return { ok: true, json: async () => state.groups };
    if (url === '/grubbery/contacts/api/peers') return { ok: true, json: async () => state.peers };
    if (url === '/grubbery/contacts/api/overlays') return { ok: true, json: async () => state.overlays };
    if (url === '/grubbery/contacts/api/book') return { ok: true, json: async () => state.book };
    if (url === '/grubbery/contacts/api/import' && opts.method === 'POST') {
      const payload = JSON.parse(opts.body);
      // Simulate server persisting new book contact + merging Alice
      state.book['bob-jones'] = { nickname: 'Bob Jones', email: 'bob@example.com', source: 'vcf' };
      state.book['alice-smith'].phone = '+1 555-010-4444';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          created: 1,
          updated: payload.mode === 'merge' ? 1 : 0,
          skipped: payload.mode === 'skip' ? 1 : 0,
          invalid: 0,
          total: payload.contacts.length
        })
      };
    }
    if (url.includes('/poke/apps/shell/contacts/main.sig')) {
      return { ok: true, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const { byId } = bootContactsApp(fetchMock);
  await flush();

  // Initial render shows both existing book contact (Alice) and ship contact (Zod)
  const initialCards = byId['people'].querySelectorAll('.person');
  assert.equal(initialCards.length, 2);
  assert.ok(byId['people'].textContent.includes('Alice Smith'));
  assert.ok(byId['people'].textContent.includes('~zod'));

  // Open import panel and paste a vCard with 1 duplicate (Alice) and 1 new contact (Bob)
  byId['open-import'].click();
  assert.equal(byId['import-panel'].classList.contains('hidden'), false);

  byId['import-paste'].value = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Alice S.',
    'EMAIL:alice@example.com',
    'TEL:+1 555-010-4444',
    'END:VCARD',
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Bob Jones',
    'EMAIL:bob@example.com',
    'END:VCARD'
  ].join('\n');
  byId['import-parse-btn'].click();

  // In default 'skip' mode: 1 new (Bob), 1 skip (Alice)
  assert.equal(byId['import-preview'].classList.contains('hidden'), false);
  assert.equal(byId['import-tbody'].children.length, 2);
  assert.equal(byId['import-submit'].disabled, false);
  assert.equal(byId['import-submit'].textContent, 'Import 1 contact');
  assert.ok(byId['import-summary'].innerHTML.includes('1 new'));
  assert.ok(byId['import-summary'].innerHTML.includes('1 skip'));

  // Switch duplicate mode to 'merge': now 2 actionable contacts (1 new + 1 merge)
  byId['import-mode'].value = 'merge';
  byId['import-mode'].dispatch('change');
  assert.equal(byId['import-submit'].textContent, 'Import 2 contacts');
  assert.ok(byId['import-summary'].innerHTML.includes('1 update'));

  // Add an optional tag and submit
  byId['import-tag'].value = 'imported';
  byId['import-tag'].dispatch('input');
  byId['import-submit'].click();
  await flush();

  const postReq = requests.find((r) => r.url === '/grubbery/contacts/api/import');
  assert.ok(postReq, 'POST /grubbery/contacts/api/import was called');
  assert.equal(postReq.body.mode, 'merge');
  assert.equal(postReq.body.contacts.length, 2);
  assert.deepEqual(postReq.body.contacts[1].labels, ['imported']);

  // Result banner is shown, panel closed, and Bob Jones appears in the reloaded contact list
  assert.equal(byId['import-panel'].classList.contains('hidden'), true);
  assert.equal(byId['import-result'].classList.contains('hidden'), false);
  assert.ok(byId['import-result'].textContent.includes('1 added'));
  assert.ok(byId['import-result'].textContent.includes('1 updated'));
  assert.ok(byId['people'].textContent.includes('Bob Jones'));
});

test('contacts UI supports editing and deleting book contacts via set-book and del-book pokes', async () => {
  const pokes = [];
  const fetchMock = async (url, opts = {}) => {
    if (url === '/~/host') return { ok: true, text: async () => '~mun' };
    if (url === '/grubbery/contacts/api/facets') return { ok: true, json: async () => ({}) };
    if (url === '/apps/grubbery/groups.json') return { ok: true, json: async () => [] };
    if (url === '/grubbery/contacts/api/peers') return { ok: true, json: async () => ({}) };
    if (url === '/grubbery/contacts/api/overlays') return { ok: true, json: async () => ({}) };
    if (url === '/grubbery/contacts/api/book') {
      return { ok: true, json: async () => ({ 'carol-danvers': { nickname: 'Carol', email: 'carol@example.com' } }) };
    }
    if (url.includes('/poke/apps/shell/contacts/main.sig')) {
      pokes.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const { byId } = bootContactsApp(fetchMock);
  await flush();

  const card = byId['people'].querySelector('.person-book-card');
  assert.ok(card, 'book card rendered');
  const form = card.querySelector('form');
  form.elements.org.value = 'NASA';
  form.dispatch('submit');
  await flush();

  const delBtn = card.querySelector('.danger');
  delBtn.click();
  await flush();

  assert.equal(pokes.length, 2);
  assert.equal(pokes[0].action, 'set-book');
  assert.equal(pokes[0].id, 'carol-danvers');
  assert.equal(pokes[0].contact.org, 'NASA');
  assert.equal(pokes[1].action, 'del-book');
  assert.equal(pokes[1].id, 'carol-danvers');
});

test('contacts UI paginates large previews and chunks >1000 contact imports sequentially', async () => {
  const importBatches = [];
  const fetchMock = async (url, opts = {}) => {
    if (url === '/~/host') return { ok: true, text: async () => '~mun' };
    if (url === '/grubbery/contacts/api/facets') return { ok: true, json: async () => ({}) };
    if (url === '/apps/grubbery/groups.json') return { ok: true, json: async () => [] };
    if (url === '/grubbery/contacts/api/peers') return { ok: true, json: async () => ({}) };
    if (url === '/grubbery/contacts/api/overlays') return { ok: true, json: async () => ({}) };
    if (url === '/grubbery/contacts/api/book') return { ok: true, json: async () => ({}) };
    if (url === '/grubbery/contacts/api/import' && opts.method === 'POST') {
      const payload = JSON.parse(opts.body);
      importBatches.push(payload.contacts.length);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          created: payload.contacts.length,
          updated: 0,
          skipped: 0,
          invalid: 0,
          total: payload.contacts.length
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const { byId } = bootContactsApp(fetchMock);
  await flush();

  byId['open-import'].click();
  const lines = ['Name,Email'];
  for (let i = 1; i <= 1250; i++) {
    lines.push('User ' + i + ',user' + i + '@example.com');
  }
  byId['import-paste'].value = lines.join('\n');
  byId['import-parse-btn'].click();

  // Preview caps initial DOM rows at 200 and exposes Show more
  assert.equal(byId['import-tbody'].children.length, 200);
  assert.equal(byId['import-more'].classList.contains('hidden'), false);
  assert.equal(byId['import-submit'].disabled, false);
  assert.equal(byId['import-submit'].textContent, 'Import 1250 contacts');

  // Clicking Show more loads the next 200 preview rows
  byId['import-more-btn'].click();
  assert.equal(byId['import-tbody'].children.length, 400);

  // Submitting chunks 1250 contacts into 1000 + 250 sequential POST requests
  byId['import-submit'].click();
  await flush();

  assert.deepEqual(importBatches, [1000, 250]);
  assert.equal(byId['import-result'].classList.contains('hidden'), false);
  assert.ok(byId['import-result'].textContent.includes('1250 added'));
});
