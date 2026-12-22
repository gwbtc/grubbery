var API='/grubbery/api';var BALL='apps/shell'; // local tiles live in the shell's own root
  // inbox bell: landscape-style notifications panel over the tiles
  var NBALL = 'apps/shell/notifications';
  var PS = window.grubberyPermitSummary;
  var bellNotes = [];
  var bellAdvOpen = {};
  var bellAckNote = '';

  // Pending permission requests belong in the bell too. An app that has asked
  // for roads and not been answered is exactly the thing this panel exists to
  // draw the user to. The bell reads the permissions caches directly and
  // lists each unanswered ask as a manual-grant card that opens the
  // permissions page on that app, in its own section above regular inbox
  // notes. They are not dismissed by "Mark all as read"; they resolve only
  // when you review and approve (or freeze) them.
  function sameRoads(a, b) { return PS.sameRoads(a, b); }
  function roadsOf(x) { return (x || []).map(PS.roadOf); }
  // the asks nobody has ruled on: never approved, or approved against a
  // different declaration than the one standing now. The bell counts these
  // and the tiles warn on them, so the test lives in one place.
  function unansweredAsks() {
    return Promise.all([
      fetch('/apps/grubbery/asks.json').then(function(r) { return r.json(); }).catch(function() { return []; }),
      fetch('/apps/grubbery/approved.json').then(function(r) { return r.json(); }).catch(function() { return {}; })
    ]).then(function(res) {
      var asks = res[0] || [], approved = res[1] || {};
      return asks.filter(function(a) { return PS.isAskPending(a, approved[a.app]); });
    });
  }
  function pendingAsks() {
    return unansweredAsks().then(function(asks) {
      return asks.map(function(a) {
        var sum = PS.summarizeAsk(a);
        return { id: 'ask:' + a.app, app: PS.displayAppName(a.app), created_ms: 0, mack: null, ask: true,
                 askData: a, summary: sum,
                 metadata: { title: 'This app wants to do these things:',
                             body: '',
                             url: '/apps/grubbery/permits?app=' + encodeURIComponent(a.app) } };
      });
    });
  }
  function bellFetch() {
    return Promise.all([
      fetch('/grubbery/ball/' + NBALL + '/inbox.inbox?blot=/json').then(function(r) { return r.json(); }).catch(function() { return []; }),
      pendingAsks()
    ]).then(function(res) { bellNotes = (res[1] || []).concat(res[0] || []); bellBadge(); })
      .catch(function() {});
  }
  // asks change when a user grants or an app installs; keep the pip honest
  setInterval(function() { bellFetch().then(function() { if (document.getElementById('bell-backdrop').classList.contains('open')) bellRender(); }); }, 60000);

  function bellBadge() {
    var n = bellNotes.filter(function(x) { return x.mack == null; }).length;
    var hasAsks = bellNotes.some(function(x) { return x.ask; });
    var c = document.getElementById('bell-count');
    if (c) {
      c.textContent = n > 99 ? '99+' : n;
      c.style.display = n ? 'inline-flex' : 'none';
    }
    var bell = document.getElementById('bell');
    if (bell) {
      bell.classList.toggle('live', n > 0);
      bell.classList.toggle('has-asks', hasAsks);
    }
    if (typeof renderBento === 'function') renderBento();
  }

  function bellAgo(ms) {
    var s = Math.floor((Date.now() - ms) / 1000);
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  }

  function bellAdvHTML(a) {
    if (!a) return '';
    var unres = {};
    (a.unresolved || []).forEach(function(r) { unres[r] = true; });
    var parts = ['<div class="bn-adv-path">' + esc(a.app || '') + '</div>'];
    if (a.groups && a.groups.length) {
      parts.push('<div class="bn-adv-cat">may use <b>usergroups</b></div>' +
        a.groups.map(function(g) {
          var k = PS.roadOf(g);
          var pre = k.charAt(k.length - 1) === '/';
          return '<div class="bn-adv-row"><code>' + esc(k) + '</code><span class="bn-adv-tag">' + (pre ? 'runs groups under' : 'opens paths to') + '</span></div>';
        }).join(''));
    }
    if (a.names && a.names.length) {
      parts.push('<div class="bn-adv-cat">open <b>names</b> to groups</div>' +
        a.names.map(function(s) {
          return '<div class="bn-adv-row"><code>@' + esc(s.alias) + '</code><span class="bn-adv-tag">' + esc((s.groups || []).join(', ')) + '</span></div>';
        }).join(''));
    }
    ['poke', 'peek', 'make'].forEach(function(cat) {
      var list = a[cat] || [];
      if (!list.length) return;
      parts.push('<div class="bn-adv-cat">may <b>' + esc(PS.VERBS[cat] || cat) + '</b></div>' +
        list.map(function(it) {
          var road = PS.roadOf(it), opt = PS.optOf(it), bad = !!unres[road];
          var tags = (bad ? '<span class="bn-adv-tag bad">unresolvable</span>' : '') +
            (opt ? '<span class="bn-adv-tag">optional</span>' : '');
          return '<div class="bn-adv-row"><code>' + esc(road) + '</code>' + tags + '</div>';
        }).join(''));
    });
    return parts.join('');
  }

  function renderAskCard(n) {
    var md = n.metadata || {};
    var sum = n.summary || PS.summarizeAsk(n.askData);
    var advOpen = !!bellAdvOpen[n.id];
    var d = document.createElement('div');
    d.className = 'bn bn-ask';
    var itemsHTML = sum.items.length
      ? '<ul class="bn-sum-list">' + sum.items.map(function(it) {
          var isBroadAccess = it.kind === 'root' || it.kind === 'sys-all' || it.kind === 'cross';
          var isHigh = isBroadAccess || it.level === 'severe' || it.unresolved;
          var cls = 'bn-sum-item' + (isHigh ? ' high' : (it.level === 'broad' ? ' broad' : (it.level === 'caution' ? ' caution' : '')));
          var whyHTML = (it.whys && it.whys.length) ? '<span class="bn-sum-why">' + esc(it.whys.join(' \u00b7 ')) + '</span>' : '';
          var sevHTML = '';
          if (it.unresolved) sevHTML = '<span class="bn-sum-tag bad">unresolvable</span>';
          else if (isBroadAccess) sevHTML = '<span class="bn-sum-tag high">broad access</span>';
          else if (it.level === 'severe') sevHTML = '<span class="bn-sum-tag high">high privilege</span>';
          var optHTML = it.optional ? '<span class="bn-sum-tag">optional</span>' : '';
          return '<li class="' + cls + '"><span class="bn-sum-dot" aria-hidden="true"></span><span class="bn-sum-text">' + esc(it.label) + sevHTML + optHTML + whyHTML + '</span></li>';
        }).join('') + '</ul>'
      : '<div class="bn-body">This app does not request any extra permissions.</div>';
    d.innerHTML =
      '<div class="bn-ask-body">' +
        '<div class="bn-ask-top">' +
          '<span class="bn-app">' + esc(n.app) + '</span>' +
          '<span class="bn-req-badge">Manual approval</span>' +
        '</div>' +
        '<div class="bn-title">' + esc(md.title || 'This app wants to do these things:') + '</div>' +
        itemsHTML +
        '<div class="bn-adv-panel"' + (advOpen ? '' : ' hidden') + '>' + bellAdvHTML(n.askData) + '</div>' +
        '<div class="bn-ask-foot">' +
          '<button type="button" class="hdr-btn bn-adv-btn' + (advOpen ? ' open' : '') + '" aria-expanded="' + (advOpen ? 'true' : 'false') + '">Advanced ' + (advOpen ? '&#9662;' : '&#9656;') + '</button>' +
          '<button type="button" class="hdr-btn primary bn-review-btn">Review</button>' +
        '</div>' +
      '</div>';
    var advBtn = d.querySelector('.bn-adv-btn');
    var advPanel = d.querySelector('.bn-adv-panel');
    advBtn.onclick = function(e) {
      e.stopPropagation();
      var next = !bellAdvOpen[n.id];
      if (next) bellAdvOpen[n.id] = true; else delete bellAdvOpen[n.id];
      advPanel.hidden = !next;
      advBtn.classList.toggle('open', next);
      advBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
      advBtn.innerHTML = 'Advanced ' + (next ? '&#9662;' : '&#9656;');
    };
    var revBtn = d.querySelector('.bn-review-btn');
    revBtn.onclick = function(e) {
      e.stopPropagation();
      if (safeUrl(md.url)) location.href = md.url;
    };
    return d;
  }

  function bellRender() {
    var el = document.getElementById('bell-notes');
    el.innerHTML = '';
    var asks = bellNotes.filter(function(n) { return !!n.ask; })
      .sort(function(a, b) { return String(a.app || '').localeCompare(String(b.app || '')); });
    var notes = bellNotes.filter(function(n) { return !n.ask; })
      .sort(function(a, b) { return (b.created_ms || 0) - (a.created_ms || 0); });
    var anyUnacked = notes.some(function(n) { return n.mack == null; });
    var ackBtn = document.getElementById('bell-ack-all');
    ackBtn.style.display = anyUnacked ? '' : 'none';
    ackBtn.title = asks.length
      ? 'Marks notifications as read. Permission requests require manual review and are not dismissed.'
      : 'Mark all notifications as read';
    if (!asks.length && !notes.length) {
      el.innerHTML = '<div class="bn-empty">nothing here — a quiet ship</div>';
      return;
    }
    if (bellAckNote && asks.length) {
      var banner = document.createElement('div');
      banner.className = 'bn-ack-note';
      banner.textContent = bellAckNote;
      el.appendChild(banner);
    }
    if (asks.length) {
      var secHead = document.createElement('div');
      secHead.className = 'bn-sec-head';
      secHead.innerHTML =
        '<div class="bn-sec-title">Permission requests <span class="bn-sec-count">' + asks.length + '</span></div>' +
        '<div class="bn-sec-sub">Manual approval required — these are not dismissed by \u201cMark all as read\u201d and stay until you review and grant (or freeze) them.</div>';
      el.appendChild(secHead);
      asks.forEach(function(n) { el.appendChild(renderAskCard(n)); });
    }
    if (notes.length) {
      if (asks.length) {
        var noteHead = document.createElement('div');
        noteHead.className = 'bn-sec-head bn-sec-notes';
        noteHead.innerHTML = '<div class="bn-sec-title">Notifications</div>';
        el.appendChild(noteHead);
      }
      notes.forEach(function(n) {
        var md = n.metadata || {};
        var acked = n.mack != null;
        var d = document.createElement('div');
        d.className = 'bn' + (acked ? ' acked' : '');
        d.innerHTML =
          '<div style="min-width:0;flex:1">' +
            '<span class="bn-app">' + esc(n.app) + '</span> ' +
            '<span class="bn-time">' + bellAgo(n.created_ms) + '</span>' +
            '<div class="bn-title">' + esc(md.title || '(untitled)') + '</div>' +
            (md.body ? '<div class="bn-body">' + esc(md.body) + '</div>' : '') +
          '</div>';
        var acts = document.createElement('div');
        acts.className = 'bn-acts';
        if (!acked) {
          var b = document.createElement('button');
          b.className = 'hdr-btn';
          b.textContent = 'Mark as read';
          b.onclick = function(e) { e.stopPropagation(); bellAck(n.id); };
          acts.appendChild(b);
        }
        var t = document.createElement('button');
        t.className = 'bn-del';
        t.textContent = '✕';
        t.title = 'Delete';
        t.onclick = function(e) { e.stopPropagation(); bellClear(n.id); };
        acts.appendChild(t);
        d.appendChild(acts);
        if (md.url || !acked) {
          d.style.cursor = 'pointer';
          d.onclick = function() {
            if (!acked) bellAck(n.id);
            // a notification names a place to look, so go there from
            // where you are. A new tab tears the page out of whatever
            // is showing it -- this home page is itself a moment, and a
            // pane holding it must stay the thing that navigates. Same
            // road the review button beside it takes.
            if (md.url && safeUrl(md.url)) location.href = md.url;
          };
        }
        el.appendChild(d);
      });
    }
  }

  //  the one gesture a browser will honour for push: a click. push.js keeps
  //  the subscription current on every load after this, silently, so this is
  //  only for a device that has never said yes. It lived on the standalone
  //  inbox page; the modal is that page now, so it lives here.
  (function () {
    var btn = document.getElementById('bell-enable-push');
    if (!btn) return;
    var push = window.grubberyPush;
    if (!push || !push.supported() || Notification.permission === 'granted') return;
    btn.hidden = false;
    btn.onclick = async function () {
      btn.disabled = true;
      var res = await push.enable();
      if (res === 'granted') { btn.hidden = true; return; }
      btn.disabled = false;
      btn.textContent = res === 'denied' ? 'Blocked in browser' : 'Could not enable';
    };
  })();

  function bellPoke(body, cb) {
    fetch(API + '/poke/' + NBALL + '/main.sig?blot=/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function() { if (cb) cb(); });
  }

  // profile: who this ship is. The @p for now; the panel is where a filled-in
  // profile, and the choice of who it is published to, will live.
  var profShip = '';
  // the gear: Settings, a menu of the ship's own controls, and the ship
  function openSettings() {
    setMenu();
    document.getElementById('pref-solo').checked = !prefs['hide-solo-suites'];
    var nameInp = document.getElementById('pref-assistant-name');
    if (nameInp) nameInp.value = getAssistantName();
    var resetBtn = document.getElementById('reset-layout-btn');
    if (resetBtn) {
      resetBtn.style.display = (getPinned().length || getOrder().length) ? '' : 'none';
    }
    document.getElementById('profile-backdrop').classList.add('open');
    document.getElementById('prof-copied').textContent = '';
    fetch('/apps/grubbery/profile.json')
      .then(function(r) { return r.json(); })
      .then(function(p) {
        profShip = (p && p.ship) || '';
        document.getElementById('prof-ship').textContent = profShip || 'unknown';
      })
      .catch(function() {
        document.getElementById('prof-ship').textContent = 'could not read';
      });
  }
  // the person icon: who you are on this ship — the @p, the name you publish,
  // and the groups your profile goes to. A facet is per usergroup, so there is
  // no single "my profile"; the page is where you edit each one.
  var meShip = '';
  function openMe(e) {
    if (e) e.preventDefault();
    document.getElementById('me-backdrop').classList.add('open');
    document.getElementById('me-saved').textContent = '';
    fetch('/apps/grubbery/profile.json')
      .then(function(r) { return r.json(); })
      .then(function(p) { meShip = (p && p.ship) || 'unknown'; meShipShow(); })
      .catch(function() { meShip = 'could not read'; meShipShow(); });
    fetch('/grubbery/contacts/api/facets')
      .then(function(r) { return r.json(); })
      .catch(function() { return {}; })
      .then(function(f) { meRender(f || {}); });
  }
  // the /public facet is editable here: it is the one every ship can read,
  // so it is the profile that wants to be one click from the launcher. The
  // narrower facets are a page's worth of work and live in contacts.
  function meRender(facets) {
    var pub = facets['/public'] || {};
    var form = document.getElementById('me-form');
    form.innerHTML = '';
    // the ship is the first thing a profile says, and the one line of it you
    // cannot edit: it reads as a field, it just isn't yours to type
    var sl = document.createElement('label'); sl.textContent = 'ship';
    var sb = document.createElement('button');
    sb.id = 'me-ship'; sb.className = 'me-shipline'; sb.type = 'button';
    sb.title = 'copy'; sb.onclick = copyMeShip;
    sb.textContent = meShip || '…';
    form.appendChild(sl); form.appendChild(sb);
    var keys = Object.keys(pub);
    // nickname, not name: the wallet's contact picker reads this field,
    // and the two have to agree about what a person is called
    if (keys.indexOf('nickname') < 0) keys.unshift('nickname');
    keys.forEach(function(k) {
      var l = document.createElement('label'); l.textContent = k;
      var i = document.createElement('input'); i.value = pub[k] == null ? '' : String(pub[k]);
      i.setAttribute('data-key', k);
      form.appendChild(l); form.appendChild(i);
    });
    var nk = document.createElement('input'); nk.id = 'me-newk'; nk.placeholder = 'field';
    var nv = document.createElement('input'); nv.id = 'me-newv'; nv.placeholder = 'value';
    form.appendChild(nk); form.appendChild(nv);
    document.getElementById('me-saved').textContent = '';

    var others = Object.keys(facets).filter(function(g) { return g !== '/public'; }).sort();
    document.getElementById('me-facets').innerHTML = others.length
      ? others.map(function(g) {
          var n = Object.keys(facets[g] || {}).length;
          return '<div class="me-facet"><span class="me-group">' + escP(g) + '</span>' +
            '<span class="me-fields">' + n + (n === 1 ? ' field' : ' fields') + '</span></div>';
        }).join('')
      : '<div class="me-none">only /public so far — narrower facets are set up in contacts</div>';
  }
  function saveMe() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#me-form input[data-key]'), function(i) {
      var v = i.value.trim();
      if (v !== '') out[i.getAttribute('data-key')] = v;
    });
    var k = document.getElementById('me-newk').value.trim();
    var v = document.getElementById('me-newv').value;
    if (k) out[k] = v;
    var say = function(t) { document.getElementById('me-saved').textContent = t; };
    say('saving…');
    fetch(API + '/poke/apps/shell/contacts/main.sig?blot=/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'facet', group: '/public', profile: out })
    }).then(function(r) {
      if (!r.ok) { say('not saved (' + r.status + ')'); return; }
      say('saved');
      setTimeout(function() {
        fetch('/grubbery/contacts/api/facets')
          .then(function(x) { return x.json(); })
          .catch(function() { return {}; })
          .then(function(f) { meRender(f || {}); say('saved'); });
      }, 400);
    }).catch(function() { say('not saved'); });
  }
  function closeMe(e) {
    if (e.target === document.getElementById('me-backdrop')) closeMeNow();
  }
  function closeMeNow() {
    document.getElementById('me-backdrop').classList.remove('open');
  }
  // the ship row is drawn by meRender, the @p arrives from its own fetch:
  // whichever lands second fills it in
  function meShipShow() {
    var el = document.getElementById('me-ship');
    if (el) el.textContent = meShip || '…';
  }
  function copyMeShip() {
    if (!meShip) return;
    var say = function(t) { document.getElementById('me-saved').textContent = t; };
    if (navigator.clipboard) navigator.clipboard.writeText(meShip).then(function() { say('copied'); }, function() { say('could not copy'); });
    else say('could not copy');
  }
  function closeProfile(e) {
    if (e.target === document.getElementById('profile-backdrop')) closeProfileNow();
  }
  function closeProfileNow() {
    document.getElementById('profile-backdrop').classList.remove('open');
  }
  function setMenu() {
    document.getElementById('set-menu').style.display = '';
    document.getElementById('set-window').style.display = 'none';
    document.getElementById('set-back').style.display = 'none';
    document.getElementById('set-title').textContent = 'Settings';
  }
  // the update window, in minutes of the day. The ship keeps it with the
  // offset it was set in; the form shows it in this device's time and saves
  // it in this device's time, so it is the same hours in UTC either way.
  function hhmm(m) {
    m = ((m % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60), n = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n;
  }
  function minutesOf(v) {
    var p = String(v || '').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  }
  function hereOffset() { return -new Date().getTimezoneOffset(); }
  function utcName(off) {
    var a = Math.abs(off), m = a % 60;
    return 'UTC' + (off < 0 ? '\u2212' : '+') + Math.floor(a / 60) + (m ? ':' + (m < 10 ? '0' : '') + m : '');
  }
  function setWindow() {
    document.getElementById('set-menu').style.display = 'none';
    document.getElementById('set-window').style.display = '';
    document.getElementById('set-back').style.display = '';
    document.getElementById('set-title').textContent = 'Software Update Window';
    document.getElementById('win-msg').textContent = '';
    var here = hereOffset();
    fetch('/apps/grubbery/update-window')
      .then(function(r) { return r.json(); })
      .catch(function() { return {}; })
      .then(function(w) {
        w = w || {};
        // a window never set is the ship's default, 02:00 to 05:00 UTC; show it
        // as 2 to 5 in the morning here instead
        var fresh = !w.on && w.start === 120 && w.end === 300 && w.offset === 0;
        var off = (typeof w.offset === 'number' && !fresh) ? w.offset : here;
        var start = typeof w.start === 'number' ? w.start : 120;
        var end = typeof w.end === 'number' ? w.end : 300;
        document.getElementById('win-on').checked = !!w.on;
        document.getElementById('win-start').value = hhmm(start - off + here);
        document.getElementById('win-end').value = hhmm(end - off + here);
        winNote();
      });
  }
  function winNote() {
    var on = document.getElementById('win-on').checked;
    document.getElementById('win-start').disabled = !on;
    document.getElementById('win-end').disabled = !on;
    document.getElementById('win-note').textContent = on
      ? 'Times are in your time, ' + utcName(hereOffset()) + '. Outside the window this ship holds app updates, every app but %base, and takes them when the window opens.'
      : 'This ship takes app updates as soon as they are published.';
  }
  function saveWindow() {
    var msg = document.getElementById('win-msg');
    var on = document.getElementById('win-on').checked;
    var start = minutesOf(document.getElementById('win-start').value);
    var end = minutesOf(document.getElementById('win-end').value);
    if (on && start === end) { msg.textContent = 'The window needs a start and an end.'; return; }
    msg.textContent = 'saving\u2026';
    var payload = { on: on, start: start, end: end, offset: hereOffset() };
    fetch('/apps/grubbery/update-window', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function(r) {
      msg.textContent = r.ok ? 'saved' : 'not saved (' + r.status + ')';
      if (r.ok) {
        updateWinState = payload;
        updateWinLoaded = true;
        renderBento();
      }
    }).catch(function() { msg.textContent = 'not saved'; });
  }
  function copyShip() {
    if (!profShip) return;
    var say = function(t) { document.getElementById('prof-copied').textContent = t; };
    if (navigator.clipboard) navigator.clipboard.writeText(profShip).then(function() { say('copied'); }, function() { say('could not copy'); });
    else say('could not copy');
  }

  function openBell(e) {
    if (e && e.preventDefault) e.preventDefault();
    document.getElementById('bell-backdrop').classList.add('open');
    bellRender();
    bellFetch().then(bellRender);
  }
  function closeBell(e) {
    if (e.target === document.getElementById('bell-backdrop')) closeBellNow();
  }
  function closeBellNow() {
    bellAckNote = '';
    document.getElementById('bell-backdrop').classList.remove('open');
  }
  function bellClear(id) {
    bellPoke({ action: 'clear', id: id }, function() {
      setTimeout(function() { bellFetch().then(bellRender); }, 350);
    });
  }

  function bellAck(id) {
    bellPoke({ action: 'ack', id: id }, function() {
      setTimeout(function() { bellFetch().then(bellRender); }, 350);
    });
  }
  function bellAckAll() {
    var un = bellNotes.filter(function(n) { return n.mack == null && !n.ask; });
    var hasAsks = bellNotes.some(function(n) { return !!n.ask; });
    var left = un.length;
    if (!left) return;
    if (hasAsks) {
      bellAckNote = 'Notifications marked as read. Permission requests require manual review and stay until approved or frozen.';
      bellRender();
    }
    un.forEach(function(n) {
      bellPoke({ action: 'ack', id: n.id }, function() {
        if (--left <= 0) setTimeout(function() { bellFetch().then(bellRender); }, 350);
      });
    });
  }
  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // urls from notifications, tiles and desks are remote: http(s), mailto or relative only
  function safeUrl(u) {
    var s = String(u || '').replace(/[\u0000-\u0020]/g, '');
    return !/^[a-z][a-z0-9+.\-]*:/i.test(s) || /^(https?|mailto):/i.test(s);
  }
  // widget feeds are fetched directly by the shell: same-origin paths only
  function sameOriginUrl(u) {
    if (!u || typeof u !== 'string') return false;
    var s = u.trim();
    if (!s || !safeUrl(s)) return false;
    if (typeof location !== 'undefined' && location && location.origin && location.origin !== 'null') {
      try {
        var parsed = new URL(s, location.href);
        return parsed.origin === location.origin && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
      } catch (e) {
        return false;
      }
    }
    return s.charAt(0) === '/' && s.charAt(1) !== '/';
  }
  var WIDGET_TONES = { accent: 1, green: 1, amber: 1, red: 1, muted: 1 };
  function toneClass(t) {
    return (typeof t === 'string' && Object.prototype.hasOwnProperty.call(WIDGET_TONES, t)) ? (' ' + t) : '';
  }
  function sanitizeWidgetData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    var clean = {};
    if (typeof data.stat === 'string') clean.stat = data.stat;
    if (data.badge && typeof data.badge === 'object' && !Array.isArray(data.badge)) {
      clean.badge = {
        text: data.badge.text != null ? String(data.badge.text) : '',
        tone: typeof data.badge.tone === 'string' ? data.badge.tone : ''
      };
    }
    if (data.highlight && typeof data.highlight === 'object' && !Array.isArray(data.highlight)) {
      clean.highlight = data.highlight;
    }
    if (Array.isArray(data.items)) {
      clean.items = data.items.filter(function(it) { return it && typeof it === 'object' && !Array.isArray(it); });
    }
    if (Array.isArray(data.metrics)) {
      clean.metrics = data.metrics.filter(function(m) { return m && typeof m === 'object' && !Array.isArray(m); });
    }
    return clean;
  }
  bellFetch();

  var tilesDiv = document.getElementById('tiles');
  // the strip of desks and the "inside X" line live ABOVE the scrolling
  // grid, so they stay put while that desk's apps scroll
  var tilesTop = document.getElementById('tiles-top');
  var editBack = document.getElementById('edit-backdrop');
  var editTitle = document.getElementById('edit-title');
  var editJson = document.getElementById('edit-json');
  var editStatus = document.getElementById('edit-status');
  var editName = '';
  var isNew = false;
  var tileData = {};
  // app root -> its weir.json ask is unanswered. Filled by loadTiles.
  var needsGrant = {};

  // Relative luminance check for hex colors (#rgb or #rrggbb) so solid-color
  // tiles with bright backgrounds switch to dark text instead of white-on-light.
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

  var PIN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>';
  var suppressClickUntil = 0;

  // pure tile layout helpers: ordering, pinning, drag-drop transitions and
  // keyboard steps. Kept side-effect-free so the same rules drive desktop
  // drag-and-drop, touch long-press, keyboard reordering and unit tests.
  var tileLayout = (function() {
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
    function sameList(a, b) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
      }
      return true;
    }
    function isPinned(name, pinned) {
      return cleanNames(pinned).indexOf(name) !== -1;
    }
    function indexMap(list) {
      var m = {};
      for (var i = 0; i < list.length; i++) m[list[i]] = i;
      return m;
    }
    function cmpAlpha(a, b) {
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    }
    // split a visible tile list into pinned (in pinned order) and unpinned
    // (in custom order, with new/unordered tiles appended alphabetically).
    function partitionAndOrder(tiles, pinned, order) {
      var pList = cleanNames(pinned);
      var oList = cleanNames(order);
      var pIdx = indexMap(pList);
      var oIdx = indexMap(oList);
      var pinnedTiles = [], unpinnedTiles = [];
      for (var i = 0; i < tiles.length; i++) {
        var t = tiles[i];
        if (pIdx[t.name] !== undefined) pinnedTiles.push(t);
        else unpinnedTiles.push(t);
      }
      pinnedTiles.sort(function(a, b) { return pIdx[a.name] - pIdx[b.name]; });
      unpinnedTiles.sort(function(a, b) {
        var ia = oIdx[a.name], ib = oIdx[b.name];
        if (ia !== undefined && ib !== undefined) return ia - ib;
        if (ia !== undefined) return -1;
        if (ib !== undefined) return 1;
        return cmpAlpha(a, b);
      });
      return {
        pinned: pinnedTiles,
        unpinned: unpinnedTiles,
        all: pinnedTiles.concat(unpinnedTiles)
      };
    }
    // weave a reordered subset back into a global order list without
    // disturbing the relative order of tiles from other tabs or hidden tiles.
    function mergeGroupOrder(globalList, newGroupOrder) {
      var cur = cleanNames(globalList);
      var grp = cleanNames(newGroupOrder);
      var inGrp = indexMap(grp);
      var out = [], gi = 0;
      for (var i = 0; i < cur.length; i++) {
        if (inGrp[cur[i]] !== undefined) {
          if (gi < grp.length) out.push(grp[gi++]);
        } else {
          out.push(cur[i]);
        }
      }
      while (gi < grp.length) out.push(grp[gi++]);
      return cleanNames(out);
    }
    function insertRelative(list, item, target, after) {
      var rest = list.filter(function(n) { return n !== item; });
      var idx = rest.indexOf(target);
      if (idx < 0) {
        rest.push(item);
        return rest;
      }
      rest.splice(after ? idx + 1 : idx, 0, item);
      return rest;
    }
    function togglePin(name, pinned, order) {
      var p = cleanNames(pinned);
      var o = cleanNames(order);
      if (!name) return { pinned: p, order: o, changed: false };
      var idx = p.indexOf(name);
      var nextPinned = idx >= 0
        ? p.slice(0, idx).concat(p.slice(idx + 1))
        : p.concat([name]);
      return { pinned: nextPinned, order: o, changed: true };
    }
    function namesOf(tiles) {
      return tiles.map(function(t) { return t.name; });
    }
    function reorderByDrop(draggedName, targetName, placeAfter, visibleTiles, pinned, order) {
      var p = cleanNames(pinned);
      var o = cleanNames(order);
      if (!draggedName || !targetName || draggedName === targetName) {
        return { pinned: p, order: o, changed: false };
      }
      var grouped = partitionAndOrder(visibleTiles, p, o);
      var curPinned = namesOf(grouped.pinned);
      var curUnpinned = namesOf(grouped.unpinned);
      var dragWasPinned = curPinned.indexOf(draggedName) !== -1;
      var dragWasUnpinned = curUnpinned.indexOf(draggedName) !== -1;
      var targetIsPinned = curPinned.indexOf(targetName) !== -1;
      var targetIsUnpinned = curUnpinned.indexOf(targetName) !== -1;
      if ((!dragWasPinned && !dragWasUnpinned) || (!targetIsPinned && !targetIsUnpinned)) {
        return { pinned: p, order: o, changed: false };
      }
      var nextPinned = p, nextOrder = o, nextGroup;
      if (dragWasPinned && targetIsPinned) {
        nextGroup = insertRelative(curPinned, draggedName, targetName, placeAfter);
        if (sameList(nextGroup, curPinned)) return { pinned: p, order: o, changed: false };
        nextPinned = mergeGroupOrder(p, nextGroup);
      } else if (!dragWasPinned && !targetIsPinned) {
        nextGroup = insertRelative(curUnpinned, draggedName, targetName, placeAfter);
        if (sameList(nextGroup, curUnpinned)) return { pinned: p, order: o, changed: false };
        nextOrder = mergeGroupOrder(o, nextGroup);
      } else if (!dragWasPinned && targetIsPinned) {
        nextGroup = insertRelative(curPinned, draggedName, targetName, placeAfter);
        nextPinned = mergeGroupOrder(p, nextGroup);
      } else {
        nextPinned = p.filter(function(n) { return n !== draggedName; });
        nextGroup = insertRelative(curUnpinned, draggedName, targetName, placeAfter);
        nextOrder = mergeGroupOrder(o, nextGroup);
      }
      return {
        pinned: nextPinned,
        order: nextOrder,
        changed: !sameList(nextPinned, p) || !sameList(nextOrder, o)
      };
    }
    function dropOnSection(draggedName, targetSection, visibleTiles, pinned, order) {
      var p = cleanNames(pinned);
      var o = cleanNames(order);
      if (!draggedName) return { pinned: p, order: o, changed: false };
      var grouped = partitionAndOrder(visibleTiles, p, o);
      var curPinned = namesOf(grouped.pinned);
      var curUnpinned = namesOf(grouped.unpinned);
      var inPinned = curPinned.indexOf(draggedName) !== -1;
      var inUnpinned = curUnpinned.indexOf(draggedName) !== -1;
      if (!inPinned && !inUnpinned) return { pinned: p, order: o, changed: false };
      if (targetSection === 'pinned') {
        var nextPinGrp = [draggedName].concat(curPinned.filter(function(n) { return n !== draggedName; }));
        if (inPinned && sameList(nextPinGrp, curPinned)) return { pinned: p, order: o, changed: false };
        var nextPinned = mergeGroupOrder(p, nextPinGrp);
        return { pinned: nextPinned, order: o, changed: !sameList(nextPinned, p) };
      }
      if (targetSection === 'unpinned') {
        var unpinned = p.filter(function(n) { return n !== draggedName; });
        var nextUnpGrp = [draggedName].concat(curUnpinned.filter(function(n) { return n !== draggedName; }));
        if (inUnpinned && sameList(nextUnpGrp, curUnpinned)) return { pinned: p, order: o, changed: false };
        var nextOrder = mergeGroupOrder(o, nextUnpGrp);
        return {
          pinned: unpinned,
          order: nextOrder,
          changed: !sameList(unpinned, p) || !sameList(nextOrder, o)
        };
      }
      return { pinned: p, order: o, changed: false };
    }
    function moveByStep(name, delta, visibleTiles, pinned, order) {
      var p = cleanNames(pinned);
      var o = cleanNames(order);
      if (!name || !delta) return { pinned: p, order: o, changed: false };
      var grouped = partitionAndOrder(visibleTiles, p, o);
      var curPinned = namesOf(grouped.pinned);
      var curUnpinned = namesOf(grouped.unpinned);
      var inPinned = curPinned.indexOf(name);
      if (inPinned !== -1) {
        var ni = inPinned + delta;
        if (ni < 0 || ni >= curPinned.length) return { pinned: p, order: o, changed: false };
        var nextP = curPinned.slice();
        nextP.splice(inPinned, 1);
        nextP.splice(ni, 0, name);
        return { pinned: mergeGroupOrder(p, nextP), order: o, changed: true };
      }
      var inUnpinned = curUnpinned.indexOf(name);
      if (inUnpinned !== -1) {
        var nu = inUnpinned + delta;
        if (nu < 0 || nu >= curUnpinned.length) return { pinned: p, order: o, changed: false };
        var nextU = curUnpinned.slice();
        nextU.splice(inUnpinned, 1);
        nextU.splice(nu, 0, name);
        return { pinned: p, order: mergeGroupOrder(o, nextU), changed: true };
      }
      return { pinned: p, order: o, changed: false };
    }
    return {
      cleanNames: cleanNames,
      sameList: sameList,
      isPinned: isPinned,
      partitionAndOrder: partitionAndOrder,
      mergeGroupOrder: mergeGroupOrder,
      insertRelative: insertRelative,
      togglePin: togglePin,
      reorderByDrop: reorderByDrop,
      dropOnSection: dropOnSection,
      moveByStep: moveByStep
    };
  })();

  function buildTile(t) {
    var d = document.createElement('div');
    d.className = t.image ? 'tile has-img' : 'tile';
    if (!t.root) d.classList.add('pinned'); // a link you pinned, not an app's tile
    if (t.own || t.source === 'grubbery') d.classList.add('tile-core');
    if (isLightColor(t.color)) d.classList.add('light-bg');
    d.dataset.tile = t.name;

    var ico = document.createElement('div');
    ico.className = 'tile-icon';
    var bg = document.createElement('div');
    bg.className = 'tile-bg';
    bg.style.backgroundColor = t.color || '#333';
    ico.appendChild(bg);
    var init = document.createElement('span');
    init.className = 'tile-initial';
    init.setAttribute('aria-hidden', 'true');
    init.textContent = ((t.title || t.name || '?').trim().charAt(0) || '?').toUpperCase();
    ico.appendChild(init);
    if (t.image) {
      var img = document.createElement('img');
      img.className = 'tile-img';
      img.draggable = false;
      img.src = t.image;
      img.onload = function() { var tile = this.closest('.tile'); if (tile) tile.classList.add('loaded'); };
      img.onerror = function() {
        var tile = this.closest('.tile');
        this.style.display = 'none';
        if (tile) {
          tile.classList.remove('has-img');
          tile.classList.add('loaded');
        }
      };
      ico.appendChild(img);
    }
    d.appendChild(ico);

    var lbl = document.createElement('div');
    lbl.className = 'tile-label';
    var ttl = document.createElement('div');
    ttl.className = 'tile-title';
    ttl.textContent = t.title || '';
    lbl.appendChild(ttl);
    // a classic app's docket tile has no root either, but it is no pin
    if (!t.root && t.source !== 'docket') {
      var pin = document.createElement('span');
      pin.className = 'tile-pin';
      pin.title = 'pinned link';
      pin.textContent = '□';
      ttl.appendChild(pin);
    }
    if (t.info) {
      var desc = document.createElement('div');
      desc.className = 'tile-desc';
      desc.textContent = t.info;
      lbl.appendChild(desc);
    }
    // an app whose weir.json nobody has ruled on is running sandboxed: show a
    // compact inline status pill inside the label column so it never collides
    // with the pin or menu buttons on any screen size.
    if (t.root && needsGrant[t.root]) {
      d.classList.add('ungranted');
      var warn = document.createElement('a');
      warn.className = 'tile-warn';
      warn.draggable = false;
      warn.href = '/apps/grubbery/permits?app=' + encodeURIComponent(t.root);
      warn.onclick = function(e) { e.stopPropagation(); };
      warn.title = 'WARNING: Outstanding permission requests. Interface may not function as expected.';
      warn.textContent = '⚠ Needs permissions';
      lbl.appendChild(warn);
    }
    d.appendChild(lbl);

    var acts = document.createElement('div');
    acts.className = 'tile-actions';
    var wBadge = !(t.root && needsGrant[t.root]) && widgetData[t.name] && widgetData[t.name].badge;
    if (wBadge && wBadge.text) {
      var chip = document.createElement('span');
      chip.className = 'tile-chip' + toneClass(wBadge.tone);
      chip.textContent = String(wBadge.text);
      acts.appendChild(chip);
    }
    var pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'tile-pin-btn';
    pinBtn.draggable = false;
    pinBtn.innerHTML = PIN_SVG;
    pinBtn.onclick = function(e) { e.preventDefault(); e.stopPropagation(); togglePinTile(t.name); };
    acts.appendChild(pinBtn);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile-edit tile-menu-btn';
    btn.draggable = false;
    btn.title = isAppTile(t) ? 'App settings' : 'Tile settings';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    btn.onclick = function(e) { e.preventDefault(); e.stopPropagation(); openTileMenu(d, btn, t.name); };
    acts.appendChild(btn);
    d.appendChild(acts);
    d.addEventListener('contextmenu', function(e) {
      e.preventDefault();
      e.stopPropagation();
      openTileMenu(d, btn, t.name, { x: e.clientX, y: e.clientY });
    });
    if (t.href && safeUrl(t.href)) {
      var a = document.createElement('a');
      a.className = 'tile-link';
      a.draggable = false;
      a.href = t.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.onclick = function(e) {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      d.appendChild(a);
    }
    return d;
  }

  // suites: a desk is a thing in the launcher, not just a source of loose
  // tiles. One card per installed desk, drawn from the tile.json at the
  // root of its /code — the same card a peer sees of it in our storefront
  // — and clicking it opens the tiles that desk installed, in a row
  // beneath it. A desk whose apps are not up yet still gets a card, which
  // is how you find out you installed something that never started.
  var deskCards = [];
  var openSuite = null;
  // launcher preferences, kept on the ship (see +read-launcher). The page
  // never holds the defaults: what the endpoint answers IS the setting.
  var prefs = {};
  var prefFlushInFlight = false;
  var prefPendingPatch = null;
  function getPinned() { return tileLayout.cleanNames(prefs.pinned); }
  function getOrder() { return tileLayout.cleanNames(prefs.order); }
  function isTilePinned(name) { return tileLayout.isPinned(name, prefs.pinned); }
  var widgetData = {};  // tile name -> parsed widget.json payload
  var cmdQuery = '';
  var updateWinState = null;
  var updateWinLoaded = false;
  var pendingWidgetRepaint = false;

  function applyTheme(theme) {
    var dark = theme === 'dark';
    if (typeof document !== 'undefined' && document.documentElement) {
      if (dark) document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
    }
    try { localStorage.setItem('grubbery-theme', dark ? 'dark' : 'light'); } catch (e) {}
  }
  function toggleTheme() {
    var isDark = typeof document !== 'undefined' && document.documentElement &&
      document.documentElement.getAttribute('data-theme') === 'dark';
    var next = isDark ? 'light' : 'dark';
    applyTheme(next);
    savePrefs({ theme: next });
  }
  // Today can be shut, which hands its height to the tile grid -- the
  // only thing that scrolls. The head stays either way, carrying a count
  // of what is waiting, so shutting it hides the cards and not the news.
  function bentoCollapsed() {
    return !!(prefs && prefs['bento-collapsed']);
  }
  function toggleBento() {
    var next = !bentoCollapsed();
    savePrefs({ 'bento-collapsed': next });
    renderBento();
  }
  function clearCmdSearch() {
    cmdQuery = '';
    var inp = document.getElementById('cmd-input');
    if (inp) { inp.value = ''; inp.focus(); }
    var clr = document.getElementById('cmd-clear');
    if (clr) clr.style.display = 'none';
    paintTiles();
  }
  function matchesCmd(t) {
    if (!cmdQuery) return true;
    var q = cmdQuery.toLowerCase();
    return ((t.title || '') + ' ' + (t.info || '') + ' ' + (t.name || '')).toLowerCase().indexOf(q) >= 0;
  }
  function paintUtilitiesDock() {
    var dock = document.getElementById('utilities-dock');
    var strip = document.getElementById('utilities-strip');
    if (!dock || !strip) return;
    if (showingHidden || tileTab === 'utility' || cmdQuery) {
      dock.style.display = 'none';
      return;
    }
    var utils = allTiles.filter(function(t) {
      return !t.hidden && tabOf(t) === 'utility';
    });
    if (!utils.length) {
      dock.style.display = 'none';
      return;
    }
    var grouped = tileLayout.partitionAndOrder(utils, getPinned(), getOrder());
    var ordered = grouped.pinned.concat(grouped.unpinned);
    dock.style.display = '';
    strip.innerHTML = '';
    ordered.forEach(function(t) {
      var a = document.createElement('a');
      a.className = 'util-pill';
      a.href = (t.href && safeUrl(t.href)) ? t.href : '#';
      if (t.href && safeUrl(t.href)) { a.target = '_blank'; a.rel = 'noopener'; }
      a.title = t.info || t.title || t.name;
      var ico = document.createElement('span');
      ico.className = 'util-pill-ico';
      if (t.color) ico.style.backgroundColor = t.color;
      if (t.image) {
        var img = document.createElement('img');
        img.src = t.image;
        img.alt = '';
        img.onerror = function() {
          this.style.display = 'none';
          ico.textContent = ((t.title || t.name || '?').trim().charAt(0) || '?').toUpperCase();
        };
        ico.appendChild(img);
      } else {
        ico.textContent = ((t.title || t.name || '?').trim().charAt(0) || '?').toUpperCase();
      }
      a.appendChild(ico);
      a.appendChild(document.createTextNode(t.title || t.name));
      strip.appendChild(a);
    });
  }
  function updateClock() {
    var el = document.getElementById('ship-date');
    if (!el) return;
    try {
      var now = new Date();
      var day = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
      var tm = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      el.textContent = day + ' \u00b7 ' + tm;
    } catch (e) {}
  }
  function loadHeaderMeta() {
    updateClock();
    setInterval(updateClock, 60000);
    fetch('/apps/grubbery/profile.json')
      .then(function(r) { return r.json(); })
      .then(function(p) {
        var ship = (p && p.ship) || '';
        if (!ship) return;
        profShip = ship;
        meShip = ship;
        var el = document.getElementById('ship-patp');
        if (el) el.textContent = ship;
        meShipShow();
        renderBento();
      })
      .catch(function() {});
    fetch('/apps/grubbery/update-window')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(w) {
        if (w && typeof w === 'object') {
          updateWinState = w;
          updateWinLoaded = true;
          renderBento();
        }
      })
      .catch(function() {});
  }
  function scheduleWidgetRepaint() {
    if (dragState) {
      pendingWidgetRepaint = true;
      return;
    }
    paintTiles();
  }
  function loadWidgets() {
    var pruned = false;
    Object.keys(widgetData).forEach(function(name) {
      var t = tileData[name];
      if (!t || t.hidden || (t.root && needsGrant[t.root])) {
        delete widgetData[name];
        tileEls[name] = null;
        pruned = true;
      }
    });
    if (pruned) scheduleWidgetRepaint();
    var targets = allTiles.filter(function(t) {
      return !t.hidden && t.widget && sameOriginUrl(t.widget) && !(t.root && needsGrant[t.root]);
    });
    if (!targets.length) return;
    targets.forEach(function(t) {
      fetch(t.widget, { redirect: 'error' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
          var clean = sanitizeWidgetData(data);
          if (!clean) {
            if (Object.prototype.hasOwnProperty.call(widgetData, t.name)) {
              delete widgetData[t.name];
              tileEls[t.name] = null;
              scheduleWidgetRepaint();
            }
            return;
          }
          widgetData[t.name] = clean;
          tileEls[t.name] = null;
          scheduleWidgetRepaint();
        })
        .catch(function() {
          if (Object.prototype.hasOwnProperty.call(widgetData, t.name)) {
            delete widgetData[t.name];
            tileEls[t.name] = null;
            scheduleWidgetRepaint();
          }
        });
    });
  }
  function makeBentoCard(opts) {
    var card = document.createElement('article');
    card.className = 'bento-card ' + (opts.col || 'col-4') + (opts.extraClass ? ' ' + opts.extraClass : '');
    var head = document.createElement('div');
    head.className = 'bento-head';
    var trow = document.createElement('div');
    trow.className = 'bento-title-row';
    if (opts.iconBg || opts.iconImg || opts.iconText) {
      var ico = document.createElement('span');
      ico.className = 'bento-icon';
      if (opts.iconBg) {
        ico.style.backgroundColor = opts.iconBg;
        if (isLightColor(opts.iconBg)) ico.style.color = '#16181f';
      }
      if (opts.iconImg) {
        var im = document.createElement('img');
        im.src = opts.iconImg;
        im.alt = '';
        im.onerror = function() {
          this.style.display = 'none';
          ico.textContent = opts.iconText || '';
        };
        ico.appendChild(im);
      } else {
        ico.textContent = opts.iconText || '';
      }
      trow.appendChild(ico);
    }
    var ttl = document.createElement('span');
    ttl.className = 'bento-title';
    ttl.textContent = opts.title || '';
    trow.appendChild(ttl);
    if (opts.stat) {
      var st = document.createElement('span');
      st.className = 'bento-stat';
      st.textContent = '\u00b7 ' + opts.stat;
      trow.appendChild(st);
    }
    head.appendChild(trow);
    if (opts.actionLabel) {
      var act;
      if (opts.actionHref && safeUrl(opts.actionHref)) {
        act = document.createElement('a');
        act.href = opts.actionHref;
        if (opts.actionBlank) { act.target = '_blank'; act.rel = 'noopener'; }
      } else {
        act = document.createElement('button');
        act.type = 'button';
        if (opts.onAction) act.onclick = opts.onAction;
      }
      act.className = 'bento-link';
      act.textContent = opts.actionLabel;
      head.appendChild(act);
    }
    card.appendChild(head);
    return card;
  }
  function renderAppWidgetCard(tile, w, col) {
    w = (w && typeof w === 'object') ? w : {};
    var card = makeBentoCard({
      col: col,
      title: tile.title || tile.name,
      stat: typeof w.stat === 'string' ? w.stat : '',
      iconBg: tile.color || '#5b46c4',
      iconImg: tile.image || '',
      iconText: ((tile.title || tile.name || '?').charAt(0) || '?').toUpperCase(),
      actionLabel: (tile.title || 'Open') + ' \u2192',
      actionHref: tile.href || '',
      actionBlank: true
    });
    if (w.highlight && typeof w.highlight === 'object') {
      var hl = document.createElement('div');
      hl.className = 'bento-highlight';
      if (w.highlight.eyebrow || w.highlight.meta) {
        var top = document.createElement('div');
        top.className = 'bento-hl-top';
        var ey = document.createElement('span'); ey.textContent = w.highlight.eyebrow || '';
        var mt = document.createElement('span'); mt.textContent = w.highlight.meta || '';
        top.appendChild(ey); top.appendChild(mt);
        hl.appendChild(top);
      }
      var ht = document.createElement('div'); ht.className = 'bento-hl-title'; ht.textContent = w.highlight.title || '';
      hl.appendChild(ht);
      if (w.highlight.subtitle) {
        var hs = document.createElement('div'); hs.className = 'bento-hl-sub'; hs.textContent = w.highlight.subtitle;
        hl.appendChild(hs);
      }
      card.appendChild(hl);
    }
    if (Array.isArray(w.items) && w.items.length) {
      var validItems = w.items.filter(function(it) { return it && typeof it === 'object'; }).slice(0, 3);
      if (validItems.length) {
        var list = document.createElement('div');
        list.className = 'bento-list';
        validItems.forEach(function(it) {
          var hasHref = !!(it.href && safeUrl(it.href));
          var row = document.createElement(hasHref ? 'a' : 'div');
          row.className = 'bento-row';
          if (hasHref) { row.href = it.href; row.target = '_blank'; row.rel = 'noopener'; }
          var dot = document.createElement('span');
          dot.className = 'bento-dot' + toneClass(it.tone);
          row.appendChild(dot);
          var body = document.createElement('div');
          body.className = 'bento-row-body';
          var rt = document.createElement('div'); rt.className = 'bento-row-title'; rt.textContent = it.title || '';
          body.appendChild(rt);
          if (it.subtitle) {
            var rs = document.createElement('div'); rs.className = 'bento-row-sub'; rs.textContent = it.subtitle;
            body.appendChild(rs);
          }
          row.appendChild(body);
          if (it.tag) {
            var tg = document.createElement('span');
            tg.className = 'bento-tag' + toneClass(it.tone);
            tg.textContent = String(it.tag);
            row.appendChild(tg);
          } else if (it.meta || it.time) {
            var rm = document.createElement('span');
            rm.className = 'bento-row-meta';
            rm.textContent = String(it.meta || it.time);
            row.appendChild(rm);
          }
          list.appendChild(row);
        });
        card.appendChild(list);
      }
    }
    if (Array.isArray(w.metrics) && w.metrics.length) {
      var validMetrics = w.metrics.filter(function(m) { return m && typeof m === 'object'; }).slice(0, 4);
      if (validMetrics.length) {
        var mg = document.createElement('div');
        mg.className = 'bento-metrics';
        validMetrics.forEach(function(m) {
          var box = document.createElement('div');
          box.className = 'bento-metric';
          var mv = document.createElement('div'); mv.className = 'bento-metric-val'; mv.textContent = String(m.value != null ? m.value : '');
          var ml = document.createElement('div'); ml.className = 'bento-metric-lab'; ml.textContent = String(m.label || '');
          box.appendChild(mv); box.appendChild(ml);
          if (typeof m.progress === 'number') {
            var bar = document.createElement('div'); bar.className = 'bento-progress';
            var fill = document.createElement('div'); fill.className = 'bento-progress-fill';
            fill.style.width = Math.max(0, Math.min(100, m.progress)) + '%';
            bar.appendChild(fill);
            box.appendChild(bar);
          }
          mg.appendChild(box);
        });
        card.appendChild(mg);
      }
    }
    return card;
  }
  function renderBento() {
    var sec = document.getElementById('bento-section');
    var grid = document.getElementById('bento-grid');
    if (!sec || !grid) return;
    if (showingHidden) {
      sec.classList.add('is-hidden');
      return;
    }
    sec.classList.remove('is-hidden');
    grid.innerHTML = '';

    var asks = bellNotes.filter(function(x) { return x.ask; });
    var notes = bellNotes.filter(function(x) { return !x.ask; });
    var unread = notes.filter(function(x) { return x.mack == null; });
    var appWidgets = allTiles.filter(function(t) {
      return !t.hidden && !(t.root && needsGrant[t.root]) && widgetData[t.name];
    });

    // Count total cards so we pick clean balanced column spans (12-col grid)
    var cards = [];

    appWidgets.forEach(function(t) {
      cards.push({ kind: 'widget', tile: t, data: widgetData[t.name] });
    });

    if (asks.length) {
      cards.push({ kind: 'asks', asks: asks });
    }
    cards.push({ kind: 'inbox', notes: notes, unread: unread });
    cards.push({ kind: 'pulse', asksCount: asks.length });

    var n = cards.length;
    var rem = n % 3;
    cards.forEach(function(spec, idx) {
      var col = 'col-4';
      if (n === 1) col = 'col-12';
      else if (n === 2) col = (idx === 0 ? 'col-7' : 'col-5');
      else if (rem === 2 && idx >= n - 2) col = 'col-6';
      else if (rem === 1 && idx === n - 1) col = 'col-12';
      try {
        if (spec.kind === 'widget') {
          grid.appendChild(renderAppWidgetCard(spec.tile, spec.data, col));
        } else if (spec.kind === 'asks') {
          var first = spec.asks[0];
          var sum = first.summary || (PS && PS.summarizeAsk ? PS.summarizeAsk(first.askData) : null);
          var items = (sum && sum.items) || [];
          var c = makeBentoCard({
            col: col,
            extraClass: 'bento-ask',
            title: spec.asks.length === 1 ? (first.app + ' wants permissions') : (spec.asks.length + ' apps want permissions'),
            stat: spec.asks.length + ' pending',
            iconBg: '#b4690e',
            iconText: '!'
          });
          var desc = document.createElement('div');
          desc.className = 'bento-empty';
          desc.style.color = 'var(--text-secondary)';
          desc.style.padding = '0';
          desc.textContent = items.length
            ? items.slice(0, 2).map(function(i) { return i.label; }).join(' \u00b7 ')
            : 'Manual approval required before this app can reach ship services.';
          c.appendChild(desc);
          var cta = document.createElement('a');
          cta.className = 'bento-cta';
          cta.href = spec.asks.length === 1 && first.metadata && safeUrl(first.metadata.url)
            ? first.metadata.url
            : '/apps/grubbery/permits';
          cta.textContent = 'Review \u2192';
          c.appendChild(cta);
          grid.appendChild(c);
        } else if (spec.kind === 'inbox') {
          var ic = makeBentoCard({
            col: col,
            title: 'Inbox',
            stat: spec.unread.length ? (spec.unread.length + ' unread') : 'All caught up',
            iconBg: '#5b46c4',
            iconText: 'N',
            actionLabel: 'Open \u2192',
            // the inbox is this page's own modal, not a place to go
            onAction: openBell
          });
          var recent = spec.unread.length ? spec.unread.slice(0, 3) : spec.notes.slice(0, 2);
          if (!recent.length) {
            var em = document.createElement('div');
            em.className = 'bento-empty';
            em.textContent = 'No unread notifications. App alerts and reminders appear here.';
            ic.appendChild(em);
          } else {
            var bl = document.createElement('div');
            bl.className = 'bento-list';
            recent.forEach(function(item) {
              var md = item.metadata || {};
              var r = document.createElement('button');
              r.type = 'button';
              r.className = 'bento-row';
              r.onclick = function(e) { openBell(e); };
              var dt = document.createElement('span');
              dt.className = 'bento-dot ' + (item.mack == null ? 'accent' : 'muted');
              r.appendChild(dt);
              var rb = document.createElement('div'); rb.className = 'bento-row-body';
              var rt = document.createElement('div'); rt.className = 'bento-row-title'; rt.textContent = md.title || '(untitled)';
              rb.appendChild(rt);
              if (md.body || item.app) {
                var rs = document.createElement('div'); rs.className = 'bento-row-sub';
                rs.textContent = (item.app ? item.app + ' \u00b7 ' : '') + (md.body || '');
                rb.appendChild(rs);
              }
              r.appendChild(rb);
              if (item.created_ms) {
                var tm = document.createElement('span'); tm.className = 'bento-row-meta'; tm.textContent = bellAgo(item.created_ms);
                r.appendChild(tm);
              }
              bl.appendChild(r);
            });
            ic.appendChild(bl);
          }
          grid.appendChild(ic);
        } else if (spec.kind === 'pulse') {
          var visibleApps = allTiles.filter(function(t) { return !t.hidden && tabOf(t) === 'app'; }).length;
          var visibleUtils = allTiles.filter(function(t) { return !t.hidden && tabOf(t) === 'utility'; }).length;
          var winLabel = !updateWinLoaded
            ? 'Unknown'
            : ((updateWinState && updateWinState.on)
              ? (hhmm(updateWinState.start) + '\u2013' + hhmm(updateWinState.end))
              : 'Always open');
          var shipStatus = tilesState === 'ready' ? 'Ready' : (tilesState === 'failed' ? 'Offline' : 'Syncing');
          var pc = makeBentoCard({
            col: col,
            title: 'Ship Pulse',
            stat: shipStatus,
            iconBg: '#1f8a5b',
            iconText: '~',
            actionLabel: 'Settings',
            onAction: function() { openSettings(); }
          });
          var mg = document.createElement('div');
          mg.className = 'bento-metrics';
          var pairs = [
            { val: String(visibleApps), lab: visibleApps === 1 ? 'App' : 'Apps' },
            { val: String(visibleUtils), lab: visibleUtils === 1 ? 'Utility' : 'Utilities' },
            { val: spec.asksCount ? (spec.asksCount + ' pending') : 'All clear', lab: 'Permissions' },
            { val: winLabel, lab: 'Updates' }
          ];
          pairs.forEach(function(p) {
            var m = document.createElement('div'); m.className = 'bento-metric';
            var mv = document.createElement('div'); mv.className = 'bento-metric-val'; mv.textContent = p.val;
            var ml = document.createElement('div'); ml.className = 'bento-metric-lab'; ml.textContent = p.lab;
            m.appendChild(mv); m.appendChild(ml);
            mg.appendChild(m);
          });
          pc.appendChild(mg);
          grid.appendChild(pc);
        }
      } catch (e) {}
    });

    var collapsed = bentoCollapsed();
    sec.classList.toggle('is-collapsed', collapsed);
    var tog = document.getElementById('bento-toggle');
    if (tog) {
      tog.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      tog.title = collapsed
        ? 'Show Today'
        : 'Collapse Today (gives the room to your apps)';
    }

    var sub = document.getElementById('bento-subtitle');
    if (sub) {
      if (collapsed) {
        // shut, the head is all there is: say what is waiting, or that
        // nothing is. A bare "Today" with no cards says neither.
        var bits = [];
        if (asks.length) bits.push(asks.length + ' permission' + (asks.length === 1 ? '' : 's') + ' to review');
        if (unread.length) bits.push(unread.length + ' unread');
        sub.textContent = bits.length ? bits.join(' \u00b7 ') : 'Nothing waiting';
      } else {
        sub.textContent = appWidgets.length
          ? ('Live summary from ' + appWidgets.map(function(t) { return t.title || t.name; }).join(', ') + ' and shell')
          : 'Live notifications, permissions, and ship status';
      }
    }
  }

  function loadPrefs() {
    return fetch('/apps/grubbery/launcher.json')
      .then(function(r) { return r.json(); })
      .then(function(p) {
        prefs = p || {};
        if (prefPendingPatch) {
          Object.keys(prefPendingPatch).forEach(function(k) {
            prefs[k] = prefPendingPatch[k];
          });
        }
        if (prefs.theme === 'dark' || prefs.theme === 'light') {
          applyTheme(prefs.theme);
        }
        if (typeof prefs['assistant-name'] === 'string' && prefs['assistant-name'].trim()) {
          prefs['assistant-name'] = helperUtil.cleanAssistantName(prefs['assistant-name']);
          helperStatus.assistant_name = prefs['assistant-name'];
          syncAssistantNameUI();
        }
      })
      .catch(function() { prefs = prefs || {}; });
  }
  // serialize preference POSTs and coalesce rapid drags/pins so an older
  // write can never land after a newer one on the ship.
  function flushPrefs() {
    if (prefFlushInFlight || !prefPendingPatch) return;
    var body = prefPendingPatch;
    prefPendingPatch = null;
    prefFlushInFlight = true;
    fetch('/grubbery/tiles/launcher', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
      .catch(function() {})
      .then(function() {
        prefFlushInFlight = false;
        if (prefPendingPatch) flushPrefs();
      });
  }
  function savePrefs(patch) {
    if (!patch || typeof patch !== 'object') return;
    if (!prefPendingPatch) prefPendingPatch = {};
    Object.keys(patch).forEach(function(k) {
      prefs[k] = patch[k];
      prefPendingPatch[k] = patch[k];
    });
    paintTiles();
    flushPrefs();
  }
  function savePref(key, val) {
    var patch = {};
    patch[key] = val;
    savePrefs(patch);
  }
  function togglePinTile(name) {
    var next = tileLayout.togglePin(name, getPinned(), getOrder());
    if (!next.changed) return;
    savePrefs({ pinned: next.pinned });
  }
  function resetTileLayout() {
    dialog('Clear pinned tiles and restore alphabetical order?', { ok: 'Reset', danger: true }).then(function(yes) {
      if (!yes) return;
      savePrefs({ pinned: [], order: [] });
      closeProfileNow();
    });
  }
  // Empty suites (0 visible apps, e.g. an unpopulated Groundwire Suite) are
  // never shown on the dashboard; admins can still inspect or remove them
  // under Installed Apps. When hide-solo-suites is on (the default),
  // single-app desks are folded away too so Suites only shows multi-app desks.
  function suitesShown() {
    var minKids = prefs['hide-solo-suites'] ? 2 : 1;
    return deskCards.filter(function(d) { return kidsOf(d).length >= minKids; });
  }
  // a desk tile's root is /apps/shell/desks/<desk>/desk/data/<instance>, or
  // the desk root /apps/shell/desks/<desk> itself
  function suiteOf(t) {
    var m = /^\/apps\/shell\/desks\/([^/]+)(\/|$)/.exec(t.root || '');
    return m ? m[1] : null;
  }
  function buildSuite(d, kids) {
    var card = document.createElement('div');
    card.className = d.icon ? 'tile suite-card has-img' : 'tile suite-card';
    if (isLightColor(d.color)) card.classList.add('light-bg');
    var ico = document.createElement('div');
    ico.className = 'tile-icon';
    var bg = document.createElement('div');
    bg.className = 'tile-bg';
    bg.style.backgroundColor = d.color || '#333';
    ico.appendChild(bg);
    var init = document.createElement('span');
    init.className = 'tile-initial';
    init.setAttribute('aria-hidden', 'true');
    init.textContent = ((d.title || d.name || '?').trim().charAt(0) || '?').toUpperCase();
    ico.appendChild(init);
    if (d.icon) {
      var img = document.createElement('img');
      img.className = 'tile-img';
      img.draggable = false;
      img.src = d.icon;
      img.onload = function() { card.classList.add('loaded'); };
      img.onerror = function() {
        this.style.display = 'none';
        card.classList.remove('has-img');
        card.classList.add('loaded');
      };
      ico.appendChild(img);
    }
    card.appendChild(ico);
    var lbl = document.createElement('div');
    lbl.className = 'tile-label';
    var ttl = document.createElement('div');
    ttl.className = 'tile-title';
    ttl.textContent = d.title || d.name;
    lbl.appendChild(ttl);
    var desc = document.createElement('div');
    desc.className = 'tile-desc';
    desc.textContent = d.info || (kids.length ? kids.length + (kids.length === 1 ? ' app' : ' apps')
                                              : 'nothing running yet');
    lbl.appendChild(desc);
    card.appendChild(lbl);
    var acts = document.createElement('div');
    acts.className = 'tile-actions';
    var mg = document.createElement('button');
    mg.className = 'tile-edit';
    mg.textContent = 'view';
    mg.onclick = function(e) {
      e.preventDefault();
      e.stopPropagation();
      viewSuite(d, kids);
    };
    acts.appendChild(mg);
    card.appendChild(acts);
    card.onclick = function() {
      openSuite = (openSuite === d.name) ? null : d.name;
      // a different desk's apps start at the top, not wherever the last
      // desk's list happened to be scrolled to
      tilesDiv.scrollTop = 0;
      paintTiles();
    };
    return card;
  }
  function kidsOf(d) {
    return allTiles.filter(function(t) { return !t.hidden && suiteOf(t) === d.name; });
  }
  // suite cards are CACHED, like grid tiles: a rebuilt card re-creates its
  // <img>, and .tile.has-img:not(.loaded) hides a tile until the image
  // fires onload — so rebuilding the row on every click made the whole row
  // collapse and re-expand. Built once, reused, only the outline changes.
  var suiteEls = {};
  var stripScroll = 0;
  function suiteSig(d, kids) {
    return [d.title, d.info, d.color, d.icon, kids.length].join('\u0000');
  }
  function getSuiteEl(d, kids) {
    var c = suiteEls[d.name], sig = suiteSig(d, kids);
    if (c && c.sig === sig) return c.el;
    var el = buildSuite(d, kids);
    suiteEls[d.name] = { el: el, sig: sig };
    return el;
  }
  // nothing open: the desks are an ordinary grid of tiles, like any other
  // tab. Open one and they become a row along the top — same tiles, same
  // size, scrolled sideways — with its apps in the grid below. Clicking
  // the open one again closes it and the grid comes back.
  function paintSuites() {
    while (tilesDiv.firstChild) tilesDiv.removeChild(tilesDiv.firstChild);
    if (!suitesShown().length) {
      tilesDiv.appendChild(emptyNote(deskCards.length
        ? 'every desk here ships a single app \u2014 see Apps, or show them in Settings'
        : 'no desks installed'));
      return;
    }
    var shown = suitesShown();
    var open = shown.filter(function(d) { return d.name === openSuite; })[0];
    if (!open) {
      openSuite = null;
      shown.forEach(function(d) {
        var el = getSuiteEl(d, kidsOf(d));
        el.classList.remove('sel');
        tilesDiv.appendChild(el);
      });
      return;
    }
    var strip = document.createElement('div');
    strip.className = 'suite-strip';
    shown.forEach(function(d) {
      var card = getSuiteEl(d, kidsOf(d));
      card.classList.toggle('sel', d.name === open.name);
      strip.appendChild(card);
    });
    // the row keeps where it was scrolled to: switching suites must not
    // slide the desks out from under the pointer
    strip.onscroll = function() { stripScroll = strip.scrollLeft; };
    tilesTop.appendChild(strip);
    strip.scrollLeft = stripScroll;
    // say where you are: the grid below is one desk's apps, not the
    // launcher's, and nothing else on the page says so
    var line = document.createElement('div');
    line.className = 'suite-inside';
    var lbl = document.createElement('span');
    lbl.className = 'suite-inside-label';
    lbl.appendChild(document.createTextNode('inside '));
    var nm = document.createElement('b');
    nm.textContent = open.title || open.name;
    lbl.appendChild(nm);
    if (open.info) lbl.appendChild(document.createTextNode(' \u00b7 ' + open.info));
    line.appendChild(lbl);
    tilesTop.appendChild(line);
    var kids = kidsOf(open);
    if (!kids.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.textContent = (open.title || open.name) +
        ' has no running apps \u2014 check its permissions, or open the desk';
      tilesDiv.appendChild(e);
      return;
    }
    paintTileGroup(kids, 'More', true);
  }

  // clicking away closes the open suite: anywhere that is not a tile and
  // not the row itself, so the gaps and the page around the grid all work
  // and clicking an app in it still opens the app.
  document.addEventListener('click', function(e) {
    if (!openSuite || tileTab !== 'suite') return;
    if (!e.target.closest) return;
    if (e.target.closest('.tile, .suite-strip, .tiles-sep')) return;
    // an overlay sits on top of the grid rather than being part of it, so a
    // click inside one — the tile card, a dialog, the desks panel, a tile
    // menu — is not a click away from the open suite. That includes the
    // backdrop itself, which dismisses the overlay and nothing behind it.
    if (e.target.closest('#edit-backdrop, #get-backdrop, .dlg-back, .tile-menu')) return;
    openSuite = null;
    paintTiles();
  });

  // hidden tiles are kept entirely out of the home grid. A header "Hidden · N"
  // button switches the grid to a hidden-only view, where each tile's view
  // modal offers "unhide". The button hides itself when nothing is hidden.
  var showingHidden = false;
  var allTiles = [];
  // 'loading' until the first tiles.json lands, so an empty grid during the
  // fetch shows a spinner rather than claiming the tab is empty. A reload
  // with tiles already on screen stays 'ready': the old grid keeps showing
  // while the new data is in flight.
  var tilesState = 'loading';   // loading | ready | failed
  // what an empty grid shows, which depends on why it is empty
  function emptyNote(msg) {
    var d = document.createElement('div');
    d.className = 'empty';
    if (tilesState === 'loading') {
      d.className = 'empty spinning';
      d.appendChild(document.createElement('div')).className = 'spinner';
    } else if (tilesState === 'failed') {
      d.textContent = 'failed to load tiles';
    } else {
      d.textContent = msg;
    }
    return d;
  }
  // Which launcher section is showing: 'app' (primary apps), 'suite'
  // (non-empty multi-app desks), or 'utility' (Utilities: foundational
  // infrastructure and system utilities). Any tile whose kind is not
  // explicitly an infrastructure/utility kind lands in 'app' so primary
  // third-party apps never vanish into a junk drawer.
  var UTILITY_KINDS = {
    utility: true,
    infra: true,
    infrastructure: true,
    system: true
  };
  var tileTab = 'app';
  function kindOf(t) { return (t && t.kind) || 'app'; }
  function tabOf(t) {
    var k = String(kindOf(t)).toLowerCase();
    return UTILITY_KINDS[k] ? 'utility' : 'app';
  }
  function syncTabButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('#tile-tabs .ttab'), function(b) {
      b.classList.toggle('active', b.getAttribute('data-kind') === tileTab);
    });
  }
  function updateSuiteTab() {
    var btn = document.querySelector('#tile-tabs .ttab[data-kind="suite"]');
    var hasSuites = suitesShown().length > 0;
    if (btn) btn.style.display = hasSuites ? '' : 'none';
    if (!hasSuites && tileTab === 'suite') {
      openSuite = null;
      tileTab = 'app';
      syncTabButtons();
    }
  }
  function setTileTab(k) {
    if (k === 'suite' && !suitesShown().length) k = 'app';
    tileTab = k;
    syncTabButtons();
    paintTiles();
  }
  function toggleHiddenView() { showingHidden = !showingHidden; paintTiles(); }
  function updateHiddenBtn(n) {
    var b = document.getElementById('hidden-btn');
    if (!b) return;
    b.style.display = (n || showingHidden) ? '' : 'none';
    b.textContent = showingHidden ? '← Home' : ('Hidden · ' + n);
    b.classList.toggle('active', showingHidden);
  }
  // built tile DOM nodes are CACHED by name and reused across tab switches,
  // so an <img> loads once and never reloads when you flip tabs. A tile is
  // rebuilt only when its own content changes (sig mismatch) or a fresh
  // tiles.json arrives (cache cleared in renderTiles). Because a tab only
  // builds the nodes it actually shows, the first paint builds just the
  // active tab — the others build lazily on first visit, so the active tab
  // loads first with no work spent on tabs you never open.
  var tileEls = {};  // name -> { el, sig }
  var loadingTile = document.getElementById('loading-tile');
  function tileSig(t) {
    // the warning is part of what a tile shows, so granting an app has to
    // rebuild its tile even though nothing in tiles.json moved
    return [t.title, t.info, t.color, t.image, t.href, t.kind, t.root,
            !!(t.root && needsGrant[t.root])].join('');
  }
  function getTileEl(t) {
    var c = tileEls[t.name], sig = tileSig(t);
    if (c && c.sig === sig) return c.el;
    var el = buildTile(t);
    tileEls[t.name] = { el: el, sig: sig };
    return el;
  }
  function syncTileEl(el, pinned, reorderable) {
    el.classList.toggle('is-pinned', !!pinned);
    el.classList.toggle('reorderable', !!reorderable);
    el.draggable = !!reorderable;
    var pb = el.querySelector('.tile-pin-btn');
    if (pb) {
      pb.title = pinned ? 'Unpin' : 'Pin to top';
      pb.setAttribute('aria-label', pinned ? 'Unpin' : 'Pin to top');
      pb.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    }
    return el;
  }
  function makeSectionSep(label, section) {
    var sep = document.createElement('div');
    sep.className = 'tiles-sep';
    sep.dataset.section = section;
    sep.textContent = label;
    return sep;
  }
  function paintTileGroup(list, unpinnedLabel, reorderable) {
    if (!reorderable) {
      list.forEach(function(t) {
        tilesDiv.appendChild(syncTileEl(getTileEl(t), isTilePinned(t.name), false));
      });
      return;
    }
    var grouped = tileLayout.partitionAndOrder(list, getPinned(), getOrder());
    if (grouped.pinned.length) {
      tilesDiv.appendChild(makeSectionSep('Pinned', 'pinned'));
      grouped.pinned.forEach(function(t) {
        tilesDiv.appendChild(syncTileEl(getTileEl(t), true, true));
      });
      if (grouped.unpinned.length) {
        tilesDiv.appendChild(makeSectionSep(unpinnedLabel || 'All', 'unpinned'));
      }
    }
    grouped.unpinned.forEach(function(t) {
      tilesDiv.appendChild(syncTileEl(getTileEl(t), false, true));
    });
  }
  function tabSectionLabel(tab) {
    if (tab === 'utility') return 'Utilities';
    return 'Apps';
  }
  function currentGridTiles() {
    if (showingHidden) return [];
    if (tileTab === 'suite') {
      if (!openSuite) return [];
      var open = suitesShown().filter(function(d) { return d.name === openSuite; })[0];
      return open ? kidsOf(open) : [];
    }
    return allTiles.filter(function(t) {
      if (t.hidden) return false;
      return tabOf(t) === tileTab;
    });
  }
  function paintTiles() {
    closeTileMenu(false);
    while (tilesTop.firstChild) tilesTop.removeChild(tilesTop.firstChild);
    updateSuiteTab();
    tilesDiv.classList.toggle('hidden-view', showingHidden);
    var tabsEl = document.getElementById('tile-tabs');
    if (tileTab === 'suite' && !showingHidden && !cmdQuery) {
      if (tabsEl) tabsEl.style.display = '';
      paintSuites();
      updateHiddenBtn(allTiles.filter(function(t) { return t.hidden; }).length);
      paintUtilitiesDock();
      renderBento();
      return;
    }
    var visible = allTiles.filter(function(t) { return !t.hidden; });
    var hidden = allTiles.filter(function(t) { return t.hidden; });
    if (showingHidden && !hidden.length) showingHidden = false;
    tilesDiv.classList.toggle('hidden-view', showingHidden);
    // the hidden view shows every hidden tile regardless of section; active
    // search filters across all visible apps and utilities; normal view splits
    // into Apps and Utilities.
    var list = showingHidden
      ? hidden
      : (cmdQuery ? visible : visible.filter(function(t) { return tabOf(t) === tileTab; }));
    if (cmdQuery) list = list.filter(matchesCmd);
    // the tab bar is only meaningful in the normal view.
    if (tabsEl) tabsEl.style.display = showingHidden ? 'none' : '';
    if (tileTab === 'utility' && !showingHidden && !cmdQuery) {
      var banner = document.createElement('div');
      banner.className = 'section-banner';
      var blbl = document.createElement('span');
      blbl.className = 'section-banner-label';
      var bname = document.createElement('b');
      bname.textContent = 'Utilities';
      blbl.appendChild(bname);
      blbl.appendChild(document.createTextNode(' \u00b7 Infrastructure & system utilities'));
      banner.appendChild(blbl);
      tilesTop.appendChild(banner);
    }
    // detach current children WITHOUT destroying the cached nodes (innerHTML
    // '' would delete them and force an image reload next time).
    while (tilesDiv.firstChild) tilesDiv.removeChild(tilesDiv.firstChild);
    if (!list.length) {
      var msg = cmdQuery
        ? ('No matches for "' + cmdQuery + '"')
        : (showingHidden
          ? 'No hidden tiles'
          : (tileTab === 'utility' ? 'No utilities yet' : 'No apps yet'));
      tilesDiv.appendChild(emptyNote(msg));
    } else {
      paintTileGroup(list, tabSectionLabel(tileTab), !showingHidden && !cmdQuery);
      if (loadingTile && !showingHidden) tilesDiv.appendChild(loadingTile);
    }
    updateHiddenBtn(hidden.length);
    paintUtilitiesDock();
    renderBento();
  }

  // drag-and-drop reordering on the tile grid: desktop HTML5 drag events,
  // touch long-press fallback, and Alt+Arrow keyboard steps.
  var dragState = null;
  var dropIndicatorEl = null;
  var touchHoldTimer = null;
  var touchStartPos = null;
  function clearDropIndicator() {
    if (!dropIndicatorEl) return;
    dropIndicatorEl.classList.remove('drop-before', 'drop-after', 'drop-over');
    dropIndicatorEl = null;
  }
  function clearDragUI() {
    clearDropIndicator();
    tilesDiv.classList.remove('drag-active');
    Array.prototype.forEach.call(tilesDiv.querySelectorAll('.tile.dragging'), function(el) {
      el.classList.remove('dragging');
    });
    dragState = null;
    if (pendingWidgetRepaint) {
      pendingWidgetRepaint = false;
      paintTiles();
    }
  }
  // find the nearest reorderable tile when the pointer is over the grid gap
  // between tiles, so dropping in a 20px gutter still lands cleanly.
  function nearestTileAt(clientX, clientY) {
    var best = null, bestDist = 52;
    var nodes = tilesDiv.querySelectorAll('.tile.reorderable[data-tile]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.getBoundingClientRect) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      var dx = clientX < r.left ? (r.left - clientX) : (clientX > r.right ? (clientX - r.right) : 0);
      var dy = clientY < r.top ? (r.top - clientY) : (clientY > r.bottom ? (clientY - r.bottom) : 0);
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = el;
      }
    }
    return best;
  }
  function updateDropTarget(clientX, clientY, directTarget) {
    if (!dragState) return;
    var sep = directTarget && directTarget.closest ? directTarget.closest('.tiles-sep[data-section]') : null;
    if (sep && sep.parentNode === tilesDiv) {
      if (dropIndicatorEl !== sep) {
        clearDropIndicator();
        dropIndicatorEl = sep;
      }
      sep.classList.add('drop-over');
      dragState.section = sep.dataset.section;
      dragState.targetName = null;
      return;
    }
    var tile = directTarget && directTarget.closest ? directTarget.closest('.tile.reorderable[data-tile]') : null;
    if (!tile || tile.parentNode !== tilesDiv) {
      tile = nearestTileAt(clientX, clientY);
    }
    if (!tile || tile.dataset.tile === dragState.name) {
      clearDropIndicator();
      dragState.targetName = null;
      dragState.section = null;
      return;
    }
    var rect = tile.getBoundingClientRect ? tile.getBoundingClientRect() : { left: 0, width: 256 };
    var after = (clientX - rect.left) > (rect.width / 2);
    if (dropIndicatorEl !== tile) {
      clearDropIndicator();
      dropIndicatorEl = tile;
    }
    tile.classList.toggle('drop-before', !after);
    tile.classList.toggle('drop-after', after);
    dragState.targetName = tile.dataset.tile;
    dragState.after = after;
    dragState.section = null;
  }
  function commitDrop(st) {
    if (!st || !st.name) return;
    var visible = currentGridTiles();
    var res = null;
    if (st.section) {
      res = tileLayout.dropOnSection(st.name, st.section, visible, getPinned(), getOrder());
    } else if (st.targetName && st.targetName !== st.name) {
      res = tileLayout.reorderByDrop(st.name, st.targetName, st.after, visible, getPinned(), getOrder());
    }
    if (res && res.changed) {
      savePrefs({ pinned: res.pinned, order: res.order });
    }
  }
  tilesDiv.addEventListener('dragstart', function(e) {
    if (showingHidden) return;
    var target = e.target;
    if (target && target.closest && target.closest('.tile-actions, .tile-warn')) {
      e.preventDefault();
      return;
    }
    var tile = target && target.closest ? target.closest('.tile.reorderable[data-tile]') : null;
    if (!tile || tile.parentNode !== tilesDiv) return;
    dragState = { name: tile.dataset.tile, targetName: null, after: false, section: null };
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragState.name); } catch (_) {}
    }
    tilesDiv.classList.add('drag-active');
    var markDragging = function() {
      if (dragState && dragState.name === tile.dataset.tile) tile.classList.add('dragging');
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(markDragging);
    else markDragging();
  });
  tilesDiv.addEventListener('dragover', function(e) {
    if (!dragState) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    updateDropTarget(e.clientX, e.clientY, e.target);
  });
  tilesDiv.addEventListener('dragleave', function(e) {
    if (!dragState) return;
    if (e.relatedTarget && tilesDiv.contains(e.relatedTarget)) return;
    clearDropIndicator();
    dragState.targetName = null;
    dragState.section = null;
  });
  tilesDiv.addEventListener('drop', function(e) {
    if (!dragState) return;
    e.preventDefault();
    updateDropTarget(e.clientX, e.clientY, e.target);
    var st = dragState;
    suppressClickUntil = Date.now() + 250;
    clearDragUI();
    commitDrop(st);
  });
  tilesDiv.addEventListener('dragend', function() {
    if (dragState) suppressClickUntil = Date.now() + 250;
    clearDragUI();
  });

  // touch long-press reordering: a 350ms hold without scrolling picks up a
  // tile so normal vertical swipes still scroll the grid uninterrupted.
  function cancelTouchHold() {
    if (touchHoldTimer) { clearTimeout(touchHoldTimer); touchHoldTimer = null; }
    touchStartPos = null;
  }
  tilesDiv.addEventListener('touchstart', function(e) {
    if (showingHidden || !e.touches || e.touches.length !== 1) return;
    var target = e.target;
    if (target && target.closest && target.closest('.tile-actions, .tile-warn')) return;
    var tile = target && target.closest ? target.closest('.tile.reorderable[data-tile]') : null;
    if (!tile || tile.parentNode !== tilesDiv) return;
    var t0 = e.touches[0];
    touchStartPos = { x: t0.clientX, y: t0.clientY, name: tile.dataset.tile, el: tile };
    touchHoldTimer = setTimeout(function() {
      touchHoldTimer = null;
      if (!touchStartPos) return;
      dragState = { name: touchStartPos.name, targetName: null, after: false, section: null, touch: true };
      tilesDiv.classList.add('drag-active');
      touchStartPos.el.classList.add('dragging');
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (_) {}
    }, 350);
  }, { passive: true });
  tilesDiv.addEventListener('touchmove', function(e) {
    if (!e.touches || !e.touches.length) return;
    var t0 = e.touches[0];
    if (touchHoldTimer && touchStartPos) {
      if (Math.abs(t0.clientX - touchStartPos.x) > 8 || Math.abs(t0.clientY - touchStartPos.y) > 8) {
        cancelTouchHold();
      }
      return;
    }
    if (dragState && dragState.touch) {
      e.preventDefault();
      var under = document.elementFromPoint ? document.elementFromPoint(t0.clientX, t0.clientY) : null;
      updateDropTarget(t0.clientX, t0.clientY, under);
    }
  }, { passive: false });
  tilesDiv.addEventListener('touchend', function() {
    cancelTouchHold();
    if (!dragState || !dragState.touch) return;
    var st = dragState;
    suppressClickUntil = Date.now() + 250;
    clearDragUI();
    commitDrop(st);
  });
  tilesDiv.addEventListener('touchcancel', function() {
    cancelTouchHold();
    if (dragState && dragState.touch) clearDragUI();
  });

  // keyboard reordering: Alt+ArrowLeft / Alt+ArrowRight moves the focused
  // tile within its section (pinned or unpinned).
  tilesDiv.addEventListener('keydown', function(e) {
    if (showingHidden || !e.altKey) return;
    var delta = e.key === 'ArrowLeft' ? -1 : (e.key === 'ArrowRight' ? 1 : 0);
    if (!delta) return;
    var tile = e.target && e.target.closest ? e.target.closest('.tile.reorderable[data-tile]') : null;
    if (!tile || tile.parentNode !== tilesDiv) return;
    e.preventDefault();
    var name = tile.dataset.tile;
    var res = tileLayout.moveByStep(name, delta, currentGridTiles(), getPinned(), getOrder());
    if (!res.changed) return;
    savePrefs({ pinned: res.pinned, order: res.order });
    var moved = tileEls[name] && tileEls[name].el;
    if (moved) {
      var focusTarget = moved.querySelector('.tile-link') || moved.querySelector('.tile-pin-btn');
      if (focusTarget && focusTarget.focus) focusTarget.focus();
    }
  });
  // after the active tab has painted, build the remaining tiles in the
  // background, one per idle tick. Building a tile creates its <img> and
  // sets .src, which starts the download even though the node is not in
  // the grid yet — so by the time you switch tabs its image is already
  // loaded and the switch is instant. Idle-scheduled so it never competes
  // with the active tab's own paint.
  var idle = window.requestIdleCallback || function(f) { return setTimeout(f, 32); };
  function prewarmTiles() {
    var rest = allTiles.filter(function(t) { return !t.hidden && !tileEls[t.name]; });
    var i = 0;
    var step = function() {
      if (i >= rest.length) return;
      getTileEl(rest[i++]);   // builds the node + kicks off its image fetch
      idle(step);
    };
    idle(step);
  }
  function renderTiles(tiles) {
    tilesState = 'ready';
    tileData = {};
    tiles.forEach(function(t) { tileData[t.name] = t; });
    allTiles = tiles;
    tileEls = {};  // fresh data: drop cached nodes so edits/new tiles rebuild
    suiteEls = {};
    paintTiles();
    prewarmTiles();
    loadWidgets();
  }

  function loadTiles() {
    // a reload with tiles already up keeps showing them; only a cold load
    // has nothing to show and needs the spinner -- and it has to paint now,
    // because otherwise the first paint is the one that lands with the data
    // and the spinner never appears
    if (!allTiles.length) { tilesState = 'loading'; paintTiles(); }
    Promise.all([
      loadPrefs(),
      fetch('/grubbery/tiles/tiles.json').then(function(r) { return r.json(); }),
      // a failed read must not cost us the tiles: no warnings is the safe
      // way to be wrong here, since the grid still works without them
      unansweredAsks().catch(function() { return []; }),
      // the desks, for the Suites tab. Same rule: losing them costs the
      // suites view, not the grid
      fetch('/grubbery/tiles/desks/list').then(function(r) { return r.json(); })
        .catch(function() { return []; })
    ])
      .then(function(res) {
        needsGrant = {};
        (res[2] || []).forEach(function(a) { needsGrant[a.app] = true; });
        deskCards = (res[3] || []).filter(function(d) { return d.name !== 'grubbery.desk'; });
        renderTiles(res[1]);
      })
      .catch(function() {
        tilesState = allTiles.length ? 'ready' : 'failed';
        paintTiles();
      });
  }

  function isPinnedLink(t) {
    return !!(t && !t.root && t.source !== 'docket' && !t.own);
  }
  function isAppTile(t) {
    return !!(t && !isPinnedLink(t));
  }
  function canUninstallTile(t) {
    if (!t || !t.root || t.own || t.source === 'docket') return false;
    var r = String(t.root);
    if (/^\/apps\/shell\/desks\/[^/]+\/desk\/data\/[^/]+$/.test(r)) return true;
    if (/^\/apps\/shell\/desks\/[^/]+$/.test(r)) return true;
    if (/^\/apps\/[^/]+$/.test(r) && r !== '/apps/shell') return true;
    return false;
  }
  function hideActionLabel(t) {
    if (isAppTile(t)) return t.hidden ? 'Unhide app' : 'Hide app';
    return t.hidden ? 'Unhide tile' : 'Hide tile';
  }
  function uninstallConfirmInfo(t, tiles) {
    var label = t.title || t.name;
    var desk = suiteOf(t);
    if (desk) {
      var word = desk.replace(/\.desk$/, '');
      var shipped = (tiles || []).filter(function(x) {
        return suiteOf(x) === desk;
      }).map(function(x) { return x.title || x.name; });
      var msg = shipped.length > 1
        ? 'CAREFUL: "' + label + '" ships with the desk "' + word + '". Uninstalling removes the '
          + 'whole desk and every app it ships:\n\n  ' + shipped.join('\n  ')
          + '\n\nAll their data is permanently deleted. Type "' + word + '" to confirm:'
        : 'CAREFUL: this permanently uninstalls "' + label + '" (the whole desk "' + word
          + '") and deletes all its data. Type "' + word + '" to confirm:';
      return { word: word, msg: msg };
    }
    var word = String(t.root).replace(/^\/apps\//, '');
    var msg = 'CAREFUL: this permanently uninstalls "' + label + '" (' + t.root
      + ') and deletes all its data. Type "' + word + '" to confirm:';
    return { word: word, msg: msg };
  }
  function toggleHideTile(t) {
    if (!t || !t.name) return Promise.resolve();
    var nextHidden = !t.hidden;
    return fetch('/grubbery/tiles/visibility', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: t.name, hidden: nextHidden })
    }).then(function(r) {
      if (!r.ok) {
        return r.text().then(function(err) {
          dialog((nextHidden ? 'hide' : 'unhide') + ' failed (' + r.status + '): ' + (err || 'no reason given'), { notice: true });
        });
      }
      loadTiles();
    }).catch(function(e) {
      dialog((nextHidden ? 'hide' : 'unhide') + ' failed: ' + String((e && e.message) || e), { notice: true });
    });
  }
  // which section a tile sits in, and the label for moving it to the
  // other one. A docket app declares no kind of its own, so this is the
  // only way its tile reaches Utilities.
  function moveActionLabel(t) {
    return (t && t.kind === 'utility') ? 'Move to Apps' : 'Move to Utilities';
  }
  function moveTileKind(t) {
    if (!t || !t.name) return Promise.resolve();
    var nextKind = (t.kind === 'utility') ? 'app' : 'utility';
    return fetch('/grubbery/tiles/kind', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: t.name, kind: nextKind })
    }).then(function(r) {
      if (!r.ok) {
        return r.text().then(function(err) {
          dialog('move failed (' + r.status + '): ' + (err || 'no reason given'), { notice: true });
        });
      }
      loadTiles();
    }).catch(function(e) {
      dialog('move failed: ' + String((e && e.message) || e), { notice: true });
    });
  }
  function uninstallTile(t) {
    if (!canUninstallTile(t)) return Promise.resolve();
    var info = uninstallConfirmInfo(t, allTiles);
    return dialog(info.msg, { input: true, ok: 'Uninstall', danger: true }).then(function(typed) {
      if (typed == null) return;
      var entered = typed.trim();
      if (entered !== info.word) {
        if (entered) {
          return dialog('Uninstall cancelled: expected "' + info.word + '".', { notice: true });
        }
        return;
      }
      return fetch('/grubbery/tiles/uninstall', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ root: t.root })
      }).then(function(r) {
        if (!r.ok) {
          return r.text().then(function(err) {
            dialog('uninstall failed (' + r.status + '): ' + (err || 'no reason given'), { notice: true });
          });
        }
        setTimeout(loadTiles, 800);
      }).catch(function(e) {
        dialog('uninstall failed: ' + String((e && e.message) || e), { notice: true });
      });
    });
  }
  function editTile(name) {
    var t = tileData[name];
    if (!t || !isPinnedLink(t)) return;
    isNew = false;
    editName = name;
    var content = {};
    FIELDS.forEach(function(k) { content[k] = t[k] || ''; });
    content.kind = tabOf(t);  // carry the section into the editor
    openPin('Edit ' + (t.title || name), content);
  }

  // One floating settings/context menu shared by all tiles. Mounted on
  // document.body (position: fixed) so .tile's overflow: hidden and #tiles'
  // scroll edge never clip it, even on narrow mobile screens.
  var tileMenuEl = null;
  var tileMenuState = null;  // { name, tileEl, triggerEl }

  function tileMenuItems(t) {
    var items = [
      { action: 'details', label: 'View details' }
    ];
    if (isPinnedLink(t)) {
      items.push({ action: 'edit', label: 'Edit' });
    }
    items.push({ action: 'move', label: moveActionLabel(t) });
    items.push({ action: 'hide', label: hideActionLabel(t) });
    if (canUninstallTile(t)) {
      items.push({ sep: true });
      items.push({ action: 'uninstall', label: 'Uninstall app', danger: true });
    } else if (isPinnedLink(t)) {
      items.push({ sep: true });
      items.push({ action: 'delete', label: 'Delete tile', danger: true });
    }
    return items;
  }

  function closeTileMenu(restoreFocus) {
    if (tileMenuEl) {
      tileMenuEl.remove();
      tileMenuEl = null;
    }
    if (tileMenuState) {
      if (tileMenuState.tileEl) tileMenuState.tileEl.classList.remove('menu-open');
      if (tileMenuState.triggerEl) {
        tileMenuState.triggerEl.setAttribute('aria-expanded', 'false');
        if (restoreFocus && tileMenuState.triggerEl.focus) tileMenuState.triggerEl.focus();
      }
      tileMenuState = null;
    }
  }

  function runTileMenuAction(action, tileEl, name) {
    var t = tileData[name];
    closeTileMenu(false);
    if (!t) return;
    if (action === 'details') viewTile(tileEl, name);
    else if (action === 'edit') editTile(name);
    else if (action === 'move') moveTileKind(t);
    else if (action === 'hide') toggleHideTile(t);
    else if (action === 'uninstall') uninstallTile(t);
    else if (action === 'delete') deleteTile(name);
  }

  function openTileMenu(tileEl, triggerEl, name, coords) {
    var t = tileData[name];
    if (!t) return;
    // clicking the same tile's trigger button while open toggles it closed
    if (!coords && tileMenuState && tileMenuState.name === name) {
      closeTileMenu(false);
      return;
    }
    closeTileMenu(false);
    var menu = document.createElement('div');
    menu.id = 'tile-menu';
    menu.className = 'tile-menu';
    menu.setAttribute('role', 'menu');
    menu.dataset.tile = name;
    tileMenuItems(t).forEach(function(item) {
      if (item.sep) {
        var sep = document.createElement('div');
        sep.className = 'tile-menu-sep';
        sep.setAttribute('role', 'separator');
        menu.appendChild(sep);
        return;
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile-menu-item' + (item.danger ? ' danger' : '');
      b.setAttribute('role', 'menuitem');
      b.dataset.action = item.action;
      b.textContent = item.label;
      b.onclick = function(e) {
        e.preventDefault();
        e.stopPropagation();
        runTileMenuAction(item.action, tileEl, name);
      };
      menu.appendChild(b);
    });
    menu.onkeydown = function(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeTileMenu(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var btns = Array.prototype.slice.call(menu.querySelectorAll('.tile-menu-item'));
        if (!btns.length) return;
        var idx = btns.indexOf(document.activeElement);
        var next = e.key === 'ArrowDown'
          ? (idx + 1) % btns.length
          : (idx <= 0 ? btns.length - 1 : idx - 1);
        btns[next].focus();
      }
    };
    document.body.appendChild(menu);
    var mw = menu.offsetWidth || 168;
    var mh = menu.offsetHeight || 120;
    var vw = window.innerWidth || 1024;
    var vh = window.innerHeight || 768;
    var pad = 8;
    var left, top;
    if (coords) {
      left = coords.x;
      top = coords.y;
    } else if (triggerEl && triggerEl.getBoundingClientRect) {
      var rect = triggerEl.getBoundingClientRect();
      left = rect.right - mw;
      top = rect.bottom + 6;
      if (top + mh + pad > vh && rect.top - mh - 6 >= pad) {
        top = rect.top - mh - 6;
      }
    } else {
      left = pad;
      top = pad;
    }
    if (left + mw + pad > vw) left = vw - mw - pad;
    if (left < pad) left = pad;
    if (top + mh + pad > vh) top = vh - mh - pad;
    if (top < pad) top = pad;
    menu.style.left = Math.round(left) + 'px';
    menu.style.top = Math.round(top) + 'px';
    tileMenuEl = menu;
    tileMenuState = { name: name, tileEl: tileEl, triggerEl: triggerEl };
    if (tileEl) tileEl.classList.add('menu-open');
    if (triggerEl) triggerEl.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('.tile-menu-item');
    if (first && first.focus) first.focus();
  }

  document.addEventListener('click', function(e) {
    if (!tileMenuEl) return;
    if (e.target && e.target.closest && e.target.closest('.tile-menu, .tile-menu-btn')) return;
    closeTileMenu(false);
  });
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && tileMenuEl) closeTileMenu(true);
  });
  if (tilesDiv) {
    tilesDiv.addEventListener('scroll', function() { if (tileMenuEl) closeTileMenu(false); });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', function() { if (tileMenuEl) closeTileMenu(false); });
  }

  // the modal has three faces: a read-only card ('view'), a fields form
  // ('form') and a raw JSON editor ('json'). The two editors show the same
  // tile; switching between them carries the current values across.
  var FIELDS = ['title', 'href', 'info', 'color', 'image'];
  var mode = 'view';
  function show(id, on) { document.getElementById(id).style.display = on ? '' : 'none'; }
  // the card modal shows one tile; a pinned link also offers edit, which
  // opens the Manage Desks panel on its pin screen
  function modalMode(m, t) {
    // only a pure pinned link is editable here. A grubbery desk app owns
    // its tile, and a docket app's fields come from its desk.docket-0.
    show('edit-edit', isPinnedLink(t));
  }
  // the pin screen's two faces: the fields form or the raw json
  function pinMode(m) {
    mode = m;
    show('edit-form', m === 'form');
    show('edit-json', m === 'json');
    document.getElementById('edit-raw').textContent = m === 'json' ? 'fields' : 'raw json';
  }
  // the pin screen, inside the Manage Desks panel, behind a back button
  function openPin(title, t) {
    editBack.classList.remove('open');
    var panel = document.getElementById('get-panel');
    if (!document.getElementById('get-backdrop').classList.contains('open')) openAdd('mine');
    panel.classList.remove('inst');
    panel.classList.add('pin');
    document.getElementById('get-title').textContent = title;
    openEditor(t);
    document.getElementById('f-title').focus();
  }
  function formFill(t) {
    FIELDS.forEach(function(k) { document.getElementById('f-' + k).value = t[k] || ''; });
    document.getElementById('f-kind').value = tabOf(t);
    pickFromHex();
  }
  function formRead() {
    var t = {};
    FIELDS.forEach(function(k) { t[k] = document.getElementById('f-' + k).value.trim(); });
    t.kind = document.getElementById('f-kind').value;
    return t;
  }
  // the colour chip and the hex box are one value
  function pickFromHex() {
    var hex = document.getElementById('f-color').value.trim();
    if (/^#[0-9a-f]{6}$/i.test(hex)) document.getElementById('f-color-pick').value = hex;
  }
  document.getElementById('f-color').oninput = pickFromHex;
  document.getElementById('f-color-pick').oninput = function() {
    document.getElementById('f-color').value = this.value;
  };
  // the editor's current content, whichever face is up. null = invalid JSON.
  function editorRead() {
    if (mode === 'form') return formRead();
    try { return JSON.parse(editJson.value); } catch(e) { return null; }
  }
  function openEditor(t) {
    editStatus.textContent = '';
    formFill(t);
    editJson.value = JSON.stringify(t, null, 2);
    pinMode('form');
  }
  document.getElementById('edit-raw').onclick = function() {
    if (mode === 'form') {
      editJson.value = JSON.stringify(formRead(), null, 2);
      pinMode('json');
      return;
    }
    var t = editorRead();
    if (!t) {
      editStatus.textContent = 'Invalid JSON';
      editStatus.style.color = '#f87171';
      return;
    }
    editStatus.textContent = '';
    formFill(t);
    pinMode('form');
  };

  function addTile() {
    isNew = true;
    editName = 'tile-' + Date.now().toString(36);
    openPin('Pin a link', { title: '', href: '', info: '', color: '#333333', image: '', kind: 'app' });
  }

  function sectionLabel(t) {
    if (tabOf(t) === 'utility') return 'Utilities';
    var k = String(kindOf(t)).toLowerCase();
    if (k === 'experiment') return 'Apps (Experiment)';
    return 'Apps';
  }

  // the read-only card: a preview of the tile as it sits on the grid, then
  // its fields as labelled rows. Empty fields are left out.
  function fillCard(t) {
    var pv = document.getElementById('edit-preview');
    pv.style.backgroundColor = t.color || '#333';
    pv.classList.toggle('light-bg', !t.image && isLightColor(t.color));
    var old = pv.querySelector('img');
    if (old) old.remove();
    if (t.image) {
      var im = document.createElement('img');
      im.src = t.image;
      im.onerror = function() {
        this.remove();
        pv.classList.toggle('light-bg', isLightColor(t.color));
      };
      pv.insertBefore(im, pv.firstChild);
    }
    document.getElementById('edit-preview-title').textContent = t.title || '';
    var dl = document.getElementById('edit-fields');
    dl.innerHTML = '';
    function row(label, node) {
      var dt = document.createElement('dt');
      dt.textContent = label;
      var dd = document.createElement('dd');
      dd.appendChild(node);
      dl.appendChild(dt);
      dl.appendChild(dd);
    }
    function text(s) { return document.createTextNode(s); }
    function mono(s) {
      var c = document.createElement('code');
      c.textContent = s;
      return c;
    }
    if (t.info) row('About', text(t.info));
    if (t.href && safeUrl(t.href)) {
      var a = document.createElement('a');
      a.href = t.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = t.href;
      row('Opens', a);
    }
    row('Section', text(sectionLabel(t)));
    // where the tile comes from
    if (t.source === 'docket') {
      row('Source', text('Urbit app'));
    } else if (t.source === 'grubbery' || t.own) {
      row('Source', text('Built-in'));
    } else if (t.root) {
      row('Source', text('Installed app'));
      row('App', mono(t.root));
    } else {
      row('Source', text('Pinned link'));
    }
    if (t.color) {
      var sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.backgroundColor = t.color;
      var wrap = document.createElement('span');
      wrap.appendChild(sw);
      wrap.appendChild(mono(t.color));
      row('Color', wrap);
    }
    // an app's icon is served by the shell itself; only a pinned link's
    // image is something you chose
    if (t.image && t.image.indexOf('/grubbery/tiles/icon/') !== 0) row('Image', mono(t.image));
    if (isTilePinned(t.name)) row('Pinned', text('pinned to top of grid'));
    if (t.hidden) row('Shown', text('hidden from the home grid'));
  }

  // the same modal a tile uses, filled from a desk. A desk is not a tile:
  // nothing here is editable, hideable or deletable, so the header
  // buttons stay down and the desk itself is reached from a row.
  function viewSuite(d, kids) {
    closeTileMenu(false);
    editTitle.textContent = d.title || d.name;
    editStatus.textContent = '';
    show('edit-edit', false);
    show('edit-uninstall', false);
    show('edit-pin', false);
    show('edit-hide', false);
    var pv = document.getElementById('edit-preview');
    pv.style.backgroundColor = d.color || '#333';
    var old = pv.querySelector('img');
    if (old) old.remove();
    if (d.icon) {
      var im = document.createElement('img');
      im.src = d.icon;
      im.onerror = function() { this.remove(); };
      pv.insertBefore(im, pv.firstChild);
    }
    document.getElementById('edit-preview-title').textContent = d.title || d.name;
    var dl = document.getElementById('edit-fields');
    dl.innerHTML = '';
    function row(label, node) {
      var dt = document.createElement('dt');
      dt.textContent = label;
      var dd = document.createElement('dd');
      dd.appendChild(node);
      dl.appendChild(dt);
      dl.appendChild(dd);
    }
    if (d.info) row('About', document.createTextNode(d.info));
    row('Kind', document.createTextNode('Suite'));
    var dcode = document.createElement('code');
    dcode.textContent = d.name;
    row('Desk', dcode);
    row('Apps', document.createTextNode(kids.length
      ? kids.length + (kids.length === 1 ? ' app' : ' apps') + ' \u2014 ' +
        kids.map(function(t) { return t.title || t.name; }).join(', ')
      : 'nothing running yet'));
    if (d.url && safeUrl(d.url)) {
      var a = document.createElement('a');
      a.href = d.url;
      a.textContent = 'open the desk';
      row('Opens', a);
    }
    editBack.classList.add('open');
  }

  function viewTile(el, name) {
    closeTileMenu(false);
    var t = tileData[name];
    if (!t) return;
    // header shows the human name; the identity key (<slug>.json,
    // synthetic for app-derived tiles) stays out of sight
    var disp = name.slice(-5) === '.json' ? name.slice(0, -5) : name;
    editTitle.textContent = t.title || disp;
    editStatus.textContent = '';
    modalMode('view', t);
    fillCard(t);
    // a pinned link is yours to change; an app's tile comes from its desk
    document.getElementById('edit-edit').onclick = function() { editTile(name); };
    // an installed grubbery app can be uninstalled from here; a pure pinned
    // link can be deleted; built-in shell tiles and classic docket apps cannot.
    var un = document.getElementById('edit-uninstall');
    if (canUninstallTile(t)) {
      un.style.display = '';
      un.textContent = 'Uninstall app';
      un.onclick = function() {
        editBack.classList.remove('open');
        uninstallTile(t);
      };
    } else if (isPinnedLink(t)) {
      un.style.display = '';
      un.textContent = 'Delete tile';
      un.onclick = function() {
        editBack.classList.remove('open');
        deleteTile(name);
      };
    } else {
      un.style.display = 'none';
      un.onclick = null;
    }
    // pin / unpin this tile to the top of the home grid (stored ship-side
    // in launcher.json — any visible tile can be toggled)
    var pb = document.getElementById('edit-pin');
    if (pb) {
      show('edit-pin', !t.hidden);
      pb.textContent = isTilePinned(name) ? 'unpin' : 'pin';
      pb.onclick = function() {
        editBack.classList.remove('open');
        togglePinTile(name);
      };
    }
    // hide / unhide this tile from the home grid (a user preference, stored
    // ship-side in hidden-tiles.json — any tile can be toggled)
    var hb = document.getElementById('edit-hide');
    // a suite's card puts this down; a tile's always offers it
    show('edit-hide', true);
    hb.textContent = hideActionLabel(t);
    hb.onclick = function() {
      editBack.classList.remove('open');
      toggleHideTile(t);
    };
    // move this tile between Apps and Utilities (the same preference the
    // tile menu sets, stored ship-side in tile-kinds.json)
    var mb = document.getElementById('edit-move');
    show('edit-move', true);
    mb.textContent = moveActionLabel(t);
    mb.onclick = function() {
      editBack.classList.remove('open');
      moveTileKind(t);
    };
    editBack.classList.add('open');
  }

  // An in-page stand-in for window.prompt, confirm and alert. Embedded web
  // views (an app's WebView) often leave those unimplemented: prompt()
  // comes back null and confirm() false without showing anything, so
  // every remove here silently did nothing. Resolves with the typed text
  // (null on cancel) when opts.input, otherwise true or false; a notice
  // (opts.notice) has one button and resolves true.
  function dialog(msg, opts) {
    opts = opts || {};
    return new Promise(function(resolve) {
      var back = document.createElement('div');
      back.className = 'dlg-back';
      var box = document.createElement('div');
      box.className = 'dlg';
      var text = document.createElement('div');
      text.className = 'dlg-msg';
      text.textContent = msg;
      box.appendChild(text);
      var inp = null;
      if (opts.input) {
        inp = document.createElement('input');
        inp.className = 'dlg-in';
        inp.type = 'text';
        inp.autocomplete = 'off';
        inp.setAttribute('autocapitalize', 'off');
        box.appendChild(inp);
      }
      var cancelled = opts.notice ? true : (inp ? null : false);
      function done(v) { back.remove(); resolve(v); }
      var row = document.createElement('div');
      row.className = 'dlg-row';
      if (!opts.notice) {
        var no = document.createElement('button');
        no.className = 'dlg-btn';
        no.textContent = 'Cancel';
        no.onclick = function() { done(cancelled); };
        row.appendChild(no);
      }
      var ok = document.createElement('button');
      ok.className = 'dlg-btn ' + (opts.danger ? 'dlg-danger' : 'dlg-ok');
      ok.textContent = opts.ok || 'OK';
      ok.onclick = function() { done(inp ? inp.value : true); };
      row.appendChild(ok);
      box.appendChild(row);
      back.appendChild(box);
      back.onclick = function(e) { if (e.target === back) done(cancelled); };
      box.onkeydown = function(e) {
        if (e.key === 'Enter') ok.click();
        if (e.key === 'Escape') done(cancelled);
      };
      document.body.appendChild(back);
      (inp || ok).focus();
    });
  }

  function deleteTile(name) {
    var el = document.querySelector('[data-tile="' + name + '"]');
    var title = el ? (el.querySelector('.tile-title') || {}).textContent || name : name;
    dialog('Delete ' + title + '?', { ok: 'Delete', danger: true }).then(function(yes) {
      if (!yes) return;
      var p = getPinned(), o = getOrder();
      var nextP = p.filter(function(n) { return n !== name; });
      var nextO = o.filter(function(n) { return n !== name; });
      if (!tileLayout.sameList(nextP, p) || !tileLayout.sameList(nextO, o)) {
        savePrefs({ pinned: nextP, order: nextO });
      }
      fetch(API + '/cull/' + BALL + '/tiles/' + name + '/tile.json', {method: 'DELETE'})
        .then(function() { loadTiles(); });
    });
  }

  document.getElementById('edit-close').onclick = function() {
    editBack.classList.remove('open');
  };

  editBack.onclick = function(e) {
    if (e.target === editBack) editBack.classList.remove('open');
  };

  document.getElementById('edit-save').onclick = async function() {
    var parsed = editorRead();
    if (!parsed) {
      editStatus.textContent = 'Invalid JSON';
      editStatus.style.color = '#f87171';
      return;
    }
    if (!parsed.title) {
      editStatus.textContent = 'A title is needed';
      editStatus.style.color = '#f87171';
      return;
    }
    var force = isNew ? '' : '&force=1';
    var r = await fetch(API + '/make/' + BALL + '/tiles/' + editName + '/tile.json?blot=/json' + force, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(parsed)
    });
    if (r.ok) {
      editStatus.textContent = 'Saved';
      editStatus.style.color = '#4ade80';
      setTimeout(function() { instBack(); loadTiles(); }, 400);
    } else {
      editStatus.textContent = 'Save failed';
      editStatus.style.color = '#f87171';
    }
  };


  function activeFocusEl() {
    if (typeof document === 'undefined') return null;
    var el = document.activeElement || null;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }
  function hasTopOverlayOpen() {
    var ids = ['profile-backdrop', 'me-backdrop', 'bell-backdrop', 'get-backdrop', 'notice-backdrop', 'view-backdrop', 'link-backdrop'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && el.classList && el.classList.contains('open')) return true;
    }
    return false;
  }

  // -- Shell AI Assistant (full-page streaming AI chat powered by Armillary) --
  var helperUtil = (function() {
    var trinity = (typeof window !== 'undefined' && window.grubberyTrinity) || null;
    var LOW_BALANCE_MICRO = (trinity && typeof trinity.LOW_BALANCE_MICRO === 'number')
      ? trinity.LOW_BALANCE_MICRO
      : 1000000;
    var SAFE_TOPUP_ENDPOINT_RE = /^\/apps\/[a-z0-9-]+\/api\/checkout$/;
    function stripQuestionPrefix(raw) {
      var s = String(raw || '').trim();
      if (s.charAt(0) === '?') s = s.slice(1).trim();
      return s;
    }
    function isExplicitQuestion(raw) {
      var s = String(raw || '').trim();
      return s.charAt(0) === '?' && stripQuestionPrefix(s).length > 0;
    }
    function cleanAssistantName(raw) {
      if (trinity && typeof trinity.cleanAssistantName === 'function') {
        return trinity.cleanAssistantName(raw);
      }
      var s = String(raw == null ? '' : raw)
        .replace(/[\u0000-\u001f[\]()``{}]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!s) return 'Assistant';
      var chars = Array.from(s);
      return chars.length > 32 ? chars.slice(0, 32).join('').trim() || 'Assistant' : s;
    }
    function assistantTitle(name) {
      if (trinity && typeof trinity.assistantTitle === 'function') {
        return trinity.assistantTitle(name);
      }
      var n = cleanAssistantName(name);
      return n.toLowerCase() === 'assistant' ? 'Ask AI' : ('Ask ' + n);
    }
    function formatMicroUsd(micro, free) {
      if (trinity && typeof trinity.formatMicroUsd === 'function') {
        return trinity.formatMicroUsd(micro, free);
      }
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
      if (!st) return 'empty';
      if (st.free) return 'free';
      var n = Number(st.balance_micro);
      if (!isFinite(n) || n <= 0) return 'empty';
      if (st.low_balance || n < LOW_BALANCE_MICRO) return 'low';
      return 'ok';
    }
    function formatTokenCount(total, estimated) {
      var n = Math.max(0, Math.round(Number(total) || 0));
      var pre = (estimated && n > 0) ? '~' : '';
      if (n >= 1000000) return pre + (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M tok';
      if (n >= 1000) return pre + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k tok';
      return pre + n + ' tok';
    }
    function estimateTokens(text) {
      var s = String(text || '');
      if (!s) return 0;
      return Math.max(1, Math.ceil(s.length / 4));
    }
    function parseSseFrames(buffer, chunk) {
      if (trinity && typeof trinity.parseSseFrames === 'function') {
        return trinity.parseSseFrames(buffer, chunk);
      }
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
          if (ln.slice(0, 6) === 'event:') {
            evName = ln.slice(6).trim() || 'message';
          } else if (ln.slice(0, 5) === 'data:') {
            var val = ln.slice(5);
            if (val.charAt(0) === ' ') val = val.slice(1);
            dataLines.push(val);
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
    function safeTopupEndpoint(ep) {
      if (trinity && typeof trinity.safeTopupEndpoint === 'function') {
        return trinity.safeTopupEndpoint(ep);
      }
      return (typeof ep === 'string' && SAFE_TOPUP_ENDPOINT_RE.test(ep))
        ? ep
        : '/apps/armillary/api/checkout';
    }
    function safeCheckoutUrl(u) {
      if (trinity && typeof trinity.safeCheckoutUrl === 'function') {
        return trinity.safeCheckoutUrl(u);
      }
      var s = String(u || '').trim();
      if (!s || /[\u0000-\u0020]/.test(s)) return '';
      if (/^https:\/\//i.test(s)) return s;
      if (/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(s)) return s;
      return '';
    }
    function escHtml(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
    function safeLinkUrl(u) {
      var s = String(u || '').replace(/[\u0000-\u0020]/g, '');
      if (!s || s.slice(0, 2) === '//') return false;
      return safeUrl(s);
    }
    function renderInline(raw) {
      var codeSlots = [];
      var withCodes = String(raw || '').replace(/`([^`\n]+)`/g, function(_, code) {
        var idx = codeSlots.length;
        codeSlots.push('<code>' + escHtml(code) + '</code>');
        return '\u0000C' + idx + '\u0000';
      });
      var linkSlots = [];
      var withLinks = withCodes.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(_, label, href) {
        var idx = linkSlots.length;
        if (safeLinkUrl(href)) {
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
      out = out.replace(/(^|[^\*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      out = out.replace(/\u0000L(\d+)\u0000/g, function(_, i) { return linkSlots[+i] || ''; });
      out = out.replace(/\u0000C(\d+)\u0000/g, function(_, i) { return codeSlots[+i] || ''; });
      return out;
    }
    function renderBlocks(chunk) {
      var lines = String(chunk || '').replace(/\r\n/g, '\n').split('\n');
      var html = [];
      var i = 0;
      while (i < lines.length) {
        var line = lines[i];
        if (!line.trim()) { i++; continue; }
        var hm = /^(#{1,4})\s+(.+)$/.exec(line);
        if (hm) {
          var tag = hm[1].length <= 2 ? 'h3' : 'h4';
          html.push('<' + tag + '>' + renderInline(hm[2].trim()) + '</' + tag + '>');
          i++;
          continue;
        }
        if (/^\s*[-*]\s+/.test(line)) {
          var ul = [];
          while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
            ul.push('<li>' + renderInline(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
            i++;
          }
          html.push('<ul>' + ul.join('') + '</ul>');
          continue;
        }
        if (/^\s*\d+\.\s+/.test(line)) {
          var ol = [];
          while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
            ol.push('<li>' + renderInline(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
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
          para.push(renderInline(lines[i].trim()));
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
          out.push(renderBlocks(parts[i]));
        }
      }
      return out.join('');
    }
    function parseDollarsToMicro(text) {
      var n = parseFloat(String(text == null ? '' : text).replace(/[$,\s]/g, ''));
      if (!isFinite(n) || n <= 0) return null;
      var m = Math.round(n * 1000000);
      return m > 0 ? m : null;
    }
    function webUrl(u) {
      return /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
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
    return {
      LOW_BALANCE_MICRO: LOW_BALANCE_MICRO,
      stripQuestionPrefix: stripQuestionPrefix,
      isExplicitQuestion: isExplicitQuestion,
      cleanAssistantName: cleanAssistantName,
      assistantTitle: assistantTitle,
      formatMicroUsd: formatMicroUsd,
      balanceTone: balanceTone,
      formatTokenCount: formatTokenCount,
      estimateTokens: estimateTokens,
      parseSseFrames: parseSseFrames,
      safeTopupEndpoint: safeTopupEndpoint,
      safeCheckoutUrl: safeCheckoutUrl,
      safeLinkUrl: safeLinkUrl,
      renderMarkdown: renderMarkdown,
      parseDollarsToMicro: parseDollarsToMicro,
      webUrl: webUrl,
      extractTopupPlans: extractTopupPlans,
      buildPriorHistory: buildPriorHistory
    };
  })();

  var helperStatus = {
    ready: false, configured: false, funded: false, free: false, low_balance: false,
    balance_micro: 0, balance_text: '', mode: 'none', vendor: '', model: '',
    assistant_name: 'Assistant', topup_endpoint: '/apps/armillary/api/checkout'
  };
  var helperServerDefaultName = 'Assistant';
  var helperStatusLoaded = false;
  var helperTurns = [];
  var helperBusy = false;
  var helperReqSeq = 0;
  var helperAbort = null;
  var helperStreamReader = null;
  var helperPaintRaf = null;
  var helperLastModel = '';
  var helperSessionUsage = { prompt: 0, completion: 0, total: 0, estimated: false, turns: 0 };
  var helperStreamingEl = null;
  var helperOpenerEl = null;
  var helperTopupOpen = false;
  var helperTopupRail = 'stripe';
  var helperTopupBusy = false;
  var helperTopupPlans = null;
  var helperTopupSeq = 0;
  var helperTopupTick = null;
  var helperTopupPoll = null;
  var helperPayWatchTimer = null;
  var HELPER_TOPUP_PRESETS = [5000000, 10000000, 25000000];
  var ASK_SPARKLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>';
  var ASK_STARTERS = [
    {
      title: 'How do I find and add friends?',
      sub: 'Share your @p, add Contacts, and organize Usergroups',
      prompt: 'How do I find friends, add them to Contacts, and connect on my Groundwire ship?'
    },
    {
      title: 'Troubleshoot my apps and permissions',
      sub: 'Inspect pending permission requests and suspended apps',
      prompt: 'Are any of my apps waiting for permissions, suspended, or needing attention right now?'
    },
    {
      title: 'How do I install or publish apps?',
      sub: 'Install from peers, your Forge, or recommended desks',
      prompt: 'How do I install new apps on my ship and publish my own desks to friends?'
    },
    {
      title: 'How does my ship work?',
      sub: 'Explore the shell, Armillary credits, and system utilities',
      prompt: 'Give me a quick tour of my ship, installed utilities, and how Armillary AI credits work.'
    }
  ];

  function getAssistantName() {
    var fromPrefs = prefs && typeof prefs['assistant-name'] === 'string' && prefs['assistant-name'].trim();
    var fromStatus = helperStatus && typeof helperStatus.assistant_name === 'string' && helperStatus.assistant_name.trim();
    return helperUtil.cleanAssistantName(fromPrefs || fromStatus || 'Assistant');
  }

  function getAssistantTitle() {
    return helperUtil.assistantTitle(getAssistantName());
  }

  function syncAssistantNameUI() {
    var name = getAssistantName();
    var title = getAssistantTitle();
    var msgTarget = name.toLowerCase() === 'assistant' ? 'AI' : name;
    var ttlEl = document.getElementById('helper-title');
    if (ttlEl) ttlEl.textContent = title;
    var view = document.getElementById('ask-view');
    if (view) view.setAttribute('aria-label', title);
    var fInp = document.getElementById('helper-followup');
    if (fInp) {
      fInp.placeholder = 'Message ' + msgTarget + ' about your ship, friends, or apps\u2026';
      fInp.setAttribute('aria-label', 'Message ' + msgTarget);
    }
    var nameInp = document.getElementById('pref-assistant-name');
    if (nameInp && document.activeElement !== nameInp) nameInp.value = name;
    syncCmdBarHelperUI();
    if (cmdQuery) renderCmdResults();
    if (helperModalOpen() && !helperTurns.length) renderHelperBody();
    if (typeof syncTrinityBar === 'function') syncTrinityBar();
  }

  function saveAssistantName(e) {
    if (e && e.preventDefault) e.preventDefault();
    var inp = document.getElementById('pref-assistant-name');
    if (!inp) return;
    if (!prefs || typeof prefs !== 'object') prefs = {};
    var raw = String(inp.value || '').trim();
    if (!raw) {
      prefs['assistant-name'] = '';
      helperStatus.assistant_name = helperServerDefaultName || 'Assistant';
      inp.value = getAssistantName();
      savePrefs({ 'assistant-name': '' });
      syncAssistantNameUI();
      return;
    }
    var clean = helperUtil.cleanAssistantName(raw);
    inp.value = clean;
    prefs['assistant-name'] = clean;
    helperStatus.assistant_name = clean;
    savePrefs({ 'assistant-name': clean });
    syncAssistantNameUI();
  }

  function helperTabStyle() {
    var dark = typeof document !== 'undefined' && document.documentElement &&
      document.documentElement.getAttribute('data-theme') === 'dark';
    var fg = dark ? '#f0f2f7' : '#14161c';
    var bg = dark ? '#0f1116' : '#f5f4f0';
    var bad = dark ? '#f87171' : '#c23b2b';
    return '<style>body{margin:0;font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:' +
      fg + ';background:' + bg + '}div{max-width:32rem;margin:18vh auto;padding:0 1rem;text-align:center}.bad{color:' +
      bad + '}</style>';
  }

  function stopHelperTopupTimers() {
    helperTopupSeq++;
    helperTopupBusy = false;
    if (helperTopupTick) { clearInterval(helperTopupTick); helperTopupTick = null; }
    if (helperTopupPoll) { clearTimeout(helperTopupPoll); helperTopupPoll = null; }
    if (helperPayWatchTimer) { clearTimeout(helperPayWatchTimer); helperPayWatchTimer = null; }
  }

  function setHelperTopupStatus(text, tone, html) {
    var el = document.getElementById('helper-topup-status');
    if (!el) return;
    if (!text && !html) {
      el.style.display = 'none';
      el.textContent = '';
      el.className = 'helper-topup-status';
      return;
    }
    el.style.display = '';
    el.className = 'helper-topup-status' + (tone ? (' ' + tone) : '');
    if (html) el.innerHTML = html;
    else el.textContent = text;
  }

  function syncHelperTopupControls() {
    var box = document.getElementById('helper-topup');
    var btn = document.getElementById('helper-topup-btn');
    var canTopup = !!(helperStatus && helperStatus.configured && !helperStatus.free);
    var tone = helperUtil.balanceTone(helperStatus);
    if (!canTopup) helperTopupOpen = false;
    if (btn) {
      btn.style.display = canTopup ? '' : 'none';
      btn.classList.toggle('active', helperTopupOpen);
      btn.setAttribute('aria-expanded', helperTopupOpen ? 'true' : 'false');
      if (tone === 'empty') btn.textContent = 'Top up now';
      else if (tone === 'low') btn.textContent = 'Low \u00b7 Top up';
      else btn.textContent = 'Top up';
    }
    if (box) box.style.display = (canTopup && helperTopupOpen) ? '' : 'none';
    var go = document.getElementById('helper-topup-go');
    var inp = document.getElementById('helper-topup-input');
    if (go) go.disabled = helperTopupBusy;
    if (inp) inp.disabled = helperTopupBusy;
    var presets = document.querySelectorAll('#helper-topup-presets .helper-preset');
    for (var i = 0; i < presets.length; i++) presets[i].disabled = helperTopupBusy;
  }

  function setHelperTopupRail(rail) {
    helperTopupRail = (rail === 'btcpay') ? 'btcpay' : 'stripe';
    var tabs = document.querySelectorAll('.helper-rail-tabs .helper-rail');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-rail') === helperTopupRail);
    }
  }

  function renderHelperTopupPresets() {
    var box = document.getElementById('helper-topup-presets');
    if (!box) return;
    box.innerHTML = '';
    var plans = helperUtil.extractTopupPlans(helperTopupPlans);
    plans.forEach(function(p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'helper-preset';
      b.disabled = helperTopupBusy;
      var priceTxt = helperUtil.formatMicroUsd(p.price, false);
      var credTxt = (p.credit && Number(p.credit) !== Number(p.price))
        ? ('<span class="helper-preset-sub">' + esc(helperUtil.formatMicroUsd(p.credit, false)) + ' credit</span>')
        : '';
      b.innerHTML = esc(p.name || priceTxt) + ' \u00b7 ' + esc(priceTxt) + credTxt;
      b.onclick = function() {
        startHelperTopup({ rail: helperTopupRail, plan: p.id }, priceTxt);
      };
      box.appendChild(b);
    });
    HELPER_TOPUP_PRESETS.forEach(function(micro) {
      var lbl = helperUtil.formatMicroUsd(micro, false);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'helper-preset';
      b.disabled = helperTopupBusy;
      b.textContent = lbl;
      b.onclick = function() {
        startHelperTopup({ rail: helperTopupRail, amount: micro }, lbl);
      };
      box.appendChild(b);
    });
  }

  function toggleHelperTopup(forceOpen) {
    if (!helperStatus || !helperStatus.configured || helperStatus.free) return;
    var wasOpen = helperTopupOpen;
    if (forceOpen === true) helperTopupOpen = true;
    else if (forceOpen === false) helperTopupOpen = false;
    else helperTopupOpen = !helperTopupOpen;
    syncHelperTopupControls();
    if (!helperTopupOpen) {
      if (wasOpen) {
        var tuBtn = document.getElementById('helper-topup-btn');
        if (tuBtn && tuBtn.focus) tuBtn.focus();
      }
      return;
    }
    renderHelperTopupPresets();
    if (helperTopupPlans === null) {
      helperTopupPlans = [];
      fetch('/apps/armillary/api/plans')
        .then(function(r) { return r.ok ? r.json() : []; })
        .then(function(list) {
          helperTopupPlans = Array.isArray(list) ? list : [];
          if (helperTopupOpen) renderHelperTopupPresets();
        })
        .catch(function() {});
    }
  }

  function submitHelperTopupCustom(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (helperTopupBusy) return;
    var inp = document.getElementById('helper-topup-input');
    if (!inp) return;
    var micro = helperUtil.parseDollarsToMicro(inp.value);
    if (!micro) {
      setHelperTopupStatus('Enter a dollar amount above zero.', 'bad');
      inp.focus();
      return;
    }
    var lbl = helperUtil.formatMicroUsd(micro, false);
    inp.value = '';
    startHelperTopup({ rail: helperTopupRail, amount: micro }, lbl);
  }

  function getTopupEndpoint() {
    return helperUtil.safeTopupEndpoint(helperStatus && helperStatus.topup_endpoint);
  }

  function watchHelperPayment(nonce, amountLabel, seq) {
    var started = Date.now();
    var who = (helperStatus && helperStatus.vendor) || 'your vendor';
    function round() {
      if (seq !== helperTopupSeq) return;
      fetch('/apps/armillary/api/account?fresh=1')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(acct) {
          if (seq !== helperTopupSeq) return;
          if (acct && typeof acct === 'object' && typeof acct.balance === 'number') {
            helperStatus.balance_micro = acct.balance;
            helperStatus.balance_text = helperUtil.formatMicroUsd(acct.balance, !!acct.free);
            helperStatus.free = !!acct.free;
            helperStatus.funded = !acct.closed && (helperStatus.free || acct.balance > 0);
            helperStatus.low_balance = !helperStatus.free && helperStatus.configured && acct.balance < helperUtil.LOW_BALANCE_MICRO;
            helperStatus.ready = helperStatus.configured && helperStatus.funded;
            syncCmdBarHelperUI();
            updateHelperBalanceUI();
            if (cmdQuery) renderCmdResults();
            if (helperModalOpen()) renderHelperBody();
            if (typeof syncTrinityBar === 'function') syncTrinityBar();
          }
          var row = (acct && acct.checkouts && acct.checkouts[nonce]) || {};
          var age = Date.now() - started;
          var amt = row.amount ? helperUtil.formatMicroUsd(row.amount, false) : amountLabel;
          if (row.status === 'paid') {
            setHelperTopupStatus('Payment received: ' + amt + ' added to your Armillary balance.', 'ok');
            return;
          }
          if (row.status === 'failed') {
            setHelperTopupStatus('The ' + amt + ' payment did not go through.', 'bad');
            return;
          }
          if (row.status === 'expired') {
            setHelperTopupStatus('The ' + amt + ' checkout expired before payment.', 'bad');
            return;
          }
          if (row.status === 'cancelled' || row.status === 'refused') {
            setHelperTopupStatus('Checkout was ' + row.status + '.', 'bad');
            return;
          }
          if (row.status === 'processing') {
            if (age > 2 * 3600000) return;
            setHelperTopupStatus('Bitcoin payment of ' + amt + ' seen; waiting for confirmations.');
          } else if (age > 15 * 60000) {
            setHelperTopupStatus('Stopped checking after 15 minutes. Open Armillary to see checkout status.');
            return;
          } else {
            setHelperTopupStatus('Waiting for your ' + amt + ' payment from ' + who + '. Balance updates automatically.');
          }
          helperPayWatchTimer = setTimeout(round, 10000);
        })
        .catch(function() {
          if (seq !== helperTopupSeq) return;
          if (Date.now() - started < 15 * 60000) {
            helperPayWatchTimer = setTimeout(round, 10000);
          }
        });
    }
    helperPayWatchTimer = setTimeout(round, 4000);
  }

  function startHelperTopup(body, amountLabel) {
    if (helperTopupBusy) return;
    stopHelperTopupTimers();
    var seq = helperTopupSeq;
    helperTopupBusy = true;
    syncHelperTopupControls();
    // Open the checkout tab inside the user's click so popup blockers allow it.
    var tab = null;
    try {
      tab = window.open('', '_blank');
      if (tab) { tab.opener = null; tab.document.title = 'Armillary Checkout'; }
    } catch (e) { tab = null; }
    var who = (helperStatus && helperStatus.vendor) || 'your vendor';
    var t0 = Date.now();
    var polls = 0;
    var curMsg = '';
    function paintTab(msg, bad, extraHtml) {
      if (!tab) return;
      try {
        tab.document.body.innerHTML = helperTabStyle() +
          '<div class="' + (bad ? 'bad' : '') + '">' + esc(msg) + (extraHtml || '') + '</div>';
      } catch (e) {}
    }
    function tell(msg, bad) {
      curMsg = bad ? '' : msg;
      var line = msg + (bad ? '' : (' (' + Math.round((Date.now() - t0) / 1000) + ' s)'));
      setHelperTopupStatus(line, bad ? 'bad' : '');
      paintTab(line, bad, bad ? '<p>You can close this tab.</p>' : '');
    }
    function finish() {
      if (helperTopupTick) { clearInterval(helperTopupTick); helperTopupTick = null; }
      helperTopupBusy = false;
      syncHelperTopupControls();
    }
    function fail(msg) {
      if (seq !== helperTopupSeq) return;
      tell(msg || 'Could not start checkout.', true);
      finish();
    }
    helperTopupTick = setInterval(function() {
      if (seq !== helperTopupSeq) { clearInterval(helperTopupTick); helperTopupTick = null; return; }
      if (curMsg) tell(curMsg, false);
    }, 1000);
    tell('Placing top-up order on your ship', false);
    var reqBody = Object.assign({}, body, { wait: false });
    var endpoint = getTopupEndpoint();
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody)
    })
      .then(function(r) {
        return r.json().catch(function() { return {}; }).then(function(d) {
          if (!r.ok) throw new Error((d && d.error && d.error.message) || ('Checkout failed (' + r.status + ')'));
          return d;
        });
      })
      .then(function(started) {
        if (seq !== helperTopupSeq) return;
        var nonce = started && started.nonce;
        if (!nonce) throw new Error('Armillary did not return a checkout order.');
        function poll() {
          if (seq !== helperTopupSeq) return;
          polls++;
          var url = endpoint + '/' + encodeURIComponent(nonce) + (polls % 2 ? '' : '?nudge=1');
          fetch(url)
            .then(function(r) {
              return r.json().catch(function() { return {}; }).then(function(d) {
                if (!r.ok) throw new Error((d && d.error && d.error.message) || ('Checkout check failed (' + r.status + ')'));
                return d;
              });
            })
            .then(function(p) {
              if (seq !== helperTopupSeq) return;
              if (p.phase === 'answered') {
                var payUrl = helperUtil.safeCheckoutUrl(p.url);
                if (!payUrl || p.status === 'refused' || p.status === 'unavailable') {
                  fail(who + ' refused the checkout: ' + (p.note || p.status || 'unavailable'));
                  return;
                }
                if (tab) {
                  paintTab('Checkout ready, opening it\u2026', false, '');
                  tab.location.replace(payUrl);
                  setHelperTopupStatus('Checkout opened in a new tab. Waiting for payment confirmation.');
                } else {
                  setHelperTopupStatus('', '', 'Checkout ready: <a href="' + esc(payUrl) + '" target="_blank" rel="noopener">open checkout</a>');
                }
                finish();
                watchHelperPayment(nonce, amountLabel, seq);
                return;
              }
              if (Date.now() - t0 > 90000) {
                fail('No answer from ' + who + ' in 90 s. Check Armillary under Checkouts for the link.');
                return;
              }
              tell(p.phase === 'sent'
                ? ('Sent to ' + who + '; waiting for the checkout')
                : (p.phase === 'queued' ? ('Sending the order to ' + who) : 'Placing top-up order on your ship'), false);
              helperTopupPoll = setTimeout(poll, 1500);
            })
            .catch(function(err) { fail(err && err.message); });
        }
        poll();
      })
      .catch(function(err) { fail(err && err.message); });
  }

  function helperNeedsTopup() {
    return !!(helperStatus && helperStatus.configured && !helperStatus.funded && !helperStatus.free);
  }

  function helperModalOpen() {
    var view = document.getElementById('ask-view');
    return !!(view && view.classList.contains('open'));
  }

  function syncCmdBarHelperUI() {
    var inp = document.getElementById('cmd-input');
    var bar = document.getElementById('cmd-bar');
    var askBtn = document.getElementById('cmd-ask');
    var ready = !!(helperStatus && helperStatus.ready);
    var needsTopup = helperNeedsTopup();
    var aName = getAssistantName();
    var aTitle = getAssistantTitle();
    var askPhrase = aName.toLowerCase() === 'assistant' ? 'ask AI' : ('ask ' + aName);
    if (bar) bar.classList.toggle('helper-ready', ready);
    if (inp) {
      inp.placeholder = ready
        ? ('Search apps, people, notes, or ' + askPhrase + '\u2026')
        : 'Search apps, people, commands, or math\u2026';
      inp.setAttribute('aria-label', ready
        ? ('Search apps, people, notes, commands, or ' + aTitle)
        : 'Search apps, people, commands, or math');
    }
    if (askBtn) {
      var q = helperUtil.stripQuestionPrefix(cmdQuery);
      if (ready && q) {
        askBtn.textContent = 'Ask';
        askBtn.title = aTitle + ' (Shift+Enter)';
        askBtn.style.display = '';
      } else if (needsTopup && q) {
        askBtn.textContent = 'Top up';
        askBtn.title = 'Armillary balance is empty. Click to top up.';
        askBtn.style.display = '';
      } else {
        askBtn.style.display = 'none';
      }
    }
  }

  function updateTokenMeterUI() {
    var meter = document.getElementById('ask-token-meter');
    if (!meter) return;
    meter.textContent = helperUtil.formatTokenCount(helperSessionUsage.total, helperSessionUsage.estimated);
    if (helperSessionUsage.turns > 0) {
      var approx = helperSessionUsage.estimated ? ' (estimated)' : '';
      meter.title = 'Session tokens' + approx + ': ' +
        helperSessionUsage.prompt + ' prompt + ' +
        helperSessionUsage.completion + ' completion = ' +
        helperSessionUsage.total + ' total across ' +
        helperSessionUsage.turns + (helperSessionUsage.turns === 1 ? ' turn' : ' turns');
    } else {
      meter.title = 'Session token usage';
    }
  }

  function recordTurnUsage(usage, promptText, answerText) {
    if (usage && typeof usage === 'object' && (Number(usage.total_tokens) > 0 || Number(usage.prompt_tokens) > 0 || Number(usage.completion_tokens) > 0)) {
      var p = Number(usage.prompt_tokens) || 0;
      var c = Number(usage.completion_tokens) || 0;
      var tot = Number(usage.total_tokens) || (p + c);
      helperSessionUsage.prompt += p;
      helperSessionUsage.completion += c;
      helperSessionUsage.total += tot;
      helperSessionUsage.turns += 1;
    } else {
      var ep = helperUtil.estimateTokens(promptText);
      var ec = helperUtil.estimateTokens(answerText);
      helperSessionUsage.prompt += ep;
      helperSessionUsage.completion += ec;
      helperSessionUsage.total += (ep + ec);
      helperSessionUsage.estimated = true;
      helperSessionUsage.turns += 1;
    }
    updateTokenMeterUI();
  }

  function updateHelperBalanceUI() {
    var pill = document.getElementById('helper-balance');
    var dockPill = document.getElementById('ask-usage-pill');
    var chip = document.getElementById('ask-model-chip');
    var meta = document.getElementById('helper-meta');
    var tone = helperUtil.balanceTone(helperStatus);
    if (dockPill) {
      dockPill.className = 'ask-usage-pill' +
        (tone === 'free' ? ' is-free' : (tone === 'low' ? ' is-low' : (tone === 'empty' ? ' is-empty' : ' is-ok')));
    }
    if (pill) {
      var hasInfo = !!(helperStatus && (helperStatus.configured || helperStatus.balance_text || helperStatus.free));
      if (hasInfo) {
        var label = helperStatus.free
          ? 'Free'
          : (helperStatus.balance_text || helperUtil.formatMicroUsd(helperStatus.balance_micro, false));
        pill.textContent = label;
        pill.className = 'helper-balance ask-usage-bal' +
          (tone === 'free' ? ' is-free' : (tone === 'low' ? ' is-low' : (tone === 'empty' ? ' is-empty' : '')));
        var detail = helperStatus.free
          ? 'Self-hosted Armillary inference (no charge)'
          : ('Armillary balance' + (helperStatus.vendor ? (' via ' + helperStatus.vendor) : '') + (helperStatus.mode && helperStatus.mode !== 'none' ? (' (' + helperStatus.mode + ')') : ''));
        pill.title = detail + ' (open Armillary)';
        pill.style.display = '';
      } else if (helperStatusLoaded) {
        pill.textContent = 'No AI configured';
        pill.className = 'helper-balance ask-usage-bal is-empty';
        pill.title = 'Open Armillary to configure AI inference';
        pill.style.display = '';
      } else {
        pill.style.display = 'none';
      }
    }
    var mod = helperLastModel || (helperStatus && helperStatus.model) || '';
    if (chip) {
      if (mod) {
        chip.textContent = mod;
        chip.style.display = '';
      } else {
        chip.style.display = 'none';
      }
    }
    if (meta) {
      var left = 'Read-only ship guide' + (mod ? (' \u00b7 ' + esc(mod)) : '');
      meta.innerHTML = '<span>' + left + '</span><span>Enter to send \u00b7 Shift+Enter for new line</span>';
    }
    updateTokenMeterUI();
    syncHelperTopupControls();
  }

  function applyHelperStatus(st) {
    if (!st || typeof st !== 'object') return;
    helperStatusLoaded = true;
    var balMicro = typeof st.balance_micro === 'number' ? st.balance_micro : 0;
    var free = !!st.free;
    var configured = !!st.configured;
    if (typeof st.assistant_name === 'string' && st.assistant_name.trim()) {
      helperServerDefaultName = helperUtil.cleanAssistantName(st.assistant_name);
    }
    helperStatus = {
      ready: !!st.ready,
      configured: configured,
      funded: !!st.funded,
      free: free,
      low_balance: typeof st.low_balance === 'boolean' ? st.low_balance : (!free && configured && balMicro < helperUtil.LOW_BALANCE_MICRO),
      balance_micro: balMicro,
      balance_text: typeof st.balance_text === 'string' ? st.balance_text : '',
      mode: typeof st.mode === 'string' ? st.mode : 'none',
      vendor: typeof st.vendor === 'string' ? st.vendor : '',
      model: typeof st.model === 'string' ? st.model : '',
      assistant_name: helperServerDefaultName || 'Assistant',
      topup_endpoint: helperUtil.safeTopupEndpoint(st.topup_endpoint)
    };
    syncAssistantNameUI();
    updateHelperBalanceUI();
    if (helperModalOpen() && !helperTurns.length && !helperBusy) renderHelperBody();
  }

  function loadHelperStatus() {
    return fetch('/apps/grubbery/helper/status')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(st) {
        if (st) applyHelperStatus(st);
        else { helperStatusLoaded = true; if (helperModalOpen() && !helperTurns.length && !helperBusy) renderHelperBody(); }
      })
      .catch(function() { helperStatusLoaded = true; if (helperModalOpen() && !helperTurns.length && !helperBusy) renderHelperBody(); });
  }

  function refreshArmillaryBalanceLive() {
    if (!helperStatus || helperStatus.free || !helperStatus.configured) return;
    fetch('/apps/armillary/api/account?fresh=1')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(acct) {
        if (!acct || typeof acct !== 'object') return;
        if (typeof acct.balance === 'number') {
          helperStatus.balance_micro = acct.balance;
          helperStatus.balance_text = helperUtil.formatMicroUsd(acct.balance, !!acct.free);
          helperStatus.free = !!acct.free;
          helperStatus.funded = !acct.closed && (helperStatus.free || acct.balance > 0);
          helperStatus.low_balance = !helperStatus.free && helperStatus.configured && acct.balance < helperUtil.LOW_BALANCE_MICRO;
          helperStatus.ready = helperStatus.configured && helperStatus.funded;
          syncCmdBarHelperUI();
          updateHelperBalanceUI();
          if (cmdQuery) renderCmdResults();
          if (helperModalOpen() && !helperTurns.length && !helperBusy) renderHelperBody();
          if (typeof syncTrinityBar === 'function') syncTrinityBar();
        }
      })
      .catch(function() {});
  }

  function announceAskStatus(msg) {
    var el = document.getElementById('ask-live-status');
    if (el) el.textContent = msg || '';
  }

  function isAskNearBottom() {
    var sc = document.getElementById('ask-scroll');
    if (!sc) return true;
    return (sc.scrollHeight - sc.scrollTop - sc.clientHeight) < 120;
  }

  function scrollAskToBottom(force) {
    var sc = document.getElementById('ask-scroll');
    if (!sc) return;
    if (force || isAskNearBottom()) {
      sc.scrollTop = sc.scrollHeight;
    }
  }

  function resizeAskInput() {
    var inp = document.getElementById('helper-followup');
    if (!inp || !inp.style) return;
    inp.style.height = 'auto';
    if (typeof inp.scrollHeight === 'number' && inp.scrollHeight > 0) {
      inp.style.height = Math.min(160, Math.max(24, inp.scrollHeight)) + 'px';
    }
  }

  function syncComposerControls() {
    var fInp = document.getElementById('helper-followup');
    var fBtn = document.getElementById('helper-send');
    var stopBtn = document.getElementById('ask-stop');
    var body = document.getElementById('helper-body');
    if (fInp) fInp.disabled = !helperStatus.ready;
    if (fBtn) {
      fBtn.disabled = helperBusy || !helperStatus.ready;
      fBtn.style.display = helperBusy ? 'none' : '';
    }
    if (stopBtn) stopBtn.style.display = helperBusy ? '' : 'none';
    if (body) body.setAttribute('aria-busy', helperBusy ? 'true' : 'false');
  }

  function cancelPendingPaint() {
    if (helperPaintRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(helperPaintRaf);
    }
    helperPaintRaf = null;
  }

  function paintStreamingTurnNow(turn) {
    if (!helperStreamingEl) {
      renderHelperBody();
      return;
    }
    var wasNearBottom = isAskNearBottom();
    if (turn.content) {
      helperStreamingEl.innerHTML = helperUtil.renderMarkdown(turn.content) +
        '<span class="ask-cursor" aria-hidden="true"></span>';
    } else {
      var mod = turn.model || (helperStatus && helperStatus.model) || '';
      var label = mod ? ('Streaming from ' + mod + '\u2026') : 'Thinking\u2026';
      helperStreamingEl.innerHTML = '<div class="helper-loading"><div class="spinner"></div><span>' + esc(label) + '</span></div>';
    }
    if (wasNearBottom) scrollAskToBottom(true);
  }

  function paintStreamingTurn(turn) {
    if (typeof requestAnimationFrame !== 'function') {
      paintStreamingTurnNow(turn);
      return;
    }
    if (helperPaintRaf !== null) return;
    helperPaintRaf = requestAnimationFrame(function() {
      helperPaintRaf = null;
      if (turn && turn.streaming) paintStreamingTurnNow(turn);
    });
  }

  function renderHelperBody(scrollForce) {
    cancelPendingPaint();
    var body = document.getElementById('helper-body');
    if (!body) return;
    body.innerHTML = '';
    helperStreamingEl = null;
    var aName = getAssistantName();
    var aTitle = getAssistantTitle();

    helperTurns.forEach(function(t, idx) {
      if (t.role === 'user') {
        var uWrap = document.createElement('div');
        uWrap.className = 'ask-turn ask-turn-user';
        var q = document.createElement('div');
        q.className = 'helper-turn-q';
        q.textContent = t.content;
        uWrap.appendChild(q);
        body.appendChild(uWrap);
      } else if (t.error && !t.content) {
        var err = document.createElement('div');
        err.className = 'helper-error';
        var errMsg = document.createElement('div');
        errMsg.textContent = t.errorText || t.content;
        err.appendChild(errMsg);
        if (t.emptyBalance || t.retryPrompt) {
          var acts = document.createElement('div');
          acts.className = 'helper-error-actions';
          if (t.emptyBalance) {
            var tu = document.createElement('button');
            tu.type = 'button';
            tu.className = 'hdr-btn primary';
            tu.textContent = 'Top up now';
            tu.onclick = function() { toggleHelperTopup(true); };
            acts.appendChild(tu);
            var armLink = document.createElement('a');
            armLink.className = 'hdr-btn';
            armLink.href = '/apps/armillary';
            armLink.target = '_blank';
            armLink.rel = 'noopener';
            armLink.textContent = 'Open Armillary';
            acts.appendChild(armLink);
          }
          if (t.retryPrompt && !helperBusy) {
            var retryBtn = document.createElement('button');
            retryBtn.type = 'button';
            retryBtn.className = 'hdr-btn';
            retryBtn.textContent = 'Retry';
            retryBtn.onclick = function() {
              if (helperBusy || !helperStatus.ready) return;
              var retryText = t.retryPrompt;
              if (helperTurns[idx] === t) {
                helperTurns.splice(idx, 1);
                if (idx > 0 && helperTurns[idx - 1] && helperTurns[idx - 1].role === 'user' && helperTurns[idx - 1].failed) {
                  helperTurns.splice(idx - 1, 1);
                }
              }
              askHelper(retryText);
            };
            acts.appendChild(retryBtn);
          }
          err.appendChild(acts);
        }
        body.appendChild(err);
      } else {
        var aRow = document.createElement('div');
        aRow.className = 'ask-turn ask-turn-assistant';

        var av = document.createElement('span');
        av.className = 'ask-avatar';
        av.setAttribute('aria-hidden', 'true');
        av.innerHTML = ASK_SPARKLE_SVG;
        aRow.appendChild(av);

        var col = document.createElement('div');
        col.className = 'ask-turn-body';

        var roleHdr = document.createElement('div');
        roleHdr.className = 'ask-turn-role';
        roleHdr.textContent = aName;
        col.appendChild(roleHdr);

        var ans = document.createElement('div');
        ans.className = 'helper-turn-a';
        if (t.streaming) {
          helperStreamingEl = ans;
          if (t.content) {
            ans.innerHTML = helperUtil.renderMarkdown(t.content) +
              '<span class="ask-cursor" aria-hidden="true"></span>';
          } else {
            var modLbl = t.model || (helperStatus && helperStatus.model) || '';
            ans.innerHTML = '<div class="helper-loading"><div class="spinner"></div><span>' +
              esc(modLbl ? ('Streaming from ' + modLbl + '\u2026') : 'Thinking\u2026') + '</span></div>';
          }
        } else {
          ans.innerHTML = helperUtil.renderMarkdown(t.content) +
            (t.truncated ? '<div class="helper-trunc-note">Response reached the length limit. Ask a follow-up to continue.</div>' : '') +
            (t.stopped ? '<div class="helper-trunc-note">Stopped generating.</div>' : '') +
            (t.errorText ? '<div class="helper-error" style="margin-top:8px"><div>' + esc(t.errorText) + '</div></div>' : '');
        }
        col.appendChild(ans);

        if (!t.streaming && t.content) {
          var foot = document.createElement('div');
          foot.className = 'ask-turn-foot';
          var copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'ask-copy-btn';
          copyBtn.textContent = 'Copy';
          copyBtn.onclick = function() {
            if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(t.content).then(function() {
                copyBtn.textContent = 'Copied';
                setTimeout(function() { copyBtn.textContent = 'Copy'; }, 1400);
              }).catch(function() {});
            }
          };
          foot.appendChild(copyBtn);
          if (t.model) {
            var mSpan = document.createElement('span');
            mSpan.textContent = t.model;
            foot.appendChild(mSpan);
          }
          if (t.usage && t.usage.total_tokens) {
            var uSpan = document.createElement('span');
            uSpan.textContent = helperUtil.formatTokenCount(t.usage.total_tokens, false);
            foot.appendChild(uSpan);
          }
          col.appendChild(foot);
        }

        aRow.appendChild(col);
        body.appendChild(aRow);
      }
    });

    if (!helperTurns.length && !helperBusy) {
      var wel = document.createElement('div');
      wel.className = 'ask-welcome';

      var mark = document.createElement('div');
      mark.className = 'ask-welcome-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>';
      wel.appendChild(mark);

      var h2 = document.createElement('h2');
      h2.textContent = aTitle;
      wel.appendChild(h2);

      var wp = document.createElement('p');
      wp.textContent = aTitle + ' how to use your Groundwire ship, find friends, manage permissions, or troubleshoot apps.';
      wel.appendChild(wp);

      if (!helperStatusLoaded) {
        var chk = document.createElement('div');
        chk.className = 'helper-loading';
        var sp = document.createElement('div');
        sp.className = 'spinner';
        var stxt = document.createElement('span');
        stxt.textContent = 'Checking Armillary status\u2026';
        chk.appendChild(sp);
        chk.appendChild(stxt);
        wel.appendChild(chk);
      } else if (helperNeedsTopup()) {
        var note = document.createElement('div');
        note.className = 'helper-empty-note';
        note.innerHTML = '<div>Your Armillary balance is <strong>' + esc(helperStatus.balance_text || '$0.00') +
          '</strong>. Add credit to start chatting with ' + esc(aName) + '.</div>' +
          '<div class="helper-error-actions"><button type="button" class="hdr-btn primary" onclick="toggleHelperTopup(true)">Top up now</button>' +
          '<a class="hdr-btn" href="/apps/armillary" target="_blank" rel="noopener">Open Armillary</a></div>';
        wel.appendChild(note);
      } else if (!helperStatus.configured) {
        var uncfg = document.createElement('div');
        uncfg.className = 'helper-empty-note';
        uncfg.innerHTML = '<div>Armillary is not configured on this ship yet. Open Armillary to connect an AI vendor or your own model provider.</div>' +
          '<div class="helper-error-actions"><a class="hdr-btn primary" href="/apps/armillary" target="_blank" rel="noopener">Configure Armillary</a></div>';
        wel.appendChild(uncfg);
      } else {
        var grid = document.createElement('div');
        grid.className = 'ask-starters';
        ASK_STARTERS.forEach(function(item) {
          var card = document.createElement('button');
          card.type = 'button';
          card.className = 'ask-starter-card';
          var st = document.createElement('span');
          st.className = 'ask-starter-title';
          st.textContent = item.title;
          var ss = document.createElement('span');
          ss.className = 'ask-starter-sub';
          ss.textContent = item.sub;
          card.appendChild(st);
          card.appendChild(ss);
          card.onclick = function() { askHelper(item.prompt); };
          grid.appendChild(card);
        });
        wel.appendChild(grid);
      }
      body.appendChild(wel);
    }

    syncComposerControls();
    if (scrollForce !== false) scrollAskToBottom(true);
  }

  function showAskView(syncUrl) {
    var appEl = document.getElementById('app');
    var view = document.getElementById('ask-view');
    var wasOpen = helperModalOpen();
    if (!wasOpen) {
      var act = activeFocusEl();
      if (act && act !== document.body) helperOpenerEl = act;
    }
    if (appEl) appEl.classList.add('is-ask-open');
    if (view) {
      view.classList.add('open');
      view.setAttribute('aria-hidden', 'false');
    }
    if (syncUrl !== false && typeof history !== 'undefined' && history && typeof location !== 'undefined' && location) {
      var p = String(location.pathname || '');
      if (p === '/apps/grubbery' || p === '/apps/grubbery/') {
        try {
          if (history.pushState) history.pushState({ ask: true }, '', '/apps/grubbery/ask');
          else if (history.replaceState) history.replaceState({ ask: true }, '', '/apps/grubbery/ask');
        } catch (e) {}
      }
    }
    updateHelperBalanceUI();
    syncAssistantNameUI();
  }

  function focusHelperModal(preferTopup) {
    var cmdInp = document.getElementById('cmd-input');
    if (cmdInp && document.activeElement === cmdInp) cmdInp.blur();
    if (preferTopup) {
      var tInp = document.getElementById('helper-topup-input');
      if (tInp && !tInp.disabled) { tInp.focus(); return; }
    }
    var fInp = document.getElementById('helper-followup');
    if (fInp && !fInp.disabled && fInp.focus) { fInp.focus(); return; }
    var view = document.getElementById('ask-view');
    if (view && view.focus) view.focus();
  }

  function openHelper(question) {
    if (helperBusy) return;
    var q = helperUtil.stripQuestionPrefix(question);
    if (!q) return;
    if (helperNeedsTopup()) { openHelperTopup(q); return; }
    showAskView(true);
    focusHelperModal(false);
    askHelper(q);
  }

  function openAskJake(question, opts) {
    var q = helperUtil.stripQuestionPrefix(question || '');
    var prefillOnly = !!(opts && opts.prefillOnly);
    var syncUrl = !(opts && opts.syncUrl === false);
    if (helperBusy) {
      showAskView(syncUrl);
      return;
    }
    if (helperNeedsTopup()) { openHelperTopup(q); return; }
    if (q && !prefillOnly && helperStatus.ready) { openHelper(q); return; }
    showAskView(syncUrl);
    renderHelperBody();
    var fInp = document.getElementById('helper-followup');
    if (fInp) {
      if (q) { fInp.value = q; resizeAskInput(); }
      if (!fInp.disabled && fInp.focus) fInp.focus();
      else focusHelperModal(false);
    } else {
      focusHelperModal(false);
    }
  }

  function openHelperTopup(pendingQuestion) {
    showAskView(true);
    toggleHelperTopup(true);
    var fInp = document.getElementById('helper-followup');
    if (fInp && pendingQuestion) {
      fInp.value = pendingQuestion;
      resizeAskInput();
    }
    renderHelperBody();
    focusHelperModal(true);
  }

  function newAskChat() {
    if (helperBusy) stopHelperStream();
    helperTurns = [];
    helperLastModel = '';
    helperSessionUsage = { prompt: 0, completion: 0, total: 0, estimated: false, turns: 0 };
    updateHelperBalanceUI();
    renderHelperBody();
    focusHelperModal(false);
  }

  function askFromCmdBar() {
    if (helperBusy) return;
    var q = helperUtil.stripQuestionPrefix(cmdQuery);
    if (!q) return;
    var ready = !!(helperStatus && helperStatus.ready);
    var needsTopup = helperNeedsTopup();
    if (!ready && !needsTopup) return;
    resetCmdSearch(false);
    if (ready) openHelper(q);
    else openHelperTopup(q);
  }

  function submitHelperFollowup(e) {
    if (e && e.preventDefault) e.preventDefault();
    var fInp = document.getElementById('helper-followup');
    if (!fInp || helperBusy || !helperStatus.ready) return;
    var q = helperUtil.stripQuestionPrefix(fInp.value);
    if (!q) return;
    fInp.value = '';
    resizeAskInput();
    askHelper(q);
  }

  function stopHelperStream() {
    if (!helperBusy) return;
    helperReqSeq++;
    helperBusy = false;
    cancelPendingPaint();
    if (helperAbort) {
      try { helperAbort.abort(); } catch (e) {}
      helperAbort = null;
    }
    if (helperStreamReader) {
      try { helperStreamReader.cancel(); } catch (e) {}
      helperStreamReader = null;
    }
    var last = helperTurns.length ? helperTurns[helperTurns.length - 1] : null;
    var prev = helperTurns.length >= 2 ? helperTurns[helperTurns.length - 2] : null;
    if (last && last.role === 'assistant' && last.streaming) {
      last.streaming = false;
      if (last.content) {
        last.stopped = true;
        recordTurnUsage(null, (prev && prev.role === 'user') ? prev.content : '', last.content);
        refreshArmillaryBalanceLive();
      } else {
        helperTurns.pop();
        if (prev && prev.role === 'user') {
          var removed = helperTurns.pop();
          var fInp = document.getElementById('helper-followup');
          if (fInp && !fInp.value.trim() && removed && removed.content) {
            fInp.value = removed.content;
            resizeAskInput();
          }
        }
      }
    }
    announceAskStatus('Stopped generating.');
    renderHelperBody();
    focusHelperModal(false);
  }

  function decodeBytesChunk(val, decoder) {
    if (typeof val === 'string') return val;
    if (decoder) return decoder.decode(val, { stream: true });
    if (val && typeof val.length === 'number') {
      var s = '';
      for (var i = 0; i < val.length; i++) s += String.fromCharCode(val[i]);
      return s;
    }
    return '';
  }

  function askHelper(question) {
    if (helperBusy) return;
    var prior = helperUtil.buildPriorHistory(helperTurns);
    var userTurn = { role: 'user', content: question };
    var assistantTurn = {
      role: 'assistant',
      content: '',
      streaming: true,
      model: (helperStatus && helperStatus.model) || '',
      usage: null
    };
    helperTurns.push(userTurn);
    helperTurns.push(assistantTurn);
    helperBusy = true;
    var seq = ++helperReqSeq;
    var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
    helperAbort = ctrl;
    helperStreamReader = null;
    announceAskStatus(getAssistantName() + ' is responding.');
    renderHelperBody();

    var payload = JSON.stringify({ prompt: question, history: prior });

    function finishError(msg, emptyBalance) {
      if (seq !== helperReqSeq) return;
      var wasNear = isAskNearBottom();
      helperBusy = false;
      helperAbort = null;
      helperStreamReader = null;
      cancelPendingPaint();
      assistantTurn.streaming = false;
      if (assistantTurn.content) {
        assistantTurn.errorText = msg;
        recordTurnUsage(null, question, assistantTurn.content);
        refreshArmillaryBalanceLive();
      } else {
        userTurn.failed = true;
        assistantTurn.error = true;
        assistantTurn.errorText = msg;
        assistantTurn.emptyBalance = !!emptyBalance;
        assistantTurn.retryPrompt = question;
      }
      announceAskStatus(msg || 'Request failed.');
      renderHelperBody(wasNear);
      var fInp = document.getElementById('helper-followup');
      if (fInp && !fInp.disabled && fInp.focus) fInp.focus();
    }

    function finishSuccess(answerText, modelName, truncated, usageObj) {
      if (seq !== helperReqSeq) return;
      var wasNear = isAskNearBottom();
      helperBusy = false;
      helperAbort = null;
      helperStreamReader = null;
      cancelPendingPaint();
      assistantTurn.streaming = false;
      if (typeof answerText === 'string' && answerText) assistantTurn.content = answerText;
      if (modelName) {
        assistantTurn.model = modelName;
        helperLastModel = modelName;
      }
      assistantTurn.truncated = !!truncated;
      assistantTurn.usage = usageObj || null;
      recordTurnUsage(usageObj, question, assistantTurn.content);
      updateHelperBalanceUI();
      refreshArmillaryBalanceLive();
      announceAskStatus('Response complete.');
      renderHelperBody(wasNear);
      var fInp = document.getElementById('helper-followup');
      if (fInp && !fInp.disabled && fInp.focus) fInp.focus();
    }

    function handleJsonFallback(r) {
      return r.json().catch(function() { return {}; }).then(function(data) {
        if (seq !== helperReqSeq) return;
        data = data || {};
        if (data.status) applyHelperStatus(data.status);
        if (r.ok && data.answer) {
          finishSuccess(data.answer, data.model || '', !!data.truncated, data.usage || null);
        } else {
          finishError(data.error || ('Request failed (' + r.status + ').'), r.status === 402);
        }
      });
    }

    function handleSseStream(r) {
      var reader = r.body.getReader();
      helperStreamReader = reader;
      var decoder = (typeof TextDecoder === 'function') ? new TextDecoder('utf-8') : null;
      var sseBuf = '';
      var finished = false;
      var lastModel = assistantTurn.model;
      var lastTrunc = false;
      var lastUsage = null;

      function closeReader() {
        if (helperStreamReader === reader) helperStreamReader = null;
        try { reader.cancel(); } catch (e) {}
      }

      function handleEvent(ev) {
        if (finished || seq !== helperReqSeq) return;
        var d = (ev && ev.data && typeof ev.data === 'object') ? ev.data : {};
        if (ev.event === 'meta') {
          if (d.model) {
            lastModel = d.model;
            assistantTurn.model = d.model;
            helperLastModel = d.model;
          }
          if (d.assistant_name) {
            helperServerDefaultName = helperUtil.cleanAssistantName(d.assistant_name);
            helperStatus.assistant_name = helperServerDefaultName;
          }
          updateHelperBalanceUI();
          paintStreamingTurn(assistantTurn);
        } else if (ev.event === 'delta') {
          var piece = typeof d.text === 'string'
            ? d.text
            : (typeof ev.data === 'string' && ev.data.trim().charAt(0) !== '{' ? ev.data : '');
          if (piece) {
            assistantTurn.content += piece;
            paintStreamingTurn(assistantTurn);
          }
        } else if (ev.event === 'done') {
          finished = true;
          closeReader();
          if (d.status) applyHelperStatus(d.status);
          if (d.model) lastModel = d.model;
          if (d.truncated) lastTrunc = true;
          if (d.usage) lastUsage = d.usage;
          if (assistantTurn.content) {
            finishSuccess(assistantTurn.content, lastModel, lastTrunc, lastUsage);
          } else {
            finishError('The assistant stream ended before returning an answer.', false);
          }
        } else if (ev.event === 'error') {
          finished = true;
          closeReader();
          if (d.status) applyHelperStatus(d.status);
          finishError(d.error || 'Streaming failed.', Number(d.code) === 402);
        }
      }

      function pump() {
        return reader.read().then(function(step) {
          if (finished || seq !== helperReqSeq) {
            closeReader();
            return;
          }
          if (step && step.value) {
            var txt = decodeBytesChunk(step.value, decoder);
            var parsed = helperUtil.parseSseFrames(sseBuf, txt);
            sseBuf = parsed.rest;
            for (var i = 0; i < parsed.events.length; i++) {
              if (finished || seq !== helperReqSeq) break;
              handleEvent(parsed.events[i]);
            }
          }
          if (finished || seq !== helperReqSeq) return;
          if (!step || step.done) {
            if (decoder) {
              var tail = decoder.decode();
              if (tail) sseBuf += tail;
            }
            if (sseBuf && sseBuf.trim()) {
              var finalParsed = helperUtil.parseSseFrames(sseBuf + '\n\n', '');
              for (var j = 0; j < finalParsed.events.length; j++) {
                if (finished || seq !== helperReqSeq) break;
                handleEvent(finalParsed.events[j]);
              }
            }
            if (!finished && seq === helperReqSeq) {
              if (assistantTurn.content) {
                finishSuccess(assistantTurn.content, lastModel, lastTrunc, lastUsage);
              } else {
                finishError('The assistant stream ended before returning an answer.', false);
              }
            }
            return;
          }
          return pump();
        }, function(err) {
          if (err && err.name === 'AbortError') return;
          var netErr = new Error('Connection interrupted while streaming the answer.');
          netErr._isNet = true;
          throw netErr;
        });
      }
      return pump();
    }

    var reqOpts = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream, application/json'
      },
      body: payload
    };
    if (ctrl) reqOpts.signal = ctrl.signal;

    fetch('/apps/grubbery/helper/stream', reqOpts)
      .catch(function(err) {
        if (err && err.name === 'AbortError') throw err;
        var netErr = new Error('Could not reach your ship to answer that question.');
        netErr._isNet = true;
        throw netErr;
      })
      .then(function(r) {
        if (seq !== helperReqSeq) return;
        if (r && r.status === 404) {
          var fallbackOpts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload
          };
          if (ctrl) fallbackOpts.signal = ctrl.signal;
          return fetch('/apps/grubbery/helper/ask', fallbackOpts)
            .catch(function(err) {
              if (err && err.name === 'AbortError') throw err;
              var netErr = new Error('Could not reach your ship to answer that question.');
              netErr._isNet = true;
              throw netErr;
            })
            .then(handleJsonFallback);
        }
        var ct = (r && r.headers && typeof r.headers.get === 'function')
          ? String(r.headers.get('content-type') || '').toLowerCase()
          : '';
        if (r && r.ok && ct.indexOf('text/event-stream') >= 0 && r.body && typeof r.body.getReader === 'function') {
          return handleSseStream(r);
        }
        return handleJsonFallback(r);
      })
      .catch(function(err) {
        if (seq !== helperReqSeq) return;
        if (err && err.name === 'AbortError') return;
        finishError((err && err._isNet) ? err.message : 'Something went wrong while displaying the response.', false);
      });
  }

  function closeHelperNow(fromPopstate) {
    if (helperBusy) stopHelperStream();
    // Keep any active checkout poll or payment watch alive so leaving chat
    // while paying in another tab still opens checkout and updates balance.
    helperTopupOpen = false;
    syncHelperTopupControls();
    var appEl = document.getElementById('app');
    var view = document.getElementById('ask-view');
    if (appEl) appEl.classList.remove('is-ask-open');
    if (view) {
      view.classList.remove('open');
      view.setAttribute('aria-hidden', 'true');
    }
    if (!fromPopstate && typeof history !== 'undefined' && history && typeof location !== 'undefined' && location) {
      var p = String(location.pathname || '');
      if (p === '/apps/grubbery/ask' || p === '/apps/grubbery/chat') {
        try {
          if (history.state && history.state.ask && typeof history.back === 'function') {
            history.back();
          } else if (history.replaceState) {
            history.replaceState(null, '', '/apps/grubbery');
          }
        } catch (e) {}
      }
    }
    var opener = helperOpenerEl;
    helperOpenerEl = null;
    if (opener && opener.focus) {
      try { opener.focus(); } catch (e) {}
    }
  }

  function wireAskComposer() {
    var inp = document.getElementById('helper-followup');
    if (!inp || !inp.addEventListener) return;
    inp.addEventListener('input', resizeAskInput);
    inp.addEventListener('keydown', function(e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitHelperFollowup(e);
      }
    });
  }

  function queryParam(name) {
    if (typeof location === 'undefined' || !location || !location.search) return '';
    if (typeof URLSearchParams === 'function') {
      try {
        var v = new URLSearchParams(location.search).get(name);
        return v == null ? '' : v;
      } catch (e) {}
    }
    var raw = String(location.search).replace(/^\?/, '').split('&');
    for (var i = 0; i < raw.length; i++) {
      var part = raw[i];
      if (!part) continue;
      var eq = part.indexOf('=');
      var rawK = eq >= 0 ? part.slice(0, eq) : part;
      var rawV = eq >= 0 ? part.slice(eq + 1) : '';
      try {
        if (decodeURIComponent(rawK.replace(/\+/g, ' ')) === name) {
          return decodeURIComponent(rawV.replace(/\+/g, ' '));
        }
      } catch (e) {}
    }
    return '';
  }

  function stripQueryParamFromUrl(targetPath) {
    if (typeof history === 'undefined' || !history || !history.replaceState || typeof location === 'undefined' || !location) return;
    var pathOut = targetPath || String(location.pathname || '/apps/grubbery');
    var nextSearch = '';
    if (location.search) {
      if (typeof URLSearchParams === 'function') {
        try {
          var sp = new URLSearchParams(location.search);
          sp.delete('q');
          var s = sp.toString();
          nextSearch = s ? ('?' + s) : '';
        } catch (e) { nextSearch = ''; }
      }
    }
    try { history.replaceState(null, '', pathOut + nextSearch); } catch (e) {}
  }

  function handleAskRoute() {
    if (typeof location === 'undefined' || !location) return;
    var p = String(location.pathname || '').replace(/\/+$/, '').toLowerCase();
    var h = String(location.hash || '').toLowerCase();
    var qParam = queryParam('q');
    if (p === '/apps/grubbery/ask' || p === '/apps/grubbery/chat') {
      openAskJake(qParam, { prefillOnly: true, syncUrl: false });
      if (qParam) stripQueryParamFromUrl(location.pathname);
      return;
    }
    if (h === '#ask' || h === '#chat') {
      openAskJake(qParam, { prefillOnly: true, syncUrl: false });
      stripQueryParamFromUrl('/apps/grubbery/ask');
    }
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('hashchange', handleAskRoute);
    window.addEventListener('popstate', function() {
      if (typeof location === 'undefined' || !location) return;
      var p = String(location.pathname || '').replace(/\/+$/, '').toLowerCase();
      if (p === '/apps/grubbery/ask' || p === '/apps/grubbery/chat') {
        if (!helperModalOpen()) openAskJake('', { prefillOnly: true, syncUrl: false });
      } else if (helperModalOpen()) {
        closeHelperNow(true);
      }
    });
  }
  document.addEventListener('keydown', function(e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key !== 'Escape') return;
    if (hasTopOverlayOpen()) {
      var prof = document.getElementById('profile-backdrop');
      if (prof && prof.classList.contains('open')) { closeProfileNow(); return; }
      var me = document.getElementById('me-backdrop');
      if (me && me.classList.contains('open')) { closeMeNow(); return; }
      var bell = document.getElementById('bell-backdrop');
      if (bell && bell.classList.contains('open')) { closeBellNow(); return; }
      var get = document.getElementById('get-backdrop');
      if (get && get.classList.contains('open')) { closeAddNow(); return; }
      return;
    }
    if (helperModalOpen()) {
      e.preventDefault();
      if (helperTopupOpen) toggleHelperTopup(false);
      else if (helperBusy) stopHelperStream();
      else closeHelperNow();
    }
  });
  wireAskComposer();
  handleAskRoute();

  loadTiles();
  loadHeaderMeta();
  loadHelperStatus();
  document.addEventListener('visibilitychange', function() {
    if (!document.hidden) loadHelperStatus();
  });

  // Quick-jump command bar: Cmd/Ctrl+K or '/' focuses, live filters tiles
  // and utilities, Enter launches the first visible match.
  (function wireCommandBar() {
    var inp = document.getElementById('cmd-input');
    var clr = document.getElementById('cmd-clear');
    if (!inp) return;
    inp.addEventListener('input', function() {
      cmdQuery = inp.value.trim();
      if (clr) clr.style.display = cmdQuery ? '' : 'none';
      paintTiles();
    });
    inp.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        if (cmdQuery) { clearCmdSearch(); } else { inp.blur(); }
      } else if (e.key === 'Enter' && cmdQuery) {
        var canPrompt = (helperStatus && helperStatus.ready) || helperNeedsTopup();
        var forceAsk = (e.shiftKey || e.metaKey || e.ctrlKey) || helperUtil.isExplicitQuestion(cmdQuery);
        var qText = helperUtil.stripQuestionPrefix(cmdQuery);
        if (forceAsk && canPrompt && qText) {
          e.preventDefault();
          clearCmdSearch();
          openAskJake(qText);
          return;
        }
        var first = tilesDiv.querySelector('.tile .tile-link');
        if (first && first.href && safeUrl(first.href)) {
          window.open(first.href, '_blank', 'noopener');
        } else if (canPrompt && qText) {
          e.preventDefault();
          clearCmdSearch();
          openAskJake(qText);
        }
      }
    });
    document.addEventListener('keydown', function(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      var inField = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (helperModalOpen()) return;
      if (((e.metaKey || e.ctrlKey) && e.key && e.key.toLowerCase() === 'k') || (e.key === '/' && !inField)) {
        e.preventDefault();
        inp.focus();
        inp.select();
      }
    });
  })();

  // -- get apps from ships --
  var peerGroups = [];
  // quotes too: peer and desk values go into attributes
  function escP(s) {
    var d = document.createElement('div');
    d.textContent = (s == null) ? '' : String(s);
    return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function peerSpin() {
    document.getElementById('peer-lists').innerHTML =
      '<div class="peer-spin"><div class="spinner"></div></div>';
  }
  // one panel for getting apps: three tabs (a ship's published desks,
  // the recommended desks that ship with grubbery, what is installed) and
  // a footer for the thing that is not an app at all, a pinned link
  function openAdd(which) {
    instBack();
    document.getElementById('get-backdrop').classList.add('open');
    addTab(which || 'ships');
  }
  function addTab(which) {
    var tabs = document.querySelectorAll('#add-tabs .dtab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === which);
    }
    var views = document.querySelectorAll('.add-view');
    for (var j = 0; j < views.length; j++) {
      views[j].style.display = views[j].id === which + '-view' ? '' : 'none';
    }
    if (which === 'ships') {
      subTab('ship');
    } else {
      document.getElementById('pub-sheet').style.display = 'none';
      document.getElementById('desks-list').style.display = '';
      loadDesks();
    }
  }
  // the Install tab's three ways in: a ship's published desks, the forge's
  // repos, or a source typed by hand
  function subTab(which) {
    var tabs = document.querySelectorAll('#sub-tabs .stab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-sub') === which);
    }
    var views = document.querySelectorAll('.sub-view');
    for (var j = 0; j < views.length; j++) {
      views[j].style.display = views[j].id === 'sub-' + which ? '' : 'none';
    }
    if (which === 'ship') {
      peerSpin();
      loadContacts();
      loadPeers();
      document.getElementById('peer-ship').focus();
    } else if (which === 'forge') {
      loadForgeRepos();
    } else if (which === 'stock') {
      loadStock();
    } else {
      document.getElementById('src-name').focus();
    }
  }
  // a button the user just clicked can vanish under a re-render (Get,
  // remove, publishing); the browser then scrolls the overflow-hidden
  // panel sideways to chase the focus. Every re-render settles it.
  function settlePanel() {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    var p = document.getElementById('get-panel');
    if (p) p.scrollLeft = 0;
  }
  function closeGet(e) {
    if (e.target === document.getElementById('get-backdrop')) closeGetNow();
  }
  function closeGetNow() {
    document.getElementById('get-backdrop').classList.remove('open');
  }
  function loadStock() {
    var box = document.getElementById('stock-list');
    box.innerHTML = '<div class="peer-spin"><div class="spinner"></div></div>';
    fetch('/grubbery/tiles/desks/stock')
      .then(function(r) { return r.json(); })
      .then(function(items) {
        box.innerHTML = '';
        settlePanel();
        if (!items.length) { box.innerHTML = '<div class="papp-none">nothing recommended.</div>'; return; }
        items.forEach(function(it) {
          var row = document.createElement('div');
          row.className = 'papp';
          row.innerHTML =
            '<div class="papp-body">' +
              '<div class="papp-title">' + escP(it.title || it.name) +
                (it.setup === 'boot' ? '<span class="stock-badge ok">pre-installed</span>' : '') +
              '</div>' +
              '<div class="papp-sub">' + escP(it.repo) + ' · ' + escP(it.ref) + '</div>' +
            '</div>' +
            (it.synced
              ? '<button class="papp-get" disabled>Installed</button>'
              : '<button class="papp-get" data-name="' + escP(it.name) + '" onclick="syncOne(this)">Install</button>');
          box.appendChild(row);
        });
        if (items.some(function(it) { return !it.synced; })) {
          var foot = document.createElement('div');
          foot.className = 'stock-foot';
          foot.innerHTML = '<button class="hdr-btn primary" onclick="syncDefaults(this)">Install all</button>';
          box.appendChild(foot);
        }
      })
      .catch(function(e) {
        box.innerHTML = '<div class="papp-none">failed to load stock: ' + escP(String((e && e.message) || e)) + '</div>';
      });
  }
  function loadDesks() {
    var box = document.getElementById('desks-list');
    box.innerHTML = '<div class="peer-spin"><div class="spinner"></div></div>';
    fetch('/grubbery/tiles/desks/list')
      .then(function(r) { return r.json(); })
      .then(function(desks) {
        box.innerHTML = '';
        settlePanel();
        if (!desks.length) { box.innerHTML = '<div class="papp-none">no desks yet.</div>'; return; }
        desks.forEach(function(d) {
          var src = d.source || '';
          var srcLabel = src ? ((src[0] === '~' ? 'foreign source: ' : 'local source: ') + src) : 'no source';
          var url = (d.url && safeUrl(d.url)) ? d.url : ('/grubbery/desk/' + String(d.name).split('.')[0]);
          var row = document.createElement('div');
          row.className = 'papp';
          var share = d.share || [];
          var badge = '<span class="stock-badge ' + (share.length ? 'ok' : 'no') + '">' + escP(shareLabel(share)) + '</span>';
          row.innerHTML =
            '<div class="papp-body">' +
              '<div class="papp-title">' + escP(d.name) + ' ' + badge + '</div>' +
              '<div class="papp-sub">' + escP(srcLabel) + '</div>' +
            '</div>' +
            '<button class="papp-pub" data-pub="' + escP(d.name) + '">publishing</button>' +
            '<a class="papp-get" href="' + escP(url) + '">Open</a>' +
            '<button class="papp-un" data-desk="' + escP(d.name) + '">remove</button>';
          box.appendChild(row);
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-desk]'), function(b) {
          b.onclick = function() { removeDesk(b.getAttribute('data-desk'), b); };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-pub]'), function(b) {
          b.onclick = function() {
            var name = b.getAttribute('data-pub');
            var d = desks.filter(function(x) { return x.name === name; })[0];
            openPublish(d);
          };
        });
      })
      .catch(function(e) {
        box.innerHTML = '<div class="papp-none">failed to load desks: ' + escP(String((e && e.message) || e)) + '</div>';
      });
  }
  // what a desk's publish button says: who may follow it
  function shareLabel(share) {
    if (!share.length) return 'private';
    if (share.indexOf('/public') >= 0) return 'public';
    return share.length === 1 ? share[0] : share.length + ' groups';
  }
  // the publish sheet: every usergroup on this ship with a tick for the
  // ones this desk is open to; a tick posts the share command and the
  // follower rebuilds the public listing behind it
  var pubDesk = null;
  function openPublish(d) {
    pubDesk = d;
    document.getElementById('pub-title').textContent = 'Publish ' + d.name.replace(/\.desk$/, '');
    document.getElementById('desks-list').style.display = 'none';
    document.getElementById('pub-sheet').style.display = '';
    settlePanel();
    var box = document.getElementById('pub-groups');
    box.innerHTML = '<div class="peer-spin"><div class="spinner"></div></div>';
    fetch('/apps/grubbery/peers.json')
      .then(function(r) { return r.json(); })
      .then(function(groups) {
        box.innerHTML = '';
        groups.sort(function(a, b) { return a.public ? -1 : b.public ? 1 : a.name < b.name ? -1 : 1; });
        groups.forEach(function(g) {
          var on = (d.share || []).indexOf(g.name) >= 0;
          var row = document.createElement('label');
          row.className = 'pub-row';
          var who = g.public ? 'every ship' : (g.members.length + ' ship' + (g.members.length === 1 ? '' : 's'));
          row.innerHTML =
            '<input type="checkbox"' + (on ? ' checked' : '') + '>' +
            '<span class="pub-name">' + escP(g.name) + '</span>' +
            '<span class="pub-who">' + escP(who) + '</span>';
          var cb = row.querySelector('input');
          cb.onchange = function() {
            cb.disabled = true;
            var cmd = { name: d.name.replace(/\.desk$/, '') };
            cmd[cb.checked ? 'add' : 'remove'] = g.name;
            fetch('/grubbery/tiles/desks/share', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(cmd)
            }).then(function(r) {
              cb.disabled = false;
              if (!r.ok) { cb.checked = !cb.checked; return; }
              d.share = (d.share || []).filter(function(x) { return x !== g.name; });
              if (cb.checked) d.share.push(g.name);
            });
          };
          box.appendChild(row);
        });
        if (!groups.length) box.innerHTML = '<div class="papp-none">no usergroups on this ship.</div>';
      })
      .catch(function(e) {
        box.innerHTML = '<div class="papp-none">failed to load groups: ' + escP(String((e && e.message) || e)) + '</div>';
      });
  }
  function closePublish() {
    pubDesk = null;
    document.getElementById('pub-sheet').style.display = 'none';
    document.getElementById('desks-list').style.display = '';
    loadDesks();
  }
  // remove a whole desk and every app it ships, from the Installed tab
  function removeDesk(name, btn) {
    var word = name.replace(/\.desk$/, '');
    var msg = 'CAREFUL: this removes the whole desk "' + word + '" and every app it ships. '
      + 'All their data is permanently deleted. Type "' + word + '" to confirm:';
    dialog(msg, { input: true, ok: 'Remove', danger: true }).then(function(typed) {
    if ((typed || '').trim() !== word) return;
    btn.disabled = true; btn.textContent = 'removing…';
    fetch('/grubbery/tiles/uninstall', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ root: '/apps/shell/desks/' + name })
    }).then(function(r) {
      // a refused uninstall used to land here unread: the button said
      // "removing…", the list reloaded unchanged, and the desk was still
      // there with nothing said. Say what happened instead.
      if (!r.ok) {
        return r.text().then(function(t) {
          btn.disabled = false;
          btn.textContent = 'remove';
          dialog('remove failed (' + r.status + '): ' + (t || 'no reason given'), { notice: true });
        });
      }
      setTimeout(loadDesks, 800);
      setTimeout(loadTiles, 1000);
    });
    });
  }
  function syncOne(btn) {
    var name = btn.getAttribute('data-name');
    var orig = btn.textContent;
    btn.disabled = true; btn.textContent = 'Installing…';
    fetch('/grubbery/tiles/desks/sync', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: name })
    })
      .then(function() { loadStock(); })
      .catch(function(e) {
        dialog('sync failed: ' + String((e && e.message) || e), { notice: true });
        btn.disabled = false; btn.textContent = orig;
      });
  }
  function syncDefaults(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Installing…'; }
    fetch('/grubbery/tiles/desks/sync-defaults', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}'
    })
      .then(function() { loadStock(); })
      .catch(function(e) { dialog('install failed: ' + String((e && e.message) || e), { notice: true }); })
      .then(function() { if (btn) { btn.disabled = false; btn.textContent = 'Install all'; } });
  }
  // the typed source: any spelling the desk nexus takes. The name and
  // permissions screen is the same one a picked app gets.
  function installFromForm() {
    var name = document.getElementById('src-name').value.trim();
    var code = document.getElementById('src-code').value.trim();
    if (!code) { document.getElementById('src-code').focus(); return; }
    if (!name) {
      // the source's last real segment is a fair default name
      name = code.replace(/\/+$/, '').split('/').filter(function(s) { return s && s !== 'code'; }).pop() || '';
      name = name.replace(/\.(git_repo|desk)$/, '');
    }
    openInstall({ name: name, code: code, title: name, source: code }, null);
  }
  // the forge's repos: each one a source a desk can follow
  function loadForgeRepos() {
    var box = document.getElementById('forge-list');
    box.innerHTML = '<div class="peer-spin"><div class="spinner"></div></div>';
    fetch('/grubbery/tiles/desks/forge-repos')
      .then(function(r) { return r.json(); })
      .then(function(repos) {
        box.innerHTML = '';
        settlePanel();
        if (!repos.length) { box.innerHTML = '<div class="papp-none">no repos in your forge yet.</div>'; return; }
        repos.forEach(function(rp) {
          var row = document.createElement('div');
          row.className = 'papp';
          row.innerHTML =
            '<div class="papp-body">' +
              '<div class="papp-title">' + escP(rp.name) + '</div>' +
              '<div class="papp-sub">' + escP(rp.code) + '</div>' +
            '</div>' +
            '<button class="papp-get">Get</button>';
          var b = row.querySelector('button');
          b.onclick = function() {
            openInstall({ name: rp.name, code: rp.code, title: rp.name, source: 'your forge' }, b);
          };
          box.appendChild(row);
        });
      })
      .catch(function(e) {
        box.innerHTML = '<div class="papp-none">failed to load forge repos: ' + escP(String((e && e.message) || e)) + '</div>';
      });
  }
  function peerPost(path, body) {
    return fetch('/grubbery/tiles/desks/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
  }
  function peerAdd() {
    var inp = document.getElementById('peer-ship');
    var s = inp.value.trim();
    if (!s) return;
    if (s[0] !== '~') s = '~' + s;
    peerSpin();
    peerPost('peers', { add: s }).then(function() {
      inp.value = '';
      setTimeout(loadPeers, 1500);
    });
  }
  function peerDel(s) {
    peerPost('peers', { del: s }).then(function() { setTimeout(loadPeers, 500); });
  }
  // btn is the picker row's button when there is one; a typed source has
  // none, and its outcome shows in the Installed tab and the grid
  function installPeerApp(a, btn, name) {
    function say(text, enabled) { if (btn) { btn.textContent = text; btn.disabled = !enabled; } }
    say('installing...', false);
    var body = { name: name || a.name, code: a.code };
    peerPost('add', body)
      .then(function(r) {
        if (r.status === 409) {
          dialog('A desk named "' + (name || a.name) + '" already exists here. Install under a different name:', { input: true, ok: 'Install' })
            .then(function(alt) {
              if (alt && alt.trim()) { installPeerApp(a, btn, alt.trim()); return; }
              say('Get', true);
            });
          return;
        }
        if (!r.ok) {
          say('failed', true);
          if (!btn) dialog('install failed: ' + r.status, { notice: true });
          return;
        }
        say('installed', false);
        if (!btn) {
          document.getElementById('src-name').value = '';
          document.getElementById('src-code').value = '';
          addTab('mine');
        }
        setTimeout(loadTiles, 1200);
        setTimeout(loadPeers, 1500);
      });
  }
  function weirLines(v) {
    return v.split(String.fromCharCode(10)).map(function(s) { return s.trim(); })
      .filter(function(s) { return s.charAt(0) === '/' || s.slice(0, 2) === '..'; });
  }
  function openInstall(a, btn) {
    fetch('/grubbery/tiles/desks/taken')
      .then(function(r) { return r.json(); })
      .then(function(taken) { renderInstall(a, btn, taken); });
  }
  function instBack() {
    var panel = document.getElementById('get-panel');
    panel.classList.remove('inst');
    panel.classList.remove('pin');
    document.getElementById('get-title').textContent = 'Install';
    settlePanel();
  }
  function renderInstall(a, btn, taken) {
    var ov = document.getElementById('inst-screen');
    var icon = a.icon
      ? '<img class="papp-icon" src="' + escP(a.icon) + '">'
      : '<div class="papp-icon" style="background:' + escP(a.color || '#8558b0') + '"></div>';
    ov.innerHTML =
      '<div class="inst-app">' + icon +
        '<div><div class="inst-app-title">' + escP(a.title || a.name) + '</div>' +
        '<div class="inst-app-sub">from ' + escP(a.ship || a.source || '') + '</div></div></div>' +
      '<label class="inst-lab">install as</label>' +
        '<div class="inst-row"><span class="inst-pre">/apps/shell/desks/</span>' +
          '<input id="inst-name" spellcheck="false">' +
          '<span class="inst-pre">.desk</span></div>' +
        '<div id="inst-avail"></div>' +
        '<label class="inst-lab">permissions</label>' +
      '<div class="inst-note">Installs <b>fully sandboxed</b> — the app cannot read, message, ' +
        'or write anything outside its own folder. If it needs more, it declares each path it ' +
        'wants and you review and grant them in <a href="/apps/grubbery/permits">Permission ' +
        'Management</a> after install.</div>' +
      '';
    document.getElementById('inst-foot').innerHTML =
      '<button id="inst-cancel">cancel</button>' +
      '<button class="go" id="inst-go">install</button>';
    document.getElementById('get-panel').classList.add('inst');
    settlePanel();
    document.getElementById('get-title').textContent = 'Install ' + (a.title || a.name);
    var nameInp = ov.querySelector('#inst-name');
    var avail = ov.querySelector('#inst-avail');
    var go = document.getElementById('inst-go');
    nameInp.value = a.name;
    function checkName() {
      var n = nameInp.value.trim();
      if (!n) { avail.textContent = ''; go.disabled = true; return; }
      var dir = n + '.desk';
      var bad = taken.indexOf(dir) >= 0;
      avail.textContent = '/apps/shell/desks/' + dir + (bad ? ' is taken' : ' is available');
      avail.className = bad ? 'bad' : 'ok';
      go.disabled = bad;
    }
    nameInp.oninput = checkName;
    checkName();
    document.getElementById('inst-cancel').onclick = instBack;
    go.onclick = function() {
      instBack();
      installPeerApp(a, btn, nameInp.value.trim());
    };
  }
  function uninstallPeerApp(a, btn) {
    var msg = 'CAREFUL: this permanently deletes ' + a.local + ' and all its data. Type "' + a.local + '" to confirm:';
    dialog(msg, { input: true, ok: 'Remove', danger: true }).then(function(word) {
      if ((word || '').trim() !== a.local) return;
      btn.disabled = true;
      btn.textContent = 'removing...';
      peerPost('delete', { app: a.local })
        .then(function() {
          setTimeout(loadPeers, 800);
          setTimeout(loadTiles, 1000);
        });
    });
  }
  // ask a peer for its storefront again, now. Their list only arrives when
  // they change something, so a card that was built while their ship was
  // unreachable — or before their desk had a tile — stays wrong until
  // asked for again.
  function peerRefresh(ship, btn) {
    var orig = btn.textContent;
    btn.disabled = true; btn.textContent = 'refreshing…';
    fetch('/grubbery/tiles/desks/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ship: ship })
    }).then(function(r) {
      if (!r.ok) {
        return r.text().then(function(t) {
          btn.disabled = false; btn.textContent = orig;
          dialog('refresh failed (' + r.status + '): ' + (t || 'no reason given'), { notice: true });
        });
      }
      // the fetch happens in their mirror's own fiber; give it a moment
      setTimeout(loadPeers, 2500);
    }).catch(function() { btn.disabled = false; btn.textContent = orig; });
  }
  function loadPeers() {
    fetch('/grubbery/tiles/desks/peers')
      .then(function(r) { return r.json(); })
      .then(function(groups) {
        peerGroups = groups;
        var box = document.getElementById('peer-lists');
        box.innerHTML = '';
        settlePanel();
        if (!groups.length) {
          box.innerHTML = '<div class="papp-none">no ships yet. search for one above.</div>';
          return;
        }
        groups.forEach(function(g, gi) {
          var div = document.createElement('div');
          var apps = (g.apps || []).map(function(a, ai) {
            var icon = a.icon
              ? '<img class="papp-icon" src="' + escP(a.icon) + '">'
              : '<div class="papp-icon" style="background:' + escP(a.color || '#8558b0') + '"></div>';
            return '<div class="papp">' + icon +
              '<div class="papp-body">' +
                '<div class="papp-title">' + escP(a.title || a.name) + '</div>' +
                // what the desk says about itself, when it ships a tile;
                // the path is what you get when it doesn't
                '<div class="papp-sub">' + escP(a.info || a.path) + '</div>' +
              '</div>' +
              (a.installed
                ? '<button class="papp-get" disabled>Installed</button>' +
                  '<button class="papp-un" data-ug="' + gi + '" data-ua="' + ai + '">uninstall</button>'
                : '<button class="papp-get" data-g="' + gi + '" data-a="' + ai + '">Get</button>') +
            '</div>';
          }).join('');
          div.innerHTML =
            '<div class="peer-head"><b>' + escP(g.ship) + '</b>' +
            '<button class="peer-rf" data-rf="' + escP(g.ship) + '">refresh</button>' +
            '<button class="peer-rm" data-ship="' + escP(g.ship) + '">remove</button></div>' +
            (apps || '<div class="papp-none">nothing published</div>');
          box.appendChild(div);
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-g]'), function(b) {
          b.onclick = function() {
            openInstall(peerGroups[+b.getAttribute('data-g')].apps[+b.getAttribute('data-a')], b);
          };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-ug]'), function(b) {
          b.onclick = function() {
            uninstallPeerApp(peerGroups[+b.getAttribute('data-ug')].apps[+b.getAttribute('data-ua')], b);
          };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-ship]'), function(b) {
          b.onclick = function() { peerDel(b.getAttribute('data-ship')); };
        });
        Array.prototype.forEach.call(box.querySelectorAll('[data-rf]'), function(b) {
          b.onclick = function() { peerRefresh(b.getAttribute('data-rf'), b); };
        });
      })
      .catch(function(e) {
        document.getElementById('peer-lists').innerHTML =
          '<div class="papp-none">failed to load peers: ' + escP(String((e && e.message) || e)) + '</div>';
      });
  }
  var peerContacts = [];
  function loadContacts() {
    fetch('/grubbery/contacts/api/overlays')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        peerContacts = Object.keys(data).map(function(ship) {
          var f = data[ship] || {};
          var nick = (f.nickname && f.nickname.s) || f.nickname || '';
          if (typeof nick !== 'string') nick = '';
          return { ship: ship, nick: nick, sort: nick ? nick.toLowerCase() : ship };
        });
        peerContacts.sort(function(a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; });
      })
      .catch(function() { peerContacts = []; });
  }
  function hideSuggest() {
    document.getElementById('peer-suggest').classList.remove('open');
  }
  function renderSuggest() {
    var box = document.getElementById('peer-suggest');
    var raw = document.getElementById('peer-ship').value.trim();
    if (!raw) { hideSuggest(); return; }
    var q = raw.toLowerCase().replace(/^~/, '');
    var have = {};
    peerGroups.forEach(function(g) { have[g.ship] = true; });
    var matches = peerContacts.filter(function(c) {
      if (have[c.ship]) return false;
      if (!q) return true;
      return c.ship.replace('~', '').indexOf(q) >= 0 || c.nick.toLowerCase().indexOf(q) >= 0;
    }).slice(0, 8);
    if (!matches.length) { hideSuggest(); return; }
    box.innerHTML = matches.map(function(c) {
      return '<div class="psug" data-ship="' + escP(c.ship) + '">' +
        (c.nick ? '<span class="psug-nick">' + escP(c.nick) + '</span>' : '') +
        '<span class="psug-ship">' + escP(c.ship) + '</span></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.psug'), function(row) {
      row.onmousedown = function(e) {
        e.preventDefault();
        document.getElementById('peer-ship').value = row.getAttribute('data-ship');
        hideSuggest();
        peerAdd();
      };
    });
    box.classList.add('open');
  }
  var peerInp = document.getElementById('peer-ship');
  peerInp.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') { hideSuggest(); peerAdd(); }
    if (e.key === 'Escape') hideSuggest();
  });
  peerInp.addEventListener('input', renderSuggest);
  peerInp.addEventListener('focus', renderSuggest);
  peerInp.addEventListener('blur', function() { setTimeout(hideSuggest, 150); });
