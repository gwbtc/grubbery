// states, as a pane: whams whose condition you assert, and that forget.
//
//   mount(root, {url, args, query, onNavigate}) -> { destroy, onUpdate }
//
// The page this came from bound /grubbery/states and answered its own
// GET data and POST do. A room holds one of these PER ROOM, so it binds
// nothing: the record is read from the wham grubs through the ball, and
// a command is a poke at main.sig -- which is where the route ended up
// anyway. Everything between is the page's own logic, unchanged.
export const panes = (function () {
  'use strict';
  const CSS_ID = 'def-states-css';
  const CSS = `.def-states {
  --bg: var(--ws-ground, #16161a);
  --panel: var(--ws-raise, #1e1e24);
  --hover: var(--ws-hover, #26262e);
  --line: var(--ws-line, #2e2e38);
  --text: var(--ws-ink, #e8e8ea);
  --dim: var(--ws-dim, #7a7a84);
  --good: var(--ok, #3fae74);
  --bad: var(--ws-bad, #e08a8a);
  --unknown: #d9a227;
}
.def-states, .def-states * { box-sizing: border-box; }

/* a class that sets display beats the UA's [hidden] rule, so say it louder:
   the kind rows are .field (flex) and would otherwise never hide */

.def-states [hidden] { display: none !important; }
.def-states {
  min-height: 100%;
  background: transparent;
  color: var(--text);
  font: 16px/1.5 -apple-system, system-ui, sans-serif;
}
.def-states .sheet {
  padding: 14px 12px 40px;
}
.def-states header h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.def-states #summary {
  margin: 2px 0 12px;
  color: var(--dim);
  font-size: 12px;
}
.def-states ul { margin: 0; padding: 0; list-style: none; }
.def-states li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  height: 28px;
  border-bottom: 1px solid var(--line);
}
.def-states li {
  background: color-mix(in srgb, var(--bg) calc(var(--ws-surface, 0.72) * 100%), transparent);
}
.def-states li:hover { background: var(--hover); }

/* an unknown thing is the one to go and look at: it keeps the ink,
   and the rest step back rather than the unknown stepping forward */

.def-states li:not(.unknown) button.name { color: var(--dim); }

/* the name opens the editor, so it is a button that does not look like one */

.def-states button.name {
  flex: 1;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font: 13px -apple-system, system-ui, sans-serif;
  text-align: left;
  color: var(--text);
  background: none;
  border: none;
  cursor: pointer;
}
.def-states button.name:hover { text-decoration: underline; text-decoration-color: var(--dim); }

/* the countdown: monospace and tabular so the digits do not jitter as
   the minutes run down, and the column stays a column */

.def-states .when {
  flex: none;
  color: var(--dim);
  font: 12px ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}
.def-states li.unknown .when { color: var(--unknown); }
.def-states .acts {
  flex: none;
  display: flex;
  align-items: center;
  gap: 5px;
}

/* the three marks: an outlined glyph, filled in when it is what was said */

.def-states button.mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  font: inherit;
  font-size: 11px;
  line-height: 1;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  background: transparent;
  cursor: pointer;
  opacity: 0.45;
  transition: opacity 0.12s, background 0.12s;
}
.def-states button.mark.ok { color: var(--good); }
.def-states button.mark.unknown { color: var(--unknown); }
.def-states button.mark.bad { color: var(--bad); }
.def-states button.mark:hover { opacity: 1; }
.def-states button.mark.said {
  opacity: 1;
  background: currentColor;
}
.def-states button.mark.said.ok { color: var(--good); }
.def-states button.mark.said.unknown { color: var(--unknown); }
.def-states button.mark.said.bad { color: var(--bad); }
/* the glyph has to come back off the filled disc */

.def-states button.mark.said { -webkit-text-fill-color: var(--bg); }
.def-states button.mark:disabled { cursor: default; }
.def-states button.drop {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-left: 2px;
  padding: 0;
  color: var(--dim);
  background: none;
  border: none;
  cursor: pointer;
}
.def-states button.drop:hover { color: var(--bad); }
.def-states #empty { color: var(--dim); font-size: 14px; }

/* the adder sits above the list, set off from it */

.def-states #add {
  display: flex;
  gap: 8px;
  margin-bottom: 28px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}
.def-states input, .def-states select {
  font: inherit;
  font-size: 14px;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 9px 10px;
}
.def-states #name { flex: 1; min-width: 0; }
.def-states #goodFor { flex: none; }
.def-states input:focus, .def-states select:focus { outline: none; border-color: var(--good); }
.def-states button.submit {
  font: inherit;
  font-size: 14px;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 9px 14px;
  cursor: pointer;
}
.def-states button.submit:hover { border-color: var(--good); color: var(--good); }
.def-states #error {
  margin-top: 16px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--bad) 45%, var(--line));
  border-radius: 7px;
  color: var(--bad);
  font-size: 13px;
  white-space: pre-wrap;
}

/* ---- the editor ---------------------------------------------------------- */


.def-states dialog#edit {
  width: min(460px, calc(100vw - 24px));
  padding: 0;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
.def-states dialog#edit::backdrop { background: rgba(0, 0, 0, 0.62); }
.def-states dialog#edit header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px 12px;
}
.def-states dialog#edit h2 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.def-states #editClose {
  flex: none;
  width: 26px;
  height: 26px;
  padding: 0;
  font-size: 19px;
  line-height: 1;
  color: var(--dim);
  background: none;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}
.def-states #editClose:hover { color: var(--text); background: var(--hover); }

/* the tab strip sits on the body's top edge */

.def-states dialog#edit nav {
  display: flex;
  gap: 2px;
  padding: 0 18px;
  border-bottom: 1px solid var(--line);
}
.def-states dialog#edit nav button {
  padding: 8px 12px 10px;
  font: inherit;
  font-size: 13.5px;
  color: var(--dim);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  cursor: pointer;
}
.def-states dialog#edit nav button:hover { color: var(--text); }
.def-states dialog#edit nav button[aria-selected="true"] {
  color: var(--text);
  border-bottom-color: var(--good);
}
.def-states dialog#edit section { padding: 6px 18px 2px; }

/* a group is one subject: a heading, its note, and its controls */

.def-states .group {
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}
.def-states .group:last-of-type { border-bottom: none; }
.def-states .group h3 {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dim);
}
.def-states .group > p {
  margin: 0 0 10px;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.45;
}
.def-states .group > input { width: 100%; }
.def-states .group > input[type="number"] { width: 110px; }

/* inside a group, a labelled control is one indented row */

.def-states .field {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 8px;
  padding: 0 0 0 2px;
}
.def-states .field:last-child { margin-bottom: 0; }
.def-states .field > span {
  flex: none;
  width: 92px;
  color: var(--dim);
  font-size: 13px;
}
.def-states .field > input, .def-states .field > select { flex: 1; min-width: 0; }
.def-states .field > input[type="number"] { flex: none; width: 76px; }
.def-states .field > input[type="time"] { flex: none; width: 110px; }
.def-states .days {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.def-states .days label {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  font-size: 12.5px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 5px;
  cursor: pointer;
}
.def-states .days input { margin: 0; accent-color: var(--good); }
.def-states .days label:has(input:checked) { border-color: var(--good); color: var(--good); }

/* the three marks, at the size of a thing you actually press */

.def-states .marks { display: flex; justify-content: center; gap: 10px; }
.def-states .marks button.mark { width: 38px; height: 38px; font-size: 16px; }

/* more specific than \`.group > p\`, which otherwise wins and zeroes this */

.def-states .group > p.standing {
  margin: 18px 0 2px;
  color: var(--dim);
  font-size: 12.5px;
  text-align: center;
}

/* the armed timer, read not edited */

.def-states .group > p.readout {
  margin: 0 0 4px;
  color: var(--text);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.def-states .group > p.sub {
  margin: 0;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.45;
}
.def-states dialog#edit footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 18px;
  border-top: 1px solid var(--line);
  background: var(--bg);
}
.def-states dialog#edit footer .spacer { flex: 1; }
.def-states dialog#edit footer button {
  font: inherit;
  font-size: 14px;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 8px 14px;
  cursor: pointer;
}
.def-states dialog#edit footer button.submit:hover { border-color: var(--good); color: var(--good); }
.def-states dialog#edit footer button.danger { color: var(--bad); }
.def-states dialog#edit footer button.danger:hover { border-color: var(--bad); color: var(--bad); }

/* ---- the confirm --------------------------------------------------------- */


.def-states dialog#confirm {
  width: min(360px, calc(100vw - 24px));
  padding: 18px;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
}
.def-states dialog#confirm::backdrop { background: rgba(0, 0, 0, 0.62); }
.def-states dialog#confirm h2 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 600;
}
.def-states #confirmWhat {
  margin: 0 0 8px;
  font-size: 14px;
}
.def-states dialog#confirm .warn {
  margin: 0 0 18px;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.45;
}
.def-states dialog#confirm footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.def-states dialog#confirm footer .spacer { flex: 1; }
.def-states dialog#confirm footer button {
  font: inherit;
  font-size: 14px;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 8px 14px;
  cursor: pointer;
}
.def-states dialog#confirm footer button.danger { color: var(--bad); }
.def-states dialog#confirm footer button.danger:hover { border-color: var(--bad); color: var(--bad); }

/* a control waiting on the ship, with the shell's spinner */


.def-states button.busy { cursor: progress; }
.def-states .spinner {
  display: inline-block;
  width: 13px;
  height: 13px;
  border: 2px solid var(--line);
  border-top-color: var(--dim);
  border-radius: 50%;
  animation: def-states-spin 0.8s linear infinite;
}
@keyframes def-states-spin { to { transform: rotate(360deg); } }

/* an icon button has no room for a label, so its glyph is swapped for one */

.def-states button.mark.busy > .spinner { border-top-color: currentColor; }
.def-states button.submit.busy, .def-states dialog footer button.busy { opacity: 0.85; }

/* the list before its first read: the spinner alone, centred */

.def-states #empty.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 36px 0;
}
.def-states #empty.loading .spinner {
  width: 28px;
  height: 28px;
  border-width: 3px;
}
`;
  const HTML = `<div class="sheet">
<header>
  <h1>States</h1>
  <p id="summary">&hellip;</p>
</header>

<form id="add">
  <input id="name" type="text" placeholder="Name" autocomplete="off" required>
  <button type="submit" class="submit">Add</button>
</form>

<main>
  <ul id="whams"></ul>
  <p id="empty" hidden>Nothing here yet.</p>
</main>


<p id="error" hidden></p>
</div>

<!-- the editor: a thing on one tab, the clock it runs on the other -->
<dialog id="edit">
  <header>
    <h2 id="editTitle">&hellip;</h2>
    <button type="button" id="editClose" aria-label="close">&times;</button>
  </header>

  <nav role="tablist">
    <button type="button" role="tab" data-tab="state" aria-selected="true">State</button>
    <button type="button" role="tab" data-tab="timer" aria-selected="false">Timer</button>
  </nav>

  <section id="paneState" role="tabpanel">
    <div class="group">
      <h3>Name</h3>
      <input id="editName" type="text" autocomplete="off" required>
    </div>

    <div class="group">
      <h3>Standing</h3>
      <div class="marks" id="editMarks"></div>
      <p class="standing" id="editSaid"></p>
    </div>

  </section>

  <section id="paneTimer" role="tabpanel" hidden>
    <div class="group">
      <h3>Next Timer</h3>
      <p class="readout" id="timerWhen">&hellip;</p>
      <p class="sub" id="timerIn"></p>
    </div>

    <div class="group" id="groupIdx">
      <h3>Instance</h3>
      <input id="editIdx" type="number" min="0" step="1" value="0">
    </div>


    <div class="group">
      <h3>Rule</h3>
      <p>Changing the rule resets the timer.</p>
      <label class="field">
        <span>Repeats</span>
        <select id="editKind">
          <option value="none">does not repeat</option>
          <option value="every">on a fixed period</option>
          <option value="daily">daily</option>
          <option value="weekly">weekly</option>
          <option value="monthly">monthly</option>
        </select>
      </label>

      <label class="field" id="rowPeriod">
        <span>Every</span>
        <select id="editPeriod">
          <option value="60">hour</option>
          <option value="360">6 hours</option>
          <option value="720">12 hours</option>
          <option value="1440">day</option>
          <option value="2880">2 days</option>
          <option value="4320">3 days</option>
          <option value="10080">week</option>
          <option value="20160">2 weeks</option>
          <option value="43200">30 days</option>
        </select>
      </label>

      <label class="field" id="rowStart">
        <span>Starting</span>
        <input id="editStart" type="datetime-local" step="60">
      </label>

      <div class="field" id="rowDays">
        <span>On</span>
        <div class="days">
          <label><input type="checkbox" value="mon"><span>Mon</span></label>
          <label><input type="checkbox" value="tue"><span>Tue</span></label>
          <label><input type="checkbox" value="wed"><span>Wed</span></label>
          <label><input type="checkbox" value="thu"><span>Thu</span></label>
          <label><input type="checkbox" value="fri"><span>Fri</span></label>
          <label><input type="checkbox" value="sat"><span>Sat</span></label>
          <label><input type="checkbox" value="sun"><span>Sun</span></label>
        </div>
      </div>

      <label class="field" id="rowDay">
        <span>Day of month</span>
        <input id="editDay" type="number" min="1" max="31" value="1">
      </label>

      <label class="field" id="rowAt">
        <span>At</span>
        <input id="editAt" type="time" value="09:00" step="60">
      </label>

      <label class="field" id="rowZone">
        <span>Timezone</span>
        <input id="editZone" type="text" autocomplete="off" spellcheck="false">
      </label>
    </div>

  </section>

  <footer>
    <button type="button" id="editForget" class="danger">Delete</button>
    <span class="spacer"></span>
    <button type="button" id="editCancel">Cancel</button>
    <button type="button" id="editSave" class="submit">Save</button>
  </footer>
</dialog>

<!-- deleting cannot be undone, so it is asked before it is done -->
<dialog id="confirm">
  <h2>Delete this item?</h2>
  <p id="confirmWhat"></p>
  <p class="warn">This can't be undone.</p>
  <footer>
    <span class="spacer"></span>
    <button type="button" id="confirmNo">Cancel</button>
    <button type="button" id="confirmYes" class="danger">Delete</button>
  </footer>
</dialog>`;

  function mount(root, opts) {
    let sheet = document.getElementById(CSS_ID);
    if (!sheet) {
      sheet = document.createElement('style');
      sheet.id = CSS_ID;
      document.head.appendChild(sheet);
    }
    if (sheet.textContent !== CSS) sheet.textContent = CSS;
    opts = opts || {};
    // opts.url is a ball url; the namespace path under it is what the
    // poke api takes, and the room is the directory two above this one
    const BALL = String(opts.url || '').replace(/\/$/, '');
    const NS = BALL.replace(/^\/grubbery\/ball/, '');
    const ROOM = (NS.match(/\/at\/([^/]+)\//) || [])[1] || '';
    const beats = [];
    root.classList.add('def-states');
    root.innerHTML = HTML;

    // states: put a thing in one of three places, and watch the claim go stale.
    //
    // Each thing is tracked on a clock that ticks at indices, and a word is good
    // for the tick it was said in. Running a clock takes the rule kinds, which are
    // hoon, so the ship computes where each thing stands and when its tick gives
    // out; this file renders that and nothing more.
    //
    // There is no fourth state: ok, not known, or not ok. Exactly one mark is lit,
    // and it is where the thing stands now.



    const els = {
      whams: root.querySelector('#whams'),
      empty: root.querySelector('#empty'),
      summary: root.querySelector('#summary'),
      error: root.querySelector('#error'),
      form: root.querySelector('#add'),
      name: root.querySelector('#name'),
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
      // what GET data used to answer: every wham as it stands. The grub a
      // wham is kept in holds exactly the shape that route rendered, so the
      // listing names them and each one is read as it is.
      const res = await fetch(`${BALL}/whams/?list=1`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`could not read the record (${res.status})`);
      const ids = ((await res.json()).children || []).map((c) => c.name).sort();
      const rows = await Promise.all(ids.map((id) =>
        fetch(`${BALL}/whams/${id}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => (j ? Object.assign({ id: id }, j) : null))
          .catch(() => null)));
      const body = { now_ms: Date.now(), whams: rows.filter(Boolean) };

      // the clock rode along with that route so the page could measure its
      // own against the ship's. Reading grubs there is nowhere to put it, and
      // a wham is measured in hours, so the browser's clock stands
      skew = 0;

      whams = (body.whams || []).map(received);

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

    function received(t) {
      return {
        id: t.id,
        name: t.name,
        ok: t.ok === undefined ? null : t.ok,
        at: t.at_ms,
        until: t.until_ms === null || t.until_ms === undefined ? null : t.until_ms,
        idx: Number(t.idx) || 0,
        rule: t.rule || null,
      };
    }

    // one wham as it now stands. Gone means forgotten, and it leaves.
    async function refresh(id) {
      const res = await fetch(`${BALL}/whams/${id}`, { cache: 'no-store' });
      const at = whams.findIndex((w) => w.id === id);
      if (!res.ok) {
        if (at !== -1) whams.splice(at, 1);
      } else {
        const t = received(Object.assign({ id: id }, await res.json()));
        if (at === -1) whams.push(t);
        else whams[at] = t;
      }
      render();
      wake();
    }

    async function command(body) {
      // POST do and a poke at main.sig ended in the same +apply, so this is
      // the same command by the only road a per-room instance has
      const res = await fetch(`/grubbery/api/poke${NS}/main.sig?blot=%2Fjson`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ room: ROOM }, body)),
      });
      if (!res.ok) throw new Error(await res.text());
      if (body.id) await refresh(body.id);
      else await load();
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
      li.title = [
        told(t),
        t.until === null ? null : moment(t.until),
        ruleSays(t.rule),
      ].filter((part) => part !== null).join(' · ');

      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'name';
      name.textContent = t.name;
      name.addEventListener('click', () => openEditor(t));

      const when = document.createElement('span');
      when.className = 'when';
      when.textContent = countdown(t);

      const acts = document.createElement('span');
      acts.className = 'acts';
      acts.append(
        mark(t, true, 'ok', '✓', 'Mark ok'),
        mark(t, null, 'unknown', '?', 'Mark not known'),
        mark(t, false, 'bad', '✕', 'Mark not ok'),
        drop(t),
      );

      li.append(name, when, acts);
      return li;
    }

    // how long until the tick this wham is waiting for, to the minute.
    // A wham with no rule waits for nothing and says so with a dash.
    function countdown(t) {
      if (t.until === null) return '\u2014';
      const left = t.until - now();
      if (left <= 0) return 'due';
      const mins = Math.floor(left / 60e3);
      if (mins < 60) return `${mins}m`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ${mins % 60}m`;
      return `${Math.floor(hours / 24)}d ${hours % 24}h`;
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
      wire(b, async () => {
        const held = whams.find((w) => w.id === t.id);
        const was = held && Object.assign({}, held);
        if (held) {
          Object.assign(held, { ok: ok, at: now() });
          render();
        }
        try {
          await command({ do: 'say', id: t.id, ok });
        } catch (err) {
          if (was) {
            Object.assign(held, was);
            render();
          }
          throw err;
        }
      });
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
      dialog: root.querySelector('#edit'),
      title: root.querySelector('#editTitle'),
      close: root.querySelector('#editClose'),
      tabs: [...root.querySelectorAll('#edit [role="tab"]')],
      panes: { state: root.querySelector('#paneState'), timer: root.querySelector('#paneTimer') },
      name: root.querySelector('#editName'),
      marks: root.querySelector('#editMarks'),
      said: root.querySelector('#editSaid'),
      kind: root.querySelector('#editKind'),
      period: root.querySelector('#editPeriod'),
      at: root.querySelector('#editAt'),
      days: root.querySelector('#rowDays'),
      day: root.querySelector('#editDay'),
      zone: root.querySelector('#editZone'),
      start: root.querySelector('#editStart'),
      idx: root.querySelector('#editIdx'),
      when: root.querySelector('#timerWhen'),
      into: root.querySelector('#timerIn'),
      rows: {
        every: root.querySelector('#rowPeriod'),
        start: root.querySelector('#rowStart'),
        at: root.querySelector('#rowAt'),
        days: root.querySelector('#rowDays'),
        day: root.querySelector('#rowDay'),
        zone: root.querySelector('#rowZone'),
        idx: root.querySelector('#groupIdx'),
      },
      forget: root.querySelector('#editForget'),
      cancel: root.querySelector('#editCancel'),
      save: root.querySelector('#editSave'),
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
      dialog: root.querySelector('#confirm'),
      what: root.querySelector('#confirmWhat'),
      no: root.querySelector('#confirmNo'),
      yes: root.querySelector('#confirmYes'),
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
    beats.push(setInterval(render, 10e3));
    beats.push(setInterval(() => load().catch(fail), 120e3));

    return {
      destroy: function () {
        beats.forEach(clearInterval);
        if (typeof waking !== 'undefined' && waking) clearTimeout(waking);
        root.innerHTML = '';
      },
      // a wham moved under us: its own timer rang, or another pane wrote
      onUpdate: function () { load().catch(fail); },
    };
  }

  return { 'states': { label: 'states', mount: mount } };
})();
