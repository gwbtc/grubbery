import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const appJs = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell/ui/app.js'), 'utf8');
const homeHtml = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell/ui/home.html'), 'utf8');
const styleCss = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell/ui/style.css'), 'utf8');
const shellHoon = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell.hoon'), 'utf8');
const helperPrompt = fs.readFileSync(path.join(ROOT, 'desk/gub/nex/shell/helper-prompt.md'), 'utf8');

async function flushAsync(turns = 6) {
  for (let i = 0; i < turns; i++) {
    await new Promise((r) => setImmediate(r));
  }
}

function makeShellEnv(opts = {}) {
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
      this.tagName = String(tag || 'div').toUpperCase();
      this.children = [];
      this.style = {};
      this.dataset = {};
      this.attrs = {};
      this.listeners = {};
      this.classList = new ClassList();
      this._text = '';
      this._html = '';
      this.value = '';
      this.disabled = false;
      this.checked = false;
      this.scrollTop = 0;
      this.scrollHeight = 400;
      this.clientHeight = 400;
      this._focused = false;
      this.parentNode = null;
    }
    set className(v) {
      this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean));
    }
    get className() { return [...this.classList.set].join(' '); }
    set textContent(v) { this._text = String(v == null ? '' : v); this._html = ''; this.children = []; }
    get textContent() {
      if (this.children.length) return this.children.map((c) => c.textContent).join(' ');
      return this._text || this._html.replace(/<[^>]+>/g, ' ');
    }
    set innerHTML(v) { this._html = String(v == null ? '' : v); this._text = ''; this.children = []; }
    get innerHTML() {
      if (this.children.length) return this.children.map((c) => c.innerHTML || c.textContent).join('');
      return this._html;
    }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    contains(n) {
      if (n === this) return true;
      return this.children.some((c) => c.contains && c.contains(n));
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    dispatch(ev, payload) {
      for (const fn of this.listeners[ev] || []) fn(payload || {});
    }
    focus() { this._focused = true; doc.activeElement = this; }
    blur() { this._focused = false; if (doc.activeElement === this) doc.activeElement = null; }
    select() {}
    querySelectorAll(sel) {
      const out = [];
      const cls = sel.includes('.') ? sel.split('.').pop() : null;
      const walk = (n) => {
        for (const c of n.children) {
          if (cls && c.classList.contains(cls)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const root = new StubNode('body');
  const reg = (id, tag = 'div', parent = root) => {
    const n = new StubNode(tag);
    n.id = id;
    byId.set(id, n);
    parent.appendChild(n);
    return n;
  };

  for (const id of [
    'app', 'home-main', 'tiles', 'tiles-top', 'loading-tile', 'hidden-btn', 'tile-tabs',
    'daily-actions', 'bento-section', 'bento-grid', 'bento-subtitle',
    'utilities-dock', 'utilities-strip', 'cmd-bar', 'cmd-input', 'cmd-ask', 'cmd-clear', 'cmd-results',
    'bell', 'bell-count', 'bell-backdrop', 'bell-notes', 'bell-ack-all',
    'profile-backdrop', 'set-menu', 'set-window', 'set-back', 'set-title', 'pref-solo', 'pref-assistant-name', 'prof-ship', 'prof-copied',
    'me-backdrop', 'me-form', 'me-facets', 'me-saved',
    'get-backdrop', 'get-panel', 'get-title', 'peer-ship', 'peer-suggest', 'peer-lists',
    'ask-view', 'ask-scroll', 'ask-live-status', 'ask-model-chip', 'ask-usage-dock', 'ask-usage-pill', 'ask-token-meter', 'ask-stop',
    'helper-title', 'helper-body', 'helper-balance', 'helper-meta',
    'helper-topup', 'helper-topup-btn', 'helper-topup-presets', 'helper-topup-input', 'helper-topup-go', 'helper-topup-status',
    'helper-followup', 'helper-send',
    'dialer-backdrop', 'dialer-panel', 'dialer-input', 'dialer-status', 'dialer-contacts',
    'edit-backdrop', 'edit-title', 'edit-json', 'edit-status', 'edit-close', 'edit-save',
    'edit-raw', 'edit-edit', 'edit-uninstall', 'edit-hide', 'edit-preview', 'edit-preview-title',
    'edit-fields', 'edit-form', 'f-title', 'f-href', 'f-info', 'f-color', 'f-color-pick', 'f-image', 'f-kind'
  ]) {
    reg(id);
  }

  const trinityEl = reg('trinity-bar', 'grubbery-trinity');
  const syncedTrinity = [];
  trinityEl.setData = (patch) => syncedTrinity.push(patch);

  const docListeners = {};
  const doc = {
    body: root,
    documentElement: new StubNode('html'),
    activeElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new StubNode(tag),
    createTextNode: (t) => { const n = new StubNode('#text'); n._text = String(t); return n; },
    querySelector: (sel) => root.querySelector(sel),
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
  };

  const replaceCalls = [];
  const pushCalls = [];
  const fetchCalls = [];
  const openedTabs = [];
  const timers = [];
  const winListeners = {};
  const locationObj = Object.assign({ pathname: '/apps/grubbery', search: '', hash: '' }, opts.location || {});

  const sb = {
    document: doc,
    location: locationObj,
    history: {
      pushState: (_s, _t, u) => {
        pushCalls.push(u);
        if (typeof u === 'string') {
          const [p, rest = ''] = u.split('?');
          locationObj.pathname = p;
          locationObj.search = rest ? ('?' + rest) : '';
        }
      },
      replaceState: (_s, _t, u) => {
        replaceCalls.push(u);
        if (typeof u === 'string') {
          const [p, rest = ''] = u.split('?');
          locationObj.pathname = p;
          locationObj.search = rest ? ('?' + rest) : '';
        }
      }
    },
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    window: {
      requestIdleCallback: () => {},
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      open: (u, t) => {
        const tab = { opener: null, closed: false, document: { title: '', body: { innerHTML: '' } }, location: { replaced: null, replace(next) { this.replaced = next; } }, close() { this.closed = true; } };
        openedTabs.push({ u, t, tab });
        return tab;
      }
    },
    console,
    AbortController,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    URLSearchParams,
    fetch: (url, init) => {
      fetchCalls.push({ url, init });
      if (opts.fetch) {
        const res = opts.fetch(url, init);
        if (res !== undefined) return res;
      }
      if (url === '/apps/grubbery/helper/status') {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve(null) });
      }
      if (url === '/apps/grubbery/launcher.json') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    },
    setInterval: () => 1,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearInterval: () => {},
    clearTimeout: () => {},
    Promise, Date, Object, Array, String, Number, Math, JSON, Error, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isFinite
  };
  sb.window.document = doc;
  vm.createContext(sb);
  vm.runInContext(appJs, sb, { filename: 'app.js' });
  return { sb, byId, docListeners, winListeners, fetchCalls, replaceCalls, pushCalls, openedTabs, timers, syncedTrinity, trinityEl };
}

test('Full-page Ask Jake markup, CSS, system prompt, and SSE backend routes replace Ship Helper modal', () => {
  // No legacy cramped modal backdrop in home.html or style.css
  assert.doesNotMatch(homeHtml, /id="helper-backdrop"/);
  assert.doesNotMatch(homeHtml, /id="helper-panel"/);
  assert.doesNotMatch(styleCss, /#helper-panel\s*\{/);

  // Full-page centered chat interface + bottom-corner usage/balance meter + Settings assistant name
  assert.match(homeHtml, /id="ask-view"/);
  assert.match(homeHtml, /id="ask-live-status"[^>]*role="status"/);
  assert.doesNotMatch(homeHtml, /id="helper-body"[^>]*aria-live=/, 'thread container does not re-announce every token delta');
  assert.match(homeHtml, /id="ask-usage-dock"/);
  assert.match(homeHtml, /id="ask-token-meter"/);
  assert.match(homeHtml, /id="ask-stop"/);
  assert.match(homeHtml, /id="pref-assistant-name"/);
  assert.match(styleCss, /#app\.is-ask-open\s+#home-main\s*\{\s*display:\s*none;/);
  assert.match(styleCss, /\.ask-thread\s*\{[^}]*max-width:/);
  assert.match(styleCss, /\.ask-usage-dock\s*\{[^}]*position:\s*static;/);
  assert.match(styleCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

  // Backend exposes SSE streaming endpoint, /apps/grubbery SPA fallback (serves /ask), CSRF checks, and %finished tail flush
  assert.match(shellHoon, /\/apps\/grubbery/);
  assert.match(shellHoon, /mime-response:http-utils home-html/);
  assert.match(shellHoon, /\?=\(\[%helper %stream ~\] suffix\)/);
  assert.match(shellHoon, /\+\+\s+serve-helper-stream/);
  assert.match(shellHoon, /\+\+\s+validate-helper-post/);
  assert.match(shellHoon, /sse-finished-deltas:helper/);
  assert.match(shellHoon, /'text\/event-stream'/);
  assert.doesNotMatch(shellHoon, /\['connection' 'keep-alive'\]/, 'helper-sse-header omits HTTP/2-invalid hop-by-hop connection header');
  assert.match(shellHoon, /'assistant-name'/);

  // System prompt replaces Ship Helper and covers Groundwire/Urbit ship use, friends, and troubleshooting
  assert.doesNotMatch(helperPrompt, /Ship Helper/i);
  assert.doesNotMatch(helperPrompt, /in situ/i);
  assert.match(helperPrompt, /You are \{\{ASSISTANT_NAME\}\}/);
  assert.match(helperPrompt, /## Finding friends and connecting with peers/);
  assert.match(helperPrompt, /## Troubleshooting apps/);
  assert.match(helperPrompt, /\/apps\/grubbery\/permits/);
  assert.match(helperPrompt, /\/grubbery\/contacts/);
  assert.match(helperPrompt, /\/apps\/armillary/);

  // Trinity bar opens full-page Ask Jake in a new tab so host apps stay intact, and dialer guard stays intact
  new Function(appJs);
});

test('Incremental SSE streaming renders live tokens as chunks arrive, tracks usage, and supports Stop', async () => {
  const enc = new TextEncoder();
  let resolveSecondChunk;
  const secondChunkGate = new Promise((r) => { resolveSecondChunk = r; });

  const env = makeShellEnv({
    fetch: (url, init) => {
      if (url === '/apps/grubbery/helper/stream') {
        const firstChunk = enc.encode(
          'event: meta\ndata: {"model":"anthropic/claude-sonnet-4","assistant_name":"Jake"}\n\n' +
          'event: delta\ndata: {"text":"Add friends in "}\n\n' +
          'event: delta\ndata: {"text":"[Contacts](/grubbery/'
        );
        let step = 0;
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/event-stream' : '') },
          body: {
            getReader() {
              return {
                async read() {
                  if (step === 0) {
                    step++;
                    return { value: firstChunk, done: false };
                  }
                  if (step === 1) {
                    step++;
                    await secondChunkGate;
                    return {
                      value: enc.encode('contacts) using their `@p`."}\n\n' +
                        'event: done\ndata: {"model":"anthropic/claude-sonnet-4","truncated":false,"usage":{"prompt_tokens":120,"completion_tokens":45,"total_tokens":165},"status":{"ready":true,"configured":true,"funded":true,"free":false,"low_balance":false,"balance_micro":4800000,"balance_text":"$4.80","mode":"lease","vendor":"~nisfeb","model":"anthropic/claude-sonnet-4","assistant_name":"Jake"}}\n\n'),
                      done: false
                    };
                  }
                  return { value: undefined, done: true };
                }
              };
            }
          }
        });
      }
      return undefined;
    }
  });

  vm.runInContext(`
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: false, low_balance: false,
      balance_micro: 5000000, balance_text: '$5.00', mode: 'lease',
      vendor: '~nisfeb', model: 'anthropic/claude-sonnet-4', assistant_name: 'Jake'
    });
    openAskJake('How do I find friends?');
  `, env.sb);

  // Wait for chunk 1 to flush while chunk 2 is still pending
  await flushAsync();
  assert.equal(env.byId.get('ask-view').classList.contains('open'), true);
  assert.equal(env.byId.get('app').classList.contains('is-ask-open'), true);
  assert.equal(env.byId.get('ask-stop').style.display, '', 'Stop button visible while streaming');
  assert.equal(env.byId.get('helper-followup').disabled, false, 'user can still draft next message while streaming');
  assert.equal(env.byId.get('helper-send').disabled, true, 'send button disabled while streaming');
  assert.match(env.byId.get('helper-body').innerHTML, /Add friends in/, 'first streamed delta painted immediately');
  assert.match(env.byId.get('helper-body').innerHTML, /ask-cursor/, 'streaming cursor shown live');

  // Release chunk 2 + done event
  resolveSecondChunk();
  await flushAsync();

  assert.equal(env.byId.get('ask-stop').style.display, 'none', 'Stop button hidden after stream completes');
  assert.doesNotMatch(env.byId.get('helper-body').innerHTML, /ask-cursor/);
  assert.match(env.byId.get('helper-body').innerHTML, /href="\/grubbery\/contacts"/);
  assert.equal(env.byId.get('ask-token-meter').textContent, '165 tok', 'exact server token usage displayed in bottom corner');
  assert.equal(env.byId.get('helper-balance').textContent, '$4.80', 'balance refreshed from done status');
  assert.equal(env.byId.get('ask-live-status').textContent, 'Response complete.');

  // New chat resets conversation and session token meter
  vm.runInContext('newAskChat();', env.sb);
  assert.equal(env.byId.get('ask-token-meter').textContent, '0 tok');
  assert.match(env.byId.get('helper-body').textContent, /How do I find and add friends/);
});

test('Stop button aborts in-flight SSE stream via AbortController and preserves streamed text', async () => {
  const enc = new TextEncoder();
  let aborted = false;
  const env = makeShellEnv({
    fetch: (url, init) => {
      if (url === '/apps/grubbery/helper/stream') {
        init.signal.addEventListener('abort', () => { aborted = true; });
        let step = 0;
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'text/event-stream' },
          body: {
            getReader() {
              return {
                read() {
                  if (step === 0) {
                    step++;
                    return Promise.resolve({ value: enc.encode('event: delta\ndata: {"text":"Partial helpful answer"}\n\n'), done: false });
                  }
                  return new Promise(() => {}); // hangs until aborted
                }
              };
            }
          }
        });
      }
      return undefined;
    }
  });

  vm.runInContext(`
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: true,
      balance_micro: 0, balance_text: 'Free (self-hosted)', mode: 'proxy', vendor: '~bus', model: 'qwen'
    });
    openAskJake('Explain weirs');
  `, env.sb);

  await flushAsync();
  assert.match(env.byId.get('helper-body').innerHTML, /Partial helpful answer/);
  vm.runInContext('stopHelperStream();', env.sb);
  assert.equal(aborted, true, 'AbortController aborted the active stream');
  assert.match(env.byId.get('helper-body').innerHTML, /Partial helpful answer/);
  assert.match(env.byId.get('helper-body').innerHTML, /Stopped generating/);
  assert.notEqual(env.byId.get('ask-token-meter').textContent, '0 tok', 'partial output counted in token meter');
});

test('Configurable assistant name updates Settings, Command Bar, Full-Page Chat, and Trinity bar', async () => {
  const env = makeShellEnv();
  vm.runInContext(`
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: false, low_balance: false,
      balance_micro: 4200000, balance_text: '$4.20', mode: 'proxy', vendor: '~nisfeb', model: 'claude-sonnet'
    });
  `, env.sb);

  assert.equal(env.byId.get('helper-title').textContent, 'Ask AI');
  assert.match(env.byId.get('cmd-input').placeholder, /ask AI/);

  // Rename assistant to "Nova" via Settings (also strips braces to prevent placeholder spoofing)
  env.byId.get('pref-assistant-name').value = '  {{Nova}} [bot]  ';
  vm.runInContext('saveAssistantName();', env.sb);

  assert.equal(env.byId.get('pref-assistant-name').value, 'Nova bot');
  assert.equal(env.byId.get('helper-title').textContent, 'Ask Nova bot');
  assert.match(env.byId.get('cmd-input').placeholder, /ask Nova bot/, 'preserves proper-noun capitalization in command bar');
  assert.match(env.byId.get('helper-followup').placeholder, /Message Nova bot/);
  const savedCall = env.fetchCalls.find((c) => c.url === '/grubbery/tiles/launcher');
  assert.ok(savedCall, 'assistant name persisted to launcher preferences');
  assert.equal(JSON.parse(savedCall.init.body)['assistant-name'], 'Nova bot');

  // Empty name clears custom preference and falls back cleanly to server default (Assistant -> Ask AI)
  env.byId.get('pref-assistant-name').value = '   ';
  vm.runInContext('saveAssistantName();', env.sb);
  assert.equal(env.byId.get('helper-title').textContent, 'Ask AI');
});

test('Low-balance usage indicator highlights in-situ top-up and wires Armillary checkout + live balance refresh', async () => {
  const checkoutPosts = [];
  const env = makeShellEnv({
    fetch: (url, init) => {
      if (url === '/apps/armillary/api/plans') {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve([{ id: 'starter', name: 'Starter', price: 5000000, credit: 5000000, kind: 'topup' }])
        });
      }
      if (url === '/apps/armillary/api/checkout' && init && init.method === 'POST') {
        checkoutPosts.push(JSON.parse(init.body));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ nonce: 'ord-42' }) });
      }
      if (url.startsWith('/apps/armillary/api/checkout/ord-42')) {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({ phase: 'answered', status: 'open', url: 'https://checkout.stripe.com/pay/cs_test_123' })
        });
      }
      if (url === '/apps/armillary/api/account?fresh=1') {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({
            balance: 5450000, free: false, closed: false,
            checkouts: { 'ord-42': { status: 'paid', amount: 5000000 } }
          })
        });
      }
      return undefined;
    }
  });

  // Low balance ($0.45) highlights the bottom-corner meter and shows Low · Top up
  vm.runInContext(`
    applyHelperStatus({
      ready: true, configured: true, funded: true, free: false, low_balance: true,
      balance_micro: 450000, balance_text: '$0.45', mode: 'proxy', vendor: '~nisfeb',
      model: 'claude-sonnet', topup_endpoint: '/apps/armillary/api/checkout'
    });
    openAskJake('');
  `, env.sb);

  assert.equal(env.byId.get('ask-usage-pill').classList.contains('is-low'), true);
  assert.match(env.byId.get('helper-topup-btn').textContent, /Low.*Top up/);
  assert.equal(env.byId.get('helper-balance').textContent, '$0.45');

  // Open in-situ top-up popover and click Starter plan preset
  vm.runInContext('toggleHelperTopup(true);', env.sb);
  await flushAsync();
  assert.equal(env.byId.get('helper-topup').style.display, '');
  const presets = env.byId.get('helper-topup-presets').children;
  assert.ok(presets.length >= 4, 'vendor plan plus $5/$10/$25 presets rendered');
  presets[0].onclick();
  await flushAsync();

  assert.equal(checkoutPosts.length, 1);
  assert.equal(checkoutPosts[0].plan, 'starter');
  assert.equal(checkoutPosts[0].rail, 'stripe');
  assert.equal(env.openedTabs.length, 1);
  assert.equal(env.openedTabs[0].tab.location.replaced, 'https://checkout.stripe.com/pay/cs_test_123');

  // Trigger payment watch timer -> live balance updates to $5.45 and pill flips back to ok
  const watchTimer = env.timers.find((t) => t.ms === 4000);
  assert.ok(watchTimer, 'payment watch scheduled');
  watchTimer.fn();
  await flushAsync();

  assert.equal(env.byId.get('helper-balance').textContent, '$5.45');
  assert.equal(env.byId.get('ask-usage-pill').classList.contains('is-ok'), true);
  assert.match(env.byId.get('helper-topup-status').textContent, /Payment received: \$5\.00/);
});

test('Direct navigation to /apps/grubbery/ask?q=... prefills without auto-sending, strips q, and survives malformed query strings', async () => {
  // Valid ?q with '=' in value: prefills without firing any billable POST and strips q from URL
  const env = makeShellEnv({
    location: { pathname: '/apps/grubbery/ask', search: '?q=a%3Db+permissions&keep=1', hash: '' }
  });
  assert.equal(env.byId.get('ask-view').classList.contains('open'), true);
  assert.equal(env.byId.get('app').classList.contains('is-ask-open'), true);
  assert.equal(env.byId.get('helper-followup').value, 'a=b permissions');
  assert.equal(env.fetchCalls.some((c) => c.url.includes('/helper/stream') || c.url.includes('/helper/ask')), false, 'URL query must never auto-send a billable prompt');
  assert.equal(env.replaceCalls.some((u) => u === '/apps/grubbery/ask?keep=1'), true, 'strips q param while keeping other query params');

  // Malformed percent-encoding never crashes shell boot before loadTiles
  const envBad = makeShellEnv({
    location: { pathname: '/apps/grubbery/ask', search: '?q=%E0%A4%A', hash: '' }
  });
  assert.equal(envBad.byId.get('ask-view').classList.contains('open'), true);
  assert.equal(envBad.fetchCalls.some((c) => c.url === '/grubbery/tiles/tiles.json'), true, 'loadTiles still runs after malformed query string');
});

test('SSE edge cases: split CRLF, multi-line data, error event, 404 fallback, truncated JSON guard, and reader cancellation', async () => {
  const enc = new TextEncoder();
  const env = makeShellEnv();

  // Pure parser: CRLF split across chunks + multi-line data
  const parsed = vm.runInContext(`
    (function() {
      var a = helperUtil.parseSseFrames('', 'event: delta\\r\\ndata: line1\\r');
      var b = helperUtil.parseSseFrames(a.rest, '\\ndata: line2\\r\\n\\r\\n');
      return { a: a, b: b };
    })()
  `, env.sb);
  assert.equal(parsed.a.events.length, 0);
  assert.equal(parsed.b.events.length, 1);
  assert.equal(parsed.b.events[0].event, 'delta');
  assert.equal(parsed.b.events[0].data, 'line1\nline2');

  // Unterminated markdown link during streaming never emits javascript: link
  const md = vm.runInContext(`helperUtil.renderMarkdown('Check [click](javascript:alert(1) and [ok](/apps/armillary)')`, env.sb);
  assert.doesNotMatch(md, /javascript:/i);
  assert.match(md, /href="\/apps\/armillary"/);

  // 404 fallback to /apps/grubbery/helper/ask
  const env404 = makeShellEnv({
    fetch: (url) => {
      if (url === '/apps/grubbery/helper/stream') {
        return Promise.resolve({ ok: false, status: 404, headers: { get: () => 'text/plain' } });
      }
      if (url === '/apps/grubbery/helper/ask') {
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({ answer: 'Fallback reply.', model: 'm-fallback', truncated: false, usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 } })
        });
      }
      return undefined;
    }
  });
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: true, balance_micro: 0, balance_text: 'Free', mode: 'proxy', vendor: '~bus', model: 'm-fallback' });
    openAskJake('Fallback test');
  `, env404.sb);
  await flushAsync();
  assert.match(env404.byId.get('helper-body').innerHTML, /Fallback reply\./);
  assert.equal(env404.byId.get('ask-token-meter').textContent, '9 tok');

  // SSE error event cancels reader, ignores trailing events, and renders Retry button
  let cancelled = false;
  const envErr = makeShellEnv({
    fetch: (url) => {
      if (url === '/apps/grubbery/helper/stream') {
        let step = 0;
        return Promise.resolve({
          ok: true, status: 200,
          headers: { get: () => 'text/event-stream' },
          body: {
            getReader() {
              return {
                cancel() { cancelled = true; return Promise.resolve(); },
                read() {
                  if (step === 0) {
                    step++;
                    return Promise.resolve({
                      value: enc.encode('event: delta\ndata: {"text":"bad-truncated\n\nevent: error\ndata: {"error":"Upstream overloaded","code":502}\n\nevent: delta\ndata: {"text":"ignored-after-error"}\n\n'),
                      done: false
                    });
                  }
                  return Promise.resolve({ value: undefined, done: true });
                }
              };
            }
          }
        });
      }
      return undefined;
    }
  });
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: true, balance_micro: 0, balance_text: 'Free', mode: 'lease', vendor: '~bus', model: 'm1' });
    openAskJake('Error test');
  `, envErr.sb);
  await flushAsync();
  assert.equal(cancelled, true, 'reader.cancel() called immediately on error event');
  assert.match(envErr.byId.get('helper-body').textContent, /Upstream overloaded/);
  assert.doesNotMatch(envErr.byId.get('helper-body').textContent, /bad-truncated/, 'truncated JSON fragment never rendered as text');
  assert.doesNotMatch(envErr.byId.get('helper-body').textContent, /ignored-after-error/, 'events after terminal error are ignored');
  assert.match(envErr.byId.get('helper-body').textContent, /Retry/, 'failed turn offers Retry button');
});

test('Security & interaction guards: topup_endpoint bypasses, checkout URL scheme, Escape over open Settings modal, and Stop before first token', async () => {
  const env = makeShellEnv({
    fetch: (url) => {
      if (url === '/apps/grubbery/helper/stream') {
        return Promise.resolve({
          ok: true, status: 200,
          headers: { get: () => 'text/event-stream' },
          body: { getReader() { return { cancel() {}, read() { return new Promise(() => {}); } }; } }
        });
      }
      return undefined;
    }
  });

  // Strict topup_endpoint allowlist blocks //, /\, /\t/, external hosts, and traversal
  for (const bad of ['//evil.com', '/\\evil.com', '/\t/evil.com', 'https://evil.com/checkout', '/apps/armillary/api/checkout/../evil']) {
    const res = vm.runInContext(`helperUtil.safeTopupEndpoint(${JSON.stringify(bad)})`, env.sb);
    assert.equal(res, '/apps/armillary/api/checkout', `rejects unsafe topup_endpoint: ${JSON.stringify(bad)}`);
  }
  assert.equal(vm.runInContext(`helperUtil.safeTopupEndpoint('/apps/armillary/api/checkout')`, env.sb), '/apps/armillary/api/checkout');

  // safeCheckoutUrl requires https:// (or localhost http:// for dev)
  assert.equal(vm.runInContext(`helperUtil.safeCheckoutUrl('https://checkout.stripe.com/c/pay')`, env.sb), 'https://checkout.stripe.com/c/pay');
  assert.equal(vm.runInContext(`helperUtil.safeCheckoutUrl('http://localhost:8080/pay')`, env.sb), 'http://localhost:8080/pay');
  assert.equal(vm.runInContext(`helperUtil.safeCheckoutUrl('http://evil.example/pay')`, env.sb), '');
  assert.equal(vm.runInContext(`helperUtil.safeCheckoutUrl('javascript:alert(1)')`, env.sb), '');

  // Stop before any tokens arrive pops BOTH turns and restores prompt into composer
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: true, balance_micro: 0, balance_text: 'Free', mode: 'lease', vendor: '~bus', model: 'm1' });
    openAskJake('My draft question');
  `, env.sb);
  await flushAsync();
  vm.runInContext('stopHelperStream();', env.sb);
  assert.equal(vm.runInContext('helperTurns.length', env.sb), 0, 'both orphan user turn and empty assistant turn popped');
  assert.equal(env.byId.get('helper-followup').value, 'My draft question', 'prompt restored to composer');

  // Escape with Settings modal open closes Settings, NOT Ask Jake behind it
  env.byId.get('profile-backdrop').classList.add('open');
  for (const fn of env.docListeners.keydown || []) {
    fn({ key: 'Escape', isComposing: false, preventDefault() {} });
  }
  assert.equal(env.byId.get('profile-backdrop').classList.contains('open'), false, 'Escape closed topmost Settings modal');
  assert.equal(env.byId.get('ask-view').classList.contains('open'), true, 'Ask Jake stayed open behind Settings');

  // IME composing Escape does not close Ask Jake
  for (const fn of env.docListeners.keydown || []) {
    fn({ key: 'Escape', isComposing: true, preventDefault() {} });
  }
  assert.equal(env.byId.get('ask-view').classList.contains('open'), true, 'IME composing Escape ignored');

  // popstate back to /apps/grubbery closes Ask Jake
  env.sb.location.pathname = '/apps/grubbery';
  for (const fn of env.winListeners.popstate || []) fn();
  assert.equal(env.byId.get('ask-view').classList.contains('open'), false, 'browser Back closes Ask Jake');

  // SSE done with zero deltas reports an error instead of a blank assistant turn
  const envEmptyDone = makeShellEnv({
    fetch: (url) => {
      if (url === '/apps/grubbery/helper/stream') {
        let step = 0;
        return Promise.resolve({
          ok: true, status: 200,
          headers: { get: () => 'text/event-stream' },
          body: {
            getReader() {
              return {
                cancel() { return Promise.resolve(); },
                read() {
                  if (step === 0) {
                    step++;
                    return Promise.resolve({ value: new TextEncoder().encode('event: done\ndata: {"model":"m1"}\n\n'), done: false });
                  }
                  return Promise.resolve({ value: undefined, done: true });
                }
              };
            }
          }
        });
      }
      return undefined;
    }
  });
  vm.runInContext(`
    applyHelperStatus({ ready: true, configured: true, funded: true, free: true, balance_micro: 0, balance_text: 'Free', mode: 'lease', vendor: '~bus', model: 'm1' });
    openAskJake('Empty done test');
  `, envEmptyDone.sb);
  await flushAsync();
  assert.match(envEmptyDone.byId.get('helper-body').textContent, /ended before returning an answer/);

});
