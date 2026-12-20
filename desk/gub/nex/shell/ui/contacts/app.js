// contacts: the shell's people record, read and written through the
// kernel's namespace api. A poke to main.sig writes; a peek reads.
//
// Both sides are facets. share/<group>/profile.json is what we publish to
// one usergroup; profiles/<ship>/<group>/profile.json is what one of
// THEIR groups told us, kept apart so the page can show where two of
// their groups disagree. The union is a view the ship computes.
//
// Imported non-ship contacts live under book/<id>.json so standard vCard
// (.vcf) and CSV address books work alongside Urbit ship overlays without
// polluting the ship-only /api/overlays map.

var API = '/grubbery/api';
var BALL = 'apps/shell/contacts';
var MAX_FILE_BYTES = 2 * 1024 * 1024;
var MAX_CHUNK_BYTES = 1500 * 1024;
var PREVIEW_PAGE_SIZE = 200;
var me = '';
var people = {};   // ship (no sig) -> {profile, facets, clashes, overlay}
var overlayShips = {}; // ship (no sig) -> true when an overlay file exists on ship
var book = {};     // id -> non-ship contact object
var facets = {};   // group path -> the profile published to it
var groups = [];   // this ship's usergroups, for the facet picker
var importInFlight = false;
var importLastFocus = null;

var importState = {
  filename: '',
  format: '',
  contacts: [],
  warnings: [],
  excluded: {},    // index -> true if user unchecked row
  visibleLimit: PREVIEW_PAGE_SIZE
};

function status(t) { document.getElementById('status').textContent = t || ''; }

function poke(body) {
  return fetch(API + '/poke/' + BALL + '/main.sig?blot=/json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(function(r) { return r.ok; });
}

function json(url) {
  return fetch(url).then(function(r) { return r.ok ? r.json() : null; })
    .catch(function() { return null; });
}

function load() {
  status('loading');
  return fetch('/~/host').then(function(r) { return r.text(); }).then(function(h) {
    me = h.trim().replace(/^~/, '');
    document.getElementById('me-ship').textContent = '~' + me;
    return Promise.all([
      json('/grubbery/contacts/api/facets'),
      json('/apps/grubbery/groups.json')
    ]);
  }).then(function(fg) {
    facets = fg[0] || {};
    groups = fg[1] || [];
    var dl = document.getElementById('group-list');
    dl.innerHTML = '';
    groups.forEach(function(g) {
      var o = document.createElement('option'); o.value = g; dl.appendChild(o);
    });
    // what each ship told each of ITS groups, kept apart, plus overlays and book
    return Promise.all([
      json('/grubbery/contacts/api/peers'),
      json('/grubbery/contacts/api/overlays'),
      json('/grubbery/contacts/api/book')
    ]);
  }).then(function(pob) {
    var peers = pob[0] || {}, overs = pob[1] || {};
    book = pob[2] || {};
    people = {};
    overlayShips = {};
    Object.keys(peers).forEach(function(k) {
      var s = k.replace(/^~/, '');
      people[s] = { profile: peers[k].profile || {}, facets: peers[k].facets || {},
                    clashes: peers[k].clashes || {}, overlay: {} };
    });
    Object.keys(overs).forEach(function(k) {
      var s = k.replace(/^~/, '');
      overlayShips[s] = true;
      if (!people[s]) people[s] = { profile: {}, facets: {}, clashes: {} };
      people[s].overlay = overs[k] || {};
    });
    render();
    if (importState.contacts.length) renderImportPreview();
    status('');
  }).catch(function() { status('could not load'); });
}

// after a poke the writer has to land; read back a moment later
function reload() { setTimeout(load, 400); }

function esc(s) {
  var d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

// a form of key/value fields over an object, with a row to add a key
function fieldForm(form, obj, onSave, saveLabel) {
  form.innerHTML = '';
  var keys = Object.keys(obj);
  keys.forEach(function(k) {
    var l = document.createElement('label'); l.textContent = k; form.appendChild(l);
    var i = document.createElement('input'); i.name = k;
    i.value = Array.isArray(obj[k]) ? obj[k].join(', ') : (obj[k] == null ? '' : String(obj[k]));
    form.appendChild(i);
  });
  var nk = document.createElement('div'); nk.className = 'newkey';
  nk.innerHTML = '<input placeholder="field" name="__k"><input placeholder="value" name="__v">';
  form.appendChild(nk);
  var act = document.createElement('div'); act.className = 'actions';
  var save = document.createElement('button'); save.type = 'submit'; save.className = 'primary';
  save.textContent = saveLabel; act.appendChild(save);
  form.appendChild(act);
  // a field that came in as a list goes back out as one; 'labels' is a
  // list even when it is empty and has no shape of its own yet
  function val(k, v) {
    if (k !== 'labels' && !Array.isArray(obj[k])) return v;
    return v.split(',').map(function(x) { return x.trim(); }).filter(Boolean);
  }
  form.onsubmit = function(e) {
    e.preventDefault();
    var out = {};
    keys.forEach(function(k) {
      var v = form.elements[k].value;
      if (v === '') return;
      out[k] = val(k, v);
    });
    var k = form.elements['__k'].value.trim(), v = form.elements['__v'].value;
    if (k) out[k] = val(k, v);
    onSave(out);
  };
}

function renderFacets() {
  var el = document.getElementById('facets');
  el.innerHTML = '';
  var names = Object.keys(facets).sort();
  if (!names.length) {
    el.innerHTML = '<div class="empty">no facets yet. name a group above to publish one.</div>';
    return;
  }
  names.forEach(function(g) {
    var card = document.createElement('div'); card.className = 'facet';
    var head = document.createElement('div'); head.className = 'facet-head';
    head.innerHTML = '<span class="facet-group">' + esc(g) + '</span>' +
      '<span class="muted">' + (g === '/public' ? 'every ship' : 'the ships in this group') + '</span>';
    card.appendChild(head);
    var f = document.createElement('form'); f.className = 'fields';
    fieldForm(f, Object.assign({ name: '' }, facets[g]), function(out) {
      status('saving');
      poke({ action: 'facet', group: g, profile: out }).then(reload);
    }, 'Save');
    var del = document.createElement('button'); del.type = 'button'; del.className = 'danger';
    del.textContent = 'Unpublish'; del.onclick = function() {
      status('unpublishing');
      poke({ action: 'facet', group: g, remove: true }).then(reload);
    };
    f.querySelector('.actions').appendChild(del);
    card.appendChild(f);
    el.appendChild(card);
  });
}

function renderShipCard(s) {
  var p = people[s];
  var name = p.overlay.nickname || p.overlay.name || p.profile.nickname || p.profile.name || '~' + s;
  var card = document.createElement('div'); card.className = 'person person-ship-card';
  var row = document.createElement('div'); row.className = 'person-row';
  row.innerHTML =
    '<span class="person-name">' + esc(name) + '</span>' +
    '<span class="person-ship">~' + esc(s) + '</span>' +
    '<span class="person-labels">' +
      (p.overlay.labels || []).map(function(l) { return '<span class="label">' + esc(l) + '</span>'; }).join('') +
    '</span>';
  row.onclick = function() { card.classList.toggle('open'); };
  card.appendChild(row);
  var body = document.createElement('div'); body.className = 'person-body';
  var grpNames = Object.keys(p.facets || {}).sort();
  var clashes = p.clashes || {};
  var pk = Object.keys(p.profile);
  body.innerHTML = '<h3>their profile</h3>' +
    (pk.length
      ? '<div class="profile-kv">' + pk.map(function(k) {
          return '<span class="k' + (clashes[k] ? ' clash' : '') + '">' + esc(k) + '</span>' +
            '<span>' + esc(p.profile[k]) + '</span>';
        }).join('') + '</div>'
      : '<div class="muted">nothing read yet</div>') +
    // the whole point of keeping the facets apart: two of their groups
    // told us different things about the same key
    (Object.keys(clashes).length
      ? '<div class="clashes"><b>they do not say the same thing to everyone</b>' +
        Object.keys(clashes).sort().map(function(k) {
          return '<div class="clash-row"><span class="k clash">' + esc(k) + '</span>' +
            Object.keys(clashes[k]).sort().map(function(g) {
              return '<span class="clash-v"><span class="me-group">' + esc(g) + '</span> ' +
                esc(clashes[k][g]) + '</span>';
            }).join('') + '</div>';
        }).join('') + '</div>'
      : '') +
    (grpNames.length
      ? '<h3>what each of their groups was told</h3>' +
        grpNames.map(function(g) {
          var f = p.facets[g] || {};
          return '<div class="their-facet"><span class="me-group">' + esc(g) + '</span>' +
            '<span class="muted">' + Object.keys(f).length + ' fields</span></div>';
        }).join('')
      : '');
  // the groups THEY have you in, as they told you: what +pull asks for
  var pull = document.createElement('form'); pull.className = 'pull';
  var gi = document.createElement('input');
  gi.value = (p.overlay.groups || ['/public']).join(', ');
  gi.placeholder = '/public';
  gi.spellcheck = false;
  var pb = document.createElement('button'); pb.type = 'submit'; pb.textContent = 'Fetch profile';
  pull.appendChild(gi);
  pull.appendChild(pb);
  pull.onsubmit = function(e) {
    e.preventDefault();
    var gs = gi.value.split(',').map(function(x) { return x.trim(); }).filter(Boolean);
    if (!gs.length) gs = ['/public'];
    status('fetching');
    var ov = Object.assign({}, p.overlay, { groups: gs });
    poke({ action: 'set', ship: '~' + s, overlay: ov }).then(function() {
      return poke({ action: 'pull', ship: '~' + s, groups: gs });
    }).then(function(ok) { status(ok ? '' : 'refused'); reload(); });
  };
  body.appendChild(pull);
  var oh = document.createElement('h3'); oh.textContent = 'your overlay';
  body.appendChild(oh);
  var f = document.createElement('form'); f.className = 'fields';
  var ovSeed = Object.prototype.hasOwnProperty.call(p.overlay, 'nickname')
    ? Object.assign({ nickname: '', labels: [] }, p.overlay)
    : Object.assign({ name: '', labels: [] }, p.overlay);
  fieldForm(f, ovSeed, function(out) {
    status('saving');
    poke({ action: 'set', ship: '~' + s, overlay: out }).then(reload);
  }, 'Save');
  var del = document.createElement('button'); del.type = 'button'; del.className = 'danger';
  del.textContent = 'Remove'; del.onclick = function() {
    status('removing');
    poke({ action: 'del', ship: '~' + s }).then(reload);
  };
  f.querySelector('.actions').appendChild(del);
  body.appendChild(f);
  card.appendChild(body);
  return card;
}

function renderBookCard(id) {
  var c = book[id] || {};
  var name = c.nickname || c.name || c.email || c.phone || id;
  var metaParts = [];
  if (c.email && c.email !== name) metaParts.push(c.email);
  if (c.phone && c.phone !== name) metaParts.push(c.phone);
  if (c.org) metaParts.push(c.org);
  var card = document.createElement('div'); card.className = 'person person-book-card';
  var row = document.createElement('div'); row.className = 'person-row';
  row.innerHTML =
    '<span class="person-name">' + esc(name) + '</span>' +
    (metaParts.length ? '<span class="person-meta">' + esc(metaParts.join(' · ')) + '</span>' : '') +
    '<span class="person-labels">' +
      (Array.isArray(c.labels) ? c.labels : []).map(function(l) {
        return '<span class="label">' + esc(l) + '</span>';
      }).join('') +
    '</span>';
  row.onclick = function() { card.classList.toggle('open'); };
  card.appendChild(row);
  var body = document.createElement('div'); body.className = 'person-body';
  var h = document.createElement('h3'); h.textContent = 'contact details';
  body.appendChild(h);
  var f = document.createElement('form'); f.className = 'fields';
  var seed = Object.assign({ nickname: '', email: '', phone: '', org: '', notes: '', labels: [] }, c);
  fieldForm(f, seed, function(out) {
    status('saving');
    poke({ action: 'set-book', id: id, contact: out }).then(reload);
  }, 'Save');
  var del = document.createElement('button'); del.type = 'button'; del.className = 'danger';
  del.textContent = 'Remove'; del.onclick = function() {
    status('removing');
    poke({ action: 'del-book', id: id }).then(reload);
  };
  f.querySelector('.actions').appendChild(del);
  body.appendChild(f);
  card.appendChild(body);
  return card;
}

function render() {
  renderFacets();

  var el = document.getElementById('people');
  el.innerHTML = '';

  var items = [];
  Object.keys(people).filter(function(s) { return s !== me; }).forEach(function(s) {
    var p = people[s];
    var label = p.overlay.nickname || p.overlay.name || p.profile.nickname || p.profile.name || s;
    items.push({ kind: 'ship', key: s, sort: label.toLowerCase() });
  });
  Object.keys(book).forEach(function(id) {
    var c = book[id] || {};
    var label = c.nickname || c.name || c.email || c.phone || id;
    items.push({ kind: 'book', key: id, sort: label.toLowerCase() });
  });
  items.sort(function(a, b) {
    if (a.sort < b.sort) return -1;
    if (a.sort > b.sort) return 1;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });

  if (!items.length) {
    el.innerHTML = '<div class="empty">nobody yet. add a ship or import a vCard/CSV file above.</div>';
    return;
  }
  items.forEach(function(it) {
    el.appendChild(it.kind === 'ship' ? renderShipCard(it.key) : renderBookCard(it.key));
  });
}

// --- Contact import flow (vCard .vcf and CSV) ---

function importHelper() {
  return window.grubberyContactsImport || null;
}

function showImportMsg(msg) {
  var box = document.getElementById('import-msg');
  if (!msg) {
    box.textContent = '';
    box.classList.add('hidden');
  } else {
    box.textContent = msg;
    box.classList.remove('hidden');
  }
}

function showImportResult(msg) {
  var box = document.getElementById('import-result');
  if (!msg) {
    box.textContent = '';
    box.classList.add('hidden');
  } else {
    box.textContent = msg;
    box.classList.remove('hidden');
  }
}

function existingSnapshot() {
  var ovs = {};
  Object.keys(overlayShips).forEach(function(s) {
    ovs['~' + s] = (people[s] && people[s].overlay) || {};
  });
  return { me: me ? '~' + me : '', overlays: ovs, book: book };
}

function badgeMeta(action) {
  if (action === 'create') return { cls: 'badge-create', label: 'New' };
  if (action === 'merge') return { cls: 'badge-merge', label: 'Merge' };
  if (action === 'overwrite') return { cls: 'badge-overwrite', label: 'Overwrite' };
  if (action === 'invalid') return { cls: 'badge-invalid', label: 'Invalid' };
  if (action === 'excluded') return { cls: 'badge-skip', label: 'Excluded' };
  return { cls: 'badge-skip', label: 'Skip' };
}

function currentImportOptions() {
  return {
    mode: document.getElementById('import-mode').value || 'skip',
    extraLabel: document.getElementById('import-tag').value || '',
    excluded: importState.excluded
  };
}

function renderImportPreview() {
  var imp = importHelper();
  var controls = document.getElementById('import-controls');
  var preview = document.getElementById('import-preview');
  var submitBtn = document.getElementById('import-submit');

  if (!imp || !importState.contacts.length) {
    controls.classList.add('hidden');
    preview.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Import';
    return;
  }

  controls.classList.remove('hidden');
  preview.classList.remove('hidden');

  var opts = currentImportOptions();
  var plan = imp.classifyImport(importState.contacts, existingSnapshot(), opts);

  var selectedActionable = 0;
  var tbody = document.getElementById('import-tbody');
  tbody.innerHTML = '';

  plan.rows.forEach(function(row) {
    var isInvalid = row.action === 'invalid';
    var checked = !isInvalid && !importState.excluded[row.index];
    if (checked && (row.action === 'create' || row.action === 'merge' || row.action === 'overwrite')) {
      selectedActionable++;
    }
  });

  var visibleRows = plan.rows.slice(0, importState.visibleLimit);
  visibleRows.forEach(function(row) {
    var c = row.contact;
    var isInvalid = row.action === 'invalid';
    var checked = !isInvalid && !importState.excluded[row.index];

    var tr = document.createElement('tr');
    if (!checked || row.action === 'skip') tr.className = 'row-muted';

    var tdCheck = document.createElement('td');
    tdCheck.className = 'col-check';
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = checked;
    cb.disabled = isInvalid;
    cb.setAttribute('data-idx', String(row.index));
    cb.onchange = function() {
      if (cb.checked) delete importState.excluded[row.index];
      else importState.excluded[row.index] = true;
      renderImportPreview();
    };
    tdCheck.appendChild(cb);
    tr.appendChild(tdCheck);

    var title = c.nickname || c.ship || c.email || c.phone || '(unnamed)';
    var subParts = [];
    if (c.ship && c.ship !== title) subParts.push(c.ship);
    if (c.org) subParts.push(c.org);
    var tdName = document.createElement('td');
    tdName.innerHTML = '<div class="import-name">' + esc(title) + '</div>' +
      (subParts.length ? '<div class="import-sub">' + esc(subParts.join(' · ')) + '</div>' : '');
    tr.appendChild(tdName);

    var detParts = [];
    if (c.email) detParts.push(c.email);
    if (c.phone) detParts.push(c.phone);
    var labelsHtml = (c.labels || []).map(function(l) {
      return '<span class="label">' + esc(l) + '</span>';
    }).join(' ');
    var tdDet = document.createElement('td');
    tdDet.innerHTML = (detParts.length ? '<div>' + esc(detParts.join(' · ')) + '</div>' : '') +
      (labelsHtml ? '<div>' + labelsHtml + '</div>' : '');
    tr.appendChild(tdDet);

    var bm = badgeMeta(row.action);
    var tdStat = document.createElement('td');
    tdStat.innerHTML = '<span class="badge ' + bm.cls + '">' + esc(bm.label) + '</span>' +
      '<span class="badge-reason">' + esc(row.reason) + '</span>';
    tr.appendChild(tdStat);

    tbody.appendChild(tr);
  });

  var moreBox = document.getElementById('import-more');
  if (moreBox) {
    if (plan.rows.length > visibleRows.length) {
      moreBox.classList.remove('hidden');
      document.getElementById('import-more-text').textContent =
        'Showing ' + visibleRows.length + ' of ' + plan.rows.length + ' contacts';
    } else {
      moreBox.classList.add('hidden');
    }
  }

  var sumEl = document.getElementById('import-summary');
  var pills = [];
  if (importState.filename) {
    pills.push('<span class="muted">' + esc(importState.filename) + ' (' + esc(importState.format.toUpperCase()) + ')</span>');
  } else if (importState.format) {
    pills.push('<span class="muted">' + esc(importState.format.toUpperCase()) + '</span>');
  }
  pills.push('<span class="badge badge-create">' + plan.counts.create + ' new</span>');
  if (plan.counts.update) {
    pills.push('<span class="badge badge-merge">' + plan.counts.update + ' update</span>');
  }
  if (plan.counts.skip) {
    pills.push('<span class="badge badge-skip">' + plan.counts.skip + ' skip</span>');
  }
  if (plan.counts.excluded) {
    pills.push('<span class="badge badge-skip">' + plan.counts.excluded + ' excluded</span>');
  }
  if (plan.counts.invalid) {
    pills.push('<span class="badge badge-invalid">' + plan.counts.invalid + ' invalid</span>');
  }
  sumEl.innerHTML = pills.join('');

  showImportMsg(importState.warnings.join(' '));
  submitBtn.disabled = selectedActionable === 0;
  submitBtn.textContent = selectedActionable === 1
    ? 'Import 1 contact'
    : (selectedActionable > 1 ? 'Import ' + selectedActionable + ' contacts' : 'Nothing to import');
}

function loadImportText(text, filename) {
  var imp = importHelper();
  if (!imp) {
    showImportMsg('Import parser is unavailable.');
    return;
  }
  showImportResult('');
  if (!text || !text.trim()) {
    importState = { filename: '', format: '', contacts: [], warnings: [], excluded: {}, visibleLimit: PREVIEW_PAGE_SIZE };
    showImportMsg('The selected input is empty.');
    renderImportPreview();
    return;
  }
  var byteLen = (typeof TextEncoder !== 'undefined')
    ? new TextEncoder().encode(text).length
    : text.length;
  if (byteLen > MAX_FILE_BYTES) {
    importState = { filename: '', format: '', contacts: [], warnings: [], excluded: {}, visibleLimit: PREVIEW_PAGE_SIZE };
    showImportMsg('Input is too large (max 2 MB).');
    renderImportPreview();
    return;
  }
  var parsed = imp.parseContacts(text, filename || '');
  importState = {
    filename: filename || '',
    format: parsed.format || '',
    contacts: parsed.contacts || [],
    warnings: parsed.warnings || [],
    excluded: {},
    visibleLimit: PREVIEW_PAGE_SIZE
  };
  if (!importState.contacts.length) {
    showImportMsg(importState.warnings.join(' ') || 'No contacts found in this file.');
  } else {
    showImportMsg(importState.warnings.join(' '));
  }
  renderImportPreview();
}

function readImportFile(file) {
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    showImportMsg('File is too large (max 2 MB).');
    return;
  }
  var imp = importHelper();
  if (typeof file.arrayBuffer === 'function' && imp && typeof imp.decodeFileBytes === 'function') {
    file.arrayBuffer().then(function(buf) {
      loadImportText(imp.decodeFileBytes(new Uint8Array(buf)), file.name);
    }).catch(function() { showImportMsg('Could not read file.'); });
    return;
  }
  if (typeof file.text === 'function') {
    file.text().then(function(txt) { loadImportText(txt, file.name); })
      .catch(function() { showImportMsg('Could not read file.'); });
    return;
  }
  var reader = new FileReader();
  reader.onload = function() {
    if (reader.result instanceof ArrayBuffer && imp && typeof imp.decodeFileBytes === 'function') {
      loadImportText(imp.decodeFileBytes(new Uint8Array(reader.result)), file.name);
    } else {
      loadImportText(String(reader.result || ''), file.name);
    }
  };
  reader.onerror = function() { showImportMsg('Could not read file.'); };
  if (typeof reader.readAsArrayBuffer === 'function') reader.readAsArrayBuffer(file);
  else reader.readAsText(file);
}

function resetImportPanel() {
  importState = { filename: '', format: '', contacts: [], warnings: [], excluded: {}, visibleLimit: PREVIEW_PAGE_SIZE };
  document.getElementById('import-file').value = '';
  document.getElementById('import-paste').value = '';
  document.getElementById('import-tag').value = '';
  showImportMsg('');
  renderImportPreview();
}

function openImportPanel() {
  var panel = document.getElementById('import-panel');
  if (!panel) return;
  if (panel.classList.contains('hidden')) {
    importLastFocus = (typeof document !== 'undefined' && document.activeElement) ? document.activeElement : null;
  }
  panel.classList.remove('hidden');
  if (typeof panel.focus === 'function') panel.focus();
}

function closeImportPanel(force) {
  if (importInFlight && force !== true) return;
  var panel = document.getElementById('import-panel');
  if (panel) panel.classList.add('hidden');
  resetImportPanel();
  var prev = importLastFocus;
  importLastFocus = null;
  if (prev && typeof prev.focus === 'function') prev.focus();
  else {
    var openBtn = document.getElementById('open-import');
    if (openBtn && typeof openBtn.focus === 'function') openBtn.focus();
  }
}

function buildImportChunks(contacts, maxCount, maxBytes) {
  var chunks = [];
  var cur = [];
  var curBytes = 32; // wrapper overhead for {"mode":"overwrite","contacts":[]}
  for (var i = 0; i < contacts.length; i++) {
    var item = contacts[i];
    var itemJson = JSON.stringify(item);
    var itemBytes = (typeof TextEncoder !== 'undefined')
      ? new TextEncoder().encode(itemJson).length + 1
      : itemJson.length + 1;
    if (cur.length > 0 && (cur.length >= maxCount || curBytes + itemBytes > maxBytes)) {
      chunks.push(cur);
      cur = [];
      curBytes = 32;
    }
    cur.push(item);
    curBytes += itemBytes;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

function submitImport() {
  var imp = importHelper();
  if (importInFlight || !imp || !importState.contacts.length) return;
  var opts = currentImportOptions();
  var plan = imp.classifyImport(importState.contacts, existingSnapshot(), opts);
  var payloadContacts = [];
  plan.rows.forEach(function(row) {
    if (row.action === 'invalid') return;
    if (importState.excluded[row.index]) return;
    payloadContacts.push(row.contact);
  });
  if (!payloadContacts.length) return;

  var chunks = buildImportChunks(payloadContacts, imp.MAX_BATCH, MAX_CHUNK_BYTES);

  importInFlight = true;
  var btn = document.getElementById('import-submit');
  btn.disabled = true;
  btn.textContent = 'Importing...';
  status('importing contacts');
  showImportMsg('');

  var totals = { created: 0, updated: 0, skipped: 0, invalid: 0, total: 0 };
  var completedChunks = 0;

  function sendChunk(idx) {
    if (idx >= chunks.length) return Promise.resolve(totals);
    if (chunks.length > 1) {
      status('importing batch ' + (idx + 1) + ' of ' + chunks.length);
    }
    return fetch('/grubbery/contacts/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: opts.mode, contacts: chunks[idx] })
    }).then(function(r) {
      return r.json().catch(function() { return {}; }).then(function(data) {
        if (!r.ok) {
          throw new Error((data && data.error) || ('Import failed (HTTP ' + r.status + ')'));
        }
        totals.created += data.created || 0;
        totals.updated += data.updated || 0;
        totals.skipped += data.skipped || 0;
        totals.invalid += data.invalid || 0;
        totals.total += data.total || 0;
        completedChunks++;
        return sendChunk(idx + 1);
      });
    });
  }

  sendChunk(0).then(function(sum) {
    importInFlight = false;
    var parts = [];
    parts.push((sum.created || 0) + ' added');
    if (sum.updated) parts.push(sum.updated + ' updated');
    if (sum.skipped) parts.push(sum.skipped + ' skipped');
    if (sum.invalid) parts.push(sum.invalid + ' invalid');
    showImportResult('Import complete: ' + parts.join(', ') + '.');
    closeImportPanel(true);
    return load();
  }).catch(function(err) {
    importInFlight = false;
    var msg = (err && err.message) || 'Import failed.';
    if (completedChunks > 0) {
      msg = 'Stopped after batch ' + completedChunks + ' of ' + chunks.length +
        ' (' + totals.created + ' added, ' + totals.updated + ' updated): ' + msg;
      load();
    }
    showImportMsg(msg);
    status('');
    renderImportPreview();
  });
}

document.getElementById('facet-form').onsubmit = function(e) {
  e.preventDefault();
  var g = document.getElementById('facet-group').value.trim() || '/public';
  if (g[0] !== '/') g = '/' + g;
  if (facets[g]) { status('that group already has a facet'); return; }
  status('publishing to ' + g);
  poke({ action: 'facet', group: g, profile: { name: '' } }).then(function(ok) {
    if (!ok) { status('refused'); return; }
    document.getElementById('facet-group').value = '';
    reload();
  });
};

document.getElementById('sync-ames').onclick = function() {
  status('importing peers');
  poke({ action: 'sync-ames' }).then(function(ok) { status(ok ? '' : 'refused'); reload(); });
};

document.getElementById('add-form').onsubmit = function(e) {
  e.preventDefault();
  var ship = document.getElementById('add-ship').value.trim();
  if (!ship) return;
  if (ship[0] !== '~') ship = '~' + ship;
  status('adding');
  poke({ action: 'set', ship: ship, overlay: {} }).then(function(ok) {
    if (!ok) { status('refused'); return; }
    document.getElementById('add-ship').value = '';
    reload();
  });
};

document.getElementById('open-import').onclick = function() {
  var panel = document.getElementById('import-panel');
  if (panel.classList.contains('hidden')) openImportPanel();
  else closeImportPanel();
};
document.getElementById('import-close').onclick = function() { closeImportPanel(); };
document.getElementById('import-cancel').onclick = function() { closeImportPanel(); };
document.getElementById('import-choose').onclick = function() {
  document.getElementById('import-file').click();
};
document.getElementById('import-file').onchange = function(e) {
  var files = e.target && e.target.files;
  if (files && files[0]) readImportFile(files[0]);
};

var dropEl = document.getElementById('import-drop');
dropEl.addEventListener('dragover', function(e) {
  e.preventDefault();
  dropEl.classList.add('drag-over');
});
dropEl.addEventListener('dragleave', function() {
  dropEl.classList.remove('drag-over');
});
dropEl.addEventListener('drop', function(e) {
  e.preventDefault();
  dropEl.classList.remove('drag-over');
  var files = e.dataTransfer && e.dataTransfer.files;
  if (files && files[0]) readImportFile(files[0]);
});

document.getElementById('import-paste-toggle').onclick = function() {
  document.getElementById('import-paste-wrap').classList.toggle('hidden');
};
document.getElementById('import-parse-btn').onclick = function() {
  loadImportText(document.getElementById('import-paste').value, '');
};
document.getElementById('import-mode').onchange = renderImportPreview;
document.getElementById('import-tag').oninput = renderImportPreview;
document.getElementById('import-select-all').onclick = function() {
  importState.excluded = {};
  renderImportPreview();
};
document.getElementById('import-select-none').onclick = function() {
  importState.excluded = {};
  for (var i = 0; i < importState.contacts.length; i++) importState.excluded[i] = true;
  renderImportPreview();
};
var moreBtn = document.getElementById('import-more-btn');
if (moreBtn) {
  moreBtn.onclick = function() {
    importState.visibleLimit += PREVIEW_PAGE_SIZE;
    renderImportPreview();
  };
}
document.getElementById('import-submit').onclick = submitImport;
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', function(e) {
    if (!e || e.key !== 'Escape') return;
    var panel = document.getElementById('import-panel');
    if (panel && !panel.classList.contains('hidden')) {
      e.preventDefault();
      closeImportPanel();
    }
  });
}

load();
