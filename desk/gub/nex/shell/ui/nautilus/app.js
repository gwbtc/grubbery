// rooms: a ship you walk through.
//
// The whole ship arrives in one read — a handful of rooms and the doors
// between them — so moving is a change of what is drawn, not a page load.
// That is the point: a door should feel like a door.
//
// A door is an unordered pair kept by the ship, so a room's neighbours are
// derived here rather than stored anywhere: every door that names it.
//
// There are two views, the plan and the room you are standing in, and they are
// pages: /grubbery/nautilus is the plan, /grubbery/nautilus/s/<room> is
// standing in one. Walking through a door changes the url, because which room
// you are in is where you are.

const BASE = '/grubbery/nautilus';

// ---- a phone, or not -------------------------------------------------------

// ---- where you are, as a url ----------------------------------------------

// The url is the whole of where you are: a reload lands back in the same room,
// the back button walks back through the doors, and a room can be linked to.
// No other spelling is a room, so /s/ keeps a room's name out of the way of
// every route the nexus has now or grows later.
const AT_ROOM = new RegExp(`^${BASE}/s/([^/]+)/?$`);

function urlRoom() {
  const at = location.pathname.match(AT_ROOM);
  return at === null ? null : decodeURIComponent(at[1]);
}

function urlFor(which) {
  return which === 'room' && here !== null ? `${BASE}/s/${here}` : BASE;
}

const els = {
  room: document.getElementById('room'),
  title: document.getElementById('title'),
  holds: document.getElementById('holds'),
  ways: document.getElementById('ways'),
  pins: document.getElementById('kept-rooms'),
  floorRooms: document.getElementById('floor-rooms'),
  notes: document.getElementById('note-list'),
  kept: document.getElementById('kept'),
  viewer: document.getElementById('viewer'),
  error: document.getElementById('error'),
};

// the house as last read, and the room being stood in
let rooms = [];
let doors = [];
let notes = [];
let here = urlRoom();
let arrived = false;        // the ship has been read at least once

// The url already says you are standing in a room, so the page is laid out
// as a room from the first paint: the bar along the bottom, the workspace
// filling the rest, the room's name where its name goes. Waiting on the ship
// to confirm what it is called is no reason to show a different page in the
// meantime -- that showed the bar at the top of an empty white room until
// the read landed, which on a busy ship is a long look at something broken.
if (here !== null) els.title.textContent = here;

function fail(err) {
  els.error.textContent = String(err && err.message ? err.message : err);
  els.error.hidden = false;
}

// ---- the ship being read or told something ---------------------------------

// One count for everything that waits on the ship -- the first read of all
// and every telling after it -- so there is one thing that says the ship is
// being waited on, and it is the wave round the plan.
let busy = 0;

function waiting(on) {
  busy += on ? 1 : -1;
  if (busy === 1 && on) {
    map.classList.add('busy');
    startWave();
  }
  if (busy <= 0) {
    busy = 0;
    map.classList.remove('busy');
    stopWave();
  }
}

async function load() {
  // the ship is read again every minute, and most of what follows is meant
  // to run every time. One thing is not: where a phone STANDS is decided on
  // arrival, and only then
  const first = !arrived;
  waiting(true);
  let body;
  try {
    const res = await fetch(`${BASE}/data`, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`could not read the ship (${res.status})`);
    body = await res.json();
    arrived = true;
  } finally {
    waiting(false);
  }
  rooms = body.rooms || [];
  doors = body.doors || [];
  floors = body.floors || [];
  notes = body.notes || [];
  settleFace();
  els.error.hidden = true;
  if (here === null || !roomNamed(here)) here = (rooms[0] || {}).name || null;
  // A narrow screen lands STANDING IN A ROOM, not on the plan. The plan is a
  // graph of every room at once and it only reads at width: fitted to a phone
  // it keeps the whole shape and shrinks the labels past reading, which is the
  // one thing a map must not do. A room is already the seat -- one address
  // filling the window, the bar the way out -- so the phone gets the view the
  // page already has, and reaches the plan by going to it like the desktop
  // does. Decided on arrival, because that is when +here first names a room
  // -- and ONLY on arrival: this runs again every minute, and a phone that
  // had walked to the map was carried off it on the next read.
  if (first && showing === 'ship' && here !== null && narrow()) show('room', false);
  // a url naming a room that is not there stands you in the first one, and
  // says so rather than leaving the url claiming otherwise
  if (showing === 'room' && here !== urlRoom()) history.replaceState(null, '', urlFor('room'));
  // the room is drawn from what this nexus holds; the whams are another
  // nexus's and a side panel's worth of it, so they arrive when they arrive
  // rather than the room waiting on a read it does not depend on
  repaint();
  readWhams().then(repaint).catch(() => {});
  if (showing === 'ship' && !looked) aim();
  settle();
}

// everything the page shows, drawn from what the page holds
function repaint() {
  draw();
  if (doorway.dialog.open) paintDoorway();
  if (mover.dialog.open) paintMover();
  if (showing === 'ship') drawPlan();
}

// ---- the wave --------------------------------------------------------------

// A sine run round the edge of what is on screen, as the one sign that the
// ship is being told something. Drawn as a path rather than a dashed stroke
// so it is an actual wave: every point on the border pushed in or out by a
// sine of how far along it is, and the phase moved each frame.
const WAVE = { amp: 9, waves: 26, swell: 7, line: 5, turn: 34, step: 3 };

let wavePhase = 0;
let waving = null;
let wavePath = document.getElementById('wave');


function drawWave() {
  if (wavePath === null) return;

  // Measured in screen pixels, so the wave is the same size whatever the
  // window has made of the map, and set in far enough that the crests and the
  // thickness of the line they are drawn with both stay inside the edge.
  const unit = perPx();
  const amp = WAVE.amp * unit;
  const wide = (WAVE.line / 2) * unit;
  const pad = amp + wide + 2 * unit;

  const x0 = view.x + pad;
  const y0 = view.y + pad;
  const w = Math.max(view.w - pad * 2, 1);
  const h = Math.max(view.h - pad * 2, 1);

  // The border as one closed curve with rounded corners. Square corners made
  // the direction the wave is pushed in turn ninety degrees between one
  // sample and the next, which is what pinched them; on an arc it turns a
  // little at a time.
  const r = Math.min(WAVE.turn * unit, w / 3, h / 3);
  const across = w - 2 * r;
  const down = h - 2 * r;
  const bend = (Math.PI / 2) * r;
  const runs = [
    { len: across, x: x0 + r, y: y0, dx: 1, dy: 0, nx: 0, ny: -1 },
    { len: bend, cx: x0 + w - r, cy: y0 + r, from: -Math.PI / 2 },
    { len: down, x: x0 + w, y: y0 + r, dx: 0, dy: 1, nx: 1, ny: 0 },
    { len: bend, cx: x0 + w - r, cy: y0 + h - r, from: 0 },
    { len: across, x: x0 + w - r, y: y0 + h, dx: -1, dy: 0, nx: 0, ny: 1 },
    { len: bend, cx: x0 + r, cy: y0 + h - r, from: Math.PI / 2 },
    { len: down, x: x0, y: y0 + h - r, dx: 0, dy: -1, nx: -1, ny: 0 },
    { len: bend, cx: x0 + r, cy: y0 + r, from: Math.PI },
  ];
  const round = runs.reduce((t, e) => t + e.len, 0);

  // A stroke is one width all the way along, so the line is drawn as a ribbon
  // instead: the far side out, the near side back, and the ground between
  // them filled. The width is then free to swell and thin.
  const mid = [];
  const thick = [];
  let along = 0;

  for (const e of runs) {
    const n = Math.max(2, Math.round(e.len / (WAVE.step * unit)));
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      const d = along + t * e.len;

      let px;
      let py;
      let nx;
      let ny;
      if (e.cx === undefined) {
        px = e.x + e.dx * e.len * t;
        py = e.y + e.dy * e.len * t;
        nx = e.nx;
        ny = e.ny;
      } else {
        const turn = e.from + (Math.PI / 2) * t;
        nx = Math.cos(turn);
        ny = Math.sin(turn);
        px = e.cx + nx * r;
        py = e.cy + ny * r;
      }

      const a = Math.sin((d / round) * WAVE.waves * Math.PI * 2 + wavePhase) * amp;
      // the swell rides a slower wave than the one it is drawn on, so the
      // thick of the line does not land on the crest every time
      const swell = 0.5 + 0.5 * Math.sin(
        (d / round) * WAVE.swell * Math.PI * 2 + wavePhase * 0.55 + 1.1,
      );
      const half = wide * (0.34 + 0.66 * swell);

      mid.push([px + nx * a, py + ny * a]);
      thick.push(half);
    }
    along += e.len;
  }

  // Squared to the line itself rather than to the border it rides. Offsetting
  // along the border's normal foreshortens the ribbon wherever the wave is
  // steepest -- which is at every zero crossing -- and pinches it to nothing
  // there, so the line reads as broken at its most regular points.
  const out = [];
  const back = [];
  const count = mid.length;
  for (let i = 0; i < count; i += 1) {
    const before = mid[(i - 1 + count) % count];
    const after = mid[(i + 1) % count];
    const tx = after[0] - before[0];
    const ty = after[1] - before[1];
    const run = Math.hypot(tx, ty) || 1;
    const px = ty / run;          // outward, for a loop walked clockwise
    const py = -tx / run;
    const half = thick[i];
    out.push([(mid[i][0] + px * half).toFixed(2), (mid[i][1] + py * half).toFixed(2)]);
    back.push([(mid[i][0] - px * half).toFixed(2), (mid[i][1] - py * half).toFixed(2)]);
  }
  back.reverse();

  // Two closed loops rather than one strip walked out and back. A strip has
  // to be capped at each end, and both ends of this one land in the same
  // place, so the caps crossed and left a spur in the corner. Wound the
  // opposite way, the inner loop takes itself back out of the fill and what
  // is left is the ribbon.
  const edge = (ps) => ps.map((p) => p.join(',')).join('L');
  wavePath.setAttribute('d', `M${edge(out)}ZM${edge(back)}Z`);
}

function startWave() {
  if (waving !== null) return;
  const tick = () => {
    wavePhase += 0.14;
    drawWave();
    waving = requestAnimationFrame(tick);
  };
  waving = requestAnimationFrame(tick);
}

function stopWave() {
  if (waving === null) return;
  cancelAnimationFrame(waving);
  waving = null;
}

// Every telling of the ship is drawn before the ship is told, and the read
// that follows puts right anything the ship did differently. A change you
// made is a change you should see, not a change you should wait for.
async function command(body) {
  waiting(true);
  foresee(body);
  repaint();
  try {
    const res = await fetch(`${BASE}/do`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      // what was drawn was wrong, so the ship is read before it is reported
      await load().catch(() => {});
      throw new Error(await res.text());
    }
    await load();
  } finally {
    waiting(false);
  }
}

// whether a door is the one between these two rooms, either way round
function joins(d, x, y) {
  return (d.a === x && d.b === y) || (d.a === y && d.b === x);
}

// The same change the ship is about to be told, made here. Each case says
// what the nexus does for that command, so the two can be read against each
// other; anything not named here is simply drawn when the read comes back.
function foresee(body) {
  switch (body.do) {
    case 'make': {
      if (roomNamed(body.name) !== null) return;   // the ship would skip it too
      const room = { title: body.name, ...(body.room || {}), name: body.name };
      rooms = [...rooms, room].sort((x, y) => x.name.localeCompare(y.name));
      return;
    }
    case 'rename': {
      rooms = rooms.map((r) => (r.name === body.was ? { ...r, name: body.now } : r));
      doors = doors.map((d) => ({
        ...d,
        a: d.a === body.was ? body.now : d.a,
        b: d.b === body.was ? body.now : d.b,
      }));
      if (here === body.was) here = body.now;
      if (mounted === body.was) mounted = body.now;
      return;
    }
    case 'decorate':
      // the decor is the room, but the arrangement is not in the decor: it
      // lives beside it and rides in with the room. Taking the decor as the
      // whole room dropped the workspace from the page's own copy, so the
      // next walk into that room restored nothing until the ship was read
      // again.
      rooms = rooms.map((r) => (
        r.name === body.name
          ? { ...body.decor, name: body.name, ...(r.workspace === undefined ? {} : { workspace: r.workspace }) }
          : r
      ));
      return;
    case 'demolish':
      // a room's doors go with it, as they do on the ship
      rooms = rooms.filter((r) => r.name !== body.name);
      doors = doors.filter((d) => d.a !== body.name && d.b !== body.name);
      return;
    case 'dig':
      if (body.a === body.b) return;
      // one pair per two rooms: digging again relabels rather than doubling
      doors = [...doors.filter((d) => !joins(d, body.a, body.b)),
        { a: body.a, b: body.b, label: body.label || '' }];
      return;
    case 'seal':
      doors = doors.filter((d) => !joins(d, body.a, body.b));
      return;
    case 'floor': {
      const was = floors.find((f) => f.name === body.name);
      floors = was === undefined
        ? [...floors, { name: body.name, title: body.title, grid: '' }]
        : floors.map((f) => (f.name === body.name ? { ...f, title: body.title } : f));
      return;
    }
    case 'refloor': {
      const named = body.order
        .map((n) => floors.find((f) => f.name === n))
        .filter((f) => f !== undefined);
      floors = [...named, ...floors.filter((f) => !body.order.includes(f.name))];
      return;
    }
    case 'raze': {
      const stack = floorNames();
      const at = stack.indexOf(body.name);
      if (at < 0 || stack.length < 2) return;
      // its rooms go to the floor below, laid out there afresh
      const onto = at === 0 ? stack[1] : stack[at - 1];
      rooms = rooms.map((r) => {
        if (r.floor !== body.name) return r;
        const { places, ...rest } = r;
        return { ...rest, floor: onto };
      });
      floors = floors.filter((f) => f.name !== body.name);
      return;
    }
    default:
  }
}

// +asDecor: the room as the ship should keep it, with these fields changed.
//
// A decorate replaces room.json outright, so everything the room is goes
// back -- but not everything that rides in with a room is the room. The name
// is the directory it lives in, and the ship reads it off that; the
// arrangement is workspace.json's, kept beside room.json rather than in it.
// Spreading the room whole wrote both of them in, so every room.json carried
// a copy of its own panes, stale from the moment it landed.
function asDecor(room, more) {
  const { name, workspace, ...rest } = room;
  return { ...rest, ...(more || {}) };
}

// +tally: a count as the bar shows it. Nothing to count is nothing to say,
// so a badge with no number in it does not appear at all -- the list behind
// the button says "no doors out of this room" better than a nought does.
function tally(el, n) {
  document.getElementById(el).textContent = n === 0 ? '' : String(n);
}

// +lost: a room whose decor file has gone. It is still a place -- its
// doors, its arrangement and its files are all there -- so it is still on
// the map and still somewhere you can stand; it just cannot say what it
// looked like until the file is written again.
function lost(room) {
  return room !== null && room.lost === true;
}

// what a room is called, for anywhere that names one it is not drawing
function titleOf(name) {
  const r = roomNamed(name);
  return r === null ? name : (r.title || r.name);
}

function roomNamed(name) {
  return rooms.find((r) => r.name === name) || null;
}

// Every door that names this room, and which room it leads to. The pair is
// unordered, so a door is read from whichever side you are standing on.
function exits(name) {
  return doors
    .filter((d) => d.a === name || d.b === name)
    .map((d) => ({ to: d.a === name ? d.b : d.a, label: d.label }))
    .filter((e) => roomNamed(e.to) !== null)
    .sort((x, y) => x.to.localeCompare(y.to));
}

// ---- standing in a room ---------------------------------------------------

function draw() {
  const room = here === null ? null : roomNamed(here);
  if (room === null) {
    // a ship that has not been read yet is not an empty ship: saying so
    // would be the page inventing an answer it does not have
    if (!arrived) {
      els.title.textContent = here === null ? '\u2026' : here;
      return;
    }
    // what the house has to say belongs to the name, not to the door button:
    // #holds is an icon and its #holdsAt count, so writing a sentence into it
    // replaced both -- the text landed on top of the title, and the count span
    // was gone for good, leaving +tally nothing to write to afterwards
    els.title.textContent = 'An empty house';
    els.title.title = 'There is nowhere to stand yet. Open the plan and add a room.';
    return;
  }

  els.title.textContent = room.title || room.name;
  els.title.title = '';
  els.room.classList.toggle('lost', lost(room));
  bar.el.classList.toggle('lost', lost(room));
  if (lost(room)) {
    els.holds.title = `${room.name}: its room.json is missing`;
  }
  dress(room);
  viewing(room);
  // a door and a number, and a star and a number: what the bar has room for
  // is the count, and the icon says what is being counted
  const out = exits(room.name);
  tally('holdsAt', out.length);
  els.holds.title = chordFor(
    out.length === 1 ? '1 door out of this room' : `${out.length} doors out of this room`,
    'room-doors');

  // the room says which face it is shown on, and a walk through a door is a
  // change of room: the face follows without being written back as a choice
  if (faceOf(room) !== onDesk) showDesk(faceOf(room), false);
  else paintLayer(room);
  // the count is what you have NOT seen: a number that never goes down is
  // not telling you anything
  const fresh = unseen();
  tally('notesAt', fresh.length);
  noteButton.classList.toggle('fresh', fresh.length > 0);
  noteButton.title = chordFor(
    fresh.length === 0 ? 'Notifications' : `${fresh.length} to look at`, 'room-notes');
  const kept = rooms.filter((r) => r.pinned).length;
  tally('pinsAt', kept);
  pinButton.hidden = false;
  tally('floorAt', held(myFloor()).length);
  floorButton.title = chordFor(`This floor: ${titleOfFloor(myFloor())}`, 'room-floor');
  if (!els.ways.hidden) paintWays();
  if (!els.pins.hidden) paintPins();
  if (!els.floorRooms.hidden) paintFloor();
  if (!els.notes.hidden) paintNotes();
  drawKept();
  // there is a room, and the bar and the map now say true things about it
  els.room.classList.remove('cold');
  bar.el.classList.remove('cold');
}

// ---- a room that is looking at something ----------------------------------

// A room is a workspace, and a workspace is a gmux session. The join is the
// name: the kitchen shows the session called kitchen, so there is nothing to
// store and nothing to choose. Nautilus is navigation that sits outside a
// viewer rather than being one, so it hands the middle over whole and keeps
// only its own chrome: the name, the small map, the way out.
//
// Nautilus is a gmux host, the way the explorer is: gmux-host is in this
// page, and the room is what it shows. It keeps its own copy of the
// explorer's pane code (browse.js here, not the ship's) because a room is
// not a session: the arrangement lives in the room's own directory, so there
// is no attach, no ops queue and nobody to be passive to.
const BALL = '/grubbery/ball';

// Where this nexus stands in the namespace. A room has a real directory --
// at/<name>/ under here -- and the desktop lays out what is in it, so the
// page needs the path to that place. Written down rather than asked for:
// the shell is where it lives now, and the shell does not move.
const ROOT = '/apps/shell/nautilus';

// +atRoom: the namespace path of a room's own directory, with the slash that
// says it is one.
function atRoom(name) {
  return `${ROOT}/at/${name}/`;
}

// A room name is the directory it lives in, and that is the whole of it now:
// no session key beside it to agree with, and the title is free to be prose.
const NAMEABLE = /^[a-z][a-z0-9-]*$/;

// ---- room-relative moments -------------------------------------------------
//
// A room's arrangement is kept inside the room, and a rename MOVES the room:
// the directory goes to the new name whole, because a room is a place rather
// than a list of files. An arrangement holding absolute paths does not
// survive that -- every pane goes on naming a room that is no longer there.
//
// So what is stored is relative: room:/states/ is the states in whichever
// room is reading it. It is resolved on the way in and written back on the
// way out, both here, because where you are standing is nautilus's business
// and the workspace it hands the arrangement to has no rooms in it.
//
// Being relative, an arrangement is also one a second room can be given.
const ROOM_AT = `${ROOT}/at/`;

// +mapMoments: a spec with every moment in it put through f. Walked by key
// rather than by the shape of a pane, so a tab or a division gaining a field
// does not quietly leave some of them behind.
function mapMoments(node, f) {
  if (Array.isArray(node)) return node.map((x) => mapMoments(x, f));
  if (node !== null && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      const moment = k === 'path' || k === 'src' || k === 'icon';
      out[k] = (moment && typeof v === 'string') ? f(v) : mapMoments(v, f);
    }
    return out;
  }
  return node;
}

// +toRoom: an absolute moment in this room, said relatively. One anywhere
// else is left as it is: it means that place and not this one.
function toRoom(at, name) {
  // a tab's icon is the same place said as a url, and breaks on a rename
  // for the same reason, so it is said relatively too and wears its prefix
  const url = at.startsWith(BALL + ROOM_AT);
  const here_ = (url ? BALL : '') + ROOM_AT + name + '/';
  if (!at.startsWith(here_)) return at;
  return `room:${url ? '!' : ''}/${at.slice(here_.length)}`;
}

// +fromRoom: the other way, for the `!` form ALONE. A moment said as a url
// is read by whoever holds it -- a tab's icon is an <img src> -- and nothing
// there knows what a room is, so it is resolved here. The plain form is left
// standing: the pane resolves it itself (see PsRoot), which is what lets it
// wear its chip and say where it landed.
function fromRoom(at, name) {
  if (!name || !at.startsWith('room:!/')) return at;
  return BALL + ROOM_AT + name + '/' + at.slice('room:!/'.length);
}

// +workOf: the arrangement this room was left in, or nothing the first time.
// It rides in with the room, so a door costs nothing -- fetching it on the
// walk made every door as slow as the ship, and you stood in the new room
// looking at the last one while it came.
function workOf(name) {
  const room = roomNamed(name);
  const spec = room === null ? null : room.workspace;
  if (!spec || typeof spec !== 'object') return null;
  return mapMoments(spec, (at) => fromRoom(at, name));
}

// +stow: keep what the room is now standing in. The workspace moves on every
// split and every step, so this waits for the moving to stop.
let stowing = null;

function stow(name, spec) {
  clearTimeout(stowing);
  const said = mapMoments(spec, (at) => toRoom(at, name));
  stowing = setTimeout(() => {
    command({ do: 'stow', name, spec: said }).catch(fail);
  }, 600);
}

// which room's workspace is standing in the page, and the one workspace it
// is standing in. The workspace is mounted ONCE: a door is a change of
// arrangement, not a new building. Tearing the explorer down and standing it
// back up per room re-ran its whole setup -- components, the event stream,
// a view lookup for every directory on screen -- which is what made walking
// between rooms cost what it did.
let mounted = null;
let stage = null;
let laying = false;

function gmux() {
  return stage === null ? null : stage.querySelector('gmux-host');
}

// the arrangement moved: keep it, unless we are the ones moving it
function moved() {
  if (laying || mounted === null) return;
  const ps = workspaceNow();
  if (ps !== null) stow(mounted, ps.serialize());
}

// +rooted: tell the workspace where a room-relative moment is read
// against. Set on every walk, because the answer changes with the room,
// and BEFORE the workspace is handed an arrangement to stand up: the
// moments in it are resolved as they go in.
function rooted(name) {
  if (typeof window.PsRoot === 'function') window.PsRoot(name ? ROOM_AT + name : null);
}

// put a room's arrangement up, without rebuilding anything
function restore(spec) {
  const ps = workspaceNow();
  if (ps === null) return;
  rooted(mounted);
  laying = true;
  try {
    if (spec && typeof spec === 'object') ps.restore(spec);
    else ps.restore({ tabs: [{ entries: [{ path: '/' }], cursor: 0 }], activeTab: 0 });
  } finally {
    // the restore itself fires gmux-change; let it pass before listening
    setTimeout(() => { laying = false; }, 0);
  }
}

// +dress: how this room looks behind and around its workspace.
//
// `wallpaper` is any css background the room carries -- a picture, a
// gradient, a flat colour. `pane` is how opaque a pane sits on top of it,
// and `surface` how opaque the strip behind a row or a block of text is.
// Two dials because they answer different questions: a room can be wide
// open and its words still legible, which is the only way an open room is
// usable at all.
// A link is a picture; anything else is css. Asking for `url("...")` round a
// link you already have is asking you to know css to put a picture on a wall.
// How a picture meets a wall it is not the shape of. The names are the ones
// every desktop uses, and they mean what they mean there:
//
//   fill     cover the wall, crop the overhang   (the usual want)
//   fit      show all of it, letterbox the rest
//   stretch  distort it to the wall exactly
//   tile     repeat it at its own size
//   center   its own size, once, in the middle
//
// A wallpaper that is not a plain image url is css the room is wearing
// whole, and css already says how it sits: the fit is not applied to it.
const FITS = {
  fill: 'center / cover no-repeat',
  fit: 'center / contain no-repeat',
  stretch: 'center / 100% 100% no-repeat',
  tile: 'left top / auto repeat',
  center: 'center / auto no-repeat',
};

function backing(says, fit) {
  const at = says.trim();
  if (at === '') return '';
  // A picture may be given bare or already wrapped as css -- url(...) is
  // what the field hands back once a room has been saved once, so the
  // wrapped form is the COMMON one, not the exotic one. Both are a picture
  // and both take a fit; only a wallpaper that is some other css entirely
  // is worn as written, because such a value already says how it sits.
  const wrapped = at.match(/^url\(\s*(['"]?)([^'")]+)\1\s*\)$/i);
  const src = wrapped === null ? at : wrapped[2].trim();
  if (/^(https?:\/\/|\/|\.\/|data:)/.test(src) && !/[(){};]/.test(src)) {
    const how = FITS[fit] || FITS.fill;
    return `url("${src.replace(/"/g, '%22')}") ${how}`;
  }
  return at;
}

function dress(room) {
  // The theme is a class on the ROOT, not on the room. Every colour is a
  // token and a theme is only which values those tokens take -- but the plan
  // page lives outside the room, so a theme scoped to the room could never
  // reach it and the map stayed dark in a light house.
  const root = document.documentElement;
  root.classList.toggle('light', room.theme === 'light');
  root.classList.toggle('device', room.theme === 'device');
  els.room.style.background = typeof room.wallpaper === 'string' ? backing(room.wallpaper, room.fit) : '';
  if (typeof room.pane === 'number') els.room.style.setProperty('--ws-pane', String(room.pane));
  else els.room.style.removeProperty('--ws-pane');
  if (typeof room.surface === 'number') els.room.style.setProperty('--ws-surface', String(room.surface));
  else els.room.style.removeProperty('--ws-surface');
  if (typeof room.empty === 'number') els.room.style.setProperty('--ws-empty', String(room.empty));
  else els.room.style.removeProperty('--ws-empty');
  if (typeof room.frame === 'number') els.room.style.setProperty('--ws-frame', String(room.frame));
  else els.room.style.removeProperty('--ws-frame');
}

function viewing(room) {
  if (!NAMEABLE.test(room.name)) {
    els.viewer.hidden = true;
    mounted = null;
    fail(`${room.name} cannot be a room: lowercase letters, digits and dashes`);
    return;
  }
  if (mounted === room.name) return;
  const want = room.name;
  const spec = workOf(want);
  document.title = `${room.title || room.name} \u2014 Nautilus`;
  // the last room's panes are not this room's: they go now, not when the
  // new arrangement is ready, so nothing is ever shown under the wrong name
  if (stage !== null) {
    mounted = want;
    rooted(want);
    restore(spec);
    return;
  }
  customElements.whenDefined('namespace-explorer')
    .then(() => {
      if (here !== want) return;        // walked on while the kit arrived
      mounted = want;
      rooted(want);
      // the one and only mount
      stage = els.viewer;
      stage.hidden = false;
      stage.mount({
        url: BALL,
        panes: true,
        page: true,
        session: want,
        spec,
        onLayout: moved,
      });
      themeWorkspace(stage);
      bindKeys();
      sayChords();
      // clicking a hint takes it back, however it was raised
      stage.addEventListener('click', (ev) => {
        const hint = ev.target.closest('.ps-hint');
        if (hint === null) return;
        const ps = gmux();
        if (ps !== null) ps.hint('');
      }, true);
      stage.addEventListener('keydown', takeKey, true);
    })
    .catch((err) => { mounted = null; fail(err); });
}

// ---- the desktop ----------------------------------------------------------
//
// A room's other face. The workspace is panes over the whole namespace; the
// desktop is the room's own directory -- at/<name>/ -- laid out by hand: the
// files you keep in this room, where you put them.
//
// The two faces share the one mounted workspace. Turning between them hides
// a face rather than building one, and the desktop covers the workspace
// instead of replacing it, because the workspace is mounted ONCE and tearing
// it down to show a desktop would make turning back cost what walking in
// cost. Opening a file is not a second window either: it opens in the
// workspace, and the room turns back to look at it.
//
// The room's own room.json and workspace.json are on the desktop with
// everything else. They are files in that directory, and a desktop that
// quietly left two of them out would be a desktop you could not trust to be
// telling you what is in the room.
const desk = {
  layer: document.getElementById('desktop'),
  reading: document.getElementById('reading'),
  open: document.getElementById('barDesk'),
  grid: null,
};

let onDesk = false;      // which face of the room is showing
let laid = null;         // the room whose listing is drawn

// Which face a room shows is the room's, not the browser's -- unlike the map,
// which is about how you are looking rather than about where you are. A room
// you keep as a desktop is a desktop when you walk back into it, and when you
// walk in through a door from somewhere else.
function faceOf(room) {
  return room !== null && room.desk === true;
}

// +wallOf: whether this room keeps its icons on show behind the workspace.
//
// The desktop layer already sits between the wallpaper and the panes, so the
// icons can simply stay there when you turn back to the windows: the room
// gets a floor rather than a second mode. They are out of reach while they
// are back there -- a click near a pane's edge landing on an icon you had
// forgotten is a nasty way to find out they are live -- so this is something
// to look at, not something to use.
function wallOf(room) {
  return room !== null && room.wall === true;
}

// +paintLayer: the desktop layer is up for either reason -- it IS the room's
// face, or it is the floor the workspace stands on. `force` re-reads the
// directory even for a room already drawn, which is what turning TO the
// desktop should do and what a repaint should not.
function paintLayer(room, force) {
  const wall = !onDesk && wallOf(room);
  els.room.classList.toggle('wall', wall);
  const show = onDesk || wall;
  desk.layer.hidden = !show;
  if (show && (force || laid !== (room === null ? null : room.name))) drawDesk();
}

let facing = null;

// What the page has turned to but the ship may not have caught up with yet.
//
// Every command ends by reading the ship again, and a read that lands between
// the choice and the write carries the OLD face -- so drawing it turns the
// room back over under the user's hand. Opening a file sends two commands
// (the face, then the arrangement), so the room flipped more than once on
// the way to showing one file.
//
// The page holds what it chose until the ship says the same thing back.
let facePending = null;

// +settleFace: lay the chosen face over what was just read, or let go of it
// once the ship agrees.
function settleFace() {
  if (facePending === null) return;
  const got = roomNamed(facePending.name);
  // read the same way the room is read everywhere else: a room that has
  // never been turned over has no desk field at all, and that is a face, not
  // an absence -- comparing the raw field would never match and the page
  // would hold its choice forever
  if (got === null || faceOf(got) === facePending.on) { facePending = null; return; }
  rooms = rooms.map((r) => (
    r.name === facePending.name ? { ...r, desk: facePending.on } : r
  ));
}

function faced(name, on) {
  // the page turns the room over at once and tells the ship after. A draw
  // can land between the two -- a read settling, a door being counted -- and
  // it dresses the room from what the page holds, so a face held only in a
  // pending poke is a face the next draw puts straight back.
  rooms = rooms.map((r) => (r.name === name ? { ...r, desk: on } : r));
  facePending = { name, on };
  clearTimeout(facing);
  facing = setTimeout(() => {
    const room = roomNamed(name);
    if (room === null) return;
    command({ do: 'decorate', name, decor: asDecor(room, { desk: on }) }).catch(fail);
  }, 400);
}

// How far apart icons stand when nobody has placed them. file-grid has its
// own answer, but it is written for its own smaller tile: a desktop tile is
// bigger than that, so the grid would deal them out overlapping. A room that
// has never been arranged should still look arranged.
const STEP = { x: 132, y: 136, edge: 18 };

// +trayOf: the order a room's tray is kept in, which is the phone's own and
// not the desktop's. A desktop says where a thing STANDS and a tray says
// what comes after what; neither can hold the other, so the room keeps both
// and each client writes only its own. Absent until something sets it --
// until then the tray is read off the places (+trayOrder).
function trayOf(room) {
  const at = room === null ? null : room.tray;
  return Array.isArray(at) ? at.filter((n) => typeof n === 'string') : null;
}

// +trayOrder: what order the tray flows in.
//
// The room's own order first, for the names it still names. Then everything
// it does not: a desktop arrangement read as a list -- down the rows, left to
// right within one, the way it reads -- so a file made since the order was
// kept lands where it was dealt rather than at the end for no reason. The row
// is the placed y taken to the nearest step, so two icons a few pixels out of
// line share a line instead of making two.
//
// A name the order keeps that the room no longer holds is simply not here to
// sort, so a deleted file leaves no gap and no stale entry to clean up.
function trayOrder(items, stood, kept) {
  const here = new Set(items.map((i) => i.name));
  const rank = new Map();
  (kept || []).forEach((n) => { if (here.has(n) && !rank.has(n)) rank.set(n, rank.size); });
  const row = (p) => (p && typeof p.y === 'number') ? Math.round((p.y - STEP.edge) / STEP.y) : Infinity;
  const col = (p) => (p && typeof p.x === 'number') ? p.x : Infinity;
  return items.slice().sort((a, b) => {
    const ka = rank.has(a.name), kb = rank.has(b.name);
    if (ka && kb) return rank.get(a.name) - rank.get(b.name);
    if (ka !== kb) return ka ? -1 : 1;
    const pa = stood[a.name], pb = stood[b.name];
    return (row(pa) - row(pb)) || (col(pa) - col(pb)) || (a.name < b.name ? -1 : 1);
  });
}


// +spread: every icon with somewhere to be -- what the room remembers, and a
// slot for everything it does not. An icon keeps its slot whether or not its
// neighbours have been moved, so dragging one thing never shuffles the rest.
function spread(items, icons) {
  const tall = desk.layer.clientHeight || window.innerHeight;
  const rows = Math.max(1, Math.floor((tall - STEP.edge) / STEP.y));
  const out = { ...icons };

  // Where something already stands, counted by the slot it is nearest. A
  // file that arrives later is a file nobody has placed, and dealing it to
  // the slot at its own index drops it on top of whatever was placed there
  // -- which is how about.md landed under workspace.json.
  const taken = new Set();
  const slotOf = (p) => `${Math.round((p.x - STEP.edge) / STEP.x)},${Math.round((p.y - STEP.edge) / STEP.y)}`;
  for (const name of Object.keys(out)) {
    const p = out[name];
    if (p && typeof p.x === 'number' && typeof p.y === 'number') taken.add(slotOf(p));
  }

  let n = 0;
  for (const it of items) {
    if (out[it.name] !== undefined) continue;
    let key = `${Math.floor(n / rows)},${n % rows}`;
    while (taken.has(key)) { n += 1; key = `${Math.floor(n / rows)},${n % rows}`; }
    taken.add(key);
    const [col, row] = key.split(',').map(Number);
    out[it.name] = { x: STEP.edge + col * STEP.x, y: STEP.edge + row * STEP.y };
    n += 1;
  }
  return out;
}

// +iconsOf: where this room's icons were left, by filename
function iconsOf(room) {
  const at = room === null ? null : room.icons;
  return at !== null && typeof at === 'object' ? at : {};
}

// Dropping an icon writes the room back, the way dropping a room on the plan
// does, and waits for the hand to stop first: dragging across a desktop is
// one gesture, not one poke per pixel.
let landing = null;

function landed(name, where) {
  clearTimeout(landing);
  landing = setTimeout(() => {
    const room = roomNamed(name);
    if (room === null) return;
    command({ do: 'decorate', name, decor: asDecor(room, { icons: where }) }).catch(fail);
  }, 400);
}

// +deskGrid: the one grid, made the first time a desktop is looked at.
//
// file-grid in its free layout is the desktop: absolute icons, dragged by
// hand, opened by double click. What it does not know is where to keep them
// -- on its own it writes them to this browser. A room's layout belongs to
// the room, so the places come in and go out through the room instead.
//
// It waits on the definition before it is touched. An element made before its
// class arrives is a plain element, and a property set on one of those is an
// own property that shadows the accessor the upgrade installs -- the items
// would be set and never drawn.
// ---- the tray: a room's files on a phone -----------------------------------
//
// Not the grid in another layout -- a different client over the same things,
// the way the phone's workspace is a different client over the same gmux
// model. It draws with +faceOf, so an icon here is the icon there and not a
// second opinion about it, and it owns the one gesture a desktop has no use
// for: press and drag to reorder. Where a thing STANDS is the desktop's
// answer and a tray cannot hold it, so the tray keeps an order instead, in
// the room, beside the places and never on top of them.
const tray = { el: null, items: null, href: '' };

// +itemFace: file-grid's icon drawing, reached the only way it can be. The
// kit is welded into one file and each part keeps its own scope, so the
// class is not a name here -- but the element is registered, and the
// registry hands back the constructor the static hangs off.
//
// Not faceOf: a room has a FACE too (+faceOf above, the desk or the
// workspace), and two function declarations of one name at this scope do
// not collide, they replace -- so the room's face became a <div> and every
// room read as turned over.
function itemFace(item, glyphs, iconFn) {
  const Grid = customElements.get('file-grid');
  return Grid.faceOf(item, glyphs, iconFn);
}

function trayEl() {
  if (tray.el !== null) return tray.el;
  const el = document.createElement('div');
  el.id = 'tray';
  desk.layer.appendChild(el);
  tray.el = el;
  trayGestures(el);
  return el;
}

function trayClear() {
  if (tray.el !== null) tray.el.replaceChildren();
}

function trayPaint(items, href) {
  const el = trayEl();
  tray.items = items; tray.href = href;       // for +drawFaces, which redraws

  el.replaceChildren(...items.map((it) => {
    const cell = document.createElement('div');
    cell.className = 'tray-cell';
    cell.__item = it;
    cell.appendChild(itemFace(it, DESK_GLYPHS, (x) => deskIcon(x, href)));
    const nm = document.createElement('div');
    nm.className = 'tray-name';
    nm.textContent = it.name;
    cell.appendChild(nm);
    return cell;
  }));
}

// +trayGestures: a tap opens, a press and a drag reorders.
//
// The press is what tells them apart, and it has to: the same finger
// scrolls the tray, so a drag that begins before the press has been held is
// a scroll and must be left alone. Once held, the cell is lifted and the
// pointer is captured -- from then on the gesture is ours and the tray does
// not scroll under it.
function trayGestures(el) {
  const HOLD = 420, SLIP = 10;
  let timer = null, from = null, lift = null, id = null;

  const give = () => {
    clearTimeout(timer); timer = null; from = null;
    if (lift !== null) { lift.classList.remove('lifting'); lift = null; }
    if (id !== null) { try { el.releasePointerCapture(id); } catch (_) {} id = null; }
  };

  el.addEventListener('pointerdown', (ev) => {
    const cell = ev.target.closest ? ev.target.closest('.tray-cell') : null;
    if (cell === null) return;
    from = { x: ev.clientX, y: ev.clientY, cell };
    timer = setTimeout(() => {
      timer = null;
      lift = cell;
      cell.classList.add('lifting');
      id = ev.pointerId;
      try { el.setPointerCapture(id); } catch (_) {}
    }, HOLD);
  });

  el.addEventListener('pointermove', (ev) => {
    if (from === null) return;
    if (lift === null) {
      // still deciding: travel means this was a scroll, not a press
      if (Math.abs(ev.clientX - from.x) > SLIP || Math.abs(ev.clientY - from.y) > SLIP) give();
      return;
    }
    ev.preventDefault();
    const over = document.elementFromPoint(ev.clientX, ev.clientY);
    const cell = over && over.closest ? over.closest('.tray-cell') : null;
    if (cell === null || cell === lift || cell.parentNode !== el) return;
    // before or after, by which half of it the finger is over: dropping on
    // the near edge should not jump the cell past the one it is beside
    const box = cell.getBoundingClientRect();
    const after = (ev.clientX - box.left) > box.width / 2;
    el.insertBefore(lift, after ? cell.nextSibling : cell);
  });

  const done = (ev) => {
    if (from === null) return;
    const moved = Math.abs(ev.clientX - from.x) > SLIP || Math.abs(ev.clientY - from.y) > SLIP;
    const cell = from.cell, held = lift !== null;
    give();
    if (held) { trayKeep(); return; }           // a reorder, whether or not it moved
    if (moved) return;                          // a scroll
    if (cell.__item) opening(cell.__item);      // a tap
  };
  el.addEventListener('pointerup', done);
  el.addEventListener('pointercancel', give);
}

// +trayKeep: the order as it now stands, written to the room. The desktop's
// places are untouched -- the two arrangements are kept apart on purpose, so
// arranging on one client never rearranges the other.
let traying = null;

function trayKeep() {
  if (tray.el === null || laid === null) return;
  const order = [...tray.el.children].map((c) => c.__item && c.__item.name).filter(Boolean);
  const name = laid;
  clearTimeout(traying);
  traying = setTimeout(() => {
    const room = roomNamed(name);
    if (room === null) return;
    command({ do: 'decorate', name, decor: asDecor(room, { tray: order }) }).catch(fail);
  }, 400);
}

// A nexus says what it looks like in its own view.json, which is a read --
// so the first draw cannot have it. The answer is remembered and whoever is
// drawing is asked to draw again when it lands.
//
// Module scope, with +deskIcon: it was inside +deskGrid, which is the one
// thing that no longer calls it -- a phone never makes a grid.
const faces = new Map();

function nexusFace(dir) {
  if (faces.has(dir)) return faces.get(dir);
  faces.set(dir, null);                      // in flight: ask once
  fetch(`${BALL}${dir}view.json`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || typeof j !== 'object') return;
      const src = typeof j.icon === 'string' && j.icon
        ? `${BALL}${dir}${j.icon.replace(/^\.\//, '')}` : null;
      const color = typeof j.color === 'string' ? j.color : null;
      if (!src && !color) return;
      faces.set(dir, { src, color });
      drawFaces();
    })
    .catch(() => {});
  return null;
}

// +drawFaces: a face arrived, so whatever is showing these draws again.
// Either client, because either may be the one up.
function drawFaces() {
  if (desk.grid !== null) { desk.grid.items = desk.grid.items; return; }
  if (tray.el !== null && tray.items !== null) trayPaint(tray.items, tray.href);
}

// +deskIcon: what a room's file wears, asked of whoever is drawing it.
//
// Shared, because two things draw these now: the grid on a pointer and the
// tray on a phone. A second copy would be a second answer to "what does
// this look like" the next time either is touched.
function deskIcon(it, href) {
  if (!it || !it.name) return null;
  const base = String(href || '').replace(/\/$/, '');
  if (!base) return null;
  // a picture is its own icon: what it looks like says more than a mark
  // meaning "a picture" does. Drawn from the file itself, so there is
  // nothing to keep in step with it.
  if (it.kind === 'file' && /^image\//.test(String(it.mime || ''))) {
    // baseHref is where the file IS, not a url it can be fetched from:
    // the ball serves the bytes, and asking it by peek saves the redirect
    // it would answer with on every draw
    return { src: `/grubbery/api/peek${base}/${it.name}`, fit: 'cover' };
  }
  if (!it.neck || it.kind !== 'dir') return null;
  return nexusFace(`${base}/${it.name}/`);
}

const DESK_GLYPHS = {
  dir: '\u{1F4C1}', 'dir-app': '\u{1F4C1}', badge: '\u2699\uFE0F',
  file: '\u{1F4C4}', md: '\u{1F4DD}', txt: '\u{1F4C4}',
  json: '\u{1F527}', hoon: '\u{1F300}', js: '\u{1F4DC}',
  html: '\u{1F310}', css: '\u{1F3A8}', svg: '\u{1F5BC}\uFE0F',
  png: '\u{1F5BC}\uFE0F', jpg: '\u{1F5BC}\uFE0F', gif: '\u{1F5BC}\uFE0F',
  sig: '\u2733\uFE0F', csv: '\u{1F4CA}', pdf: '\u{1F4D5}',
};

async function deskGrid() {
  if (desk.grid !== null) return desk.grid;
  await customElements.whenDefined('file-grid');
  if (desk.grid !== null) return desk.grid;      // two turns raced to it
  const fg = document.createElement('file-grid');
  // A desktop is a place you PUT things; a tray is a list of what is there.
  // Free placement is a pointer's idea -- it wants a surface big enough to
  // arrange and a hand precise enough to arrange it, and a phone has
  // neither: icons placed on a wide screen fall outside a narrow one, and
  // what you can reach is whatever happened to land in view. So the phone
  // gets the flowing grid, and the arrangement survives as ORDER (+trayOrder).
  if (!narrow()) fg.setAttribute('layout', 'free');
  // The grid keeps where its icons are and tells us each time one lands; what
  // goes to the ship is the whole of that, not the one that moved. Reading
  // the room back instead would lose every drop but the last: the write
  // waits for the hand to stop, and the room does not hear about the first
  // three icons you moved until after the fourth.
  fg.onPlace = () => {
    if (laid !== null) landed(laid, { ...fg.places });
  };
  fg.addEventListener('ft-navigate', (ev) => {
    const item = ev.detail && ev.detail.item;
    if (!item) return;
    opening(item);
  });
  // A nexus is not an ordinary directory: it is something the room runs,
  // and it says what it looks like in its own view.json -- the same
  // declaration that names its tab and says how it opens. `icon` and
  // `color` there are drawn here as a tile, the way the launcher draws
  // an app; a nexus that declares neither keeps the marked folder.
  //
  // Read once per nexus and remembered: a desktop redraws on every drag.
  fg.icon = (it) => deskIcon(it, String(fg.baseHref || ''));
  // The badge says what a marked folder IS. In the explorer it means an
  // installed app; on a desktop it means a nexus, so it wears a gear
  // rather than the launcher's sun. The setter replaces the map whole,
  // so the rest are file-grid's defaults restated.
  fg.glyphs = DESK_GLYPHS;
  fg.setAttribute('desk', '');
  desk.layer.appendChild(fg);
  themeShadow(fg);
  desk.grid = fg;
  return fg;
}

// +opening: a file off the desktop, into the workspace.
//
// It arrives as a new tab on the workspace's OUTERMOST pane, never in place
// and never in a sub-pane. What you were last looking at is not what you
// were aiming at: opening from the desktop is reaching past the arrangement
// entirely, so the file joins the workspace at the top rather than being
// dropped into whichever small pane happened to be first or active.
//
// The trailing slash is the declaration: a directory opened without one is a
// file, and the pane resolves everything beside it against the wrong parent.
// +workspaceNow: the workspace, whichever client is drawing it.
//
// The tiled client IS a gmux-host and sits in the stage, so +gmux finds it
// by looking. The phone's is not: its model is headless and parked off the
// page, and what draws is a client around it. Everything a room asks of its
// workspace -- open this, put that arrangement up, hand me the one you have
// -- went through +gmux and so went nowhere on a phone, silently: icons
// that did nothing, a walk that kept the last room's panes, and an
// arrangement that was never written down. Both clients say which they are.
//
// Not for the keyboard: +bindKeys wants the ELEMENT, its COMMANDS table and
// its prefix state, and a phone has none of that. That still asks +gmux.
function workspaceNow() {
  const said = window.PsWorkspace;
  if (said && (typeof said.newTab === 'function' || typeof said.opened === 'function')) return said;
  return gmux();
}

// +spellings: one place, said every way a pane might be holding it.
//
// A moment in a room can be written outright (/…/at/<room>/states/) or
// against the room (room:/states/, and the bang form room:!/states/), with
// or without the ball in front of it, and a directory is spelled without
// its slash until it has listed and gains one. A room's saved workspace
// holds the relative form -- that is the point of it, so an arrangement
// survives being renamed -- and the desktop hands over the absolute one,
// so the two never matched and every icon opened a second copy.
function spellings(path) {
  const out = [];
  const add = (p) => {
    if (!p) return;
    for (const q of [p, p.endsWith('/') ? p.slice(0, -1) : p + '/']) {
      if (!out.includes(q)) out.push(q);
    }
  };
  add(path);
  const bare = path.startsWith(BALL) ? path.slice(BALL.length) : path;
  add(bare);
  if (here === null) return out;
  const base = `${ROOM_AT}${here}/`;
  if (bare.startsWith(base)) {
    const rest = bare.slice(base.length);
    add(`room:/${rest}`);
    add(`room:!/${rest}`);
  }
  const said = /^room:!?\/(.*)$/.exec(path);
  if (said !== null) { add(`${base}${said[1]}`); add(`${BALL}${base}${said[1]}`); }
  return out;
}

function openAt(said) {
  const ps = workspaceNow();
  if (ps === null) return;
  // a moment may be said relatively: room:/states/ is the states in the
  // room doing the reading, which is what a note poked from inside one
  // can say without knowing where it is kept. It goes in AS SAID -- the
  // pane reads it against the room and shows which one it meant
  const path = fromRoom(said, here);
  if (!here && path.startsWith('room:')) return;   // nowhere to read it against
  showDesk(false);
  // somewhere in the workspace may already be showing it, in a pane that is
  // not on screen. Going to a thing means going to the one that is there,
  // not making a second of it beside the first.
  //
  // EVERY spelling is tried, because +reveal compares strings and one place
  // has several names. Without this, going somewhere opens a second copy of
  // what is already on screen.
  if (typeof ps.reveal === 'function') {
    for (const said of spellings(path)) if (ps.reveal(said)) return;
  }
  // The outermost pane wears its id, which is the only way to name it from
  // outside: leafIds answers with LEAVES, and the first of those is whatever
  // small pane the layout happens to start with -- a sidebar, usually.
  // A phone has no panes to name: one moment fills the seat and the stack
  // is how you move between them, so it opens by saying the moment and
  // nothing else. The tiled client takes the outermost pane.
  if (typeof ps.newTab !== 'function') { ps.opened(path); return; }
  const root = ps.querySelector(':scope > .ps-pane');
  ps.newTab(root === null ? ps.activeId : root.dataset.paneId, path);
}

// and it goes in said AGAINST the room, not spelled out. The two name the
// same file; only room:/notes.md still names it once the room is renamed,
// which is the whole reason a room's arrangement is written that way (see
// +toRoom and +spellings). The desktop handed over the absolute spelling, so
// a pane opened from an icon held a name the room did not keep its own
// arrangement under -- and what the pane showed in its chip was a path
// rather than the room it is standing in.
function opening(item) {
  if (laid === null) return;
  openAt(toRoom(atRoom(laid) + item.name + (item.kind === 'dir' ? '/' : ''), laid));
}

// +deskMenu: the right button on the desktop.
//
// A desktop is a directory shown another way, so it answers the right button
// the way the explorer's listings do -- New, Upload, Weir, the rest -- rather
// than growing a second vocabulary for the same actions. The menu is the
// explorer's own; only where its actions land is ours, and they land at the
// root pane like everything else opened from here.
function deskMenu(ev) {
  const menus = window.PsMenu;
  if (!menus || laid === null) return;
  const dirUrl = BALL + atRoom(laid).replace(/\/$/, '');
  // the menu deals in urls; the workspace is handed the same moment an icon
  // hands it, said against the room (see +opening)
  const route = (href) => openAt(toRoom(href.replace(BALL, ''), laid));
  const on = ev.composedPath().find((n) => n && n.__item);
  const items = on
    ? menus.item(on.__item, dirUrl, route)
    : menus.dir(dirUrl, route);
  // the camera, where the other ways of putting something on the desktop
  // are. Only where there IS one: `capture` does nothing to a fine pointer
  // and Upload… already covers picking a file.
  if (!on && shotPick && window.PsMobile) {
    items.unshift({ label: 'Take photo…', run: () => shotPick.click() });
  }
  if (!items || items.length === 0) return;
  ev.preventDefault();
  ev.stopPropagation();
  // into the room, not the body: the room is what carries the theme tokens,
  // and a menu outside them is a white card on a dark desktop
  menus.show(items, ev.clientX, ev.clientY, els.room);
}

// +drawDesk: what is in the room, where it was left.
//
// The listing is read fresh every time the desktop is turned to: a room's
// directory is a real place, and something else may have written to it since
// you last looked.
async function drawDesk() {
  const room = here === null ? null : roomNamed(here);
  if (room === null) return;
  const want = room.name;
  // the phone has a tray of its own and never makes the grid: two clients
  // over one room's files, not one client in two layouts
  const phone = narrow();
  const fg = phone ? null : await deskGrid();
  if (here !== want) return;                    // walked on while it arrived
  // only when there is nothing yet to look at: a room you are already
  // standing in should not blink every time its listing is read again
  if (laid !== want) {
    // the last room's files are not this room's. Left standing they are
    // shown under the new room's name until the listing lands -- and two
    // rooms holding files of the same name are indistinguishable, so the
    // desktop looks ready while the ring says it is still reading.
    if (phone) trayClear(); else fg.items = [];
    if (typeof window.PsWait === 'function') window.PsWait(desk.reading, 'reading the room');
    desk.reading.hidden = false;
  }
  laid = want;
  // its own copy: the grid writes into this as icons land, and that is the
  // desktop's business until it goes to the ship
  if (!phone) fg.places = { ...iconsOf(room) };
  try {
    const res = await fetch(`${BALL}${atRoom(want)}?list=1`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`could not read this room's directory (${res.status})`);
    const body = await res.json();
    if (laid !== want) return;                  // turned away while it came
    const href = atRoom(want).replace(/\/$/, '');
    const items = Array.isArray(body.children) ? body.children : [];
    const stood = spread(items, iconsOf(roomNamed(want)));
    if (phone) {
      // the room's own order first, and what it does not name read off the
      // places -- so a file made since lands where it was dealt
      trayPaint(trayOrder(items, stood, trayOf(roomNamed(want))), href);
    } else {
      fg.baseHref = href;
      // places before items: the grid reads where things go as it draws them
      fg.places = stood;
      fg.items = items;
    }
  } catch (err) {
    if (laid === want) fail(err);
  } finally {
    if (laid === want) desk.reading.hidden = true;
  }
}

// +shoot: a photo straight into the room you are standing in. The camera
// hands back one file; it is written as a grub in the room's own directory,
// which is what the desktop lists -- so it lands as an icon there with no
// other step. The input is cleared after, or the same shot taken twice
// would be one upload.
async function shoot(file) {
  if (here === null || !file) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '');
  const dot = file.name.lastIndexOf('.');
  const ext = dot > 0 ? file.name.slice(dot).toLowerCase() : '.jpg';
  const name = `photo-${stamp}${ext}`;
  const road = `${ROOT}/at/${here}/${name}`;
  waiting(true);
  try {
    // ?blot=/mime or the grub is made with the wrong mark and the room
    // cannot read it back
    const res = await fetch(`/grubbery/api/make${road}?blot=/mime`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': file.type || 'image/jpeg' },
      body: file,
    });
    if (!res.ok) throw new Error(`could not put the photo in this room (${res.status})`);
    els.error.hidden = true;
    await drawDesk();
  } catch (err) {
    fail(err);
  } finally {
    waiting(false);
  }
}

const shotPick = document.getElementById('shotPick');
if (shotPick) shotPick.addEventListener('change', async () => {
  const shots = [...shotPick.files];
  shotPick.value = '';
  if (shots.length) await shoot(shots[0]);
});

function showDesk(on = !onDesk, keep = true) {
  onDesk = on;
  if (keep && here !== null) faced(here, on);
  els.room.classList.toggle('desk', on);
  desk.open.title = chordFor(on ? 'Back to the workspace' : "This room's desktop", 'room-desk');
  // not forced: turning the room over is a change of what is on top, not
  // of what is on the desktop. Re-reading the listing here re-places every
  // icon, which is the desktop jumping about under the hand each time you
  // switch. A room you walk into is drawn because the room changed.
  paintLayer(here === null ? null : roomNamed(here));
  paintSurface();
}

// +surface: which of the room's three faces is on top.
//
//   The room is a stack sharing one box -- the workspace, the desktop, and
//   the plan raised over them -- so what is showing is one value and not
//   three toggles. Pressing the one that is already up does nothing: with
//   something always on top, "off" is not a state to be in.
//
//   The plan is the room's too. Standing somewhere and looking at the map
//   of where you are standing is the same room, so this only says what you
//   are looking at and the url keeps saying where you are.
function surface(which) {
  if (which === 'plan') {
    showDesk(false);
    show('ship');
  } else {
    if (showing !== 'room') { show('room'); repaint(); }
    showDesk(which === 'desk');
  }
  paintSurface();
}

function paintSurface() {
  const which = showing === 'ship' ? 'plan' : (onDesk ? 'desk' : 'work');
  bar.work.classList.toggle('on', which === 'work');
  desk.open.classList.toggle('on', which === 'desk');
  bar.plan.classList.toggle('on', which === 'plan');
}

desk.open.addEventListener('click', () => surface('desk'));
desk.layer.addEventListener('contextmenu', deskMenu);
// A long press is a right click on a touchscreen: `contextmenu` does not
// fire there, so the desktop's own menu was unreachable and everything in
// it with the menu. The same +deskMenu, handed the press as if it were the
// click -- it only reads clientX/clientY and the path, and preventDefault
// on a pointer event is harmless.
//
// A press that MOVES is a drag of an icon or a pan, not a menu, so the
// timer is cancelled on any travel worth noticing.
(() => {
  const HOLD = 450, SLIP = 10;
  let timer = null, from = null;
  const drop = () => { clearTimeout(timer); timer = null; from = null; };
  desk.layer.addEventListener('pointerdown', (ev) => {
    if (!window.PsMobile) return;                    // the desktop has a right button
    from = { x: ev.clientX, y: ev.clientY };
    timer = setTimeout(() => {
      timer = null;
      deskMenu(ev);
    }, HOLD);
  });
  desk.layer.addEventListener('pointermove', (ev) => {
    if (timer === null || from === null) return;
    if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > SLIP) drop();
  });
  desk.layer.addEventListener('pointerup', drop);
  desk.layer.addEventListener('pointercancel', drop);
})();

// ---- the room's own commands, on gmux's prefix ------------------------------
//
// Ctrl-B is the prefix and stays the prefix. A page that wants keys of its
// own could take a second one, and then every chord would begin with a
// question about which world you are in -- the mode problem again, wearing a
// keyboard. gmux resolves a command by NAME and calls it, so the room's
// commands sit in the same table as the workspace's: they show up in the
// hint line while the prefix waits and in the full list beside everything
// else, which is the part a second prefix could never have.
//
// m is gmux's mark, f its flip and `,` its back, so the map is p, the floor
// is l, and the config keeps to its cog.
function roomKeys() {
  // Standing on the plan is not standing in a room, so the room's own
  return [
    { id: 'room-doors', key: 'g', group: 'Room', label: 'the doors out of this room',
      run: () => narrow() ? goKey('doors') : pickFrom(els.ways, showWays) },
    // not n: that is gmux's nest, and the room answers its own prefix now,
    // so taking n would quietly take nesting away. u for unseen.
    { id: 'room-notes', key: 'u', group: 'Room', label: 'what has happened worth looking at',
      run: () => pickFrom(els.notes, showNotes) },
    { id: 'room-floor', key: 'l', group: 'Room', label: 'the rooms on this floor',
      run: () => narrow() ? goKey('floor') : pickFrom(els.floorRooms, showFloor) },
    { id: 'room-pins', key: 's', group: 'Room', label: 'the rooms you keep to hand',
      run: () => narrow() ? goKey('pins') : pickFrom(els.pins, showPins) },
    { id: 'room-work', key: 'w', group: 'Room', label: 'this room\'s workspace',
      run: () => surface('work') },
    { id: 'room-desk', key: 'd', group: 'Room', label: "this room's desktop",
      run: () => surface('desk') },
    { id: 'room-about', key: 'a', group: 'Room', label: 'what this room says about itself',
      run: () => showAbout() },
    // out to the whole ship and back again. Every other command here closes
    // what it opened when pressed twice; a key that only goes one way is a
    // key you have to leave the keyboard to undo.
    { id: 'room-plan', key: 'P', group: 'Room', label: 'the whole ship',
      run: () => surface('plan') },
  ];
}

// +chordFor: the keystroke that reaches a command, said the way a reader
// would say it. One source for the keys: the table above binds them and the
// buttons read their own out of it, so a key cannot be changed in one place
// and go on being advertised in the other.
const CHORDS = new Map(roomKeys().map((c) => [c.id, c.key]));

function chordFor(says, id) {
  const k = CHORDS.get(id);
  return k === undefined ? says : `${says}  (Ctrl-B ${k})`;
}

// +sayChords: the bar's buttons tell you the key that does the same thing.
// The list of keys lives behind the prefix, which you have to already know
// about to find; a button you are pointing at is where you are looking.
function sayChords() {
  const pairs = [
    [els.holds, 'room-doors', 'The doors out of this room'],
    [floorButton, 'room-floor', 'This floor'],
    [pinButton, 'room-pins', 'Pinned rooms'],
    [bar.plan, 'room-plan', 'The whole ship'],
    [noteButton, 'room-notes', 'Notifications'],
    [bar.work, 'room-work', "This room's workspace"],
    [desk.open, 'room-desk', "This room's desktop"],
    [about.open, 'room-about', 'What this room says about itself'],
  ];
  for (const [el, id, says] of pairs) {
    if (el === null || el === undefined) continue;
    const had = el.title.replace(/\s*\(Ctrl-B .\)$/, '').trim();
    el.title = chordFor(had === '' ? says : had, id);
  }
}

// The prefix, answered by the room itself.
//
// Letting gmux dispatch these made the SAME chord do different things
// depending on where the focus happened to be: gmux listens on itself, so a
// chord only reaches it from inside the workspace, and it ignores keys on an
// editable element entirely. Meanwhile every one of these commands opens
// something that takes the focus OUT of the workspace, so the chord that
// opened a thing could not always close it. Two people pressing the same
// keys got opposite answers.
//
// So the room tracks the prefix itself, wherever the keys are, and gmux
// never binds these: it sees them, finds them unbound, and lets its own
// prefix go. One answer, everywhere.
let prefixed = false;

const MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph']);

function typingIn(el) {
  return !!el && (el.isContentEditable
    || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''));
}

function roomPrefix(ev) {
  // a field is the field's: gmux stands off one too, so a chord means the
  // same nothing in both
  if (typingIn(ev.target)) return;

  // A modifier is not the key that follows the prefix, it is part of it.
  // Reaching for a capital presses Shift FIRST, and taking that as the
  // command key spent the prefix on nothing -- so the letter arrived with
  // nothing armed and every shifted chord did nothing at all.
  if (MODS.has(ev.key)) return;

  if (prefixed) {
    prefixed = false;
    if (ev.key === 'Escape') { ev.preventDefault(); return; }
    const cmd = roomKeys().find((c) => c.key === ev.key);
    if (cmd === undefined) return;
    ev.preventDefault();
    ev.stopPropagation();
    cmd.run();
    return;
  }

  if (ev.key === 'b' && ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    prefixed = true;
    // not stopped: gmux arms on the same keystroke and the next key clears
    // it again, so its own chords are untouched
  }
}

document.addEventListener('keydown', roomPrefix, true);

// +pickFrom: open a list of places and put the keyboard on the first of
// them, so the key that opens it is also the start of choosing from it.
// Pressing it again puts it away, which is what the button does.
function pickFrom(list, open, part) {
  const was = list.hidden;
  open(was);
  if (!was) return;
  // gmux gives the keys back to the pane's content after a command it ran,
  // and that would take them off the list this just opened. A frame later is
  // after that, so the focus lands and stays.
  requestAnimationFrame(() => {
    // one list now answers three keys, so a key lands on the part it asked
    // for rather than on the top of the card every time
    const at = part === undefined ? list : list.querySelector(`[data-go="${part}"]`);
    const first = (at || list).querySelector('button');
    if (first === null) return;
    first.focus();
    if (at !== list && at !== null) at.scrollIntoView({ block: 'start' });
  });
}

// The room's commands, put where gmux keeps its own.
//
// COMMANDS and KEYMAP are the tables gmux resolves a prefixed key through,
// and they are plain objects on the class: a page that hosts gmux can add to
// them. So the room's commands become commands -- bound from the defaults,
// listed by keyHelp, named in the hint line -- without gmux being taught
// anything about rooms, and without a second chord nothing else mentions.
//
// Done at mount, which is before any prefix has been pressed: the hint line
// is built the first time it is wanted and cached, so adding to the tables
// afterwards would leave it describing a keyboard that has since changed.
let bound = false;

function bindKeys() {
  // A phone has no keyboard to bind and no host element to bind it to: its
  // workspace is a client around a headless model, and +gmux looks for an
  // element in the stage. Waiting a frame for one to appear waited every
  // frame for the life of the page -- a rAF loop at sixty a second, doing
  // nothing, for the one client that can least afford it.
  if (narrow()) return;
  const ps = gmux();
  if (ps === null) { requestAnimationFrame(bindKeys); return; }
  if (bound) return;
  const G = customElements.get('gmux-host');
  if (!G || !G.COMMANDS) return;
  // In the table so they are listed and named, NOT in the keymap: the room
  // answers its own keys (below), and a key gmux also dispatched would run
  // the command twice. `fixed` is how the table says what reaches a command
  // that the keymap does not bind, so they still show their key.
  for (const c of roomKeys()) {
    G.COMMANDS[c.id] = { group: c.group, label: c.label, fixed: c.key, run: c.run };
  }
  bound = true;
}


// ---- keys the room takes back ----------------------------------------------

// file-table binds hjkl AND the arrows, so a stray ArrowRight descends into a
// directory and a stray ArrowLeft climbs out of one. An arrow is a key you
// hit by accident; a letter is one you meant. The letters stay and the arrows
// stop here -- in the capture phase, because the handler that would act on
// them is the component's own, inside its shadow root.
const TAKEN = new Set(['ArrowLeft', 'ArrowRight']);

function takeKey(ev) {
  if (!TAKEN.has(ev.key) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  // a prefixed arrow is gmux's command, and the prefix is a keystroke of its
  // own -- so the arrow after it arrives bare and would be swallowed here
  const ps = gmux();
  if (ps !== null && ps.prefixed) return;
  const through = ev.composedPath();
  if (!through.some((n) => n.tagName === 'FILE-TABLE')) return;
  // anything you can type into keeps its arrows, wherever it sits
  const on = through[0];
  if (on && (on.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(on.tagName || ''))) return;
  ev.stopPropagation();
}

// ---- the workspace's look --------------------------------------------------

// The kit's components keep their own shadow roots, so nautilus's stylesheet
// stops at their edge and their greys are literal: a selected row paints
// #f6f8fa whatever the room is. Custom properties cross that boundary, so
// the room's tokens reach inside -- but nothing in there reads them yet.
// This hands each shadow root a sheet that does, which is the whole of the
// theme that nautilus cannot reach any other way.
const SHADOW_CSS = `
  :host { color: var(--ws-ink, #e8e8ea); }
  table, thead, tbody, tr { background: transparent; }
  td, th { border-color: var(--ws-line, #2e2e38); }
  /* every row carries its own strip, so a row is readable over any room --
     a listing you cannot read is not a listing. The strip is --ws-surface,
     which is the room's to set and nothing to do with the pane's own. */
  tbody td { background: color-mix(in srgb, var(--ws-ground, #16161a) calc(var(--ws-surface, 0.72) * 100%), transparent); }
  thead th { background: color-mix(in srgb, var(--ws-raise, #1e1e24) calc(var(--ws-surface, 0.72) * 100% + 12%), transparent); color: var(--ws-dim, #7a7a84); }
  /* pointed at and picked are the same idea louder, and both are solid:
     what you are about to act on should never be ambiguous */
  tbody tr:hover td { background: var(--ws-hover, #26262e); }
  tbody tr.sel td, :host(:focus) tbody tr.sel td { background: var(--ws-sel, #2a3140); }
  a { color: var(--ws-link, #7aa7e8); }
  .dim, .muted { color: var(--ws-dim, #7a7a84); }
  /* the tree viewer's rows, for the few things --tv-* does not reach */
  .row, .file-row { color: var(--ws-ink, #e8e8ea); }
  .row-badges > * { background: var(--ws-hover, #26262e); color: var(--ws-dim, #7a7a84); }
  /* the icon grid, which the desktop is. Its own colours are light ones
     written in: the label and the two states come back as tokens, so a
     desktop reads over whatever the room is wearing. Selection goes through
     --fg-sel-bg instead, which the component already offers. */
  :host(file-grid) { color: var(--ws-ink, #e8e8ea); }
  /* a desktop stands on the wallpaper, and a wallpaper is any picture at
     all: the label carries its own ground with it, or it is a white name on
     a white sky. The shadow is the room's ground, which is the colour the
     ink was chosen to be read against either way round. */
  :host(file-grid) .lb {
    color: var(--ws-ink, #e8e8ea);
    text-shadow: 0 1px 2px var(--ws-ground, #16161a), 0 0 4px var(--ws-ground, #16161a);
  }
  :host(file-grid) .lb.unnamed { color: var(--ws-dim, #7a7a84); }
  :host(file-grid) .icon:hover { background: var(--ws-hover, #26262e); }
  /* A desktop tile is picked the way a desktop picks things: the picture
     and the name are lit SEPARATELY, not as one block. The picture sits in
     a square of its own -- square because an icon is square whatever shape
     the glyph inside it happens to be -- and the name gets a plate that
     hugs the text. Both are see-through: you are choosing something that
     stands on the wallpaper, and the wallpaper should still be under it.
     The edge is firmer than the middle, which is what makes it read as a
     held thing rather than a smear. */
  :host(file-grid[desk]) .icon { width: 124px; background: none; gap: 6px; }
  /* nothing lights up under the pointer: on a desktop the only thing worth
     saying is what is SELECTED, and a plate that follows the mouse across a
     wallpaper is noise over a picture */
  :host(file-grid[desk]) .icon:hover,
  :host(file-grid[desk]) .icon.sel { background: none; }
  :host(file-grid[desk]) .gl {
    width: 76px; height: 76px; font-size: 48px;
    display: flex; align-items: center; justify-content: center;
    border: 1px solid transparent; border-radius: 12px;
  }
  :host(file-grid[desk]) .gl img { width: 58px; height: 58px; }
  :host(file-grid[desk]) .icon.sel .gl {
    background: color-mix(in srgb, var(--ws-sel, #2a3140) 26%, transparent);
    border-color: color-mix(in srgb, var(--ws-sel, #2a3140) 62%, transparent);
  }
  /* names on a desktop are long and whole: wide enough that workspace.json
     is not broken across a line mid-word, and the plate is the width of the
     name rather than the width of the tile */
  :host(file-grid[desk]) .lb {
    width: max-content; max-width: 116px;
    padding: 1px 5px; border-radius: 7px;
    border: 1px solid transparent;
  }
  :host(file-grid[desk]) .icon.sel .lb {
    background: color-mix(in srgb, var(--ws-sel, #2a3140) 34%, transparent);
    border-color: color-mix(in srgb, var(--ws-sel, #2a3140) 70%, transparent);
    text-shadow: none;
  }
  :host(file-grid) .loading { color: var(--ws-dim, #7a7a84); }
  /* the grid's own loading line is the explorer's: a diamond and a phrase
     about directories. A desktop says it in the room's words, outside the
     grid, and an empty desktop is simply empty -- there is nothing a line of
     text in the middle of the wallpaper tells you that the wallpaper does
     not already. */
  :host(file-grid[desk]) .loading { display: none; }
`;

let shadowSheet = null;

function themeShadow(el) {
  const root = el.shadowRoot;
  if (!root || root.__themed) return;
  root.__themed = true;
  try {
    if (shadowSheet === null) {
      shadowSheet = new CSSStyleSheet();
      shadowSheet.replaceSync(SHADOW_CSS);
    }
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowSheet];
  } catch (_) {
    // a browser without constructable sheets still gets the theme, just by
    // the longer road
    const s = document.createElement('style');
    s.textContent = SHADOW_CSS;
    root.appendChild(s);
  }
}

// panes come and go as the workspace is split and walked, so this watches
// rather than sweeping once
function themeWorkspace(host) {
  const sweep = (node) => {
    if (node.nodeType !== 1) return;
    if (node.shadowRoot) themeShadow(node);
    for (const el of node.querySelectorAll('*')) if (el.shadowRoot) themeShadow(el);
  };
  sweep(host);
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) sweep(n);
  }).observe(host, { childList: true, subtree: true });
}

// ---- what this room is ----------------------------------------------------

// A room's configuration is the room: what it is called, and how its
// workspace sits on it. The wallpaper and the two dials preview as you go,
// because choosing how translucent a room is by reading a number is not
// choosing it at all -- you choose it by looking.
const setup = {
  panel: document.getElementById('roomcard'),
  open: document.getElementById('title'),
  title: document.getElementById('setTitle'),
  name: document.getElementById('setName'),
  paper: document.getElementById('setPaper'),
  fit: document.getElementById('setFit'),
  wall: document.getElementById('setWall'),
  bell: document.getElementById('setBell'),
  theme: document.getElementById('setTheme'),
  pane: document.getElementById('setPane'),
  paneAt: document.getElementById('setPaneAt'),
  surface: document.getElementById('setSurface'),
  surfaceAt: document.getElementById('setSurfaceAt'),
  empty: document.getElementById('setEmpty'),
  emptyAt: document.getElementById('setEmptyAt'),
  frame: document.getElementById('setFrame'),
  frameAt: document.getElementById('setFrameAt'),
  save: document.getElementById('setSave'),
};

// +showSetup: fill the Look face from the room. The card itself is opened
// by showCard; this is only what that face has to say.
function showSetup(on = setup.panel.hidden) {
  const room = here === null ? null : roomNamed(here);
  if (on && room === null) return;
  if (on) {
    setup.title.value = room.title || '';
    setup.name.value = room.name;
    setup.paper.value = typeof room.wallpaper === 'string' ? room.wallpaper : '';
    setup.fit.value = Object.prototype.hasOwnProperty.call(FITS, room.fit) ? room.fit : 'fill';
    setup.wall.checked = wallOf(room);
    setup.bell.value = room.bell === 'ship' ? 'ship' : 'room';
    setup.theme.value = ['light', 'device'].includes(room.theme) ? room.theme : 'dark';
    setup.pane.value = typeof room.pane === 'number' ? room.pane : 0.82;
    setup.paneAt.textContent = Number(setup.pane.value).toFixed(2);
    setup.surface.value = typeof room.surface === 'number' ? room.surface : 0.72;
    setup.surfaceAt.textContent = Number(setup.surface.value).toFixed(2);
    setup.empty.value = typeof room.empty === 'number' ? room.empty : 0.3;
    setup.emptyAt.textContent = Number(setup.empty.value).toFixed(2);
    setup.frame.value = typeof room.frame === 'number' ? room.frame : 1;
    setup.frameAt.textContent = Number(setup.frame.value).toFixed(2);
  } else {
    draw();                             // put back whatever was being previewed
  }
}

// the room is dressed as you type, so you are choosing by looking at it
function previewSetup() {
  const room = here === null ? null : roomNamed(here);
  if (room === null) return;
  setup.paneAt.textContent = Number(setup.pane.value).toFixed(2);
  setup.surfaceAt.textContent = Number(setup.surface.value).toFixed(2);
  setup.emptyAt.textContent = Number(setup.empty.value).toFixed(2);
  setup.frameAt.textContent = Number(setup.frame.value).toFixed(2);
  const shown = {
    ...room,
    theme: setup.theme.value,
    wallpaper: setup.paper.value.trim(),
    fit: setup.fit.value,
    wall: setup.wall.checked,
    pane: Number(setup.pane.value),
    surface: Number(setup.surface.value),
    empty: Number(setup.empty.value),
    frame: Number(setup.frame.value),
  };
  dress(shown);
  // the icons are the layer's business rather than the room's look, so the
  // dressing alone would leave that one dial dead under the hand
  paintLayer(shown);
}


setup.paper.addEventListener('input', previewSetup);
setup.fit.addEventListener('change', previewSetup);
setup.wall.addEventListener('change', previewSetup);
setup.theme.addEventListener('change', previewSetup);
setup.pane.addEventListener('input', previewSetup);
setup.surface.addEventListener('input', previewSetup);
setup.empty.addEventListener('input', previewSetup);
setup.frame.addEventListener('input', previewSetup);

setup.save.addEventListener('click', () => {
  const room = here === null ? null : roomNamed(here);
  if (room === null) return;
  const want = setup.name.value.trim();
  const decor = { ...room };
  delete decor.name;
  delete decor.workspace;               // the arrangement is not this panel's
  const title = setup.title.value.trim();
  if (title) decor.title = title;
  else delete decor.title;
  const paper = setup.paper.value.trim();
  if (paper) decor.wallpaper = paper;
  else delete decor.wallpaper;
  decor.fit = setup.fit.value;
  decor.wall = setup.wall.checked;
  decor.bell = setup.bell.value;
  decor.theme = setup.theme.value;
  decor.pane = Number(setup.pane.value);
  decor.surface = Number(setup.surface.value);
  decor.empty = Number(setup.empty.value);
  decor.frame = Number(setup.frame.value);
  // the panel goes now. A command draws its own answer before it asks the
  // ship, so waiting on the poke only holds the panel open over a slow
  // read for an answer the page already has.
  showCard(false);
  command({ do: 'decorate', name: room.name, decor }).catch(fail);
  // the name is the directory, the url and the workspace's key, so it moves
  // last and takes the page with it
  if (want !== room.name && NAMEABLE.test(want)) {
    command({ do: 'rename', was: room.name, now: want })
      .then(() => history.replaceState(null, '', urlFor('room')))
      .catch(fail);
  }
});

// ---- what a room says about itself -----------------------------------------
//
// about.md, in the room's own directory, beside room.json and workspace.json.
// A room's own file rather than a field on the room: prose wants an editor,
// and there is already a good one a click away. It appears on the desktop
// like anything else in the directory, and editing it is opening it.
const ABOUT = 'about.md';

const about = {
  panel: document.getElementById('roomcard'),
  says: document.getElementById('aboutSays'),
  who: document.getElementById('cardWho'),
  open: document.getElementById('title'),
  faceAbout: document.getElementById('cardAbout'),
  faceLook: document.getElementById('cardLook'),
  tabAbout: document.getElementById('tabAbout'),
  tabLook: document.getElementById('tabLook'),
  pen: document.getElementById('aboutPen'),
  penRow: document.querySelector('#cardAbout .penrow'),
  edit: document.getElementById('aboutEdit'),
  text: document.getElementById('aboutText'),
  keep: document.getElementById('aboutKeep'),
  drop: document.getElementById('aboutDrop'),
};

let told = null;        // the room whose words are in the panel
let said = null;        // what about.md holds, or null when there is no file
let penning = false;    // the card is being written in rather than read

function aboutRoad(name) {
  return `${atRoom(name)}${ABOUT}`;
}

// +sayAbout: put the room's words up, fetching them the first time.
//
// Markdown is the kit's to render; nautilus only asks. A room with nothing
// written about it says so plainly and offers the pen, because an empty
// panel reads as a failure rather than as an invitation.
async function sayAbout(name) {
  if (told === name) return;
  about.says.replaceChildren(wordsWait());
  told = name;
  let text = null;
  try {
    const res = await fetch(`${BALL}${aboutRoad(name)}`, { cache: 'no-store' });
    if (res.ok) text = await res.text();
    else if (res.status !== 404) throw new Error(`could not read ${ABOUT} (${res.status})`);
  } catch (_) {
    text = null;
  }
  if (told !== name) return;                    // walked on while it came
  said = text;
  about.says.replaceChildren(wordsOf(text));
}

// +ballPost: a form the ball takes, which is how the explorer writes too --
// no second way of saying the same thing, and the same weir decides it.
async function ballPost(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    redirect: 'manual',
    body: new URLSearchParams(params),
  });
  if (res.status >= 400) throw new Error((await res.text()) || `failed (${res.status})`);
}

// +penAbout: write the room's words here rather than somewhere else. The
// card holds the markdown as it is written and shows it rendered when it is
// kept, so the thing you are editing and the thing you are reading are the
// same card.
function penAbout(on) {
  penning = on;
  about.edit.hidden = !on;
  about.says.hidden = on;
  about.penRow.hidden = on;
  if (on) {
    about.text.value = said === null ? '' : said;
    about.text.focus();
  }
}

async function keepAbout() {
  const name = told;
  if (name === null) return;
  const words = about.text.value;
  about.keep.disabled = true;
  try {
    // a file that is not there yet is made before it is written: the ball
    // takes the making on the directory and the writing on the file
    if (said === null) {
      await ballPost(`${BALL}${atRoom(name)}`,
        { action: 'create-file', filename: ABOUT, blot: '/mime' });
    }
    await ballPost(`${BALL}${aboutRoad(name)}`, { action: 'write-text', content: words });
    said = words;
    penAbout(false);
    about.says.replaceChildren(wordsOf(words));
  } catch (err) {
    fail(err);
  } finally {
    about.keep.disabled = false;
  }
}

about.pen.addEventListener('click', () => penAbout(true));
about.drop.addEventListener('click', () => penAbout(false));
about.keep.addEventListener('click', keepAbout);

function wordsWait() {
  const p = document.createElement('p');
  p.className = 'dim';
  p.textContent = 'reading\u2026';
  return p;
}

function wordsOf(text) {
  if (typeof text === 'string' && text.trim() !== '') {
    const body = document.createElement('div');
    body.className = 'said';
    const md = window.marked;
    if (md && typeof md.parse === 'function') body.innerHTML = md.parse(text);
    else body.textContent = text;
    return body;
  }
  const p = document.createElement('p');
  p.className = 'dim';
  p.textContent = 'No description.';
  return p;
}

// +showCard: what this room IS -- what it says about itself, and how it
// looks. Two faces of one card rather than two cards: they were never shown
// together, which is a card with two faces said the long way.
function showCard(on = about.panel.hidden, face = null) {
  const room = here === null ? null : roomNamed(here);
  if (on && room === null) return;
  about.panel.hidden = !on;
  about.open.classList.toggle('on', on);
  if (!on) { draw(); return; }     // put back whatever was being previewed
  about.who.textContent = room.title || room.name;
  turnTo(face === null ? (about.faceLook.hidden ? 'about' : 'look') : face);
}

// +turnTo: which face is up. Each fills itself as it is turned to, so what
// you are looking at is what the room says now rather than when the card
// was last opened.
function turnTo(face) {
  const look = face === 'look';
  about.faceLook.hidden = !look;
  about.faceAbout.hidden = look;
  about.tabLook.classList.toggle('on', look);
  about.tabAbout.classList.toggle('on', !look);
  if (look) showSetup(true);
  else { penAbout(false); sayAbout(here); }
}

// the name opens it; it opens on whichever face it was left on
function showAbout(on = about.panel.hidden) { showCard(on); }

about.tabAbout.addEventListener('click', () => turnTo('about'));
about.tabLook.addEventListener('click', () => turnTo('look'));
document.getElementById('cardShut').addEventListener('click', () => showCard(false));

about.open.addEventListener('click', (ev) => { ev.stopPropagation(); showAbout(); });

// ---- the way out ----------------------------------------------------------

// The bar says how many doors this room has; saying it is also offering to
// use them. Each way out is the room it reaches and the floor that room is
// on, because a door to another floor is the one case where the name alone
// does not tell you where you are going.
//
// The doors, the floor and the starred rooms are three lists of one kind of
// thing -- a room, and a word on how you get to it -- so they share the row
// and the section below, and differ only in which rooms they hold.
//
// A pointer opens each from its own mark. A thumb gets one mark: three of
// them at a size worth tapping is three times the bar spent on one question,
// so on a phone +paintWays carries all three and the other two marks step
// out. Which is why these are built as parts rather than as whole lists.

// +goRow: a room, and how you get to it. The hint is what the part it is in
// knows that the name does not.
function goRow(room, hint, says) {
  const b = document.createElement('button');
  b.type = 'button';

  const name = document.createElement('span');
  name.className = 'where';
  name.textContent = room.title || room.name;

  const far = document.createElement('span');
  far.className = 'floor';
  far.textContent = hint;

  b.append(name, far);
  if (says) b.title = says;
  if (room.name === here) b.classList.add('on');
  b.addEventListener('click', () => { shutGo(); walkTo(room.name); });
  return b;
}

// +goPart: one heading and its rows, or one heading and why there are none.
// Named, so a key can open a list on the part it asked for.
function goPart(which, says, rows, empty) {
  const part = document.createElement('section');
  part.dataset.go = which;
  part.append(heading(says), ...(rows.length === 0
    ? [Object.assign(document.createElement('p'), { className: 'none', textContent: empty })]
    : rows));
  return part;
}

function shutGo() { showWays(false); showFloor(false); showPins(false); }

function doorPart() {
  const out = here === null ? [] : exits(here);
  return goPart('doors', 'Doors',
    out.map((e) => {
      const room = roomNamed(e.to);
      return goRow(room, titleOfFloor(floorOf(room)), e.label);
    }),
    'No doors out of this room. Dig one on the plan.');
}

function pinPart() {
  return goPart('pins', 'Starred',
    rooms.filter((r) => r.pinned).map((r) => goRow(r, titleOfFloor(floorOf(r)))),
    'Nothing pinned. Pin a room with its star on the plan.');
}

function floorPart() {
  const on = myFloor();
  return goPart('floor', on === null ? 'No floor' : titleOfFloor(on),
    held(on).map((r) => goRow(r, r.name === here
      ? ''
      : exits(here).some((e) => e.to === r.name) ? 'through a door' : '')),
    'No rooms on this floor.');
}

// On a phone this is the only one of the three marks you can press, so its
// list holds all three -- as tabs rather than as one card you scroll, because
// the floor is a long enumeration and stacking it under the other two puts it
// between you and nothing you were looking for.
//
// The head names the live list, so the part's own heading would say it twice
// and comes off.
let goTab = 'doors';

// +tabGlyph: the mark a tab is, taken from the button that draws it on a
// pointer. The three glyphs are drawn once, in the markup, and the phone's
// tabs are the same paths -- a second copy of the path data here is a door
// that stops matching the door two lines up the moment either is redrawn.
function tabGlyph(sel) {
  const path = document.querySelector(sel);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-8 -8 16 16');
  svg.setAttribute('aria-hidden', 'true');
  if (path !== null) svg.appendChild(path.cloneNode(true));
  return svg;
}

// what the list you are looking at is called
function goSays(which) {
  if (which === 'pins') return 'Starred';
  if (which !== 'floor') return 'Doors';
  const on = myFloor();
  return on === null ? 'No floor' : titleOfFloor(on);
}

// The head of the phone's one list: what you are looking at, and the three
// marks that change it. Marks rather than words for the tabs -- these are the
// three the bar already taught you, and three words across a phone's width
// leaves the floor's name nowhere to go -- with the name of the live one
// spelled out beside them, which is where the floor's own name lands. Each
// mark says what it is on hover, and carries the same as its label.
//
// The same shape the notifications list keeps: what this is on the left, what
// changes it on the right.
function waysHead() {
  const p = document.createElement('p');
  p.className = 'head tabs';

  const says = document.createElement('span');
  says.className = 'says';
  says.textContent = goSays(goTab);
  p.appendChild(says);

  for (const [which, glyph, counted] of [
    ['doors', '#holds .swing', 'holdsAt'],
    ['pins', '#barPins .star', 'pinsAt'],
    ['floor', '#barFloor .storey', 'floorAt'],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (goTab === which ? ' on' : '');
    b.title = goSays(which);
    b.setAttribute('aria-label', goSays(which));
    b.appendChild(tabGlyph(glyph));
    // and the number, read off the very span the pointer's mark shows it in
    // rather than counted again here -- for the reason +tabGlyph clones the
    // path instead of holding its own copy: two tallies of one thing is two
    // things to keep in step. +tally leaves it empty at nought, so nought
    // puts no badge up, which is what the pointer's marks do too.
    const at = document.getElementById(counted);
    const says = at === null ? '' : at.textContent;
    if (says !== '') {
      const n = document.createElement('span');
      n.className = 'at';
      n.textContent = says;
      b.appendChild(n);
    }
    b.addEventListener('click', (ev) => { ev.stopPropagation(); goTab = which; paintWays(); });
    p.appendChild(b);
  }
  shutInto(p, () => showWays(false));
  return p;
}

// the three keys still mean three lists; on a phone that is three tabs of
// the one list, so a key turns to its tab before the list opens on it
function goKey(which) {
  const was = goTab;
  goTab = which;
  if (els.ways.hidden || was !== which) { showWays(false); pickFrom(els.ways, showWays); }
  else paintWays();
}

function goPartNamed(which) {
  return which === 'pins' ? pinPart() : which === 'floor' ? floorPart() : doorPart();
}

function paintWays() {
  if (!narrow()) { els.ways.replaceChildren(doorPart()); return; }
  const part = goPartNamed(goTab);
  const said = part.querySelector('.head');
  if (said !== null) said.remove();
  els.ways.replaceChildren(waysHead(), part);
}

function showWays(on = els.ways.hidden) {
  if (on) { paintWays(); showPins(false); showFloor(false); showNotes(false); }
  els.ways.hidden = !on;
  els.holds.classList.toggle('on', on);
}

// ---- what has happened worth looking at ------------------------------------
//
// A notification names a MOMENT -- the place to look, which is what a pane
// shows -- and the rooms it is for. Naming none means it is for the ship, so
// every room shows it.
const noteButton = document.getElementById('barNotes');

// Whether the bell is reading every note the ship holds or only the ones
// about this room. The ROOM says which, in its config beside its theme and
// its opacity -- it was a toggle in the head of the list, which is to say
// it was forgotten every time you walked anywhere.
//
// This room is the default. You are standing somewhere, and what happened
// here is what the bell over that room's name is offering to tell you. A
// room kept as a lookout can say the ship instead.
//
// "This room" means notes that NAME this room, not the ones a room happens
// to show. A note naming no rooms is for the ship and reaches every room;
// counting those here made the two readings identical wherever no other
// room had anything, which is to say nearly always.
// a look taken while you are here, over what the room says it is. Null is
// "whatever the room says"; walking anywhere forgets it, because it was
// about this visit and not about you.
let scopeNow = null;

function notesEverywhere() {
  if (scopeNow !== null) return scopeNow;
  const room = here === null ? null : roomNamed(here);
  return room !== null && room.bell === 'ship';
}

// +inScope: the notes the bell counts AND the list shows. One reading, so
// the number on the mark and the rows under it cannot disagree -- they did:
// the list asked which notes name this room and the count asked which ones
// reach it, which is every ship-wide note as well. A room with nothing of
// its own wore the ship's number and then opened on nothing.
function inScope() {
  if (notesEverywhere()) return notes.slice();
  if (here === null) return [];
  // Named for this room, and nothing else. Not the ship's notes, which
  // reach every room and belong to none; not a note whose own rooms have
  // since gone, which is no longer named for anywhere. Both are still
  // there under Everywhere -- which is what Everywhere is for.
  return notes.filter((n) => (Array.isArray(n.rooms) ? n.rooms : []).includes(here));
}

function unseen() {
  return inScope().filter((n) => n.seen !== true);
}

function paintNotes() {
  const out = inScope();
  if (out.length === 0) {
    els.notes.replaceChildren(notesHead(), Object.assign(
      document.createElement('p'),
      { className: 'none',
        textContent: notesEverywhere()
          ? 'Nothing has happened yet.'
          : 'Nothing about this room yet.' },
    ));
    return;
  }
  els.notes.replaceChildren(notesHead(), ...out.map((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'note' + (n.seen === true ? ' seen' : '');

    const what = document.createElement('span');
    what.className = 'where';
    what.textContent = n.title || n.moment || 'Something happened';

    const why = document.createElement('span');
    why.className = 'floor';
    const want = Array.isArray(n.rooms) ? n.rooms : [];
    why.textContent = want.length === 0 ? 'the whole ship' : want.map(titleOf).join(', ');

    b.append(what, why);
    if (n.body) b.title = n.body;
    b.addEventListener('click', () => openNote(n));

    // putting one away is saying you are done with it, which is not the
    // same as having looked: the cross is beside it rather than instead
    const gone = document.createElement('button');
    gone.type = 'button';
    gone.className = 'sealDoor';
    gone.title = 'Forget this';
    gone.textContent = '\u00d7';
    gone.addEventListener('click', (ev) => {
      ev.stopPropagation();
      notes = notes.filter((x) => x.id !== n.id);
      paintNotes();
      draw();
      command({ do: 'forget', id: n.id }).catch(fail);
    });

    const row = document.createElement('span');
    row.className = 'noteRow';
    // Having READ it is not having looked at it, and not being done with
    // it: three different things, so the ones that are not the row itself
    // sit beside it. Only an unread note offers the first -- a control
    // that does nothing is still something to read past.
    if (n.seen !== true) {
      const read = document.createElement('button');
      read.type = 'button';
      read.className = 'markRead';
      read.title = 'Mark as read';
      read.textContent = '\u25cf';
      read.addEventListener('click', (ev) => { ev.stopPropagation(); markSeen([n.id]); });
      row.append(b, read, gone);
    } else {
      row.append(b, gone);
    }
    return row;
  }));
}

// +openNote: go and look at it. The moment is a path, so this is the same
// opening as a file off the desktop -- at the workspace's outermost pane,
// never spending whichever pane happened to be active.
function openNote(n) {
  showNotes(false);
  markSeen([n.id]);
  if (typeof n.moment === 'string' && n.moment !== '') openAt(n.moment);
}

function showNotes(on = els.notes.hidden) {
  if (on) { paintNotes(); showWays(false); showPins(false); showFloor(false); }
  els.notes.hidden = !on;
  noteButton.classList.toggle('on', on);
}

noteButton.addEventListener('click', (ev) => { ev.stopPropagation(); showNotes(); });

// ---- the floor you are standing on -----------------------------------------
//
// A door is somewhere you can step; a floor is where you already are. The
// list is everyone sharing it, under the floor's own name -- the one place
// in the bar that says which storey of the ship this is.
const floorButton = document.getElementById('barFloor');

function myFloor() {
  const mine = floorOf(here === null ? null : roomNamed(here));
  if (mine !== null) return mine;
  return floors.length === 0 ? null : floors[0].name;
}

// +heading: the one line at the top of a drop-up saying what the list is.
// Not a row: it is the only thing in the card you cannot walk to.
function notesHead() {
  const p = heading('Notifications');
  // The room says which of these the bell counts (its config, beside its
  // theme); this says which you are LOOKING at, now, without changing what
  // the room is. Standing somewhere and glancing at the whole ship is a
  // thing you do often and a thing you mean once.
  // It stands against the title rather than among the controls: it says what
  // the heading means -- Notifications, of where -- and changing it changes
  // nothing but what you are reading. The thing that ACTS keeps the far end
  // of the line to itself. Two pills side by side read as a pair of settings,
  // and one of them was not a setting.
  const wide = notesEverywhere();
  const t = document.createElement('button');
  t.type = 'button';
  t.className = 'scope';
  t.textContent = wide ? 'Everywhere' : 'This room';
  t.title = wide
    ? 'Showing every note. Click for this room only.'
    : 'Showing this room. Click for everywhere.';
  t.addEventListener('click', (ev) => {
    ev.stopPropagation();
    scopeNow = !wide;
    paintNotes();
  });
  p.appendChild(t);
  // Only when there is something to do. A control that is always there and
  // usually does nothing teaches you to stop reading it.
  const fresh = unseen();
  if (fresh.length === 0) { shutInto(p, () => showNotes(false)); return p; }
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'doAll';
  all.textContent = 'mark all read';
  // and it says which notes it means, because the list it sits over is not
  // always all of them: a reader standing in a room sees that room, and a
  // button that marked the ship read from there would be marking things the
  // reader cannot see.
  all.title = fresh.length === 1
    ? 'Mark the one unread note as read'
    : `Mark all ${fresh.length} unread notes ${wide ? 'on the ship' : 'in this room'} as read`;
  all.addEventListener('click', (ev) => {
    ev.stopPropagation();
    markSeen(fresh.map((n) => n.id));
  });
  p.appendChild(all);
  shutInto(p, () => showNotes(false));
  return p;
}

// +shutInto: the way out of a list that has taken the screen.
//
// On a pointer a list is a card over the page and anywhere off it is the way
// back (see the pointerdown above). A phone's list IS the page now, so there
// is no off it -- the mark in the bar that opened it still closes it, and
// this is the close the room card keeps, for the reader who does not know
// that. Nothing on a pointer, which has its whole page to press.
function shutInto(head, close) {
  if (!narrow()) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'shutList';
  b.title = 'Close';
  b.setAttribute('aria-label', 'Close');
  b.textContent = '×';
  b.addEventListener('click', (ev) => { ev.stopPropagation(); close(); });
  head.appendChild(b);
}

// +markSeen: notes you are done with, without going to look at them.
//
// Opening one marks it too (see +openNote) -- that is having looked. This
// is the other way, for the ones you only needed to know about. The page
// says so at once and tells the ship after: the count is what the reader
// has seen, and it should not wait on a round trip to say so.
//
// Already-seen ids are dropped rather than re-acked, so marking all read
// twice pokes nothing the second time.
function markSeen(ids) {
  const want = new Set();
  for (const id of ids) {
    const n = notes.find((x) => x.id === id);
    if (n && n.seen !== true) want.add(id);
  }
  if (want.size === 0) return;
  notes = notes.map((x) => (want.has(x.id) ? { ...x, seen: true } : x));
  paintNotes();
  draw();
  // One poke for a handful, one poke for a hundred. A note at a time is
  // right when there is a note; marking a long list read is one gesture
  // and should not be a hundred requests against an origin a browser
  // gives six connections to. `all` is only honest when nothing unread is
  // being left behind, so it is asked for by the count and not the button.
  if (want.size === unseenEverywhere().length) command({ do: 'seen-all' }).catch(fail);
  else for (const id of want) command({ do: 'seen', id }).catch(fail);
}

// +unseenEverywhere: what the SHIP has unread, whatever this room is
// looking at. The bulk ack acks all of it, so it may only be used when
// that is what was asked for.
function unseenEverywhere() {
  return notes.filter((n) => n.seen !== true);
}

function heading(says) {
  const p = document.createElement('p');
  p.className = 'head';
  p.textContent = says;
  return p;
}


// A pinned room is one you keep to hand: reachable from anywhere, whatever
// door you would otherwise have to walk through to get to it. The plan is
// where you pin one; this is what pinning it was for.

function paintFloor() { els.floorRooms.replaceChildren(floorPart()); }

function showFloor(on = els.floorRooms.hidden) {
  if (on) { paintFloor(); showWays(false); showPins(false); showNotes(false); }
  els.floorRooms.hidden = !on;
  floorButton.classList.toggle('on', on);
}

floorButton.addEventListener('click', (ev) => { ev.stopPropagation(); showFloor(); });

const pinButton = document.getElementById('barPins');

function paintPins() { els.pins.replaceChildren(pinPart()); }

function showPins(on = els.pins.hidden) {
  if (on) { paintPins(); showWays(false); showFloor(false); showNotes(false); }
  els.pins.hidden = !on;
  pinButton.classList.toggle('on', on);
}

pinButton.addEventListener('click', (ev) => { ev.stopPropagation(); showPins(); });

els.holds.addEventListener('click', (ev) => { ev.stopPropagation(); showWays(); });

// Anywhere else puts it away, including inside the workspace -- and the
// cards in the middle go the same way as the drop-ups, because a press
// outside a thing you opened is how you say you are done with it.
//
// The button that opens a panel is NOT outside it for this purpose, even
// though it sits outside in the markup: this runs on pointerdown and the
// button acts on click, so counting it would close the panel and let the
// button open it again in the one gesture, and the panel would never look
// shut when you pressed the thing that shut it.
window.addEventListener('pointerdown', (ev) => {
  const t = ev.target;
  const out = (panel, by) => !panel.contains(t) && !by.contains(t);
  const away = (panel, by) => !panel.hidden && out(panel, by);
  if (away(els.ways, els.holds)) showWays(false);
  if (away(els.pins, pinButton)) showPins(false);
  if (away(els.floorRooms, floorButton)) showFloor(false);
  if (away(els.notes, noteButton)) showNotes(false);
  if (away(about.panel, about.open)) showCard(false);
}, true);

// ---- the bar ---------------------------------------------------------------

// The room's controls run along the bottom. Fixed and visible is the default,
// because the bar is how you know where you are -- a window manager's chrome
// should not have to be summoned. Hidden, it gives the workspace the whole
// window and comes back when you reach the bottom edge, the way gmux's
// quickbar answers a pane's top edge.
//
// The top belongs to the panes: that is where a pane's own bar lives, and
// nautilus putting its chrome there would have the two competing.
const BAR = { edge: 24 };

const bar = {
  el: document.getElementById('bar'),
  work: document.getElementById('barWork'),
  plan: document.getElementById('barPlan'),
  hide: document.getElementById('barHide'),
};

let barShown = true;
let peeking = false;

function paintBar() {
  // the bar carries its own state, and the room wants to know too: its
  // desktop and the plan over it both take the space a hidden bar gives up
  bar.el.classList.toggle('nobar', !barShown);
  bar.el.classList.toggle('peek', peeking);
  els.room.classList.toggle('nobar', !barShown);
  bar.hide.textContent = barShown ? '\u25BE' : '\u25B4';
  bar.hide.title = barShown ? 'Hide this bar' : 'Keep this bar';
}

function showBar(on = !barShown) {
  barShown = on;
  peeking = false;
  paintBar();
}

bar.hide.addEventListener('click', () => showBar());
bar.work.addEventListener('click', () => surface('work'));
bar.plan.addEventListener('click', () => surface('plan'));

// the bottom edge of the window brings a hidden bar back; coming away from
// it lets the bar go again
function onEdge(ev) {
  if (barShown) return;
  const from = window.innerHeight - ev.clientY;
  const was = peeking;
  if (from <= BAR.edge) peeking = true;
  else if (peeking && from > BAR.edge * 3) peeking = false;
  if (peeking !== was) paintBar();
}

window.addEventListener('pointermove', onEdge);
paintBar();

// ---- what is kept in a room ------------------------------------------------

// A room is a place; a wham is a condition you keep in one. The two are
// separate nexuses and stay that way -- this reads states over http the same
// as any other reader would, and nautilus knows nothing about a wham beyond
// its name, where it stands, and when it next falls due.
const STATES = '/grubbery/states';
let whams = [];

async function readWhams() {
  try {
    const res = await fetch(`${STATES}/data`, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json();
    whams = body.whams || [];
  } catch (err) {
    // states may not be running, and a ship without it is still a ship
    whams = [];
  }
}

function keptIn(room) {
  return whams
    .filter((w) => w.room === room)
    .sort((x, y) => x.name.localeCompare(y.name));
}

// green, amber, red: told, told otherwise, and not known
function standing(w) {
  if (w.ok === true) return 'ok';
  if (w.ok === false) return 'bad';
  return 'moot';
}

// how long until the rule next puts it back to not known
function due(w) {
  if (!w.until_ms) return '';
  const off = w.until_ms - Date.now();
  if (off <= 0) return 'now';
  const mins = Math.round(off / 60000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

async function say(w, ok) {
  const was = w.ok;
  w.ok = ok;                        // drawn before the telling, as ever
  drawKept();
  try {
    const res = await fetch(`${STATES}/do`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ do: 'say', id: w.id, ok }),
    });
    if (!res.ok) throw new Error(await res.text());
    await readWhams();
  } catch (err) {
    w.ok = was;
    fail(err);
  }
  drawKept();
}

function drawKept() {
  const mine = here === null ? [] : keptIn(here);
  els.kept.replaceChildren(...mine.map((w) => {
    const li = document.createElement('li');
    li.className = `kept ${standing(w)}`;

    const marks = document.createElement('span');
    marks.className = 'says';
    for (const [ok, mark, says] of [[true, '\u2713', 'Say it is so'],
      [null, '?', 'Say it is not known'],
      [false, '\u00d7', 'Say it is not so']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `say ${ok === true ? 'ok' : ok === false ? 'bad' : 'moot'}`;
      b.textContent = mark;
      b.title = says;
      if (w.ok === ok) b.classList.add('standing');
      b.addEventListener('click', () => say(w, ok));
      marks.append(b);
    }

    const name = document.createElement('span');
    name.className = 'what';
    name.textContent = w.name;

    const when = document.createElement('span');
    when.className = 'when';
    when.textContent = due(w);
    when.title = w.until_ms ? 'until it goes back to not known' : '';

    li.append(marks, name, when);
    return li;
  }));
}

// ---- where else this room goes ---------------------------------------------


// Walking is a redraw, with a moment of dark between so it reads as leaving
// one place and arriving in another.
function walkTo(name) {
  scopeNow = null;                      // the look was about the room you left
  told = null;                       // another room says other things
  said = null;
  if (roomNamed(name) === null) return;
  onFloor = null;                         // the plan follows where you are
  // Already standing there: there is no step to take, so there is no step to
  // show. The fade takes the room to nothing and back, which over a bright
  // wallpaper is the dark page behind it flashing through -- a walk you did
  // not make, drawn as if you had.
  if (name === here) { draw(); return; }
  els.room.classList.add('leaving');
  setTimeout(() => {
    here = name;
    // the door is a step, so it is an entry in the history: walking is
    // walking, and the back button turns round
    if (showing === 'room') history.pushState(null, '', urlFor('room'));
    draw();
    els.room.classList.remove('leaving');
  }, 180);
}

// ---- the plan -------------------------------------------------------------

const shipView = document.getElementById('ship');

// Whether the plan is raised over the room, read off the url rather than
// held beside it. You are always in a room -- the plan is a surface over
// the one you are in, as the desktop and the workspace are, so this says
// what is on top and never that you are somewhere else.
let showing = urlRoom() === null ? 'ship' : 'room';

// +narrow: whether this is the mobile interface. ONE flag decides, published
// as window.PsMobile -- mobile and desktop are separate interfaces and must
// not each invent a test. A width here and a pointer there is how the two
// drift apart, and they did: a second reading that followed the width live
// swapped this room's bar to the top of a workspace that was still tiled.
//
// It is settled in the head, before the first paint, because the class the
// layout rules key on has to be on the root by then (see phone.js). The
// explorer reads the same answer from the same place.
function narrow() {
  return !!window.PsMobile;
}

function show(which, push = true) {
  showing = which;
  shipView.hidden = which !== 'ship';
  if (which === 'ship') {
    drawPlan();
    view.h = view.w * shape();
    // the plan is given its view at once, even with nothing on it yet: the
    // wave is drawn the moment the first read starts, and without a viewBox
    // it would be drawn in raw pixels in the corner of the window
    applyView();
    aim();
  }
  if (push) history.pushState(null, '', urlFor(which));
  paintSurface();
}

// the path is where you are, so going back is reading it again
window.addEventListener('popstate', () => {
  const name = urlRoom();
  if (name !== null && roomNamed(name) !== null) here = name;
  show(name === null ? 'ship' : 'room', false);
  repaint();
});
const plan = {
  floors: document.getElementById('floors'),
  fit: document.getElementById('fit'),
};


// ---- the floor plan -------------------------------------------------------

const MAP = { w: 400, h: 330, r: 26, grid: 80, origin: 40 };
const map = document.getElementById('map');

// What part of the plan is on screen. The whole of it, until you zoom.
const view = { x: 0, y: 0, w: MAP.w, h: MAP.h };
let gridLayer = null;
let picked = null;

// ---- the floor you are looking at ------------------------------------------

// A floor is a third coordinate, and unlike a room's place it does not depend
// on the grid: a room is on the same floor whichever grid you look through.
// So it sits beside the places on the room rather than inside them.
//
// Which floor the plan shows follows the room you are standing in, until you
// say otherwise by picking a tab.
let floors = [];
let onFloor = null;

function floorNames() {
  return floors.map((f) => f.name);
}

function floorOf(room) {
  if (room === undefined || room === null) return null;
  return floorNames().includes(room.floor) ? room.floor : null;
}

// the floor the plan is on: the one you picked, else the one you are standing
// on, else the bottom of the stack
function floor() {
  if (onFloor !== null && floorNames().includes(onFloor)) return onFloor;
  const mine = floorOf(here === null ? null : roomNamed(here));
  if (mine !== null) return mine;
  return floors.length === 0 ? null : floors[0].name;
}

function titleOfFloor(name) {
  const f = floors.find((x) => x.name === name);
  return f === undefined ? name : (f.title || f.name);
}

// The rooms standing on one floor. A room with no floor yet counts as being on
// the bottom one, which is where settling is about to put it, so the plan does
// not briefly show a ship with rooms missing.
function held(name = floor()) {
  const bottom = floors.length === 0 ? null : floors[0].name;
  return rooms.filter((r) => (floorOf(r) === null ? name === bottom : r.floor === name));
}

// how far apart two floors are in the stack, which is what makes a lift point
// up or down rather than merely elsewhere
function climb(from, to) {
  const ns = floorNames();
  return ns.indexOf(to) - ns.indexOf(from);
}

// What the plan should be looking at: the room you are standing in, or the
// middle of the rooms when you are standing nowhere one of them is.
function focus(which = floor()) {
  const at = placements(which);
  const mine = here === null ? undefined : at.get(here);
  if (mine !== undefined) return { x: mine.x, y: mine.y };

  const all = [...at.values()];
  if (all.length === 0) return { x: MAP.origin, y: MAP.origin };
  return {
    x: all.reduce((t, q) => t + q.x, 0) / all.length,
    y: all.reduce((t, q) => t + q.y, 0) / all.length,
  };
}

// The view the plan wants: the room you are standing in in the middle, far
// enough out that the rest of the floor is still around you.
//
// Centred on you rather than on the middle of the rooms, because where you
// are is what the plan is answering first. The view is then sized from how
// far the furthest room is from you, in both directions, so centring on
// yourself never pushes anything off the edge.
// The view that holds the whole floor, as large as it will go.
//
// Framed on what is THERE rather than on where you are standing. Centring on
// your own room meant the view had to reach as far as the farthest room on
// the opposite side -- so standing at the edge of a floor fitted the floor
// into a quarter of the window with the rest empty, and the same floor
// framed differently depending on which room you happened to be in.
//
// The frame is the box the rooms actually occupy. That is the smallest view
// containing all of them, so it is also the biggest they can be drawn, and
// it is the same frame whichever room you are standing in.
function fitting(which = floor()) {
  const at = placements(which);
  const all = held(which).map((r) => at.get(r.name)).filter((q) => q !== undefined);
  if (all.length === 0) {
    const mid = focus(which);
    return { x: mid.x - MAP.w / 2, y: mid.y - MAP.h / 2, w: MAP.w, h: MAP.h };
  }

  const pad = MAP.r + 30;   // the room, its name under it, and air
  const lo = {
    x: Math.min(...all.map((q) => q.x)) - pad,
    y: Math.min(...all.map((q) => q.y)) - pad,
  };
  const hi = {
    x: Math.max(...all.map((q) => q.x)) + pad,
    y: Math.max(...all.map((q) => q.y)) + pad,
  };
  const mid = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2 };

  // whichever of the two needs more room, so nothing falls outside either way
  const tall = shape();
  const w = clamp(
    Math.max(hi.x - lo.x, (hi.y - lo.y) / tall),
    MAP.grid * 3,
    MAP.grid * 400,
  );
  const h = w * tall;
  return { x: mid.x - w / 2, y: mid.y - h / 2, w, h };
}

// What the small map frames: where you are, and the slots a neighbour could
// stand in. Not the whole floor -- from inside a room the useful question is
function fit() {
  const v = fitting();
  view.x = v.x;
  view.y = v.y;
  view.w = v.w;
  view.h = v.h;
  applyView();
}

// Point the plan at where you are. Done when the plan is opened and when the
// grid changes, not on every read of the ship: moving the view under someone
// who is looking around it is worse than their having to find their way back.
//
// A page opened straight onto the plan shows it before it has read the ship,
// so there is nothing to aim at yet and the first read does the aiming.
//
// The Fit button asks for exactly this, so wandering off is always one click
// from being back where the plan started you.
let looked = false;

function aim() {
  if (rooms.length === 0) return;
  fit();
  looked = true;
}

// The plan fills whatever space the window gives it, so the shape of its view
// is measured rather than fixed. The small map keeps its own fixed shape,
// which is why only this one asks.
function shape() {
  const box = map.getBoundingClientRect();
  return box.width > 0 ? box.height / box.width : MAP.h / MAP.w;
}

// How many plan units one screen pixel is worth. Anything that should be the
// same size on screen however far in you are zoomed -- and now, however big
// the window has made the map -- is measured in these.
function perPx() {
  const box = map.getBoundingClientRect();
  return box.width > 0 ? view.w / box.width : view.w / MAP.w;
}

function applyView() {
  map.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  drawGrid();
  drawWave();
}

// The grid under everything. There are infinitely many slots, so only the
// ones on screen are drawn, which means they are drawn again whenever the
// view moves rather than once with the rooms. Past a certain width the dots
// would be closer together than they are worth and there are none.
function drawGrid() {
  if (map === null) return;
  const ns = 'http://www.w3.org/2000/svg';
  // the dots live in their own layer, kept across redraws like the wave, so
  // the plan can be drawn without rebuilding them and they can be rebuilt
  // without drawing the plan
  if (gridLayer === null) {
    gridLayer = document.createElementNS(ns, 'g');
    gridLayer.setAttribute('class', 'grid');
  }
  if (gridLayer.parentNode !== map) map.prepend(gridLayer);
  // none at all once the slots would be closer together than they are worth,
  // which is a question about the screen rather than about the plan
  const unit = perPx();
  const dots = [];
  if (MAP.grid / unit > 14) {
    const r = 1.7 * unit;
    for (const p of lattice().cells(view)) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', p.x);
      dot.setAttribute('cy', p.y);
      dot.setAttribute('r', r);
      dot.setAttribute('class', 'grid-dot');
      dots.push(dot);
    }
  }
  gridLayer.replaceChildren(...dots);
}

// Zoom about the pointer, so the thing under it stays under it.
map.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const box = map.getBoundingClientRect();
  const fx = (ev.clientX - box.left) / box.width;
  const fy = (ev.clientY - box.top) / box.height;
  const at = { x: view.x + fx * view.w, y: view.y + fy * view.h };

  // in stops at a few grid cells across, because closer than that there is
  // nothing more to see; out does not stop, so the ship can be as big as it
  // likes and you can always find the whole of it
  const by = Math.exp(ev.deltaY * 0.0015);
  const w = clamp(view.w * by, MAP.grid * 3, MAP.grid * 400);
  const h = w * shape();

  view.w = w;
  view.h = h;
  view.x = at.x - fx * w;
  view.y = at.y - fy * h;
  applyView();
}, { passive: false });

// Pinch is the phone's wheel: two fingers set the scale and the point between
// them stays under them, the same rule the wheel follows. Tracked here rather
// than with touch events because the rest of the plan is already pointers, and
// a finger that starts on a room still counts towards the gesture -- a pinch
// is about the map, not about what happens to be under a fingertip.
const fingers = new Map();      // pointerId -> last client point
let pinch = null;               // the gesture in progress

function span() {
  const [a, b] = [...fingers.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

map.addEventListener('pointerdown', (ev) => {
  fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (fingers.size !== 2) return;
  const now = span();
  const box = map.getBoundingClientRect();
  const fx = (now.x - box.left) / box.width;
  const fy = (now.y - box.top) / box.height;
  // the world point under the midpoint, held still for the whole gesture
  pinch = { d: now.d, w: view.w, at: { x: view.x + fx * view.w, y: view.y + fy * view.h } };
});

map.addEventListener('pointermove', (ev) => {
  if (!fingers.has(ev.pointerId)) return;
  fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (fingers.size !== 2 || pinch === null) return;
  const now = span();
  if (now.d === 0) return;
  const box = map.getBoundingClientRect();
  const fx = (now.x - box.left) / box.width;
  const fy = (now.y - box.top) / box.height;
  // same stops as the wheel: in until a few cells fill the screen, out forever
  const w = clamp(pinch.w * (pinch.d / now.d), MAP.grid * 3, MAP.grid * 400);
  view.w = w;
  view.h = w * shape();
  view.x = pinch.at.x - fx * view.w;
  view.y = pinch.at.y - fy * view.h;
  applyView();
});

function lift(ev) {
  fingers.delete(ev.pointerId);
  if (fingers.size < 2) pinch = null;
}
map.addEventListener('pointerup', lift);
map.addEventListener('pointercancel', lift);

// Drag the background to pan. Shift-click makes a room, so a plain drag out
// here is free to mean moving the view.
map.addEventListener('pointerdown', (ev) => {
  if (ev.target !== map) return;
  if (ev.shiftKey) return;
  const from = { x: ev.clientX, y: ev.clientY };
  const was = { x: view.x, y: view.y };
  const box = map.getBoundingClientRect();

  const move = (e) => {
    // a second finger turns the drag into a pinch, and the pinch owns the view
    if (pinch !== null) return;
    view.x = was.x - (e.clientX - from.x) / box.width * view.w;
    view.y = was.y - (e.clientY - from.y) / box.height * view.h;
    applyView();
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
});

// ---- the small map ---------------------------------------------------------

// The plan: the one picture of the ship, and the one you shape it on.
function drawMap(which = floor()) {
  // a name being edited is on the plan itself, so redrawing the plan would
  // throw the field away mid-word -- and the minute-by-minute read of the
  // ship redraws it. A staged room is held by the same rule.
  if (map.querySelector('.renaming') !== null) return;
  const ns = 'http://www.w3.org/2000/svg';
  const at = placements(which);
  const standing = held(which);
  const ways = new Map(exits(here === null ? '' : here).map((e) => [e.to, e.label]));
  const kids = [];

  // doors next, so a room sits on top of the lines that reach it. A door with
  // only one end on this floor is a lift, and is drawn on the room it reaches
  // rather than as a line to nowhere.
  for (const d of doors) {
    const a = at.get(d.a);
    const b = at.get(d.b);
    if (!a || !b) continue;
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', d.a === here || d.b === here ? 'edge mine' : 'edge');

    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', a.x);
    line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x);
    line.setAttribute('y2', b.y);
    line.setAttribute('class', 'door-line');
    line.dataset.a = d.a;
    line.dataset.b = d.b;
    g.append(line);

    {
      // a fat invisible line is what the pointer actually has to hit
      const grab = document.createElementNS(ns, 'line');
      grab.setAttribute('x1', a.x);
      grab.setAttribute('y1', a.y);
      grab.setAttribute('x2', b.x);
      grab.setAttribute('y2', b.y);
      grab.setAttribute('class', 'door-grab');
      grab.dataset.a = d.a;
      grab.dataset.b = d.b;
      g.append(grab, shutBadge((a.x + b.x) / 2, (a.y + b.y) / 2, () => askSeal(d)));
    }
    kids.push(g);
  }

  for (const r of standing) {
    const p = at.get(r.name);
    const g = document.createElementNS(ns, 'g');
    // where you are, and what opens onto it: the same two marks on both
    // maps, because it is the same question being asked of the same picture
    const near = r.name === here ? ' standing' : (ways.has(r.name) ? ' next' : '');
    g.setAttribute('class', `node${near}`);
    g.setAttribute('transform', `translate(${p.x} ${p.y})`);

    if (r.name === here) {
      const halo = document.createElementNS(ns, 'circle');
      halo.setAttribute('r', MAP.r + 7);
      halo.setAttribute('class', 'halo');
      g.append(halo);
    }

    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('r', MAP.r);
    c.setAttribute('class', 'body');

    const t = document.createElementNS(ns, 'text');
    t.setAttribute('y', MAP.r + 14);
    t.textContent = r.title || r.name;

    {
      t.setAttribute('class', 'label');
      t.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      t.addEventListener('click', (ev) => {
        ev.stopPropagation();
        rename(r, g);
      });
    }

    g.append(c);
    g.append(t);

    {
      g.dataset.room = r.name;
      if (r.name === picked) g.classList.add('picked');
      g.append(pinBadge(r));
      g.append(shutBadge(MAP.r - 6, -(MAP.r - 6), () => askDemolish(r)));
      g.append(doorBadge(r));
      g.append(portBadge(r, p));
      if (floors.length > 1) g.append(stackBadge(r));
      wireNode(g, r, p);
    }
    kids.push(g);
  }

  map.replaceChildren(...kids);
  // kept out of the redraw and put back, so neither the dots nor a running
  // wave are thrown away every time the plan is drawn
  drawGrid();
  map.append(wavePath);
  drawWave();
}

// A small round control on the thing it sits on. Shown on hover and on the
// picked room by the stylesheet, so the badges are out of the way until you
// go looking for them. The mark is given as an element, so a badge carries a
// drawn icon as readily as a character.
function badge(cls, x, y, mark, says, act) {
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', `badge ${cls}`);
  g.setAttribute('transform', `translate(${x} ${y})`);

  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('r', 9);

  const say = document.createElementNS(ns, 'title');
  say.textContent = says;

  g.append(c, mark, say);
  // the room under a badge is draggable, so the badge has to keep the whole
  // gesture to itself or pressing it starts moving the room
  g.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  g.addEventListener('pointerup', (ev) => ev.stopPropagation());
  g.addEventListener('click', (ev) => {
    ev.stopPropagation();
    act();
  });
  return g;
}

// a character, centred in a badge
function glyph(ch, dy = 4) {
  const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  t.setAttribute('y', dy);
  t.textContent = ch;
  return t;
}

// Up over down: the floors are a stack, and this is the room's place in it.
// In the middle of the room because it is about the room itself rather than
// about one of its edges, and there is ring enough left to drag it by.
function stackBadge(room) {
  const ns = 'http://www.w3.org/2000/svg';
  const up = document.createElementNS(ns, 'path');
  up.setAttribute('d', 'M0 -5.8 L3.4 -2.1 L-3.4 -2.1 Z');
  const down = document.createElementNS(ns, 'path');
  down.setAttribute('d', 'M0 5.8 L-3.4 2.1 L3.4 2.1 Z');
  const stack = document.createElementNS(ns, 'g');
  stack.setAttribute('class', 'stacked');
  stack.append(up, down);
  return badge('storey', 0, 0, stack, `On ${titleOfFloor(floorOf(room))}`, () => {
    openMover(room.name);
  });
}

// The ✕ that removes the thing it sits on.
function shutBadge(x, y, act) {
  return badge('shut', x, y, glyph('\u00d7'), 'Remove', act);
}

// A room you have pinned is reachable from anywhere, so the star is on the
// plan and not only in the list beside it.
function pinBadge(room) {
  const act = async () => {
    try {
      await command({ do: 'decorate', name: room.name, decor: asDecor(room, { pinned: !room.pinned }) });
    } catch (err) {
      fail(err);
    }
  };
  const cls = `peg${room.pinned ? ' on' : ''}`;
  const says = room.pinned ? 'Unpin' : 'Pin this room';
  return badge(cls, -(MAP.r - 6), -(MAP.r - 6), glyph(room.pinned ? '\u2605' : '\u2606'), says, act);
}

// The way in. A door drawn rather than a word, because the plan is already a
// picture and this is the one badge that does what the whole page is for.
function doorBadge(room) {
  const ns = 'http://www.w3.org/2000/svg';
  // an arrow. A door drawn as a door is unreadable at this size, and the way
  // through is the only part worth keeping
  const door = document.createElementNS(ns, 'path');
  door.setAttribute('d', 'M-5 0 H3.4 M0.2 -3.4 L3.8 0 L0.2 3.4');
  door.setAttribute('class', 'leaf');

  // the room view is revealed without a push: walking is what makes the
  // entry, and it makes it once the step has landed on the new room
  const act = () => {
    show('room', false);
    walkTo(room.name);
  };
  return badge('enter', -(MAP.r - 6), MAP.r - 6, door, 'Go to this room', act);
}

// The port a door is drawn from. A modifier would be invisible and depends
// on the input device; a handle you can see says the gesture exists and
// cannot be confused with moving the room.
function portBadge(room, p) {
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', 'port');
  g.setAttribute('transform', `translate(${MAP.r - 6} ${MAP.r - 6})`);

  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('r', 9);

  // a door as a plan draws one: the leaf standing open on its hinge, and the
  // arc it sweeps. A + says "another one of these"; this says door
  const leaf = document.createElementNS(ns, 'path');
  leaf.setAttribute('d', 'M4.4 4.8 V-3.6 A8.4 8.4 0 0 0 -4 4.8');
  leaf.setAttribute('class', 'swing');
  g.append(c, leaf);

  let drawing = false;
  let reaching = false;

  g.addEventListener('pointerdown', (ev) => {
    drawing = true;
    reaching = false;
    g.setPointerCapture(ev.pointerId);
    ev.stopPropagation();
    ev.preventDefault();
  });

  g.addEventListener('pointermove', (ev) => {
    if (!drawing) return;
    ev.stopPropagation();
    reaching = true;
    drawReach(p, atPointer(ev));
  });

  g.addEventListener('pointerup', async (ev) => {
    if (!drawing) return;
    drawing = false;
    g.releasePointerCapture(ev.pointerId);
    ev.stopPropagation();
    clearReach();

    // pressed rather than dragged: the room's doors, which is the only way to
    // reach one whose far end is on another floor
    if (!reaching) {
      openDoorway(room.name);
      return;
    }
    reaching = false;
    const onto = roomAt(atPointer(ev), room.name);
    if (onto === null) return;
    try {
      await command({ do: 'dig', a: room.name, b: onto.name, label: '' });
    } catch (err) {
      fail(err);
    }
  });

  return g;
}

// A room takes two gestures: click to go there, drag to place it. Drawing a
// door starts from its port, not from the room itself.
// A hand is not still. Treating the first pixel of movement as a drag made
// a click a drag whenever the mouse shifted under it, so picking a room
// moved it instead -- the room landed back where it was and the only sign
// anything happened was the ship being told. A few pixels of slack is the
// difference between a click and a drag.
const SLACK = 4;

function wireNode(g, room, p) {
  let dragging = false;
  let moved = false;
  let from = null;
  let at = { ...p };

  g.addEventListener('pointerdown', (ev) => {
    dragging = true;
    moved = false;
    from = atPointer(ev);
    g.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });

  g.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const now = atPointer(ev);
    if (!moved) {
      const slack = SLACK * perPx();
      if (Math.abs(now.x - from.x) < slack && Math.abs(now.y - from.y) < slack) return;
      moved = true;
    }
    at = snap(now, room.name);
    g.setAttribute('transform', `translate(${at.x} ${at.y})`);
    drawLines(room.name, at);
  });

  g.addEventListener('pointerup', async (ev) => {
    if (!dragging) return;
    dragging = false;
    g.releasePointerCapture(ev.pointerId);

    if (!moved) {
      pick(room.name === picked ? null : room.name);
      return;
    }

    try {
      // decorate replaces the room outright, so the whole of it goes back
      await command({ do: 'decorate', name: room.name, decor: placing(room, at) });
    } catch (err) {
      fail(err);
    }
  });
}

// Where a room stands, or nothing if you have never put it anywhere.
function placed(room) {
  const p = room.places;
  if (p === undefined || p === null) return null;
  if (typeof p.x !== 'number' || typeof p.y !== 'number') return null;
  return { x: p.x, y: p.y };
}

// a room standing where you put it
function placing(room, p) {
  return asDecor(room, { places: { x: p.x, y: p.y } });
}

// Every room's point, by name.
//
// A room you have not placed on this grid is fitted rather than written down:
// it goes on the free slot nearest the middle of the rooms it has doors to, so
// it lands beside its neighbours instead of at the end of a queue. The rooms
// with the most doors are fitted first, because they are what the rest arrange
// themselves around, and a room with no doors yet goes near the middle.
//
// The fit is what gets written down: a room has no place on a grid until the
// first time the grid is drawn, and then it has the one it was fitted to. See
// +settle below for why.
function placements(which = floor()) {
  const here = held(which);
  const at = new Map();
  for (const r of here) {
    const p = placed(r);
    if (p !== null) at.set(r.name, p);
  }

  const loose = here.filter((r) => !at.has(r.name));
  if (loose.length === 0) return at;

  // only doors with both ends on this floor pull a room about. A lift says
  // nothing about where its two ends stand, because they stand on different
  // plans.
  const kin = new Map(here.map((r) => [r.name, []]));
  for (const d of doors) {
    if (kin.has(d.a) && kin.has(d.b)) {
      kin.get(d.a).push(d.b);
      kin.get(d.b).push(d.a);
    }
  }
  loose.sort((u, v) => kin.get(v.name).length - kin.get(u.name).length);

  const taken = new Set([...at.values()].map(slotKey));
  for (const r of loose) {
    const known = kin.get(r.name).map((n) => at.get(n)).filter((q) => q !== undefined);
    const aim = known.length === 0
      ? { x: MAP.origin, y: MAP.origin }
      : {
        x: known.reduce((t, q) => t + q.x, 0) / known.length,
        y: known.reduce((t, q) => t + q.y, 0) / known.length,
      };
    const p = freeSlot(aim, taken, lattice(which));
    at.set(r.name, p);
    taken.add(slotKey(p));
  }
  return at;
}

// ---- the grids -------------------------------------------------------------

// A grid is somewhere to put a room, and it answers two things: which slot is
// nearest a point, and which slots are on screen. Nothing else about the plan
// knows which grid it is on, so a new one is those two arms and a name.
//
// None of them has edges. A slot is any step out from the middle, in every
// direction, so the ship can grow as far as you care to scroll.
// The lattice. Rows a little closer together than the columns, every other
// row shifted half a step, which puts six slots the same distance away
// instead of four -- so a room can have six neighbours that all look
// equally close, and a run of rooms can turn without a diagonal looking
// like a mistake. Square and circular lattices came out: a triangular one
// lays out anything they could and the choice was a choice about nothing.
const LATTICE = {
  near(p) { return HEX.point(HEX.cell(p)); },
  cells(rect) { return HEX.cells(rect); },
};


// The hex lattice, worked in whole steps along two directions sixty degrees
// apart rather than in rows and columns, which is what makes a slot's six
// neighbours the six pairs one step away.
const HEX = {
  rows: MAP.grid * Math.sqrt(3) / 2,
  point(c) {
    return {
      x: MAP.origin + (c.i + c.j / 2) * MAP.grid,
      y: MAP.origin + c.j * this.rows,
      i: c.i,
      j: c.j,
    };
  },
  cell(p) {
    const j = Math.round((p.y - MAP.origin) / this.rows);
    const col = Math.round((p.x - MAP.origin - (j / 2) * MAP.grid) / MAP.grid);
    return { i: col, j };
  },
  cells(rect) {
    const out = [];
    const top = Math.round((rect.y - MAP.origin) / this.rows) - 1;
    const end = Math.round((rect.y + rect.h - MAP.origin) / this.rows) + 1;
    for (let j = top; j <= end; j += 1) {
      const off = MAP.origin + (j / 2) * MAP.grid;
      const first = Math.round((rect.x - off) / MAP.grid) - 1;
      const last = Math.round((rect.x + rect.w - off) / MAP.grid) + 1;
      for (let i = first; i <= last; i += 1) out.push(this.point({ i, j }));
    }
    return out;
  },
};

// Where a room stands is one point, because there is one lattice to stand
// on. It was a map keyed by lattice while there were several.
function lattice() {
  return LATTICE;
}

// a slot, as something that can go in a set
function slotKey(p) {
  return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
}

// The nearest free slot to a point. Free is the whole of it: a slot another
// room stands on is not somewhere this one can go, so snapping to the grid
// and keeping rooms apart are the same rule rather than two that fight.
//
// Searched outward from where you asked, so a taken slot gives up the nearest
// one around it rather than something across the plan.
function freeSlot(p, taken, lat = lattice()) {
  const want = lat.near(p);
  if (!taken.has(slotKey(want))) return want;

  for (let out = 1; out < 24; out += 1) {
    const pad = out * MAP.grid;
    const near = lat
      .cells({ x: p.x - pad, y: p.y - pad, w: pad * 2, h: pad * 2 })
      .filter((q) => !taken.has(slotKey(q)))
      .sort((u, v) => (
        Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y)
      ));
    if (near.length > 0) return near[0];
  }
  return want;
}

// the nearest free slot, with one room's own slot not counting as taken
// Only this floor's rooms are in the way: two rooms on different floors may
// stand on one slot, which is the whole point of there being floors.
function snap(p, except) {
  const at = placements();
  const taken = new Set();
  for (const r of held()) {
    if (r.name === except) continue;
    const q = at.get(r.name);
    if (q) taken.add(slotKey(q));
  }
  return freeSlot(p, taken);
}

// where the pointer is, in the map's own coordinates
function atPointer(ev) {
  const box = map.getBoundingClientRect();
  const x = view.x + (ev.clientX - box.left) / box.width * view.w;
  const y = view.y + (ev.clientY - box.top) / box.height * view.h;
  return { x: Math.round(x), y: Math.round(y) };
}

// the room under a point, if any, ignoring the one being dragged from
function roomAt(p, except) {
  const at = placements();
  for (const r of rooms) {
    if (r.name === except) continue;
    const q = at.get(r.name);
    if (Math.hypot(q.x - p.x, q.y - p.y) <= MAP.r + 6) return r;
  }
  return null;
}

// what the ship is being told, so the plan can show it happening: where a
// room is being made, and which room is being demolished

// the line that follows the pointer while a door is being drawn
let reach = null;

function drawReach(from, to) {
  if (reach === null) {
    reach = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    reach.setAttribute('class', 'reach');
    map.append(reach);
  }
  reach.setAttribute('x1', from.x);
  reach.setAttribute('y1', from.y);
  reach.setAttribute('x2', to.x);
  reach.setAttribute('y2', to.y);
}

function clearReach() {
  if (reach !== null) reach.remove();
  reach = null;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

// while a room is being dragged, the doors that reach it follow. Each line
// carries the two rooms it joins, so which end to move is read off the line
// itself rather than from its position among the others.
function drawLines(name, at) {
  for (const line of map.querySelectorAll('line[data-a]')) {
    if (line.dataset.a === name) {
      line.setAttribute('x1', at.x);
      line.setAttribute('y1', at.y);
    }
    if (line.dataset.b === name) {
      line.setAttribute('x2', at.x);
      line.setAttribute('y2', at.y);
    }
  }
}

// ---- renaming, where the name is ------------------------------------------

// The name is edited in its own place on the plan rather than in a panel
// somewhere else: a field put exactly where the label was.
//
// It goes inside the room's own group, so it is carried by whatever moves
// the room rather than being left behind at a position taken when it opened.
// Its size is in world units, scaled by the zoom, so it is the same size on
// screen however far in you are.
// The name is edited where the name is: the field stands in the label's own
// place, and the label is taken away while it is there, so there is one name
// on the plan rather than a field laid over one.
function rename(room, g) {
  const ns = 'http://www.w3.org/2000/svg';
  const box = document.createElementNS(ns, 'foreignObject');

  // Laid out in map units, not held at a size on screen: the label is drawn
  // in map units and so grows and shrinks with the zoom, and the field has to
  // do the same or the name changes size and place the moment you edit it.
  // The height and the padding together put the text's baseline exactly where
  // the label's was. Kept narrow as well, because a field with no ground of
  // its own is still something the pointer cannot reach past.
  const w = 100;
  const high = 18;
  box.setAttribute('x', -w / 2);
  box.setAttribute('y', MAP.r + 1.7);
  box.setAttribute('width', w);
  box.setAttribute('height', high);
  box.setAttribute('class', 'renaming');

  const input = document.createElement('input');
  input.type = 'text';
  input.value = room.title || room.name;

  g.classList.add('naming');

  let done = false;
  const shut = () => {
    done = true;
    g.classList.remove('naming');
    box.remove();
  };

  // Clicking away keeps the name rather than throwing it out. Losing what you
  // typed because you looked somewhere else is the same to you as not having
  // saved it, so only Escape discards.
  const keep = async () => {
    if (done) return;
    const title = input.value.trim();
    shut();
    if (!title || title === room.title) return;

    // the name you typed is on the plan at once rather than after the ship
    // has been told and read back: you named it, and the wave says the rest
    const label = g.querySelector('text.label');
    if (label !== null) label.textContent = title;

    try {
      // decorate replaces the room outright, so the whole of it goes back
      await command({ do: 'decorate', name: room.name, decor: asDecor(room, { title }) });
    } catch (err) {
      fail(err);
    }
  };

  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') shut();
    if (ev.key === 'Enter') keep();
  });
  input.addEventListener('blur', keep);
  input.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  box.append(input);
  g.append(box);
  input.focus();
  input.select();
}

// A fitted room would otherwise move whenever a neighbour of its was placed,
// because the fit is worked out from where the placed rooms are. Writing the
// fit down the first time a grid is drawn is what makes a layout settle: after
// that every room on this grid has a place of its own, and the only thing that
// moves one is you.
//
// Guarded, because writing a place re-reads the ship, which draws the plan,
// which would come straight back here — and each pass would be working from a
// half-written layout, fitting rooms around rooms that were themselves not yet
// written.
let settling = false;

async function settle() {
  if (settling) return;
  settling = true;
  try {
    // a ship with no floors has nowhere to put a room
    if (floors.length === 0) {
      await command({ do: 'floor', name: 'ground', title: 'Ground Floor' });
    }
    if (floors.length === 0) return;

    // a room has to be on a floor before it can be placed on one, because the
    // fit is worked out per floor: placing first would fit it among the rooms
    // of a floor it is not on
    const bottom = floors[0].name;
    for (const r of rooms.filter((x) => floorOf(x) === null)) {
      await command({ do: 'decorate', name: r.name, decor: asDecor(r, { floor: bottom }) });
    }

    // exactly what was just drawn, so settling never moves anything on screen
    const at = placements();
    for (const r of held().filter((x) => placed(x) === null)) {
      await command({ do: 'decorate', name: r.name, decor: placing(r, at.get(r.name)) });
    }
  } catch (err) {
    fail(err);
  } finally {
    settling = false;
  }
}

// ---- the floors ------------------------------------------------------------

// Tabs, because a floor is one of a few named things you switch between and
// the order of them is the stack itself. Dragging one re-stacks the ship.
let dragged = null;

function paintFloors() {
  // a rename in progress is a tab being edited: repainting would throw the
  // field away mid-word, and the minute-by-minute read of the ship repaints
  if (plan.floors.querySelector('input') !== null) return;
  const now = floor();
  const tabs = floors.map((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `floorTab${f.name === now ? ' on' : ''}`;
    b.draggable = true;
    b.dataset.floor = f.name;
    b.title = f.name === now
      ? 'Click to rename this floor, drag to re-stack'
      : 'Click to go to this floor, drag to re-stack';

    const t = document.createElement('span');
    t.className = 'what';
    t.textContent = f.title || f.name;
    b.append(t);

    // the ✕ only where there is somewhere for the rooms to go
    if (f.name === now && floors.length > 1) {
      const x = document.createElement('span');
      x.className = 'shutTab';
      x.textContent = '\u00d7';
      x.title = 'Take out this floor';
      x.addEventListener('click', (ev) => {
        ev.stopPropagation();
        askRaze(f);
      });
      b.append(x);
    }

    // Clicking the floor you are already on renames it, the way clicking a
    // room's name does. A double-click cannot serve: the first click repaints
    // the tabs, so the second one lands on a tab that did not exist yet.
    b.addEventListener('click', () => {
      if (f.name === now) {
        renameFloor(f, b);
        return;
      }
      onFloor = f.name;
      pick(null);
      drawPlan();
      aim();
      settle();
    });

    b.addEventListener('dragstart', (ev) => {
      dragged = f.name;
      b.classList.add('lifting');
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', f.name);
    });
    b.addEventListener('dragend', () => {
      dragged = null;
      b.classList.remove('lifting');
      for (const el of plan.floors.children) el.classList.remove('over');
    });
    b.addEventListener('dragover', (ev) => {
      if (dragged === null || dragged === f.name) return;
      ev.preventDefault();
      b.classList.add('over');
    });
    b.addEventListener('dragleave', () => b.classList.remove('over'));
    b.addEventListener('drop', async (ev) => {
      ev.preventDefault();
      b.classList.remove('over');
      if (dragged === null || dragged === f.name) return;
      const order = floorNames().filter((n) => n !== dragged);
      order.splice(order.indexOf(f.name), 0, dragged);
      dragged = null;
      try {
        await command({ do: 'refloor', order });
      } catch (err) {
        fail(err);
      }
    });
    return b;
  });

  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'floorAdd';
  add.textContent = '+';
  add.title = 'Add a floor above';
  add.addEventListener('click', addFloor);
  tabs.push(add);

  plan.floors.replaceChildren(...tabs);
}

async function addFloor() {
  const title = `Floor ${floors.length + 1}`;
  try {
    await command({ do: 'floor', name: slug(title), title });
    onFloor = slug(title);
    drawPlan();
    aim();
  } catch (err) {
    fail(err);
  }
}

// Renamed in the tab itself, like a room on the plan: the name is the thing
// you are looking at, so it is edited where it is.
function renameFloor(f, tab) {
  const was = tab.querySelector('.what');
  if (was === null) return;
  const box = document.createElement('input');
  box.className = 'floorName';
  box.value = f.title || f.name;
  box.addEventListener('click', (ev) => ev.stopPropagation());
  box.addEventListener('dblclick', (ev) => ev.stopPropagation());

  // The field goes before anything is repainted: the tabs are left alone
  // while one of them is being edited, so asking for a repaint with the field
  // still in place does nothing at all and the field never leaves.
  let done = false;

  const shut = () => {
    done = true;
    box.remove();
    paintFloors();
  };

  const keep = async () => {
    if (done) return;
    const title = box.value.trim();
    const was = f.title || f.name;
    shut();
    if (title === '' || title === was) return;

    // the tab wears the new name at once, as a room's label does
    const now = plan.floors.querySelector(`.floorTab[data-floor="${f.name}"] .what`);
    if (now !== null) now.textContent = title;

    try {
      await command({ do: 'floor', name: f.name, title });
    } catch (err) {
      fail(err);
    }
  };

  box.addEventListener('blur', keep);
  box.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') keep();
    if (ev.key === 'Escape') shut();
  });

  was.replaceWith(box);
  tab.draggable = false;
  box.focus();
  box.select();
}

// ---- a room's doors --------------------------------------------------------

// Every door a room has, in one place, because a door to another floor cannot
// be drawn on this plan and a room's doors are one thing however far apart
// their far ends stand. Opened from the room's +, which is where a door comes
// from.
const doorway = {
  dialog: document.getElementById('doorway'),
  title: document.getElementById('doorwayTitle'),
  list: document.getElementById('doorwayList'),
  add: document.getElementById('doorwayAdd'),
  to: document.getElementById('doorwayTo'),
  label: document.getElementById('doorwayLabel'),
  room: null,
};

function openDoorway(name) {
  doorway.room = name;
  paintDoorway();
  if (!doorway.dialog.open) doorway.dialog.showModal();
  // otherwise the first ✕ takes the focus, and Return would seal a door
  if (!doorway.add.hidden) doorway.to.focus();
}

// +relabel: a door's description, edited where it is written.
//
// Digging a door that is already there relabels it rather than making a
// second one, so saying what a door is and making one are the same telling.
// Clicking away keeps what you typed, as it does for a room's name: losing
// it because you looked elsewhere is the same to you as never having saved.
function relabel(d, cell) {
  const was = d.label || '';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'sayDoor';
  input.value = was;
  input.placeholder = 'through the door';
  input.setAttribute('aria-label', 'What this door is');

  let done = false;
  const shut = () => {
    if (done) return;
    done = true;
    // back to reading it. The row is redrawn from what the page holds when
    // the ship is told, so this is the path where nothing was told.
    input.replaceWith(doorSay(d));
  };

  const keep = () => {
    if (done) return;
    const label = input.value.trim();
    if (label === was) { shut(); return; }
    done = true;
    // the wave says the rest; the list redraws from the page's own copy
    command({ do: 'dig', a: d.a, b: d.b, label }).catch(fail);
  };

  input.addEventListener('blur', keep);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); shut(); }
  });

  cell.replaceWith(input);
  input.focus();
  input.select();
}

// +doorSay: the button a door's description is read from, and goes back to.
// A door that says nothing SAYS NOTHING: most doors are just doors, and
// filling the silence with a sentence about doorness makes every one of
// them look described. Empty, it keeps the row's shape and shows its edge
// on hover, so there is still somewhere to press to say something.
function doorSay(d) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sayDoor' + (d.label ? '' : ' unsaid');
  b.textContent = d.label || '';
  b.title = 'Say what this door is';
  b.addEventListener('click', () => relabel(d, b));
  return b;
}

function paintDoorway() {
  const name = doorway.room;
  if (name === null || roomNamed(name) === null) {
    doorway.dialog.close();
    return;
  }
  doorway.title.textContent = `Doors of ${titleOf(name)}`;

  const out = doors
    .filter((d) => d.a === name || d.b === name)
    .map((d) => ({ d, to: d.a === name ? d.b : d.a }))
    .filter((e) => roomNamed(e.to) !== null)
    .sort((x, y) => titleOf(x.to).localeCompare(titleOf(y.to)));

  const mine = floorOf(roomNamed(name));
  doorway.list.replaceChildren(...out.map(({ d, to }) => {
    const li = document.createElement('li');

    const what = document.createElement('span');
    what.className = 'who';
    what.textContent = titleOf(to);

    // what the door IS, said in its own place. The floor it reaches stays
    // outside the field: that is a fact about the room on the far end, not
    // something you get to write.
    const how = document.createElement('span');
    how.className = 'dim';
    const on = floorOf(roomNamed(to));
    how.appendChild(doorSay(d));
    if (on !== null && on !== mine) {
      how.appendChild(document.createTextNode(` \u2014 ${titleOfFloor(on)}`));
    }

    const shut = document.createElement('button');
    shut.type = 'button';
    shut.className = 'sealDoor';
    shut.title = 'Seal this door';
    shut.textContent = '\u00d7';
    shut.addEventListener('click', () => askSeal(d));

    li.append(what, how, shut);
    return li;
  }));
  if (out.length === 0) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = 'No way out of this room yet.';
    doorway.list.replaceChildren(li);
  }

  // every other room, under the floor it stands on, so digging across floors
  // is the same gesture as digging along one
  const taken = new Set(out.map((e) => e.to));
  const was = doorway.to.value;
  const groups = floors.map((f) => {
    const can = held(f.name).filter((r) => r.name !== name && !taken.has(r.name));
    if (can.length === 0) return null;
    const g = document.createElement('optgroup');
    g.label = f.title || f.name;
    g.append(...can.map((r) => {
      const o = document.createElement('option');
      o.value = r.name;
      o.textContent = r.title || r.name;
      return o;
    }));
    return g;
  }).filter((g) => g !== null);

  doorway.to.replaceChildren(...groups);
  doorway.add.hidden = groups.length === 0;
  // the room you had chosen, unless digging to it is what just removed it
  // from the list, in which case the first one left is what is offered
  doorway.to.value = was;
  if (doorway.to.value === '' && doorway.to.options.length > 0) {
    doorway.to.value = doorway.to.options[0].value;
  }
}

doorway.add.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const to = doorway.to.value;
  if (!to || doorway.room === null) return;
  try {
    await command({ do: 'dig', a: doorway.room, b: to, label: doorway.label.value.trim() });
    doorway.label.value = '';
  } catch (err) {
    fail(err);
  }
});

shutOnEscape(doorway.dialog);
doorway.dialog.addEventListener('close', () => { doorway.room = null; });

// ---- which floor a room is on ----------------------------------------------

// The floors as they are stacked, topmost first, with the one the room stands
// on marked. Picking another moves the room there: its places stay behind,
// because a layout belongs to a floor and the room has not been placed on the
// new one yet.
const mover = {
  dialog: document.getElementById('mover'),
  title: document.getElementById('moverTitle'),
  list: document.getElementById('moverList'),
  room: null,
};

function openMover(name) {
  mover.room = name;
  paintMover();
  if (!mover.dialog.open) mover.dialog.showModal();
}

function paintMover() {
  const name = mover.room;
  const room = name === null ? null : roomNamed(name);
  if (room === null) {
    mover.dialog.close();
    return;
  }
  mover.title.textContent = `Which floor is ${titleOf(name)} on?`;

  const on = floorOf(room);
  mover.list.replaceChildren(...[...floors].reverse().map((f) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `storeyPick${f.name === on ? ' on' : ''}`;
    b.textContent = f.title || f.name;
    b.disabled = f.name === on;
    b.addEventListener('click', () => {
      // the floor you picked is the answer, so the asking goes at once
      // its places go with the old floor: a room arriving on a new one is
      // fitted in beside its neighbours there, like any room never placed
      const { places, ...rest } = asDecor(room);
      mover.dialog.close();
      command({ do: 'decorate', name, decor: { ...rest, floor: f.name } }).catch(fail);
    });
    const n = document.createElement('span');
    n.className = 'dim';
    n.textContent = f.name === on ? 'stands here' : '';
    li.append(b, n);
    return li;
  }));
}

shutOnEscape(mover.dialog);
mover.dialog.addEventListener('close', () => { mover.room = null; });

// ---- choosing a grid -------------------------------------------------------

// In a bar under the plan, because the grid is what the plan is drawn on
// rather than one of the things you do to it.


// the view keeps the box's shape, so the plan is never letterboxed
window.addEventListener('resize', () => {
  if (showing !== 'ship') return;
  const mid = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
  view.h = view.w * shape();
  view.y = mid.y - view.h / 2;
  applyView();
  drawGrid();
});

// the help is a page of words, so it is given a page rather than pushing the
// map down the screen every time it is asked for
const guide = document.getElementById('guide');

document.getElementById('planHelp').addEventListener('click', () => {
  guide.showModal();
  // Done takes the focus on opening, and the browser scrolls to whatever has
  // it, which would start you past the heading
  guide.querySelector('.sheet').scrollTop = 0;
});
// Clicking off a dialog closes it. Measured against its box rather than by
// what the click landed on, because a click on the dialog's own padding lands
// on the dialog too and would shut it from the inside.
function shutOnEscape(dlg) {
  dlg.addEventListener('click', (ev) => {
    const box = dlg.getBoundingClientRect();
    const outside = ev.clientX < box.left || ev.clientX > box.right
      || ev.clientY < box.top || ev.clientY > box.bottom;
    if (outside) dlg.close();
  });
  const shut = dlg.querySelector('.shutDialog');
  if (shut !== null) shut.addEventListener('click', () => dlg.close());
}

shutOnEscape(guide);

// The plan aims itself when it is opened and when the grid changes, and then
// leaves the view alone. This is how you ask for the whole floor back after
// wandering off into it.
plan.fit.addEventListener('click', fit);

// ---- the picked room -------------------------------------------------------

// Clicking a room says which room you mean: it is outlined, and it keeps its
// badges out where they can be pressed. Going into it is the door badge, so
// a glance at the plan never moves you.
function pick(name) {
  picked = name;
  for (const g of map.querySelectorAll('.node[data-room]')) {
    g.classList.toggle('picked', g.dataset.room === picked);
  }
  // read the room before standing in it. Picking one is the step before
  // walking in, so what the walk renders is fetched now and found in hand.
  //
  // The desktop IS the room's directory -- its contents are the apps drawn
  // as icons -- so that listing is the thing to warm. The arrangement is
  // warmed too, for whatever its panes stand on. Both lapse on their own if
  // the walk never comes.
  if (picked !== null) {
    if (typeof window.PsPrefetchDir === 'function') {
      window.PsPrefetchDir(`/grubbery/ball/apps/shell/nautilus/at/${picked}/`);
    }
    if (typeof window.PsPrefetch === 'function') {
      const spec = workOf(picked);
      if (spec) window.PsPrefetch(spec).catch(() => {});
    }
  }
}

// ---- making a room where you clicked --------------------------------------

// A click is the whole gesture: the room appears where you put it, named
// something you can change. Asking for a name first makes placing a room a
// form to fill in, which is not what a plan is for.
// Shift-click, and on click rather than pointerdown: a plain click lands too
// easily for something that changes the ship, and a drag that merely begins
// on empty space is not a request for a room there either.
map.addEventListener('click', (ev) => {
  if (ev.target !== map) return;          // a room or a door took it
  if (!ev.shiftKey) {
    pick(null);                           // clicking away is letting it go
    return;
  }
  stageRoom(snap(atPointer(ev), null));
});

// +stageRoom: a room put down but not yet made.
//
//   A room's name is its slug, and a slug cannot be taken back: calling it
//   Room 4 and renaming it leaves the ship holding room-4 for good. So the
//   placing and the naming are one gesture -- the room appears where you
//   put it with its field open, and the ship hears nothing until you say
//   what it is. Escape, or a name you never type, and nothing was made.
//
//   It is drawn straight onto the plan rather than added to the rooms,
//   because it is not one yet. The open field is what keeps it there: a
//   redraw stands down while a name is being edited, which is the same
//   rule that protects a rename from the minute-by-minute read.
function stageRoom(at) {
  if (map.querySelector('.renaming') !== null) return;   // one at a time
  const ns = 'http://www.w3.org/2000/svg';

  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', 'node staging');
  g.setAttribute('transform', `translate(${at.x} ${at.y})`);

  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('r', MAP.r);
  c.setAttribute('class', 'body');
  g.append(c);

  const box = document.createElementNS(ns, 'foreignObject');
  const w = 100;
  box.setAttribute('x', -w / 2);
  box.setAttribute('y', MAP.r + 1.7);
  box.setAttribute('width', w);
  box.setAttribute('height', 18);
  box.setAttribute('class', 'renaming');

  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Name it';

  let done = false;
  const drop = () => { done = true; g.remove(); };

  const make = async () => {
    if (done) return;
    const title = input.value.trim();
    // no name is no room: this one was never made, so there is nothing to
    // undo and nothing to rename
    if (!title) { drop(); return; }
    const name = slug(title);
    if (!name || roomNamed(name) !== null) { drop(); drawPlan(); return; }
    drop();
    try {
      // one command, carrying where it goes: two would put the room on the
      // plan with no place and then move it, which reads as it flying there.
      // The floor goes with it: a room made on this plan stands on this
      // floor. Only the point is kept -- a free slot comes back as the
      // lattice's own cell, and which row and column it was is the
      // lattice's business, not something to write into the ship.
      await command({
        do: 'make',
        name,
        room: { title, floor: floor(), places: { x: at.x, y: at.y } },
      });
    } catch (err) {
      fail(err);
    }
  };

  input.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') { drop(); drawPlan(); }
    if (ev.key === 'Enter') make();
  });
  input.addEventListener('blur', make);
  input.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  box.append(input);
  g.append(box);
  map.append(g);
  input.focus();
}

// a name nothing else is using
function slug(title) {
  return title.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
}

// ---- asking before removing ------------------------------------------------

const sure = {
  dialog: document.getElementById('confirm'),
  title: document.getElementById('confirmTitle'),
  what: document.getElementById('confirmWhat'),
  warn: document.getElementById('confirmWarn'),
  no: document.getElementById('confirmNo'),
  yes: document.getElementById('confirmYes'),
};

// what the dialog will do if it is answered yes
let pending = null;

function ask(title, what, warn, act) {
  pending = act;
  sure.title.textContent = title;
  sure.what.textContent = what;
  sure.warn.textContent = warn;
  sure.dialog.showModal();
}

sure.no.addEventListener('click', () => sure.dialog.close());

// however it is closed -- Cancel, Escape, or clicking away -- an unanswered
// question leaves nothing behind to be answered later
sure.dialog.addEventListener('close', () => { pending = null; });
shutOnEscape(sure.dialog);

// Yes is the answer to the question, so the question goes at once. The
// change is already drawn by the time the ship is told, and the wave says
// what is still outstanding -- there is nothing left for the dialog to wait
// for, and waiting in front of you is the one thing it must not do.
sure.yes.addEventListener('click', () => {
  if (pending === null) return;
  const act = pending;
  pending = null;
  sure.dialog.close();
  Promise.resolve().then(act).catch(fail);
});

// Taking out a floor does not take out what stood on it, so what the warning
// says is where the rooms go.
function askRaze(f) {
  const on = held(f.name).length;
  const ns = floorNames();
  const at = ns.indexOf(f.name);
  const onto = titleOfFloor(at === 0 ? ns[1] : ns[at - 1]);
  ask(
    'Take out this floor?',
    f.title || f.name,
    on === 0
      ? 'Nothing stands on it.'
      : `Its ${on} ${on === 1 ? 'room moves' : 'rooms move'} to ${onto}, and are laid out there afresh.`,
    async () => {
      onFloor = null;
      await command({ do: 'raze', name: f.name });
    },
  );
}

function askDemolish(room) {
  const n = exits(room.name).length;
  ask(
    'Demolish this room?',
    room.title || room.name,
    n === 0
      ? "This can't be undone."
      : `Its ${n} ${n === 1 ? 'door goes' : 'doors go'} with it. This can't be undone.`,
    () => command({ do: 'demolish', name: room.name }),
  );
}

function askSeal(d) {
  ask(
    'Seal this door?',
    `${titleOf(d.a)} — ${titleOf(d.b)}`,
    'The rooms stay; only the way between them goes.',
    () => command({ do: 'seal', a: d.a, b: d.b }),
  );
}

// The plan is the map. Everything that can be done to the ship is done on it:
// a room is made by shift-clicking, named by clicking its name, pinned, walked
// into, moved and demolished by its badges, and its doors are managed from its
// +. A list beside the map would be a second way to say all of that, and two
// ways to say one thing eventually disagree.
function drawPlan() {
  drawMap();
  paintFloors();
}
show(showing, false);
load().catch(fail);
setInterval(() => load().catch(fail), 60e3);
