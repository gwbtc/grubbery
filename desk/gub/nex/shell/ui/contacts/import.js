// vCard (.vcf) and CSV contact parser plus client-side duplicate preview.
// Mirrors the normalization and duplicate-matching rules enforced on the ship
// in lib/shell/contacts-import.hoon so the preview matches server behavior.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.grubberyContactsImport = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_BATCH = 1000;
  var MAX_LABELS = 50;
  var MAX_LABEL_CPS = 64;

  // Canonical 256 Urbit @p prefixes and 256 suffixes (matching Hoon slaw %p).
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

  function buildSylSet(str) {
    var set = Object.create(null);
    for (var i = 0; i < str.length; i += 3) {
      set[str.slice(i, i + 3)] = true;
    }
    return set;
  }

  var PATP_PREFIXES = buildSylSet(PATP_PREFIX_STR);
  var PATP_SUFFIXES = buildSylSet(PATP_SUFFIX_STR);

  // ASCII-only helpers matching Hoon +trim-ws and +cass exactly.
  function asciiTrim(s) {
    return s == null ? '' : String(s).replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
  }

  function asciiLower(s) {
    return String(s || '').replace(/[A-Z]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) + 32);
    });
  }

  function trimCodepoints(s, max) {
    var cps = Array.from(String(s || ''));
    return cps.length <= max ? String(s || '') : cps.slice(0, max).join('');
  }

  function stripBom(text) {
    if (!text) return '';
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }

  function normalizeShip(raw) {
    var clean = asciiLower(asciiTrim(raw));
    if (!clean) return '';
    return clean[0] === '~' ? clean : '~' + clean;
  }

  function isValidPair(word) {
    return word.length === 6 &&
      Boolean(PATP_PREFIXES[word.slice(0, 3)]) &&
      Boolean(PATP_SUFFIXES[word.slice(3, 6)]);
  }

  function isValidShipSyntax(raw) {
    var clean = asciiLower(asciiTrim(raw));
    if (!clean) return false;
    var bare = clean[0] === '~' ? clean.slice(1) : clean;
    if (!/^[a-z-]+$/.test(bare)) return false;

    var halves = bare.split('--');
    if (halves.length > 2) return false;
    if (halves.length === 1) {
      var segs = halves[0].split('-');
      if (segs.length === 1) {
        // Galaxy (3-letter suffix) or star (prefix + suffix)
        if (segs[0].length === 3) return Boolean(PATP_SUFFIXES[segs[0]]);
        return isValidPair(segs[0]);
      }
      if (segs.length === 2 || segs.length === 4) {
        return segs.every(isValidPair);
      }
      return false;
    }
    // Comet: 1..4 6-letter words, '--', 4 6-letter words
    var left = halves[0].split('-');
    var right = halves[1].split('-');
    return left.length >= 1 && left.length <= 4 && right.length === 4 &&
      left.every(isValidPair) && right.every(isValidPair);
  }

  function normEmail(raw) {
    var clean = asciiLower(asciiTrim(raw));
    if (clean.length < 3 || clean.indexOf('@') < 0) return '';
    return clean;
  }

  function normPhone(raw) {
    var digits = asciiTrim(raw).replace(/[^0-9]/g, '');
    return digits.length >= 7 ? digits : '';
  }

  function normName(raw) {
    return asciiLower(asciiTrim(raw)).replace(/[ \t\r\n]+/g, ' ');
  }

  function splitComma(raw) {
    return String(raw || '')
      .split(',')
      .map(asciiTrim)
      .filter(Boolean);
  }

  function allEmails(doc) {
    var raw = [doc && doc.email].concat(splitComma(doc && doc.other_emails));
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var em = normEmail(raw[i]);
      if (!em || seen[em]) continue;
      seen[em] = true;
      out.push(em);
    }
    return out;
  }

  function allPhones(doc) {
    var raw = [doc && doc.phone].concat(splitComma(doc && doc.other_phones));
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var tel = normPhone(raw[i]);
      if (!tel || seen[tel]) continue;
      seen[tel] = true;
      out.push(tel);
    }
    return out;
  }

  // Exact mirror of Hoon +valid-book-id, +slugify, +next-book-id for tie-break parity
  function validBookId(id) {
    var s = String(id || '');
    if (!s.length || s.length > 64) return false;
    if (s[0] === '-' || s[s.length - 1] === '-') return false;
    return /^[a-z0-9-]+$/.test(s);
  }

  function slugify(raw) {
    var low = asciiLower(String(raw || ''));
    var out = '';
    for (var i = 0; i < low.length && out.length < 48; i++) {
      var c = low[i];
      if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
        out += c;
      } else if (out.length > 0 && out[out.length - 1] !== '-') {
        out += '-';
      }
    }
    out = out.replace(/-+$/, '');
    return out || 'contact';
  }

  function nextBookId(fields, hint, usedSet) {
    if (hint && validBookId(hint) && !usedSet[hint]) return hint;
    var seed = asciiTrim(fields.nickname);
    if (!seed && asciiTrim(fields.email)) {
      var mail = asciiTrim(fields.email);
      var at = mail.indexOf('@');
      seed = at >= 0 ? mail.slice(0, at) : mail;
    }
    if (!seed && asciiTrim(fields.phone)) seed = asciiTrim(fields.phone);
    if (!seed) seed = 'contact';
    var base = slugify(seed);
    if (!usedSet[base]) return base;
    var n = 2;
    while (usedSet[base + '-' + n]) n++;
    return base + '-' + n;
  }

  function dedupLabels(list) {
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < (list || []).length; i++) {
      var clean = trimCodepoints(asciiTrim(list[i]), MAX_LABEL_CPS);
      if (!clean) continue;
      var key = asciiLower(clean);
      if (seen[key]) continue;
      seen[key] = true;
      out.push(clean);
      if (out.length >= MAX_LABELS) break;
    }
    return out;
  }

  function splitLabels(raw) {
    if (Array.isArray(raw)) return dedupLabels(raw);
    var s = asciiTrim(raw);
    if (!s) return [];
    // Google Contacts uses " ::: " and prefixes "* myContacts"
    var parts = s.indexOf(':::') >= 0 ? s.split(':::') : s.split(/[,;]/);
    var filtered = [];
    for (var i = 0; i < parts.length; i++) {
      var p = asciiTrim(parts[i]).replace(/^\*[ \t]*/, '');
      if (!p) continue;
      if (asciiLower(p) === 'mycontacts') continue;
      filtered.push(p);
    }
    return dedupLabels(filtered);
  }

  // Decode raw file bytes with BOM detection and windows-1252 fallback for Excel CSVs
  function decodeFileBytes(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (!u8.length) return '';
    if (typeof TextDecoder === 'undefined') {
      var bin = '';
      for (var i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
      return bin;
    }
    if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(u8.subarray(3));
    }
    if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(u8.subarray(2));
    }
    if (u8.length >= 2 && u8[0] === 0xfe && u8[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(u8.subarray(2));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (e) {
      try {
        return new TextDecoder('windows-1252').decode(u8);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(u8);
      }
    }
  }

  // Decode Quoted-Printable bytes honoring optional CHARSET parameter
  function decodeQuotedPrintable(raw, charset) {
    var bytes = [];
    var s = String(raw || '').replace(/=\r?\n/g, '');
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '=' && i + 2 < s.length && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) {
        bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        var code = s.charCodeAt(i);
        if (code < 128) {
          bytes.push(code);
        } else {
          var enc = unescape(encodeURIComponent(s[i]));
          for (var j = 0; j < enc.length; j++) bytes.push(enc.charCodeAt(j));
        }
      }
    }
    var encLabel = asciiTrim(charset || 'utf-8').toLowerCase() || 'utf-8';
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder(encLabel).decode(new Uint8Array(bytes));
      } catch (e) {
        try {
          return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
        } catch (e2) {
          // fall through
        }
      }
    }
    var bin = '';
    for (var k = 0; k < bytes.length; k++) bin += String.fromCharCode(bytes[k]);
    try {
      return decodeURIComponent(escape(bin));
    } catch (e) {
      return bin;
    }
  }

  // Unescape vCard 3.0/4.0 value escapes (\n, \N, \,, \;, \\)
  function unescapeVCard(raw) {
    var s = String(raw || '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '\\' && i + 1 < s.length) {
        var next = s[i + 1];
        if (next === 'n' || next === 'N') {
          out += '\n';
          i++;
          continue;
        }
        if (next === ',' || next === ';' || next === '\\') {
          out += next;
          i++;
          continue;
        }
      }
      out += s[i];
    }
    return out;
  }

  // Split a structured vCard value on unescaped separator (';' or ',')
  function splitVCardEscaped(raw, sep) {
    var s = String(raw || '');
    var parts = [];
    var cur = '';
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '\\' && i + 1 < s.length) {
        cur += s[i] + s[i + 1];
        i++;
      } else if (s[i] === sep) {
        parts.push(unescapeVCard(cur));
        cur = '';
      } else {
        cur += s[i];
      }
    }
    parts.push(unescapeVCard(cur));
    return parts;
  }

  // Parse one unfolded vCard line into { name, params, flags, value }
  function parseVCardLine(line) {
    var inQuotes = false;
    var colon = -1;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ':' && !inQuotes) {
        colon = i;
        break;
      }
    }
    if (colon < 0) return null;
    var head = line.slice(0, colon);
    var value = line.slice(colon + 1);

    var segs = [];
    var cur = '';
    inQuotes = false;
    for (var j = 0; j < head.length; j++) {
      var c = head[j];
      if (c === '"') inQuotes = !inQuotes;
      else if (c === ';' && !inQuotes) {
        segs.push(cur);
        cur = '';
      } else {
        cur += c;
      }
    }
    segs.push(cur);

    var rawName = asciiTrim(segs[0]);
    var dot = rawName.indexOf('.');
    if (dot >= 0) rawName = rawName.slice(dot + 1);
    var name = rawName.toUpperCase();
    if (!name) return null;

    var params = Object.create(null);
    var flags = [];
    for (var k = 1; k < segs.length; k++) {
      var seg = asciiTrim(segs[k]);
      if (!seg) continue;
      var eq = seg.indexOf('=');
      if (eq < 0) {
        flags.push(seg.toUpperCase());
      } else {
        var pk = asciiTrim(seg.slice(0, eq)).toUpperCase();
        var pv = asciiTrim(seg.slice(eq + 1)).replace(/^"|"$/g, '');
        if (!params[pk]) params[pk] = [];
        params[pk].push(pv.toUpperCase());
      }
    }
    return { name: name, params: params, flags: flags, value: value };
  }

  function isQuotedPrintable(prop) {
    if (prop.flags.indexOf('QUOTED-PRINTABLE') >= 0) return true;
    var enc = prop.params.ENCODING || [];
    for (var i = 0; i < enc.length; i++) {
      if (enc[i] === 'QUOTED-PRINTABLE') return true;
    }
    return false;
  }

  function propPriority(prop, preferTypes) {
    var score = 0;
    if (prop.flags.indexOf('PREF') >= 0) score += 100;
    var pref = prop.params.PREF || [];
    for (var i = 0; i < pref.length; i++) {
      var n = parseInt(pref[i], 10);
      if (!isNaN(n) && n >= 1) score += Math.max(10, 100 - n);
    }
    var types = (prop.params.TYPE || []).join(',').split(',').concat(prop.flags);
    for (var j = 0; j < types.length; j++) {
      var t = asciiTrim(types[j]).toUpperCase();
      if (t === 'PREF') score += 100;
      if (preferTypes && preferTypes.indexOf(t) >= 0) score += 20;
    }
    return score;
  }

  function extractShipFromValue(raw) {
    var s = asciiTrim(raw);
    if (!s) return '';
    if (/^urbit:/i.test(s)) s = asciiTrim(s.slice(6));
    else if (/^patp:/i.test(s)) s = asciiTrim(s.slice(5));
    return normalizeShip(s);
  }

  function parseVCard(rawText) {
    var text = stripBom(String(rawText || '')).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var rawLines = text.split('\n');

    // Unfold vCard 2.1 QP soft line breaks BEFORE RFC 6350 folding so a
    // continuation line that begins with a real leading space is preserved.
    var lines = [];
    for (var i = 0; i < rawLines.length; i++) {
      var ln = rawLines[i];
      if (
        lines.length > 0 &&
        /QUOTED-PRINTABLE/i.test(lines[lines.length - 1].split(':')[0] || '') &&
        /=$/.test(lines[lines.length - 1])
      ) {
        lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + ln;
      } else if ((ln[0] === ' ' || ln[0] === '\t') && lines.length > 0) {
        lines[lines.length - 1] += ln.slice(1);
      } else {
        lines.push(ln);
      }
    }

    var contacts = [];
    var warnings = [];
    var cur = null;

    function finishCard(card) {
      var out = {};
      var nick = asciiTrim(card.fn || card.n || card.nickname);
      if (nick) out.nickname = nick;
      if (card.ship) out.ship = card.ship;

      if (card.emails.length) {
        card.emails.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
        var seenMail = Object.create(null);
        var uniqueMails = [];
        for (var m = 0; m < card.emails.length; m++) {
          var em = asciiTrim(card.emails[m].val);
          var lk = asciiLower(em);
          if (!em || seenMail[lk]) continue;
          seenMail[lk] = true;
          uniqueMails.push(em);
        }
        if (uniqueMails.length) {
          out.email = uniqueMails[0];
          if (uniqueMails.length > 1) out.other_emails = uniqueMails.slice(1).join(', ');
        }
      }

      if (card.phones.length) {
        card.phones.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
        var seenTel = Object.create(null);
        var uniqueTels = [];
        for (var p = 0; p < card.phones.length; p++) {
          var tel = asciiTrim(card.phones[p].val);
          var tk = normPhone(tel) || tel;
          if (!tel || seenTel[tk]) continue;
          seenTel[tk] = true;
          uniqueTels.push(tel);
        }
        if (uniqueTels.length) {
          out.phone = uniqueTels[0];
          if (uniqueTels.length > 1) out.other_phones = uniqueTels.slice(1).join(', ');
        }
      }

      if (card.org) out.org = card.org;
      if (card.title) out.title = card.title;
      if (card.url) out.url = card.url;
      if (card.address) out.address = card.address;
      if (card.notes.length) out.notes = card.notes.join('\n');
      var labs = dedupLabels(card.labels);
      if (labs.length) out.labels = labs;
      out.source = 'vcf';
      contacts.push(out);
    }

    for (var idx = 0; idx < lines.length; idx++) {
      var line = lines[idx];
      if (!asciiTrim(line)) continue;
      var upper = asciiTrim(line).toUpperCase();
      if (upper === 'BEGIN:VCARD') {
        if (cur) {
          warnings.push('Nested BEGIN:VCARD without END:VCARD; previous card skipped.');
        }
        cur = {
          fn: '',
          n: '',
          nickname: '',
          ship: '',
          emails: [],
          phones: [],
          org: '',
          title: '',
          url: '',
          address: '',
          notes: [],
          labels: []
        };
        continue;
      }
      if (upper === 'END:VCARD') {
        if (cur) {
          finishCard(cur);
          cur = null;
        }
        continue;
      }
      if (!cur) continue;

      var prop = parseVCardLine(line);
      if (!prop) continue;

      if (prop.name === 'PHOTO' || prop.name === 'LOGO' || prop.name === 'SOUND' || prop.name === 'KEY') {
        continue;
      }

      var qp = isQuotedPrintable(prop);
      var charset = (prop.params.CHARSET && prop.params.CHARSET[0]) || 'utf-8';
      var rawVal = qp ? decodeQuotedPrintable(prop.value, charset) : prop.value;
      var val = qp ? asciiTrim(rawVal) : asciiTrim(unescapeVCard(rawVal));

      switch (prop.name) {
        case 'FN':
          if (!cur.fn && val) cur.fn = val;
          break;
        case 'N': {
          var nParts = splitVCardEscaped(rawVal, ';').map(asciiTrim);
          var assembled = [nParts[3], nParts[1], nParts[2], nParts[0], nParts[4]]
            .filter(Boolean)
            .join(' ');
          if (!cur.n && assembled) cur.n = assembled;
          break;
        }
        case 'NICKNAME':
          if (!cur.nickname && val) cur.nickname = val;
          break;
        case 'EMAIL':
          if (val) cur.emails.push({ val: val, score: propPriority(prop), idx: cur.emails.length });
          break;
        case 'TEL': {
          var cleanTel = val.replace(/^tel:/i, '');
          if (cleanTel) {
            cur.phones.push({
              val: cleanTel,
              score: propPriority(prop, ['CELL', 'MOBILE']),
              idx: cur.phones.length
            });
          }
          break;
        }
        case 'ORG': {
          var orgParts = splitVCardEscaped(rawVal, ';').map(asciiTrim).filter(Boolean);
          if (!cur.org && orgParts.length) cur.org = orgParts.join(', ');
          break;
        }
        case 'TITLE':
          if (!cur.title && val) cur.title = val;
          break;
        case 'URL':
          if (!cur.url && val) cur.url = val;
          break;
        case 'ADR': {
          var adrParts = splitVCardEscaped(rawVal, ';').map(asciiTrim).filter(Boolean);
          if (!cur.address && adrParts.length) cur.address = adrParts.join(', ');
          break;
        }
        case 'NOTE':
          if (val) cur.notes.push(val);
          break;
        case 'CATEGORIES': {
          var cats = splitVCardEscaped(rawVal, ',');
          for (var ci = 0; ci < cats.length; ci++) {
            var cat = asciiTrim(cats[ci]);
            if (cat) cur.labels.push(cat);
          }
          break;
        }
        case 'X-URBIT':
        case 'X-PATP':
        case 'X-URBIT-SHIP':
          if (!cur.ship && val) cur.ship = extractShipFromValue(val);
          break;
        case 'IMPP': {
          var svc = (prop.params['X-SERVICE-TYPE'] || []).concat(prop.params.TYPE || []).join(',');
          if (/^urbit:/i.test(val) || /urbit/i.test(svc)) {
            if (!cur.ship) cur.ship = extractShipFromValue(val);
          }
          break;
        }
        case 'X-SOCIALPROFILE': {
          var stype = (prop.params.TYPE || []).join(',');
          if (/urbit/i.test(stype) && !cur.ship && val) {
            cur.ship = extractShipFromValue(val);
          }
          break;
        }
        default:
          break;
      }
    }

    if (cur) {
      warnings.push('Unclosed VCARD block at end of file was ignored.');
    }

    return { format: 'vcard', contacts: contacts, warnings: warnings };
  }

  // Detect CSV delimiter (comma, semicolon, or tab) from the first non-empty line
  function detectDelimiter(text) {
    var first = '';
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      if (asciiTrim(lines[i])) {
        first = lines[i];
        break;
      }
    }
    var counts = { ',': 0, ';': 0, '\t': 0 };
    var inQ = false;
    for (var j = 0; j < first.length; j++) {
      var c = first[j];
      if (c === '"') inQ = !inQ;
      else if (!inQ && counts[c] !== undefined) counts[c]++;
    }
    if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
    if (counts[';'] > counts[',']) return ';';
    return ',';
  }

  // RFC 4180 CSV parser returning array of non-empty rows
  function parseCSVRows(text, delim) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    var len = text.length;

    while (i < len) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < len && text[i + 1] === '"') {
            field += '"';
            i += 2;
          } else {
            inQuotes = false;
            i++;
          }
        } else {
          field += ch;
          i++;
        }
      } else if (ch === '"' && field === '') {
        inQuotes = true;
        i++;
      } else if (ch === delim) {
        row.push(field);
        field = '';
        i++;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && i + 1 < len && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else {
        field += ch;
        i++;
      }
    }

    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    return rows.filter(function (r) {
      return r.some(function (cell) { return asciiTrim(cell) !== ''; });
    });
  }

  function normHeader(h) {
    return asciiLower(asciiTrim(h)).replace(/[ \t\r\n_-]+/g, ' ');
  }

  // Null-prototype map prevents headers like "constructor" or "__proto__" matching Object.prototype
  var HEADER_MAP = Object.assign(Object.create(null), {
    'ship': 'ship',
    'urbit': 'ship',
    'urbit ship': 'ship',
    'patp': 'ship',
    '@p': 'ship',
    'urbit id': 'ship',
    'planet': 'ship',

    'nickname': 'nickname',
    'display name': 'nickname',
    'full name': 'nickname',
    'name': 'nickname',
    'fn': 'nickname',
    'formatted name': 'nickname',
    'contact name': 'nickname',

    'first name': 'first_name',
    'given name': 'first_name',
    'middle name': 'middle_name',
    'additional name': 'middle_name',
    'last name': 'last_name',
    'family name': 'last_name',
    'surname': 'last_name',

    'email': 'email',
    'e mail': 'email',
    'email address': 'email',
    'e mail address': 'email',
    'primary email': 'email',
    'e mail 1 value': 'email',
    'email 1 value': 'email',
    'mail': 'email',
    'e mail 2 value': 'email2',
    'email 2 value': 'email2',
    'secondary email': 'email2',

    'phone': 'phone',
    'phone number': 'phone',
    'mobile': 'phone',
    'mobile phone': 'phone',
    'cell': 'phone',
    'cell phone': 'phone',
    'telephone': 'phone',
    'tel': 'phone',
    'primary phone': 'phone',
    'phone 1 value': 'phone',
    'home phone': 'phone2',
    'work phone': 'phone2',
    'phone 2 value': 'phone2',

    'org': 'org',
    'organization': 'org',
    'organization name': 'org',
    'organization 1 name': 'org',
    'company': 'org',
    'employer': 'org',

    'title': 'title',
    'job title': 'title',
    'role': 'title',
    'organization title': 'title',
    'organization 1 title': 'title',

    'url': 'url',
    'website': 'url',
    'website 1 value': 'url',
    'homepage': 'url',
    'web': 'url',

    'address': 'address',
    'street address': 'address',
    'address 1 formatted': 'address',
    'home address': 'address',
    'work address': 'address',

    'notes': 'notes',
    'note': 'notes',
    'bio': 'notes',
    'description': 'notes',
    'comments': 'notes',

    'labels': 'labels',
    'label': 'labels',
    'tags': 'labels',
    'tag': 'labels',
    'categories': 'labels',
    'category': 'labels',
    'groups': 'labels',
    'group membership': 'labels'
  });

  function parseCSV(rawText) {
    var text = stripBom(String(rawText || '')).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (!asciiTrim(text)) return { format: 'csv', contacts: [], headers: [], warnings: [] };

    var delim = detectDelimiter(text);
    var rows = parseCSVRows(text, delim);
    if (!rows.length) return { format: 'csv', contacts: [], headers: [], warnings: [] };

    var headers = rows[0].map(asciiTrim);
    var mapped = headers.map(function (h) {
      var key = normHeader(h);
      return Object.prototype.hasOwnProperty.call(HEADER_MAP, key) ? HEADER_MAP[key] : null;
    });

    var warnings = [];
    if (!mapped.some(Boolean)) {
      warnings.push('No standard contact headers recognized (expected columns like Name, Email, Phone, or Ship).');
      return { format: 'csv', contacts: [], headers: headers, warnings: warnings };
    }

    var contacts = [];
    for (var r = 1; r < rows.length; r++) {
      var cells = rows[r];
      var bag = Object.create(null);
      var altEmails = [];
      var altPhones = [];
      var labelParts = [];

      for (var c = 0; c < mapped.length && c < cells.length; c++) {
        var field = mapped[c];
        if (!field) continue;
        var val = asciiTrim(cells[c]);
        if (!val) continue;

        if (field === 'labels') {
          labelParts = labelParts.concat(splitLabels(val));
        } else if (field === 'email2') {
          altEmails.push(val);
        } else if (field === 'phone2') {
          altPhones.push(val);
        } else if (field === 'email') {
          if (!bag.email) bag.email = val;
          else altEmails.push(val);
        } else if (field === 'phone') {
          if (!bag.phone) bag.phone = val;
          else altPhones.push(val);
        } else if (!bag[field]) {
          bag[field] = val;
        }
      }

      var out = {};
      if (bag.ship) out.ship = normalizeShip(bag.ship);
      var fullName = bag.nickname || [bag.first_name, bag.middle_name, bag.last_name].filter(Boolean).join(' ');
      if (fullName) out.nickname = fullName;

      if (!bag.email && altEmails.length) bag.email = altEmails.shift();
      if (bag.email) out.email = bag.email;
      var seenAltMail = Object.create(null);
      if (out.email) seenAltMail[asciiLower(out.email)] = true;
      var extraMails = [];
      for (var emi = 0; emi < altEmails.length; emi++) {
        var emKey = asciiLower(altEmails[emi]);
        if (!emKey || seenAltMail[emKey]) continue;
        seenAltMail[emKey] = true;
        extraMails.push(altEmails[emi]);
      }
      if (extraMails.length) out.other_emails = extraMails.join(', ');

      if (!bag.phone && altPhones.length) bag.phone = altPhones.shift();
      if (bag.phone) out.phone = bag.phone;
      var seenAltTel = Object.create(null);
      if (out.phone) seenAltTel[normPhone(out.phone) || out.phone] = true;
      var extraPhones = [];
      for (var ti = 0; ti < altPhones.length; ti++) {
        var telKey = normPhone(altPhones[ti]) || altPhones[ti];
        if (!telKey || seenAltTel[telKey]) continue;
        seenAltTel[telKey] = true;
        extraPhones.push(altPhones[ti]);
      }
      if (extraPhones.length) out.other_phones = extraPhones.join(', ');

      if (bag.org) out.org = bag.org;
      if (bag.title) out.title = bag.title;
      if (bag.url) out.url = bag.url;
      if (bag.address) out.address = bag.address;
      if (bag.notes) out.notes = bag.notes;
      var labs = dedupLabels(labelParts);
      if (labs.length) out.labels = labs;
      out.source = 'csv';

      contacts.push(out);
    }

    return { format: 'csv', contacts: contacts, headers: headers, warnings: warnings };
  }

  function detectFormat(text, filename) {
    var name = asciiLower(asciiTrim(filename));
    if (/\.vcf$|\.vcard$/.test(name)) return 'vcard';
    if (/\.csv$|\.tsv$/.test(name)) return 'csv';
    if (/^[ \t\r\n]*BEGIN:VCARD\b/im.test(stripBom(String(text || '')))) return 'vcard';
    return 'csv';
  }

  function parseContacts(text, filename) {
    var fmt = detectFormat(text, filename);
    return fmt === 'vcard' ? parseVCard(text) : parseCSV(text);
  }

  function mergePreview(oldObj, incObj) {
    var merged = Object.assign({}, oldObj);
    var changed = false;
    var keys = Object.keys(incObj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === 'ship' || k === 'id') continue;
      if (k === 'labels') {
        var oldL = splitLabels(merged.labels || []);
        var incL = splitLabels(incObj.labels || []);
        var uni = dedupLabels(oldL.concat(incL));
        if (uni.length !== oldL.length) {
          merged.labels = uni;
          changed = true;
        }
      } else if (k === 'source') {
        if (!Object.prototype.hasOwnProperty.call(merged, 'source') && incObj.source) {
          merged.source = incObj.source;
          changed = true;
        }
      } else {
        var cur = merged[k];
        if (k === 'nickname' && merged.name != null && merged.name !== '') continue;
        if ((cur == null || cur === '') && incObj[k] != null && incObj[k] !== '') {
          merged[k] = incObj[k];
          changed = true;
        }
      }
    }
    return { merged: merged, changed: changed };
  }

  function overwritePreview(oldObj, incObj) {
    var out = Object.assign({}, oldObj);
    Object.keys(incObj).forEach(function (k) {
      if (k === 'ship' || k === 'id') return;
      out[k] = incObj[k];
    });
    return out;
  }

  function buildBookIndex(bkMap) {
    var idx = {
      byEmail: Object.create(null),
      byPhone: Object.create(null),
      byName: Object.create(null)
    };
    var ids = Object.keys(bkMap).sort();
    for (var i = 0; i < ids.length; i++) {
      indexPut(idx, ids[i], bkMap[ids[i]]);
    }
    return idx;
  }

  function indexRemove(idx, id, oldDoc) {
    var ems = allEmails(oldDoc);
    for (var i = 0; i < ems.length; i++) {
      if (idx.byEmail[ems[i]] === id) delete idx.byEmail[ems[i]];
    }
    var phs = allPhones(oldDoc);
    for (var j = 0; j < phs.length; j++) {
      if (idx.byPhone[phs[j]] === id) delete idx.byPhone[phs[j]];
    }
  }

  function indexPut(idx, id, doc) {
    var ems = allEmails(doc);
    for (var i = 0; i < ems.length; i++) {
      if (!idx.byEmail[ems[i]]) idx.byEmail[ems[i]] = id;
    }
    var phs = allPhones(doc);
    for (var j = 0; j < phs.length; j++) {
      if (!idx.byPhone[phs[j]]) idx.byPhone[phs[j]] = id;
    }
    var nm = normName(doc && doc.nickname);
    if (nm) {
      var bucket = idx.byName[nm] || [];
      if (bucket.indexOf(id) < 0) {
        bucket.push(id);
        bucket.sort();
        idx.byName[nm] = bucket;
      }
    }
  }

  function findBookMatch(inc, hintId, bkMap, idx) {
    if (hintId && Object.prototype.hasOwnProperty.call(bkMap, hintId)) {
      return { id: hintId, by: 'id' };
    }
    var incMails = allEmails(inc);
    for (var i = 0; i < incMails.length; i++) {
      if (idx.byEmail[incMails[i]]) return { id: idx.byEmail[incMails[i]], by: 'email' };
    }
    var incTels = allPhones(inc);
    for (var j = 0; j < incTels.length; j++) {
      if (idx.byPhone[incTels[j]]) return { id: idx.byPhone[incTels[j]], by: 'phone' };
    }
    var incName = normName(inc.nickname);
    if (!incName) return null;
    var cands = idx.byName[incName] || [];
    var incHasContact = incMails.length > 0 || incTels.length > 0;
    for (var k = 0; k < cands.length; k++) {
      var cid = cands[k];
      var doc = bkMap[cid];
      if (!doc || normName(doc.nickname) !== incName) continue;
      var docHasContact = allEmails(doc).length > 0 || allPhones(doc).length > 0;
      // If both sides carry email or phone and did not match above, treat as distinct people
      if (incHasContact && docHasContact) continue;
      return { id: cid, by: 'name' };
    }
    return null;
  }

  // Classify parsed contacts against existing store + within-batch duplicates
  function classifyImport(parsedContacts, existing, options) {
    existing = existing || {};
    options = options || {};
    var mode = options.mode || 'skip';
    if (mode !== 'skip' && mode !== 'merge' && mode !== 'overwrite') mode = 'skip';
    var me = normalizeShip(existing.me || '');
    var extraLabels = splitLabels(options.extraLabel || '');
    var excluded = options.excluded || {};

    var ovMap = Object.create(null);
    Object.keys(existing.overlays || {}).forEach(function (k) {
      ovMap[normalizeShip(k)] = Object.assign({}, existing.overlays[k]);
    });
    var bkMap = Object.create(null);
    var usedIds = Object.create(null);
    Object.keys(existing.book || {}).forEach(function (k) {
      bkMap[k] = Object.assign({}, existing.book[k]);
      usedIds[k] = true;
    });
    var idx = buildBookIndex(bkMap);

    var rows = [];
    var counts = { create: 0, update: 0, skip: 0, excluded: 0, invalid: 0, total: 0 };

    for (var i = 0; i < (parsedContacts || []).length; i++) {
      counts.total++;
      var raw = parsedContacts[i] || {};
      var contact = Object.assign({}, raw);
      if (extraLabels.length) {
        contact.labels = dedupLabels((contact.labels || []).concat(extraLabels));
      }
      if (excluded[i]) {
        rows.push({
          index: i,
          contact: contact,
          target: contact.ship ? 'overlay' : 'book',
          action: 'excluded',
          excluded: true,
          reason: 'Unchecked'
        });
        counts.excluded++;
        continue;
      }

      // Reject non-string non-null ship values (matching Hoon sanitize-contact)
      if (
        Object.prototype.hasOwnProperty.call(contact, 'ship') &&
        contact.ship != null &&
        typeof contact.ship !== 'string'
      ) {
        counts.invalid++;
        rows.push({
          index: i,
          contact: contact,
          target: 'invalid',
          action: 'invalid',
          reason: 'Invalid ship value'
        });
        continue;
      }

      // Promote 'name' to 'nickname' if absent (matching Hoon sanitize-contact)
      if (!asciiTrim(contact.nickname) && asciiTrim(contact.name)) {
        contact.nickname = asciiTrim(contact.name);
        delete contact.name;
      }

      var rawShip = asciiTrim(contact.ship);
      if (rawShip) {
        if (!isValidShipSyntax(rawShip)) {
          counts.invalid++;
          rows.push({
            index: i,
            contact: contact,
            target: 'invalid',
            action: 'invalid',
            reason: 'Invalid ship name'
          });
          continue;
        }
        var ship = normalizeShip(rawShip);
        contact.ship = ship;
        if (me && ship === me) {
          counts.skip++;
          rows.push({
            index: i,
            contact: contact,
            target: 'overlay',
            action: 'skip',
            reason: 'Own ship'
          });
          continue;
        }
        var exOv = ovMap[ship];
        if (!exOv) {
          ovMap[ship] = overwritePreview({}, contact);
          counts.create++;
          rows.push({
            index: i,
            contact: contact,
            target: 'overlay',
            action: 'create',
            reason: 'New ship contact'
          });
        } else if (mode === 'skip') {
          counts.skip++;
          rows.push({
            index: i,
            contact: contact,
            target: 'overlay',
            action: 'skip',
            reason: 'Duplicate ship (' + ship + ')'
          });
        } else if (mode === 'merge') {
          var mr = mergePreview(exOv, contact);
          if (mr.changed) {
            ovMap[ship] = mr.merged;
            counts.update++;
            rows.push({
              index: i,
              contact: contact,
              target: 'overlay',
              action: 'merge',
              reason: 'Merge into ' + ship
            });
          } else {
            counts.skip++;
            rows.push({
              index: i,
              contact: contact,
              target: 'overlay',
              action: 'skip',
              reason: 'No new fields for ' + ship
            });
          }
        } else {
          ovMap[ship] = overwritePreview(exOv, contact);
          counts.update++;
          rows.push({
            index: i,
            contact: contact,
            target: 'overlay',
            action: 'overwrite',
            reason: 'Overwrite matching fields on ' + ship
          });
        }
        continue;
      }

      // Non-ship address book contact
      if (!asciiTrim(contact.nickname) && !asciiTrim(contact.email) && !asciiTrim(contact.phone)) {
        counts.invalid++;
        rows.push({
          index: i,
          contact: contact,
          target: 'invalid',
          action: 'invalid',
          reason: 'Missing name, email, and phone'
        });
        continue;
      }

      var hintId = validBookId(asciiTrim(contact.id)) ? asciiTrim(contact.id) : '';
      var hit = findBookMatch(contact, hintId, bkMap, idx);
      if (!hit) {
        var nid = nextBookId(contact, hintId, usedIds);
        var cleanDoc = overwritePreview({}, contact);
        bkMap[nid] = cleanDoc;
        usedIds[nid] = true;
        indexPut(idx, nid, cleanDoc);
        counts.create++;
        rows.push({
          index: i,
          contact: contact,
          target: 'book',
          action: 'create',
          reason: 'New contact'
        });
      } else {
        // Weak name-only match never drives destructive overwrite; downgrade to merge
        var effMode = (mode === 'overwrite' && hit.by === 'name') ? 'merge' : mode;
        if (effMode === 'skip') {
          counts.skip++;
          rows.push({
            index: i,
            contact: contact,
            target: 'book',
            action: 'skip',
            reason: 'Duplicate (' + hit.by + ')'
          });
        } else if (effMode === 'merge') {
          var bm = mergePreview(bkMap[hit.id], contact);
          if (bm.changed) {
            indexRemove(idx, hit.id, bkMap[hit.id]);
            bkMap[hit.id] = bm.merged;
            indexPut(idx, hit.id, bm.merged);
            counts.update++;
            rows.push({
              index: i,
              contact: contact,
              target: 'book',
              action: 'merge',
              reason: mode === 'overwrite' && hit.by === 'name'
                ? 'Merge (name-only match kept safe)'
                : 'Merge (matched ' + hit.by + ')'
            });
          } else {
            counts.skip++;
            rows.push({
              index: i,
              contact: contact,
              target: 'book',
              action: 'skip',
              reason: 'Already up to date'
            });
          }
        } else {
          var updatedDoc = overwritePreview(bkMap[hit.id], contact);
          indexRemove(idx, hit.id, bkMap[hit.id]);
          bkMap[hit.id] = updatedDoc;
          indexPut(idx, hit.id, updatedDoc);
          counts.update++;
          rows.push({
            index: i,
            contact: contact,
            target: 'book',
            action: 'overwrite',
            reason: 'Overwrite (matched ' + hit.by + ')'
          });
        }
      }
    }

    return { rows: rows, counts: counts };
  }

  return {
    MAX_BATCH: MAX_BATCH,
    detectFormat: detectFormat,
    decodeFileBytes: decodeFileBytes,
    parseVCard: parseVCard,
    parseCSV: parseCSV,
    parseContacts: parseContacts,
    classifyImport: classifyImport,
    isValidShipSyntax: isValidShipSyntax,
    normalizeShip: normalizeShip,
    normEmail: normEmail,
    normPhone: normPhone,
    normName: normName,
    slugify: slugify,
    decodeQuotedPrintable: decodeQuotedPrintable
  };
});
