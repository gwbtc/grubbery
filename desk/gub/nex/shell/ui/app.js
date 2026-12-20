var API='/grubbery/api';var BALL='apps/shell'; // local tiles live in the shell's own root
  // inbox bell: prioritized notifications panel and home Inbox card
  var NBALL = 'apps/shell/notifications';
  var PS = window.grubberyPermitSummary;
  var bellNotes = [];
  var bellAdvOpen = {};
  var bellAckNote = '';
  var bellFetchSeq = 0;
  var bellRefreshTimer = null;
  var bellLastFocus = null;
  var bellPendingAcks = {};
  var bellPendingClears = {};
  var BELL_PENDING_TTL_MS = 8000;
  var INBOX_DISMISSED_KEY = 'grubbery-inbox-dismissed';

  function loadInboxDismissed() {
    try {
      if (typeof sessionStorage === 'undefined') return {};
      var raw = sessionStorage.getItem(INBOX_DISMISSED_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) { return {}; }
  }
  function saveInboxDismissed() {
    try {
      if (typeof sessionStorage === 'undefined') return;
      var keys = Object.keys(inboxDismissed);
      if (!keys.length) sessionStorage.removeItem(INBOX_DISMISSED_KEY);
      else sessionStorage.setItem(INBOX_DISMISSED_KEY, JSON.stringify(inboxDismissed));
    } catch (e) {}
  }
  var inboxDismissed = loadInboxDismissed();

  var inboxUtil = window.grubberyInboxUtil || {
    SVGS: { inbox: '', check: '', clear: '', close: '', app: '', dm: '', permission: '', system: '' },
    safeUrl: function(u) {
      var s = String(u || '').trim();
      if (!s || /[\u0000-\u0020\u007f"<>\\]/.test(s) || s.slice(0, 2) === '//') return false;
      return !/^[a-z][a-z0-9+.\-]*:/i.test(s) || /^(https?|mailto):/i.test(s);
    },
    safeLocalUrl: function(u) {
      return /^\/(?![/\\])/.test(String(u || '').replace(/[\u0000-\u0020]/g, ''));
    },
    safeNoteUrl: function(n, kind) {
      var u = (n && n.metadata && n.metadata.url) || '';
      if (!u || typeof u !== 'string') return '';
      if (kind === 'permission') return this.safeLocalUrl(u) ? u : '';
      return this.safeUrl(u) ? u : '';
    },
    ago: function(ms) {
      if (!ms || typeof ms !== 'number') return '';
      var s = Math.floor((Date.now() - ms) / 1000);
      if (s < 60) return 'now';
      if (s < 3600) return Math.floor(s / 60) + 'm';
      if (s < 86400) return Math.floor(s / 3600) + 'h';
      return Math.floor(s / 86400) + 'd';
    },
    classify: function(n) { return (n && n.ask) ? 'permission' : 'app'; },
    priorityRank: function(n) { return (n && n.ask) ? 3 : 1; },
    compareNotes: function(a, b) {
      var ra = (a && a.mack != null) ? 1 : 0, rb = (b && b.mack != null) ? 1 : 0;
      if (ra !== rb) return ra - rb;
      return ((b && b.created_ms) || 0) - ((a && a.created_ms) || 0);
    },
    dedupeDashboardUnread: function(unread, asks) {
      var list = Array.isArray(unread) ? unread : [];
      var askApps = Object.create(null);
      (Array.isArray(asks) ? asks : []).forEach(function(a) {
        if (!a) return;
        var k = String(a.app || '').toLowerCase();
        if (k) askApps[k] = true;
      });
      return list.filter(function(n) {
        if (!n) return false;
        var appLow = String(n.app || '').toLowerCase();
        var md = n.metadata || {};
        var isPerm = appLow === 'permissions' || appLow === 'shell' || appLow === 'grubbery' || String(md.category || '').toLowerCase() === 'permission' || /^\/apps\/grubbery\/permits/i.test(String(md.url || ''));
        if (!isPerm) return true;
        var tgt = String(md.target || '').toLowerCase();
        if (tgt && askApps[tgt]) return false;
        var title = String(md.title || '').toLowerCase();
        for (var k in askApps) {
          if (title.indexOf(k) >= 0) return false;
        }
        return true;
      });
    },
    resolveApp: function(n, tiles) {
      var raw = String((n && n.app) || 'Notification');
      var low = raw.toLowerCase();
      var tile = null;
      if (Array.isArray(tiles)) {
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          if (!t) continue;
          if (String(t.name || '').toLowerCase() === low || String(t.title || '').toLowerCase() === low) {
            tile = t;
            break;
          }
        }
      }
      var nm = (tile && tile.title) || raw;
      var img = (tile && tile.image && this.safeLocalUrl(tile.image)) ? tile.image : '';
      return { name: nm, image: img, color: (tile && tile.color) || '', kind: (n && n.ask) ? 'permission' : 'app', svgKind: 'app', initial: (nm.charAt(0) || '?').toUpperCase(), tile: tile };
    },
    formatCopy: function(n, kind, appInfo, ps) {
      var md = (n && n.metadata) || {};
      var nm = (appInfo && appInfo.name) || String((n && n.app) || 'Notification');
      var title = (kind === 'permission') ? (nm + ' wants permissions') : (md.title || nm);
      var sub = md.body || '';
      if (kind === 'permission' && n && n.askData && ps && typeof ps.summarizeAsk === 'function') {
        var sum = ps.summarizeAsk(n.askData);
        if (sum && Array.isArray(sum.items) && sum.items.length) {
          sub = sum.items[0].label + (sum.items.length > 1 ? (' +' + (sum.items.length - 1) + ' more') : '');
        }
      }
      return {
        title: title,
        subtitle: sub,
        badge: '',
        time: (n && !n.ask && n.created_ms) ? this.ago(n.created_ms) : ''
      };
    },
    createIconEl: function(doc, appInfo, kind) {
      var el = doc.createElement('span');
      el.className = 'inbox-icon kind-' + (kind || 'app');
      el.setAttribute('aria-hidden', 'true');
      if (appInfo && appInfo.image && this.safeLocalUrl(appInfo.image)) {
        var img = doc.createElement('img');
        img.src = appInfo.image;
        img.alt = '';
        el.appendChild(img);
      } else {
        el.textContent = (appInfo && appInfo.initial) || '?';
      }
      return el;
    }
  };
  var INBOX_SVGS = inboxUtil.SVGS;

  function getTilesForInbox() {
    return (typeof allTiles !== 'undefined' && Array.isArray(allTiles)) ? allTiles : [];
  }

  function isBellOpen() {
    var bd = document.getElementById('bell-backdrop');
    return !!(bd && bd.classList && bd.classList.contains('open'));
  }

  function pruneBellPending() {
    var now = Date.now();
    Object.keys(bellPendingAcks).forEach(function(id) {
      if (now - bellPendingAcks[id] > BELL_PENDING_TTL_MS) delete bellPendingAcks[id];
    });
    Object.keys(bellPendingClears).forEach(function(id) {
      if (now - bellPendingClears[id] > BELL_PENDING_TTL_MS) delete bellPendingClears[id];
    });
  }

  function applyBellPending(notes) {
    pruneBellPending();
    return notes.filter(function(n) {
      return n && !bellPendingClears[n.id];
    }).map(function(n) {
      if (bellPendingAcks[n.id] && n.mack == null) {
        return Object.assign({}, n, { mack: bellPendingAcks[n.id] });
      }
      return n;
    });
  }

  function focusSiblingRow(containerId, selector, fallbackIndex) {
    var box = document.getElementById(containerId);
    if (!box || !box.querySelectorAll) return;
    var rows = box.querySelectorAll(selector);
    if (rows.length) {
      var idx = Math.min(Math.max(0, fallbackIndex || 0), rows.length - 1);
      var btn = rows[idx].querySelector ? rows[idx].querySelector('button, a') : null;
      if (btn && typeof btn.focus === 'function') btn.focus();
      return;
    }
    var panel = containerId === 'bell-notes' ? document.getElementById('bell-panel') : null;
    if (panel && typeof panel.focus === 'function') panel.focus();
  }

  // Pending permission requests belong in the inbox too. The shell reads the
  // permissions caches directly and lists each unanswered ask as a manual
  // review item below incoming DMs. They are not dismissed by "Mark all as
  // read"; they resolve only when reviewed and approved or frozen.
  function sameRoads(a, b) { return PS.sameRoads(a, b); }
  function roadsOf(x) { return (x || []).map(PS.roadOf); }
  // the asks nobody has ruled on: never approved, or approved against a
  // different declaration than the one standing now. The bell counts these
  // and the tiles warn on them, so the test lives in one place.
  function unansweredAsksResult() {
    return Promise.all([
      fetch('/apps/grubbery/asks.json').then(function(r) {
        if (!r || r.ok === false) throw new Error('asks');
        return r.json();
      }),
      fetch('/apps/grubbery/approved.json').then(function(r) {
        if (!r || r.ok === false) throw new Error('approved');
        return r.json();
      })
    ]).then(function(res) {
      var asks = Array.isArray(res[0]) ? res[0] : [];
      var approved = (res[1] && typeof res[1] === 'object') ? res[1] : {};
      return {
        ok: true,
        items: asks.filter(function(a) { return PS.isAskPending(a, approved[a.app]); })
      };
    }).catch(function() {
      return { ok: false, items: [] };
    });
  }
  function unansweredAsks() {
    return unansweredAsksResult().then(function(r) { return r.items; });
  }
  function pendingAsksResult() {
    return unansweredAsksResult().then(function(res) {
      if (!res.ok) return { ok: false, items: [] };
      return {
        ok: true,
        items: res.items.map(function(a) {
          var sum = PS.summarizeAsk(a);
          return { id: 'ask:' + a.app, app: PS.displayAppName(a.app), created_ms: 0, mack: null, ask: true,
                   askData: a, summary: sum,
                   metadata: { title: 'This app wants to do these things:',
                               body: '',
                               url: '/apps/grubbery/permits?app=' + encodeURIComponent(a.app) } };
        })
      };
    });
  }
  function pendingAsks() {
    return pendingAsksResult().then(function(r) { return r.items; });
  }
  function bellFetch() {
    var seq = ++bellFetchSeq;
    var inboxReq = fetch('/grubbery/ball/' + NBALL + '/inbox.inbox?blot=/json')
      .then(function(r) {
        if (!r || r.ok === false) throw new Error('inbox');
        return r.json();
      })
      .then(function(data) {
        return { ok: Array.isArray(data), items: Array.isArray(data) ? data : [] };
      })
      .catch(function() {
        return { ok: false, items: [] };
      });
    return Promise.all([inboxReq, pendingAsksResult()]).then(function(res) {
      if (seq !== bellFetchSeq) return;
      var inboxRes = res[0];
      var asksRes = res[1];
      if (!inboxRes.ok && !asksRes.ok) return;
      var nextNotes = inboxRes.ok
        ? applyBellPending(inboxRes.items)
        : bellNotes.filter(function(x) { return x && !x.ask; });
      var nextAsks = asksRes.ok
        ? asksRes.items
        : bellNotes.filter(function(x) { return x && !!x.ask; });
      bellNotes = nextAsks.concat(nextNotes);
      // Only prune dismissed IDs when both fetches succeeded so transient errors never drop dismissals.
      if (inboxRes.ok && asksRes.ok) {
        var liveIds = {};
        bellNotes.forEach(function(item) { if (item && item.id) liveIds[item.id] = true; });
        var pruned = false;
        Object.keys(inboxDismissed).forEach(function(k) {
          if (!liveIds[k]) { delete inboxDismissed[k]; pruned = true; }
        });
        if (pruned) saveInboxDismissed();
      }
      bellBadge();
    }).catch(function() {});
  }
  function scheduleBellRefresh() {
    if (bellRefreshTimer) clearTimeout(bellRefreshTimer);
    bellRefreshTimer = setTimeout(function() {
      bellRefreshTimer = null;
      bellFetch().then(function() { if (isBellOpen()) bellRender(); });
    }, 350);
  }
  // asks change when a user grants or an app installs; keep the pip honest
  setInterval(function() { bellFetch().then(function() { if (isBellOpen()) bellRender(); }); }, 60000);

  function bellBadge() {
    var asks = bellNotes.filter(function(x) { return !!x.ask; });
    var rawUnread = bellNotes.filter(function(x) { return !x.ask && x.mack == null; });
    var visibleUnread = inboxUtil.dedupeDashboardUnread(rawUnread, asks, PS);
    var n = asks.length + visibleUnread.length;
    var hasAsks = asks.length > 0;
    var hasDms = visibleUnread.some(function(x) { return inboxUtil.classify(x) === 'dm'; });
    var c = document.getElementById('bell-count');
    if (c) {
      c.textContent = n > 99 ? '99+' : n;
      c.style.display = n ? 'inline-flex' : 'none';
    }
    var bell = document.getElementById('bell');
    if (bell) {
      bell.classList.toggle('live', n > 0);
      bell.classList.toggle('has-asks', hasAsks);
      bell.classList.toggle('has-dms', hasDms);
    }
    if (typeof renderBento === 'function') renderBento();
    if (typeof syncTrinityBar === 'function') syncTrinityBar();
  }

  function bellAgo(ms) { return inboxUtil.ago(ms); }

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
    var appInfo = inboxUtil.resolveApp(n, getTilesForInbox(), PS);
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
      : '<div class="bn-body">No extra permissions requested.</div>';
    d.innerHTML =
      '<div class="bn-ask-body">' +
        '<div class="bn-ask-top">' +
          '<span class="bn-ask-icon-slot"></span>' +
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
    var iconSlot = d.querySelector('.bn-ask-icon-slot');
    if (iconSlot) {
      iconSlot.appendChild(inboxUtil.createIconEl(document, appInfo, 'permission', typeof isLightColor === 'function' ? isLightColor : null));
    }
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

  function renderBellNoteRow(n, tiles, rowIdx) {
    var md = n.metadata || {};
    var acked = n.mack != null;
    var kind = inboxUtil.classify(n);
    var appInfo = inboxUtil.resolveApp(n, tiles, PS);
    var copy = inboxUtil.formatCopy(n, kind, appInfo, PS);

    var d = document.createElement('div');
    d.className = 'bn' + (acked ? ' acked' : '') + ' kind-' + kind;
    d.dataset.noteId = String(n.id || '');
    d.dataset.kind = kind;

    var mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'bn-main';
    mainBtn.onclick = function() {
      if (!acked) bellAck(n.id);
      var targetUrl = inboxUtil.safeNoteUrl ? inboxUtil.safeNoteUrl(n, kind) : (md.url && safeUrl(md.url) ? md.url : '');
      if (targetUrl) window.open(targetUrl, '_blank', 'noopener');
    };
    mainBtn.appendChild(inboxUtil.createIconEl(document, appInfo, kind, typeof isLightColor === 'function' ? isLightColor : null));

    var body = document.createElement('span');
    body.className = 'bn-content';

    var top = document.createElement('span');
    top.className = 'bn-top';
    var appEl = document.createElement('span');
    appEl.className = 'bn-app' + (kind === 'dm' ? ' is-dm' : '');
    appEl.textContent = appInfo.name;
    top.appendChild(appEl);
    if (copy.badge) {
      var bdg = document.createElement('span');
      bdg.className = 'inbox-badge is-' + kind;
      bdg.textContent = copy.badge;
      top.appendChild(bdg);
    }
    if (copy.time) {
      var tm = document.createElement('span');
      tm.className = 'bn-time';
      tm.textContent = copy.time;
      top.appendChild(tm);
    }
    body.appendChild(top);

    var titleEl = document.createElement('span');
    titleEl.className = 'bn-title';
    titleEl.textContent = copy.title;
    body.appendChild(titleEl);

    if (copy.subtitle) {
      var subEl = document.createElement('span');
      subEl.className = 'bn-body';
      subEl.textContent = copy.subtitle;
      body.appendChild(subEl);
    }
    mainBtn.appendChild(body);
    d.appendChild(mainBtn);

    var acts = document.createElement('div');
    acts.className = 'bn-acts';
    if (!acked) {
      var readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'inbox-act inbox-act-read';
      readBtn.dataset.action = 'read';
      readBtn.title = 'Mark as read';
      readBtn.setAttribute('aria-label', 'Mark as read: ' + copy.title);
      readBtn.textContent = 'Mark as read';
      readBtn.onclick = function(e) {
        e.stopPropagation();
        bellAck(n.id);
        focusSiblingRow('bell-notes', '.bn', rowIdx);
      };
      acts.appendChild(readBtn);
    }
    var clrBtn = document.createElement('button');
    clrBtn.type = 'button';
    clrBtn.className = 'inbox-act inbox-act-clear';
    clrBtn.dataset.action = 'clear';
    clrBtn.title = 'Clear';
    clrBtn.setAttribute('aria-label', 'Clear: ' + copy.title);
    clrBtn.textContent = 'Clear';
    clrBtn.onclick = function(e) {
      e.stopPropagation();
      bellClear(n.id);
      focusSiblingRow('bell-notes', '.bn', rowIdx);
    };
    acts.appendChild(clrBtn);

    d.appendChild(acts);
    return d;
  }

  function bellRender() {
    var el = document.getElementById('bell-notes');
    if (!el) return;
    el.innerHTML = '';
    var tiles = getTilesForInbox();
    var asks = bellNotes.filter(function(n) { return !!n.ask; })
      .sort(function(a, b) { return String(a.app || '').localeCompare(String(b.app || '')); });
    var notes = bellNotes.filter(function(n) { return !n.ask; })
      .sort(inboxUtil.compareNotes);

    var dedupedUnread = inboxUtil.dedupeDashboardUnread(
      notes.filter(function(n) { return n.mack == null; }),
      asks,
      PS
    );
    var unreadDms = dedupedUnread.filter(function(n) { return inboxUtil.classify(n) === 'dm'; });
    var unreadOther = dedupedUnread.filter(function(n) { return inboxUtil.classify(n) !== 'dm'; });
    var readNotes = notes.filter(function(n) { return n.mack != null; });

    var anyUnacked = unreadDms.length > 0 || unreadOther.length > 0;
    var anyAcked = readNotes.length > 0;
    var ackBtn = document.getElementById('bell-ack-all');
    if (ackBtn) {
      ackBtn.style.display = anyUnacked ? '' : 'none';
      ackBtn.title = asks.length
        ? 'Marks notifications as read. Permission requests require manual review.'
        : 'Mark all notifications as read';
    }
    var clrBtn = document.getElementById('bell-clear-read');
    if (clrBtn) clrBtn.style.display = anyAcked ? '' : 'none';
    var clrAllBtn = document.getElementById('bell-clear-all');
    if (clrAllBtn) clrAllBtn.style.display = notes.length ? '' : 'none';

    if (!asks.length && !notes.length) {
      el.innerHTML = '<div class="bn-empty">No notifications</div>';
      return;
    }
    if (bellAckNote && asks.length) {
      var banner = document.createElement('div');
      banner.className = 'bn-ack-note';
      banner.textContent = bellAckNote;
      el.appendChild(banner);
    }

    function addSectionHead(title, count, sub, extraCls) {
      var head = document.createElement('div');
      head.className = 'bn-sec-head' + (extraCls ? (' ' + extraCls) : '');
      head.innerHTML =
        '<div class="bn-sec-title">' + esc(title) +
          (count != null ? ' <span class="bn-sec-count">' + count + '</span>' : '') +
        '</div>' +
        (sub ? '<div class="bn-sec-sub">' + esc(sub) + '</div>' : '');
      el.appendChild(head);
    }

    var renderedAny = false;
    var rowIdx = 0;
    // 1. Incoming DMs / chat messages ALWAYS at the very top
    if (unreadDms.length) {
      addSectionHead('Direct messages', unreadDms.length, '', 'bn-sec-dm');
      unreadDms.forEach(function(n) { el.appendChild(renderBellNoteRow(n, tiles, rowIdx++)); });
      renderedAny = true;
    }
    // 2. Unread app & system notifications
    if (unreadOther.length) {
      if (renderedAny || asks.length || readNotes.length) {
        addSectionHead('Notifications', unreadOther.length, '', renderedAny ? 'bn-sec-notes' : '');
      }
      unreadOther.forEach(function(n) { el.appendChild(renderBellNoteRow(n, tiles, rowIdx++)); });
      renderedAny = true;
    }
    // 3. Pending permission requests (below DMs & active messages)
    if (asks.length) {
      addSectionHead(
        'Permission requests',
        asks.length,
        'Manual approval required. Ignored by \u201cMark all as read\u201d.',
        renderedAny ? 'bn-sec-notes' : ''
      );
      asks.forEach(function(n) { el.appendChild(renderAskCard(n)); rowIdx++; });
      renderedAny = true;
    }
    // 4. Read history at the bottom
    if (readNotes.length) {
      if (renderedAny) addSectionHead('Read', readNotes.length, '', 'bn-sec-notes');
      readNotes.forEach(function(n) { el.appendChild(renderBellNoteRow(n, tiles, rowIdx++)); });
    }
  }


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
    return fetch(API + '/poke/' + NBALL + '/main.sig?blot=/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then(function(r) { return !!(r && r.ok !== false); }, function() { return false; })
      .then(function(ok) {
        if (!cb) return ok;
        try { cb(ok); } catch (e) {}
        return ok;
      });
  }

  // profile: who this ship is. The @p for now; the panel is where a filled-in
  // profile, and the choice of who it is published to, will live.
  var profShip = '';
  // the gear: Settings, a menu of the ship's own controls, and the ship
  function openSettings() {
    setMenu();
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
          .then(function(f) { meRender(f || {}); say('saved'); loadShipAvatar(); });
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
    }).catch(function() { msg.textContent = 'not saved'; });
  }
  function copyShip() {
    if (!profShip) return;
    var say = function(t) { document.getElementById('prof-copied').textContent = t; };
    if (navigator.clipboard) navigator.clipboard.writeText(profShip).then(function() { say('copied'); }, function() { say('could not copy'); });
    else say('could not copy');
  }

  function activeFocusEl() {
    if (typeof document === 'undefined') return null;
    var el = document.activeElement || null;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  function openBell(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (isBellOpen()) {
      bellFetch().then(function() { if (isBellOpen()) bellRender(); });
      return;
    }
    bellLastFocus = activeFocusEl();
    var bd = document.getElementById('bell-backdrop');
    if (bd) bd.classList.add('open');
    bellRender();
    var panel = document.getElementById('bell-panel');
    if (panel && typeof panel.focus === 'function') panel.focus();
    bellFetch().then(function() { if (isBellOpen()) bellRender(); });
  }
  function closeBell(e) {
    if (e.target === document.getElementById('bell-backdrop')) closeBellNow();
  }
  function closeBellNow() {
    bellAckNote = '';
    var bd = document.getElementById('bell-backdrop');
    if (bd) bd.classList.remove('open');
    var prev = bellLastFocus;
    bellLastFocus = null;
    var stillAttached = prev && (
      typeof prev.isConnected === 'boolean'
        ? prev.isConnected
        : (document.body && typeof document.body.contains === 'function' ? document.body.contains(prev) : true)
    );
    if (stillAttached && typeof prev.focus === 'function') {
      prev.focus();
    } else {
      var fallback = document.getElementById('bell') || document.getElementById('trinity-bar');
      if (fallback && typeof fallback.focus === 'function') fallback.focus();
    }
  }
  function trapDialogFocus(e, panelId) {
    var panel = document.getElementById(panelId);
    if (!panel || !panel.querySelectorAll) return;
    var all = Array.prototype.slice.call(panel.querySelectorAll('button, a, input, textarea, select, [tabindex]'));
    var focusables = all.filter(function(el) {
      if (!el || el.disabled || el.hidden) return false;
      if (el.getAttribute && el.getAttribute('tabindex') === '-1') return false;
      if (el.style && el.style.display === 'none') return false;
      var cur = el.parentNode;
      while (cur && cur !== panel) {
        if (cur.hidden || (cur.style && cur.style.display === 'none')) return false;
        cur = cur.parentNode;
      }
      return true;
    });
    if (!focusables.length) {
      if (e.preventDefault) e.preventDefault();
      if (typeof panel.focus === 'function') panel.focus();
      return;
    }
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var curEl = activeFocusEl();
    if (e.shiftKey) {
      if (curEl === first || curEl === panel || focusables.indexOf(curEl) < 0) {
        if (e.preventDefault) e.preventDefault();
        if (typeof last.focus === 'function') last.focus();
      }
    } else if (curEl === last || focusables.indexOf(curEl) < 0) {
      if (e.preventDefault) e.preventDefault();
      if (typeof first.focus === 'function') first.focus();
    }
  }
  function trapBellFocus(e) {
    if (!e || e.key !== 'Tab' || !isBellOpen() || hasTopOverlayOpen()) return;
    trapDialogFocus(e, 'bell-panel');
  }
  function trapDialerFocus(e) {
    var back = document.getElementById('dialer-backdrop');
    if (!e || e.key !== 'Tab' || !back || !back.classList.contains('open')) return;
    trapDialogFocus(e, 'dialer-panel');
  }
  function bellClear(id) {
    ++bellFetchSeq;
    var idx = -1;
    var removed = null;
    for (var i = 0; i < bellNotes.length; i++) {
      if (bellNotes[i] && bellNotes[i].id === id && !bellNotes[i].ask) {
        idx = i;
        removed = bellNotes[i];
        break;
      }
    }
    bellPendingClears[id] = Date.now();
    if (idx >= 0) {
      bellNotes.splice(idx, 1);
      if (inboxDismissed[id]) { delete inboxDismissed[id]; saveInboxDismissed(); }
      bellBadge();
      if (isBellOpen()) bellRender();
    }
    bellPoke({ action: 'clear', id: id }, function(ok) {
      if (!ok) {
        delete bellPendingClears[id];
        if (removed && !bellNotes.some(function(x) { return x && x.id === id; })) {
          bellNotes.splice(Math.min(idx, bellNotes.length), 0, removed);
          bellBadge();
          if (isBellOpen()) bellRender();
        }
      } else {
        scheduleBellRefresh();
      }
    });
  }

  function bellAck(id) {
    ++bellFetchSeq;
    var item = null;
    for (var i = 0; i < bellNotes.length; i++) {
      if (bellNotes[i] && bellNotes[i].id === id && !bellNotes[i].ask) {
        item = bellNotes[i];
        break;
      }
    }
    var prevMack = item ? item.mack : null;
    var now = Date.now();
    bellPendingAcks[id] = now;
    if (item && item.mack == null) {
      item.mack = now;
      if (inboxDismissed[id]) { delete inboxDismissed[id]; saveInboxDismissed(); }
      bellBadge();
      if (isBellOpen()) bellRender();
    }
    bellPoke({ action: 'ack', id: id }, function(ok) {
      if (!ok) {
        delete bellPendingAcks[id];
        for (var j = 0; j < bellNotes.length; j++) {
          if (bellNotes[j] && bellNotes[j].id === id && !bellNotes[j].ask) {
            bellNotes[j].mack = prevMack;
            break;
          }
        }
        bellBadge();
        if (isBellOpen()) bellRender();
        bellFetch().then(function() { if (isBellOpen()) bellRender(); });
      } else {
        scheduleBellRefresh();
      }
    });
  }
  function idFilterMap(ids) {
    if (!Array.isArray(ids)) return null;
    var map = {};
    ids.forEach(function(id) { if (id) map[id] = true; });
    return map;
  }
  function bellAckAll(onlyIds) {
    var allow = idFilterMap(onlyIds);
    var un = bellNotes.filter(function(n) {
      return n.mack == null && !n.ask && (!allow || allow[n.id]);
    });
    var hasAsks = bellNotes.some(function(n) { return !!n.ask; });
    var left = un.length;
    if (!left) return;
    ++bellFetchSeq;
    var now = Date.now();
    var dismissedChanged = false;
    un.forEach(function(n) {
      n.mack = now;
      bellPendingAcks[n.id] = now;
      if (inboxDismissed[n.id]) { delete inboxDismissed[n.id]; dismissedChanged = true; }
    });
    if (dismissedChanged) saveInboxDismissed();
    if (hasAsks) {
      bellAckNote = 'Marked as read. Permission requests require manual review.';
    }
    bellBadge();
    if (isBellOpen()) bellRender();
    var anyFailed = false;
    un.forEach(function(n) {
      bellPoke({ action: 'ack', id: n.id }, function(ok) {
        if (!ok) {
          anyFailed = true;
          delete bellPendingAcks[n.id];
        }
        if (--left <= 0) {
          if (anyFailed) bellFetch().then(function() { if (isBellOpen()) bellRender(); });
          else scheduleBellRefresh();
        }
      });
    });
  }
  function bellClearRead() {
    var read = bellNotes.filter(function(n) { return n.mack != null && !n.ask; });
    if (!read.length) return;
    ++bellFetchSeq;
    var removeIds = {};
    var now = Date.now();
    var dismissedChanged = false;
    read.forEach(function(n) {
      removeIds[n.id] = true;
      bellPendingClears[n.id] = now;
      if (inboxDismissed[n.id]) { delete inboxDismissed[n.id]; dismissedChanged = true; }
    });
    if (dismissedChanged) saveInboxDismissed();
    bellNotes = bellNotes.filter(function(n) { return !removeIds[n.id]; });
    bellBadge();
    if (isBellOpen()) bellRender();
    var i = 0;
    var anyFailed = false;
    function next(ok) {
      if (ok === false) {
        anyFailed = true;
        if (i > 0) delete bellPendingClears[read[i - 1].id];
      }
      if (i >= read.length) {
        if (anyFailed) bellFetch().then(function() { if (isBellOpen()) bellRender(); });
        else scheduleBellRefresh();
        return;
      }
      bellPoke({ action: 'clear', id: read[i++].id }, next);
    }
    next();
  }
  function confirmBellClear(msg) {
    if (typeof dialog === 'function') return dialog(msg, { ok: 'Clear', danger: true });
    if (typeof confirm === 'function') return Promise.resolve(!!confirm(msg));
    return Promise.resolve(true);
  }
  function bellClearAll(onlyUnread, onlyIds) {
    var allow = idFilterMap(onlyIds);
    var targets = bellNotes.filter(function(n) {
      return !n.ask && (!onlyUnread || n.mack == null) && (!allow || allow[n.id]);
    });
    if (!targets.length) return;
    var unreadCount = targets.filter(function(n) { return n.mack == null; }).length;
    var execute = function() {
      ++bellFetchSeq;
      var removeIds = {};
      var now = Date.now();
      var dismissedChanged = false;
      targets.forEach(function(n) {
        removeIds[n.id] = true;
        bellPendingClears[n.id] = now;
        if (inboxDismissed[n.id]) { delete inboxDismissed[n.id]; dismissedChanged = true; }
      });
      if (dismissedChanged) saveInboxDismissed();
      bellNotes = bellNotes.filter(function(n) { return !removeIds[n.id]; });
      bellBadge();
      if (isBellOpen()) bellRender();
      var i = 0;
      var anyFailed = false;
      function next(ok) {
        if (ok === false) {
          anyFailed = true;
          if (i > 0) delete bellPendingClears[targets[i - 1].id];
        }
        if (i >= targets.length) {
          if (anyFailed) bellFetch().then(function() { if (isBellOpen()) bellRender(); });
          else scheduleBellRefresh();
          return;
        }
        bellPoke({ action: 'clear', id: targets[i++].id }, next);
      }
      next();
    };
    if (unreadCount > 0) {
      var label = onlyUnread
        ? ('Clear ' + unreadCount + ' unread notification' + (unreadCount === 1 ? '' : 's') + '? This cannot be undone.')
        : ('Clear all ' + targets.length + ' notifications (' + unreadCount + ' unread)? This cannot be undone.');
      confirmBellClear(label).then(function(yes) { if (yes) execute(); });
      return;
    }
    execute();
  }
  function inboxCloseItem(id) {
    if (!id) return;
    inboxDismissed[id] = true;
    saveInboxDismissed();
    if (typeof renderBento === 'function') renderBento();
  }
  function inboxCloseCard(ids) {
    (ids || []).forEach(function(id) { if (id) inboxDismissed[id] = true; });
    saveInboxDismissed();
    if (typeof renderBento === 'function') renderBento();
  }
  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // urls from notifications, tiles and desks are remote: http(s), mailto or relative only
  function safeUrl(u) { return inboxUtil.safeUrl(u); }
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
    if (typeof data.empty === 'string') clean.empty = data.empty;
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
      var seen = Object.create(null), out = [];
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
      var m = Object.create(null);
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
    var wBadge = !(t.root && needsGrant[t.root]) && !t.suspended && widgetData[t.name] && widgetData[t.name].badge;
    if (wBadge && wBadge.text) {
      var chip = document.createElement('span');
      chip.className = 'tile-chip' + toneClass(wBadge.tone);
      chip.textContent = String(wBadge.text);
      lbl.appendChild(chip);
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
    if (t.suspended) {
      d.classList.add('suspended');
      var susp = document.createElement('span');
      susp.className = 'tile-suspended';
      susp.textContent = 'Suspended';
      lbl.appendChild(susp);
    }
    d.appendChild(lbl);

    var acts = document.createElement('div');
    acts.className = 'tile-actions';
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
    var tip = (t.title && t.info)
      ? (t.title + ' \u00b7 ' + t.info)
      : (t.info || t.title || t.name || '');
    if (t.href && safeUrl(t.href)) {
      var a = document.createElement('a');
      a.className = 'tile-link';
      a.draggable = false;
      a.href = t.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.setAttribute('aria-label', t.title || t.name || '');
      if (tip) a.title = tip;
      a.onclick = function(e) {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      d.appendChild(a);
    } else if (tip) {
      d.title = tip;
    }
    return d;
  }

  // suites: a desk is a thing in the launcher, not just a source of loose
  // tiles. One card per installed desk, drawn from the tile.json at the
  // root of its /code — the same card a peer sees of it in our storefront
  // — and clicking it opens the tiles that desk installed, in a row
  // beneath it. A desk whose apps are not up yet still gets a card, which
  // is how you find out you installed something that never started.
  // launcher preferences, kept on the ship (see +read-launcher). The page
  // never holds the defaults: what the endpoint answers IS the setting.
  var prefs = {};
  var prefFlushInFlight = false;
  var prefPendingPatch = null;
  var prefsFromCache = false;
  var pendingPinDeltas = [];
  var asksInFlight = false;
  function getPinned() { return tileLayout.cleanNames(prefs.pinned); }
  function getOrder() { return tileLayout.cleanNames(prefs.order); }
  function isTilePinned(name) { return tileLayout.isPinned(name, prefs.pinned); }
  var widgetData = Object.create(null);  // tile name -> parsed widget.json payload
  var widgetDateKey = '';
  var cmdQuery = '';
  var pendingWidgetRepaint = false;

  function applyTheme(theme, skipBroadcast) {
    var dark = theme === 'dark';
    if (typeof document !== 'undefined' && document.documentElement) {
      if (dark) document.documentElement.setAttribute('data-theme', 'dark');
      else document.documentElement.removeAttribute('data-theme');
    }
    try { localStorage.setItem('grubbery-theme', dark ? 'dark' : 'light'); } catch (e) {}
    if (!skipBroadcast && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      try { window.dispatchEvent(new CustomEvent('grubbery-theme-sync', { detail: { theme: dark ? 'dark' : 'light' } })); } catch (e) {}
    }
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
  var CMD_RESULT_LIMIT = 50;
  var CMD_CACHE_TTL_MS = 60000;
  var CMD_ERR_BACKOFF_MS = 15000;
  var cmdDropdownDismissed = false;
  var cmdResultItems = [];
  var cmdActiveIdx = 0;
  var cmdActiveKey = null;
  var cmdResultsSig = '';
  function enrichStockItem(it) {
    var name = String((it && it.name) || '');
    var title = (it && it.title) || name;
    var info = (it && it.info) || (it && it.repo ? (it.repo + (it.ref ? ' \u00b7 ' + it.ref : '')) : '');
    var rawColor = String((it && it.color) || '').trim();
    var color = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(rawColor) ? rawColor : '#4c51bf';
    var rawHref = String((it && it.href) || '').trim();
    var href = /^\/(?![/\\])/.test(rawHref) ? rawHref : '';
    return {
      name: name,
      title: title,
      info: info,
      category: (it && it.category) || '',
      color: color,
      href: href,
      icon: '',
      setup: (it && it.setup) || 'offer',
      synced: !!(it && it.synced),
      repo: (it && it.repo) || '',
      ref: (it && it.ref) || ''
    };
  }
  var cmdStockCache = null;
  var cmdStockCacheAt = 0;
  var cmdStockPending = null;
  var cmdContactsFastCache = null;
  var cmdContactsFastAt = 0;
  var cmdContactsFastFailAt = 0;
  var cmdContactsFastPending = null;
  var dialerTlonAllFailAt = 0;
  var cmdLatticePagesCache = null;
  var cmdLatticePagesAt = 0;
  var cmdLatticePagesPending = null;
  var cmdLatticeSearchCache = Object.create(null);
  var cmdLatticeSearchKeys = [];
  var cmdLatticeSearchTimer = null;
  var cmdLatticeSearchSeq = 0;
  var cmdLatticeSearchAbort = null;
  var cmdLatticeLiveHits = [];
  var cmdLatticeLiveQuery = '';
  var cmdCopiedTimer = null;
  var cmdCopiedKey = '';
  var cmdTlonAllMergeAttached = false;
  var cmdTlonAllMerged = false;

  function announceCmdLive(msg) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('cmd-live');
    if (!el) return;
    el.textContent = '';
    el.textContent = String(msg || '');
  }

  var CMD_ICONS = {
    calc: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11.01"/><line x1="12" y1="11" x2="12" y2="11.01"/><line x1="16" y1="11" x2="16" y2="11.01"/><line x1="8" y1="15" x2="8" y2="15.01"/><line x1="12" y1="15" x2="12" y2="15.01"/><line x1="16" y1="15" x2="16" y2="15.01"/><line x1="8" y1="19" x2="16" y2="19"/></svg>',
    jump: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    command: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
    person: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    today: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    inbox: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    lattice: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    stock: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
  };

  // Pure non-AI command-bar utilities: prefix routing, safe calculator (no eval),
  // direct path/URL jumps, built-in shell commands, Today/Inbox/Catalog/Lattice matching.
  var cmdUtil = (function() {
    function parsePrefix(raw) {
      var s = String(raw || '').trim();
      if (!s) return { mode: 'all', query: '', scopeFilter: 'all' };
      if (s.charAt(0) === '?') {
        var qAsk = s.slice(1).trim();
        return { mode: qAsk ? 'ask' : 'all', query: qAsk || s, scopeFilter: 'all' };
      }
      if (s.charAt(0) === '>') {
        return { mode: 'command', query: s.slice(1).trim(), scopeFilter: 'all' };
      }
      var mCall = /^call\s+(.+)$/i.exec(s);
      if (mCall) {
        return { mode: 'call', query: mCall[1].trim(), scopeFilter: 'all' };
      }
      var mWiki = /^(wiki|notes?|memory|mem)\s+(.+)$/i.exec(s);
      if (mWiki) {
        var kw = mWiki[1].toLowerCase();
        var scope = (kw === 'memory' || kw === 'mem') ? 'memory' : (kw === 'wiki' ? 'wiki' : 'all');
        return { mode: 'lattice', query: mWiki[2].trim(), scopeFilter: scope };
      }
      return { mode: 'all', query: s, scopeFilter: 'all' };
    }

    // Strict recursive-descent arithmetic evaluator (no eval/Function, bounded depth).
    function evalMath(raw) {
      var s = String(raw || '').trim();
      if (!s || s.length > 120) return null;
      // Reject dates, phone-like strings, IPv4 addresses, hex literals, bare unspaced
      // number runs joined only by '-' or '/' (24/7, 9-5, 555-1234, +1-800-555-1234,
      // 12/25/2026, 2024-25), and Urbit @p/paths. Spaced expressions like "24 / 7" evaluate.
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) return null;
      if (/^\+?\d{1,3}[\s.-]\d{3}[\s.-]\d{4}$/.test(s)) return null;
      if (/^\d+\.\d+\.\d+/.test(s)) return null;
      if (/\b0[xX][0-9a-fA-F]/.test(s)) return null;
      if (/^\+?\d+(?:\.\d+)?(?:[-\/]\d+(?:\.\d+)?)+$/.test(s)) return null;
      if (s.indexOf('~') >= 0 || s.indexOf('://') >= 0 || s.charAt(0) === '/') return null;

      // Normalize unicode multiply/divide and standalone 'x' between numbers/parens
      var norm = s
        .replace(/[\u00d7\u2217]/g, '*')
        .replace(/\u00f7/g, '/')
        .replace(/([0-9)\s])\s*[xX]\s*(?=[$0-9(+-])/g, '$1*')
        .replace(/,/g, '');

      // Must contain at least one binary operator so bare numbers don't trigger calc
      if (!/[+\-*/%^]/.test(norm)) return null;
      if (!/^[\s$0-9.+\-*/%^()]+$/.test(norm)) return null;

      var hasDollar = norm.indexOf('$') >= 0;
      var tokens = [];
      var i = 0;
      var opCount = 0;
      while (i < norm.length) {
        var ch = norm.charAt(i);
        if (ch === ' ' || ch === '\t') { i++; continue; }
        if (ch === '$') {
          i++;
          if (i >= norm.length || !/[0-9.]/.test(norm.charAt(i))) return null;
        }
        ch = norm.charAt(i);
        if ((ch >= '0' && ch <= '9') || ch === '.') {
          var start = i;
          var dots = 0;
          while (i < norm.length && ((norm.charAt(i) >= '0' && norm.charAt(i) <= '9') || norm.charAt(i) === '.')) {
            if (norm.charAt(i) === '.') dots++;
            if (dots > 1) return null;
            i++;
          }
          var numStr = norm.slice(start, i);
          if (numStr === '.') return null;
          var num = Number(numStr);
          if (!isFinite(num)) return null;
          tokens.push({ t: 'num', v: num });
          continue;
        }
        if ('+-*/%^()'.indexOf(ch) >= 0) {
          if (ch !== '(' && ch !== ')') opCount++;
          tokens.push({ t: 'op', v: ch });
          i++;
          continue;
        }
        return null;
      }
      if (!tokens.length || opCount === 0) return null;
      // Reject bare unary number like "-5" or "+42" with no actual calculation
      if (tokens.length === 2 && tokens[0].t === 'op' && (tokens[0].v === '+' || tokens[0].v === '-') && tokens[1].t === 'num') {
        return null;
      }

      var pos = 0;
      var depth = 0;
      var peek = function() { return tokens[pos] || null; };
      var take = function() { return tokens[pos++] || null; };

      function parseExpr() {
        var left = parseTerm();
        if (left === null) return null;
        while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
          var op = take().v;
          var right = parseTerm();
          if (right === null) return null;
          left = op === '+' ? (left + right) : (left - right);
          if (!isFinite(left)) return null;
        }
        return left;
      }

      function parseTerm() {
        var left = parseUnary();
        if (left === null) return null;
        while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/' || peek().v === '%')) {
          var op = take().v;
          var right = parseUnary();
          if (right === null) return null;
          if ((op === '/' || op === '%') && right === 0) return null;
          left = op === '*' ? (left * right) : (op === '/' ? (left / right) : (left % right));
          if (!isFinite(left)) return null;
        }
        return left;
      }

      function parseUnary() {
        if (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
          if (++depth > 16) return null;
          var op = take().v;
          var v = parseUnary();
          depth--;
          if (v === null) return null;
          return op === '-' ? -v : v;
        }
        return parsePower();
      }

      function parsePower() {
        var base = parsePrimary();
        if (base === null) return null;
        if (peek() && peek().t === 'op' && peek().v === '^') {
          take();
          var exp = parseUnary();
          if (exp === null || Math.abs(exp) > 1000) return null;
          var res = Math.pow(base, exp);
          if (!isFinite(res)) return null;
          return res;
        }
        return base;
      }

      function parsePrimary() {
        var tok = peek();
        if (!tok) return null;
        if (tok.t === 'num') {
          take();
          return tok.v;
        }
        if (tok.t === 'op' && tok.v === '(') {
          if (++depth > 16) return null;
          take();
          var val = parseExpr();
          if (val === null || !peek() || peek().t !== 'op' || peek().v !== ')') return null;
          take();
          depth--;
          return val;
        }
        return null;
      }

      var result = parseExpr();
      if (result === null || pos !== tokens.length || !isFinite(result)) return null;
      if (Object.is(result, -0)) result = 0;

      var cleanNum = Number.isSafeInteger(result) ? result : Number(result.toPrecision(15));
      var copyText;
      var display;
      if (hasDollar) {
        var absVal = Math.abs(cleanNum);
        var fixed = absVal.toFixed(2);
        var parts = fixed.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        display = (cleanNum < 0 ? '-$' : '$') + parts.join('.');
        copyText = (cleanNum < 0 ? '-$' : '$') + fixed;
      } else {
        copyText = String(cleanNum);
        var strParts = copyText.split('.');
        if (strParts[0].indexOf('e') < 0 && strParts[0].indexOf('E') < 0) {
          strParts[0] = strParts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
          display = strParts.join('.');
        } else {
          display = copyText;
        }
      }
      return { value: cleanNum, display: display, copyText: copyText, expr: s };
    }

    function parseDirectJump(raw, safeUrlFn, safeLocalFn) {
      var s = String(raw || '').trim();
      if (!s || /[\u0000-\u0020\u007f"<>\\]/.test(s)) return null;
      if (s.charAt(0) === '/') {
        if (s.length < 2 || s.slice(0, 2) === '//') return null;
        if (typeof safeLocalFn === 'function' && !safeLocalFn(s)) return null;
        return { kind: 'jump', href: s, title: s, subtitle: 'Open ship path', badge: 'Path' };
      }
      if (/^https?:\/\/[^/\s?#]+/i.test(s)) {
        if (typeof safeUrlFn === 'function' && !safeUrlFn(s)) return null;
        return { kind: 'jump', href: s, title: s, subtitle: 'Open URL in new tab', badge: 'URL' };
      }
      return null;
    }

    function buildCommands(isDark) {
      return [
        { id: 'call', title: 'Call someone', subtitle: 'Open voice dialer & search contacts', keywords: 'call phone dial voice trunk ring', badge: 'Action' },
        { id: 'install', title: 'Install app', subtitle: 'Browse Recommended apps or install from a ship', keywords: 'install get add app store catalog desks', badge: 'Action' },
        { id: 'theme', title: isDark ? 'Switch to light mode' : 'Switch to dark mode', subtitle: 'Toggle shell appearance immediately', keywords: 'theme dark light mode appearance color', badge: 'Toggle' },
        { id: 'settings', title: 'Settings & profile', subtitle: 'Account, assistant name, update policy', keywords: 'settings preferences account profile assistant', badge: 'Action' },
        { id: 'permits', title: 'Permissions', subtitle: 'Review and approve app permissions', keywords: 'permits permissions grants weir approve access', href: '/apps/grubbery/permits', badge: 'Open' },
        { id: 'contacts', title: 'Contacts & profile', subtitle: 'Manage your people, overlays, and facets', keywords: 'contacts people address book friends facets', href: '/grubbery/contacts', badge: 'Open' },
        { id: 'inbox', title: 'Inbox & notifications', subtitle: 'View unread notifications and alerts', keywords: 'inbox notifications bell alerts messages unread', href: '/grubbery/inbox', badge: 'Open' },
        { id: 'groups', title: 'Usergroups', subtitle: 'Manage sharing groups and peers', keywords: 'groups usergroups peers sharing friends', href: '/apps/grubbery/peers/usergroups', badge: 'Open' },
        { id: 'drawer', title: 'App Drawer', subtitle: 'View all apps, utilities, pins, and hidden tiles', keywords: 'drawer apps all pinned hidden launcher matrix', badge: 'Action' },
        { id: 'pin-link', title: 'Pin a custom link', subtitle: 'Add a URL or path tile to Home', keywords: 'pin link bookmark add tile custom url', badge: 'Action' },
        { id: 'explorer', title: 'Namespace Explorer', subtitle: 'Browse and edit files in the ship ball', keywords: 'explorer files ball namespace tree editor', href: '/grubbery/explorer', badge: 'Open' },
        { id: 'nautilus', title: 'Nautilus terminal', subtitle: 'Open ship terminal & gmux workspaces', keywords: 'nautilus terminal console shell gmux dojo', href: '/grubbery/nautilus', badge: 'Open' }
      ];
    }

    function matchCommands(query, isDark, isExplicitMode, scoreFn) {
      var cmds = buildCommands(isDark);
      var q = String(query || '').trim().toLowerCase();
      if (!q) return isExplicitMode ? cmds : [];
      var scored = [];
      for (var i = 0; i < cmds.length; i++) {
        var c = cmds[i];
        var st = scoreFn(q, c.title, true, isExplicitMode || q.length >= 3);
        var sk = -1;
        var kws = c.keywords.split(' ');
        for (var j = 0; j < kws.length; j++) {
          var ks = scoreFn(q, kws[j], true, false);
          if (ks > sk) sk = ks;
        }
        var best = Math.max(st, sk >= 0 ? (sk - 15) : -1);
        if (best >= (isExplicitMode ? 10 : 360)) {
          scored.push({ cmd: c, score: best });
        }
      }
      scored.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.cmd.title.localeCompare(b.cmd.title);
      });
      return scored.slice(0, isExplicitMode ? 12 : 4).map(function(x) {
        return {
          kind: 'command',
          id: x.cmd.id,
          title: x.cmd.title,
          subtitle: x.cmd.subtitle,
          href: x.cmd.href || '',
          badge: x.cmd.badge,
          score: x.score
        };
      });
    }

    function matchWidgetItems(widgetsMap, tilesMap, query, scoreFn, safeUrlFn) {
      var q = String(query || '').trim().toLowerCase();
      if (!q || q.length < 2 || !widgetsMap || typeof widgetsMap !== 'object') return [];
      var out = [];
      var seen = Object.create(null);
      Object.keys(widgetsMap).forEach(function(tileName) {
        var w = widgetsMap[tileName];
        var tile = tilesMap && tilesMap[tileName];
        if (!w || typeof w !== 'object' || (tile && (tile.hidden || tile.suspended))) return;
        var baseHref = (tile && tile.href && safeUrlFn(tile.href)) ? tile.href : '';
        var parentLabel = (tile && tile.title) ? tile.title : 'Today';
        var consider = function(title, sub, meta, href) {
          var t = String(title || '').trim();
          if (!t) return;
          var s = String(sub || '').trim();
          var st = scoreFn(q, t, false, false);
          var ss = s ? scoreFn(q, s, false, false) : -1;
          var best = Math.max(st, ss >= 0 ? (ss - 40) : -1);
          if (best < 360) return;
          var targetHref = (href && safeUrlFn(href)) ? href : baseHref;
          var dedupeKey = tileName + '\u0001' + t.toLowerCase();
          if (seen[dedupeKey]) return;
          seen[dedupeKey] = true;
          var subParts = [];
          if (meta) subParts.push(String(meta));
          if (s && s !== meta) subParts.push(s);
          out.push({
            kind: 'today',
            key: dedupeKey,
            title: t,
            subtitle: subParts.join(' \u00b7 ') || parentLabel,
            href: targetHref,
            badge: parentLabel,
            score: best
          });
        };
        if (w.highlight && typeof w.highlight === 'object') {
          consider(w.highlight.title, w.highlight.subtitle, w.highlight.meta, w.highlight.href);
        }
        if (Array.isArray(w.items)) {
          w.items.forEach(function(it) {
            if (!it || typeof it !== 'object') return;
            consider(it.title, it.subtitle, it.meta, it.href);
          });
        }
      });
      out.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.title.localeCompare(b.title);
      });
      return out.slice(0, 4);
    }

    function matchInboxItems(notes, dismissedMap, query, scoreFn, inboxApi, tilesForInbox, permitSummaryApi) {
      var q = String(query || '').trim().toLowerCase();
      if (!q || q.length < 2 || !Array.isArray(notes) || !notes.length) return [];
      var dismissed = dismissedMap || {};
      var asks = [];
      var nonAsks = [];
      for (var k = 0; k < notes.length; k++) {
        var raw = notes[k];
        if (!raw || typeof raw !== 'object') continue;
        // Real read flag on inbox items is `mack` (timestamp or null)
        if (raw.mack != null || (raw.id && dismissed[raw.id])) continue;
        if (raw.ask) asks.push(raw);
        else nonAsks.push(raw);
      }
      if (inboxApi && typeof inboxApi.dedupeDashboardUnread === 'function' && asks.length && nonAsks.length) {
        nonAsks = inboxApi.dedupeDashboardUnread(nonAsks, asks, permitSummaryApi);
      }
      var activeNotes = asks.concat(nonAsks);
      var out = [];
      for (var i = 0; i < activeNotes.length; i++) {
        var n = activeNotes[i];
        var kind = inboxApi && typeof inboxApi.classify === 'function' ? inboxApi.classify(n) : (n.ask ? 'permission' : 'app');
        var appInfo = (inboxApi && typeof inboxApi.resolveApp === 'function')
          ? inboxApi.resolveApp(n, tilesForInbox || [], permitSummaryApi)
          : null;
        var copy = inboxApi && typeof inboxApi.formatCopy === 'function'
          ? inboxApi.formatCopy(n, kind, appInfo, permitSummaryApi)
          : { title: (n.metadata && n.metadata.title) || n.app || 'Notification', subtitle: (n.metadata && n.metadata.body) || '' };
        var md = (n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
        var title = String(copy.title || (!n.ask && md.title) || '').trim();
        var subtitle = String(copy.subtitle || (!n.ask && md.body) || '').trim();
        var appName = String((appInfo && appInfo.name) || n.app || '').trim();
        var st = scoreFn(q, title, false, false);
        var ss = subtitle ? scoreFn(q, subtitle, false, false) : -1;
        var sa = appName ? scoreFn(q, appName, false, false) : -1;
        var best = Math.max(
          st,
          ss >= 0 ? (ss - 30) : -1,
          sa >= 0 ? (sa - 20) : -1
        );
        if (n.ask) {
          // Score summarized permission labels instead of boilerplate metadata.title ("This app wants to do these things:")
          var askSum = n.summary || (permitSummaryApi && typeof permitSummaryApi.summarizeAsk === 'function' ? permitSummaryApi.summarizeAsk(n.askData) : null);
          if (askSum && Array.isArray(askSum.items)) {
            for (var si = 0; si < askSum.items.length; si++) {
              var lbl = askSum.items[si] && askSum.items[si].label ? String(askSum.items[si].label) : '';
              if (!lbl) continue;
              var sl = scoreFn(q, lbl, false, false);
              if (sl >= 0) best = Math.max(best, sl - 30);
            }
          }
        } else {
          var mdTitle = String(md.title || '').trim();
          var mdBody = String(md.body || '').trim();
          if (mdTitle && mdTitle !== title) best = Math.max(best, scoreFn(q, mdTitle, false, false));
          if (mdBody && mdBody !== subtitle) {
            var smb = scoreFn(q, mdBody, false, false);
            if (smb >= 0) best = Math.max(best, smb - 30);
          }
        }
        if (best < 360) continue;
        var noteUrl = (inboxApi && typeof inboxApi.safeNoteUrl === 'function') ? inboxApi.safeNoteUrl(n, kind) : '';
        var href = noteUrl || (kind === 'permission' ? '/apps/grubbery/permits' : '/grubbery/inbox');
        out.push({
          kind: 'inbox',
          id: String(n.id || ('n-' + i)),
          noteId: !n.ask && n.id ? String(n.id) : '',
          title: title || appName || 'Notification',
          subtitle: subtitle || (kind === 'permission' ? 'Pending permission request' : 'Unread notification'),
          href: href,
          badge: kind === 'permission' ? 'Permission' : 'Inbox',
          warn: kind === 'permission',
          score: best
        });
      }
      out.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.title.localeCompare(b.title);
      });
      return out.slice(0, 4);
    }

    function matchStockItems(stockItems, installedTiles, query, scoreFn) {
      var q = String(query || '').trim().toLowerCase();
      if (!q || q.length < 2 || !Array.isArray(stockItems) || !stockItems.length) return [];
      var installed = Object.create(null);
      (Array.isArray(installedTiles) ? installedTiles : []).forEach(function(t) {
        if (!t) return;
        if (t.name) {
          installed[String(t.name).toLowerCase()] = true;
          var bare = String(t.name).split('/').pop().replace(/\.[^.]+$/, '').toLowerCase();
          if (bare) installed[bare] = true;
        }
        if (t.title) installed[String(t.title).toLowerCase()] = true;
      });
      var out = [];
      for (var i = 0; i < stockItems.length; i++) {
        var it = stockItems[i];
        if (!it || typeof it !== 'object' || it.synced) continue;
        var nm = String(it.name || '').toLowerCase();
        var ttl = String(it.title || it.name || '').trim();
        if (!ttl || installed[nm] || installed[ttl.toLowerCase()]) continue;
        var info = String(it.info || '').trim();
        var cat = String(it.category || '').trim();
        var st = scoreFn(q, ttl, true, false);
        var sn = nm ? scoreFn(q, nm, true, false) : -1;
        var si = info ? scoreFn(q, info, false, false) : -1;
        var sc = cat ? scoreFn(q, cat, false, false) : -1;
        var best = Math.max(st, sn, si >= 0 ? (si - 40) : -1, sc >= 0 ? (sc - 40) : -1);
        if (best < 360) continue;
        out.push({
          kind: 'stock',
          name: it.name || ttl,
          title: ttl,
          subtitle: info || (cat ? ('Recommended \u00b7 ' + cat) : 'Recommended app'),
          color: it.color || '',
          badge: 'Install',
          score: best
        });
      }
      out.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.title.localeCompare(b.title);
      });
      return out.slice(0, 3);
    }

    function latticeHref(scope, key, safeLocalFn) {
      var k = String(key || '').trim();
      if (!k || /[\u0000-\u001f\u007f]/.test(k)) return '';
      var url = scope === 'knowledge'
        ? ('/apps/lattice/app?view=know&key=' + encodeURIComponent(k))
        : ('/apps/lattice/app?name=' + encodeURIComponent(k));
      if (typeof safeLocalFn === 'function' && !safeLocalFn(url)) return '';
      return url;
    }

    function matchLatticePages(pages, query, scoreFn, safeLocalFn) {
      var q = String(query || '').trim().toLowerCase();
      if (!q || q.length < 2 || !Array.isArray(pages) || !pages.length) return [];
      var out = [];
      for (var i = 0; i < pages.length; i++) {
        var p = pages[i];
        if (!p || !p.page || typeof p.path !== 'string' || !p.path) continue;
        var path = p.path;
        var leaf = path.split('/').pop() || path;
        var title = (typeof p.dname === 'string' && p.dname.trim()) ? p.dname.trim() : leaf;
        var st = scoreFn(q, title, false, false);
        var sp = scoreFn(q, path, false, false);
        var best = Math.max(st, sp >= 0 ? (sp - 15) : -1);
        if (best < 360) continue;
        var href = latticeHref('page', path, safeLocalFn);
        if (!href) continue;
        var share = String(p.share || '').toLowerCase();
        var isLinkNode = !share && !!p.link;
        var isPrivate = share === 'private' || (!share && !isLinkNode);
        var isClearweb = share === 'clearweb';
        var badge = isLinkNode ? 'Wiki Link'
          : (isClearweb ? 'Public Wiki' : (isPrivate ? 'Private Wiki' : 'Shared Wiki'));
        var subPrefix = isPrivate ? 'Private \u00b7 ' : (isClearweb ? 'Public \u00b7 ' : '');
        out.push({
          kind: 'lattice',
          scope: 'page',
          key: path,
          title: title,
          subtitle: subPrefix + path,
          href: href,
          badge: badge,
          score: best + 40
        });
      }
      out.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.title.localeCompare(b.title);
      });
      return out.slice(0, 5);
    }

    function parseLatticeContentHits(payload, scopeFilter, safeLocalFn) {
      if (!payload || !Array.isArray(payload.rows)) return [];
      var agg = Object.create(null);
      for (var i = 0; i < payload.rows.length; i++) {
        var row = payload.rows[i];
        if (!Array.isArray(row) || row.length < 3) continue;
        var scope = String(row[0] || '').trim().toLowerCase();
        var key = String(row[1] || '').trim();
        var tf = parseInt(row[2], 10) || 1;
        var term = String(row[3] || '');
        if (!scope || !key) continue;
        // Lattice emits 'knowledge' for memories and share scopes ('private', 'urbit', 'clearweb') for pages
        var isMem = scope === 'knowledge';
        var isWiki = !isMem;
        if (scopeFilter === 'memory' && !isMem) continue;
        if (scopeFilter === 'wiki' && !isWiki) continue;
        var id = (isMem ? 'k:' : 'p:') + key;
        if (!agg[id]) {
          var href = latticeHref(isMem ? 'knowledge' : 'page', key, safeLocalFn);
          if (!href) continue;
          var title = key.split('/').filter(Boolean).pop() || key;
          var isPrivate = isMem || scope === 'private';
          var isClearweb = !isMem && scope === 'clearweb';
          var cBadge = isMem ? 'Private Memory'
            : (isClearweb ? 'Public Wiki' : (isPrivate ? 'Private Wiki' : 'Shared Wiki'));
          var cSubPrefix = isPrivate ? 'Private \u00b7 ' : (isClearweb ? 'Public \u00b7 ' : '');
          agg[id] = {
            kind: 'lattice',
            scope: isMem ? 'knowledge' : 'page',
            key: key,
            title: title,
            subtitle: cSubPrefix + key,
            href: href,
            badge: cBadge,
            terms: Object.create(null),
            termCount: 0,
            tfSum: 0
          };
        }
        if (term && !agg[id].terms[term]) {
          agg[id].terms[term] = true;
          agg[id].termCount++;
        }
        agg[id].tfSum += tf;
      }
      return Object.keys(agg).map(function(k) { return agg[k]; }).sort(function(a, b) {
        if (b.termCount !== a.termCount) return b.termCount - a.termCount;
        if (b.tfSum !== a.tfSum) return b.tfSum - a.tfSum;
        return a.subtitle.localeCompare(b.subtitle);
      }).slice(0, 6);
    }

    return {
      parsePrefix: parsePrefix,
      evalMath: evalMath,
      parseDirectJump: parseDirectJump,
      buildCommands: buildCommands,
      matchCommands: matchCommands,
      matchWidgetItems: matchWidgetItems,
      matchInboxItems: matchInboxItems,
      matchStockItems: matchStockItems,
      latticeHref: latticeHref,
      matchLatticePages: matchLatticePages,
      parseLatticeContentHits: parseLatticeContentHits
    };
  })();

  function hasLatticeApp() {
    for (var i = 0; i < allTiles.length; i++) {
      var t = allTiles[i];
      if (!t || t.suspended) continue;
      var h = String(t.href || '');
      if (h === '/apps/lattice' || h.indexOf('/apps/lattice/') === 0) return true;
    }
    return false;
  }

  function fetchJsonStatus(url, opts) {
    if (typeof fetch !== 'function') return Promise.resolve({ ok: false, status: 0, data: null });
    return fetch(url, opts)
      .then(function(r) {
        if (!r) return { ok: false, status: 0, data: null };
        if (!r.ok) return { ok: false, status: r.status || 0, data: null };
        return r.json().then(function(data) {
          return { ok: true, status: r.status || 200, data: data };
        }, function() {
          return { ok: false, status: r.status || 200, data: null };
        });
      })
      .catch(function() { return { ok: false, status: 0, data: null }; });
  }

  function loadFastContactsShared(forceRefresh) {
    var now = Date.now();
    if (!forceRefresh && cmdContactsFastCache && (now - cmdContactsFastAt) < CMD_CACHE_TTL_MS) {
      return Promise.resolve(cmdContactsFastCache);
    }
    if (!forceRefresh && cmdContactsFastFailAt && (now - cmdContactsFastFailAt) < CMD_ERR_BACKOFF_MS) {
      return Promise.resolve(cmdContactsFastCache || { overlays: {}, profiles: {}, book: {}, tlonBook: {}, pals: {} });
    }
    if (cmdContactsFastPending) return cmdContactsFastPending;
    cmdContactsFastPending = Promise.all([
      fetchJsonStatus('/grubbery/contacts/api/overlays'),
      fetchJsonStatus('/grubbery/contacts/api/profiles'),
      fetchJsonStatus('/grubbery/contacts/api/book'),
      fetchJsonStatus('/~/scry/contacts/v1/book.json'),
      fetchJsonStatus('/~/scry/pals/json.json')
    ]).then(function(res) {
      cmdContactsFastPending = null;
      var anyOk = res.some(function(r) { return r && r.ok; });
      var prev = cmdContactsFastCache;
      if (!anyOk) {
        cmdContactsFastFailAt = Date.now();
        return prev || { overlays: {}, profiles: {}, book: {}, tlonBook: {}, pals: {} };
      }
      cmdContactsFastFailAt = 0;
      // Preserve last good value for any individual source that failed transiently
      var merged = {
        overlays: (res[0] && res[0].ok && res[0].data) || (prev && prev.overlays) || {},
        profiles: (res[1] && res[1].ok && res[1].data) || (prev && prev.profiles) || {},
        book: (res[2] && res[2].ok && res[2].data) || (prev && prev.book) || {},
        tlonBook: (res[3] && res[3].ok && res[3].data) || (prev && prev.tlonBook) || {},
        pals: (res[4] && res[4].ok && res[4].data) || (prev && prev.pals) || {}
      };
      cmdContactsFastCache = merged;
      cmdContactsFastAt = Date.now();
      return merged;
    }).catch(function() {
      cmdContactsFastPending = null;
      cmdContactsFastFailAt = Date.now();
      return cmdContactsFastCache || { overlays: {}, profiles: {}, book: {}, tlonBook: {}, pals: {} };
    });
    return cmdContactsFastPending;
  }

  function loadTlonAllCached() {
    if (dialerTlonAllCache !== null) return Promise.resolve(dialerTlonAllCache);
    if (dialerTlonAllPending) return dialerTlonAllPending;
    if (dialerTlonAllFailAt && (Date.now() - dialerTlonAllFailAt) < CMD_ERR_BACKOFF_MS) {
      return Promise.resolve({});
    }
    dialerTlonAllPending = fetchJsonStatus('/~/scry/contacts/all.json').then(function(res) {
      dialerTlonAllPending = null;
      if (res && res.ok && res.data && typeof res.data === 'object') {
        dialerTlonAllFailAt = 0;
        dialerTlonAllCache = res.data;
        return dialerTlonAllCache;
      }
      // Cache empty on definitive 404 (ship without Tlon contacts); back off 15s on 5xx/network errors
      if (res && res.status === 404) {
        dialerTlonAllCache = {};
      } else {
        dialerTlonAllFailAt = Date.now();
      }
      return {};
    }).catch(function() {
      dialerTlonAllPending = null;
      dialerTlonAllFailAt = Date.now();
      return {};
    });
    return dialerTlonAllPending;
  }

  function ensureCmdSources(needAllTlon, fromFocus) {
    var now = Date.now();
    var contactsBackedOff = !fromFocus && cmdContactsFastFailAt && (now - cmdContactsFastFailAt) < CMD_ERR_BACKOFF_MS;
    if ((!cmdContactsFastCache || (now - cmdContactsFastAt) >= CMD_CACHE_TTL_MS) && !cmdContactsFastPending && !contactsBackedOff) {
      loadFastContactsShared(!!fromFocus).then(function(fast) {
        if (!cmdContactsFastCache) return;
        dialerContacts = dialerUtil.mergeContacts({
          overlays: fast.overlays,
          profiles: fast.profiles,
          book: fast.book,
          tlonBook: fast.tlonBook,
          pals: fast.pals,
          tlon: dialerTlonAllCache || {}
        });
        if (dialerTlonAllCache !== null) cmdTlonAllMerged = true;
        dialerContactsLoaded = true;
        if (cmdQuery) renderCmdResults();
      });
    }
    if (needAllTlon && !cmdTlonAllMerged) {
      if (dialerTlonAllCache !== null) {
        var baseNow = cmdContactsFastCache || {};
        if (Object.keys(dialerTlonAllCache).length) {
          dialerContacts = dialerUtil.mergeContacts({
            overlays: baseNow.overlays,
            profiles: baseNow.profiles,
            book: baseNow.book,
            tlonBook: baseNow.tlonBook,
            pals: baseNow.pals,
            tlon: dialerTlonAllCache
          });
          dialerContactsLoaded = true;
        }
        cmdTlonAllMerged = true;
      } else if (!cmdTlonAllMergeAttached) {
        cmdTlonAllMergeAttached = true;
        loadTlonAllCached().then(function(allData) {
          cmdTlonAllMergeAttached = false;
          if (dialerTlonAllCache !== null) cmdTlonAllMerged = true;
          if (allData && typeof allData === 'object' && Object.keys(allData).length) {
            var base = cmdContactsFastCache || {};
            dialerContacts = dialerUtil.mergeContacts({
              overlays: base.overlays,
              profiles: base.profiles,
              book: base.book,
              tlonBook: base.tlonBook,
              pals: base.pals,
              tlon: allData
            });
            dialerContactsLoaded = true;
            if (cmdQuery) renderCmdResults();
          }
        });
      }
    }
    if ((!cmdStockCache || (now - cmdStockCacheAt) >= CMD_CACHE_TTL_MS) && !cmdStockPending) {
      cmdStockPending = fetchJsonStatus('/grubbery/tiles/desks/stock').then(function(res) {
        cmdStockPending = null;
        if (!res || !res.ok || !Array.isArray(res.data)) return;
        cmdStockCache = res.data.map(enrichStockItem);
        cmdStockCacheAt = Date.now();
        if (cmdQuery) renderCmdResults();
      }).catch(function() { cmdStockPending = null; });
    }
    if (hasLatticeApp() && (!cmdLatticePagesCache || (now - cmdLatticePagesAt) >= CMD_CACHE_TTL_MS) && !cmdLatticePagesPending) {
      cmdLatticePagesPending = fetchJsonStatus('/apps/lattice/page-tree').then(function(res) {
        cmdLatticePagesPending = null;
        if (!res || !res.ok || !res.data || !Array.isArray(res.data.nodes)) return;
        cmdLatticePagesCache = res.data.nodes;
        cmdLatticePagesAt = Date.now();
        if (cmdQuery) renderCmdResults();
      }).catch(function() { cmdLatticePagesPending = null; });
    }
  }

  function scheduleCmdLatticeSearch(parsed) {
    if (cmdLatticeSearchTimer) {
      clearTimeout(cmdLatticeSearchTimer);
      cmdLatticeSearchTimer = null;
    }
    if (cmdLatticeSearchAbort) {
      try { cmdLatticeSearchAbort.abort(); } catch (e) {}
      cmdLatticeSearchAbort = null;
    }
    if (!hasLatticeApp() || typeof fetch !== 'function') {
      cmdLatticeLiveHits = [];
      cmdLatticeLiveQuery = '';
      return;
    }
    if (parsed.mode !== 'all' && parsed.mode !== 'lattice') {
      cmdLatticeLiveHits = [];
      cmdLatticeLiveQuery = '';
      return;
    }
    var q = String(parsed.query || '').trim();
    // Lattice inverted index requires complete >= 3-char terms; require >= 3 in explicit
    // lattice mode and >= 4 in general mode to avoid firing wasted prefix requests.
    var minLen = parsed.mode === 'lattice' ? 3 : 4;
    if (q.length < minLen || cmdUtil.evalMath(q) || cmdUtil.parseDirectJump(q, safeUrl, inboxUtil.safeLocalUrl)) {
      cmdLatticeLiveHits = [];
      cmdLatticeLiveQuery = '';
      return;
    }
    var cacheKey = parsed.scopeFilter + ':' + q.toLowerCase();
    var cachedEntry = Object.prototype.hasOwnProperty.call(cmdLatticeSearchCache, cacheKey) ? cmdLatticeSearchCache[cacheKey] : null;
    if (cachedEntry && (Date.now() - cachedEntry.at) < CMD_CACHE_TTL_MS) {
      cmdLatticeLiveHits = cachedEntry.hits;
      cmdLatticeLiveQuery = cacheKey;
      return;
    }
    var seq = ++cmdLatticeSearchSeq;
    cmdLatticeSearchTimer = setTimeout(function() {
      cmdLatticeSearchTimer = null;
      if (seq !== cmdLatticeSearchSeq) return;
      var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
      cmdLatticeSearchAbort = ctrl;
      var opts = ctrl ? { signal: ctrl.signal } : {};
      fetchJsonStatus('/apps/lattice/content-search?q=' + encodeURIComponent(q), opts)
        .then(function(res) {
          if (seq !== cmdLatticeSearchSeq) return;
          if (!res || !res.ok || !res.data) return;
          var hits = cmdUtil.parseLatticeContentHits(res.data, parsed.scopeFilter, inboxUtil.safeLocalUrl);
          if (!Object.prototype.hasOwnProperty.call(cmdLatticeSearchCache, cacheKey)) {
            if (cmdLatticeSearchKeys.length >= 32) {
              var evict = cmdLatticeSearchKeys.shift();
              delete cmdLatticeSearchCache[evict];
            }
            cmdLatticeSearchKeys.push(cacheKey);
          }
          cmdLatticeSearchCache[cacheKey] = { hits: hits, at: Date.now() };
          cmdLatticeLiveHits = hits;
          cmdLatticeLiveQuery = cacheKey;
          if (cmdQuery) renderCmdResults();
        })
        .catch(function() {});
    }, 450);
  }

  function cmdItemKey(item) {
    if (!item) return null;
    if (item.kind === 'tile') return 'tile:' + item.tile.name;
    if (item.kind === 'calc') return 'calc:' + item.copyText;
    if (item.kind === 'jump') return 'jump:' + item.href;
    if (item.kind === 'command') return 'cmd:' + item.id;
    if (item.kind === 'person') return 'person:' + item.contact.ship + (item.directCall ? ':call' : '');
    if (item.kind === 'today') return 'today:' + item.key;
    if (item.kind === 'inbox') return 'inbox:' + item.id;
    if (item.kind === 'lattice') return 'lattice:' + item.scope + ':' + item.key;
    if (item.kind === 'stock') return 'stock:' + item.name;
    return 'helper';
  }
  function hideCmdResults() {
    var box = document.getElementById('cmd-results');
    var inp = document.getElementById('cmd-input');
    cmdResultsSig = '';
    if (box) {
      box.style.display = 'none';
      box.innerHTML = '';
    }
    if (inp) {
      inp.setAttribute('aria-expanded', 'false');
      inp.removeAttribute('aria-activedescendant');
    }
  }
  function dismissCmdDropdown() {
    cmdDropdownDismissed = true;
    cmdActiveIdx = 0;
    cmdActiveKey = null;
    hideCmdResults();
  }
  function resetCmdSearch(refocus) {
    cmdQuery = '';
    cmdDropdownDismissed = false;
    cmdActiveIdx = 0;
    cmdActiveKey = null;
    cmdLatticeLiveHits = [];
    cmdLatticeLiveQuery = '';
    if (cmdLatticeSearchTimer) {
      clearTimeout(cmdLatticeSearchTimer);
      cmdLatticeSearchTimer = null;
    }
    if (cmdLatticeSearchAbort) {
      try { cmdLatticeSearchAbort.abort(); } catch (e) {}
      cmdLatticeSearchAbort = null;
    }
    var inp = document.getElementById('cmd-input');
    if (inp) {
      inp.value = '';
      if (refocus) inp.focus();
    }
    var clr = document.getElementById('cmd-clear');
    if (clr) clr.style.display = 'none';
    syncCmdBarHelperUI();
    renderCmdResults();
  }
  function clearCmdSearch() {
    resetCmdSearch(true);
  }
  function rankCmdMatch(t, ql) {
    var title = String(t.title || '').trim();
    var name = String(t.name || '').trim();
    var info = String(t.info || '').trim();
    var allowSubseq = !t.hidden;
    var st = dialerUtil.fuzzyScore(ql, title, !t.hidden, allowSubseq);
    var sn = name ? dialerUtil.fuzzyScore(ql, name, !t.hidden, allowSubseq) : -1;
    var si = (!t.hidden && info) ? dialerUtil.fuzzyScore(ql, info, false, false) : -1;
    var best = Math.max(st, sn >= 0 ? (sn - 10) : -1, si >= 0 ? Math.min(300, Math.round(si * 0.3)) : -1);
    if (best < 360 && ql.indexOf(' ') >= 0) {
      var toks = ql.split(/\s+/).filter(Boolean);
      if (toks.length >= 2 && toks.length <= 5) {
        var allMatch = true;
        var minTok = 1000;
        for (var i = 0; i < toks.length; i++) {
          var ts = Math.max(
            dialerUtil.fuzzyScore(toks[i], title, false, false),
            name ? dialerUtil.fuzzyScore(toks[i], name, false, false) : -1
          );
          if (ts < 360) { allMatch = false; break; }
          if (ts < minTok) minTok = ts;
        }
        if (allMatch) best = Math.max(best, Math.min(720, minTok - 20));
      }
    }
    return best;
  }
  function getCmdMatches(query) {
    var q = String(query || '').trim();
    if (!q) return [];
    var ql = q.toLowerCase();
    var pinned = getPinned();
    var pinSet = Object.create(null);
    for (var i = 0; i < pinned.length; i++) pinSet[pinned[i]] = true;
    var scored = [];
    for (var j = 0; j < allTiles.length; j++) {
      var t = allTiles[j];
      if (!t) continue;
      if (t.hidden && ql.length < 2) continue;
      var sc = rankCmdMatch(t, ql);
      if (t.hidden && sc < 360) continue;
      if (sc >= 0) scored.push({ tile: t, score: sc });
    }
    scored.sort(function(a, b) {
      var ha = a.tile.hidden ? 1 : 0;
      var hb = b.tile.hidden ? 1 : 0;
      if (ha !== hb) return ha - hb;
      if (b.score !== a.score) return b.score - a.score;
      var ua = tabOf(a.tile) === 'utility' ? 1 : 0;
      var ub = tabOf(b.tile) === 'utility' ? 1 : 0;
      if (ua !== ub) return ua - ub;
      var pa = pinSet[a.tile.name] ? 0 : 1;
      var pb = pinSet[b.tile.name] ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return String(a.tile.title || a.tile.name || '').localeCompare(String(b.tile.title || b.tile.name || ''));
    });
    return scored.slice(0, CMD_RESULT_LIMIT).map(function(x) { return x.tile; });
  }
  function positionCmdResults() {
    var box = document.getElementById('cmd-results');
    var bar = document.getElementById('cmd-bar');
    if (!box || box.style.display === 'none' || !bar || !bar.getBoundingClientRect) return;
    var rect = bar.getBoundingClientRect();
    var vh = (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.height) ||
      (typeof window !== 'undefined' && window.innerHeight) || 0;
    if (!vh || !rect || !rect.bottom) return;
    var avail = Math.floor(vh - rect.bottom - 16);
    box.style.maxHeight = Math.max(140, Math.min(360, avail)) + 'px';
  }
  function syncCmdResultsActive(scroll) {
    var box = document.getElementById('cmd-results');
    var inp = document.getElementById('cmd-input');
    cmdActiveKey = cmdItemKey(cmdResultItems[cmdActiveIdx]);
    if (!box) return;
    var opts = box.querySelectorAll('[data-cmd-idx]');
    var listEl = box.querySelector ? box.querySelector('.cmd-res-list') : null;
    for (var i = 0; i < opts.length; i++) {
      var on = Number(opts[i].dataset.cmdIdx) === cmdActiveIdx;
      opts[i].classList.toggle('is-active', on);
      opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll && listEl && opts[i].parentNode === listEl && typeof opts[i].offsetTop === 'number') {
        var top = opts[i].offsetTop;
        var bottom = top + (opts[i].offsetHeight || 44);
        if (top < listEl.scrollTop) listEl.scrollTop = top;
        else if (bottom > listEl.scrollTop + listEl.clientHeight) {
          listEl.scrollTop = Math.max(0, bottom - listEl.clientHeight);
        }
      }
    }
    if (inp) {
      if (cmdResultItems.length && !cmdDropdownDismissed && cmdQuery && !helperModalOpen()) {
        inp.setAttribute('aria-activedescendant', 'cmd-opt-' + cmdActiveIdx);
      } else {
        inp.removeAttribute('aria-activedescendant');
      }
    }
  }
  function buildCmdResultsSig(q, items) {
    var parts = [
      q,
      cmdCopiedKey,
      (helperStatus && helperStatus.ready) ? '1' : '0',
      helperNeedsTopup() ? '1' : '0',
      helperStatus ? helperStatus.balance_text : ''
    ];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind === 'tile') {
        var t = it.tile;
        parts.push('t:' + t.name + '\u0001' + (t.title || '') + '\u0001' + (t.info || '') +
          '\u0001' + (t.color || '') + '\u0001' + (t.image || '') + '\u0001' + it.href +
          '\u0001' + tabOf(t) + '\u0001' + (t.hidden ? '1' : '0') + '\u0001' + (t.suspended ? '1' : '0') +
          '\u0001' + ((t.root && needsGrant[t.root]) ? '1' : '0'));
      } else if (it.kind === 'helper') {
        parts.push('h:' + it.mode + '\u0001' + it.query);
      } else {
        parts.push(cmdItemKey(it) + '\u0001' + (it.title || '') + '\u0001' + (it.subtitle || '') + '\u0001' + (it.badge || ''));
      }
    }
    return parts.join('\u0000');
  }

  function blurCmdInput() {
    var inp = document.getElementById('cmd-input');
    if (inp && typeof inp.blur === 'function') inp.blur();
  }

  function executeCmdItem(item, fromKeyboard) {
    if (!item) return false;
    if (item.kind === 'tile') {
      if (!item.href || !safeUrl(item.href)) return false;
      window.open(item.href, '_blank', 'noopener');
      resetCmdSearch(false);
      return true;
    }
    if (item.kind === 'helper') {
      askFromCmdBar();
      return true;
    }
    if (item.kind === 'calc') {
      var key = cmdItemKey(item);
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        Promise.resolve(navigator.clipboard.writeText(item.copyText)).then(function() {
          cmdCopiedKey = key;
          announceCmdLive('Copied ' + item.copyText + ' to clipboard');
          if (cmdCopiedTimer) clearTimeout(cmdCopiedTimer);
          cmdCopiedTimer = setTimeout(function() {
            cmdCopiedTimer = null;
            cmdCopiedKey = '';
            if (cmdQuery) renderCmdResults();
          }, 1500);
          if (cmdQuery) renderCmdResults();
        }, function() {});
      }
      return true;
    }
    if (item.kind === 'jump' || item.kind === 'today' || item.kind === 'inbox' || item.kind === 'lattice') {
      if (!item.href || !safeUrl(item.href)) return false;
      // Ack regular unread notifications on open; leave permission alerts (!warn=false) for Permissions review
      if (item.kind === 'inbox' && !item.warn && item.noteId && typeof bellAck === 'function') {
        bellAck(item.noteId);
      }
      window.open(item.href, '_blank', 'noopener');
      resetCmdSearch(false);
      return true;
    }
    if (item.kind === 'stock') {
      resetCmdSearch(false);
      blurCmdInput();
      if (typeof openAdd === 'function') openAdd('ships', 'stock');
      return true;
    }
    if (item.kind === 'person') {
      var c = item.contact;
      if (!c || !c.ship) return false;
      if (callState.active) {
        resetCmdSearch(false);
        blurCmdInput();
        openQuickDialer('');
        return true;
      }
      // Never auto-dial an unsaved Tlon directory stranger from keyboard Enter,
      // and never pre-fill their literal ~@p into the dialer (which a second Enter would dial).
      if (fromKeyboard && item.directCall && !item.canEnterCall) {
        resetCmdSearch(false);
        blurCmdInput();
        openQuickDialer(item.query || '');
        return true;
      }
      resetCmdSearch(false);
      blurCmdInput();
      if (item.directCall) {
        openQuickDialer(c.ship);
        startQuickCall(c.ship, c.petName || c.nick, c);
      } else {
        openQuickDialer(item.canEnterCall ? c.ship : (item.query || ''));
      }
      return true;
    }
    if (item.kind === 'command') {
      resetCmdSearch(false);
      if (item.href && safeUrl(item.href)) {
        window.open(item.href, '_blank', 'noopener');
        return true;
      }
      if (item.id === 'call') { blurCmdInput(); openQuickDialer(''); }
      else if (item.id === 'install') { blurCmdInput(); if (typeof openAdd === 'function') openAdd('ships', 'stock'); }
      else if (item.id === 'pin-link') { blurCmdInput(); if (typeof addTile === 'function') addTile(); }
      else if (item.id === 'settings') { blurCmdInput(); if (typeof openSettings === 'function') openSettings(); }
      else if (item.id === 'theme') {
        var nextTheme = (document.documentElement && document.documentElement.getAttribute('data-theme') === 'dark') ? 'light' : 'dark';
        applyTheme(nextTheme);
        if (typeof savePrefs === 'function') savePrefs({ theme: nextTheme });
      }
      else if (item.id === 'drawer') {
        blurCmdInput();
        if (typeof openAppDrawer === 'function') openAppDrawer();
      }
      return true;
    }
    return false;
  }

  function renderCmdResults() {
    var box = document.getElementById('cmd-results');
    var inp = document.getElementById('cmd-input');
    var q = String(cmdQuery || '').trim();
    if (!q) {
      cmdResultItems = [];
      cmdActiveIdx = 0;
      cmdActiveKey = null;
      hideCmdResults();
      return;
    }
    var parsed = cmdUtil.parsePrefix(q);
    var qText = helperUtil.stripQuestionPrefix(q);
    var ready = !!(helperStatus && helperStatus.ready);
    var needsTopup = helperNeedsTopup();
    var canPrompt = (ready || needsTopup) && !!qText;
    var explicit = helperUtil.isExplicitQuestion(q);
    var isDark = document.documentElement && document.documentElement.getAttribute('data-theme') === 'dark';
    var items = [];

    var partitionPrefixTiles = function(queryStr, minScore, allowHidden) {
      var ql = queryStr.toLowerCase();
      var matches = getCmdMatches(queryStr).slice(0, 4);
      var strong = [];
      var weak = [];
      matches.forEach(function(t) {
        var href = (t.href && safeUrl(t.href)) ? t.href : '';
        var entry = { kind: 'tile', tile: t, href: href };
        if ((allowHidden || !t.hidden) && rankCmdMatch(t, ql) >= minScore) strong.push(entry);
        else weak.push(entry);
      });
      return { strong: strong, weak: weak };
    };

    if (explicit && canPrompt) {
      items.push({ kind: 'helper', mode: ready ? 'ask' : 'topup', query: qText });
    } else if (parsed.mode === 'command') {
      items = cmdUtil.matchCommands(parsed.query, isDark, true, dialerUtil.fuzzyScore);
      if (canPrompt && parsed.query) {
        items.push({ kind: 'helper', mode: ready ? 'ask' : 'topup', query: qText });
      }
    } else if (parsed.mode === 'call') {
      // Allow even hidden exact/prefix tiles (e.g. hidden "Call Log") ahead of fuzzy contacts so Enter never dials by mistake
      var callParts = partitionPrefixTiles(q, 600, true);
      callParts.strong.forEach(function(x) { items.push(x); });
      var callRecents = readCallRecents();
      var callSugs = dialerUtil.buildDialSuggestions(callRecents, dialerContacts, parsed.query, isValidShipPatp).slice(0, 8);
      callSugs.forEach(function(c) {
        var primary = c.petName || c.nick || c.ship;
        var canEnter = !!(c.direct || c.ts || c.saved !== false);
        items.push({
          kind: 'person',
          contact: c,
          query: parsed.query,
          title: 'Call ' + primary,
          subtitle: primary === c.ship ? 'Start voice call via Trunk' : (c.ship + ' \u00b7 Start voice call via Trunk'),
          badge: c.direct ? 'Direct @p' : (c.saved === false ? 'Tlon' : 'Call'),
          directCall: true,
          canEnterCall: canEnter
        });
      });
      callParts.weak.forEach(function(x) { items.push(x); });
      if (canPrompt) {
        items.push({ kind: 'helper', mode: ready ? 'ask' : 'topup', query: qText });
      }
    } else if (parsed.mode === 'lattice') {
      // Put strong visible tile matches (e.g. "Notes App", "Local Notes") ahead of Lattice hits
      var latParts = partitionPrefixTiles(q, 600, false);
      latParts.strong.forEach(function(x) { items.push(x); });
      var lq = parsed.query;
      var lSeen = Object.create(null);
      if (hasLatticeApp()) {
        if (parsed.scopeFilter !== 'memory' && lq) {
          cmdUtil.matchLatticePages(cmdLatticePagesCache, lq, dialerUtil.fuzzyScore, inboxUtil.safeLocalUrl).forEach(function(hit) {
            lSeen['p:' + hit.key] = true;
            items.push(hit);
          });
        }
        var lCacheKey = parsed.scopeFilter + ':' + lq.toLowerCase();
        var lCached = Object.prototype.hasOwnProperty.call(cmdLatticeSearchCache, lCacheKey) ? cmdLatticeSearchCache[lCacheKey] : null;
        var liveHits = (cmdLatticeLiveQuery === lCacheKey)
          ? cmdLatticeLiveHits
          : ((lCached && (Date.now() - lCached.at) < CMD_CACHE_TTL_MS) ? lCached.hits : []);
        liveHits.forEach(function(hit) {
          var dk = (hit.scope === 'knowledge' ? 'k:' : 'p:') + hit.key;
          if (lSeen[dk]) return;
          lSeen[dk] = true;
          items.push(hit);
        });
      }
      latParts.weak.forEach(function(x) { items.push(x); });
      if (canPrompt) {
        items.push({ kind: 'helper', mode: ready ? 'ask' : 'topup', query: qText });
      }
    } else {
      // General mode: calculator, direct jump, strong commands vs tiles, today, inbox, people, lattice, catalog, AI footer
      var calc = cmdUtil.evalMath(q);
      if (calc) {
        items.push({
          kind: 'calc',
          title: '= ' + calc.display,
          subtitle: calc.expr + ' \u00b7 Click or press Enter to copy',
          copyText: calc.copyText,
          badge: 'Calc'
        });
      }
      var jump = cmdUtil.parseDirectJump(q, safeUrl, inboxUtil.safeLocalUrl);
      if (jump) items.push(jump);

      var allTileMatches = getCmdMatches(q);
      var qlLow = q.toLowerCase();
      var strongTiles = [];
      var weakTiles = [];
      var matchedTileHrefs = Object.create(null);
      allTileMatches.forEach(function(t) {
        var href = (t.href && safeUrl(t.href)) ? t.href : '';
        if (href) matchedTileHrefs[href.replace(/\/+$/, '').toLowerCase()] = true;
        var entry = { kind: 'tile', tile: t, href: href };
        if (!t.hidden && rankCmdMatch(t, qlLow) >= 360) strongTiles.push(entry);
        else weakTiles.push(entry);
      });

      var cmdMatches = cmdUtil.matchCommands(q, isDark, false, dialerUtil.fuzzyScore).filter(function(c) {
        return !(c.href && matchedTileHrefs[c.href.replace(/\/+$/, '').toLowerCase()]);
      });
      var strongCmds = cmdMatches.filter(function(c) { return c.score >= 600; });
      var otherCmds = cmdMatches.filter(function(c) { return c.score < 600; });

      var todayMatches = cmdUtil.matchWidgetItems(widgetData, tileData, q, dialerUtil.fuzzyScore, safeUrl);
      var inboxMatches = cmdUtil.matchInboxItems(bellNotes, inboxDismissed, q, dialerUtil.fuzzyScore, inboxUtil, getTilesForInbox(), PS);

      var peopleItems = [];
      if (q.length >= 2) {
        var peopleSugs = dialerUtil.buildDialSuggestions(readCallRecents(), dialerContacts, q, isValidShipPatp)
          .filter(function(c) { return !!(c.direct || c.ts || c.saved !== false); })
          .slice(0, 3);
        peopleSugs.forEach(function(c) {
          var primary = c.petName || c.nick || c.ship;
          peopleItems.push({
            kind: 'person',
            contact: c,
            query: q,
            title: 'Call ' + primary,
            subtitle: primary === c.ship ? 'Open in Call Dialer' : (c.ship + ' \u00b7 Open in Call Dialer'),
            badge: c.direct ? 'Direct @p' : 'Call',
            directCall: false,
            canEnterCall: true
          });
        });
      }

      var latticeItems = [];
      if (hasLatticeApp() && q.length >= 2) {
        var wSeen = Object.create(null);
        cmdUtil.matchLatticePages(cmdLatticePagesCache, q, dialerUtil.fuzzyScore, inboxUtil.safeLocalUrl).forEach(function(hit) {
          if (latticeItems.length >= 5) return;
          wSeen['p:' + hit.key] = true;
          latticeItems.push(hit);
        });
        var gCacheKey = 'all:' + q.toLowerCase();
        var gCached = Object.prototype.hasOwnProperty.call(cmdLatticeSearchCache, gCacheKey) ? cmdLatticeSearchCache[gCacheKey] : null;
        var gLive = (cmdLatticeLiveQuery === gCacheKey)
          ? cmdLatticeLiveHits
          : ((gCached && (Date.now() - gCached.at) < CMD_CACHE_TTL_MS) ? gCached.hits : []);
        gLive.forEach(function(hit) {
          if (latticeItems.length >= 5) return;
          var dk = (hit.scope === 'knowledge' ? 'k:' : 'p:') + hit.key;
          if (wSeen[dk]) return;
          wSeen[dk] = true;
          latticeItems.push(hit);
        });
      }

      var stockMatches = cmdUtil.matchStockItems(cmdStockCache, allTiles, q, dialerUtil.fuzzyScore);
      var hasNonTileExtras = !!(todayMatches.length || inboxMatches.length || peopleItems.length || latticeItems.length || stockMatches.length);
      var tileCap = hasNonTileExtras ? 8 : CMD_RESULT_LIMIT;
      // Strong visible tiles first, then strong commands (beats weak subsequence and hidden tiles),
      // then remaining tiles, then remaining commands and ship content.
      var keptStrongTiles = strongTiles.slice(0, tileCap);
      var remTileBudget = Math.max(0, tileCap - keptStrongTiles.length);
      var keptWeakTiles = weakTiles.slice(0, remTileBudget);

      keptStrongTiles.forEach(function(x) { items.push(x); });
      strongCmds.forEach(function(x) { items.push(x); });
      keptWeakTiles.forEach(function(x) { items.push(x); });
      otherCmds.forEach(function(x) { items.push(x); });
      todayMatches.forEach(function(x) { items.push(x); });
      inboxMatches.forEach(function(x) { items.push(x); });
      peopleItems.forEach(function(x) { items.push(x); });
      latticeItems.forEach(function(x) { items.push(x); });
      stockMatches.forEach(function(x) { items.push(x); });

      if (items.length > CMD_RESULT_LIMIT) {
        items = items.slice(0, CMD_RESULT_LIMIT);
      }

      if (canPrompt) {
        items.push({ kind: 'helper', mode: ready ? 'ask' : 'topup', query: qText });
      }
    }

    cmdResultItems = items;
    var nextIdx = -1;
    if (cmdActiveKey) {
      for (var k = 0; k < items.length; k++) {
        if (cmdItemKey(items[k]) === cmdActiveKey) { nextIdx = k; break; }
      }
    }
    cmdActiveIdx = nextIdx >= 0 ? nextIdx : 0;
    cmdActiveKey = cmdItemKey(items[cmdActiveIdx]);

    var show = !cmdDropdownDismissed && !helperModalOpen();
    if (!box) return;
    if (!show) {
      hideCmdResults();
      return;
    }
    var nextSig = buildCmdResultsSig(q, items);
    if (nextSig === cmdResultsSig && box.style.display === '') {
      syncCmdResultsActive(false);
      return;
    }
    cmdResultsSig = nextSig;

    box.innerHTML = '';
    box.style.display = '';
    if (inp) inp.setAttribute('aria-expanded', 'true');
    positionCmdResults();

    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'cmd-res-empty';
      empty.setAttribute('role', 'status');
      if (q === '?' && (ready || needsTopup)) {
        empty.textContent = 'Type a question to ask ' + getAssistantName() + '\u2026';
      } else if (parsed.mode === 'call') {
        empty.textContent = 'No matching contacts. Type a full @p (like sampel-palnet or ~sampel-palnet).';
      } else if (parsed.mode === 'lattice') {
        empty.textContent = hasLatticeApp()
          ? ('No matching Lattice pages or memories for \u201c' + (parsed.query || q) + '\u201d')
          : 'Lattice is not installed on this ship.';
      } else {
        empty.textContent = 'No matches for \u201c' + q + '\u201d. Try > for commands, call <name>, or math like 48 * 7.5.';
      }
      box.appendChild(empty);
      if (inp) inp.removeAttribute('aria-activedescendant');
      return;
    }

    var mainItems = [];
    var helperItem = null;
    items.forEach(function(item, idx) {
      if (item.kind === 'helper') helperItem = { item: item, idx: idx };
      else mainItems.push({ item: item, idx: idx });
    });

    if (mainItems.length) {
      var listEl = document.createElement('div');
      listEl.className = 'cmd-res-list';
      mainItems.forEach(function(entry) {
        var item = entry.item, idx = entry.idx;
        var active = idx === cmdActiveIdx;
        if (item.kind === 'tile') {
          var t = item.tile;
          var row = document.createElement(item.href ? 'a' : 'div');
          row.id = 'cmd-opt-' + idx;
          row.className = 'cmd-res-item' + (active ? ' is-active' : '') + (item.href ? '' : ' is-disabled');
          row.tabIndex = -1;
          row.setAttribute('role', 'option');
          row.setAttribute('aria-selected', active ? 'true' : 'false');
          if (!item.href) row.setAttribute('aria-disabled', 'true');
          row.dataset.cmdIdx = String(idx);
          row.dataset.tile = t.name;
          if (item.href) {
            row.href = item.href;
            row.target = '_blank';
            row.rel = 'noopener';
            row.addEventListener('click', function(e) {
              if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
              setTimeout(function() { resetCmdSearch(false); }, 0);
            });
          }
          row.addEventListener('mousemove', function() {
            if (cmdActiveIdx === idx) return;
            cmdActiveIdx = idx;
            syncCmdResultsActive(false);
          });
          var ico = document.createElement('span');
          ico.className = 'cmd-res-ico' + (isLightColor(t.color) ? ' light-bg' : '');
          ico.style.backgroundColor = t.color || '#333';
          var initSpan = document.createElement('span');
          initSpan.className = 'cmd-res-init';
          initSpan.setAttribute('aria-hidden', 'true');
          initSpan.textContent = ((t.title || t.name || '?').trim().charAt(0) || '?').toUpperCase();
          ico.appendChild(initSpan);
          if (t.image) {
            var img = document.createElement('img');
            img.src = t.image;
            img.alt = '';
            img.onload = function() { ico.classList.add('loaded'); };
            img.onerror = function() {
              this.style.display = 'none';
              ico.classList.remove('loaded');
            };
            ico.appendChild(img);
            if (img.complete && img.naturalWidth > 0) ico.classList.add('loaded');
          }
          row.appendChild(ico);

          var body = document.createElement('span');
          body.className = 'cmd-res-body';
          var ttl = document.createElement('span');
          ttl.className = 'cmd-res-title';
          ttl.textContent = t.title || t.name || '';
          body.appendChild(ttl);
          if (t.info) {
            var sub = document.createElement('span');
            sub.className = 'cmd-res-sub';
            sub.textContent = t.info;
            body.appendChild(sub);
          }
          row.appendChild(body);

          var meta = document.createElement('span');
          meta.className = 'cmd-res-meta';
          if (t.hidden) {
            var htag = document.createElement('span');
            htag.className = 'cmd-res-tag';
            htag.textContent = 'Hidden';
            meta.appendChild(htag);
          }
          if (t.suspended) {
            var stag = document.createElement('span');
            stag.className = 'cmd-res-tag warn';
            stag.textContent = 'Suspended';
            meta.appendChild(stag);
          } else if (t.root && needsGrant[t.root]) {
            var wtag = document.createElement('span');
            wtag.className = 'cmd-res-tag warn';
            wtag.textContent = 'Permissions';
            meta.appendChild(wtag);
          }
          var ktag = document.createElement('span');
          ktag.className = 'cmd-res-tag';
          ktag.textContent = tabOf(t) === 'utility' ? 'Utility' : 'App';
          meta.appendChild(ktag);
          row.appendChild(meta);
          listEl.appendChild(row);
          return;
        }

        // Rich non-tile command items: calc, jump, command, person, today, inbox, lattice, stock
        var isLink = !!(item.href && safeUrl(item.href) && (item.kind === 'jump' || item.kind === 'today' || item.kind === 'inbox' || item.kind === 'lattice' || (item.kind === 'command' && item.href)));
        var el = document.createElement(isLink ? 'a' : 'button');
        if (!isLink) el.type = 'button';
        el.id = 'cmd-opt-' + idx;
        el.className = 'cmd-res-item' + (active ? ' is-active' : '');
        el.tabIndex = -1;
        el.setAttribute('role', 'option');
        el.setAttribute('aria-selected', active ? 'true' : 'false');
        el.dataset.cmdIdx = String(idx);
        el.dataset.cmdKind = item.kind;
        if (isLink) {
          el.href = item.href;
          el.target = '_blank';
          el.rel = 'noopener';
          el.addEventListener('click', function(e) {
            if (item.kind === 'inbox' && !item.warn && item.noteId && typeof bellAck === 'function') {
              bellAck(item.noteId);
            }
            if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
            setTimeout(function() { resetCmdSearch(false); }, 0);
          });
        } else {
          el.addEventListener('click', function() { executeCmdItem(item, false); });
        }
        el.addEventListener('mousemove', function() {
          if (cmdActiveIdx === idx) return;
          cmdActiveIdx = idx;
          syncCmdResultsActive(false);
        });

        var cIco = document.createElement('span');
        cIco.className = 'cmd-res-ico is-cmd is-' + item.kind;
        cIco.setAttribute('aria-hidden', 'true');
        if (item.kind === 'stock' && item.color) {
          cIco.style.backgroundColor = item.color;
          cIco.style.color = isLightColor(item.color) ? '#14161c' : '#ffffff';
          cIco.textContent = (item.title.charAt(0) || '+').toUpperCase();
        } else {
          cIco.innerHTML = CMD_ICONS[item.kind] || CMD_ICONS.command;
        }
        el.appendChild(cIco);

        var cBody = document.createElement('span');
        cBody.className = 'cmd-res-body';
        var cTtl = document.createElement('span');
        cTtl.className = 'cmd-res-title';
        cTtl.textContent = item.title || '';
        cBody.appendChild(cTtl);
        if (item.subtitle) {
          var cSub = document.createElement('span');
          cSub.className = 'cmd-res-sub';
          cSub.textContent = item.subtitle;
          cBody.appendChild(cSub);
        }
        el.appendChild(cBody);

        var cMeta = document.createElement('span');
        cMeta.className = 'cmd-res-meta';
        var cTag = document.createElement('span');
        var isCopied = item.kind === 'calc' && cmdCopiedKey === cmdItemKey(item);
        cTag.className = 'cmd-res-tag' + (isCopied ? ' ok' : (item.warn ? ' warn' : (item.kind === 'calc' ? ' accent' : '')));
        cTag.textContent = isCopied ? 'Copied' : (item.badge || item.kind);
        cMeta.appendChild(cTag);
        el.appendChild(cMeta);
        listEl.appendChild(el);
      });
      box.appendChild(listEl);
    }

    if (helperItem) {
      var hItem = helperItem.item, hIdx = helperItem.idx;
      var hActive = hIdx === cmdActiveIdx;
      var footEl = document.createElement('div');
      footEl.className = 'cmd-res-footer' + (mainItems.length ? ' has-list' : '');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'cmd-opt-' + hIdx;
      btn.className = 'cmd-res-item cmd-res-helper' + (hActive ? ' is-active' : '');
      btn.tabIndex = -1;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', hActive ? 'true' : 'false');
      btn.dataset.cmdIdx = String(hIdx);
      btn.addEventListener('click', function() { askFromCmdBar(); });
      btn.addEventListener('mousemove', function() {
        if (cmdActiveIdx === hIdx) return;
        cmdActiveIdx = hIdx;
        syncCmdResultsActive(false);
      });

      var hIco = document.createElement('span');
      hIco.className = 'cmd-res-ico is-helper';
      hIco.setAttribute('aria-hidden', 'true');
      hIco.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>';
      btn.appendChild(hIco);

      var hBody = document.createElement('span');
      hBody.className = 'cmd-res-body';
      var eye = document.createElement('span');
      eye.className = 'cmd-res-eyebrow';
      var aTitle = getAssistantTitle();
      var aName = getAssistantName();
      eye.textContent = hItem.mode === 'ask'
        ? aTitle
        : (aTitle + ' \u00b7 Armillary ' + (helperStatus.balance_text || '$0.00'));
      hBody.appendChild(eye);

      var hTtl = document.createElement('span');
      hTtl.className = 'cmd-res-title';
      hTtl.textContent = hItem.mode === 'ask'
        ? ('Ask about \u201c' + hItem.query + '\u201d')
        : ('Top up Armillary to ask ' + aName);
      hBody.appendChild(hTtl);

      var hSub = document.createElement('span');
      hSub.className = 'cmd-res-sub';
      hSub.textContent = hItem.mode === 'ask'
        ? (hIdx === 0
            ? ('Press Enter to open ' + aTitle + ' full-page chat')
            : ('Open ' + aTitle + ' full-page chat via Armillary'))
        : 'Your Armillary balance is empty. Add credit to unlock AI chat.';
      hBody.appendChild(hSub);
      btn.appendChild(hBody);

      var hMeta = document.createElement('span');
      hMeta.className = 'cmd-res-meta';
      var hTag = document.createElement('span');
      hTag.className = 'cmd-res-tag accent';
      hTag.textContent = hItem.mode === 'ask' ? 'Ask' : 'Top up';
      hMeta.appendChild(hTag);
      if (hItem.mode === 'ask' && hIdx > 0) {
        var hk = document.createElement('span');
        hk.className = 'cmd-res-kbd';
        hk.setAttribute('aria-hidden', 'true');
        hk.textContent = 'Shift+\u21b5';
        hMeta.appendChild(hk);
      }
      btn.appendChild(hMeta);
      footEl.appendChild(btn);
      box.appendChild(footEl);
    }

    if (inp) inp.setAttribute('aria-activedescendant', 'cmd-opt-' + cmdActiveIdx);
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
  var currentShipProfile = { avatar: '', color: '', nickname: '' };
  function renderShipAvatar(profile) {
    profile = profile || {};
    currentShipProfile = {
      avatar: profile.avatar || '',
      color: parseProfileHex(profile.color) || '',
      nickname: profile.nickname || ''
    };
    if (typeof syncTrinityBar === 'function') syncTrinityBar();
  }
  function loadShipAvatar() {
    var readContactsSelf = function() {
      return fetch('/~/scry/contacts/v1/self.json')
        .then(function(r) { return r.ok ? r.json() : null; })
        .catch(function() { return null; })
        .then(function(c) {
          if (c && typeof c === 'object') return c;
          return fetch('/~/scry/contacts/self.json')
            .then(function(r) { return r.ok ? r.json() : null; })
            .catch(function() { return null; });
        });
    };
    return Promise.all([
      fetch('/grubbery/contacts/api/facets')
        .then(function(r) { return r.ok ? r.json() : null; })
        .catch(function() { return null; }),
      readContactsSelf()
    ]).then(function(res) {
      var facets = res[0] || {};
      var pub = (facets && typeof facets === 'object' && facets['/public']) || {};
      var self = res[1] || {};
      var avatar = profileField(pub, 'avatar') || profileField(pub, 'image') || profileField(pub, 'picture') ||
        profileField(self, 'avatar');
      var color = profileField(pub, 'color') || profileField(self, 'color');
      var nickname = profileField(pub, 'nickname') || profileField(self, 'nickname');
      renderShipAvatar({ avatar: avatar, color: color, nickname: nickname });
    }).catch(function() {
      renderShipAvatar({});
    });
  }
  function loadHeaderMeta() {
    fetch('/apps/grubbery/profile.json')
      .then(function(r) { return r.json(); })
      .then(function(p) {
        var ship = (p && p.ship) || '';
        if (!ship) return;
        profShip = ship;
        meShip = ship;
        meShipShow();
        renderBento();
        if (typeof syncTrinityBar === 'function') syncTrinityBar();
      })
      .catch(function() {});
    loadShipAvatar();
  }
  function isCalendarTile(t) {
    if (!t || t.hidden || t.suspended || t.widget) return false;
    if (t.root && needsGrant[t.root]) return false;
    if (!t.href || !sameOriginUrl(t.href)) return false;
    var base = String(t.href).replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (/\/calendar$/i.test(base)) return true;
    return /(^|\/)calendar(\.json)?$/i.test(String(t.name || ''));
  }
  function formatClockTime(ms) {
    try {
      return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  }
  function buildCalendarWidget(res, nowMs, baseHref) {
    var rows = Array.isArray(res) ? res : (res && Array.isArray(res.rows) ? res.rows : null);
    if (!rows) return null;
    var now = new Date(nowMs);
    var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    var dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0).getTime();
    var todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var tomorrowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    var items = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || typeof r !== 'object') continue;
      var cat = String(r.cat || '');
      if (cat === 'todo' && r.done) continue;
      var l = typeof r.l === 'number' ? r.l : (typeof r.start === 'number' ? r.start : null);
      var end = typeof r.r === 'number' ? r.r : (typeof r.end === 'number' ? r.end : l);
      if (l == null) continue;
      var allDay = !!(r.all || cat === 'allday' || cat === 'date');
      var effectiveEnd = (end != null && end > l) ? end : (l + 1);
      if (allDay) {
        if (effectiveEnd <= todayUtc || l >= tomorrowUtc) continue;
      } else {
        if (effectiveEnd <= dayStart || l >= dayEnd) continue;
      }
      var m = (r.meta && typeof r.meta === 'object') ? r.meta : {};
      var title = (typeof m.name === 'string' && m.name.trim()) ? m.name.trim()
        : ((typeof r.name === 'string' && r.name.trim()) ? r.name.trim() : '(untitled)');
      var loc = (typeof m.location === 'string' && m.location.trim()) ? m.location.trim() : '';
      var isTodo = cat === 'todo';
      var isNow = !allDay && !isTodo && l <= nowMs && (end != null ? end > nowMs : false);
      var isUpcoming = !allDay && !isTodo && l > nowMs;
      var isPast = !allDay && !isTodo && !isNow && !isUpcoming;
      items.push({
        title: title,
        loc: loc,
        l: l,
        r: end,
        allDay: allDay,
        isTodo: isTodo,
        isNow: isNow,
        isUpcoming: isUpcoming,
        isPast: isPast
      });
    }
    items.sort(function(a, b) {
      var rank = function(x) {
        if (x.isNow) return 0;
        if (x.isUpcoming) return 1;
        if (x.allDay) return 2;
        if (x.isTodo) return 3;
        return 4;
      };
      var ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.l - b.l;
    });
    if (!items.length) {
      return {
        stat: 'Clear today',
        empty: 'Nothing scheduled for today.'
      };
    }
    var active = items.filter(function(x) { return !x.isPast; });
    var count = items.length;
    var stat = count === 1 ? '1 today' : (count + ' today');
    var highlight = null;
    var badge = null;
    var rest = items;
    if (active.length && !active[0].isTodo) {
      var top = active[0];
      var timeStr = top.allDay ? 'All day'
        : (formatClockTime(top.l) + (top.r && top.r > top.l ? (' \u2013 ' + formatClockTime(top.r)) : ''));
      highlight = {
        eyebrow: top.isNow ? 'NOW' : (top.allDay ? 'TODAY' : 'UP NEXT'),
        meta: timeStr,
        title: top.title,
        subtitle: top.loc || ''
      };
      badge = {
        text: top.isNow ? 'Now' : (top.allDay ? stat : formatClockTime(top.l)),
        tone: top.isNow ? 'green' : 'accent'
      };
      rest = items.filter(function(x) { return x !== top; });
    } else {
      badge = { text: stat, tone: active.length ? 'amber' : 'muted' };
    }
    var listItems = rest.slice(0, 3).map(function(x) {
      return {
        title: x.title,
        subtitle: x.loc || (x.allDay ? 'All day' : (x.isTodo ? 'Todo' : '')),
        meta: x.allDay ? 'All day' : (x.isTodo ? 'Todo' : formatClockTime(x.l)),
        tone: x.isNow ? 'green' : (x.isUpcoming ? 'accent' : (x.isTodo ? 'amber' : 'muted')),
        href: baseHref || ''
      };
    });
    var out = { stat: stat, badge: badge };
    if (highlight) out.highlight = highlight;
    if (listItems.length) out.items = listItems;
    return out;
  }
  function scheduleWidgetRepaint() {
    if (dragState) {
      pendingWidgetRepaint = true;
      return;
    }
    paintTiles();
  }
  var widgetRecentFetch = Object.create(null);
  var WIDGET_DEDUPE_MS = 5000;

  function pruneUngrantedWidgets() {
    var pruned = false;
    Object.keys(widgetData).forEach(function(name) {
      var t = tileData[name];
      if (!t || t.hidden || t.suspended || (t.root && needsGrant[t.root])) {
        delete widgetData[name];
        pruned = true;
      }
    });
    return pruned;
  }

  function loadWidgets(opts) {
    var dedupe = !!(opts && opts.dedupe);
    var nowFetch = Date.now();
    var pruned = pruneUngrantedWidgets();
    if (pruned) {
      saveHomeCache();
      scheduleWidgetRepaint();
    }
    var deferRootWidgets = asksInFlight || !!(opts && opts.deferRoot);
    var targets = allTiles.filter(function(t) {
      if (!t || t.hidden || t.suspended || !t.widget || !sameOriginUrl(t.widget)) return false;
      if (t.root && (needsGrant[t.root] || deferRootWidgets)) return false;
      return true;
    });
    var calTargets = allTiles.filter(function(t) {
      if (!isCalendarTile(t)) return false;
      if (t.root && (needsGrant[t.root] || deferRootWidgets)) return false;
      return true;
    });
    if (!targets.length && !calTargets.length) return;
    targets.forEach(function(t) {
      var wKey = 'w:' + t.name + ':' + t.widget;
      if (dedupe && widgetRecentFetch[wKey] && (nowFetch - widgetRecentFetch[wKey]) < WIDGET_DEDUPE_MS) return;
      widgetRecentFetch[wKey] = nowFetch;
      fetch(t.widget, { redirect: 'error' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
          if (t.root && needsGrant[t.root]) return;
          var clean = sanitizeWidgetData(data);
          if (!clean) {
            if (Object.prototype.hasOwnProperty.call(widgetData, t.name)) {
              delete widgetData[t.name];
              saveHomeCache();
              scheduleWidgetRepaint();
            }
            return;
          }
          if (JSON.stringify(clean) === JSON.stringify(widgetData[t.name])) return;
          widgetData[t.name] = clean;
          widgetDateKey = homeCacheUtil.localDateKey();
          saveHomeCache();
          scheduleWidgetRepaint();
        })
        .catch(function() {
          delete widgetRecentFetch[wKey];
          if (Object.prototype.hasOwnProperty.call(widgetData, t.name)) {
            delete widgetData[t.name];
            saveHomeCache();
            scheduleWidgetRepaint();
          }
        });
    });
    if (calTargets.length) {
      var now = new Date();
      var localFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
      var localTo = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0).getTime();
      var utcFrom = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      var utcTo = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      var fromMs = Math.min(localFrom, utcFrom);
      var toMs = Math.max(localTo, utcTo);
      calTargets.forEach(function(t) {
        var base = String(t.href).replace(/[?#].*$/, '').replace(/\/+$/, '');
        var url = base + '/window.json?from=' + fromMs + '&to=' + toMs;
        if (!sameOriginUrl(url)) return;
        var cKey = 'c:' + t.name + ':' + base;
        if (dedupe && widgetRecentFetch[cKey] && (nowFetch - widgetRecentFetch[cKey]) < WIDGET_DEDUPE_MS) return;
        widgetRecentFetch[cKey] = nowFetch;
        fetch(url, { redirect: 'error' })
          .then(function(r) {
            if (!r || !r.ok) {
              delete widgetRecentFetch[cKey];
              return null;
            }
            return r.json();
          })
          .then(function(res) {
            if (t.root && needsGrant[t.root]) return;
            var built = buildCalendarWidget(res, Date.now(), t.href);
            var clean = sanitizeWidgetData(built);
            if (!clean) {
              if (Object.prototype.hasOwnProperty.call(widgetData, t.name)) {
                delete widgetData[t.name];
                saveHomeCache();
                scheduleWidgetRepaint();
              }
              return;
            }
            if (JSON.stringify(clean) === JSON.stringify(widgetData[t.name])) return;
            widgetData[t.name] = clean;
            widgetDateKey = homeCacheUtil.localDateKey();
            saveHomeCache();
            scheduleWidgetRepaint();
          })
          .catch(function() {
            delete widgetRecentFetch[cKey];
          });
      });
    }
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
    if (typeof w.empty === 'string' && w.empty && !w.highlight && !(Array.isArray(w.items) && w.items.length) && !(Array.isArray(w.metrics) && w.metrics.length)) {
      var em = document.createElement('div');
      em.className = 'bento-empty';
      em.textContent = w.empty;
      card.appendChild(em);
    }
    return card;
  }
  function buildDashboardInboxRow(item, tiles, rowIdx) {
    var md = (item && item.metadata) || {};
    var kind = inboxUtil.classify(item);
    var appInfo = inboxUtil.resolveApp(item, tiles, PS);
    var copy = inboxUtil.formatCopy(item, kind, appInfo, PS);

    var wrap = document.createElement('div');
    wrap.className = 'inbox-row kind-' + kind;
    wrap.dataset.noteId = String(item.id || '');
    wrap.dataset.kind = kind;

    var main = document.createElement('button');
    main.type = 'button';
    main.className = 'bento-row inbox-row-main';
    main.onclick = function(e) {
      if (item.ask) {
        var askUrl = inboxUtil.safeNoteUrl ? inboxUtil.safeNoteUrl(item, 'permission') : (md.url && safeUrl(md.url) ? md.url : '');
        if (askUrl) location.href = askUrl;
        else openBell(e);
        return;
      }
      var targetUrl = inboxUtil.safeNoteUrl ? inboxUtil.safeNoteUrl(item, kind) : (md.url && safeUrl(md.url) ? md.url : '');
      if (targetUrl) {
        bellAck(item.id);
        window.open(targetUrl, '_blank', 'noopener');
      } else {
        openBell(e);
      }
    };
    main.appendChild(inboxUtil.createIconEl(document, appInfo, kind, typeof isLightColor === 'function' ? isLightColor : null));

    var rb = document.createElement('span');
    rb.className = 'bento-row-body';

    var top = document.createElement('span');
    top.className = 'inbox-row-top';
    var rt = document.createElement('span');
    rt.className = 'bento-row-title';
    rt.textContent = copy.title;
    top.appendChild(rt);
    if (copy.badge) {
      var bdg = document.createElement('span');
      bdg.className = 'inbox-badge is-' + kind;
      bdg.textContent = copy.badge;
      top.appendChild(bdg);
    }
    if (copy.time) {
      var tm = document.createElement('span');
      tm.className = 'bento-row-meta';
      tm.textContent = copy.time;
      top.appendChild(tm);
    }
    rb.appendChild(top);

    if (copy.subtitle) {
      var rs = document.createElement('span');
      rs.className = 'bento-row-sub';
      rs.textContent = copy.subtitle;
      rb.appendChild(rs);
    }
    main.appendChild(rb);
    wrap.appendChild(main);

    var acts = document.createElement('div');
    acts.className = 'inbox-row-acts';

    if (item.ask) {
      var rev = document.createElement('a');
      rev.className = 'inbox-act inbox-act-review';
      rev.dataset.action = 'review';
      rev.href = (md.url && safeUrl(md.url)) ? md.url : '/apps/grubbery/permits';
      rev.textContent = 'Review';
      rev.setAttribute('aria-label', 'Review: ' + copy.title);
      acts.appendChild(rev);
    } else {
      var readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'inbox-act inbox-act-read';
      readBtn.dataset.action = 'read';
      readBtn.title = 'Mark as read';
      readBtn.setAttribute('aria-label', 'Mark as read: ' + copy.title);
      readBtn.innerHTML = INBOX_SVGS.check + '<span class="inbox-act-lbl">Mark as read</span>';
      readBtn.onclick = function(e) {
        e.stopPropagation();
        bellAck(item.id);
        focusSiblingRow('bento-grid', '.inbox-row', rowIdx);
      };
      acts.appendChild(readBtn);

      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'inbox-act inbox-act-clear';
      clearBtn.dataset.action = 'clear';
      clearBtn.title = 'Clear';
      clearBtn.setAttribute('aria-label', 'Clear: ' + copy.title);
      clearBtn.innerHTML = INBOX_SVGS.clear + '<span class="inbox-act-lbl">Clear</span>';
      clearBtn.onclick = function(e) {
        e.stopPropagation();
        bellClear(item.id);
        focusSiblingRow('bento-grid', '.inbox-row', rowIdx);
      };
      acts.appendChild(clearBtn);
    }

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'inbox-act inbox-act-close';
    closeBtn.dataset.action = 'close';
    closeBtn.title = 'Close';
    closeBtn.setAttribute('aria-label', 'Close: ' + copy.title);
    closeBtn.innerHTML = INBOX_SVGS.close;
    closeBtn.onclick = function(e) {
      e.stopPropagation();
      inboxCloseItem(item.id);
      focusSiblingRow('bento-grid', '.inbox-row', rowIdx);
    };
    acts.appendChild(closeBtn);

    wrap.appendChild(acts);
    return wrap;
  }

  function renderDashboardInboxCard(spec, col, tiles) {
    var dmCount = spec.items.filter(function(x) { return inboxUtil.classify(x) === 'dm'; }).length;
    var stat = '';
    if (dmCount && spec.items.length > dmCount) {
      stat = dmCount + ' DM' + (dmCount === 1 ? '' : 's') + ' \u00b7 ' + spec.items.length + ' total';
    } else if (dmCount) {
      stat = dmCount + ' DM' + (dmCount === 1 ? '' : 's');
    } else if (spec.unread.length) {
      stat = spec.unread.length + ' unread';
    } else {
      stat = spec.asks.length + ' pending';
    }

    var ic = makeBentoCard({
      col: col,
      extraClass: 'bento-inbox' + (dmCount ? ' has-dms' : ''),
      title: 'Inbox',
      stat: stat
    });

    var head = ic.querySelector('.bento-head');
    var trow = ic.querySelector('.bento-title-row');
    if (trow) {
      var ico = document.createElement('span');
      ico.className = 'bento-icon bento-inbox-ico';
      ico.innerHTML = INBOX_SVGS.inbox;
      trow.insertBefore(ico, trow.firstChild);
    }

    if (head) {
      var headActs = document.createElement('div');
      headActs.className = 'inbox-head-acts';
      if (spec.unread.length) {
        var visibleUnreadIds = spec.unread.map(function(x) { return x.id; });
        var ackAll = document.createElement('button');
        ackAll.type = 'button';
        ackAll.className = 'bento-link inbox-head-btn';
        ackAll.dataset.action = 'read-all';
        ackAll.textContent = spec.unread.length === 1 ? 'Mark as read' : 'Mark all read';
        ackAll.onclick = function(e) { e.stopPropagation(); bellAckAll(visibleUnreadIds); };
        headActs.appendChild(ackAll);

        var clrAll = document.createElement('button');
        clrAll.type = 'button';
        clrAll.className = 'bento-link inbox-head-btn';
        clrAll.dataset.action = 'clear-all';
        clrAll.textContent = 'Clear unread';
        clrAll.onclick = function(e) { e.stopPropagation(); bellClearAll(true, visibleUnreadIds); };
        headActs.appendChild(clrAll);
      }
      var openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'bento-link inbox-head-btn';
      openBtn.dataset.action = 'open';
      openBtn.textContent = 'Open';
      openBtn.onclick = function(e) { openBell(e); };
      headActs.appendChild(openBtn);

      var closeCardBtn = document.createElement('button');
      closeCardBtn.type = 'button';
      closeCardBtn.className = 'bento-link inbox-head-close';
      closeCardBtn.dataset.action = 'close-inbox';
      closeCardBtn.title = 'Close Inbox';
      closeCardBtn.setAttribute('aria-label', 'Close Inbox');
      closeCardBtn.innerHTML = INBOX_SVGS.close;
      closeCardBtn.onclick = function(e) {
        e.stopPropagation();
        inboxCloseCard(spec.items.map(function(x) { return x.id; }));
      };
      headActs.appendChild(closeCardBtn);
      head.appendChild(headActs);
    }

    var maxRows = 5;
    var shown = spec.items.slice(0, maxRows);
    var bl = document.createElement('div');
    bl.className = 'bento-list inbox-list';
    shown.forEach(function(item, idx) {
      bl.appendChild(buildDashboardInboxRow(item, tiles, idx));
    });
    ic.appendChild(bl);

    if (spec.items.length > maxRows) {
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'inbox-more';
      more.textContent = 'Show ' + (spec.items.length - maxRows) + ' more';
      more.onclick = function(e) { openBell(e); };
      ic.appendChild(more);
    }

    return ic;
  }

  var bentoCardSeen = Object.create(null);

  function armFadeOnce(el, cls, delayMs) {
    if (!el || !el.classList) return;
    var delay = typeof delayMs === 'number' && delayMs > 0 ? delayMs : 0;
    if (el.style) el.style.animationDelay = delay ? (delay + 'ms') : '';
    el.classList.add(cls);
    var cleaned = false;
    var timer = null;
    var onEnd = function(e) {
      if (e && e.target && e.target !== el) return;
      cleanup();
    };
    var cleanup = function() {
      if (cleaned) return;
      cleaned = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (typeof el.removeEventListener === 'function') {
        el.removeEventListener('animationend', onEnd);
      }
      el.classList.remove(cls);
      if (el.style) el.style.animationDelay = '';
    };
    if (typeof el.addEventListener === 'function') {
      el.addEventListener('animationend', onEnd);
    }
    timer = setTimeout(cleanup, 460 + delay);
  }

  function renderBento() {
    var sec = document.getElementById('bento-section');
    var grid = document.getElementById('bento-grid');
    if (!sec || !grid) return;

    var allAsks = bellNotes.filter(function(x) { return !!x.ask; });
    var allNotes = bellNotes.filter(function(x) { return !x.ask; });
    var allUnread = allNotes.filter(function(x) { return x.mack == null; });
    var activeUnread = inboxUtil.dedupeDashboardUnread(
      allUnread.filter(function(x) { return !inboxDismissed[x.id]; }),
      allAsks,
      PS
    );
    var activeAsks = allAsks.filter(function(x) { return !inboxDismissed[x.id]; });
    var inboxItems = activeUnread.concat(activeAsks).sort(inboxUtil.compareNotes);

    var appWidgets = allTiles.filter(function(t) {
      return !t.hidden && !(t.root && needsGrant[t.root]) && widgetData[t.name];
    });

    // Build cards: Inbox appears ONLY when there are active items, prioritized
    // at the top so incoming DMs surface immediately.
    var cards = [];
    if (inboxItems.length) {
      cards.push({ kind: 'inbox', key: 'inbox', items: inboxItems, unread: activeUnread, asks: activeAsks });
    }
    appWidgets.forEach(function(t) {
      cards.push({ kind: 'widget', key: 'widget:' + t.name, tile: t, data: widgetData[t.name] });
    });

    if (!cards.length) {
      bentoCardSeen = Object.create(null);
      grid.innerHTML = '';
      sec.classList.add('is-hidden');
      return;
    }

    var collapsed = bentoCollapsed();
    var dmCount = inboxItems.filter(function(x) { return inboxUtil.classify(x) === 'dm'; }).length;
    var subText = '';
    if (collapsed) {
      var bits = [];
      if (dmCount) bits.push(dmCount + ' DM' + (dmCount === 1 ? '' : 's'));
      if (activeUnread.length - dmCount > 0) bits.push((activeUnread.length - dmCount) + ' unread');
      if (activeAsks.length) bits.push(activeAsks.length + ' permission' + (activeAsks.length === 1 ? '' : 's'));
      if (appWidgets.length) bits.push(appWidgets.map(function(t) { return t.title || t.name; }).join(', '));
      subText = bits.join(' \u00b7 ');
    } else {
      var labels = [];
      if (inboxItems.length) labels.push('Inbox');
      appWidgets.forEach(function(t) { labels.push(t.title || t.name); });
      subText = labels.join(' \u00b7 ');
    }

    var wasHidden = sec.classList.contains('is-hidden');
    grid.innerHTML = '';
    sec.classList.remove('is-hidden');
    if (wasHidden) armFadeOnce(sec, 'home-fade-in', 0);

    var n = cards.length;
    var rem = n % 3;
    var nextSeen = Object.create(null);
    cards.forEach(function(spec, idx) {
      var col = 'col-4';
      if (n === 1) col = 'col-12';
      else if (n === 2) col = (idx === 0 ? 'col-7' : 'col-5');
      else if (rem === 2 && idx >= n - 2) col = 'col-6';
      else if (rem === 1 && idx === n - 1) col = 'col-12';
      try {
        var cardEl = null;
        if (spec.kind === 'widget') {
          cardEl = renderAppWidgetCard(spec.tile, spec.data, col);
        } else if (spec.kind === 'inbox') {
          cardEl = renderDashboardInboxCard(spec, col, allTiles);
        }
        if (cardEl) {
          nextSeen[spec.key] = true;
          if (!wasHidden && !bentoCardSeen[spec.key]) {
            armFadeOnce(cardEl, 'home-fade-in', 0);
          }
          grid.appendChild(cardEl);
        }
      } catch (e) {}
    });
    bentoCardSeen = nextSeen;

    sec.classList.toggle('is-collapsed', collapsed);
    var tog = document.getElementById('bento-toggle');
    if (tog) {
      tog.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      tog.title = collapsed
        ? 'Show Today'
        : 'Collapse Today (gives the room to your apps)';
    }

    var sub = document.getElementById('bento-subtitle');
    if (sub) sub.textContent = subText;
  }

  var HOME_CACHE_KEY = 'grubbery-home-cache-v1';
  var HOME_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  var homeCacheUtil = (function() {
    function isUnsafeKey(k) {
      return k === '__proto__';
    }
    function localDateKey(now) {
      var d = now instanceof Date ? now : new Date();
      var y = d.getFullYear();
      var m = d.getMonth() + 1;
      var day = d.getDate();
      return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
    }
    function sanitizeCachedTile(t) {
      if (!t || typeof t !== 'object' || typeof t.name !== 'string') return null;
      var nm = t.name.trim();
      if (!nm || nm.length > 200 || isUnsafeKey(nm)) return null;
      var href = (typeof t.href === 'string' && safeUrl(t.href)) ? t.href : '';
      var image = (typeof t.image === 'string' && safeUrl(t.image)) ? t.image : '';
      var widget = (typeof t.widget === 'string' && sameOriginUrl(t.widget)) ? t.widget : '';
      return {
        name: nm,
        title: typeof t.title === 'string' ? t.title : '',
        info: typeof t.info === 'string' ? t.info : '',
        color: typeof t.color === 'string' ? t.color : '',
        image: image,
        href: href,
        kind: typeof t.kind === 'string' ? t.kind : 'app',
        source: typeof t.source === 'string' ? t.source : '',
        root: typeof t.root === 'string' ? t.root : '',
        own: !!t.own,
        hidden: !!t.hidden,
        suspended: !!t.suspended,
        widget: widget
      };
    }
    function sanitizeCachedPrefs(p) {
      var out = {};
      if (!p || typeof p !== 'object') return out;
      if (Array.isArray(p.pinned)) out.pinned = tileLayout.cleanNames(p.pinned);
      if (Array.isArray(p.order)) out.order = tileLayout.cleanNames(p.order);
      if (typeof p['bento-collapsed'] === 'boolean') out['bento-collapsed'] = p['bento-collapsed'];
      if (p.theme === 'dark' || p.theme === 'light') out.theme = p.theme;
      if (typeof p['assistant-name'] === 'string' && p['assistant-name'].trim()) {
        out['assistant-name'] = helperUtil.cleanAssistantName(p['assistant-name']);
      }
      return out;
    }
    function sanitizeNeedsGrantList(list) {
      var out = [];
      if (!Array.isArray(list)) return out;
      var seen = Object.create(null);
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (typeof r !== 'string' || !r || r.length > 256 || isUnsafeKey(r) || seen[r]) continue;
        seen[r] = true;
        out.push(r);
      }
      return out;
    }
    function readSnapshot(raw, nowMs, todayKey) {
      if (typeof raw !== 'string' || !raw) return null;
      var parsed;
      try { parsed = JSON.parse(raw); } catch (e) { return null; }
      if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
      var ts = parsed.ts;
      var now = typeof nowMs === 'number' ? nowMs : Date.now();
      if (typeof ts !== 'number' || !isFinite(ts) || ts > now + 60000 || (now - ts) > HOME_CACHE_MAX_AGE_MS) {
        return null;
      }
      if (!Array.isArray(parsed.tiles) || !parsed.tiles.length) return null;
      var tiles = [];
      for (var i = 0; i < parsed.tiles.length; i++) {
        var st = sanitizeCachedTile(parsed.tiles[i]);
        if (st) tiles.push(st);
      }
      if (!tiles.length) return null;
      var grants = sanitizeNeedsGrantList(parsed.needsGrant);
      var grantSet = Object.create(null);
      grants.forEach(function(r) { grantSet[r] = true; });
      var tileMap = Object.create(null);
      tiles.forEach(function(t) { tileMap[t.name] = t; });
      var widgets = Object.create(null);
      var today = todayKey || localDateKey(new Date(now));
      if (parsed.date === today && parsed.widgets && typeof parsed.widgets === 'object') {
        Object.keys(parsed.widgets).forEach(function(k) {
          if (isUnsafeKey(k)) return;
          var t = tileMap[k];
          if (t && t.root && grantSet[t.root]) return;
          var clean = sanitizeWidgetData(parsed.widgets[k]);
          if (clean) widgets[k] = clean;
        });
      }
      return {
        prefs: sanitizeCachedPrefs(parsed.prefs),
        tiles: tiles,
        widgets: widgets,
        needsGrant: grants
      };
    }
    function encodeSnapshot(p, tiles, widgets, nowMs, todayKey, grantsMap) {
      var cleanTiles = [];
      if (Array.isArray(tiles)) {
        for (var i = 0; i < tiles.length; i++) {
          var st = sanitizeCachedTile(tiles[i]);
          if (st) cleanTiles.push(st);
        }
      }
      if (!cleanTiles.length) return null;
      var now = typeof nowMs === 'number' ? nowMs : Date.now();
      var grantList = grantsMap && typeof grantsMap === 'object'
        ? sanitizeNeedsGrantList(Object.keys(grantsMap).filter(function(k) { return !!grantsMap[k]; }))
        : [];
      var grantSet = Object.create(null);
      grantList.forEach(function(r) { grantSet[r] = true; });
      var tileMap = Object.create(null);
      cleanTiles.forEach(function(t) { tileMap[t.name] = t; });
      var safeWidgets = {};
      if (widgets && typeof widgets === 'object') {
        Object.keys(widgets).forEach(function(k) {
          if (isUnsafeKey(k)) return;
          var t = tileMap[k];
          if (t && t.root && grantSet[t.root]) return;
          if (widgets[k]) safeWidgets[k] = widgets[k];
        });
      }
      return JSON.stringify({
        v: 1,
        ts: now,
        date: todayKey || localDateKey(new Date(now)),
        prefs: sanitizeCachedPrefs(p),
        tiles: cleanTiles,
        widgets: safeWidgets,
        needsGrant: grantList
      });
    }
    return {
      localDateKey: localDateKey,
      sanitizeCachedTile: sanitizeCachedTile,
      sanitizeCachedPrefs: sanitizeCachedPrefs,
      readSnapshot: readSnapshot,
      encodeSnapshot: encodeSnapshot
    };
  })();

  function saveHomeCache() {
    if (typeof localStorage === 'undefined' || !localStorage || typeof localStorage.setItem !== 'function') return;
    if (!allTiles.length) {
      try { if (typeof localStorage.removeItem === 'function') localStorage.removeItem(HOME_CACHE_KEY); } catch (e) {}
      return;
    }
    try {
      var today = homeCacheUtil.localDateKey();
      var widgetsToSave = (widgetDateKey === today) ? widgetData : {};
      var encoded = homeCacheUtil.encodeSnapshot(prefs, allTiles, widgetsToSave, Date.now(), today, needsGrant);
      if (encoded) localStorage.setItem(HOME_CACHE_KEY, encoded);
    } catch (e) {}
  }

  function hydrateFromHomeCache() {
    if (allTiles.length) return false;
    if (typeof localStorage === 'undefined' || !localStorage || typeof localStorage.getItem !== 'function') return false;
    var raw = null;
    try { raw = localStorage.getItem(HOME_CACHE_KEY); } catch (e) { return false; }
    var nowMs = Date.now();
    var today = homeCacheUtil.localDateKey(new Date(nowMs));
    var snap = homeCacheUtil.readSnapshot(raw, nowMs, today);
    if (!snap) return false;
    prefs = Object.assign({}, prefs || {}, snap.prefs);
    prefsFromCache = true;
    if (prefs.theme === 'dark' || prefs.theme === 'light') {
      applyTheme(prefs.theme, true);
    }
    if (prefs['assistant-name']) {
      helperStatus.assistant_name = helperUtil.cleanAssistantName(prefs['assistant-name']);
      syncAssistantNameUI();
    }
    needsGrant = Object.create(null);
    snap.needsGrant.forEach(function(r) { needsGrant[r] = true; });
    tilesState = 'ready';
    tileData = Object.create(null);
    snap.tiles.forEach(function(t) { tileData[t.name] = t; });
    allTiles = snap.tiles;
    widgetData = Object.create(null);
    Object.keys(snap.widgets || {}).forEach(function(k) { widgetData[k] = snap.widgets[k]; });
    widgetDateKey = Object.keys(widgetData).length ? today : '';
    paintTiles();
    prewarmTiles();
    loadWidgets({ deferRoot: true });
    return true;
  }

  function loadPrefs() {
    return fetch('/apps/grubbery/launcher.json')
      .then(function(r) {
        if (!r || r.ok === false) throw new Error('prefs');
        return r.json();
      })
      .then(function(p) {
        var wasCached = prefsFromCache;
        prefsFromCache = false;
        prefs = p || {};
        if (pendingPinDeltas.length) {
          var livePinned = tileLayout.cleanNames(prefs.pinned);
          pendingPinDeltas.forEach(function(d) {
            var has = livePinned.indexOf(d.name) >= 0;
            if (d.shouldPin && !has) livePinned.push(d.name);
            else if (!d.shouldPin && has) livePinned = livePinned.filter(function(n) { return n !== d.name; });
          });
          pendingPinDeltas = [];
          if (!prefPendingPatch) prefPendingPatch = {};
          prefRollback.pinned = clonePrefVal(prefs.pinned);
          prefs.pinned = livePinned;
          prefPendingPatch.pinned = livePinned;
        }
        if (prefPendingPatch) {
          Object.keys(prefPendingPatch).forEach(function(k) {
            if (!Object.prototype.hasOwnProperty.call(prefRollback, k)) {
              prefRollback[k] = clonePrefVal(prefs[k]);
            }
            prefs[k] = prefPendingPatch[k];
          });
        }
        if (prefs.theme === 'dark' || prefs.theme === 'light') {
          applyTheme(prefs.theme);
        }
        if (prefs['assistant-name']) {
          helperStatus.assistant_name = helperUtil.cleanAssistantName(prefs['assistant-name']);
          syncAssistantNameUI();
        }
        if (wasCached && allTiles.length) {
          paintTiles();
          saveHomeCache();
        }
        if (prefPendingPatch) flushPrefs();
      })
      .catch(function() {
        var wasCached = prefsFromCache;
        prefsFromCache = false;
        prefs = prefs || {};
        pendingPinDeltas = [];
        if (wasCached && allTiles.length) paintTiles();
        if (prefPendingPatch) flushPrefs();
      });
  }
  // serialize preference POSTs and coalesce rapid drags/pins so an older
  // write can never land after a newer one on the ship.
  var prefRollback = {};
  function clonePrefVal(v) {
    return Array.isArray(v) ? v.slice() : v;
  }
  function flushPrefs() {
    if (prefsFromCache || prefFlushInFlight || !prefPendingPatch) return;
    var body = prefPendingPatch;
    var sentKeys = Object.keys(body);
    prefPendingPatch = null;
    prefFlushInFlight = true;
    fetch('/grubbery/tiles/launcher', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then(function(r) {
        if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : 0));
        sentKeys.forEach(function(k) {
          if (!prefPendingPatch || !Object.prototype.hasOwnProperty.call(prefPendingPatch, k)) {
            delete prefRollback[k];
          }
        });
      })
      .catch(function() {
        var rolledBack = false;
        sentKeys.forEach(function(k) {
          if (prefPendingPatch && Object.prototype.hasOwnProperty.call(prefPendingPatch, k)) return;
          if (Object.prototype.hasOwnProperty.call(prefRollback, k)) {
            if (prefRollback[k] === undefined) delete prefs[k];
            else prefs[k] = clonePrefVal(prefRollback[k]);
            delete prefRollback[k];
            rolledBack = true;
          }
        });
        if (rolledBack) {
          paintTiles();
          saveHomeCache();
        }
      })
      .then(function() {
        prefFlushInFlight = false;
        if (prefPendingPatch) flushPrefs();
      });
  }
  function savePrefs(patch) {
    if (!patch || typeof patch !== 'object') return;
    if (!prefPendingPatch) prefPendingPatch = {};
    Object.keys(patch).forEach(function(k) {
      if (!Object.prototype.hasOwnProperty.call(prefRollback, k)) {
        prefRollback[k] = clonePrefVal(prefs[k]);
      }
      prefs[k] = patch[k];
      prefPendingPatch[k] = patch[k];
    });
    paintTiles();
    saveHomeCache();
    flushPrefs();
  }
  function setPinTile(name, shouldPin) {
    if (!name) return;
    var cur = getPinned();
    var has = cur.indexOf(name) >= 0;
    if (!!shouldPin === has) return;
    if (prefsFromCache) {
      pendingPinDeltas.push({ name: name, shouldPin: !!shouldPin });
    }
    var next = shouldPin
      ? cur.concat([name])
      : cur.filter(function(n) { return n !== name; });
    savePrefs({ pinned: next });
  }
  function togglePinTile(name) {
    var next = tileLayout.togglePin(name, getPinned(), getOrder());
    if (!next.changed) return;
    if (prefsFromCache) {
      pendingPinDeltas.push({ name: name, shouldPin: next.pinned.indexOf(name) >= 0 });
    }
    savePrefs({ pinned: next.pinned });
  }
  function resetTileLayout() {
    dialog('Clear pinned tiles and restore alphabetical order?', { ok: 'Reset', danger: true }).then(function(yes) {
      if (!yes) return;
      savePrefs({ pinned: [], order: [] });
      closeProfileNow();
    });
  }

  var allTiles = [];
  var tilesState = 'loading';   // loading | ready | failed
  var UTILITY_KINDS = {
    utility: true,
    infra: true,
    infrastructure: true,
    system: true
  };
  function kindOf(t) { return (t && t.kind) || 'app'; }
  function tabOf(t) {
    var k = String(kindOf(t)).toLowerCase();
    return UTILITY_KINDS[k] ? 'utility' : 'app';
  }
  var tileEls = Object.create(null);  // name -> { el, sig }
  var enteredTileNames = Object.create(null);
  var loadingTile = document.getElementById('loading-tile');
  function tileSig(t) {
    // Include widget badge (gated identically to buildTile) and permission warning
    // so live badge updates or grant changes rebuild the tile cleanly.
    var wBadge = !(t.root && needsGrant[t.root]) && !t.suspended && widgetData[t.name] && widgetData[t.name].badge;
    var badgeText = (wBadge && wBadge.text) ? String(wBadge.text) : '';
    var badgeTone = (wBadge && wBadge.text && wBadge.tone) ? String(wBadge.tone) : '';
    return [t.title, t.info, t.color, t.image, t.href, t.kind, t.root,
            !!t.own, t.source || '', t.widget || '', !!t.hidden,
            !!t.suspended, !!(t.root && needsGrant[t.root]),
            badgeText, badgeTone].join('\u0001');
  }
  function getTileEl(t) {
    var c = tileEls[t.name], sig = tileSig(t);
    if (c && c.sig === sig) return c.el;
    var el = buildTile(t);
    tileEls[t.name] = { el: el, sig: sig };
    return el;
  }
  function syncTileEl(el, pinned, reorderable) {
    var canDrag = !!reorderable && !prefsFromCache;
    el.classList.toggle('is-pinned', !!pinned);
    el.classList.toggle('reorderable', canDrag);
    el.draggable = canDrag;
    var pb = el.querySelector('.tile-pin-btn');
    if (pb) {
      pb.title = pinned ? 'Unpin' : 'Pin to top';
      pb.setAttribute('aria-label', pinned ? 'Unpin' : 'Pin to top');
      pb.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    }
    return el;
  }
  function openAppDrawer() {
    var tb = document.getElementById('trinity-bar');
    if (tb && typeof tb.openPanel === 'function') tb.openPanel('matrix');
  }
  function currentGridTiles() {
    return allTiles.filter(function(t) {
      return !t.hidden && isTilePinned(t.name);
    });
  }
  function syncChildrenInPlace(parent, desired) {
    if (!parent) return false;
    var cur = parent.children || [];
    var same = cur.length === desired.length;
    if (same) {
      for (var i = 0; i < desired.length; i++) {
        if (cur[i] !== desired[i]) { same = false; break; }
      }
    }
    if (same) return false;
    var toRemove = [];
    for (var j = 0; j < cur.length; j++) {
      if (desired.indexOf(cur[j]) < 0) toRemove.push(cur[j]);
    }
    toRemove.forEach(function(n) { parent.removeChild(n); });
    for (var k = 0; k < desired.length; k++) {
      var want = desired[k];
      var at = (parent.children && parent.children[k]) || null;
      if (at === want) continue;
      if (typeof parent.insertBefore === 'function' && at) {
        parent.insertBefore(want, at);
      } else {
        while (parent.children && parent.children.length > k) {
          parent.removeChild(parent.children[k]);
        }
        for (var m = k; m < desired.length; m++) {
          parent.appendChild(desired[m]);
        }
        break;
      }
    }
    return true;
  }
  function paintTiles() {
    var emptyBox = document.getElementById('pinned-empty');
    var desired = [];
    if (tilesState === 'loading' && !allTiles.length) {
      if (tilesDiv.style) tilesDiv.style.display = '';
      if (emptyBox && emptyBox.style) emptyBox.style.display = 'none';
      if (loadingTile) desired.push(loadingTile);
    } else if (tilesState === 'error' && !allTiles.length) {
      if (tilesDiv.style) tilesDiv.style.display = 'none';
      if (emptyBox && emptyBox.style) emptyBox.style.display = 'none';
    } else {
      var pinnedVisible = currentGridTiles();
      var orderedPinned = tileLayout.partitionAndOrder(pinnedVisible, getPinned(), getOrder()).pinned;
      if (!orderedPinned.length) {
        if (tilesDiv.style) tilesDiv.style.display = 'none';
        if (emptyBox && emptyBox.style) {
          var wasEmptyHidden = emptyBox.style.display === 'none';
          emptyBox.style.display = '';
          if (wasEmptyHidden) armFadeOnce(emptyBox, 'home-fade-in', 0);
        }
      } else {
        if (tilesDiv.style) tilesDiv.style.display = '';
        if (emptyBox && emptyBox.style) emptyBox.style.display = 'none';
        orderedPinned.forEach(function(t, idx) {
          var el = syncTileEl(getTileEl(t), true, true);
          if (!enteredTileNames[t.name]) {
            enteredTileNames[t.name] = true;
            armFadeOnce(el, 'tile-enter', Math.min(idx, 8) * 24);
          }
          desired.push(el);
        });
      }
    }
    if (syncChildrenInPlace(tilesDiv, desired)) {
      closeTileMenu(false);
    }
    renderBento();
    renderCmdResults();
    syncTrinityBar();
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
    if (!e.touches || e.touches.length !== 1) return;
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
    if (!e.altKey) return;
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
  function renderTiles(tiles, opts) {
    tilesState = 'ready';
    tileData = Object.create(null);
    tiles.forEach(function(t) {
      if (t && typeof t.name === 'string' && t.name && t.name !== '__proto__') {
        tileData[t.name] = t;
      }
    });
    allTiles = tiles.filter(function(t) {
      return t && typeof t.name === 'string' && Object.prototype.hasOwnProperty.call(tileData, t.name);
    });
    // Keep unchanged tile DOM nodes intact (getTileEl checks tileSig) so live
    // revalidation after instant cache hydration never flickers or re-fades.
    Object.keys(tileEls).forEach(function(name) {
      if (!Object.prototype.hasOwnProperty.call(tileData, name)) delete tileEls[name];
    });
    paintTiles();
    saveHomeCache();
    prewarmTiles();
    loadWidgets(opts && opts.dedupeWidgets ? { dedupe: true } : null);
  }

  function loadTiles() {
    var hadCache = allTiles.length > 0;
    if (!hadCache) { tilesState = 'loading'; paintTiles(); }
    asksInFlight = true;
    var asksPromise = unansweredAsks().catch(function() { return []; });
    asksPromise.then(function(asks) {
      asksInFlight = false;
      var nextGrant = Object.create(null);
      (asks || []).forEach(function(a) {
        if (a && typeof a.app === 'string' && a.app && a.app !== '__proto__') {
          nextGrant[a.app] = true;
        }
      });
      var prevKeys = Object.keys(needsGrant).sort().join('\u0000');
      var nextKeys = Object.keys(nextGrant).sort().join('\u0000');
      needsGrant = nextGrant;
      var pruned = pruneUngrantedWidgets();
      if (allTiles.length) {
        if (prevKeys !== nextKeys || pruned) {
          paintTiles();
        }
        saveHomeCache();
        loadWidgets({ dedupe: true });
      }
    });
    Promise.all([
      loadPrefs(),
      fetch('/grubbery/tiles/tiles.json').then(function(r) {
        if (!r || r.ok === false) throw new Error('tiles');
        return r.json();
      })
    ])
      .then(function(res) {
        if (!Array.isArray(res[1])) throw new Error('tiles');
        renderTiles(res[1], hadCache ? { dedupeWidgets: true } : null);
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
  function suiteOf(t) {
    var m = /^\/apps\/shell\/desks\/([^/]+)(\/|$)/.exec((t && t.root) || '');
    return m ? m[1] : null;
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
        syncTrinityBar();
        return r.text().then(function(err) {
          dialog((nextHidden ? 'hide' : 'unhide') + ' failed (' + r.status + '): ' + (err || 'no reason given'), { notice: true });
        });
      }
      loadTiles();
    }).catch(function(e) {
      syncTrinityBar();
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
    if (!t.hidden) {
      items.push({ action: 'pin', label: isTilePinned(t.name) ? 'Unpin from Home' : 'Pin to Home' });
    }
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

  function isTriggerButton(el) {
    if (!el || !el.setAttribute) return false;
    var tag = String(el.tagName || '').toLowerCase();
    return tag !== 'grubbery-trinity' && tag !== 'grubbery-topbar';
  }
  function closeTileMenu(restoreFocus) {
    if (tileMenuEl) {
      tileMenuEl.remove();
      tileMenuEl = null;
    }
    if (tileMenuState) {
      if (tileMenuState.tileEl) tileMenuState.tileEl.classList.remove('menu-open');
      if (tileMenuState.triggerEl) {
        if (isTriggerButton(tileMenuState.triggerEl)) {
          tileMenuState.triggerEl.setAttribute('aria-expanded', 'false');
        }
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
    else if (action === 'pin') togglePinTile(name);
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
    if (isTriggerButton(triggerEl)) triggerEl.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('.tile-menu-item');
    if (first && first.focus) first.focus();
  }

  document.addEventListener('click', function(e) {
    if (!tileMenuEl) return;
    if (e.target && e.target.closest && e.target.closest('.tile-menu, .tile-menu-btn')) return;
    closeTileMenu(false);
  });
  function hasTopOverlayOpen() {
    if (document.querySelector && document.querySelector('.dlg-back')) return true;
    var overlays = ['dialer-backdrop', 'edit-backdrop', 'get-backdrop', 'profile-backdrop', 'me-backdrop'];
    for (var i = 0; i < overlays.length; i++) {
      var el = document.getElementById(overlays[i]);
      if (el && el.classList && el.classList.contains('open')) return true;
    }
    return false;
  }
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && tileMenuEl) closeTileMenu(true);
    else if (e.key === 'Escape' && isBellOpen() && !hasTopOverlayOpen()) closeBellNow();
    else if (e.key === 'Tab') {
      trapDialerFocus(e);
      trapBellFocus(e);
    }
  });
  // captured, so it hears whichever box scrolls: #home-main, or the page
  document.addEventListener('scroll', function() { if (tileMenuEl) closeTileMenu(false); }, true);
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
    if (t.suspended) row('Status', text('Suspended'));
    if (isTilePinned(t.name)) row('Pinned', text('pinned to Home'));
    if (t.hidden) row('Shown', text('hidden from the app drawer'));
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

  // -- Shared top bar sync, fuzzy Call dialer, and Trunk WebRTC voice calls --
  function syncTrinityBar() {
    var tb = document.getElementById('trinity-bar');
    if (!tb || typeof tb.setData !== 'function') return;
    var asks = bellNotes.filter(function(x) { return !!x.ask; });
    var rawUnread = bellNotes.filter(function(x) { return !x.ask && x.mack == null; });
    var unreadInbox = (inboxUtil && typeof inboxUtil.dedupeDashboardUnread === 'function')
      ? inboxUtil.dedupeDashboardUnread(rawUnread, asks, PS).length
      : rawUnread.length;
    var pendingCount = Object.keys(needsGrant || {}).length;
    if (asks.length > pendingCount) pendingCount = asks.length;
    tb.setData({
      ship: profShip || meShip || '',
      profile: currentShipProfile,
      tiles: allTiles,
      prefs: prefs,
      pendingAsks: needsGrant,
      pendingCount: pendingCount,
      unreadInbox: unreadInbox,
      helperStatus: helperStatus
    });
  }

  function wireTrinityBar() {
    var tb = document.getElementById('trinity-bar');
    if (!tb || !tb.addEventListener) return;
    tb.addEventListener('trinity-ai-open', function(e) {
      e.preventDefault();
      var d = (e && e.detail) || {};
      if (d.openTopup) openHelperTopup(d.prompt || '');
      else openAskJake(d.prompt || '');
    });
    tb.addEventListener('trinity-pin-toggle', function(e) {
      e.preventDefault();
      var d = (e && e.detail) || {};
      if (d.name && typeof d.pinned === 'boolean') setPinTile(d.name, d.pinned);
      else if (d.name) togglePinTile(d.name);
    });
    tb.addEventListener('trinity-unhide', function(e) {
      e.preventDefault();
      var d = (e && e.detail) || {};
      var t = d.name && tileData[d.name];
      if (t && t.hidden) toggleHideTile(t);
    });
    tb.addEventListener('trinity-tile-manage', function(e) {
      e.preventDefault();
      var d = (e && e.detail) || {};
      var t = d.tile && tileData[d.tile.name];
      if (!t) return;
      var coords = null;
      if (d.anchor && typeof d.anchor.getBoundingClientRect === 'function') {
        var r = d.anchor.getBoundingClientRect();
        if (r && (r.width || r.height)) coords = { x: r.left, y: r.bottom + 4 };
      }
      var fallbackTrigger = document.getElementById('trinity-bar') || document.getElementById('cmd-input');
      openTileMenu(null, fallbackTrigger, t.name, coords);
    });
    tb.addEventListener('trinity-settings', function(e) {
      e.preventDefault();
      openSettings();
    });
    tb.addEventListener('trinity-profile', function(e) {
      e.preventDefault();
      openMe();
    });
    tb.addEventListener('trinity-inbox', function(e) {
      e.preventDefault();
      openBell();
    });
    tb.addEventListener('trinity-install', function(e) {
      e.preventDefault();
      openAdd('ships');
    });
    tb.addEventListener('trinity-theme-change', function(e) {
      var t = e && e.detail && e.detail.theme;
      if (t === 'dark' || t === 'light') {
        prefs.theme = t;
        applyTheme(t, true);
      }
    });
  }

  var CALL_RECENTS_KEY = 'grubbery-call-recents';
  var CALL_MIC_KEY = 'grubbery-call-mic';
  var CALL_SPK_KEY = 'grubbery-call-spk';
  var MAX_CALL_RECENTS = 12;
  var CALL_RING_TIMEOUT_MS = 45000;
  var CALL_ICE_GATHER_TIMEOUT_MS = 6000;
  var CALL_POKE_TIMEOUT_MS = 12000;
  var ICO_MIC_ON = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';
  var ICO_MIC_OFF = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';

  var dialerUtil = (function() {
    function contactField(obj, keys) {
      if (!obj || typeof obj !== 'object') return '';
      for (var i = 0; i < keys.length; i++) {
        var v = obj[keys[i]];
        if (typeof v === 'string' && v.trim()) return v.trim();
        if (v && typeof v === 'object') {
          if (typeof v.s === 'string' && v.s.trim()) return v.s.trim();
          if (typeof v.value === 'string' && v.value.trim()) return v.value.trim();
        }
      }
      return '';
    }

    function normalizeShipKey(raw) {
      var s = String(raw || '').trim().toLowerCase();
      if (!s) return '';
      return s.charAt(0) === '~' ? s : ('~' + s);
    }

    function isSep(ch) {
      return ch === ' ' || ch === '-' || ch === '_' || ch === '~' || ch === '.' || ch === '/';
    }

    function editDistanceAtMost1(a, b) {
      var la = a.length;
      var lb = b.length;
      if (Math.abs(la - lb) > 1) return false;
      if (a === b) return true;
      var i = 0;
      var j = 0;
      var diffs = 0;
      while (i < la && j < lb) {
        if (a.charAt(i) === b.charAt(j)) {
          i++;
          j++;
          continue;
        }
        diffs++;
        if (diffs > 1) return false;
        if (la === lb) {
          // Adjacent transposition (e.g., lodple <-> lodpel)
          if (i + 1 < la && a.charAt(i) === b.charAt(j + 1) && a.charAt(i + 1) === b.charAt(j)) {
            i += 2;
            j += 2;
            continue;
          }
          i++;
          j++;
        } else if (la > lb) {
          i++;
        } else {
          j++;
        }
      }
      if (i < la || j < lb) diffs++;
      return diffs <= 1;
    }

    function fuzzyScore(rawQuery, rawText, allowTypo, allowSubseq) {
      var q = String(rawQuery || '').trim().toLowerCase();
      var t = String(rawText || '').trim().toLowerCase();
      if (!q || !t) return -1;
      if (t === q) return 1000;
      if (t.indexOf(q) === 0) return Math.max(600, 800 - (t.length - q.length));
      var subIdx = t.indexOf(q);
      if (subIdx > 0) {
        if (isSep(t.charAt(subIdx - 1))) return Math.max(520, 680 - subIdx * 2);
        return Math.max(360, 520 - subIdx * 2);
      }
      if (allowSubseq !== false) {
        var qi = 0;
        var score = 0;
        var streak = 0;
        var prevIdx = -2;
        for (var ti = 0; ti < t.length && qi < q.length; ti++) {
          if (t.charAt(ti) === q.charAt(qi)) {
            if (ti === 0 || isSep(t.charAt(ti - 1))) score += 26;
            if (ti === prevIdx + 1) {
              streak++;
              score += 18 + Math.min(streak * 4, 24);
            } else {
              streak = 0;
              score += 8;
              if (prevIdx >= 0) score -= Math.min(ti - prevIdx - 1, 8);
            }
            prevIdx = ti;
            qi++;
          }
        }
        if (qi === q.length) {
          return Math.max(10, Math.min(450, 120 + score - Math.min(t.length, 40)));
        }
      }
      if (allowTypo && q.length >= 4) {
        var words = t.split(/[\s\-_~./]+/);
        for (var wi = 0; wi < words.length; wi++) {
          var w = words[wi];
          if (!w || Math.abs(w.length - q.length) > 1) continue;
          if (editDistanceAtMost1(q, w)) return 180;
        }
      }
      return -1;
    }

    function scoreSingleQuery(contact, q, allowTypo, allowSubseq) {
      var qNoTilde = q.replace(/^~+/, '');
      var qBare = q.replace(/[~_\-\s]+/g, '');
      var best = -1;
      var check = function(query, val, boost) {
        if (!query || !val) return;
        var s = fuzzyScore(query, val, allowTypo, allowSubseq);
        if (s >= 0 && s + boost > best) best = s + boost;
      };
      check(q, contact.petName, 25);
      check(q, contact.nick, 15);
      check(q, contact.ship, 5);
      if (contact.ship) {
        var shipNoTilde = contact.ship.replace(/^~/, '');
        check(q, shipNoTilde, 10);
        if (qNoTilde && qNoTilde !== q) {
          check(qNoTilde, shipNoTilde, 10);
        }
        if (qBare) {
          var shipCompact = shipNoTilde.replace(/-/g, '');
          check(qBare, shipCompact, 0);
        }
      }
      if (qBare) {
        if (contact.petName) check(qBare, contact.petName.replace(/[\s\-_.'~]+/g, ''), 10);
        if (contact.nick) check(qBare, contact.nick.replace(/[\s\-_.'~]+/g, ''), 5);
      }
      if (contact.phone) check(q, contact.phone, 0);
      if (Array.isArray(contact.tags) && contact.tags.length) {
        for (var ti = 0; ti < contact.tags.length; ti++) {
          check(q, contact.tags[ti], 5);
        }
      }
      return best;
    }

    function scoreContact(contact, rawQuery) {
      var q = String(rawQuery || '').trim().toLowerCase();
      if (!q) return 0;
      var isSaved = contact.saved !== false;
      var best = scoreSingleQuery(contact, q, isSaved, isSaved);
      if (q.indexOf(' ') >= 0) {
        var parts = q.split(/\s+/).filter(Boolean);
        if (parts.length > 1) {
          var sum = 0;
          var allOk = true;
          for (var i = 0; i < parts.length; i++) {
            var ps = scoreSingleQuery(contact, parts[i], isSaved, isSaved);
            if (ps < 0) {
              allOk = false;
              break;
            }
            sum += ps;
          }
          if (allOk) {
            var avg = Math.round(sum / parts.length) + 20;
            if (avg > best) best = avg;
          }
        }
      }
      return best;
    }

    function addTag(contact, tag) {
      var t = String(tag || '').trim();
      if (!t) return;
      if (!Array.isArray(contact.tags)) contact.tags = [];
      var low = t.toLowerCase();
      for (var i = 0; i < contact.tags.length; i++) {
        if (contact.tags[i].toLowerCase() === low) return;
      }
      contact.tags.push(t);
    }

    function looksLikeShipKey(raw) {
      var s = String(raw || '').trim().toLowerCase().replace(/^~/, '');
      if (!s || s === '__proto__' || s === 'constructor' || s === 'prototype') return false;
      return /^[a-z][a-z0-9-]*$/.test(s);
    }

    function mergeContacts(sources) {
      sources = sources || {};
      var byShip = Object.create(null);
      var ensure = function(rawShip, isSaved) {
        var ship = normalizeShipKey(rawShip);
        if (!ship || !looksLikeShipKey(ship)) return null;
        if (!byShip[ship]) {
          byShip[ship] = {
            ship: ship,
            petName: '',
            nick: '',
            avatar: '',
            color: '',
            phone: '',
            tags: [],
            saved: !!isSaved
          };
        } else if (isSaved) {
          byShip[ship].saved = true;
        }
        return byShip[ship];
      };

      var overlays = sources.overlays && typeof sources.overlays === 'object' ? sources.overlays : {};
      Object.keys(overlays).forEach(function(k) {
        var c = ensure(k, true);
        if (!c) return;
        var f = overlays[k] || {};
        c.petName = contactField(f, ['nickname', 'petname', 'petName', 'name']) || c.petName;
        c.phone = contactField(f, ['phone', 'tel']) || c.phone;
        c.avatar = contactField(f, ['avatar', 'image', 'picture']) || c.avatar;
        c.color = contactField(f, ['color']) || c.color;
        if (Array.isArray(f.labels)) {
          f.labels.forEach(function(lbl) { addTag(c, lbl); });
        }
      });

      var profiles = sources.profiles && typeof sources.profiles === 'object' ? sources.profiles : {};
      Object.keys(profiles).forEach(function(k) {
        var c = ensure(k, true);
        if (!c) return;
        var f = profiles[k] || {};
        c.nick = contactField(f, ['nickname', 'name']) || c.nick;
        c.avatar = c.avatar || contactField(f, ['avatar', 'image', 'picture']);
        c.color = c.color || contactField(f, ['color']);
        c.phone = c.phone || contactField(f, ['phone', 'tel']);
      });

      var book = sources.book && typeof sources.book === 'object' ? sources.book : {};
      Object.keys(book).forEach(function(id) {
        var f = book[id] || {};
        var ship = contactField(f, ['ship', 'patp']);
        if (!ship) return;
        var c = ensure(ship, true);
        if (!c) return;
        c.petName = c.petName || contactField(f, ['nickname', 'name']);
        c.phone = c.phone || contactField(f, ['phone', 'tel']);
        if (Array.isArray(f.labels)) {
          f.labels.forEach(function(lbl) { addTag(c, lbl); });
        }
      });

      // Tlon v1 explicit contact book (/~/scry/contacts/v1/book.json):
      // values are [profileObj, overlayObj] tuples or plain profile objects.
      var tlonBook = sources.tlonBook && typeof sources.tlonBook === 'object' ? sources.tlonBook : {};
      Object.keys(tlonBook).forEach(function(k) {
        var c = ensure(k, true);
        if (!c) return;
        var raw = tlonBook[k];
        var prof = Array.isArray(raw) ? (raw[0] || {}) : (raw || {});
        var ov = Array.isArray(raw) ? (raw[1] || {}) : {};
        c.petName = c.petName || contactField(ov, ['nickname', 'petname', 'petName', 'name']);
        c.nick = c.nick || contactField(prof, ['nickname', 'name']);
        c.avatar = c.avatar || contactField(ov, ['avatar', 'image', 'picture']) || contactField(prof, ['avatar', 'image', 'picture']);
        c.color = c.color || contactField(ov, ['color']) || contactField(prof, ['color']);
      });

      // %pals (/~/scry/pals/json.json): outgoing pals are user-chosen saved contacts;
      // incoming pal requests are stranger-initiated so they stay saved=false.
      var pals = sources.pals && typeof sources.pals === 'object' ? sources.pals : {};
      if (pals.outgoing && typeof pals.outgoing === 'object') {
        Object.keys(pals.outgoing).forEach(function(k) {
          var c = ensure(k, true);
          if (!c) return;
          var info = pals.outgoing[k];
          if (info && typeof info === 'object' && Array.isArray(info.lists)) {
            info.lists.forEach(function(lbl) { addTag(c, lbl); });
          }
        });
      }
      if (pals.incoming && typeof pals.incoming === 'object') {
        Object.keys(pals.incoming).forEach(function(k) {
          ensure(k, false);
        });
      }

      // Full Tlon directory (/~/scry/contacts/all.json): enriches saved contacts
      // and adds other known ships with saved=false so they stay out of the
      // default browse list yet show up when searching by partial @p or nick.
      var tlon = sources.tlon && typeof sources.tlon === 'object' ? sources.tlon : {};
      Object.keys(tlon).forEach(function(k) {
        var c = ensure(k, false);
        if (!c) return;
        var f = (tlon[k] && typeof tlon[k] === 'object') ? tlon[k] : {};
        c.nick = c.nick || contactField(f, ['nickname', 'name']);
        c.avatar = c.avatar || contactField(f, ['avatar', 'image', 'picture']);
        c.color = c.color || contactField(f, ['color']);
      });

      return Object.keys(byShip).map(function(ship) {
        return byShip[ship];
      }).sort(function(a, b) {
        if (a.saved !== b.saved) return a.saved ? -1 : 1;
        return (a.petName || a.nick || a.ship).localeCompare(b.petName || b.nick || b.ship);
      });
    }

    function filterContacts(contacts, query) {
      var list = Array.isArray(contacts) ? contacts : [];
      var q = String(query || '').trim();
      if (!q) {
        return list.filter(function(c) { return c && c.saved !== false; });
      }
      var scored = [];
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        var sc = scoreContact(c, q);
        if (sc >= 0) {
          scored.push({ contact: c, score: sc, saved: c.saved !== false });
        }
      }
      scored.sort(function(a, b) {
        if (a.saved !== b.saved) return a.saved ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        var la = a.contact.petName || a.contact.nick || a.contact.ship;
        var lb = b.contact.petName || b.contact.nick || b.contact.ship;
        return la.localeCompare(lb);
      });
      return scored.map(function(x) { return x.contact; });
    }

    function filterRecents(recents, contacts, query) {
      var byShip = Object.create(null);
      (Array.isArray(contacts) ? contacts : []).forEach(function(c) {
        if (c && c.ship) byShip[c.ship] = c;
      });
      var q = String(query || '').trim();
      var out = [];
      (Array.isArray(recents) ? recents : []).forEach(function(r) {
        if (!r || !r.ship) return;
        var ship = normalizeShipKey(r.ship);
        var live = byShip[ship] || {};
        var merged = {
          ship: ship,
          petName: live.petName || r.petName || '',
          nick: live.nick || r.nick || '',
          avatar: live.avatar || r.avatar || '',
          color: live.color || r.color || '',
          phone: live.phone || '',
          tags: Array.isArray(live.tags) ? live.tags : [],
          saved: true,
          ts: Number(r.ts) || 0,
          kind: r.kind || 'outgoing'
        };
        if (!q || scoreContact(merged, q) >= 0) out.push(merged);
      });
      return out;
    }

    function rankMatches(recents, contacts, query) {
      var q = String(query || '').trim();
      if (!q) return [];
      var byShip = Object.create(null);
      filterRecents(recents, contacts, q).forEach(function(r) {
        var sc = scoreContact(r, q);
        if (sc < 0) return;
        byShip[r.ship] = { item: r, score: sc, saved: true, isRecent: true, ts: Number(r.ts) || 0 };
      });
      (Array.isArray(contacts) ? contacts : []).forEach(function(c) {
        if (!c || !c.ship || byShip[c.ship]) return;
        var sc = scoreContact(c, q);
        if (sc < 0) return;
        byShip[c.ship] = { item: c, score: sc, saved: c.saved !== false, isRecent: false, ts: 0 };
      });
      return Object.keys(byShip).map(function(k) { return byShip[k]; }).sort(function(a, b) {
        if (a.saved !== b.saved) return a.saved ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        if (a.isRecent !== b.isRecent) return a.isRecent ? -1 : 1;
        if (b.ts !== a.ts) return b.ts - a.ts;
        var la = a.item.petName || a.item.nick || a.item.ship;
        var lb = b.item.petName || b.item.nick || b.item.ship;
        return la.localeCompare(lb);
      }).map(function(x) { return x.item; });
    }

    function buildDialSuggestions(recents, contacts, rawInput, isValidPatp) {
      var raw = String(rawInput || '').trim();
      if (!raw) return [];
      var low = raw.toLowerCase();
      var ranked = rankMatches(recents, contacts, raw);
      var hasTilde = low.charAt(0) === '~';
      var candidatePatp = hasTilde ? low : ('~' + low);
      var validPatp = typeof isValidPatp === 'function' && isValidPatp(candidatePatp);

      if (validPatp) {
        var exactIdx = -1;
        for (var i = 0; i < ranked.length; i++) {
          if (ranked[i].ship === candidatePatp) {
            exactIdx = i;
            break;
          }
        }
        if (hasTilde) {
          var known = exactIdx >= 0
            ? Object.assign({}, ranked[exactIdx], { direct: true })
            : ((Array.isArray(contacts) ? contacts : []).filter(function(c) { return c && c.ship === candidatePatp; }).map(function(c) { return Object.assign({}, c, { direct: true }); })[0] ||
               { ship: candidatePatp, petName: '', nick: '', avatar: '', color: '', direct: true });
          var rest = ranked.filter(function(item) { return item.ship !== candidatePatp; });
          return [known].concat(rest);
        }
        if (low.indexOf('-') >= 0) {
          if (exactIdx >= 0) {
            var exactItem = Object.assign({}, ranked[exactIdx], { direct: true });
            var others = ranked.filter(function(item) { return item.ship !== candidatePatp; });
            return [exactItem].concat(others);
          }
          var directItem = { ship: candidatePatp, petName: '', nick: '', avatar: '', color: '', direct: true };
          return [directItem].concat(ranked);
        }
      }
      return ranked;
    }

    function pickBestDialMatch(recents, contacts, rawInput, isValidPatp) {
      var suggestions = buildDialSuggestions(recents, contacts, rawInput, isValidPatp);
      if (!suggestions.length) return null;
      var top = suggestions[0];
      // Enter only dials saved/recent contacts or explicit/planet direct @p entries;
      // unsaved Tlon directory entries must be clicked deliberately.
      if (top.direct || top.ts || top.saved !== false) return top;
      return null;
    }

    function sdpFingerprint(sdp) {
      var lines = String(sdp || '').replace(/\r\n/g, '\n').split('\n');
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('a=fingerprint:') === 0) {
          return lines[i].slice('a=fingerprint:'.length).trim();
        }
      }
      return '';
    }

    function normalizeIceServers(rawList) {
      var out = [];
      if (Array.isArray(rawList)) {
        for (var i = 0; i < rawList.length; i++) {
          var s = rawList[i];
          if (!s || typeof s !== 'object') continue;
          var url = String(s.url || s.urls || '').trim();
          if (!url) continue;
          var entry = { urls: url };
          if (s.user || s.username) entry.username = String(s.user || s.username);
          if (s.cred || s.credential) entry.credential = String(s.cred || s.credential);
          out.push(entry);
        }
      }
      return out;
    }

    function formatCallDuration(ms) {
      var secs = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
      var h = Math.floor(secs / 3600);
      var m = Math.floor((secs % 3600) / 60);
      var s = secs % 60;
      var pad = function(n) { return n < 10 ? ('0' + n) : String(n); };
      return h > 0 ? (h + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
    }

    function formatRecentAge(ts, now) {
      var n = typeof now === 'number' ? now : Date.now();
      var t = Number(ts) || 0;
      if (!t || t > n) return 'now';
      var diff = Math.floor((n - t) / 1000);
      if (diff < 60) return 'now';
      if (diff < 3600) return Math.floor(diff / 60) + 'm';
      if (diff < 86400) return Math.floor(diff / 3600) + 'h';
      if (diff < 86400 * 30) return Math.floor(diff / 86400) + 'd';
      return Math.floor(diff / (86400 * 30)) + 'mo';
    }

    return {
      fuzzyScore: fuzzyScore,
      scoreContact: scoreContact,
      mergeContacts: mergeContacts,
      filterContacts: filterContacts,
      filterRecents: filterRecents,
      rankMatches: rankMatches,
      buildDialSuggestions: buildDialSuggestions,
      pickBestDialMatch: pickBestDialMatch,
      sdpFingerprint: sdpFingerprint,
      normalizeIceServers: normalizeIceServers,
      formatCallDuration: formatCallDuration,
      formatRecentAge: formatRecentAge
    };
  })();

  var dialerContacts = [];
  var dialerContactsLoaded = false;
  var dialerOpener = null;
  var dialerFetchSeq = 0;
  var dialerTlonAllCache = null;
  var dialerTlonAllPending = null;

  var callState = {
    active: false,
    phase: 'idle', // idle | calling | ringing | connecting | connected | ended | error
    seq: 0,
    callId: '',
    peer: '',
    peerName: '',
    contact: null,
    muted: false,
    answerApplied: false,
    micId: '',
    spkId: '',
    ownShip: '',
    channelUid: '',
    channelReqId: 0,
    es: null,
    pc: null,
    localStream: null,
    deviceChangeHandler: null,
    pendingPokes: {},
    ringTimer: null,
    connectTimer: null,
    durationTimer: null,
    connectedAt: 0
  };

  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      callState.micId = localStorage.getItem(CALL_MIC_KEY) || '';
      callState.spkId = localStorage.getItem(CALL_SPK_KEY) || '';
    }
  } catch (e) {}

  function makeCallUuid() {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    var hex = '0123456789abcdef';
    var out = '';
    for (var i = 0; i < 32; i++) {
      if (i === 8 || i === 12 || i === 16 || i === 20) out += '-';
      out += hex.charAt(Math.floor(Math.random() * 16));
    }
    return out;
  }

  function isValidShipPatp(raw) {
    if (typeof window !== 'undefined' && window.grubberyTrinity && typeof window.grubberyTrinity.isValidPatp === 'function') {
      return window.grubberyTrinity.isValidPatp(raw);
    }
    var s = String(raw || '').trim().toLowerCase().replace(/^~/, '');
    return /^[a-z]{3}(?:[a-z]{3}(?:-[a-z]{6})*(?:--[a-z]{6}(?:-[a-z]{6})*)?)?$/.test(s);
  }
  function readCallRecents() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return [];
      var raw = localStorage.getItem(CALL_RECENTS_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(function(r) { return r && typeof r.ship === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function saveCallRecents(list) {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(CALL_RECENTS_KEY, JSON.stringify(list.slice(0, MAX_CALL_RECENTS)));
      }
    } catch (e) {}
  }
  function recordCallRecent(entry) {
    if (!entry || !entry.ship) return;
    var ship = entry.ship.toLowerCase();
    var next = [{
      ship: ship,
      petName: entry.petName || '',
      nick: entry.nick || '',
      ts: Date.now(),
      kind: entry.kind || 'outgoing'
    }].concat(readCallRecents().filter(function(r) {
      return String(r.ship || '').toLowerCase() !== ship;
    }));
    saveCallRecents(next);
  }
  function clearCallRecents() {
    saveCallRecents([]);
    var inp = document.getElementById('dialer-input');
    renderDialerContacts(inp ? inp.value : '');
  }
  function fillCallAvatar(el, contact, ship, primary) {
    if (!el) return;
    el.innerHTML = '';
    var init = (String(primary || ship || '~').replace(/^~/, '').trim().charAt(0) || '~').toUpperCase();
    var col = parseProfileHex((contact && contact.color) || '');
    if (col) {
      el.style.backgroundColor = col;
      el.style.color = isLightColor(col) ? '#14161c' : '#ffffff';
    } else {
      el.style.backgroundColor = '';
      el.style.color = '';
    }
    if (contact && contact.avatar && safeUrl(contact.avatar)) {
      var img = document.createElement('img');
      img.referrerPolicy = 'no-referrer';
      img.src = contact.avatar;
      img.alt = '';
      img.onerror = function() {
        this.remove();
        el.textContent = init;
      };
      el.appendChild(img);
    } else {
      el.textContent = init;
    }
  }
  function buildDialerRow(c, metaText) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dialer-row';
    btn.dataset.ship = c.ship;

    var av = document.createElement('span');
    av.className = 'dialer-row-av';
    var primary = c.petName || c.nick || c.ship;
    fillCallAvatar(av, c, c.ship, primary);
    btn.appendChild(av);

    var info = document.createElement('span');
    info.className = 'dialer-row-info';
    var nm = document.createElement('span');
    nm.className = 'dialer-row-name';
    nm.textContent = primary;
    info.appendChild(nm);

    var subParts = [];
    if (c.petName && c.nick && c.petName.toLowerCase() !== c.nick.toLowerCase()) {
      subParts.push(c.nick);
    }
    if (c.petName || c.nick) subParts.push(c.ship);
    if (subParts.length) {
      var sub = document.createElement('span');
      sub.className = 'dialer-row-sub';
      sub.textContent = subParts.join(' \u00b7 ');
      info.appendChild(sub);
    }
    btn.appendChild(info);

    if (metaText) {
      var meta = document.createElement('span');
      meta.className = 'dialer-row-meta';
      meta.textContent = metaText;
      btn.appendChild(meta);
    }

    btn.onclick = function() { startQuickCall(c.ship, c.petName || c.nick, c); };
    return btn;
  }
  function renderDialerContacts(filter) {
    var q = String(filter || '').trim();
    var recBox = document.getElementById('dialer-recents');
    var box = document.getElementById('dialer-contacts');
    var recents = readCallRecents();

    // When filtering, render a single score-ranked Matches list so Enter always
    // calls the exact top row shown on screen.
    if (q) {
      if (recBox) recBox.innerHTML = '';
      if (!box) return;
      box.innerHTML = '';
      var ranked = dialerUtil.buildDialSuggestions(recents, dialerContacts, q, isValidShipPatp).slice(0, 12);
      if (!ranked.length) {
        var empq = document.createElement('div');
        empq.className = 'dialer-empty';
        empq.textContent = !dialerContactsLoaded
          ? 'Loading contacts\u2026'
          : 'No matching contacts. Type a full @p (like sampel-palnet or ~sampel-palnet) to call directly.';
        box.appendChild(empq);
        return;
      }
      var mHead = document.createElement('div');
      mHead.className = 'dialer-sec-head';
      var mLbl = document.createElement('span');
      mLbl.className = 'dialer-sec-label';
      mLbl.textContent = 'Matches';
      mHead.appendChild(mLbl);
      box.appendChild(mHead);
      ranked.forEach(function(item) {
        var meta = item.ts ? dialerUtil.formatRecentAge(item.ts) : (item.direct ? 'Direct @p' : (item.saved === false ? 'Tlon' : ''));
        box.appendChild(buildDialerRow(item, meta));
      });
      return;
    }

    var filteredRecents = dialerUtil.filterRecents(recents, dialerContacts, '');
    var shownRecentShips = Object.create(null);
    if (recBox) {
      recBox.innerHTML = '';
      if (filteredRecents.length) {
        var rHead = document.createElement('div');
        rHead.className = 'dialer-sec-head';
        var rLbl = document.createElement('span');
        rLbl.className = 'dialer-sec-label';
        rLbl.textContent = 'Recents';
        rHead.appendChild(rLbl);
        var clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'dialer-clear-btn';
        clr.textContent = 'Clear';
        clr.onclick = clearCallRecents;
        rHead.appendChild(clr);
        recBox.appendChild(rHead);
        filteredRecents.slice(0, 6).forEach(function(r) {
          shownRecentShips[r.ship] = true;
          recBox.appendChild(buildDialerRow(r, dialerUtil.formatRecentAge(r.ts)));
        });
      }
    }

    if (!box) return;
    box.innerHTML = '';
    if (!dialerContactsLoaded) {
      var ld = document.createElement('div');
      ld.className = 'dialer-empty';
      ld.textContent = 'Loading contacts\u2026';
      box.appendChild(ld);
      return;
    }
    var matches = dialerUtil.filterContacts(dialerContacts, '').filter(function(c) {
      return !shownRecentShips[c.ship];
    }).slice(0, 10);
    if (!matches.length) {
      if (!filteredRecents.length) {
        var emp = document.createElement('div');
        emp.className = 'dialer-empty';
        emp.textContent = 'No saved contacts yet. Enter a ~ship above to call.';
        box.appendChild(emp);
      }
      return;
    }
    var cHead = document.createElement('div');
    cHead.className = 'dialer-sec-head';
    var cLbl = document.createElement('span');
    cLbl.className = 'dialer-sec-label';
    cLbl.textContent = 'Contacts';
    cHead.appendChild(cLbl);
    box.appendChild(cHead);
    matches.forEach(function(c) {
      box.appendChild(buildDialerRow(c, ''));
    });
  }
  function setDialerStatus(text, isBad) {
    var st = document.getElementById('dialer-status');
    if (!st) return;
    if (!text) {
      st.style.display = 'none';
      st.className = 'dialer-status';
      st.textContent = '';
      return;
    }
    st.style.display = '';
    st.className = 'dialer-status' + (isBad ? ' bad' : '');
    st.textContent = text;
  }

  function showDialerStage(inCall) {
    var picker = document.getElementById('dialer-picker');
    var stage = document.getElementById('call-stage');
    var closeBtn = document.getElementById('dialer-close-btn');
    if (picker) picker.style.display = inCall ? 'none' : '';
    if (stage) stage.style.display = inCall ? '' : 'none';
    if (closeBtn) closeBtn.style.display = (inCall && callState.active) ? 'none' : '';
  }

  function setCallNotice(text, isBad, showCopy) {
    var el = document.getElementById('call-notice');
    if (!el) return;
    if (!text) {
      el.style.display = 'none';
      el.className = 'dialer-status';
      el.innerHTML = '';
      return;
    }
    el.style.display = '';
    el.className = 'dialer-status' + (isBad ? ' bad' : '');
    el.innerHTML = '';
    el.appendChild(document.createTextNode(text));
    if (showCopy && callState.peer) {
      el.appendChild(document.createTextNode(' '));
      var cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'hdr-btn';
      cb.textContent = 'Copy ' + callState.peer;
      cb.onclick = function() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(callState.peer).then(
            function() { cb.textContent = 'Copied'; },
            function() { cb.textContent = 'Copy failed'; }
          );
        }
      };
      el.appendChild(cb);
    }
  }

  function renderCallUI() {
    var stateEl = document.getElementById('call-state');
    var timerEl = document.getElementById('call-timer');
    var muteBtn = document.getElementById('call-mute-btn');
    var muteIco = document.getElementById('call-mute-ico');
    var muteLbl = document.getElementById('call-mute-lbl');
    var hangBtn = document.getElementById('call-hangup-btn');
    var retryBtn = document.getElementById('call-retry-btn');
    var backBtn = document.getElementById('call-back-btn');
    var ioBox = document.getElementById('call-io');
    var closeBtn = document.getElementById('dialer-close-btn');
    var live = callState.active;

    if (closeBtn) closeBtn.style.display = live ? 'none' : '';
    if (stateEl) {
      var labelMap = {
        calling: 'Calling\u2026',
        ringing: 'Ringing\u2026',
        connecting: 'Connecting\u2026',
        connected: 'Connected',
        ended: 'Ended',
        error: 'Unavailable'
      };
      stateEl.textContent = labelMap[callState.phase] || 'Call';
      stateEl.className = 'call-state' +
        (callState.phase === 'connected' ? ' live' :
         (callState.phase === 'error' ? ' bad' :
          (callState.phase === 'ended' ? ' ended' : '')));
    }
    if (timerEl) {
      if (callState.phase === 'connected' && callState.connectedAt) {
        timerEl.style.display = '';
        timerEl.textContent = dialerUtil.formatCallDuration(Date.now() - callState.connectedAt);
      } else {
        timerEl.style.display = 'none';
      }
    }
    if (muteBtn) {
      muteBtn.style.display = live ? '' : 'none';
      muteBtn.classList.toggle('is-muted', !!callState.muted);
      muteBtn.setAttribute('aria-pressed', callState.muted ? 'true' : 'false');
    }
    if (muteIco) muteIco.innerHTML = callState.muted ? ICO_MIC_OFF : ICO_MIC_ON;
    if (muteLbl) muteLbl.textContent = callState.muted ? 'Unmute' : 'Mute';
    if (hangBtn) hangBtn.style.display = live ? '' : 'none';
    if (retryBtn) retryBtn.style.display = live ? 'none' : '';
    if (backBtn) backBtn.style.display = live ? 'none' : '';
    if (ioBox) ioBox.style.display = live ? '' : 'none';
  }

  function clearCallTimers() {
    if (callState.ringTimer) {
      clearTimeout(callState.ringTimer);
      callState.ringTimer = null;
    }
    if (callState.connectTimer) {
      clearTimeout(callState.connectTimer);
      callState.connectTimer = null;
    }
    if (callState.durationTimer) {
      clearInterval(callState.durationTimer);
      callState.durationTimer = null;
    }
  }

  function channelPut(uid, actions, keepalive) {
    if (!uid || typeof fetch !== 'function') return Promise.resolve(false);
    var opts = {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(actions)
    };
    if (keepalive) opts.keepalive = true;
    return fetch('/~/channel/' + encodeURIComponent(uid), opts)
      .then(function(r) { return !!(r && r.ok); })
      .catch(function() { return false; });
  }

  function closeCallResources(sendHangup, keepalive) {
    clearCallTimers();
    var uid = callState.channelUid;
    var peer = callState.peer;
    var cid = callState.callId;
    var own = callState.ownShip;
    callState.channelUid = '';
    callState.callId = '';
    callState.answerApplied = false;

    if (callState.deviceChangeHandler && navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
      try { navigator.mediaDevices.removeEventListener('devicechange', callState.deviceChangeHandler); } catch (e) {}
      callState.deviceChangeHandler = null;
    }

    Object.keys(callState.pendingPokes).forEach(function(k) {
      var p = callState.pendingPokes[k];
      if (p && p.timer) clearTimeout(p.timer);
      if (p && p.resolve) p.resolve(false);
    });
    callState.pendingPokes = {};

    if (callState.es) {
      try { callState.es.close(); } catch (e) {}
      callState.es = null;
    }
    if (callState.pc) {
      try { callState.pc.close(); } catch (e) {}
      callState.pc = null;
    }
    if (callState.localStream) {
      try {
        callState.localStream.getTracks().forEach(function(tr) { tr.stop(); });
      } catch (e) {}
      callState.localStream = null;
    }
    var audioEl = document.getElementById('call-remote-audio');
    if (audioEl) {
      try { audioEl.srcObject = null; } catch (e) {}
    }
    if (uid) {
      var finalActs = [];
      if (sendHangup && own && peer && cid) {
        finalActs.push({
          id: ++callState.channelReqId,
          action: 'poke',
          ship: own,
          app: 'trunk',
          mark: 'trunk-action',
          json: { send: { ship: peer, sig: { hangup: { id: cid } } } }
        });
      }
      finalActs.push({ id: ++callState.channelReqId, action: 'delete' });
      channelPut(uid, finalActs, keepalive);
    }
  }

  function endVoiceCall(reason, isError, sendHangup, showCopy) {
    callState.seq++;
    callState.active = false;
    callState.phase = isError ? 'error' : 'ended';
    callState.connectedAt = 0;
    closeCallResources(!!sendHangup, false);
    setCallNotice(reason || 'Call ended.', !!isError, !!showCopy);
    renderCallUI();
  }

  function hangupVoiceCall() {
    if (!callState.active) return;
    endVoiceCall('Call ended.', false, true, false);
  }

  function returnToDialerPicker() {
    if (callState.active) return;
    callState.phase = 'idle';
    setCallNotice('');
    showDialerStage(false);
    var inp = document.getElementById('dialer-input');
    renderDialerContacts(inp ? inp.value : '');
    if (inp && inp.focus) inp.focus();
  }

  function retryVoiceCall() {
    if (!callState.peer) return;
    startVoiceCall(callState.peer, callState.peerName, callState.contact);
  }

  function toggleCallMute() {
    if (!callState.active) return;
    callState.muted = !callState.muted;
    if (callState.localStream) {
      callState.localStream.getAudioTracks().forEach(function(tr) {
        tr.enabled = !callState.muted;
      });
    }
    renderCallUI();
  }

  function applyCallSpeaker(deviceId) {
    callState.spkId = deviceId || '';
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(CALL_SPK_KEY, callState.spkId);
      }
    } catch (e) {}
    var audioEl = document.getElementById('call-remote-audio');
    if (audioEl && typeof audioEl.setSinkId === 'function' && callState.spkId) {
      audioEl.setSinkId(callState.spkId).catch(function() {});
    }
  }

  function switchCallMic(deviceId) {
    callState.micId = deviceId || '';
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(CALL_MIC_KEY, callState.micId);
      }
    } catch (e) {}
    if (!callState.active || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      return Promise.resolve();
    }
    var seq = callState.seq;
    var constraints = { audio: callState.micId ? { deviceId: { exact: callState.micId } } : true };
    return navigator.mediaDevices.getUserMedia(constraints).then(function(stream) {
      if (seq !== callState.seq || !callState.active) {
        stream.getTracks().forEach(function(tr) { tr.stop(); });
        return;
      }
      var newTrack = stream.getAudioTracks()[0];
      if (!newTrack) {
        stream.getTracks().forEach(function(tr) { tr.stop(); });
        return;
      }
      newTrack.enabled = !callState.muted;
      var oldStream = callState.localStream;
      var replacePromise = Promise.resolve();
      if (callState.pc && typeof callState.pc.getSenders === 'function') {
        var sender = callState.pc.getSenders().filter(function(s) {
          return s && s.track && s.track.kind === 'audio';
        })[0];
        if (sender && typeof sender.replaceTrack === 'function') {
          replacePromise = Promise.resolve(sender.replaceTrack(newTrack));
        }
      }
      return replacePromise.then(function() {
        if (seq !== callState.seq || !callState.active) {
          stream.getTracks().forEach(function(tr) { tr.stop(); });
          return;
        }
        callState.localStream = stream;
        if (oldStream && oldStream !== stream) {
          oldStream.getTracks().forEach(function(tr) { tr.stop(); });
        }
      }, function(err) {
        stream.getTracks().forEach(function(tr) { tr.stop(); });
        throw err;
      });
    }).catch(function() {
      var micSel = document.getElementById('call-mic-select');
      var curTrack = callState.localStream && callState.localStream.getAudioTracks()[0];
      var curId = curTrack && curTrack.getSettings && curTrack.getSettings().deviceId;
      if (micSel && curId) micSel.value = curId;
      setCallNotice('Could not switch microphone.', true, false);
    });
  }

  function refreshCallDevices() {
    var micSel = document.getElementById('call-mic-select');
    var spkSel = document.getElementById('call-spk-select');
    var spkRow = document.getElementById('call-spk-row');
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      return Promise.resolve();
    }
    return navigator.mediaDevices.enumerateDevices().then(function(devs) {
      devs = Array.isArray(devs) ? devs : [];
      var mics = devs.filter(function(d) { return d && d.kind === 'audioinput'; });
      var spks = devs.filter(function(d) { return d && d.kind === 'audiooutput'; });
      if (micSel) {
        micSel.innerHTML = '';
        if (!mics.length) {
          var o0 = document.createElement('option');
          o0.value = '';
          o0.textContent = 'Default microphone';
          micSel.appendChild(o0);
        } else {
          mics.forEach(function(d, idx) {
            var opt = document.createElement('option');
            opt.value = d.deviceId || '';
            opt.textContent = d.label || ('Microphone ' + (idx + 1));
            micSel.appendChild(opt);
          });
        }
        var activeTrack = callState.localStream && callState.localStream.getAudioTracks()[0];
        var activeId = (activeTrack && activeTrack.getSettings && activeTrack.getSettings().deviceId) || callState.micId;
        if (activeId && mics.some(function(d) { return d.deviceId === activeId; })) {
          micSel.value = activeId;
        }
        micSel.onchange = function() { switchCallMic(micSel.value); };
      }
      var audioEl = document.getElementById('call-remote-audio');
      var canSink = !!(audioEl && typeof audioEl.setSinkId === 'function' && spks.length);
      if (spkRow) spkRow.style.display = canSink ? '' : 'none';
      if (spkSel && canSink) {
        spkSel.innerHTML = '';
        spks.forEach(function(d, idx) {
          var opt = document.createElement('option');
          opt.value = d.deviceId || '';
          opt.textContent = d.label || ('Speaker ' + (idx + 1));
          spkSel.appendChild(opt);
        });
        if (callState.spkId && spks.some(function(d) { return d.deviceId === callState.spkId; })) {
          spkSel.value = callState.spkId;
        }
        spkSel.onchange = function() { applyCallSpeaker(spkSel.value); };
      }
    }).catch(function() {});
  }

  function resolveOwnShipForCall() {
    var known = (profShip || meShip || '').replace(/^~/, '').trim();
    if (known) return Promise.resolve(known);
    return fetch('/apps/grubbery/profile.json')
      .then(function(r) { return r && r.ok ? r.json() : {}; })
      .then(function(p) {
        var s = String((p && p.ship) || '').replace(/^~/, '').trim();
        if (s) { profShip = '~' + s; meShip = '~' + s; }
        return s;
      })
      .catch(function() { return ''; });
  }

  function trunkPokeChecked(seq, sig) {
    if (seq !== callState.seq || !callState.active || !callState.channelUid) {
      return Promise.resolve(false);
    }
    var reqId = ++callState.channelReqId;
    return new Promise(function(resolve) {
      var timer = setTimeout(function() {
        delete callState.pendingPokes[reqId];
        resolve(false);
      }, CALL_POKE_TIMEOUT_MS);
      callState.pendingPokes[reqId] = { resolve: resolve, timer: timer };
      channelPut(callState.channelUid, [{
        id: reqId,
        action: 'poke',
        ship: callState.ownShip,
        app: 'trunk',
        mark: 'trunk-action',
        json: { send: { ship: callState.peer, sig: sig } }
      }], false).then(function(ok) {
        if (!ok && callState.pendingPokes[reqId]) {
          clearTimeout(callState.pendingPokes[reqId].timer);
          delete callState.pendingPokes[reqId];
          resolve(false);
        }
      });
    });
  }

  function waitForIceGathering(pc) {
    if (!pc || pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(function(resolve) {
      var done = false;
      var finish = function() {
        if (done) return;
        done = true;
        clearTimeout(t);
        if (pc.removeEventListener) {
          pc.removeEventListener('icegatheringstatechange', onState);
          pc.removeEventListener('icecandidate', onCand);
        }
        resolve();
      };
      var onState = function() {
        if (pc.iceGatheringState === 'complete') finish();
      };
      var onCand = function(ev) {
        if (!ev || ev.candidate === null) finish();
      };
      var t = setTimeout(finish, CALL_ICE_GATHER_TIMEOUT_MS);
      if (pc.addEventListener) {
        pc.addEventListener('icegatheringstatechange', onState);
        pc.addEventListener('icecandidate', onCand);
      } else {
        finish();
      }
    });
  }

  function markCallConnected(seq) {
    if (seq !== callState.seq || !callState.active) return;
    if (callState.ringTimer) {
      clearTimeout(callState.ringTimer);
      callState.ringTimer = null;
    }
    if (callState.connectTimer) {
      clearTimeout(callState.connectTimer);
      callState.connectTimer = null;
    }
    callState.phase = 'connected';
    if (!callState.connectedAt) callState.connectedAt = Date.now();
    setCallNotice('');
    renderCallUI();
    if (!callState.durationTimer) {
      callState.durationTimer = setInterval(function() {
        if (callState.phase !== 'connected') {
          clearInterval(callState.durationTimer);
          callState.durationTimer = null;
          return;
        }
        renderCallUI();
      }, 1000);
    }
  }

  function handleTrunkUpdate(seq, data) {
    if (seq !== callState.seq || !callState.active || !data || typeof data !== 'object') return;
    if (data.handled && data.handled === callState.callId) {
      endVoiceCall('Handled on another device.', false, false, false);
      return;
    }
    var recv = data.recv;
    if (!recv || typeof recv !== 'object' || !recv.sig) return;
    var fromShip = String(recv.from || '').trim().toLowerCase();
    if (fromShip && fromShip.charAt(0) !== '~') fromShip = '~' + fromShip;
    if (!fromShip || fromShip !== callState.peer) return;
    var sig = recv.sig;
    if (sig.accept && sig.accept.id === callState.callId) {
      // Ignore duplicate accepts (e.g. two callee devices answering simultaneously)
      if (callState.answerApplied || (callState.phase !== 'ringing' && callState.phase !== 'calling')) return;
      if (!callState.pc) return;
      if (callState.pc.signalingState && callState.pc.signalingState !== 'have-local-offer') return;
      var ans = sig.accept;
      if (!ans.sdp || !ans.fpr || dialerUtil.sdpFingerprint(ans.sdp) !== ans.fpr) {
        endVoiceCall('Security check failed (DTLS fingerprint mismatch).', true, true, false);
        return;
      }
      callState.answerApplied = true;
      Promise.resolve(callState.pc.setRemoteDescription({ type: 'answer', sdp: ans.sdp }))
        .then(function() {
          if (seq !== callState.seq || !callState.active) return;
          if (callState.ringTimer) {
            clearTimeout(callState.ringTimer);
            callState.ringTimer = null;
          }
          var st = callState.pc && callState.pc.connectionState;
          var iceSt = callState.pc && callState.pc.iceConnectionState;
          if (st === 'connected' || iceSt === 'connected' || iceSt === 'completed') {
            markCallConnected(seq);
          } else {
            callState.phase = 'connecting';
            renderCallUI();
            callState.connectTimer = setTimeout(function() {
              if (seq === callState.seq && callState.active && callState.phase === 'connecting') {
                endVoiceCall('Could not establish audio connection.', true, true, false);
              }
            }, 20000);
          }
        })
        .catch(function() {
          if (seq === callState.seq && callState.active) {
            endVoiceCall('Could not establish audio connection.', true, true, false);
          }
        });
      return;
    }
    if (sig.reject && (sig.reject.id === callState.callId || sig.reject.id === 'unknown')) {
      var why = String(sig.reject.reason || '').toLowerCase();
      var msg = why === 'declined' ? 'Call declined.'
        : (why === 'busy' ? 'Peer is busy.'
        : (why === 'unreachable' || sig.reject.id === 'unknown' ? 'Peer is unreachable or does not have Trunk installed.'
        : ('Call rejected' + (why ? (': ' + why) : '.'))));
      endVoiceCall(msg, false, false, false);
      return;
    }
    if (sig.hangup && sig.hangup.id === callState.callId) {
      endVoiceCall('Call ended by ' + (callState.peerName || callState.peer) + '.', false, false, false);
    }
  }

  function openTrunkCallChannel(seq, ownShip) {
    var uid = 'gcall-' + Date.now() + '-' + Math.floor(Math.random() * 1e6).toString(16);
    callState.channelUid = uid;
    callState.ownShip = ownShip;
    callState.channelReqId = 0;
    var subId = ++callState.channelReqId;
    return channelPut(uid, [{
      id: subId,
      action: 'subscribe',
      ship: ownShip,
      app: 'trunk',
      path: '/calls'
    }], false).then(function(ok) {
      if (!ok || seq !== callState.seq) throw new Error('Could not open ship signaling channel.');
      if (typeof EventSource !== 'function') throw new Error('Browser does not support EventSource.');
      var es = new EventSource('/~/channel/' + encodeURIComponent(uid));
      callState.es = es;
      es.onmessage = function(ev) {
        if (seq !== callState.seq) return;
        var evId = (ev && ev.lastEventId != null && ev.lastEventId !== '') ? parseInt(ev.lastEventId, 10) : NaN;
        if (isFinite(evId) && evId > 0) {
          channelPut(uid, [{ id: ++callState.channelReqId, action: 'ack', 'event-id': evId }], false);
        }
        var msg = null;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (!msg || typeof msg !== 'object') return;
        if (msg.response === 'poke') {
          var p = callState.pendingPokes[msg.id];
          if (p) {
            clearTimeout(p.timer);
            delete callState.pendingPokes[msg.id];
            p.resolve(!!msg.ok);
          }
          return;
        }
        if (msg.response === 'subscribe' && !msg.ok) {
          endVoiceCall('Could not subscribe to Trunk calls on this ship.', true, false, true);
          return;
        }
        if (msg.response === 'quit') {
          endVoiceCall('Call signaling channel was closed by your ship.', true, false, false);
          return;
        }
        if (msg.response === 'diff' && msg.json) {
          handleTrunkUpdate(seq, msg.json);
        }
      };
    });
  }

  function startVoiceCall(rawShip, nick, contact) {
    var trimmed = String(rawShip || '').trim().toLowerCase();
    if (!isValidShipPatp(trimmed)) {
      setDialerStatus('Enter a valid Urbit @p (for example, ~sampel-palnet).', true);
      return;
    }
    var peerShip = trimmed.charAt(0) === '~' ? trimmed : ('~' + trimmed);
    var found = contact || dialerContacts.filter(function(c) { return c.ship === peerShip; })[0] || null;
    var displayName = nick || (found && (found.petName || found.nick)) || peerShip;

    recordCallRecent({
      ship: peerShip,
      petName: (found && found.petName) || '',
      nick: (found && found.nick) || (found ? '' : (displayName !== peerShip ? displayName : '')),
      kind: 'outgoing'
    });
    var inp = document.getElementById('dialer-input');
    if (inp) inp.value = '';
    renderDialerContacts('');

    // Clean up any previous call before starting a new one
    if (callState.active) closeCallResources(true, false);
    var seq = ++callState.seq;
    callState.active = true;
    callState.phase = 'calling';
    callState.callId = makeCallUuid();
    callState.peer = peerShip;
    callState.peerName = displayName;
    callState.contact = found;
    callState.muted = false;
    callState.answerApplied = false;
    callState.connectedAt = 0;

    var peerAv = document.getElementById('call-peer-av');
    var peerNm = document.getElementById('call-peer-name');
    var peerSp = document.getElementById('call-peer-ship');
    fillCallAvatar(peerAv, found, peerShip, displayName);
    if (peerNm) peerNm.textContent = displayName;
    if (peerSp) peerSp.textContent = displayName !== peerShip ? peerShip : '';
    setCallNotice('');
    showDialerStage(true);
    renderCallUI();

    if (typeof RTCPeerConnection !== 'function' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      endVoiceCall('Voice calls require WebRTC and microphone access in this browser.', true, false, true);
      return;
    }

    Promise.all([
      resolveOwnShipForCall(),
      fetch('/~/scry/trunk/ice.json').then(function(r) {
        if (!r) return { networkErr: true };
        if (r.status === 404) return { missingTrunk: true };
        if (!r.ok) return { servers: [] };
        return r.json().then(function(j) { return { servers: j }; }).catch(function() { return { servers: [] }; });
      }).catch(function() { return { networkErr: true }; })
    ]).then(function(setup) {
      if (seq !== callState.seq || !callState.active) return;
      var ownShip = setup[0];
      var iceRes = setup[1] || {};
      if (iceRes.networkErr) {
        endVoiceCall('Could not reach your ship. Check your connection and try again.', true, false, true);
        return;
      }
      if (iceRes.missingTrunk) {
        endVoiceCall('Trunk is not installed on this ship. Install Trunk to place voice calls.', true, false, true);
        return;
      }
      if (!ownShip) {
        endVoiceCall('Could not determine your ship identity.', true, false, true);
        return;
      }
      var iceServers = dialerUtil.normalizeIceServers(iceRes.servers);
      var micConstraint = callState.micId ? { deviceId: { exact: callState.micId } } : true;
      return navigator.mediaDevices.getUserMedia({ audio: micConstraint })
        .catch(function() {
          if (!callState.micId) throw new Error('Microphone permission denied.');
          callState.micId = '';
          return navigator.mediaDevices.getUserMedia({ audio: true });
        })
        .then(function(stream) {
          if (seq !== callState.seq || !callState.active) {
            stream.getTracks().forEach(function(tr) { tr.stop(); });
            return;
          }
          callState.localStream = stream;
          refreshCallDevices();
          if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
            callState.deviceChangeHandler = function() {
              if (seq === callState.seq && callState.active) refreshCallDevices();
            };
            navigator.mediaDevices.addEventListener('devicechange', callState.deviceChangeHandler);
          }
          return openTrunkCallChannel(seq, ownShip).then(function() {
            if (seq !== callState.seq || !callState.active) return;
            callState.ringTimer = setTimeout(function() {
              if (seq === callState.seq && callState.active && callState.phase !== 'connected' && callState.phase !== 'connecting') {
                endVoiceCall('No answer.', false, true, false);
              }
            }, CALL_RING_TIMEOUT_MS);
            return trunkPokeChecked(seq, { ring: { id: callState.callId } }).then(function(ringOk) {
              if (seq !== callState.seq || !callState.active) return;
              if (!ringOk) {
                endVoiceCall('Could not ring ' + peerShip + ' through your ship.', true, false, true);
                return;
              }
              callState.phase = 'ringing';
              renderCallUI();
              var pc = new RTCPeerConnection({ iceServers: iceServers });
              callState.pc = pc;
              var activeStream = callState.localStream || stream;
              activeStream.getAudioTracks().forEach(function(tr) {
                tr.enabled = !callState.muted;
                pc.addTrack(tr, activeStream);
              });
              pc.ontrack = function(ev) {
                var audioEl = document.getElementById('call-remote-audio');
                if (!audioEl) return;
                var remoteStream = (ev && ev.streams && ev.streams[0]) || null;
                if (remoteStream) {
                  audioEl.srcObject = remoteStream;
                  if (callState.spkId && typeof audioEl.setSinkId === 'function') {
                    audioEl.setSinkId(callState.spkId).catch(function() {});
                  }
                  if (typeof audioEl.play === 'function') {
                    audioEl.play().catch(function() {});
                  }
                }
              };
              pc.onconnectionstatechange = function() {
                if (seq !== callState.seq || !callState.active) return;
                var st = pc.connectionState;
                if (st === 'connected') markCallConnected(seq);
                else if (st === 'disconnected') {
                  setCallNotice('Connection interrupted, reconnecting\u2026', false, false);
                } else if (st === 'failed' || st === 'closed') {
                  endVoiceCall('Connection lost.', true, true, false);
                }
              };
              return pc.createOffer({ offerToReceiveAudio: true })
                .then(function(offer) { return pc.setLocalDescription(offer); })
                .then(function() { return waitForIceGathering(pc); })
                .then(function() {
                  if (seq !== callState.seq || !callState.active) return;
                  var desc = pc.localDescription;
                  var sdp = desc && desc.sdp ? desc.sdp : '';
                  var fpr = dialerUtil.sdpFingerprint(sdp);
                  if (!sdp || !fpr) throw new Error('Could not prepare encrypted audio offer.');
                  return trunkPokeChecked(seq, { offer: { id: callState.callId, sdp: sdp, fpr: fpr } }).then(function(ok) {
                    if (seq !== callState.seq || !callState.active) return;
                    if (!ok) endVoiceCall('Could not send call offer to ' + peerShip + '.', true, true, true);
                  });
                });
            });
          });
        });
    }).catch(function(err) {
      if (seq !== callState.seq || !callState.active) return;
      var msg = (err && err.message) ? err.message : 'Could not start call.';
      endVoiceCall(msg, true, true, true);
    });
  }

  function startQuickCall(rawShip, nick, contact) {
    return startVoiceCall(rawShip, nick, contact);
  }

  function submitQuickDial(e) {
    if (e && e.preventDefault) e.preventDefault();
    var inp = document.getElementById('dialer-input');
    if (!inp) return;
    var raw = String(inp.value || '').trim();
    if (!raw) {
      setDialerStatus('Enter a contact name or ~ship to call.', true);
      return;
    }
    var match = dialerUtil.pickBestDialMatch(readCallRecents(), dialerContacts, raw, isValidShipPatp);
    if (match) {
      startVoiceCall(match.ship, match.petName || match.nick, match);
      return;
    }
    setDialerStatus('No matching contact. Type a full @p (like sampel-palnet or ~sampel-palnet) to call directly.', true);
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', function() {
      if (!callState.active) return;
      callState.seq++;
      callState.active = false;
      callState.phase = 'ended';
      callState.connectedAt = 0;
      closeCallResources(true, true);
      setCallNotice('Call ended.', false, false);
      renderCallUI();
    });
  }

  function openQuickDialer(initialQuery) {
    var back = document.getElementById('dialer-backdrop');
    if (!back) return;
    if (!back.classList.contains('open')) dialerOpener = activeFocusEl();
    back.classList.add('open');
    setDialerStatus('');
    if (callState.active) {
      showDialerStage(true);
      renderCallUI();
      return;
    }
    showDialerStage(false);
    var seedQ = typeof initialQuery === 'string' ? initialQuery : '';
    if (!dialerContactsLoaded) {
      dialerContacts = [];
    }
    var inp = document.getElementById('dialer-input');
    if (inp) {
      inp.value = seedQ;
      inp.oninput = function() { renderDialerContacts(inp.value); };
      if (inp.focus) inp.focus();
    }
    renderDialerContacts(seedQ);
    var seq = ++dialerFetchSeq;
    var fastSources = null;
    var tlonAll = dialerTlonAllCache;
    var applyDialerMerge = function() {
      if (seq !== dialerFetchSeq) return;
      var base = fastSources || {};
      dialerContacts = dialerUtil.mergeContacts({
        overlays: base.overlays,
        profiles: base.profiles,
        book: base.book,
        tlonBook: base.tlonBook,
        pals: base.pals,
        tlon: tlonAll || {}
      });
      dialerContactsLoaded = true;
      renderDialerContacts(inp ? inp.value : '');
    };
    loadFastContactsShared(true).then(function(fast) {
      if (seq !== dialerFetchSeq) return;
      fastSources = fast;
      applyDialerMerge();
    });
    if (dialerTlonAllCache === null) {
      loadTlonAllCached().then(function(allData) {
        if (seq !== dialerFetchSeq) return;
        tlonAll = allData;
        if (fastSources) applyDialerMerge();
      });
    }
  }
  function closeDialer(e) {
    if (callState.active) return;
    if (e.target === document.getElementById('dialer-backdrop')) closeDialerNow(true);
  }
  function closeDialerNow(restoreFocus) {
    if (callState.active) return;
    var back = document.getElementById('dialer-backdrop');
    if (back) back.classList.remove('open');
    if (restoreFocus && dialerOpener && dialerOpener.focus) {
      dialerOpener.focus();
    }
    dialerOpener = null;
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
      } else {
        var kept = String(location.search).replace(/^\?/, '').split('&').filter(function(part) {
          if (!part) return false;
          var eq = part.indexOf('=');
          var rawK = eq >= 0 ? part.slice(0, eq) : part;
          try { return decodeURIComponent(rawK.replace(/\+/g, ' ')) !== 'q'; } catch (e) { return false; }
        });
        nextSearch = kept.length ? ('?' + kept.join('&')) : '';
      }
    }
    try { history.replaceState(null, '', pathOut + nextSearch); } catch (e) {}
  }

  // Runs before loadTiles so modals and full-page AI chat open immediately.
  // URL ?q=... only prefills the composer (never auto-sends a billable prompt).
  function handleInitialHash() {
    if (typeof location === 'undefined' || !location) return;
    var p = String(location.pathname || '').replace(/\/+$/, '').toLowerCase();
    var h = String(location.hash || '').toLowerCase();
    var qParam = queryParam('q');
    if (p === '/apps/grubbery/ask' || p === '/apps/grubbery/chat') {
      openAskJake(qParam, { prefillOnly: true, syncUrl: false });
      if (qParam) stripQueryParamFromUrl(location.pathname);
      if (h === '#settings') openSettings();
      else if (h === '#install') openAdd('ships');
      else if (h === '#profile') openMe();
      else if (h === '#inbox') openBell();
      else if (h === '#dialer') openQuickDialer();
      else return;
      if (typeof history !== 'undefined' && history && history.replaceState) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      }
      return;
    }
    if (!h) return;
    if (h === '#settings') openSettings();
    else if (h === '#install') openAdd('ships');
    else if (h === '#profile') openMe();
    else if (h === '#inbox') openBell();
    else if (h === '#ask' || h === '#chat') {
      openAskJake(qParam, { prefillOnly: true, syncUrl: false });
      stripQueryParamFromUrl('/apps/grubbery/ask');
      return;
    }
    else if (h === '#dialer') openQuickDialer();
    else return;
    if (typeof history !== 'undefined' && history && history.replaceState) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('hashchange', handleInitialHash);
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

  wireTrinityBar();
  wireAskComposer();
  handleInitialHash();
  hydrateFromHomeCache();
  loadTiles();
  loadHeaderMeta();
  loadHelperStatus();
  setInterval(function() {
    if (typeof document !== 'undefined' && document.hidden) return;
    loadWidgets();
  }, 300000);
  document.addEventListener('visibilitychange', function() {
    if (!document.hidden) {
      loadWidgets();
      loadHelperStatus();
    }
  });

  // Quick-jump command bar: Cmd/Ctrl+K or '/' focuses, shows ranked apps,
  // utilities, and AI chat in #cmd-results directly beneath #cmd-bar.
  // Arrow keys move selection, Enter activates the highlighted item, and
  // prefix '?' or Shift/Cmd/Ctrl+Enter opens AI chat directly.
  (function wireCommandBar() {
    var inp = document.getElementById('cmd-input');
    var clr = document.getElementById('cmd-clear');
    var bar = document.getElementById('cmd-bar');
    var resBox = document.getElementById('cmd-results');
    if (!inp) return;
    if (resBox) {
      resBox.addEventListener('mousedown', function(e) {
        e.preventDefault();
      });
    }
    inp.addEventListener('input', function() {
      if (hasTopOverlayOpen()) return;
      cmdQuery = inp.value.trim();
      cmdDropdownDismissed = false;
      cmdActiveIdx = 0;
      cmdActiveKey = null;
      if (clr) clr.style.display = cmdQuery ? '' : 'none';
      var parsed = cmdUtil.parsePrefix(cmdQuery);
      if (cmdQuery) {
        ensureCmdSources(parsed.mode === 'call');
        scheduleCmdLatticeSearch(parsed);
      } else {
        scheduleCmdLatticeSearch(parsed);
      }
      syncCmdBarHelperUI();
      renderCmdResults();
    });
    inp.addEventListener('focus', function() {
      ensureCmdSources(false, true);
      var vw = (typeof window !== 'undefined' && window.innerWidth) || 0;
      if (vw && vw <= 640) {
        var hero = document.getElementById('home-hero');
        if (hero && typeof hero.scrollIntoView === 'function') {
          try { hero.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
        }
      }
      if (cmdQuery && cmdDropdownDismissed) {
        cmdDropdownDismissed = false;
        renderCmdResults();
      } else {
        positionCmdResults();
      }
    });
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', positionCmdResults);
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener('resize', positionCmdResults);
      }
    }
    inp.addEventListener('keydown', function(e) {
      if (e.isComposing || e.keyCode === 229 || helperModalOpen() || hasTopOverlayOpen()) return;
      if (e.key === 'Escape') {
        if (cmdQuery) { clearCmdSearch(); } else { inp.blur(); }
      } else if (e.key === 'ArrowDown' && cmdQuery) {
        e.preventDefault();
        if (cmdDropdownDismissed) {
          cmdDropdownDismissed = false;
          renderCmdResults();
        } else if (cmdResultItems.length) {
          cmdActiveIdx = (cmdActiveIdx + 1) % cmdResultItems.length;
          syncCmdResultsActive(true);
        }
      } else if (e.key === 'ArrowUp' && cmdQuery) {
        e.preventDefault();
        if (cmdDropdownDismissed) {
          cmdDropdownDismissed = false;
          renderCmdResults();
        } else if (cmdResultItems.length) {
          cmdActiveIdx = (cmdActiveIdx - 1 + cmdResultItems.length) % cmdResultItems.length;
          syncCmdResultsActive(true);
        }
      } else if (e.key === 'Enter' && cmdQuery) {
        var canPrompt = (helperStatus && helperStatus.ready) || helperNeedsTopup();
        var forceAsk = (e.shiftKey || e.metaKey || e.ctrlKey) || helperUtil.isExplicitQuestion(cmdQuery);
        if (forceAsk && canPrompt && helperUtil.stripQuestionPrefix(cmdQuery)) {
          e.preventDefault();
          askFromCmdBar();
          return;
        }
        var active = cmdResultItems[cmdActiveIdx] || cmdResultItems[0] || null;
        if (active && executeCmdItem(active, true)) {
          e.preventDefault();
          return;
        }
        if (canPrompt && helperUtil.stripQuestionPrefix(cmdQuery)) {
          e.preventDefault();
          askFromCmdBar();
        }
      }
    });
    if (bar) {
      bar.addEventListener('focusout', function(e) {
        if (!cmdQuery || cmdDropdownDismissed) return;
        if (e.relatedTarget && bar.contains(e.relatedTarget)) return;
        dismissCmdDropdown();
      });
    }
    document.addEventListener('pointerdown', function(e) {
      if (!cmdQuery || cmdDropdownDismissed) return;
      if (bar && e.target && bar.contains(e.target)) return;
      dismissCmdDropdown();
    });
    document.addEventListener('keydown', function(e) {
      if (e.isComposing || e.keyCode === 229) return;
      var dialBack = document.getElementById('dialer-backdrop');
      if (dialBack && dialBack.classList.contains('open')) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeDialerNow(true);
        }
        return;
      }
      var topModal = null;
      var modalIds = ['profile-backdrop', 'me-backdrop', 'bell-backdrop', 'get-backdrop', 'edit-backdrop'];
      for (var mi = 0; mi < modalIds.length; mi++) {
        var mel = document.getElementById(modalIds[mi]);
        if (mel && mel.classList && mel.classList.contains('open')) { topModal = modalIds[mi]; break; }
      }
      if (topModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (topModal === 'profile-backdrop') closeProfileNow();
          else if (topModal === 'me-backdrop') closeMeNow();
          else if (topModal === 'bell-backdrop') closeBellNow();
          else if (topModal === 'get-backdrop') closeAddNow();
          else if (topModal === 'edit-backdrop' && typeof closeEditNow === 'function') closeEditNow();
        }
        return;
      }
      if (helperModalOpen()) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (helperTopupOpen) toggleHelperTopup(false);
          else if (helperBusy) stopHelperStream();
          else closeHelperNow();
        }
        return;
      }
      var realTarget = (typeof e.composedPath === 'function' && e.composedPath()[0]) || e.target;
      var tag = (realTarget && realTarget.tagName) ? realTarget.tagName.toLowerCase() : '';
      var inField = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (((e.metaKey || e.ctrlKey) && e.key && e.key.toLowerCase() === 'k') || (e.key === '/' && !inField)) {
        e.preventDefault();
        inp.focus();
        inp.select();
        if (cmdQuery && cmdDropdownDismissed) {
          cmdDropdownDismissed = false;
          renderCmdResults();
        }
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
    if (e.target === document.getElementById('get-backdrop')) closeAddNow();
  }
  function closeAddNow() {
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
  if (peerInp) {
    peerInp.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') { hideSuggest(); peerAdd(); }
      if (e.key === 'Escape') hideSuggest();
    });
    peerInp.addEventListener('input', renderSuggest);
    peerInp.addEventListener('focus', renderSuggest);
    peerInp.addEventListener('blur', function() { setTimeout(hideSuggest, 150); });
  }

  function formatHomeGreeting(now) {
    var d = now instanceof Date ? now : new Date();
    var h = d.getHours();
    var greeting = h < 12 ? 'Good morning' : (h < 17 ? 'Good afternoon' : 'Good evening');
    var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var dateStr = days[d.getDay()] + ', ' + months[d.getMonth()] + ' ' + d.getDate();
    return { date: dateStr, greeting: greeting };
  }
  function updateHomeGreeting(now) {
    var info = formatHomeGreeting(now);
    var dateEl = document.getElementById('home-date');
    var greetEl = document.getElementById('home-greeting-text');
    if (dateEl) dateEl.textContent = info.date;
    if (greetEl) greetEl.textContent = info.greeting;
  }
  var greetingTimer = null;
  function scheduleNextGreetingRefresh(now) {
    if (greetingTimer) { clearTimeout(greetingTimer); greetingTimer = null; }
    if (typeof setTimeout !== 'function') return;
    var d = now instanceof Date ? now : new Date();
    var h = d.getHours();
    var next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h < 12 ? 12 : (h < 17 ? 17 : 24), 0, 1, 0);
    var ms = Math.max(1000, next.getTime() - d.getTime());
    greetingTimer = setTimeout(function() {
      updateHomeGreeting();
      scheduleNextGreetingRefresh();
    }, ms);
  }
  updateHomeGreeting();
  scheduleNextGreetingRefresh();
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function() {
      if (!document.hidden) {
        updateHomeGreeting();
        scheduleNextGreetingRefresh();
      }
    });
  }
