// states: put a thing in one of three places, and watch the claim go stale.
//
// Each thing is tracked on a clock that ticks at indices, and a word is good
// for the tick it was said in. Running a clock takes the rule kinds, which are
// hoon, so the ship computes where each thing stands and when its tick gives
// out; this file renders that and nothing more.
//
// There is no fourth state: ok, not known, or not ok. Exactly one mark is lit,
// and it is where the thing stands now.

const BASE = '/grubbery/states';

const els = {
  whams: document.getElementById('whams'),
  empty: document.getElementById('empty'),
  summary: document.getElementById('summary'),
  error: document.getElementById('error'),
  form: document.getElementById('add'),
  name: document.getElementById('name'),
};

// The record as last read, plus the offset between the ship's clock and this
// browser's: every later `now` comes from here, not from Date alone.
let whams = [];
let skew = 0;

// false until the first read lands, so an empty list is not mistaken for one
// that has nothing in it
let loaded = false;

// ---- the wire's dates and durations --------------------------------------

// The page needs no date format at all: the ship sends milliseconds since
// 1970, the same as Date, which is what /lib/calendar's +recur-json does.

// ms since epoch -> the value a datetime-local input wants, which is local
function localValue(ms) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60e3);
  return d.toISOString().slice(0, 16);
}

const UNITS = { d: 86400e3, h: 3600e3, m: 60e3, s: 1000 };

// `~d1`, `~h6`, `~d1.h2.m3` -> ms. The group after `..` is sub-second, which
// is below anything shown here.
function readDur(text) {
  const body = String(text).replace(/^~/, '').split('..')[0];
  let ms = 0;
  for (const part of body.split('.')) {
    const m = /^([dhms])(\d+)$/.exec(part);
    if (m) ms += UNITS[m[1]] * Number(m[2]);
  }
  return ms;
}

// A span in the largest unit that still says something true about it.
function span(ms) {
  const mins = Math.round(ms / 60e3);
  if (mins < 1) return 'under a minute';
  if (mins < 60) return count(mins, 'minute');
  const hours = Math.round(mins / 60);
  if (hours < 24) return count(hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 14) return count(days, 'day');
  const weeks = Math.round(days / 7);
  if (weeks < 9) return count(weeks, 'week');
  return count(Math.round(days / 30), 'month');
}

function count(n, unit) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

// ---- where a thing stands ------------------------------------------------

function now() {
  return Date.now() + skew;
}

// 'ok' | 'bad' | 'unknown'. The ship has already run the clock, so a word
// whose tick has passed arrives as null and needs no arithmetic here.
function standing(t) {
  if (t.ok === null) return 'unknown';
  return t.ok ? 'ok' : 'bad';
}

const ORDER = { unknown: 0, bad: 1, ok: 2 };

// How long a thing has stood where it stands: since the moment it was put
// there, which is what the list sorts on.
function since(t) {
  return Math.max(0, now() - t.at);
}

// What the row says under the name: where it stands, and either how long it
// has stood there or how long is left before its clock comes round.
const WORD = { ok: 'ok', bad: 'not ok', unknown: 'not known' };

function told(t) {
  const where = standing(t);
  if (where === 'unknown') return `${WORD[where]} for ${span(since(t))}`;
  return WORD[where];
}

// The moment the next timer falls, to the minute. A row shows it outright
// rather than only as a distance: "Mon 14 Dec, 16:44" answers when, which a
// countdown makes you work out.
function moment(ms) {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ---- clocks ---------------------------------------------------------------

// A kind's args are its own business, so each is read and written in one place
// here. Times are minutes after midnight, which is what the kinds take.

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function minsOf(hhmm) {
  const [h, m] = String(hhmm || '09:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function hhmmOf(mins) {
  const n = Number(mins) || 0;
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

// The zone a clock gets by default: the one this browser is in, which is an
// IANA name — the same names pytz knows on the ship.
function hereZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (err) {
    return '';
  }
}

// What a thing says about when it comes round, in a line.
function ruleSays(c) {
  if (c === null) return 'no timer';
  const a = c.args || {};
  const at = a.at === undefined ? '' : ` at ${hhmmOf(a.at)}`;
  switch (c.kind) {
    case 'every':
      // the anchor fixes the time of day, but it belongs in the editor —
      // a summary that carries it reads as noise
      return `every ${span(Number(a.period || 0) * 60e3)}`;
    case 'daily':
      return `every day${at}`;
    case 'weekly': {
      const days = (a.days || []).map((d) => d[0].toUpperCase() + d.slice(1)).join(', ');
      return days ? `${days}${at}` : `no days chosen${at}`;
    }
    case 'monthly':
      return `day ${a.day || 1} of each month${at}`;
    default:
      return c.kind;
  }
}

// ---- talking to the ship -------------------------------------------------

// ---- waiting --------------------------------------------------------------

// Every change is a round trip to the ship, so the control that started it
// says so until it comes back. A labelled button swaps its label; an icon
// button has no room for one and pulses instead.
async function whileBusy(button, label, act) {
  const was = [...button.childNodes];
  button.disabled = true;
  button.classList.add('busy');
  button.replaceChildren(spinner(), ...(label === null ? [] : [document.createTextNode(` ${label}`)]));
  try {
    return await act();
  } finally {
    button.disabled = false;
    button.classList.remove('busy');
    button.replaceChildren(...was);
  }
}

function spinner() {
  const s = document.createElement('span');
  s.className = 'spinner';
  return s;
}

function fail(err) {
  els.error.textContent = String(err && err.message ? err.message : err);
  els.error.hidden = false;
}

async function load() {
  const res = await fetch(`${BASE}/data`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`could not read the record (${res.status})`);
  const body = await res.json();

  skew = body.now_ms - Date.now();

  whams = (body.whams || []).map((t) => ({
    id: t.id,
    name: t.name,
    ok: t.ok === undefined ? null : t.ok,
    at: t.at_ms,
    until: t.until_ms === null || t.until_ms === undefined ? null : t.until_ms,
    idx: Number(t.idx) || 0,
    rule: t.rule || null,
  }));

  loaded = true;
  els.error.hidden = true;
  render();
  wake();
  if (editingId !== null) paintEditor();
}

// A thing changes where it stands when its tick gives out, and that is the
// ship's answer to recompute — so the page comes back exactly then, rather
// than polling for a moment it already knows.
let waking = null;

function wake() {
  if (waking !== null) clearTimeout(waking);
  const next = whams
    .map((t) => t.until)
    .filter((u) => u !== null && u > now())
    .sort((a, b) => a - b)[0];
  if (next === undefined) return;
  waking = setTimeout(() => load().catch(fail), Math.min(next - now() + 1000, 2 ** 31 - 1));
}

async function command(body) {
  const res = await fetch(`${BASE}/do`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  await load();
}

// ---- the list ------------------------------------------------------------

function render() {
  const sorted = whams.slice().sort((a, b) => {
    const byStanding = ORDER[standing(a)] - ORDER[standing(b)];
    return byStanding !== 0 ? byStanding : since(b) - since(a);
  });

  els.whams.replaceChildren(...sorted.map(row));
  els.empty.hidden = loaded && whams.length > 0;
  els.empty.classList.toggle('loading', !loaded);
  if (loaded) els.empty.replaceChildren(document.createTextNode('Nothing here yet.'));
  else els.empty.replaceChildren(spinner());

  const counts = { ok: 0, bad: 0, unknown: 0 };
  for (const t of whams) counts[standing(t)] += 1;
  els.summary.textContent = whams.length
    ? `${counts.unknown} not known · ${counts.bad} not ok · ${counts.ok} ok`
    : '';
}

function row(t) {
  const li = document.createElement('li');
  li.className = standing(t);

  const what = document.createElement('span');
  what.className = 'what';

  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'name';
  name.textContent = t.name;
  name.title = 'Edit';
  name.addEventListener('click', () => openEditor(t));

  const under = document.createElement('span');
  under.className = 'told';
  under.textContent = [
    told(t),
    t.until === null ? null : moment(t.until),
    ruleSays(t.rule),
  ].filter((part) => part !== null).join(' · ');

  what.append(name, under);

  const acts = document.createElement('span');
  acts.className = 'acts';
  acts.append(
    mark(t, true, 'ok', '✓', 'Mark ok'),
    mark(t, null, 'unknown', '?', 'Mark not known'),
    mark(t, false, 'bad', '✕', 'Mark not ok'),
    drop(t),
  );

  li.append(what, acts);
  return li;
}

// One of the three places a thing can be put. The one it stands in is filled
// in, so the row always shows exactly one — a word that has run out lights
// the unknown mark, because that is where the thing now is.
function mark(t, ok, cls, glyph, title) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `mark ${cls}`;
  b.title = title;
  b.textContent = glyph;
  if (standing(t) === cls) b.classList.add('said');
  wire(b, () => command({ do: 'say', id: t.id, ok }));
  return b;
}

function drop(t) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'drop';
  b.title = 'Delete';
  b.append(trashIcon());
  b.addEventListener('click', () => askForget(t));
  return b;
}

function trashIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M6 2h4v1h3v1.5H3V3h3V2zM4.5 6h7l-.6 8H5.1L4.5 6zm2 1.5l.3 5h.8l-.3-5h-.8zm3 0l-.3 5h.8l.3-5h-.8z',
  );
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

function wire(b, act) {
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await act();
    } catch (err) {
      fail(err);
    } finally {
      b.disabled = false;
    }
  });
}

// ---- the editor -----------------------------------------------------------

const ed = {
  dialog: document.getElementById('edit'),
  title: document.getElementById('editTitle'),
  close: document.getElementById('editClose'),
  tabs: [...document.querySelectorAll('#edit [role="tab"]')],
  panes: { state: document.getElementById('paneState'), timer: document.getElementById('paneTimer') },
  name: document.getElementById('editName'),
  marks: document.getElementById('editMarks'),
  said: document.getElementById('editSaid'),
  kind: document.getElementById('editKind'),
  period: document.getElementById('editPeriod'),
  at: document.getElementById('editAt'),
  days: document.getElementById('rowDays'),
  day: document.getElementById('editDay'),
  zone: document.getElementById('editZone'),
  start: document.getElementById('editStart'),
  idx: document.getElementById('editIdx'),
  when: document.getElementById('timerWhen'),
  into: document.getElementById('timerIn'),
  rows: {
    every: document.getElementById('rowPeriod'),
    start: document.getElementById('rowStart'),
    at: document.getElementById('rowAt'),
    days: document.getElementById('rowDays'),
    day: document.getElementById('rowDay'),
    zone: document.getElementById('rowZone'),
    idx: document.getElementById('groupIdx'),
  },
  forget: document.getElementById('editForget'),
  cancel: document.getElementById('editCancel'),
  save: document.getElementById('editSave'),
};

// the id the editor is open on; the thing itself is looked up fresh, so a
// change made from inside the dialog is reflected rather than held stale
let editingId = null;

function editingThing() {
  return whams.find((t) => t.id === editingId) || null;
}

ed.tabs.forEach((tab) => {
  tab.addEventListener('click', () => showTab(tab.dataset.tab));
});

function showTab(which) {
  for (const tab of ed.tabs) tab.setAttribute('aria-selected', String(tab.dataset.tab === which));
  for (const [key, pane] of Object.entries(ed.panes)) pane.hidden = key !== which;
}

// Each kind uses a different set of rows, and only a kind with a wall-clock
// time needs a zone — a fixed period is real time and has none to place.
// Each rule uses a different set of rows. Only a rule with a wall-clock time
// needs a zone, and only a rule at all has an instance to index into it.
const ROWS = {
  none: [],
  every: ['every', 'start', 'idx'],
  daily: ['at', 'zone', 'idx'],
  weekly: ['days', 'at', 'zone', 'idx'],
  monthly: ['day', 'at', 'zone', 'idx'],
};

function showRows() {
  const wanted = ROWS[ed.kind.value] || [];
  for (const [key, row] of Object.entries(ed.rows)) row.hidden = !wanted.includes(key);
}

ed.kind.addEventListener('change', showRows);

function openEditor(t) {
  editingId = t.id;
  const a = (t.rule && t.rule.args) || {};
  ed.name.value = t.name;
  ed.kind.value = t.rule === null ? 'none' : (ROWS[t.rule.kind] ? t.rule.kind : 'every');
  ed.period.value = String(a.period || 1440);
  ed.at.value = hhmmOf(a.at === undefined ? 540 : a.at);
  ed.day.value = String(a.day || 1);
  ed.zone.value = (t.rule && t.rule.zone) || hereZone();
  ed.idx.value = String(t.idx);
  ed.start.value = localValue(t.rule ? t.rule.start_ms : Date.now());
  for (const box of ed.days.querySelectorAll('input')) {
    box.checked = (a.days || []).includes(box.value);
  }
  showRows();
  showTab('state');
  paintEditor();
  ed.dialog.showModal();
}

// What the dialog shows about the thing as it stands, as opposed to what is
// being edited in the fields.
function paintEditor() {
  const t = editingThing();
  if (t === null) return;
  ed.title.textContent = t.name;
  ed.said.textContent = told(t);
  ed.marks.replaceChildren(
    mark(t, true, 'ok', '✓', 'Mark ok'),
    mark(t, null, 'unknown', '?', 'Mark not known'),
    mark(t, false, 'bad', '✕', 'Mark not ok'),
  );
  // the armed timer, as a moment and as a distance from now
  if (t.until === null) {
    ed.when.textContent = 'Not set';
    ed.into.textContent = 'nothing ahead';
  } else {
    ed.when.textContent = moment(t.until);
    ed.into.textContent = `in ${span(t.until - now())}`;
  }
}

// The clock the editor is describing. Only the chosen kind's fields are read,
// so a leftover value from another kind never rides along.
function editorRule() {
  const kind = ed.kind.value;
  if (kind === 'none') return null;
  const zone = ed.zone.value.trim();
  const at = minsOf(ed.at.value);
  if (kind === 'every') {
    const args = { period: Number(ed.period.value) };
    if (!ed.start.value) return { kind, args };
    return { kind, args, start_ms: new Date(ed.start.value).getTime() };
  }
  if (kind === 'daily') return { kind, args: { at }, zone };
  if (kind === 'monthly') return { kind, args: { day: Number(ed.day.value), at }, zone };
  const days = [...ed.days.querySelectorAll('input')].filter((b) => b.checked).map((b) => b.value);
  return { kind, args: { days, at }, zone };
}

// A clock is only changed when it actually differs: a reclock starts the thing
// over at not-known, which is the wrong thing to do to a mere rename.
function sameRule(a, b) {
  const key = (c) => (c === null ? 'none' : JSON.stringify([c.kind, c.args, c.zone || '', c.start_ms || 0]));
  return key(a) === key(b);
}

function closeEditor() {
  ed.dialog.close();
  editingId = null;
}

// the same question the row's delete asks, from inside the editor
ed.forget.addEventListener('click', () => {
  const t = editingThing();
  if (t !== null) askForget(t);
});

ed.cancel.addEventListener('click', closeEditor);
ed.close.addEventListener('click', closeEditor);
ed.dialog.addEventListener('close', () => { editingId = null; });

ed.save.addEventListener('click', async () => {
  const t = editingThing();
  if (t === null) return;
  const name = ed.name.value.trim();
  const rule = editorRule();
  if (rule !== null && rule.kind === 'weekly' && rule.args.days.length === 0) {
    showTab('timer');
    fail(new Error('Choose at least one day.'));
    return;
  }
  try {
    await whileBusy(ed.save, 'Saving', async () => {
      if (name && name !== t.name) await command({ do: 'rename', id: t.id, name });
      // a rule change re-arms from occurrence 0, so an instance set in the
      // same breath is applied after it and wins
      const reruled = !sameRule(rule, t.rule);
      if (reruled) await command({ do: 'rerule', id: t.id, rule });
      const instance = Number(ed.idx.value);
      if (rule !== null && Number.isFinite(instance)
          && (reruled ? instance !== 0 : instance !== t.idx)) {
        await command({ do: 'reindex', id: t.id, instance });
      }
    });
    closeEditor();
  } catch (err) {
    fail(err);
  }
});

// ---- forgetting -----------------------------------------------------------

const ask = {
  dialog: document.getElementById('confirm'),
  what: document.getElementById('confirmWhat'),
  no: document.getElementById('confirmNo'),
  yes: document.getElementById('confirmYes'),
};

// which thing the question is about
let asking = null;

function askForget(t) {
  asking = t;
  ask.what.textContent = t.name;
  ask.dialog.showModal();
}

ask.no.addEventListener('click', () => {
  ask.dialog.close();
  asking = null;
});

ask.yes.addEventListener('click', async () => {
  if (asking === null) return;
  const t = asking;
  try {
    await whileBusy(ask.yes, 'Deleting', () => command({ do: 'forget', id: t.id }));
    ask.dialog.close();
    asking = null;
    if (editingId === t.id) closeEditor();
  } catch (err) {
    fail(err);
  }
});

els.form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = els.name.value.trim();
  if (!name) return;
  const button = els.form.querySelector('button[type="submit"]');
  try {
    await whileBusy(button, 'Adding', () =>
      command({ do: 'add', name, rule: null }));
    els.name.value = '';
  } catch (err) {
    fail(err);
  }
});

// Re-drawn on a short beat so the countdowns move, re-read on a long one for
// changes made somewhere else. The turn of a tick is handled by +wake, which
// is exact and does not wait for either.
render();
load().catch(fail);
setInterval(render, 10e3);
setInterval(() => load().catch(fail), 120e3);
