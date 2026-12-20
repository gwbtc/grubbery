/* Grubbery Shared Top Bar: reusable web component.
 *
 * Served at /apps/grubbery/trinity-bar.js (and /grubbery/tiles/trinity-bar.js).
 * Companion stylesheet (optional): /apps/grubbery/trinity-bar.css.
 *
 * Implements the persistent upper-right ship controls:
 *   1. 3x3 App Drawer: searchable 3-column grid of installed apps and utilities
 *      with one-click Home pinning and hidden app management
 *   2. Profile / Account: ship @p, edit profile, keys & permissions, settings,
 *      billing & subscriptions, inbox, and light/dark theme toggle
 *
 * CONTRACT
 *   Custom elements:
 *     <grubbery-topbar>   Full navigation bar (left brand, center slot, right controls)
 *     <grubbery-trinity>  Compact upper-right control cluster only (same as mode="controls")
 *
 *   Attributes:
 *     app                App title shown beside the home brand mark (e.g. "Lattice", "Calendar")
 *     app-icon           Optional icon URL for the current app
 *     home-href          Home launcher URL (default "/apps/grubbery")
 *     active-href        Current app href for highlighting in the 3x3 App Drawer
 *     mode               "bar" (default) or "controls" (right-side controls only)
 *     sticky             Boolean; sticks the bar to top of viewport
 *     theme              Optional "light" or "dark" override
 *     allow-manage       Boolean; show tile manage button in 3x3 App Drawer (for Home shell)
 *     no-document-theme  Boolean; do not write data-theme on host documentElement
 *     no-host-theme      Boolean; do not auto-adopt host CSS theme variables (--bg, --text, --accent, --font)
 *     no-auto-fetch      Boolean; skip automatic same-origin fetches (useful for tests/injection)
 *
 *   Slots (in mode="bar"):
 *     left           Replaces the default left brand/identity block
 *     center         Center area (command bar, search, date nav, breadcrumbs)
 *     right-before   Optional compact controls placed immediately before the control cluster
 *
 *   Events (bubbles + composed):
 *     trinity-ai-open      cancelable; detail: { prompt, openTopup, status }
 *     trinity-pin-toggle   cancelable; detail: { name, pinned, pinnedList, tile }
 *     trinity-unhide       cancelable; detail: { name, tile }
 *     trinity-tile-manage  cancelable; detail: { tile, anchor }
 *     trinity-settings     cancelable; detail: {}
 *     trinity-profile      cancelable; detail: { ship, profile }
 *     trinity-inbox        cancelable; detail: { unread, asks }
 *     trinity-install      cancelable; detail: {}
 *     trinity-theme-change detail: { theme }
 *     trinity-panel-change detail: { panel } ('matrix' | 'profile' | 'ai' | null)
 *
 *   Methods:
 *     openPanel(name), closePanels(), openAssistant(prompt, opts), openAskJake(prompt, opts),
 *     toggleTheme(), setTheme(theme, persist), refresh(), setData(patch)
 */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.grubberyTrinity = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(global) {
  'use strict';

  var UTILITY_KINDS = {
    utility: true,
    infra: true,
    infrastructure: true,
    system: true,
    'boiler-room': true
  };

  var STARTER_PROMPTS = [
    'What apps need permissions right now?',
    'How do I share an app or page with usergroups?',
    'How does Armillary billing work?',
    'What utilities are installed on this ship?'
  ];

  var TOPUP_PRESETS = [5000000, 10000000, 25000000];
  var LOW_BALANCE_MICRO = 1000000;
  var SAFE_TOPUP_ENDPOINT_RE = /^\/apps\/[a-z0-9-]+\/api\/checkout$/;

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    var s = String(u || '').trim();
    if (!s || /[\u0000-\u0020\u007f"<>\\]/.test(s) || s.slice(0, 2) === '//') return false;
    return !/^[a-z][a-z0-9+.\-]*:/i.test(s) || /^(https?|mailto):/i.test(s);
  }

  var PATP_PREFIX_STR =
    'dozmarbinwansamlitsighidfidlissogdirwacsabwissibrigsoldopmodfoglidhopdardorlorhodfolrintogsilmir' +
    'holpaslacrovlivdalsatlibtabhanticpidtorbolfosdotlosdilforpilramtirwintadbicdifrocwidbisdasmidlop' +
    'rilnardapmolsanlocnovsitnidtipsicropwitnatpanminritpodmottamtolsavposnapnopsomfinfonbanmorworsip' +
    'ronnorbotwicsocwatdolmagpicdavbidbaltimtasmalligsivtagpadsaldivdactansidfabtarmonranniswolmisp' +
    'allasdismaprabtobrollatlonnodnavfignomnibpagsopralbilhaddocridmocpacravripfaltodtiltinhapmicfanp' +
    'attaclabmogsimsonpinlomrictapfirhasbosbatpochactidhavsaplindibhosdabbitbarracparloddosbortochilm' +
    'actomdigfilfasmithobharmighinradmashalraglagfadtopmophabnilnosmilfopfamdatnoldinhatnacrisfotribh' +
    'ocnimlarfitwalrapsarnalmoslandondanladdovrivbacpollaptalpitnambonrostonfodponsovnocsorlavmatmipfip';

  var PATP_SUFFIX_STR =
    'zodnecbudwessevpersutletfulpensytdurwepserwylsunrypsyxdyrnuphebpeglupdepdysputlughecryttyvsydnex' +
    'lunmeplutseppesdelsulpedtemledtulmetwenbynhexfebpyldulhetmevruttylwydtepbesdexsefwycburderneppur' +
    'rysrebdennutsubpetrulsynregtydsupsemwynrecmegnetsecmulnymtevwebsummutnyxrextebfushepbenmuswyxsym' +
    'selrucdecwexsyrwetdylmynmesdetbetbeltuxtugmyrpelsyptermebsetdutdegtexsurfeltudnuxruxrenwytnubmed' +
    'lytdusnebrumtynseglyxpunresredfunrevrefmectedrusbexlebduxrynnumpyxrygryxfeptyrtustyclegnemfermer' +
    'tenlusnussyltecmexpubrymtucfyllepdebbermughuttunbylsudpemdevlurdefbusbeprunmelpexdytbyttyplevmyl' +
    'wedducfurfexnulluclennerlexrupnedlecrydlydfenwelnydhusrelrudneshesfetdesretdunlernyrsebhulryllud' +
    'remlysfynwerrycsugnysnyllyndyndemluxfedsedbecmunlyrtesmudnytbyrsenwegfyrmurtelreptegpecnelnevfes';

  var PATP_PREFIXES = (function() {
    var m = Object.create(null);
    for (var i = 0; i < PATP_PREFIX_STR.length; i += 3) m[PATP_PREFIX_STR.slice(i, i + 3)] = true;
    return m;
  })();
  var PATP_SUFFIXES = (function() {
    var m = Object.create(null);
    for (var i = 0; i < PATP_SUFFIX_STR.length; i += 3) m[PATP_SUFFIX_STR.slice(i, i + 3)] = true;
    return m;
  })();

  function isValidPatpPair(w) {
    return w.length === 6 && !!PATP_PREFIXES[w.slice(0, 3)] && !!PATP_SUFFIXES[w.slice(3, 6)];
  }

  function isValidPatp(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return false;
    if (s.charAt(0) === '~') s = s.slice(1);
    if (!/^[a-z-]+$/.test(s)) return false;
    var halves = s.split('--');
    if (halves.length > 2) return false;
    if (halves.length === 1) {
      var parts = halves[0].split('-');
      if (parts.length === 1) {
        if (parts[0].length === 3) return !!PATP_SUFFIXES[parts[0]];
        return isValidPatpPair(parts[0]);
      }
      if (parts.length === 2 || parts.length === 4) {
        for (var i = 0; i < parts.length; i++) {
          if (!isValidPatpPair(parts[i])) return false;
        }
        return true;
      }
      return false;
    }
    var left = halves[0].split('-');
    var right = halves[1].split('-');
    if (left.length !== 4 || right.length !== 4) return false;
    for (var j = 0; j < 4; j++) {
      if (!isValidPatpPair(left[j]) || !isValidPatpPair(right[j])) return false;
    }
    return true;
  }

  function webUrl(u) {
    return /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  }

  function safeCheckoutUrl(u) {
    var s = String(u || '').trim();
    if (!s || /[\u0000-\u0020]/.test(s)) return '';
    if (/^https:\/\//i.test(s)) return s;
    if (/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(s)) return s;
    return '';
  }

  function safeTopupEndpoint(ep) {
    return (typeof ep === 'string' && SAFE_TOPUP_ENDPOINT_RE.test(ep))
      ? ep
      : '/apps/armillary/api/checkout';
  }

  function isLightColor(hex) {
    if (typeof hex !== 'string') return false;
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return false;
    var h = m[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16) / 255;
    var g = parseInt(h.slice(2, 4), 16) / 255;
    var b = parseInt(h.slice(4, 6), 16) / 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 0.62;
  }

  function parseProfileHex(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim();
    if (/^0x/i.test(s)) {
      var hx = s.slice(2).replace(/\./g, '');
      if (!/^[0-9a-f]{1,6}$/i.test(hx)) return '';
      while (hx.length < 6) hx = '0' + hx;
      return '#' + hx;
    }
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return s;
    if (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return '#' + s;
    return '';
  }

  function profileField(obj, key) {
    if (!obj || typeof obj !== 'object') return '';
    var v = obj[key];
    if (typeof v === 'string') return v.trim();
    if (v && typeof v === 'object' && typeof v.value === 'string') return v.value.trim();
    return '';
  }

  function avatarInitial(profile, ship) {
    var label = String((profile && profile.nickname) || ship || '').replace(/^~/, '').trim();
    if (!label) return '~';
    var chars = Array.from(label);
    return chars.length ? chars[0].toUpperCase() : '~';
  }

  function formatMicroUsd(micro, free) {
    if (free) return 'Free (self-hosted)';
    var n = Number(micro);
    if (!isFinite(n) || n === 0) return '$0.00';
    var neg = n < 0;
    var mag = Math.abs(n);
    if (mag < 10000) return neg ? '-<$0.01' : '<$0.01';
    var cents = Math.floor((mag + 5000) / 10000);
    var dollars = Math.floor(cents / 100);
    var rem = cents % 100;
    var body = '$' + dollars + '.' + (rem < 10 ? '0' : '') + rem;
    return neg ? ('-' + body) : body;
  }

  function balanceTone(st) {
    if (!st) return 'none';
    if (st.free) return 'free';
    if (!st.configured) return 'none';
    var n = Number(st.balance_micro);
    if (!isFinite(n) || n <= 0) return 'empty';
    if (st.low_balance || n < LOW_BALANCE_MICRO) return 'low';
    return 'ok';
  }

  function cleanAssistantName(raw) {
    var s = String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001f[\]()``{}]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return 'Assistant';
    var chars = Array.from(s);
    return chars.length > 32 ? chars.slice(0, 32).join('').trim() || 'Assistant' : s;
  }

  function assistantTitle(name) {
    var n = cleanAssistantName(name);
    return n.toLowerCase() === 'assistant' ? 'Ask AI' : ('Ask ' + n);
  }

  function parseSseFrames(buffer, chunk) {
    var combined = String(buffer || '') + String(chunk || '');
    var normalized = combined.replace(/\r\n/g, '\n');
    var parts = normalized.split('\n\n');
    var rest = parts.pop();
    var events = [];
    for (var i = 0; i < parts.length; i++) {
      var block = parts[i];
      if (!block || !block.trim()) continue;
      var lines = block.split('\n');
      var evName = 'message';
      var dataLines = [];
      for (var j = 0; j < lines.length; j++) {
        var ln = lines[j];
        if (!ln || ln.charAt(0) === ':') continue;
        if (ln.slice(0, 6) === 'event:') evName = ln.slice(6).trim() || 'message';
        else if (ln.slice(0, 5) === 'data:') {
          var v = ln.slice(5);
          if (v.charAt(0) === ' ') v = v.slice(1);
          dataLines.push(v);
        }
      }
      if (!dataLines.length) continue;
      var rawData = dataLines.join('\n');
      var parsed = rawData;
      try { parsed = JSON.parse(rawData); } catch (e) {}
      events.push({ event: evName, data: parsed, raw: rawData });
    }
    return { rest: rest, events: events };
  }

  var MAX_TOPUP_MICRO = 10000000000; // $10,000 cap
  function parseDollarsToMicro(text) {
    var cleaned = String(text == null ? '' : text).trim().replace(/^\$/, '').replace(/,/g, '').trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
    var n = Number(cleaned);
    if (!isFinite(n) || n <= 0) return null;
    var m = Math.round(n * 1000000);
    return (m > 0 && m <= MAX_TOPUP_MICRO) ? m : null;
  }

  function extractTopupPlans(plans) {
    if (!Array.isArray(plans)) return [];
    return plans.filter(function(p) {
      return p && typeof p === 'object' && p.id && p.kind !== 'subscription' && Number(p.price) > 0;
    });
  }

  function buildPriorHistory(turns) {
    var out = [];
    var list = Array.isArray(turns) ? turns : [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (!t || t.error || t.failed || t.streaming) continue;
      if (t.role !== 'user' && t.role !== 'assistant') continue;
      if (!t.content) continue;
      if (out.length && out[out.length - 1].role === t.role) continue;
      if (!out.length && t.role !== 'user') continue;
      out.push({ role: t.role, content: t.content });
    }
    if (out.length && out[out.length - 1].role === 'user') out.pop();
    return out.slice(-8);
  }

  function renderInlineMarkdown(raw) {
    var codeSlots = [];
    var withCodes = String(raw || '').replace(/`([^`\n]+)`/g, function(_, code) {
      var idx = codeSlots.length;
      codeSlots.push('<code>' + escHtml(code) + '</code>');
      return '\u0000C' + idx + '\u0000';
    });
    var linkSlots = [];
    var withLinks = withCodes.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(_, label, href) {
      var idx = linkSlots.length;
      if (safeUrl(href)) {
        var isExt = /^https?:/i.test(href);
        var attrs = isExt ? ' target="_blank" rel="noopener"' : '';
        linkSlots.push('<a href="' + escHtml(href) + '"' + attrs + '>' + escHtml(label) + '</a>');
      } else {
        linkSlots.push(escHtml(label));
      }
      return '\u0000L' + idx + '\u0000';
    });
    var out = escHtml(withLinks);
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/\u0000L(\d+)\u0000/g, function(_, i) { return linkSlots[+i] || ''; });
    out = out.replace(/\u0000C(\d+)\u0000/g, function(_, i) { return codeSlots[+i] || ''; });
    return out;
  }

  function renderMarkdownBlocks(chunk) {
    var lines = String(chunk || '').replace(/\r\n/g, '\n').split('\n');
    var html = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }
      var hm = /^(#{1,4})\s+(.+)$/.exec(line);
      if (hm) {
        var tag = hm[1].length <= 2 ? 'h3' : 'h4';
        html.push('<' + tag + '>' + renderInlineMarkdown(hm[2].trim()) + '</' + tag + '>');
        i++;
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var ul = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          ul.push('<li>' + renderInlineMarkdown(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
          i++;
        }
        html.push('<ul>' + ul.join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        var ol = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          ol.push('<li>' + renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
          i++;
        }
        html.push('<ol>' + ol.join('') + '</ol>');
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() &&
             !/^#{1,4}\s+/.test(lines[i]) &&
             !/^\s*[-*]\s+/.test(lines[i]) &&
             !/^\s*\d+\.\s+/.test(lines[i])) {
        para.push(renderInlineMarkdown(lines[i].trim()));
        i++;
      }
      html.push('<p>' + para.join('<br>') + '</p>');
    }
    return html.join('');
  }

  function renderMarkdown(md) {
    var text = String(md || '').replace(/\r\n/g, '\n');
    var parts = text.split(/```/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (i % 2 === 1) {
        var code = parts[i].replace(/^[a-z0-9_+-]*\n/i, '');
        out.push('<pre><code>' + escHtml(code.replace(/\n$/, '')) + '</code></pre>');
      } else if (parts[i].trim()) {
        out.push(renderMarkdownBlocks(parts[i]));
      }
    }
    return out.join('');
  }

  function isUtilityTile(t) {
    var k = String((t && t.kind) || 'app').toLowerCase();
    return !!UTILITY_KINDS[k];
  }

  function cleanNames(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      var n = arr[i];
      if (typeof n !== 'string' || !n || seen[n]) continue;
      seen[n] = true;
      out.push(n);
    }
    return out;
  }

  function orderTiles(list, pinned, order) {
    var pList = cleanNames(pinned);
    var oList = cleanNames(order);
    var pIdx = {}, oIdx = {};
    for (var i = 0; i < pList.length; i++) pIdx[pList[i]] = i;
    for (var j = 0; j < oList.length; j++) oIdx[oList[j]] = j;
    return list.slice().sort(function(a, b) {
      var pa = pIdx[a.name], pb = pIdx[b.name];
      if (pa !== undefined && pb !== undefined) return pa - pb;
      if (pa !== undefined) return -1;
      if (pb !== undefined) return 1;
      var oa = oIdx[a.name], ob = oIdx[b.name];
      if (oa !== undefined && ob !== undefined) return oa - ob;
      if (oa !== undefined) return -1;
      if (ob !== undefined) return 1;
      return String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''));
    });
  }

  function partitionMatrixTiles(tiles, prefs, query) {
    var list = Array.isArray(tiles) ? tiles : [];
    var q = String(query || '').trim().toLowerCase();
    var pinned = (prefs && prefs.pinned) || [];
    var order = (prefs && prefs.order) || [];
    var apps = [];
    var utilities = [];
    var hidden = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (!t || typeof t !== 'object') continue;
      var matches = true;
      if (q) {
        var hay = ((t.title || '') + ' ' + (t.info || '') + ' ' + (t.name || '') + ' ' + (t.href || '')).toLowerCase();
        matches = hay.indexOf(q) >= 0;
      }
      if (t.hidden) {
        if (matches) hidden.push(t);
        if (!q) continue;
      }
      if (!matches) continue;
      if (isUtilityTile(t)) utilities.push(t);
      else apps.push(t);
    }
    return {
      apps: orderTiles(apps, pinned, order),
      utilities: orderTiles(utilities, pinned, order),
      hidden: orderTiles(hidden, pinned, order)
    };
  }

  function normalizePath(href) {
    var s = String(href || '').trim();
    if (!s) return '';
    s = s.replace(/^https?:\/\/[^/]+/i, '');
    s = s.replace(/[?#].*$/, '');
    if (s.length > 1) s = s.replace(/\/+$/, '');
    return s;
  }

  function isActiveTile(tile, activeHref) {
    if (!tile || !tile.href || !activeHref) return false;
    var th = normalizePath(tile.href);
    var ah = normalizePath(activeHref);
    if (!th || !ah) return false;
    if (th === ah) return true;
    if (th === '/' || th === '/apps/grubbery' || th === '/grubbery/tiles') return false;
    if (ah === '/' || ah === '/apps/grubbery' || ah === '/grubbery/tiles') return false;
    return ah.indexOf(th + '/') === 0 || th.indexOf(ah + '/') === 0;
  }

  function getStoredTheme() {
    var doc = global.document;
    if (doc && doc.documentElement) {
      var attr = doc.documentElement.getAttribute('data-theme');
      if (attr === 'dark' || attr === 'light') return attr;
    }
    try {
      if (global.localStorage) {
        var saved = global.localStorage.getItem('grubbery-theme');
        if (saved === 'dark' || saved === 'light') return saved;
      }
    } catch (e) {}
    return 'light';
  }

  function applyDocumentTheme(theme, persist, syncDoc) {
    var next = theme === 'dark' ? 'dark' : 'light';
    var doc = global.document;
    if (syncDoc !== false && doc && doc.documentElement) {
      if (next === 'dark') doc.documentElement.setAttribute('data-theme', 'dark');
      else doc.documentElement.removeAttribute('data-theme');
    }
    try {
      if (global.localStorage) global.localStorage.setItem('grubbery-theme', next);
    } catch (e) {}
    if (persist && typeof global.fetch === 'function') {
      try {
        global.fetch('/grubbery/tiles/launcher', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ theme: next })
        }).catch(function() {});
      } catch (e) {}
    }
    if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      try {
        global.dispatchEvent(new global.CustomEvent('grubbery-theme-sync', { detail: { theme: next } }));
      } catch (e) {}
    }
    return next;
  }

  function parseCssColor(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;
    var hm = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
    if (hm) {
      var h = hm[1];
      if (h.length === 3 || h.length === 4) {
        return {
          r: parseInt(h[0] + h[0], 16),
          g: parseInt(h[1] + h[1], 16),
          b: parseInt(h[2] + h[2], 16),
          a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1
        };
      }
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      };
    }
    var rm = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(s);
    if (rm) {
      var a = 1;
      if (rm[4] !== undefined) {
        a = rm[4].slice(-1) === '%' ? parseFloat(rm[4]) / 100 : parseFloat(rm[4]);
      }
      var r = Math.min(255, Math.max(0, Math.round(parseFloat(rm[1]))));
      var g = Math.min(255, Math.max(0, Math.round(parseFloat(rm[2]))));
      var b = Math.min(255, Math.max(0, Math.round(parseFloat(rm[3]))));
      if (!isFinite(a)) a = 1;
      return { r: r, g: g, b: b, a: Math.min(1, Math.max(0, a)) };
    }
    return null;
  }

  function rgbLuminance(c) {
    if (!c) return 0;
    var lin = function(v) {
      var n = v / 255;
      return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  }

  function rgbToHex(c) {
    var hex2 = function(n) {
      var s = Math.min(255, Math.max(0, Math.round(n))).toString(16);
      return s.length < 2 ? '0' + s : s;
    };
    return '#' + hex2(c.r) + hex2(c.g) + hex2(c.b);
  }

  function mixRgb(a, b, t) {
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t),
      a: 1
    };
  }

  function contrastRatio(a, b) {
    var l1 = rgbLuminance(a);
    var l2 = rgbLuminance(b);
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function compositeRgb(fg, alpha, bg) {
    return mixRgb(bg, fg, alpha);
  }

  function adjustColorForPredicate(fg, toward, predicate) {
    if (predicate(fg)) return fg;
    if (!predicate(toward)) return null;
    var lo = 0;
    var hi = 1;
    var best = toward;
    for (var i = 0; i < 12; i++) {
      var mid = (lo + hi) / 2;
      var cand = mixRgb(fg, toward, mid);
      if (predicate(cand)) {
        best = cand;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return best;
  }

  function ensureContrast(fg, bgs, target, toward) {
    return adjustColorForPredicate(fg, toward, function(c) {
      for (var i = 0; i < bgs.length; i++) {
        if (contrastRatio(c, bgs[i]) < target) return false;
      }
      return true;
    });
  }

  function ensureTintedContrast(fg, bgs, softAlpha, target, toward) {
    return adjustColorForPredicate(fg, toward, function(c) {
      for (var i = 0; i < bgs.length; i++) {
        if (contrastRatio(c, bgs[i]) < target) return false;
        if (contrastRatio(c, compositeRgb(c, softAlpha, bgs[i])) < target) return false;
      }
      return true;
    });
  }

  function pickOnColor(bg, preferred) {
    var white = { r: 255, g: 255, b: 255, a: 1 };
    var ink = { r: 20, g: 22, b: 28, a: 1 };
    var black = { r: 0, g: 0, b: 0, a: 1 };
    if (preferred && preferred.a >= 0.5 && contrastRatio(preferred, bg) >= 4.5) {
      return preferred;
    }
    var cw = contrastRatio(white, bg);
    var ci = contrastRatio(ink, bg);
    if (cw >= ci) {
      if (cw >= 4.5) return white;
      return contrastRatio(black, bg) > cw ? black : white;
    }
    return ci >= 4.5 ? ink : black;
  }

  function sanitizeCssFont(raw) {
    var s = String(raw || '').replace(/[\u0000-\u001f{};<>\\]/g, '').trim();
    return s;
  }

  function isGenericDefaultFont(raw) {
    return /^["']?(?:times|times new roman|serif)["']?$/i.test(String(raw || '').trim());
  }

  function rgbaStr(c, alpha) {
    var a = Math.round(Math.min(1, Math.max(0, alpha)) * 1000) / 1000;
    return 'rgba(' + Math.round(c.r) + ', ' + Math.round(c.g) + ', ' + Math.round(c.b) + ', ' + a + ')';
  }

  var HOST_THEME_KEYS = [
    '--_host-bg',
    '--_host-surface',
    '--_host-surface-hover',
    '--_host-surface-muted',
    '--_host-border',
    '--_host-border-strong',
    '--_host-text',
    '--_host-text-secondary',
    '--_host-text-muted',
    '--_host-accent',
    '--_host-accent-hover',
    '--_host-on-accent',
    '--_host-accent-soft',
    '--_host-accent-border',
    '--_host-red',
    '--_host-red-soft',
    '--_host-red-border',
    '--_host-font'
  ];

  // Derive Shadow DOM fallback tokens from a host app's CSS palette (such as
  // Lattice or custom Talon themes) when the host's polarity matches `dark`.
  // Enforces a WCAG AA 4.5:1 contrast floor on text, muted text, accents,
  // primary button labels, and error states.
  function deriveHostThemeTokens(palette, dark) {
    if (!palette || typeof palette !== 'object') return null;
    var bg = parseCssColor(palette.bg);
    if (!bg || bg.a < 0.5) return null;
    var bgLum = rgbLuminance(bg);
    var hostDark = bgLum < 0.45;
    if (hostDark !== !!dark) return null;

    var white = { r: 255, g: 255, b: 255, a: 1 };
    var black = { r: 0, g: 0, b: 0, a: 1 };
    var defaultText = dark ? { r: 230, g: 230, b: 230, a: 1 } : { r: 20, g: 22, b: 28, a: 1 };
    var text = parseCssColor(palette.text);
    if (!text || text.a < 0.5 || (rgbLuminance(text) < 0.45) === hostDark) {
      text = defaultText;
    }

    var surface = dark
      ? mixRgb(bg, text, 0.055)
      : (bgLum > 0.92 ? white : mixRgb(bg, white, 0.55));
    var surfaceHover = mixRgb(bg, text, dark ? 0.095 : 0.045);
    var surfaceMuted = mixRgb(bg, text, dark ? 0.12 : 0.07);
    var surfaces = [bg, surface, surfaceHover, surfaceMuted];
    text = ensureContrast(text, surfaces, 4.5, dark ? white : black);
    if (!text) return null;

    var mutedC = parseCssColor(palette.muted);
    var rawMuted = (mutedC && mutedC.a >= 0.4) ? mutedC : mixRgb(text, bg, 0.42);
    var muted = ensureContrast(rawMuted, surfaces, 4.5, text) || text;
    var secondary = ensureContrast(mixRgb(text, muted, 0.52), surfaces, 4.5, text) || text;

    var borderSoftC = parseCssColor(palette.borderSoft);
    var borderC = parseCssColor(palette.border);
    var border = borderSoftC
      ? (borderSoftC.a < 0.99 ? rgbaStr(borderSoftC, borderSoftC.a) : rgbToHex(borderSoftC))
      : rgbaStr(text, dark ? 0.12 : 0.11);
    var borderStrong = borderC
      ? (borderC.a < 0.99 ? rgbaStr(borderC, borderC.a) : rgbToHex(borderC))
      : rgbaStr(text, dark ? 0.22 : 0.20);

    var out = {
      '--_host-bg': rgbToHex(bg),
      '--_host-surface': rgbToHex(surface),
      '--_host-surface-hover': rgbToHex(surfaceHover),
      '--_host-surface-muted': rgbToHex(surfaceMuted),
      '--_host-border': border,
      '--_host-border-strong': borderStrong,
      '--_host-text': rgbToHex(text),
      '--_host-text-secondary': rgbToHex(secondary),
      '--_host-text-muted': rgbToHex(muted)
    };

    var rawAccent = parseCssColor(palette.accent) || parseCssColor(palette.green);
    if (rawAccent && rawAccent.a >= 0.5) {
      var softAlpha = dark ? 0.16 : 0.10;
      var accent = ensureTintedContrast(rawAccent, surfaces, softAlpha, 4.5, dark ? white : black);
      if (accent) {
        var onAccC = parseCssColor(palette.onAccent);
        var onAccRgb = pickOnColor(accent, accent === rawAccent ? onAccC : null);
        var hoverC = parseCssColor(palette.accentHover);
        var hoverToward = rgbLuminance(onAccRgb) > rgbLuminance(accent) ? black : white;
        var hover = (hoverC && hoverC.a >= 0.5 && accent === rawAccent && contrastRatio(hoverC, onAccRgb) >= 4.5)
          ? hoverC
          : mixRgb(accent, hoverToward, 0.14);
        if (contrastRatio(hover, onAccRgb) < 4.5) hover = accent;
        out['--_host-accent'] = rgbToHex(accent);
        out['--_host-accent-hover'] = rgbToHex(hover);
        out['--_host-on-accent'] = rgbToHex(onAccRgb);
        out['--_host-accent-soft'] = rgbaStr(accent, softAlpha);
        out['--_host-accent-border'] = rgbaStr(accent, dark ? 0.34 : 0.26);
      }
    }

    var errC = parseCssColor(palette.err);
    if (errC && errC.a >= 0.5) {
      var errSoftAlpha = dark ? 0.14 : 0.09;
      var safeErr = ensureTintedContrast(errC, surfaces, errSoftAlpha, 4.5, dark ? white : black);
      if (safeErr) {
        out['--_host-red'] = rgbToHex(safeErr);
        out['--_host-red-soft'] = rgbaStr(safeErr, errSoftAlpha);
        out['--_host-red-border'] = rgbaStr(safeErr, dark ? 0.34 : 0.28);
      }
    }

    var font = sanitizeCssFont(palette.font);
    if (font) out['--_host-font'] = font;

    return out;
  }

  // SVG Icons
  var ICO_SPARKLE = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>';
  var ICO_MATRIX = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>';
  var ICO_KEY = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>';
  var ICO_GEAR = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  var ICO_CARD = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>';
  var ICO_BELL = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  var ICO_SUN = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
  var ICO_MOON = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var ICO_HOME = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>';
  var ICO_PLUS = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  var ICO_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  var ICO_COPY = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var ICO_PIN = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
  var ICO_PIN_FILLED = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
  var ICO_MORE = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  var ICO_EYE_OFF = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  var SHADOW_CSS = [
    ':host {',
    '  --_bg: var(--gtb-bg, var(--_host-bg, #f5f4f0));',
    '  --_surface: var(--gtb-surface, var(--_host-surface, #ffffff));',
    '  --_surface-hover: var(--gtb-surface-hover, var(--_host-surface-hover, #faf9f6));',
    '  --_surface-muted: var(--gtb-surface-muted, var(--_host-surface-muted, #f2f1ec));',
    '  --_border: var(--gtb-border, var(--_host-border, rgba(20, 22, 28, 0.09)));',
    '  --_border-strong: var(--gtb-border-strong, var(--_host-border-strong, rgba(20, 22, 28, 0.16)));',
    '  --_text: var(--gtb-text, var(--_host-text, #14161c));',
    '  --_text-secondary: var(--gtb-text-secondary, var(--_host-text-secondary, #5c6370));',
    '  --_text-muted: var(--gtb-text-muted, var(--_host-text-muted, #5f6673));',
    '  --_accent: var(--gtb-accent, var(--_host-accent, #5b46c4));',
    '  --_accent-hover: var(--gtb-accent-hover, var(--_host-accent-hover, #4c38b0));',
    '  --_on-accent: var(--gtb-on-accent, var(--_host-on-accent, #ffffff));',
    '  --_accent-soft: var(--gtb-accent-soft, var(--_host-accent-soft, rgba(91, 70, 196, 0.09)));',
    '  --_accent-border: var(--gtb-accent-border, var(--_host-accent-border, rgba(91, 70, 196, 0.24)));',
    '  --_green: var(--gtb-green, #176b46);',
    '  --_green-soft: var(--gtb-green-soft, rgba(23, 107, 70, 0.11));',
    '  --_amber: var(--gtb-amber, #9a5506);',
    '  --_on-amber: var(--gtb-on-amber, #ffffff);',
    '  --_amber-soft: var(--gtb-amber-soft, #fef7eb);',
    '  --_amber-border: var(--gtb-amber-border, rgba(204, 134, 38, 0.34));',
    '  --_red: var(--gtb-red, var(--_host-red, #c23b2b));',
    '  --_red-soft: var(--gtb-red-soft, var(--_host-red-soft, #fef2f2));',
    '  --_red-border: var(--gtb-red-border, var(--_host-red-border, rgba(194, 59, 43, 0.28)));',
    '  --_shadow: var(--gtb-shadow, 0 14px 36px rgba(20, 22, 28, 0.14), 0 2px 6px rgba(20, 22, 28, 0.06));',
    '  --_font: var(--gtb-font-sans, var(--_host-font, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif));',
    '  --_mono: var(--gtb-font-mono, ui-monospace, "SFMono-Regular", Menlo, Monaco, monospace);',
    '  display: block;',
    '  font-family: var(--_font);',
    '  color: var(--_text);',
    '  box-sizing: border-box;',
    '  -webkit-font-smoothing: antialiased;',
    '}',
    ':host([data-gtb-theme="light"]) {',
    '  color-scheme: light;',
    '  --_bg: var(--gtb-light-bg, var(--gtb-bg, var(--_host-bg, #f5f4f0)));',
    '  --_surface: var(--gtb-light-surface, var(--gtb-surface, var(--_host-surface, #ffffff)));',
    '  --_surface-hover: var(--gtb-light-surface-hover, var(--gtb-surface-hover, var(--_host-surface-hover, #faf9f6)));',
    '  --_surface-muted: var(--gtb-light-surface-muted, var(--gtb-surface-muted, var(--_host-surface-muted, #f2f1ec)));',
    '  --_border: var(--gtb-light-border, var(--gtb-border, var(--_host-border, rgba(20, 22, 28, 0.09))));',
    '  --_border-strong: var(--gtb-light-border-strong, var(--gtb-border-strong, var(--_host-border-strong, rgba(20, 22, 28, 0.16))));',
    '  --_text: var(--gtb-light-text, var(--gtb-text, var(--_host-text, #14161c)));',
    '  --_text-secondary: var(--gtb-light-text-secondary, var(--gtb-text-secondary, var(--_host-text-secondary, #5c6370)));',
    '  --_text-muted: var(--gtb-light-text-muted, var(--gtb-text-muted, var(--_host-text-muted, #5f6673)));',
    '  --_accent: var(--gtb-light-accent, var(--gtb-accent, var(--_host-accent, #5b46c4)));',
    '  --_accent-hover: var(--gtb-light-accent-hover, var(--gtb-accent-hover, var(--_host-accent-hover, #4c38b0)));',
    '  --_on-accent: var(--gtb-light-on-accent, var(--gtb-on-accent, var(--_host-on-accent, #ffffff)));',
    '  --_accent-soft: var(--gtb-light-accent-soft, var(--gtb-accent-soft, var(--_host-accent-soft, rgba(91, 70, 196, 0.09))));',
    '  --_accent-border: var(--gtb-light-accent-border, var(--gtb-accent-border, var(--_host-accent-border, rgba(91, 70, 196, 0.24))));',
    '  --_green: var(--gtb-light-green, var(--gtb-green, #176b46));',
    '  --_green-soft: var(--gtb-light-green-soft, var(--gtb-green-soft, rgba(23, 107, 70, 0.11)));',
    '  --_amber: var(--gtb-light-amber, var(--gtb-amber, #9a5506));',
    '  --_on-amber: var(--gtb-light-on-amber, var(--gtb-on-amber, #ffffff));',
    '  --_amber-soft: var(--gtb-light-amber-soft, var(--gtb-amber-soft, #fef7eb));',
    '  --_amber-border: var(--gtb-light-amber-border, var(--gtb-amber-border, rgba(204, 134, 38, 0.34)));',
    '  --_red: var(--gtb-light-red, var(--gtb-red, var(--_host-red, #c23b2b)));',
    '  --_red-soft: var(--gtb-light-red-soft, var(--gtb-red-soft, var(--_host-red-soft, #fef2f2)));',
    '  --_red-border: var(--gtb-light-red-border, var(--gtb-red-border, var(--_host-red-border, rgba(194, 59, 43, 0.28))));',
    '  --_shadow: var(--gtb-light-shadow, var(--gtb-shadow, 0 14px 36px rgba(20, 22, 28, 0.14), 0 2px 6px rgba(20, 22, 28, 0.06)));',
    '}',
    ':host([data-gtb-theme="dark"]) {',
    '  color-scheme: dark;',
    '  --_bg: var(--gtb-dark-bg, var(--gtb-bg, var(--_host-bg, #0f1116)));',
    '  --_surface: var(--gtb-dark-surface, var(--gtb-surface, var(--_host-surface, #161922)));',
    '  --_surface-hover: var(--gtb-dark-surface-hover, var(--gtb-surface-hover, var(--_host-surface-hover, #1c202b)));',
    '  --_surface-muted: var(--gtb-dark-surface-muted, var(--gtb-surface-muted, var(--_host-surface-muted, #1e222e)));',
    '  --_border: var(--gtb-dark-border, var(--gtb-border, var(--_host-border, rgba(255, 255, 255, 0.09))));',
    '  --_border-strong: var(--gtb-dark-border-strong, var(--gtb-border-strong, var(--_host-border-strong, rgba(255, 255, 255, 0.16))));',
    '  --_text: var(--gtb-dark-text, var(--gtb-text, var(--_host-text, #f0f2f7)));',
    '  --_text-secondary: var(--gtb-dark-text-secondary, var(--gtb-text-secondary, var(--_host-text-secondary, #a1a8b8)));',
    '  --_text-muted: var(--gtb-dark-text-muted, var(--gtb-text-muted, var(--_host-text-muted, #929aab)));',
    '  --_accent: var(--gtb-dark-accent, var(--gtb-accent, var(--_host-accent, #9582ff)));',
    '  --_accent-hover: var(--gtb-dark-accent-hover, var(--gtb-accent-hover, var(--_host-accent-hover, #a99aff)));',
    '  --_on-accent: var(--gtb-dark-on-accent, var(--gtb-on-accent, var(--_host-on-accent, #0f1116)));',
    '  --_accent-soft: var(--gtb-dark-accent-soft, var(--gtb-accent-soft, var(--_host-accent-soft, rgba(149, 130, 255, 0.15))));',
    '  --_accent-border: var(--gtb-dark-accent-border, var(--gtb-accent-border, var(--_host-accent-border, rgba(149, 130, 255, 0.32))));',
    '  --_green: var(--gtb-dark-green, var(--gtb-green, #3cd08c));',
    '  --_green-soft: var(--gtb-dark-green-soft, var(--gtb-green-soft, rgba(60, 208, 140, 0.13)));',
    '  --_amber: var(--gtb-dark-amber, var(--gtb-amber, #f5b352));',
    '  --_on-amber: var(--gtb-dark-on-amber, var(--gtb-on-amber, #14161c));',
    '  --_amber-soft: var(--gtb-dark-amber-soft, var(--gtb-amber-soft, rgba(245, 179, 82, 0.12)));',
    '  --_amber-border: var(--gtb-dark-amber-border, var(--gtb-amber-border, rgba(245, 179, 82, 0.32)));',
    '  --_red: var(--gtb-dark-red, var(--gtb-red, var(--_host-red, #f87171)));',
    '  --_red-soft: var(--gtb-dark-red-soft, var(--gtb-red-soft, var(--_host-red-soft, rgba(248, 113, 113, 0.14))));',
    '  --_red-border: var(--gtb-dark-red-border, var(--gtb-red-border, var(--_host-red-border, rgba(248, 113, 113, 0.34))));',
    '  --_shadow: var(--gtb-dark-shadow, var(--gtb-shadow, 0 18px 44px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)));',
    '}',
    ':host([mode="controls"]) { display: inline-flex; width: auto; }',
    '*, *::before, *::after { box-sizing: border-box; }',

    /* Bar shell: sleek slim strip that blends cleanly above in-ship app chrome */
    '.gtb-bar {',
    '  display: grid;',
    '  grid-template-columns: minmax(0, 1fr) auto;',
    '  align-items: center;',
    '  gap: 10px;',
    '  min-height: var(--gtb-height, 40px);',
    '  padding: 4px 12px;',
    '  background: var(--_bg);',
    '  border-bottom: 1px solid var(--_border);',
    '}',
    '.gtb-bar.has-center {',
    '  grid-template-columns: minmax(0, 1fr) minmax(0, 440px) auto;',
    '}',
    ':host([mode="controls"]) .gtb-bar {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 0;',
    '  min-height: 0;',
    '  padding: 0;',
    '  background: transparent;',
    '  border-bottom: none;',
    '}',
    ':host([mode="controls"]) .gtb-left,',
    ':host([mode="controls"]) .gtb-center,',
    ':host([mode="controls"]) .gtb-bar.has-center .gtb-center { display: none; }',
    '.gtb-left { display: flex; align-items: center; gap: 8px; min-width: 0; }',
    '.gtb-center { display: none; align-items: center; min-width: 0; width: 100%; }',
    '.gtb-bar.has-center .gtb-center { display: flex; }',
    '.gtb-right { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-shrink: 0; }',

    /* Default left brand for external apps (Lattice, Calendar, etc.) */
    '.gtb-brand {',
    '  position: relative; display: inline-flex; align-items: center; gap: 7px;',
    '  text-decoration: none; color: var(--_text); min-width: 0;',
    '  padding: 2px 6px 2px 2px; border-radius: 7px;',
    '  transition: background 0.12s ease;',
    '}',
    '.gtb-brand:hover { background: var(--_surface-hover); }',
    '.gtb-brand-ico {',
    '  width: 22px; height: 22px; border-radius: 6px; flex-shrink: 0;',
    '  background: transparent;',
    '  display: inline-flex; align-items: center; justify-content: center; overflow: hidden;',
    '}',
    '.gtb-brand-ico img { width: 100%; height: 100%; display: block; object-fit: cover; }',
    '.gtb-brand-text { display: flex; align-items: baseline; gap: 7px; min-width: 0; line-height: 1.2; }',
    '.gtb-app-name { font-size: 13px; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.gtb-ship-sub { font-family: var(--_mono); font-size: 11px; color: var(--_text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',

    /* Persistent upper-right controls (App Drawer + Profile) */
    '.gtb-trinity { display: inline-flex; align-items: center; gap: 7px; flex-shrink: 0; }',
    '.gtb-btn {',
    '  position: relative; appearance: none; border: 1px solid var(--_border);',
    '  background: var(--_surface); color: var(--_text-secondary);',
    '  height: 36px; border-radius: 999px;',
    '  display: inline-flex; align-items: center; justify-content: center; gap: 6px;',
    '  font-family: inherit; font-size: 12.5px; font-weight: 600;',
    '  cursor: pointer; flex-shrink: 0; padding: 0 12px;',
    '  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;',
    '}',
    '.gtb-btn:hover { background: var(--_surface-hover); color: var(--_text); border-color: var(--_border-strong); }',
    '.gtb-btn:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }',
    '.gtb-btn[aria-expanded="true"] { background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border); }',
    '.gtb-matrix-btn { width: 40px; height: 40px; padding: 0; border-radius: 50%; }',
    '.gtb-profile-btn {',
    '  width: 40px; height: 40px; padding: 0; border-radius: 50%; overflow: visible;',
    '  border: 1.5px solid var(--_border-strong); background: var(--_surface-muted); color: var(--_text);',
    '}',
    '.gtb-profile-btn:hover { border-color: var(--_accent); box-shadow: 0 0 0 3px var(--_accent-soft); }',
    '.gtb-avatar-wrap {',
    '  width: 100%; height: 100%; border-radius: 50%; overflow: hidden;',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '  font-family: var(--_mono); font-size: 13px; font-weight: 700;',
    '}',
    '.gtb-avatar-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.gtb-pip {',
    '  position: absolute; top: -2px; right: -2px; width: 10px; height: 10px;',
    '  border-radius: 50%; background: var(--_accent); border: 2px solid var(--_bg);',
    '  display: none;',
    '}',
    '.gtb-pip.show { display: block; }',
    '.gtb-pip.warn { background: var(--_amber); }',

    /* Bar mode compact controls (unobtrusive flat chrome in Lattice & other apps) */
    ':host(:not([mode="controls"])) .gtb-trinity { gap: 4px; }',
    ':host(:not([mode="controls"])) .gtb-btn { height: 28px; font-size: 12px; gap: 5px; }',
    ':host(:not([mode="controls"])) .gtb-btn svg { width: 14px; height: 14px; }',
    ':host(:not([mode="controls"])) .gtb-matrix-btn {',
    '  width: 28px; height: 28px; border-radius: 7px;',
    '  background: transparent; border-color: transparent;',
    '}',
    ':host(:not([mode="controls"])) .gtb-matrix-btn svg { width: 16px; height: 16px; }',
    ':host(:not([mode="controls"])) .gtb-matrix-btn:hover { background: var(--_surface-hover); border-color: var(--_border); }',
    ':host(:not([mode="controls"])) .gtb-matrix-btn[aria-expanded="true"] {',
    '  background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border);',
    '}',
    ':host(:not([mode="controls"])) .gtb-profile-btn { width: 28px; height: 28px; border-width: 1px; }',
    ':host(:not([mode="controls"])) .gtb-avatar-wrap { font-size: 11.5px; }',
    ':host(:not([mode="controls"])) .gtb-pip { width: 8px; height: 8px; top: -1px; right: -1px; }',

    /* Floating Popovers (fixed to avoid host overflow clipping) */
    '.gtb-pop {',
    '  display: none; position: fixed; z-index: 2147483000;',
    '  background: var(--_surface); color: var(--_text);',
    '  border: 1px solid var(--_border-strong); border-radius: 16px;',
    '  box-shadow: var(--_shadow); overflow: hidden;',
    '  flex-direction: column; max-height: min(560px, calc(100dvh - 76px));',
    '}',
    '.gtb-pop.open { display: flex; }',

    /* 3x3 App Matrix Popover */
    '#gtb-matrix-pop { width: min(344px, calc(100vw - 20px)); }',
    '.gtb-m-head {',
    '  display: flex; align-items: center; gap: 8px; padding: 10px 12px;',
    '  border-bottom: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-m-search {',
    '  flex: 1; display: flex; align-items: center; gap: 7px;',
    '  background: var(--_surface); border: 1px solid var(--_border);',
    '  border-radius: 10px; padding: 0 9px; height: 32px; color: var(--_text-muted);',
    '}',
    '.gtb-m-search:focus-within { border-color: var(--_accent-border); box-shadow: 0 0 0 2px var(--_accent-soft); }',
    '.gtb-m-search input {',
    '  flex: 1; min-width: 0; border: none; outline: none; background: transparent;',
    '  color: var(--_text); font: inherit; font-size: 12.5px;',
    '}',
    '.gtb-m-search input::placeholder { color: var(--_text-muted); }',
    '.gtb-m-body { flex: 1; overflow-y: auto; padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 12px; }',
    '.gtb-m-sec-title {',
    '  font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;',
    '  color: var(--_text-muted); margin: 0 0 7px 2px; display: flex; align-items: center; justify-content: space-between;',
    '}',
    '.gtb-m-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }',
    '.gtb-m-item { position: relative; min-width: 0; }',
    '.gtb-m-cell {',
    '  position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px;',
    '  padding: 12px 6px 8px; border-radius: 12px; text-decoration: none; color: var(--_text);',
    '  border: 1px solid transparent; transition: background 0.1s ease, border-color 0.1s ease;',
    '  min-width: 0; width: 100%; text-align: center;',
    '}',
    '.gtb-m-item:hover .gtb-m-cell, .gtb-m-cell:hover { background: var(--_surface-hover); border-color: var(--_border); }',
    '.gtb-m-cell.is-active { background: var(--_accent-soft); border-color: var(--_accent-border); }',
    '.gtb-m-cell.is-disabled { opacity: 0.55; cursor: default; }',
    '.gtb-m-pin, .gtb-m-more {',
    '  position: absolute; top: 4px; z-index: 2;',
    '  width: 24px; height: 24px; border-radius: 7px;',
    '  border: 1px solid transparent; background: var(--_surface); color: var(--_text-muted);',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '  cursor: pointer; padding: 0; opacity: 0;',
    '  transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease, border-color 0.12s ease;',
    '}',
    '.gtb-m-pin { left: 4px; }',
    '.gtb-m-more { right: 4px; }',
    '.gtb-m-item:hover .gtb-m-pin, .gtb-m-item:focus-within .gtb-m-pin,',
    '.gtb-m-item:hover .gtb-m-more, .gtb-m-item:focus-within .gtb-m-more { opacity: 1; border-color: var(--_border); }',
    '.gtb-m-pin.is-pinned {',
    '  opacity: 1; background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border);',
    '}',
    '.gtb-m-pin:hover, .gtb-m-more:hover { background: var(--_surface-muted); color: var(--_text); border-color: var(--_border-strong); }',
    '.gtb-m-pin.is-pinned:hover { background: var(--_accent); color: var(--_on-accent); border-color: var(--_accent); }',
    '.gtb-m-pin:focus-visible, .gtb-m-more:focus-visible { opacity: 1; outline: 2px solid var(--_accent); outline-offset: 1px; }',
    '.gtb-m-ico {',
    '  position: relative; width: 42px; height: 42px; border-radius: 11px; overflow: hidden;',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '  font-size: 16px; font-weight: 700; color: #ffffff; flex-shrink: 0;',
    '  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08);',
    '}',
    '.gtb-m-ico.light-bg { color: #14161c; }',
    '.gtb-m-ico img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.gtb-m-warn {',
    '  position: absolute; top: 9px; right: 22px; width: 8px; height: 8px;',
    '  border-radius: 50%; background: var(--_amber); border: 1.5px solid var(--_surface);',
    '  pointer-events: none;',
    '}',
    '.gtb-m-label {',
    '  font-size: 11.5px; font-weight: 550; line-height: 1.25; color: var(--_text);',
    '  width: 100%; overflow: hidden; text-overflow: ellipsis;',
    '  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;',
    '}',
    '.gtb-m-hidden-list { display: flex; flex-direction: column; gap: 6px; }',
    '.gtb-m-hidden-row {',
    '  display: flex; align-items: center; gap: 10px; padding: 7px 9px;',
    '  border-radius: 10px; border: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-m-hidden-row .gtb-m-ico { width: 32px; height: 32px; border-radius: 8px; font-size: 13px; }',
    '.gtb-m-hidden-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }',
    '.gtb-m-hidden-title { font-size: 12.5px; font-weight: 600; color: var(--_text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.gtb-m-hidden-sub { font-size: 11px; color: var(--_text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.gtb-m-unhide {',
    '  appearance: none; border: 1px solid var(--_border-strong); background: var(--_surface);',
    '  color: var(--_text); border-radius: 8px; padding: 4px 10px; min-height: 28px;',
    '  font: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; flex-shrink: 0;',
    '}',
    '.gtb-m-unhide:hover { background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border); }',
    '.gtb-m-empty { padding: 20px 8px; text-align: center; font-size: 12.5px; color: var(--_text-muted); }',
    '.gtb-m-foot {',
    '  display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;',
    '  padding: 9px 10px; border-top: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-m-foot-btn {',
    '  appearance: none; border: 1px solid var(--_border); background: var(--_surface);',
    '  color: var(--_text-secondary); text-decoration: none; border-radius: 8px;',
    '  min-height: 32px; padding: 5px 9px; font: inherit; font-size: 11.5px; font-weight: 600;',
    '  display: inline-flex; align-items: center; gap: 5px; cursor: pointer;',
    '}',
    '.gtb-m-foot-btn:hover { background: var(--_surface-muted); color: var(--_text); border-color: var(--_border-strong); }',
    '.gtb-m-foot-btn.active { background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border); }',

    /* Profile / Account Popover */
    '#gtb-profile-pop { width: min(320px, calc(100vw - 20px)); }',
    '.gtb-p-head {',
    '  display: flex; align-items: center; gap: 11px; padding: 14px 14px 12px;',
    '  border-bottom: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-p-avatar {',
    '  width: 44px; height: 44px; border-radius: 50%; overflow: hidden; flex-shrink: 0;',
    '  background: var(--_surface-muted); border: 1px solid var(--_border-strong);',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '  font-family: var(--_mono); font-size: 16px; font-weight: 700; color: var(--_text);',
    '}',
    '.gtb-p-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.gtb-p-id { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
    '.gtb-p-nick { font-size: 14px; font-weight: 700; color: var(--_text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.gtb-p-ship {',
    '  appearance: none; border: none; background: none; padding: 0;',
    '  display: inline-flex; align-items: center; gap: 5px; max-width: 100%;',
    '  font-family: var(--_mono); font-size: 11.5px; color: var(--_text-muted);',
    '  cursor: pointer; text-align: left;',
    '}',
    '.gtb-p-ship span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
    '.gtb-p-ship:hover { color: var(--_accent); }',
    '.gtb-p-edit {',
    '  appearance: none; border: 1px solid var(--_border); background: var(--_surface);',
    '  color: var(--_text-secondary); text-decoration: none; border-radius: 8px;',
    '  padding: 4px 9px; font: inherit; font-size: 11.5px; font-weight: 600;',
    '  cursor: pointer; flex-shrink: 0;',
    '}',
    '.gtb-p-edit:hover { background: var(--_surface-muted); color: var(--_text); }',
    '.gtb-p-list { padding: 8px; display: flex; flex-direction: column; gap: 3px; overflow-y: auto; }',
    '.gtb-p-item {',
    '  appearance: none; width: 100%; border: 1px solid transparent; background: transparent;',
    '  color: var(--_text); text-decoration: none; border-radius: 10px;',
    '  padding: 8px 10px; display: flex; align-items: center; gap: 10px;',
    '  font: inherit; text-align: left; cursor: pointer; transition: background 0.1s ease;',
    '}',
    '.gtb-p-item:hover { background: var(--_surface-hover); border-color: var(--_border); }',
    '.gtb-p-item-ico {',
    '  width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0;',
    '  background: var(--_surface-muted); color: var(--_text-secondary);',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '}',
    '.gtb-p-item-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }',
    '.gtb-p-item-title { font-size: 13px; font-weight: 600; color: var(--_text); }',
    '.gtb-p-item-sub { font-size: 11.5px; color: var(--_text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.gtb-pill {',
    '  font-family: var(--_mono); font-size: 10.5px; font-weight: 700;',
    '  padding: 2px 7px; border-radius: 999px; white-space: nowrap; flex-shrink: 0;',
    '  background: var(--_surface-muted); color: var(--_text-secondary); border: 1px solid var(--_border);',
    '}',
    '.gtb-pill.ok { background: var(--_green-soft); color: var(--_green); border-color: transparent; }',
    '.gtb-pill.warn { background: var(--_amber-soft); color: var(--_amber); border-color: var(--_amber-border); }',
    '.gtb-pill.accent { background: var(--_accent-soft); color: var(--_accent); border-color: var(--_accent-border); }',
    '.gtb-pill.bad { background: var(--_red-soft); color: var(--_red); border-color: var(--_red-border); }',
    '.gtb-p-sublinks {',
    '  display: flex; align-items: center; gap: 6px; padding: 0 10px 6px 50px; flex-wrap: wrap;',
    '}',
    '.gtb-p-chip {',
    '  appearance: none; border: 1px solid var(--_border); background: var(--_surface-muted);',
    '  color: var(--_text-secondary); text-decoration: none; border-radius: 7px;',
    '  min-height: 28px; padding: 4px 9px; font: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;',
    '  display: inline-flex; align-items: center;',
    '}',
    '.gtb-p-chip:hover { color: var(--_accent); border-color: var(--_accent-border); background: var(--_accent-soft); }',
    '.gtb-p-sep { height: 1px; background: var(--_border); margin: 4px 6px; }',
    '.gtb-theme-row {',
    '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
    '  padding: 8px 12px 10px; border-top: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-theme-label { font-size: 12px; font-weight: 600; color: var(--_text-secondary); }',
    '.gtb-theme-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 9px; background: var(--_surface-muted); border: 1px solid var(--_border); }',
    '.gtb-theme-opt {',
    '  appearance: none; border: none; background: transparent; color: var(--_text-secondary);',
    '  font: inherit; font-size: 11.5px; font-weight: 600; min-height: 30px; padding: 4px 10px; border-radius: 7px;',
    '  display: inline-flex; align-items: center; gap: 4px; cursor: pointer;',
    '}',
    '.gtb-theme-opt.active { background: var(--_surface); color: var(--_text); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); }',

    /* Built-in AI Modal (used for Billing quick top-up or programmatic openAssistant) */
    '.gtb-modal-back {',
    '  display: none; position: fixed; inset: 0; z-index: 2147483002;',
    '  background: rgba(10, 12, 18, 0.44); backdrop-filter: blur(3px);',
    '  align-items: center; justify-content: center; padding: 16px;',
    '}',
    '.gtb-modal-back.open { display: flex; }',
    '.gtb-ai-panel {',
    '  width: min(640px, calc(100vw - 24px)); max-height: 82dvh;',
    '  background: var(--_surface); color: var(--_text);',
    '  border: 1px solid var(--_border-strong); border-radius: 16px;',
    '  box-shadow: var(--_shadow); display: flex; flex-direction: column; overflow: hidden;',
    '}',
    '.gtb-ai-head {',
    '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
    '  padding: 13px 16px; border-bottom: 1px solid var(--_border); flex-wrap: wrap;',
    '}',
    '.gtb-ai-head-l { display: flex; align-items: center; gap: 8px; }',
    '.gtb-ai-mark {',
    '  width: 26px; height: 26px; border-radius: 8px;',
    '  background: var(--_accent-soft); border: 1px solid var(--_accent-border); color: var(--_accent);',
    '  display: inline-flex; align-items: center; justify-content: center;',
    '}',
    '.gtb-ai-title { font-size: 15px; font-weight: 700; }',
    '.gtb-ai-head-r { display: flex; align-items: center; gap: 7px; }',
    '.gtb-hdr-btn {',
    '  appearance: none; border: 1px solid var(--_border-strong); background: var(--_surface);',
    '  color: var(--_text-secondary); border-radius: 9px; padding: 5px 11px;',
    '  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: none;',
    '}',
    '.gtb-hdr-btn:hover { background: var(--_surface-muted); color: var(--_text); }',
    '.gtb-hdr-btn.primary { background: var(--_accent); border-color: var(--_accent); color: var(--_on-accent); }',
    '.gtb-hdr-btn.primary:hover { background: var(--_accent-hover); }',
    '.gtb-hdr-btn:disabled { opacity: 0.5; cursor: default; }',
    '.gtb-ai-topup {',
    '  display: none; flex-direction: column; gap: 9px; padding: 11px 16px;',
    '  border-bottom: 1px solid var(--_border); background: var(--_surface-hover);',
    '}',
    '.gtb-ai-topup.open { display: flex; }',
    '.gtb-tu-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
    '.gtb-tu-title { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--_text-secondary); }',
    '.gtb-tu-presets { display: flex; flex-wrap: wrap; gap: 6px; }',
    '.gtb-tu-preset {',
    '  appearance: none; border: 1px solid var(--_border-strong); background: var(--_surface);',
    '  color: var(--_text); font: inherit; font-size: 12px; font-weight: 600;',
    '  padding: 5px 10px; border-radius: 8px; cursor: pointer;',
    '}',
    '.gtb-tu-preset:hover:not(:disabled) { background: var(--_accent-soft); border-color: var(--_accent-border); color: var(--_accent); }',
    '.gtb-tu-form { display: flex; align-items: center; gap: 8px; }',
    '.gtb-tu-amt {',
    '  display: flex; align-items: center; gap: 4px; max-width: 180px; flex: 1;',
    '  background: var(--_surface); border: 1px solid var(--_border-strong); border-radius: 8px;',
    '  padding: 0 9px; font-family: var(--_mono); font-size: 12.5px; color: var(--_text-muted);',
    '}',
    '.gtb-tu-amt input { border: none; outline: none; background: transparent; color: var(--_text); font: inherit; width: 100%; padding: 6px 0; }',
    '.gtb-tu-status { font-size: 12px; padding: 7px 10px; border-radius: 8px; background: var(--_surface); border: 1px solid var(--_border); color: var(--_text-secondary); }',
    '.gtb-tu-status.ok { background: var(--_green-soft); color: var(--_green); border-color: transparent; }',
    '.gtb-tu-status.bad { background: var(--_red-soft); color: var(--_red); border-color: var(--_red-border); }',
    '.gtb-tu-status a { color: var(--_accent); font-weight: 600; }',
    '.gtb-ai-body { flex: 1; min-height: 170px; overflow-y: auto; padding: 15px 16px; display: flex; flex-direction: column; gap: 12px; }',
    '.gtb-ai-welcome { display: flex; flex-direction: column; gap: 10px; }',
    '.gtb-ai-welcome p { margin: 0; font-size: 13px; color: var(--_text-secondary); line-height: 1.5; }',
    '.gtb-starters { display: flex; flex-wrap: wrap; gap: 6px; }',
    '.gtb-starter {',
    '  appearance: none; border: 1px solid var(--_border-strong); background: var(--_surface-hover);',
    '  color: var(--_text); font: inherit; font-size: 12px; padding: 6px 10px; border-radius: 10px;',
    '  cursor: pointer; text-align: left;',
    '}',
    '.gtb-starter:hover { border-color: var(--_accent-border); background: var(--_accent-soft); color: var(--_accent); }',
    '.gtb-turn-q {',
    '  align-self: flex-end; max-width: 86%; background: var(--_accent-soft);',
    '  border: 1px solid var(--_accent-border); border-radius: 13px 13px 4px 13px;',
    '  padding: 8px 12px; font-size: 13px; font-weight: 550; line-height: 1.45; overflow-wrap: anywhere;',
    '}',
    '.gtb-turn-a {',
    '  background: var(--_surface-hover); border: 1px solid var(--_border);',
    '  border-radius: 13px 13px 13px 4px; padding: 12px 14px; font-size: 13px;',
    '  line-height: 1.55; overflow-wrap: anywhere;',
    '}',
    '.gtb-turn-a > :first-child { margin-top: 0; }',
    '.gtb-turn-a > :last-child { margin-bottom: 0; }',
    '.gtb-turn-a p { margin: 0 0 8px; }',
    '.gtb-turn-a ul, .gtb-turn-a ol { margin: 0 0 8px; padding-left: 18px; }',
    '.gtb-turn-a code { font-family: var(--_mono); font-size: 11.5px; background: var(--_surface-muted); padding: 1px 4px; border-radius: 4px; }',
    '.gtb-turn-a pre { margin: 6px 0; padding: 9px; border-radius: 8px; background: var(--_surface-muted); overflow-x: auto; }',
    '.gtb-turn-a pre code { background: none; padding: 0; }',
    '.gtb-turn-a a { color: var(--_accent); font-weight: 600; }',
    '.gtb-ai-err { padding: 10px 12px; border-radius: 10px; background: var(--_red-soft); border: 1px solid var(--_red-border); color: var(--_red); font-size: 12.5px; display: flex; flex-direction: column; gap: 7px; }',
    '.gtb-ai-note { padding: 10px 12px; border-radius: 10px; background: var(--_amber-soft); border: 1px solid var(--_amber-border); color: var(--_amber); font-size: 12.5px; line-height: 1.45; }',
    '.gtb-ai-foot { border-top: 1px solid var(--_border); background: var(--_surface-hover); padding: 11px 16px; display: flex; flex-direction: column; gap: 6px; }',
    '.gtb-ai-form { display: flex; gap: 8px; }',
    '.gtb-ai-form input {',
    '  flex: 1; min-width: 0; font: inherit; font-size: 13px; color: var(--_text);',
    '  background: var(--_surface); border: 1px solid var(--_border-strong);',
    '  border-radius: 10px; padding: 8px 11px; outline: none;',
    '}',
    '.gtb-ai-form input:focus { border-color: var(--_accent); box-shadow: 0 0 0 3px var(--_accent-soft); }',
    '.gtb-ai-meta { display: flex; justify-content: space-between; font-size: 11px; color: var(--_text-muted); gap: 8px; }',
    '.gtb-ai-meta a { color: var(--_accent); text-decoration: none; font-weight: 600; }',

    '@media (max-width: 900px) {',
    '  :host(:not([mode="controls"])) .gtb-bar { padding: 4px 10px; }',
    '  :host(:not([mode="controls"])) .gtb-bar.has-center { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 10px; }',
    '  :host(:not([mode="controls"])) .gtb-bar.has-center .gtb-center { grid-column: 1 / -1; order: 3; }',
    '}',
    '@media (pointer: coarse) {',
    '  :host(:not([mode="controls"])) .gtb-bar { padding: 3px 10px; }',
    '  :host(:not([mode="controls"])) .gtb-trinity { gap: 6px; }',
    '  :host(:not([mode="controls"])) .gtb-btn { min-height: 32px; }',
    '  :host(:not([mode="controls"])) .gtb-matrix-btn { width: 32px; height: 32px; }',
    '  :host(:not([mode="controls"])) .gtb-profile-btn { width: 30px; height: 30px; min-height: 30px; }',
    '  :host(:not([mode="controls"])) .gtb-btn::after { content: ""; position: absolute; inset: -3px; }',
    '  :host(:not([mode="controls"])) .gtb-brand::after { content: ""; position: absolute; inset: -4px; }',
    '  .gtb-m-pin, .gtb-m-more { opacity: 0.78; width: 26px; height: 26px; border-color: var(--_border); }',
    '  .gtb-m-pin.is-pinned { opacity: 1; }',
    '  .gtb-p-chip, .gtb-m-foot-btn, .gtb-theme-opt { min-height: 36px; }',
    '}',
    '@media (max-width: 640px) {',
    '  :host(:not([mode="controls"])) .gtb-bar {',
    '    min-height: var(--gtb-height-mobile, 39px);',
    '    padding: 3px max(8px, env(safe-area-inset-right)) 3px max(8px, env(safe-area-inset-left));',
    '    gap: 8px;',
    '  }',
    '  .gtb-brand { gap: 6px; padding: 2px 4px 2px 2px; }',
    '  .gtb-brand-ico { width: 20px; height: 20px; border-radius: 5px; }',
    '  .gtb-app-name { font-size: 13px; }',
    '  .gtb-ship-sub { display: none; }',
    '  :host(:not([mode="controls"])) .gtb-trinity { gap: 6px; }',
    '  :host(:not([mode="controls"])) .gtb-matrix-btn { width: 32px; height: 32px; }',
    '  :host(:not([mode="controls"])) .gtb-profile-btn { width: 30px; height: 30px; }',
    '  :host(:not([mode="controls"])) .gtb-btn::after { content: ""; position: absolute; inset: -3px; }',
    '  :host(:not([mode="controls"])) .gtb-brand::after { content: ""; position: absolute; inset: -4px; }',
    '}'
  ].join('\n');

  function buildTemplateHtml() {
    return (
      '<style>' + SHADOW_CSS + '</style>' +
      '<style id="gtb-host-theme"></style>' +
      '<div id="gtb-bar" class="gtb-bar" part="bar">' +
        '<div class="gtb-left" part="left">' +
          '<slot name="left">' +
            '<a id="gtb-brand-link" class="gtb-brand" href="/apps/grubbery" title="Home">' +
              '<span class="gtb-brand-ico"><img id="gtb-brand-img" src="/apps/grubbery/icon.svg" alt=""></span>' +
              '<span class="gtb-brand-text">' +
                '<span id="gtb-app-name" class="gtb-app-name">Grubbery</span>' +
                '<span id="gtb-ship-sub" class="gtb-ship-sub"></span>' +
              '</span>' +
            '</a>' +
          '</slot>' +
        '</div>' +
        '<div class="gtb-center" part="center"><slot id="gtb-center-slot" name="center"></slot></div>' +
        '<div class="gtb-right" part="right">' +
          '<slot name="right-before"></slot>' +
          '<div class="gtb-trinity" part="trinity" role="group" aria-label="Ship navigation">' +
            '<button id="gtb-matrix-btn" class="gtb-btn gtb-matrix-btn" type="button" part="matrix-button" data-trinity="matrix" aria-label="Apps and utilities" aria-haspopup="dialog" aria-controls="gtb-matrix-pop" aria-expanded="false" title="Apps and utilities">' +
              ICO_MATRIX +
            '</button>' +
            '<button id="gtb-profile-btn" class="gtb-btn gtb-profile-btn" type="button" part="profile-button" data-trinity="profile" aria-label="Profile and account" aria-haspopup="dialog" aria-controls="gtb-profile-pop" aria-expanded="false" title="Profile and account">' +
              '<span id="gtb-avatar-wrap" class="gtb-avatar-wrap">~</span>' +
              '<span id="gtb-profile-pip" class="gtb-pip" aria-hidden="true"></span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* 3x3 App Matrix Popover */
      '<div id="gtb-matrix-pop" class="gtb-pop" role="dialog" aria-label="Apps and utilities" part="matrix-popover" tabindex="-1">' +
        '<div class="gtb-m-head">' +
          '<div class="gtb-m-search">' +
            ICO_SEARCH +
            '<input id="gtb-matrix-filter" type="text" placeholder="Filter apps & utilities\u2026" autocomplete="off" spellcheck="false" aria-label="Filter apps and utilities">' +
          '</div>' +
        '</div>' +
        '<div id="gtb-matrix-body" class="gtb-m-body"></div>' +
        '<div class="gtb-m-foot">' +
          '<a id="gtb-m-home" class="gtb-m-foot-btn" href="/apps/grubbery">' + ICO_HOME + '<span>Home</span></a>' +
          '<button id="gtb-m-hidden" class="gtb-m-foot-btn" type="button" aria-pressed="false" style="display:none">' + ICO_EYE_OFF + '<span id="gtb-m-hidden-lbl">Hidden</span></button>' +
          '<a id="gtb-m-inbox" class="gtb-m-foot-btn" href="/grubbery/inbox">' + ICO_BELL + '<span>Inbox</span><span id="gtb-m-inbox-cnt" class="gtb-pill accent" style="display:none"></span></a>' +
          '<a id="gtb-m-install" class="gtb-m-foot-btn" href="/apps/grubbery#install">' + ICO_PLUS + '<span>Install</span></a>' +
        '</div>' +
      '</div>' +

      /* Profile / Account Popover */
      '<div id="gtb-profile-pop" class="gtb-pop" role="dialog" aria-label="Profile and account" part="profile-popover" tabindex="-1">' +
        '<div class="gtb-p-head">' +
          '<div id="gtb-p-avatar" class="gtb-p-avatar">~</div>' +
          '<div class="gtb-p-id">' +
            '<div id="gtb-p-nick" class="gtb-p-nick">Your ship</div>' +
            '<button id="gtb-p-ship" class="gtb-p-ship" type="button" title="Copy ship @p"><span id="gtb-p-ship-txt">\u2026</span>' + ICO_COPY + '</button>' +
          '</div>' +
          '<a id="gtb-p-edit" class="gtb-p-edit" href="/grubbery/contacts">Edit</a>' +
        '</div>' +
        '<div class="gtb-p-list">' +
          '<a id="gtb-p-keys" class="gtb-p-item" data-action="keys" href="/apps/grubbery/permits">' +
            '<span class="gtb-p-item-ico">' + ICO_KEY + '</span>' +
            '<span class="gtb-p-item-body"><span class="gtb-p-item-title">Keys &amp; Permissions</span><span class="gtb-p-item-sub">App access, ship keys &amp; MCP tools</span></span>' +
            '<span id="gtb-p-asks-badge" class="gtb-pill warn" style="display:none"></span>' +
          '</a>' +
          '<div class="gtb-p-sublinks">' +
            '<a class="gtb-p-chip" href="/apps/grubbery/permits">Permissions</a>' +
            '<a class="gtb-p-chip" href="/grubbery/tools">MCP Keys</a>' +
            '<a class="gtb-p-chip" href="/apps/armillary">AI Keys</a>' +
          '</div>' +
          '<a id="gtb-p-settings" class="gtb-p-item" data-action="settings" href="/apps/grubbery#settings">' +
            '<span class="gtb-p-item-ico">' + ICO_GEAR + '</span>' +
            '<span class="gtb-p-item-body"><span class="gtb-p-item-title">Settings</span><span class="gtb-p-item-sub">Update window, installed apps &amp; layout</span></span>' +
          '</a>' +
          '<a id="gtb-p-billing" class="gtb-p-item" data-action="billing" href="/apps/armillary">' +
            '<span class="gtb-p-item-ico">' + ICO_CARD + '</span>' +
            '<span class="gtb-p-item-body"><span class="gtb-p-item-title">Billing &amp; Subscriptions</span><span id="gtb-p-billing-sub" class="gtb-p-item-sub">Armillary AI balance &amp; plans</span></span>' +
            '<span id="gtb-p-bal-badge" class="gtb-pill" style="display:none"></span>' +
          '</a>' +
          '<div id="gtb-p-billing-acts" class="gtb-p-sublinks" style="display:none">' +
            '<button id="gtb-p-topup" class="gtb-p-chip" type="button">Quick top up</button>' +
            '<a class="gtb-p-chip" href="/apps/armillary">Manage Armillary</a>' +
          '</div>' +
          '<div class="gtb-p-sep" role="separator"></div>' +
          '<a id="gtb-p-inbox" class="gtb-p-item" data-action="inbox" href="/grubbery/inbox">' +
            '<span class="gtb-p-item-ico">' + ICO_BELL + '</span>' +
            '<span class="gtb-p-item-body"><span class="gtb-p-item-title">Inbox &amp; Notifications</span><span class="gtb-p-item-sub">Alerts and permission requests</span></span>' +
            '<span id="gtb-p-inbox-badge" class="gtb-pill accent" style="display:none"></span>' +
          '</a>' +
        '</div>' +
        '<div class="gtb-theme-row" data-action="theme">' +
          '<span class="gtb-theme-label">Theme</span>' +
          '<div class="gtb-theme-seg" role="group" aria-label="Color theme">' +
            '<button id="gtb-theme-light" class="gtb-theme-opt" type="button" data-theme-choice="light" aria-pressed="false">' + ICO_SUN + '<span>Light</span></button>' +
            '<button id="gtb-theme-dark" class="gtb-theme-opt" type="button" data-theme-choice="dark" aria-pressed="false">' + ICO_MOON + '<span>Dark</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* Standalone AI Modal (used for Billing quick top-up or programmatic openAssistant) */
      '<div id="gtb-ai-back" class="gtb-modal-back">' +
        '<div id="gtb-ai-panel" class="gtb-ai-panel" role="dialog" aria-modal="true" aria-labelledby="gtb-ai-title" tabindex="-1">' +
          '<div class="gtb-ai-head">' +
            '<div class="gtb-ai-head-l">' +
              '<span class="gtb-ai-mark">' + ICO_SPARKLE + '</span>' +
              '<span id="gtb-ai-title" class="gtb-ai-title">Ask AI</span>' +
            '</div>' +
            '<div class="gtb-ai-head-r">' +
              '<a id="gtb-ai-full" class="gtb-hdr-btn" href="/apps/grubbery/ask" target="_blank" rel="noopener" title="Open full-page chat">Full page &nearr;</a>' +
              '<a id="gtb-ai-bal" class="gtb-pill" href="/apps/armillary" target="_blank" rel="noopener" style="display:none"></a>' +
              '<button id="gtb-ai-topup-btn" class="gtb-hdr-btn" type="button" style="display:none">Top up</button>' +
              '<button id="gtb-ai-close" class="gtb-hdr-btn" type="button">Close</button>' +
            '</div>' +
          '</div>' +
          '<div id="gtb-ai-topup" class="gtb-ai-topup">' +
            '<div class="gtb-tu-head">' +
              '<span class="gtb-tu-title">Quick top up</span>' +
              '<div class="gtb-theme-seg" role="radiogroup" aria-label="Payment method">' +
                '<button id="gtb-rail-stripe" class="gtb-theme-opt active" type="button" data-rail="stripe">Card</button>' +
                '<button id="gtb-rail-btc" class="gtb-theme-opt" type="button" data-rail="btcpay">Bitcoin</button>' +
              '</div>' +
            '</div>' +
            '<div id="gtb-tu-presets" class="gtb-tu-presets"></div>' +
            '<form id="gtb-tu-form" class="gtb-tu-form">' +
              '<label class="gtb-tu-amt"><span>$</span><input id="gtb-tu-input" type="text" inputmode="decimal" placeholder="Other amount" autocomplete="off" aria-label="Top up amount in US dollars"></label>' +
              '<button id="gtb-tu-go" class="gtb-hdr-btn primary" type="submit">Pay</button>' +
            '</form>' +
            '<div id="gtb-tu-status" class="gtb-tu-status" role="status" aria-live="polite" style="display:none"></div>' +
          '</div>' +
          '<div id="gtb-ai-body" class="gtb-ai-body" aria-live="polite"></div>' +
          '<div class="gtb-ai-foot">' +
            '<form id="gtb-ai-form" class="gtb-ai-form">' +
              '<input id="gtb-ai-input" type="text" placeholder="Ask AI anything about your ship\u2026" autocomplete="off" maxlength="2000" aria-label="Ask AI">' +
              '<button id="gtb-ai-send" class="gtb-hdr-btn primary" type="submit">Ask</button>' +
            '</form>' +
            '<div id="gtb-ai-meta" class="gtb-ai-meta"><span>Powered by Armillary</span><a href="/apps/armillary" target="_blank" rel="noopener">Manage in Armillary</a></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function defineElements() {
    if (typeof global.HTMLElement !== 'function' || !global.customElements) return null;

    var tpl = null;
    function getTemplate() {
      if (!tpl && global.document && global.document.createElement) {
        tpl = global.document.createElement('template');
        tpl.innerHTML = buildTemplateHtml();
      }
      return tpl;
    }

    class GrubberyTopbar extends global.HTMLElement {
      static get observedAttributes() {
        return ['app', 'app-icon', 'home-href', 'active-href', 'mode', 'theme', 'no-host-theme', 'allow-manage'];
      }

      constructor() {
        super();
        this._openPanel = null; // 'matrix' | 'profile' | 'ai' | null
        this._matrixFilter = '';
        this._matrixShowHidden = false;
        this._state = {
          ship: '',
          profile: { avatar: '', color: '', nickname: '' },
          tiles: [],
          prefs: {},
          pendingAsks: {},
          pendingCount: 0,
          unreadInbox: 0,
          helperStatus: {
            ready: false, configured: false, funded: false, free: false,
            balance_micro: 0, balance_text: '', mode: 'none', vendor: '', model: ''
          }
        };
        this._aiTurns = [];
        this._aiBusy = false;
        this._aiSeq = 0;
        this._aiLastModel = '';
        this._aiBodySig = '';
        this._matrixSig = '';
        this._refreshSeq = 0;
        this._topupOpen = false;
        this._topupRail = 'stripe';
        this._topupBusy = false;
        this._topupPlans = null;
        this._topupPlansLoading = false;
        this._topupSeq = 0;
        this._pendingTopupTab = null;
        this._timers = [];
        this._themeObs = null;
        this._copyTimer = null;
        this._hostThemeSig = '';
        this._themeMq = null;
        this._onMqChange = null;
        this._onLatTheme = null;
        this._onCenterSlot = null;

        this.attachShadow({ mode: 'open', delegatesFocus: true });
        var template = getTemplate();
        if (template && template.content) {
          this.shadowRoot.appendChild(template.content.cloneNode(true));
        } else {
          this.shadowRoot.innerHTML = buildTemplateHtml();
        }
        this._bindEvents();
      }

      connectedCallback() {
        this._syncAttrs();
        this._syncSlots();
        this._syncThemeFromDoc();
        this._renderAll();

        var doc = global.document;
        var centerSlot = this.$('gtb-center-slot');
        if (centerSlot && centerSlot.addEventListener) {
          this._onCenterSlot = () => this._syncSlots();
          centerSlot.addEventListener('slotchange', this._onCenterSlot);
        }
        this._onDocPointerDown = (e) => {
          if (!this._openPanel || this._openPanel === 'ai') return;
          var path = typeof e.composedPath === 'function' ? e.composedPath() : null;
          if (path ? path.indexOf(this) >= 0 : (this.contains && this.contains(e.target))) return;
          this.closePanels(false);
        };
        this._onDocKeyDown = (e) => {
          if (e.key === 'Escape' && this._openPanel) {
            e.preventDefault();
            this.closePanels(true);
            return;
          }
          if (e.key === 'Tab' && this._openPanel === 'ai') {
            var panel = this.$('gtb-ai-panel');
            if (!panel || !panel.querySelectorAll) return;
            var all = Array.prototype.slice.call(panel.querySelectorAll('button, a[href], input, textarea, select, [tabindex]'));
            var focusables = all.filter(function(el) {
              if (!el || el.disabled || el.hidden) return false;
              if (el.getAttribute && el.getAttribute('tabindex') === '-1') return false;
              if (el.style && el.style.display === 'none') return false;
              var cur = el;
              while (cur && cur !== panel) {
                if (cur.style && cur.style.display === 'none') return false;
                cur = cur.parentNode;
              }
              return true;
            });
            if (!focusables.length) return;
            var first = focusables[0];
            var last = focusables[focusables.length - 1];
            var active = this.shadowRoot && this.shadowRoot.activeElement;
            if (e.shiftKey) {
              if (active === first || focusables.indexOf(active) < 0) {
                e.preventDefault();
                if (last.focus) last.focus();
              }
            } else if (active === last || focusables.indexOf(active) < 0) {
              e.preventDefault();
              if (first.focus) first.focus();
            }
          }
        };
        this._onWinResize = () => {
          if (this._openPanel === 'matrix' || this._openPanel === 'profile') {
            this._positionPopover(this._openPanel);
          }
        };
        this._onThemeSync = (e) => {
          if (this.getAttribute('theme')) return;
          var t = (e && e.detail && e.detail.theme) || getStoredTheme();
          this._applyShadowTheme(t);
        };
        this._onVisibility = () => {
          if (doc && !doc.hidden && !this.hasAttribute('no-auto-fetch')) {
            this.refresh();
          }
        };
        if (doc && doc.addEventListener) {
          doc.addEventListener('pointerdown', this._onDocPointerDown);
          doc.addEventListener('keydown', this._onDocKeyDown);
          doc.addEventListener('scroll', this._onWinResize, true);
          doc.addEventListener('visibilitychange', this._onVisibility);
        }
        this._onLatTheme = () => this._syncHostTheme();
        if (global.addEventListener) {
          global.addEventListener('resize', this._onWinResize);
          global.addEventListener('grubbery-theme-sync', this._onThemeSync);
          global.addEventListener('lattheme', this._onLatTheme);
        }
        if (global.visualViewport && global.visualViewport.addEventListener) {
          global.visualViewport.addEventListener('resize', this._onWinResize);
        }
        if (typeof global.matchMedia === 'function') {
          try {
            var mq = global.matchMedia('(prefers-color-scheme: dark)');
            if (mq && mq.addEventListener) {
              this._themeMq = mq;
              this._onMqChange = () => this._syncThemeFromDoc();
              mq.addEventListener('change', this._onMqChange);
            }
          } catch (e) {}
        }
        if (typeof global.MutationObserver === 'function' && doc && doc.documentElement) {
          this._themeObs = new global.MutationObserver((muts) => {
            var docThemeChanged = !Array.isArray(muts) || muts.some(function(m) {
              return m && m.attributeName === 'data-theme';
            });
            if (docThemeChanged) this._syncThemeFromDoc();
            else this._syncHostTheme();
          });
          this._themeObs.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
        }

        if (!this.hasAttribute('no-auto-fetch')) {
          this.refresh();
        }
      }

      disconnectedCallback() {
        var doc = global.document;
        var centerSlot = this.$('gtb-center-slot');
        if (centerSlot && centerSlot.removeEventListener && this._onCenterSlot) {
          centerSlot.removeEventListener('slotchange', this._onCenterSlot);
        }
        this._onCenterSlot = null;
        if (doc && doc.removeEventListener) {
          doc.removeEventListener('pointerdown', this._onDocPointerDown);
          doc.removeEventListener('keydown', this._onDocKeyDown);
          doc.removeEventListener('scroll', this._onWinResize, true);
          doc.removeEventListener('visibilitychange', this._onVisibility);
        }
        if (global.removeEventListener) {
          global.removeEventListener('resize', this._onWinResize);
          global.removeEventListener('grubbery-theme-sync', this._onThemeSync);
          if (this._onLatTheme) global.removeEventListener('lattheme', this._onLatTheme);
        }
        this._onLatTheme = null;
        if (this._themeMq && this._onMqChange && this._themeMq.removeEventListener) {
          try { this._themeMq.removeEventListener('change', this._onMqChange); } catch (e) {}
        }
        this._themeMq = null;
        this._onMqChange = null;
        if (global.visualViewport && global.visualViewport.removeEventListener) {
          global.visualViewport.removeEventListener('resize', this._onWinResize);
        }
        if (this._themeObs) {
          this._themeObs.disconnect();
          this._themeObs = null;
        }
        this._stopAiStream();
        this._clearTimers();
      }

      _stopAiStream() {
        this._aiSeq++;
        this._aiBusy = false;
        if (this._aiAbort) {
          try { this._aiAbort.abort(); } catch (e) {}
          this._aiAbort = null;
        }
        if (this._aiReader) {
          try { this._aiReader.cancel(); } catch (e) {}
          this._aiReader = null;
        }
        var last = this._aiTurns.length ? this._aiTurns[this._aiTurns.length - 1] : null;
        if (last && last.role === 'assistant' && last.streaming) {
          last.streaming = false;
          if (last.content) {
            last.stopped = true;
          } else {
            this._aiTurns.pop();
            var prev = this._aiTurns.length ? this._aiTurns[this._aiTurns.length - 1] : null;
            if (prev && prev.role === 'user') this._aiTurns.pop();
          }
          this._aiBodySig = '';
        }
      }

      attributeChangedCallback(name) {
        if (name === 'theme' || name === 'mode' || name === 'no-host-theme') this._syncThemeFromDoc();
        this._syncAttrs();
        if (name === 'active-href' || name === 'allow-manage') this._renderMatrix();
      }

      _syncSlots() {
        var bar = this.$('gtb-bar');
        var slot = this.$('gtb-center-slot');
        if (!bar) return;
        var hasCenter = false;
        if (slot && typeof slot.assignedNodes === 'function') {
          var nodes = slot.assignedNodes({ flatten: true }) || [];
          for (var i = 0; i < nodes.length; i++) {
            var n = nodes[i];
            if (!n) continue;
            if (n.nodeType === 1) { hasCenter = true; break; }
            if (n.nodeType === 3 && String(n.textContent || '').trim()) { hasCenter = true; break; }
          }
        }
        bar.classList.toggle('has-center', hasCenter);
      }

      _applyHostThemeStyle(tokens) {
        var styleEl = this.$('gtb-host-theme');
        if (!styleEl) return;
        if (!tokens) {
          styleEl.textContent = '';
          return;
        }
        var decls = [];
        for (var i = 0; i < HOST_THEME_KEYS.length; i++) {
          var key = HOST_THEME_KEYS[i];
          if (tokens[key]) decls.push(key + ':' + tokens[key]);
        }
        styleEl.textContent = decls.length ? (':host{' + decls.join(';') + '}') : '';
      }

      _clearHostTheme() {
        if (!this._hostThemeSig) return;
        this._applyHostThemeStyle(null);
        this._hostThemeSig = '';
      }

      _syncHostTheme() {
        if (this.getAttribute('mode') === 'controls' || this.hasAttribute('no-host-theme')) {
          this._clearHostTheme();
          return;
        }
        var doc = global.document;
        var rootEl = doc && doc.documentElement;
        if (!rootEl || typeof global.getComputedStyle !== 'function') {
          this._clearHostTheme();
          return;
        }
        // Read inherited CSS variables from `this` so variables scoped to body
        // or an ancestor wrapper are picked up, falling back to rootEl.
        var hostCs = null;
        try { hostCs = global.getComputedStyle(this); } catch (e) { hostCs = null; }
        var rootCs = null;
        try { rootCs = global.getComputedStyle(rootEl); } catch (e) { rootCs = null; }
        var getVar = function(name) {
          var v = '';
          if (hostCs && typeof hostCs.getPropertyValue === 'function') {
            try { v = String(hostCs.getPropertyValue(name) || '').trim(); } catch (e) {}
          }
          if (!v && rootCs && typeof rootCs.getPropertyValue === 'function') {
            try { v = String(rootCs.getPropertyValue(name) || '').trim(); } catch (e) {}
          }
          return v;
        };

        var bg = getVar('--bg');
        var bgParsed = parseCssColor(bg);
        var text = getVar('--text');
        var textParsed = parseCssColor(text);
        var font = getVar('--font');
        var bodyCs = null;
        if ((!bgParsed || bgParsed.a < 0.5 || !textParsed || textParsed.a < 0.5 || !font) && doc.body) {
          try { bodyCs = global.getComputedStyle(doc.body); } catch (e) { bodyCs = null; }
        }
        if (!bgParsed || bgParsed.a < 0.5) {
          var bbg = bodyCs && bodyCs.backgroundColor ? parseCssColor(bodyCs.backgroundColor) : null;
          if (bbg && bbg.a >= 0.5) {
            bg = String(bodyCs.backgroundColor).trim();
            bgParsed = bbg;
          }
        }
        if (!bgParsed || bgParsed.a < 0.5) {
          var rbg = rootCs && rootCs.backgroundColor ? parseCssColor(rootCs.backgroundColor) : null;
          if (rbg && rbg.a >= 0.5) {
            bg = String(rootCs.backgroundColor).trim();
          }
        }
        if ((!textParsed || textParsed.a < 0.5) && bodyCs && bodyCs.color) {
          text = String(bodyCs.color).trim();
        }
        if (!font && bodyCs && bodyCs.fontFamily && !isGenericDefaultFont(bodyCs.fontFamily)) {
          font = String(bodyCs.fontFamily).trim();
        }

        var palette = {
          bg: bg,
          text: text,
          muted: getVar('--muted') || getVar('--text-muted'),
          border: getVar('--border-strong') || getVar('--border'),
          borderSoft: getVar('--border-soft') || getVar('--border'),
          accent: getVar('--accent'),
          green: getVar('--green'),
          accentHover: getVar('--accent-deep') || getVar('--accent-hover') || getVar('--green-deep'),
          onAccent: getVar('--on-accent'),
          err: getVar('--err') || getVar('--error') || getVar('--red'),
          font: font
        };
        var dark = this.getAttribute('data-gtb-theme') === 'dark';
        var tokens = deriveHostThemeTokens(palette, dark);
        if (!tokens) {
          this._clearHostTheme();
          return;
        }
        var sig = JSON.stringify(tokens);
        if (sig === this._hostThemeSig) return;
        this._applyHostThemeStyle(tokens);
        this._hostThemeSig = sig;
      }

      $(id) {
        return this.shadowRoot ? this.shadowRoot.getElementById(id) : null;
      }

      _stopTopupTimers() {
        this._topupSeq++;
        this._topupBusy = false;
        if (this._pendingTopupTab && !this._pendingTopupTab.closed) {
          try { this._pendingTopupTab.close(); } catch (e) {}
        }
        this._pendingTopupTab = null;
        while (this._timers.length) {
          var id = this._timers.pop();
          if (typeof global.clearTimeout === 'function') global.clearTimeout(id);
          if (typeof global.clearInterval === 'function') global.clearInterval(id);
        }
      }

      _clearTimers() {
        this._stopTopupTimers();
        if (this._copyTimer && typeof global.clearTimeout === 'function') {
          global.clearTimeout(this._copyTimer);
          this._copyTimer = null;
        }
      }

      _emit(name, detail, cancelable) {
        if (typeof global.CustomEvent !== 'function') return true;
        var ev = new global.CustomEvent(name, {
          bubbles: true,
          composed: true,
          cancelable: !!cancelable,
          detail: detail || {}
        });
        return this.dispatchEvent(ev);
      }

      _syncAttrs() {
        var homeHref = this.getAttribute('home-href') || '/apps/grubbery';
        if (!safeUrl(homeHref)) homeHref = '/apps/grubbery';
        var baseHome = homeHref.replace(/#.*$/, '');
        var brandLink = this.$('gtb-brand-link');
        if (brandLink) brandLink.href = homeHref;
        var mHome = this.$('gtb-m-home');
        if (mHome) mHome.href = homeHref;
        var mInstall = this.$('gtb-m-install');
        if (mInstall) mInstall.href = baseHome + '#install';
        var pSettings = this.$('gtb-p-settings');
        if (pSettings) pSettings.href = baseHome + '#settings';
        var appName = this.$('gtb-app-name');
        if (appName) appName.textContent = this.getAttribute('app') || 'Grubbery';
        var iconUrl = this.getAttribute('app-icon') || '/apps/grubbery/icon.svg';
        var brandImg = this.$('gtb-brand-img');
        if (brandImg && safeUrl(iconUrl)) brandImg.src = iconUrl;
      }

      _syncThemeFromDoc() {
        var explicit = this.getAttribute('theme');
        if (explicit === 'dark' || explicit === 'light') {
          this._applyShadowTheme(explicit);
          return;
        }
        var doc = global.document;
        var docAttr = doc && doc.documentElement && doc.documentElement.getAttribute('data-theme');
        if (docAttr === 'dark' || docAttr === 'light') {
          this._applyShadowTheme(docAttr);
          return;
        }
        var saved = '';
        try {
          if (global.localStorage) saved = global.localStorage.getItem('grubbery-theme') || '';
        } catch (e) {}
        if (saved === 'dark' || saved === 'light') {
          this._applyShadowTheme(saved);
          return;
        }
        var prefTheme = this._state && this._state.prefs && this._state.prefs.theme;
        if (prefTheme === 'dark' || prefTheme === 'light') {
          this._applyShadowTheme(prefTheme);
          return;
        }
        var theme = 'light';
        if (this.getAttribute('mode') !== 'controls' && !this.hasAttribute('no-host-theme')) {
          try {
            if (typeof global.matchMedia === 'function' && global.matchMedia('(prefers-color-scheme: dark)').matches) {
              theme = 'dark';
            }
          } catch (e) {}
        }
        this._applyShadowTheme(theme);
      }

      _applyShadowTheme(theme) {
        var dark = theme === 'dark';
        this.setAttribute('data-gtb-theme', dark ? 'dark' : 'light');
        var lBtn = this.$('gtb-theme-light');
        var dBtn = this.$('gtb-theme-dark');
        if (lBtn) {
          lBtn.classList.toggle('active', !dark);
          lBtn.setAttribute('aria-pressed', dark ? 'false' : 'true');
        }
        if (dBtn) {
          dBtn.classList.toggle('active', dark);
          dBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
        }
        this._syncHostTheme();
      }

      setTheme(theme, persist) {
        var syncDoc = !this.hasAttribute('no-document-theme');
        var next = applyDocumentTheme(theme, persist !== false, syncDoc);
        this._applyShadowTheme(next);
        this._emit('trinity-theme-change', { theme: next }, false);
        this._syncHostTheme();
        return next;
      }

      toggleTheme() {
        var isDark = this.getAttribute('data-gtb-theme') === 'dark';
        return this.setTheme(isDark ? 'light' : 'dark', true);
      }

      setData(patch) {
        if (!patch || typeof patch !== 'object') return;
        if (typeof patch.ship === 'string') this._state.ship = patch.ship;
        if (patch.profile && typeof patch.profile === 'object') {
          this._state.profile = Object.assign({}, this._state.profile, patch.profile);
        }
        if (Array.isArray(patch.tiles)) {
          this._state.tiles = patch.tiles;
          this._unhideOpSeq = (this._unhideOpSeq || 0) + 1;
          this._unhideTileSeq = Object.create(null);
        }
        if (patch.prefs && typeof patch.prefs === 'object') {
          this._state.prefs = patch.prefs;
          if (Array.isArray(patch.prefs.pinned)) {
            this._pinOpSeq = (this._pinOpSeq || 0) + 1;
            this._confirmedPinned = cleanNames(patch.prefs.pinned);
            this._confirmedPinSeq = this._pinOpSeq;
          }
          if (!this.getAttribute('theme') && (patch.prefs.theme === 'dark' || patch.prefs.theme === 'light')) {
            this._applyShadowTheme(patch.prefs.theme);
          }
        }
        if (patch.pendingAsks && typeof patch.pendingAsks === 'object') {
          this._state.pendingAsks = patch.pendingAsks;
          this._state.pendingCount = Object.keys(patch.pendingAsks).length;
        }
        if (typeof patch.pendingCount === 'number') this._state.pendingCount = patch.pendingCount;
        if (typeof patch.unreadInbox === 'number') this._state.unreadInbox = patch.unreadInbox;
        if (patch.helperStatus && typeof patch.helperStatus === 'object') {
          this._state.helperStatus = Object.assign({}, this._state.helperStatus, patch.helperStatus);
        }
        this._renderAll();
      }

      refresh() {
        if (typeof global.fetch !== 'function') return Promise.resolve();
        var self = this;
        var reqSeq = ++this._refreshSeq;
        // Seed App Drawer immediately from Home's localStorage snapshot while live tiles.json loads
        if (!this._state.tiles.length && typeof global.localStorage !== 'undefined' && global.localStorage) {
          try {
            var rawSnap = global.localStorage.getItem('grubbery-home-cache-v1');
            if (rawSnap) {
              var snap = JSON.parse(rawSnap);
              if (snap && snap.v === 1 && typeof snap.ts === 'number' && isFinite(snap.ts) &&
                  snap.ts <= Date.now() + 60000 &&
                  Date.now() - snap.ts < 7 * 24 * 60 * 60 * 1000 &&
                  Array.isArray(snap.tiles) && snap.tiles.length) {
                var cleanTiles = snap.tiles.filter(function(t) {
                  return t && typeof t === 'object' && typeof t.name === 'string' && t.name;
                });
                if (cleanTiles.length) {
                  // Seed only tiles (not stale prefs) so _confirmedPinned stays grounded in live launcher.json
                  this.setData({ tiles: cleanTiles });
                }
              }
            }
          } catch (e) {}
        }
        var fJson = function(url, fallback) {
          return global.fetch(url)
            .then(function(r) { return r && r.ok ? r.json() : fallback; })
            .catch(function() { return fallback; });
        };
        var readProfile = function() {
          return fJson('/grubbery/contacts/api/facets', null).then(function(facets) {
            var pub = (facets && typeof facets === 'object' && facets['/public']) || {};
            var hasAvatar = !!(profileField(pub, 'avatar') || profileField(pub, 'image') || profileField(pub, 'picture'));
            if (hasAvatar) return { facets: facets, cself: null };
            return fJson('/~/scry/contacts/v1/self.json', null).then(function(cself) {
              return { facets: facets, cself: cself };
            });
          });
        };
        return Promise.all([
          fJson('/apps/grubbery/profile.json', null),
          readProfile(),
          fJson('/grubbery/tiles/tiles.json', null),
          fJson('/apps/grubbery/launcher.json', null),
          fJson('/apps/grubbery/helper/status', null),
          fJson('/apps/grubbery/asks.json', null),
          fJson('/apps/grubbery/approved.json', null),
          fJson('/grubbery/ball/apps/shell/notifications/inbox.inbox?blot=/json', null)
        ]).then(function(res) {
          if (reqSeq !== self._refreshSeq) return;
          var prof = res[0];
          var facets = res[1] ? res[1].facets : null;
          var cself = res[1] ? res[1].cself : null;
          var tiles = res[2], prefs = res[3], hstat = res[4];
          var asks = res[5], approved = res[6], inbox = res[7];
          var patch = {};
          if (prof && typeof prof.ship === 'string') patch.ship = prof.ship;
          var pub = (facets && typeof facets === 'object' && facets['/public']) || {};
          var cs = (cself && typeof cself === 'object') ? cself : {};
          var avatar = profileField(pub, 'avatar') || profileField(pub, 'image') ||
            profileField(pub, 'picture') || profileField(cs, 'avatar');
          var color = profileField(pub, 'color') || profileField(cs, 'color');
          var nickname = profileField(pub, 'nickname') || profileField(cs, 'nickname');
          if (facets !== null || cself !== null) {
            patch.profile = { avatar: avatar, color: color, nickname: nickname };
          }
          if (Array.isArray(tiles)) patch.tiles = tiles;
          if (prefs && typeof prefs === 'object') {
            patch.prefs = prefs;
            if (!self.getAttribute('theme') && (prefs.theme === 'dark' || prefs.theme === 'light')) {
              applyDocumentTheme(prefs.theme, false, !self.hasAttribute('no-document-theme'));
            }
          }
          if (hstat && typeof hstat === 'object') patch.helperStatus = hstat;
          var pendAskList = [];
          if (Array.isArray(asks)) {
            var ps = global.grubberyPermitSummary;
            var appMap = (approved && typeof approved === 'object') ? approved : {};
            var pend = {};
            asks.forEach(function(a) {
              if (!a || !a.app) return;
              var isPend = ps && typeof ps.isAskPending === 'function'
                ? ps.isAskPending(a, appMap[a.app])
                : !appMap[a.app];
              if (isPend) {
                pend[a.app] = true;
                var appLabel = (ps && typeof ps.displayAppName === 'function')
                  ? ps.displayAppName(a.app)
                  : String(a.app || '').split('/').filter(Boolean).pop() || '';
                pendAskList.push({ ask: true, askData: a, app: appLabel });
              }
            });
            patch.pendingAsks = pend;
            patch.pendingCount = Object.keys(pend).length;
          }
          if (Array.isArray(inbox)) {
            var rawUnread = inbox.filter(function(n) { return n && n.mack == null; });
            var iu = global.grubberyInboxUtil;
            if (iu && typeof iu.dedupeDashboardUnread === 'function') {
              patch.unreadInbox = iu.dedupeDashboardUnread(rawUnread, pendAskList, global.grubberyPermitSummary).length;
            } else if (pendAskList.length > 0) {
              patch.unreadInbox = rawUnread.filter(function(n) {
                var appLow = String(n.app || '').trim().toLowerCase();
                var f = String(n.from || '');
                var fromShell = /^\/apps\/shell(?:\.shell)?(?:\/|$)/.test(f) && !/^\/apps\/shell(?:\.shell)?\/desks(?:\/|$)/.test(f);
                return !(appLow === 'permissions' && fromShell);
              }).length;
            } else {
              patch.unreadInbox = rawUnread.length;
            }
          }
          self.setData(patch);
        }).catch(function() {});
      }

      _bindEvents() {
        var self = this;
        var matBtn = this.$('gtb-matrix-btn');
        var profBtn = this.$('gtb-profile-btn');
        if (matBtn) matBtn.addEventListener('click', function() {
          if (self._openPanel === 'matrix') self.closePanels(false);
          else self.openPanel('matrix');
        });
        if (profBtn) profBtn.addEventListener('click', function() {
          if (self._openPanel === 'profile') self.closePanels(false);
          else self.openPanel('profile');
        });

        var filterInp = this.$('gtb-matrix-filter');
        if (filterInp) {
          filterInp.addEventListener('input', function() {
            self._matrixFilter = filterInp.value || '';
            self._renderMatrix();
          });
        }

        var hiddenBtn = this.$('gtb-m-hidden');
        if (hiddenBtn) {
          hiddenBtn.addEventListener('click', function() {
            self._matrixShowHidden = !self._matrixShowHidden;
            self._matrixSig = '';
            self._renderMatrix();
          });
        }

        var shipCopy = this.$('gtb-p-ship');
        if (shipCopy) {
          shipCopy.addEventListener('click', function() { self._copyShip(); });
        }

        var wireCancelable = function(id, eventName, detailFn) {
          var el = self.$(id);
          if (!el) return;
          el.addEventListener('click', function(e) {
            if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
            var detail = detailFn ? detailFn() : {};
            var allowed = self._emit(eventName, detail, true);
            if (!allowed) {
              e.preventDefault();
              self.closePanels(false);
            }
          });
        };
        wireCancelable('gtb-p-edit', 'trinity-profile', function() {
          return { ship: self._state.ship, profile: self._state.profile };
        });
        wireCancelable('gtb-p-settings', 'trinity-settings');
        wireCancelable('gtb-p-inbox', 'trinity-inbox', function() {
          return { unread: self._state.unreadInbox, asks: self._state.pendingCount };
        });
        wireCancelable('gtb-m-inbox', 'trinity-inbox', function() {
          return { unread: self._state.unreadInbox, asks: self._state.pendingCount };
        });
        wireCancelable('gtb-m-install', 'trinity-install');

        var topupChip = this.$('gtb-p-topup');
        if (topupChip) {
          topupChip.addEventListener('click', function() {
            self.openAskJake('', { openTopup: true });
          });
        }

        var lightBtn = this.$('gtb-theme-light');
        var darkBtn = this.$('gtb-theme-dark');
        if (lightBtn) lightBtn.addEventListener('click', function() { self.setTheme('light', true); });
        if (darkBtn) darkBtn.addEventListener('click', function() { self.setTheme('dark', true); });

        /* Standalone AI modal bindings */
        var aiBack = this.$('gtb-ai-back');
        if (aiBack) {
          aiBack.addEventListener('click', function(e) {
            if (e.target === aiBack) self.closePanels(true);
          });
        }
        var aiClose = this.$('gtb-ai-close');
        if (aiClose) aiClose.addEventListener('click', function() { self.closePanels(true); });
        var aiForm = this.$('gtb-ai-form');
        if (aiForm) {
          aiForm.addEventListener('submit', function(e) {
            e.preventDefault();
            var inp = self.$('gtb-ai-input');
            if (!inp || self._aiBusy) return;
            var q = String(inp.value || '').trim();
            if (!q) return;
            inp.value = '';
            self._askJakeSend(q);
          });
        }
        var aiTopupBtn = this.$('gtb-ai-topup-btn');
        if (aiTopupBtn) {
          aiTopupBtn.addEventListener('click', function() { self._toggleTopup(); });
        }
        var railStripe = this.$('gtb-rail-stripe');
        var railBtc = this.$('gtb-rail-btc');
        if (railStripe) railStripe.addEventListener('click', function() { self._setTopupRail('stripe'); });
        if (railBtc) railBtc.addEventListener('click', function() { self._setTopupRail('btcpay'); });
        var tuForm = this.$('gtb-tu-form');
        if (tuForm) {
          tuForm.addEventListener('submit', function(e) {
            e.preventDefault();
            self._submitTopupCustom();
          });
        }
      }

      _positionPopover(which) {
        var pop = this.$(which === 'matrix' ? 'gtb-matrix-pop' : 'gtb-profile-pop');
        var anchor = this.$(which === 'matrix' ? 'gtb-matrix-btn' : 'gtb-profile-btn');
        if (!pop || !anchor || !anchor.getBoundingClientRect) return;
        var r = anchor.getBoundingClientRect();
        var vp = global.visualViewport;
        var vw = (vp && vp.width) || global.innerWidth || 1024;
        var vh = (vp && vp.height) || global.innerHeight || 768;
        var pad = 10;
        var maxW = which === 'matrix' ? 344 : 320;
        var popW = Math.min(maxW, Math.max(200, Math.floor(vw - pad * 2)));
        var left = Math.round(r.right - popW);
        if (left + popW + pad > vw) left = Math.round(vw - pad - popW);
        if (left < pad) left = pad;
        var top = Math.max(pad, Math.round(r.bottom + 8));
        var maxH = Math.max(180, Math.min(560, Math.round(vh - top - pad)));
        pop.style.width = popW + 'px';
        pop.style.left = left + 'px';
        pop.style.right = 'auto';
        pop.style.top = top + 'px';
        pop.style.maxHeight = maxH + 'px';
      }

      _isCoarsePointer() {
        try {
          return !!(typeof global.matchMedia === 'function' && global.matchMedia('(pointer: coarse)').matches);
        } catch (e) { return false; }
      }

      openPanel(which) {
        if (which !== 'matrix' && which !== 'profile' && which !== 'ai') return;
        this._openPanel = which;
        var mPop = this.$('gtb-matrix-pop');
        var pPop = this.$('gtb-profile-pop');
        var aBack = this.$('gtb-ai-back');
        var mBtn = this.$('gtb-matrix-btn');
        var pBtn = this.$('gtb-profile-btn');
        if (mPop) mPop.classList.toggle('open', which === 'matrix');
        if (pPop) pPop.classList.toggle('open', which === 'profile');
        if (aBack) aBack.classList.toggle('open', which === 'ai');
        if (mBtn) mBtn.setAttribute('aria-expanded', which === 'matrix' ? 'true' : 'false');
        if (pBtn) pBtn.setAttribute('aria-expanded', which === 'profile' ? 'true' : 'false');

        if (which === 'matrix') {
          this._renderMatrix();
          this._positionPopover('matrix');
          var f = this.$('gtb-matrix-filter');
          if (!this._isCoarsePointer() && f && f.focus) f.focus();
          else if (mPop && mPop.focus) mPop.focus();
        } else if (which === 'profile') {
          this._renderProfile();
          this._positionPopover('profile');
          if (pPop && pPop.focus) pPop.focus();
        } else if (which === 'ai') {
          this._renderAiModal();
          var inp = this.$('gtb-ai-input');
          if (inp && !inp.disabled && inp.focus) inp.focus();
          else {
            var panel = this.$('gtb-ai-panel');
            if (panel && panel.focus) panel.focus();
          }
        }
        this._emit('trinity-panel-change', { panel: which }, false);
      }

      closePanels(restoreFocus) {
        var prev = this._openPanel;
        if (!prev) return;
        this._openPanel = null;
        if (prev === 'ai') {
          this._stopAiStream();
          this._topupOpen = false;
          this._stopTopupTimers();
        }
        if (prev === 'matrix') {
          this._matrixShowHidden = false;
        }
        var mPop = this.$('gtb-matrix-pop');
        var pPop = this.$('gtb-profile-pop');
        var aBack = this.$('gtb-ai-back');
        var mBtn = this.$('gtb-matrix-btn');
        var pBtn = this.$('gtb-profile-btn');
        if (mPop) mPop.classList.remove('open');
        if (pPop) pPop.classList.remove('open');
        if (aBack) aBack.classList.remove('open');
        if (mBtn) mBtn.setAttribute('aria-expanded', 'false');
        if (pBtn) pBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus) {
          var btn = prev === 'matrix' ? mBtn : pBtn;
          if (btn && btn.focus) btn.focus();
        }
        this._emit('trinity-panel-change', { panel: null }, false);
      }

      openAssistant(prompt, opts) {
        return this.openAskJake(prompt, opts);
      }

      openAskJake(prompt, opts) {
        var q = String(prompt || '').trim();
        var openTopup = !!(opts && opts.openTopup);
        this.closePanels(false);
        var allowed = this._emit('trinity-ai-open', {
          prompt: q,
          openTopup: openTopup,
          status: Object.assign({}, this._state.helperStatus)
        }, true);
        if (!allowed) return;
        this.openPanel('ai');
        if (openTopup || this._aiNeedsTopup()) {
          this._toggleTopup(true);
          if (q) {
            var inp = this.$('gtb-ai-input');
            if (inp) inp.value = q;
          }
          return;
        }
        if (q) {
          if (this._state.helperStatus && this._state.helperStatus.ready) {
            this._askJakeSend(q);
          } else {
            var inp2 = this.$('gtb-ai-input');
            if (inp2) inp2.value = q;
          }
        }
      }

      _aiNeedsTopup() {
        var st = this._state.helperStatus || {};
        return !!(st.configured && !st.funded && !st.free);
      }

      _copyShip() {
        var ship = this._state.ship;
        if (!ship) return;
        var txt = this.$('gtb-p-ship-txt');
        var flash = (msg) => {
          if (!txt) return;
          txt.textContent = msg;
          if (this._copyTimer && typeof global.clearTimeout === 'function') global.clearTimeout(this._copyTimer);
          if (typeof global.setTimeout === 'function') {
            this._copyTimer = global.setTimeout(() => {
              txt.textContent = this._state.ship || '\u2026';
            }, 1400);
          }
        };
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(ship).then(
            function() { flash('Copied ' + ship); },
            function() { flash('Could not copy'); }
          );
        } else {
          flash('Could not copy');
        }
      }

      _renderAll() {
        this._renderAvatarAndBadges();
        if (this._openPanel === 'matrix') this._renderMatrix();
        if (this._openPanel === 'profile') this._renderProfile();
        if (this._openPanel === 'ai') this._renderAiModal();
      }

      _assistantName() {
        var st = this._state.helperStatus || {};
        var prefs = this._state.prefs || {};
        return cleanAssistantName(prefs['assistant-name'] || st.assistant_name || 'Assistant');
      }

      _assistantTitle() {
        return assistantTitle(this._assistantName());
      }

      _toggleMatrixPin(tile) {
        if (!tile || !tile.name || tile.hidden) return;
        // Guard against wiping pins if launcher.json has not loaded yet
        if (!this._state.prefs || !Array.isArray(this._state.prefs.pinned)) return;
        var prevPinned = cleanNames(this._state.prefs.pinned);
        if (!Array.isArray(this._confirmedPinned)) {
          this._confirmedPinned = prevPinned.slice();
          this._confirmedPinSeq = this._pinOpSeq || 0;
        }
        var opSeq = (this._pinOpSeq = (this._pinOpSeq || 0) + 1);
        var cur = prevPinned;
        var idx = cur.indexOf(tile.name);
        var nextPinned = idx < 0;
        var nextList = nextPinned
          ? cur.concat([tile.name])
          : cur.filter(function(n) { return n !== tile.name; });
        var prevPrefs = this._state.prefs;
        this._state.prefs = Object.assign({}, prevPrefs, { pinned: nextList });
        this._matrixSig = '';
        this._renderMatrix();
        this._focusMatrixPin(tile.name);
        var allowed = this._emit('trinity-pin-toggle', {
          name: tile.name,
          pinned: nextPinned,
          pinnedList: nextList.slice(),
          tile: tile
        }, true);
        if (allowed && typeof global.fetch === 'function') {
          var self = this;
          global.fetch('/grubbery/tiles/launcher', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ pinned: nextList })
          }).then(function(r) {
            if (!r || !r.ok) throw new Error('pin failed');
            if (opSeq >= (self._confirmedPinSeq || 0)) {
              self._confirmedPinned = nextList.slice();
              self._confirmedPinSeq = opSeq;
            }
          }).catch(function() {
            // Each pin POST sends the full list: ignore older failures; if the newest
            // operation fails, restore the last server-confirmed pinned list.
            if (self._pinOpSeq !== opSeq) return;
            var fallback = Array.isArray(self._confirmedPinned) ? self._confirmedPinned.slice() : prevPinned;
            self._state.prefs = Object.assign({}, self._state.prefs || {}, { pinned: fallback });
            self._matrixSig = '';
            self._renderMatrix();
          });
        }
      }

      _focusMatrixPin(name) {
        var body = this.$('gtb-matrix-body');
        if (!body || !body.querySelectorAll) return;
        var btns = body.querySelectorAll('.gtb-m-pin');
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].dataset && btns[i].dataset.pinTile === name) {
            if (btns[i].focus) btns[i].focus();
            return;
          }
        }
      }

      _unhideMatrixTile(tile) {
        if (!tile || !tile.name) return;
        var opSeq = (this._unhideOpSeq = (this._unhideOpSeq || 0) + 1);
        if (!this._unhideTileSeq) this._unhideTileSeq = Object.create(null);
        this._unhideTileSeq[tile.name] = opSeq;
        var prevTiles = Array.isArray(this._state.tiles) ? this._state.tiles.slice() : [];
        var prevShowHidden = this._matrixShowHidden;
        this._state.tiles = prevTiles.map(function(t) {
          if (t && t.name === tile.name) return Object.assign({}, t, { hidden: false });
          return t;
        });
        var stillHidden = this._state.tiles.some(function(t) { return t && t.hidden; });
        if (!stillHidden) this._matrixShowHidden = false;
        this._matrixSig = '';
        this._renderMatrix();
        var body = this.$('gtb-matrix-body');
        var nextUnhide = body && body.querySelector ? body.querySelector('.gtb-m-unhide') : null;
        if (nextUnhide && nextUnhide.focus) nextUnhide.focus();
        else {
          var filterInp = this.$('gtb-matrix-filter');
          if (filterInp && filterInp.focus) filterInp.focus();
        }
        var allowed = this._emit('trinity-unhide', { name: tile.name, tile: tile }, true);
        if (allowed && typeof global.fetch === 'function') {
          var self = this;
          global.fetch('/grubbery/tiles/visibility', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: tile.name, hidden: false })
          }).then(function(r) {
            if (!r || !r.ok) throw new Error('unhide failed');
          }).catch(function() {
            // Each unhide POST mutates one tile: revert only this tile if no newer op superseded it
            if (!self._unhideTileSeq || self._unhideTileSeq[tile.name] !== opSeq) return;
            if (!Array.isArray(self._state.tiles)) return;
            self._state.tiles = self._state.tiles.map(function(t) {
              if (t && t.name === tile.name) return Object.assign({}, t, { hidden: true });
              return t;
            });
            if (prevShowHidden) self._matrixShowHidden = true;
            self._matrixSig = '';
            self._renderMatrix();
          });
        }
      }

      _fillAvatarBox(el, profile, ship) {
        if (!el) return;
        var color = parseProfileHex((profile && profile.color) || '');
        var init = avatarInitial(profile, ship);
        var avatar = (profile && profile.avatar) || '';
        var sig = avatar + '\u0000' + color + '\u0000' + init;
        if (el._gtbAvatarSig === sig) return;
        el._gtbAvatarSig = sig;
        el.innerHTML = '';
        if (color) {
          el.style.backgroundColor = color;
          el.style.color = isLightColor(color) ? '#14161c' : '#ffffff';
        } else {
          el.style.backgroundColor = '';
          el.style.color = '';
        }
        if (avatar && safeUrl(avatar) && global.document && global.document.createElement) {
          var img = global.document.createElement('img');
          img.referrerPolicy = 'no-referrer';
          img.src = avatar;
          img.alt = '';
          img.onerror = function() {
            if (this.parentNode !== el) return;
            this.remove();
            el.textContent = init;
          };
          el.appendChild(img);
        } else {
          el.textContent = init;
        }
      }

      _renderAvatarAndBadges() {
        var shipSub = this.$('gtb-ship-sub');
        if (shipSub) shipSub.textContent = this._state.ship || '';
        this._fillAvatarBox(this.$('gtb-avatar-wrap'), this._state.profile, this._state.ship);

        var totalAlert = (this._state.unreadInbox || 0) + (this._state.pendingCount || 0);
        var pip = this.$('gtb-profile-pip');
        if (pip) {
          pip.classList.toggle('show', totalAlert > 0);
          pip.classList.toggle('warn', (this._state.pendingCount || 0) > 0);
        }
        var pBtn = this.$('gtb-profile-btn');
        if (pBtn) {
          var parts = [];
          if (this._state.pendingCount > 0) {
            parts.push(this._state.pendingCount + ' permission' + (this._state.pendingCount === 1 ? '' : 's') + ' pending');
          }
          if (this._state.unreadInbox > 0) {
            parts.push(this._state.unreadInbox + ' unread');
          }
          pBtn.setAttribute('aria-label', parts.length
            ? ('Profile and account (' + parts.join(', ') + ')')
            : 'Profile and account');
        }
        var mInboxCnt = this.$('gtb-m-inbox-cnt');
        if (mInboxCnt) {
          mInboxCnt.textContent = totalAlert > 99 ? '99+' : String(totalAlert);
          mInboxCnt.style.display = totalAlert > 0 ? '' : 'none';
          mInboxCnt.className = 'gtb-pill ' + ((this._state.pendingCount || 0) > 0 ? 'warn' : 'accent');
        }
      }

      _renderProfile() {
        var st = this._state;
        this._fillAvatarBox(this.$('gtb-p-avatar'), st.profile, st.ship);
        var nick = this.$('gtb-p-nick');
        if (nick) nick.textContent = (st.profile && st.profile.nickname) || 'Your ship';
        var shipTxt = this.$('gtb-p-ship-txt');
        if (shipTxt) shipTxt.textContent = st.ship || '\u2026';

        var asksBadge = this.$('gtb-p-asks-badge');
        if (asksBadge) {
          asksBadge.textContent = st.pendingCount ? (st.pendingCount + ' pending') : '';
          asksBadge.style.display = st.pendingCount ? '' : 'none';
        }

        var hs = st.helperStatus || {};
        var balBadge = this.$('gtb-p-bal-badge');
        var billSub = this.$('gtb-p-billing-sub');
        var billActs = this.$('gtb-p-billing-acts');
        if (balBadge) {
          var tone = balanceTone(hs);
          if (hs.configured || hs.balance_text || hs.free) {
            balBadge.textContent = hs.free ? 'Free' : (hs.balance_text || formatMicroUsd(hs.balance_micro, false));
            balBadge.className = 'gtb-pill ' + (tone === 'free' ? 'accent' : (tone === 'ok' ? 'ok' : (tone === 'low' ? 'warn' : 'bad')));
            balBadge.style.display = '';
          } else {
            balBadge.style.display = 'none';
          }
        }
        if (billSub) {
          billSub.textContent = hs.free
            ? 'Self-hosted Armillary inference'
            : (hs.vendor ? ('Armillary via ' + hs.vendor) : 'Armillary AI balance & subscriptions');
        }
        if (billActs) {
          billActs.style.display = (hs.configured && !hs.free) ? '' : 'none';
        }

        var totalInbox = (st.unreadInbox || 0) + (st.pendingCount || 0);
        var inboxBadge = this.$('gtb-p-inbox-badge');
        if (inboxBadge) {
          inboxBadge.textContent = totalInbox > 99 ? '99+' : String(totalInbox);
          inboxBadge.style.display = totalInbox > 0 ? '' : 'none';
          inboxBadge.className = 'gtb-pill ' + (st.pendingCount > 0 ? 'warn' : 'accent');
        }
      }

      _renderMatrix() {
        var body = this.$('gtb-matrix-body');
        if (!body || !global.document || !global.document.createElement) return;

        var activeHref = this.getAttribute('active-href') ||
          ((global.location && global.location.pathname) || '');
        var allowManage = this.hasAttribute('allow-manage');
        var groups = partitionMatrixTiles(this._state.tiles, this._state.prefs, this._matrixFilter);
        var allHiddenCount = (Array.isArray(this._state.tiles) ? this._state.tiles : [])
          .filter(function(t) { return t && t.hidden; }).length;
        if (allHiddenCount === 0 && this._matrixShowHidden) this._matrixShowHidden = false;

        var hiddenBtn = this.$('gtb-m-hidden');
        var hiddenLbl = this.$('gtb-m-hidden-lbl');
        if (hiddenBtn) {
          hiddenBtn.style.display = (allHiddenCount > 0 || this._matrixShowHidden) ? '' : 'none';
          hiddenBtn.classList.toggle('active', !!this._matrixShowHidden);
          hiddenBtn.setAttribute('aria-pressed', this._matrixShowHidden ? 'true' : 'false');
        }
        if (hiddenLbl) {
          hiddenLbl.textContent = this._matrixShowHidden
            ? 'All apps'
            : ('Hidden (' + allHiddenCount + ')');
        }

        var canPin = !!(this._state.prefs && Array.isArray(this._state.prefs.pinned));
        var pinnedSet = {};
        if (canPin) {
          cleanNames(this._state.prefs.pinned).forEach(function(n) {
            pinnedSet[n] = true;
          });
        }
        var pend = this._state.pendingAsks || {};
        var sigParts = [
          activeHref,
          this._matrixFilter.trim(),
          this._matrixShowHidden ? 'H' : 'V',
          allowManage ? 'M' : '0',
          canPin ? 'P' : '0',
          String(allHiddenCount)
        ];
        var sigTiles = this._matrixShowHidden
          ? groups.hidden
          : groups.apps.concat(groups.utilities);
        sigTiles.forEach(function(t) {
          sigParts.push([
            t.name, t.title, t.info, t.href, t.image, t.color, t.kind,
            pinnedSet[t.name] ? 'P' : '0',
            t.root && pend[t.root] ? '1' : '0'
          ].join('\u0001'));
        });
        var nextSig = sigParts.join('\u0000');
        if (nextSig === this._matrixSig && body.children && body.children.length > 0) return;
        this._matrixSig = nextSig;
        body.innerHTML = '';

        var makeIcon = (t) => {
          var ico = global.document.createElement('span');
          ico.className = 'gtb-m-ico' + (isLightColor(t.color) ? ' light-bg' : '');
          ico.style.backgroundColor = t.color || '#333333';
          var initial = ((t.title || t.name || '?').trim().charAt(0) || '?').toUpperCase();
          ico.textContent = initial;
          if (t.image && safeUrl(t.image)) {
            var img = global.document.createElement('img');
            img.src = t.image;
            img.alt = '';
            img.onerror = function() { this.style.display = 'none'; };
            ico.appendChild(img);
          }
          return ico;
        };

        if (this._matrixShowHidden) {
          var hSec = global.document.createElement('div');
          var hHead = global.document.createElement('div');
          hHead.className = 'gtb-m-sec-title';
          hHead.textContent = 'Hidden (' + groups.hidden.length + ')';
          hSec.appendChild(hHead);
          if (!groups.hidden.length) {
            var hEmp = global.document.createElement('div');
            hEmp.className = 'gtb-m-empty';
            hEmp.textContent = this._matrixFilter.trim()
              ? ('No hidden apps matching "' + this._matrixFilter.trim() + '"')
              : 'No hidden apps.';
            hSec.appendChild(hEmp);
          } else {
            var hList = global.document.createElement('div');
            hList.className = 'gtb-m-hidden-list';
            groups.hidden.forEach((t) => {
              var row = global.document.createElement('div');
              row.className = 'gtb-m-hidden-row';
              row.dataset.tile = t.name || '';
              row.appendChild(makeIcon(t));
              var info = global.document.createElement('div');
              info.className = 'gtb-m-hidden-info';
              var ttl = global.document.createElement('div');
              ttl.className = 'gtb-m-hidden-title';
              ttl.textContent = t.title || t.name || '';
              info.appendChild(ttl);
              if (t.info) {
                var sub = global.document.createElement('div');
                sub.className = 'gtb-m-hidden-sub';
                sub.textContent = t.info;
                info.appendChild(sub);
              }
              row.appendChild(info);
              var unhideBtn = global.document.createElement('button');
              unhideBtn.type = 'button';
              unhideBtn.className = 'gtb-m-unhide';
              unhideBtn.dataset.unhideTile = t.name || '';
              unhideBtn.textContent = 'Unhide';
              unhideBtn.addEventListener('click', (e) => {
                if (e && e.preventDefault) e.preventDefault();
                if (e && e.stopPropagation) e.stopPropagation();
                this._unhideMatrixTile(t);
              });
              row.appendChild(unhideBtn);
              hList.appendChild(row);
            });
            hSec.appendChild(hList);
          }
          body.appendChild(hSec);
          return;
        }

        var renderSection = (label, list) => {
          if (!list.length) return;
          var sec = global.document.createElement('div');
          var head = global.document.createElement('div');
          head.className = 'gtb-m-sec-title';
          head.textContent = label + ' (' + list.length + ')';
          sec.appendChild(head);

          var grid = global.document.createElement('div');
          grid.className = 'gtb-m-grid';
          list.forEach((t) => {
            var item = global.document.createElement('div');
            item.className = 'gtb-m-item';

            var hasHref = !!(t.href && safeUrl(t.href));
            var cell = global.document.createElement(hasHref ? 'a' : 'div');
            cell.className = 'gtb-m-cell' +
              (isActiveTile(t, activeHref) ? ' is-active' : '') +
              (hasHref ? '' : ' is-disabled');
            cell.dataset.tile = t.name || '';
            cell.title = t.info ? ((t.title || t.name) + ': ' + t.info) : (t.title || t.name || '');
            if (hasHref) {
              cell.href = t.href;
              if (/^https?:/i.test(t.href)) {
                cell.target = '_blank';
                cell.rel = 'noopener';
              }
            }

            cell.appendChild(makeIcon(t));

            if (t.root && pend[t.root]) {
              var dot = global.document.createElement('span');
              dot.className = 'gtb-m-warn';
              dot.title = 'Needs permission approval';
              cell.appendChild(dot);
            }

            var lbl = global.document.createElement('span');
            lbl.className = 'gtb-m-label';
            lbl.textContent = t.title || t.name || '';
            cell.appendChild(lbl);
            item.appendChild(cell);

            if (t.name) {
              if (canPin && !t.hidden) {
                var isPin = !!pinnedSet[t.name];
                var pinBtn = global.document.createElement('button');
                pinBtn.type = 'button';
                pinBtn.className = 'gtb-m-pin' + (isPin ? ' is-pinned' : '');
                pinBtn.dataset.pinTile = t.name;
                pinBtn.setAttribute('aria-pressed', isPin ? 'true' : 'false');
                pinBtn.setAttribute('aria-label', (isPin ? 'Unpin ' : 'Pin ') + (t.title || t.name) + (isPin ? ' from Home' : ' to Home'));
                pinBtn.title = isPin ? 'Unpin from Home' : 'Pin to Home';
                pinBtn.innerHTML = isPin ? ICO_PIN_FILLED : ICO_PIN;
                pinBtn.addEventListener('click', (e) => {
                  if (e && e.preventDefault) e.preventDefault();
                  if (e && e.stopPropagation) e.stopPropagation();
                  this._toggleMatrixPin(t);
                });
                item.appendChild(pinBtn);
              }

              if (allowManage) {
                var moreBtn = global.document.createElement('button');
                moreBtn.type = 'button';
                moreBtn.className = 'gtb-m-more';
                moreBtn.dataset.manageTile = t.name;
                moreBtn.setAttribute('aria-label', 'Manage ' + (t.title || t.name));
                moreBtn.title = 'Details & actions';
                moreBtn.innerHTML = ICO_MORE;
                moreBtn.addEventListener('click', (e) => {
                  if (e && e.preventDefault) e.preventDefault();
                  if (e && e.stopPropagation) e.stopPropagation();
                  var allowed = this._emit('trinity-tile-manage', { tile: t, anchor: moreBtn }, true);
                  if (!allowed) this.closePanels(false);
                });
                item.appendChild(moreBtn);
              }
            }

            grid.appendChild(item);
          });
          sec.appendChild(grid);
          body.appendChild(sec);
        };

        renderSection('Apps', groups.apps);
        renderSection('Utilities', groups.utilities);

        if (!groups.apps.length && !groups.utilities.length) {
          var emp = global.document.createElement('div');
          emp.className = 'gtb-m-empty';
          emp.textContent = this._matrixFilter.trim()
            ? ('No apps or utilities matching "' + this._matrixFilter.trim() + '"')
            : 'No apps loaded yet.';
          body.appendChild(emp);
        }
      }

      /* Standalone AI Modal (used for Billing quick top-up or programmatic openAssistant) */
      _renderAiModal() {
        var st = this._state.helperStatus || {};
        var aName = this._assistantName();
        var aTitle = this._assistantTitle();
        var ttlEl = this.$('gtb-ai-title');
        if (ttlEl) ttlEl.textContent = aTitle;
        var bal = this.$('gtb-ai-bal');
        var tuBtn = this.$('gtb-ai-topup-btn');
        var tuBox = this.$('gtb-ai-topup');
        var canTopup = !!(st.configured && !st.free);
        if (!canTopup) this._topupOpen = false;
        if (bal) {
          if (st.configured || st.balance_text || st.free) {
            var tone = balanceTone(st);
            bal.textContent = st.free ? 'Armillary \u00b7 Free' : ('Armillary \u00b7 ' + (st.balance_text || formatMicroUsd(st.balance_micro, false)));
            bal.className = 'gtb-pill ' + (tone === 'free' ? 'accent' : (tone === 'ok' ? 'ok' : (tone === 'low' ? 'warn' : 'bad')));
            bal.style.display = '';
          } else {
            bal.style.display = 'none';
          }
        }
        if (tuBtn) {
          tuBtn.style.display = canTopup ? '' : 'none';
          tuBtn.textContent = balanceTone(st) === 'empty' ? 'Top up now' : 'Top up';
        }
        if (tuBox) tuBox.classList.toggle('open', canTopup && this._topupOpen);

        var body = this.$('gtb-ai-body');
        if (body && global.document && global.document.createElement) {
          var aiSig = JSON.stringify({
            name: aName,
            turns: this._aiTurns,
            busy: this._aiBusy,
            configured: !!st.configured,
            needsTopup: this._aiNeedsTopup(),
            bal: st.balance_text || '',
            model: st.model || ''
          });
          if (aiSig !== this._aiBodySig || !body.children || !body.children.length) {
            this._aiBodySig = aiSig;
            body.innerHTML = '';
            if (!this._aiTurns.length && !this._aiBusy) {
              if (this._aiNeedsTopup()) {
                var note = global.document.createElement('div');
                note.className = 'gtb-ai-note';
                note.textContent = 'Your Armillary balance is ' + (st.balance_text || '$0.00') + '. Top up above to chat with ' + aName + '.';
                body.appendChild(note);
              } else if (!st.configured) {
                var unc = global.document.createElement('div');
                unc.className = 'gtb-ai-note';
                unc.textContent = 'Armillary is not configured on this ship yet. Open Armillary to connect a vendor or model provider.';
                body.appendChild(unc);
              } else {
                var wel = global.document.createElement('div');
                wel.className = 'gtb-ai-welcome';
                var wp = global.document.createElement('p');
                wp.textContent = aTitle + ' about your ship, friends, apps, permissions, or settings.';
                wel.appendChild(wp);
                var chips = global.document.createElement('div');
                chips.className = 'gtb-starters';
                STARTER_PROMPTS.forEach((promptText) => {
                  var b = global.document.createElement('button');
                  b.type = 'button';
                  b.className = 'gtb-starter';
                  b.textContent = promptText;
                  b.addEventListener('click', () => this._askJakeSend(promptText));
                  chips.appendChild(b);
                });
                wel.appendChild(chips);
                body.appendChild(wel);
              }
            }
            this._aiTurns.forEach((t) => {
              var d = global.document.createElement('div');
              if (t.role === 'user') {
                d.className = 'gtb-turn-q';
                d.textContent = t.content;
              } else if (t.error) {
                d.className = 'gtb-ai-err';
                d.textContent = t.content;
                if (t.emptyBalance) {
                  var tb = global.document.createElement('button');
                  tb.type = 'button';
                  tb.className = 'gtb-hdr-btn primary';
                  tb.textContent = 'Top up now';
                  tb.addEventListener('click', () => this._toggleTopup(true));
                  d.appendChild(tb);
                }
              } else {
                d.className = 'gtb-turn-a';
                if (t.streaming && !t.content) {
                  d.textContent = st.model ? ('Streaming from ' + st.model + '\u2026') : 'Thinking\u2026';
                } else {
                  d.innerHTML = renderMarkdown(t.content) +
                    (t.stopped ? '<div class="gtb-ai-note">Stopped generating.</div>' : '') +
                    (t.errorText ? ('<div class="gtb-ai-err">' + escHtml(t.errorText) + '</div>') : '');
                }
              }
              body.appendChild(d);
            });
            body.scrollTop = body.scrollHeight;
          }
        }

        var inp = this.$('gtb-ai-input');
        var send = this.$('gtb-ai-send');
        var disabled = this._aiBusy || !st.ready;
        if (inp) {
          inp.disabled = disabled;
          inp.placeholder = aTitle + ' anything about your ship\u2026';
          inp.setAttribute('aria-label', aTitle);
        }
        if (send) send.disabled = disabled;

        var meta = this.$('gtb-ai-meta');
        if (meta) {
          var mod = this._aiLastModel || st.model || '';
          meta.innerHTML = '<span>' + escHtml(mod ? ('Model: ' + mod) : 'Powered by Armillary') +
            '</span><a href="/apps/armillary" target="_blank" rel="noopener">Manage in Armillary</a>';
        }
      }

      _askJakeSend(question) {
        if (this._aiBusy || !this._state.helperStatus.ready) return;
        if (typeof global.fetch !== 'function') return;
        var prior = buildPriorHistory(this._aiTurns);
        var userTurn = { role: 'user', content: question };
        var aiTurn = { role: 'assistant', content: '', streaming: true };
        this._aiTurns.push(userTurn);
        this._aiTurns.push(aiTurn);
        this._aiBusy = true;
        var seq = ++this._aiSeq;
        var ctrl = (typeof global.AbortController === 'function') ? new global.AbortController() : null;
        this._aiAbort = ctrl;
        this._aiReader = null;
        this._renderAiModal();

        var payload = JSON.stringify({ prompt: question, history: prior });
        var focusInput = () => {
          if (this._openPanel === 'ai') {
            var inpAfter = this.$('gtb-ai-input');
            if (inpAfter && !inpAfter.disabled && inpAfter.focus) inpAfter.focus();
          }
        };
        var finishErr = (msg, emptyBalance) => {
          if (seq !== this._aiSeq) return;
          this._aiBusy = false;
          this._aiAbort = null;
          this._aiReader = null;
          aiTurn.streaming = false;
          if (aiTurn.content) {
            aiTurn.errorText = msg;
          } else {
            userTurn.failed = true;
            aiTurn.error = true;
            aiTurn.content = msg;
            aiTurn.emptyBalance = !!emptyBalance;
          }
          this._renderAiModal();
          focusInput();
        };
        var finishOk = (answer, modelName) => {
          if (seq !== this._aiSeq) return;
          this._aiBusy = false;
          this._aiAbort = null;
          this._aiReader = null;
          aiTurn.streaming = false;
          if (answer) aiTurn.content = answer;
          if (modelName) this._aiLastModel = modelName;
          this._renderAiModal();
          focusInput();
        };
        var handleJson = (r) => r.json().catch(function() { return {}; }).then((d) => {
          if (seq !== this._aiSeq) return;
          d = d || {};
          if (d.status) {
            this._state.helperStatus = Object.assign({}, this._state.helperStatus, d.status);
          }
          if (r.ok && d.answer) finishOk(d.answer, d.model || '');
          else finishErr(d.error || (this._assistantTitle() + ' failed (' + r.status + ').'), r.status === 402);
        });
        var decodeChunk = (val, dec) => {
          if (typeof val === 'string') return val;
          if (dec) return dec.decode(val, { stream: true });
          if (val && typeof val.length === 'number') {
            var s = '';
            for (var k = 0; k < val.length; k++) s += String.fromCharCode(val[k]);
            return s;
          }
          return '';
        };

        var streamOpts = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream, application/json' },
          body: payload
        };
        if (ctrl) streamOpts.signal = ctrl.signal;

        global.fetch('/apps/grubbery/helper/stream', streamOpts)
          .catch((err) => {
            if (err && err.name === 'AbortError') throw err;
            var netErr = new Error('Could not reach your ship to answer that question.');
            netErr._isNet = true;
            throw netErr;
          })
          .then((r) => {
            if (seq !== this._aiSeq) return;
            if (r && r.status === 404) {
              var askOpts = {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payload
              };
              if (ctrl) askOpts.signal = ctrl.signal;
              return global.fetch('/apps/grubbery/helper/ask', askOpts)
                .catch((err) => {
                  if (err && err.name === 'AbortError') throw err;
                  var netErr = new Error('Could not reach your ship to answer that question.');
                  netErr._isNet = true;
                  throw netErr;
                })
                .then(handleJson);
            }
            var ct = (r && r.headers && typeof r.headers.get === 'function')
              ? String(r.headers.get('content-type') || '').toLowerCase()
              : '';
            if (r && r.ok && ct.indexOf('text/event-stream') >= 0 && r.body && typeof r.body.getReader === 'function') {
              var reader = r.body.getReader();
              this._aiReader = reader;
              var dec = (typeof global.TextDecoder === 'function') ? new global.TextDecoder('utf-8') : null;
              var buf = '';
              var doneFlag = false;
              var modName = '';
              var pump = () => reader.read().then((step) => {
                if (seq !== this._aiSeq) {
                  try { reader.cancel(); } catch (e) {}
                  return;
                }
                if (step && step.value) {
                  var txt = decodeChunk(step.value, dec);
                  var parsed = parseSseFrames(buf, txt);
                  buf = parsed.rest;
                  for (var i = 0; i < parsed.events.length; i++) {
                    if (doneFlag || seq !== this._aiSeq) break;
                    var ev = parsed.events[i];
                    var d = (ev.data && typeof ev.data === 'object') ? ev.data : {};
                    if (ev.event === 'meta' && d.model) modName = d.model;
                    else if (ev.event === 'delta') {
                      var piece = typeof d.text === 'string'
                        ? d.text
                        : (typeof ev.data === 'string' && ev.data.trim().charAt(0) !== '{' ? ev.data : '');
                      if (piece) {
                        aiTurn.content += piece;
                        this._renderAiModal();
                      }
                    } else if (ev.event === 'done') {
                      doneFlag = true;
                      try { reader.cancel(); } catch (e) {}
                      if (d.status) {
                        this._state.helperStatus = Object.assign({}, this._state.helperStatus, d.status);
                      }
                      if (aiTurn.content) finishOk(aiTurn.content, d.model || modName);
                      else finishErr('The assistant stream ended before returning an answer.', false);
                      return;
                    } else if (ev.event === 'error') {
                      doneFlag = true;
                      try { reader.cancel(); } catch (e) {}
                      if (d.status) {
                        this._state.helperStatus = Object.assign({}, this._state.helperStatus, d.status);
                      }
                      finishErr(d.error || 'Streaming failed.', Number(d.code) === 402);
                      return;
                    }
                  }
                }
                if (!step || step.done) {
                  if (!doneFlag && seq === this._aiSeq) {
                    if (aiTurn.content) finishOk(aiTurn.content, modName);
                    else finishErr('The assistant stream ended before returning an answer.', false);
                  }
                  return;
                }
                return pump();
              }, (err) => {
                if (err && err.name === 'AbortError') return;
                var netErr = new Error('Connection interrupted while streaming the answer.');
                netErr._isNet = true;
                throw netErr;
              });
              return pump();
            }
            return handleJson(r);
          })
          .catch((err) => {
            if (seq !== this._aiSeq) return;
            if (err && err.name === 'AbortError') return;
            finishErr((err && err._isNet) ? err.message : 'Something went wrong while displaying the response.', false);
          });
      }

      _toggleTopup(forceOpen) {
        var st = this._state.helperStatus || {};
        if (!st.configured || st.free) return;
        this._topupOpen = forceOpen === true ? true : !this._topupOpen;
        this._renderAiModal();
        if (!this._topupOpen) return;
        this._renderTopupPresets();
        if (this._topupPlans === null && !this._topupPlansLoading && typeof global.fetch === 'function') {
          this._topupPlansLoading = true;
          global.fetch('/apps/armillary/api/plans')
            .then(function(r) {
              if (!r || !r.ok) throw new Error('plans fetch failed');
              return r.json();
            })
            .then((list) => {
              this._topupPlansLoading = false;
              this._topupPlans = Array.isArray(list) ? list : [];
              if (this._topupOpen) this._renderTopupPresets();
            })
            .catch(() => {
              this._topupPlansLoading = false;
              this._topupPlans = null;
            });
        }
      }

      _setTopupRail(rail) {
        this._topupRail = rail === 'btcpay' ? 'btcpay' : 'stripe';
        var rs = this.$('gtb-rail-stripe');
        var rb = this.$('gtb-rail-btc');
        if (rs) rs.classList.toggle('active', this._topupRail === 'stripe');
        if (rb) rb.classList.toggle('active', this._topupRail === 'btcpay');
      }

      _setTopupStatus(text, tone, html) {
        var el = this.$('gtb-tu-status');
        if (!el) return;
        if (!text && !html) {
          el.style.display = 'none';
          el.textContent = '';
          return;
        }
        el.style.display = '';
        el.className = 'gtb-tu-status' + (tone ? (' ' + tone) : '');
        if (html) el.innerHTML = html;
        else el.textContent = text;
      }

      _renderTopupPresets() {
        var box = this.$('gtb-tu-presets');
        if (!box || !global.document || !global.document.createElement) return;
        box.innerHTML = '';
        extractTopupPlans(this._topupPlans).forEach((p) => {
          var b = global.document.createElement('button');
          b.type = 'button';
          b.className = 'gtb-tu-preset';
          b.disabled = this._topupBusy;
          var priceTxt = formatMicroUsd(p.price, false);
          b.textContent = (p.name || priceTxt) + ' \u00b7 ' + priceTxt;
          b.addEventListener('click', () => this._startTopup({ rail: this._topupRail, plan: p.id }, priceTxt));
          box.appendChild(b);
        });
        TOPUP_PRESETS.forEach((micro) => {
          var lbl = formatMicroUsd(micro, false);
          var b = global.document.createElement('button');
          b.type = 'button';
          b.className = 'gtb-tu-preset';
          b.disabled = this._topupBusy;
          b.textContent = lbl;
          b.addEventListener('click', () => this._startTopup({ rail: this._topupRail, amount: micro }, lbl));
          box.appendChild(b);
        });
      }

      _submitTopupCustom() {
        if (this._topupBusy) return;
        var inp = this.$('gtb-tu-input');
        if (!inp) return;
        var micro = parseDollarsToMicro(inp.value);
        if (!micro) {
          this._setTopupStatus('Enter a dollar amount above zero.', 'bad');
          return;
        }
        inp.value = '';
        this._startTopup({ rail: this._topupRail, amount: micro }, formatMicroUsd(micro, false));
      }

      _startTopup(body, amountLabel) {
        if (this._topupBusy || typeof global.fetch !== 'function') return;
        var seq = ++this._topupSeq;
        this._topupBusy = true;
        this._renderTopupPresets();
        var tab = null;
        try {
          if (typeof global.open === 'function') {
            tab = global.open('', '_blank');
            if (tab) { tab.opener = null; tab.document.title = 'Armillary Checkout'; }
          }
        } catch (e) { tab = null; }
        this._pendingTopupTab = tab;
        this._setTopupStatus('Placing ' + amountLabel + ' top-up order\u2026');
        var fail = (msg) => {
          if (seq !== this._topupSeq) return;
          if (this._pendingTopupTab === tab) this._pendingTopupTab = null;
          if (tab && !tab.closed) {
            try { tab.close(); } catch (e) {}
          }
          this._topupBusy = false;
          this._renderTopupPresets();
          this._setTopupStatus(msg || 'Could not start checkout.', 'bad');
        };
        var endpoint = safeTopupEndpoint(this._state.helperStatus && this._state.helperStatus.topup_endpoint);
        global.fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({}, body, { wait: false }))
        })
          .then((r) => r.json().catch(function() { return {}; }).then(function(d) {
            if (!r.ok) throw new Error((d && d.error && d.error.message) || ('Checkout failed (' + r.status + ')'));
            return d;
          }))
          .then((started) => {
            if (seq !== this._topupSeq) return;
            var nonce = started && started.nonce;
            if (!nonce) throw new Error('Armillary did not return a checkout order.');
            var polls = 0;
            var t0 = Date.now();
            var poll = () => {
              if (seq !== this._topupSeq) return;
              polls++;
              global.fetch(endpoint + '/' + encodeURIComponent(nonce) + (polls % 2 ? '' : '?nudge=1'))
                .then((r) => r.json().catch(function() { return {}; }))
                .then((p) => {
                  if (seq !== this._topupSeq) return;
                  if (p && p.phase === 'answered') {
                    var payUrl = safeCheckoutUrl(p.url);
                    if (!payUrl || p.status === 'refused' || p.status === 'unavailable') {
                      fail('Vendor refused checkout: ' + (p.note || p.status || 'unavailable'));
                      return;
                    }
                    if (this._pendingTopupTab === tab) this._pendingTopupTab = null;
                    this._topupBusy = false;
                    this._renderTopupPresets();
                    if (tab && !tab.closed) {
                      tab.location.replace(payUrl);
                      this._setTopupStatus('Checkout opened in a new tab.');
                    } else {
                      this._setTopupStatus('', '', 'Checkout ready: <a href="' + escHtml(payUrl) + '" target="_blank" rel="noopener">open checkout</a>');
                    }
                    return;
                  }
                  if (Date.now() - t0 > 90000) {
                    fail('Timed out waiting for checkout. Open Armillary under Checkouts.');
                    return;
                  }
                  var tid = global.setTimeout(poll, 1500);
                  this._timers.push(tid);
                })
                .catch((err) => fail(err && err.message));
            };
            poll();
          })
          .catch((err) => fail(err && err.message));
      }
    }

    class GrubberyTrinity extends GrubberyTopbar {
      connectedCallback() {
        if (!this.hasAttribute('mode')) this.setAttribute('mode', 'controls');
        super.connectedCallback();
      }
    }

    if (!global.customElements.get('grubbery-topbar')) {
      global.customElements.define('grubbery-topbar', GrubberyTopbar);
    }
    if (!global.customElements.get('grubbery-trinity')) {
      global.customElements.define('grubbery-trinity', GrubberyTrinity);
    }
    return { GrubberyTopbar: GrubberyTopbar, GrubberyTrinity: GrubberyTrinity };
  }

  var classes = defineElements();

  return {
    UTILITY_KINDS: UTILITY_KINDS,
    STARTER_PROMPTS: STARTER_PROMPTS,
    LOW_BALANCE_MICRO: LOW_BALANCE_MICRO,
    escHtml: escHtml,
    safeUrl: safeUrl,
    isValidPatp: isValidPatp,
    webUrl: webUrl,
    safeCheckoutUrl: safeCheckoutUrl,
    safeTopupEndpoint: safeTopupEndpoint,
    isLightColor: isLightColor,
    parseProfileHex: parseProfileHex,
    profileField: profileField,
    avatarInitial: avatarInitial,
    formatMicroUsd: formatMicroUsd,
    balanceTone: balanceTone,
    cleanAssistantName: cleanAssistantName,
    assistantTitle: assistantTitle,
    parseSseFrames: parseSseFrames,
    parseDollarsToMicro: parseDollarsToMicro,
    extractTopupPlans: extractTopupPlans,
    buildPriorHistory: buildPriorHistory,
    renderMarkdown: renderMarkdown,
    isUtilityTile: isUtilityTile,
    partitionMatrixTiles: partitionMatrixTiles,
    normalizePath: normalizePath,
    isActiveTile: isActiveTile,
    getStoredTheme: getStoredTheme,
    applyDocumentTheme: applyDocumentTheme,
    parseCssColor: parseCssColor,
    rgbLuminance: rgbLuminance,
    contrastRatio: contrastRatio,
    deriveHostThemeTokens: deriveHostThemeTokens,
    GrubberyTopbar: classes ? classes.GrubberyTopbar : null,
    GrubberyTrinity: classes ? classes.GrubberyTrinity : null
  };
});
