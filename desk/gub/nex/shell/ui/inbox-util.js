// inbox-util.js: shared notification classification, priority ordering,
// app icon resolution, concise copy formatting, and URL guards for
// Grubbery's dashboard Inbox, bell panel, and standalone /grubbery/inbox.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.grubberyInboxUtil = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var SVGS = {
    dm: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>',
    permission: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
    system: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    calendar: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
    mail: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>',
    inbox: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>',
    app: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>',
    check: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>',
    clear: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>',
    close: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
  };

  // Dedicated DM / chat app slugs (intentionally excludes broad suites like groups/tlon)
  var DM_APPS = {
    chat: 1, dm: 1, dms: 1, talk: 1, talon: 1, urchat: 1,
    messages: 1, messaging: 1, 'groundwire-chat': 1, 'gw-chat': 1,
    'direct-message': 1, 'direct-messages': 1
  };
  var SYS_APPS = {
    system: 1, shell: 1, grubbery: 1, update: 1, updates: 1,
    silo: 1, mcp: 1, tools: 1, explorer: 1, desk: 1, desks: 1
  };

  // Remote-safe navigation URL: http(s), mailto, or clean relative path (rejects // and \)
  function safeUrl(u) {
    var s = String(u || '').trim();
    if (!s || /[\u0000-\u0020\u007f"<>\\]/.test(s) || s.slice(0, 2) === '//') return false;
    return !/^[a-z][a-z0-9+.\-]*:/i.test(s) || /^(https?|mailto):/i.test(s);
  }

  // Same-origin root-relative asset URL only (used for notification icons to block beacons)
  function safeLocalUrl(u) {
    var s = String(u || '').replace(/[\u0000-\u0020]/g, '');
    return /^\/(?![/\\])/.test(s);
  }

  function cleanDupSlug(s) {
    return String(s || '').trim().replace(/^([a-z0-9._-]+)\/\1(?=$|[\s:\u00b7\-])/i, '$1');
  }

  function ago(ms) {
    if (!ms || typeof ms !== 'number') return '';
    var s = Math.floor((Date.now() - ms) / 1000);
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  }

  function isShellSender(n) {
    if (!n || typeof n !== 'object' || typeof n.from !== 'string' || !n.from) return false;
    var f = n.from;
    if (!/^\/apps\/shell(?:\.shell)?(?:\/|$)/.test(f)) return false;
    return !/^\/apps\/shell(?:\.shell)?\/desks(?:\/|$)/.test(f);
  }

  function isTrustedPermissionNote(n) {
    if (!n || typeof n !== 'object') return false;
    if (n.ask) return true;
    var appLow = String(n.app || '').trim().toLowerCase();
    return appLow === 'permissions' && isShellSender(n);
  }

  function safeNoteUrl(n, kind) {
    var md = (n && n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
    var u = md.url;
    if (!u || typeof u !== 'string') return '';
    var k = kind || classify(n);
    if (k === 'permission') return safeLocalUrl(u) ? u : '';
    return safeUrl(u) ? u : '';
  }

  function isDmAppSlug(s) {
    var low = String(s || '').trim().toLowerCase().replace(/\.desk$/, '');
    if (!low) return false;
    if (Object.prototype.hasOwnProperty.call(DM_APPS, low)) return true;
    // Allow desk/app form such as "groundwire/chat" or "groups/talk" by exact path segment
    if (low.indexOf('/') >= 0) {
      var segs = low.split('/').filter(Boolean);
      for (var i = 0; i < segs.length; i++) {
        var seg = segs[i].replace(/\.desk$/, '');
        if (Object.prototype.hasOwnProperty.call(DM_APPS, seg)) return true;
      }
    }
    return false;
  }

  function fromAppSlug(fromPath) {
    var p = String(fromPath || '');
    var m = p.match(/^\/apps\/shell\/desks\/([^\/]+)\/desk\/data\/([^\/]+)/);
    if (m) return m[2].replace(/\.[^.]+$/, '') || m[1].replace(/\.desk$/, '');
    var m2 = p.match(/^\/apps\/([^\/]+)/);
    if (m2 && m2[1] !== 'shell') return m2[1];
    return '';
  }

  function classify(n) {
    if (!n || typeof n !== 'object') return 'app';
    // Only shell-originated asks and shell-registered 'permissions' notes are permission items.
    if (isTrustedPermissionNote(n)) return 'permission';

    var md = (n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
    var appLow = String(n.app || '').trim().toLowerCase();
    var cat = String(md.category || md.kind || md.type || '').trim().toLowerCase();
    var urlLow = String(md.url || '').trim().toLowerCase();

    if (Object.prototype.hasOwnProperty.call(SYS_APPS, appLow) && (!n.from || isShellSender(n))) return 'system';
    if (isShellSender(n) && (cat === 'system' || cat === 'sys' || cat === 'update' || cat === 'updates')) {
      return 'system';
    }

    // Incoming DMs / chat messages: trusted chat app identity, anchored DM route,
    // or explicit DM metadata from non-system apps.
    if (isDmAppSlug(appLow)) return 'dm';
    var fSlug = fromAppSlug(n.from);
    if (fSlug && isDmAppSlug(fSlug)) return 'dm';
    if (md.dm === true || md.dm === 'true') return 'dm';
    if (/^(dm|dms|direct-message|direct_message|chat)$/.test(cat)) return 'dm';
    if (/^\/(?:apps|grubbery)\/(?:chat|talk|talon|urchat|dm|dms|messages|groundwire-chat|gw-chat)(?:\/|$|\?|#)/.test(urlLow)) return 'dm';
    if (/^\/apps\/groups\/dm(?:\/|$|\?|#)/.test(urlLow)) return 'dm';

    if (cat === 'system' || cat === 'sys' || cat === 'update' || cat === 'updates') return 'system';
    return 'app';
  }

  function priorityRank(n) {
    var k = classify(n);
    if (k === 'dm') return 0;
    if (k === 'app') return 1;
    if (k === 'system') return 2;
    return 3;
  }

  function compareNotes(a, b) {
    var ra = (a && a.mack != null) ? 1 : 0;
    var rb = (b && b.mack != null) ? 1 : 0;
    if (ra !== rb) return ra - rb;
    var pa = priorityRank(a);
    var pb = priorityRank(b);
    if (pa !== pb) return pa - pb;
    var ta = (a && typeof a.created_ms === 'number') ? a.created_ms : 0;
    var tb = (b && typeof b.created_ms === 'number') ? b.created_ms : 0;
    if (ta !== tb) return tb - ta;
    var aa = String((a && a.app) || '');
    var ab = String((b && b.app) || '');
    if (aa !== ab) return aa.localeCompare(ab);
    return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
  }

  function extractPermissionTarget(n, PS) {
    if (!isTrustedPermissionNote(n)) return { path: '', slug: '' };
    if (n.ask && n.askData && n.askData.app) {
      var askPath = String(n.askData.app);
      var askName = (PS && PS.displayAppName) ? PS.displayAppName(askPath) : String(n.app || '');
      return { path: askPath, slug: cleanDupSlug(askName) };
    }
    var md = (n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
    var p = typeof md.app_path === 'string' ? md.app_path : '';
    var slug = typeof md.target === 'string' ? cleanDupSlug(md.target) : '';
    if (!slug && typeof md.title === 'string') {
      var m = md.title.match(/^\s*([^\s]+)\s+wants?\s+permissions?\b/i);
      if (m) slug = cleanDupSlug(m[1]);
    }
    if (!slug && p && PS && PS.displayAppName) slug = cleanDupSlug(PS.displayAppName(p));
    return { path: p, slug: slug };
  }

  // Deduplicate shell permission inbox notes on the dashboard when the live
  // unanswered ask for the same app is already shown.
  function dedupeDashboardUnread(unread, asks, PS) {
    if (!asks || !asks.length || !unread || !unread.length) return unread || [];
    var askPaths = {};
    var askSlugs = {};
    asks.forEach(function (a) {
      var t = extractPermissionTarget(a, PS);
      if (t.path) askPaths[t.path.toLowerCase()] = true;
      if (t.slug) askSlugs[t.slug.toLowerCase()] = true;
    });
    return unread.filter(function (n) {
      if (!isTrustedPermissionNote(n) || n.ask) return true;
      var t = extractPermissionTarget(n, PS);
      if (t.path && askPaths[t.path.toLowerCase()]) return false;
      if (t.slug && askSlugs[t.slug.toLowerCase()]) return false;
      return true;
    });
  }

  function tileMatchesSlug(t, slug) {
    if (!t || !slug) return false;
    var want = cleanDupSlug(slug).toLowerCase();
    if (!want) return false;
    var wantLeaf = want.indexOf('/') >= 0 ? want.slice(want.lastIndexOf('/') + 1) : want;
    var candidates = [];
    if (t.name) {
      var nm = String(t.name).toLowerCase().replace(/\.json$/, '');
      candidates.push(nm);
      if (nm.indexOf('/') >= 0) {
        candidates.push(nm.slice(nm.lastIndexOf('/') + 1));
        candidates.push(nm.slice(0, nm.indexOf('/')));
      }
    }
    if (t.title) candidates.push(String(t.title).trim().toLowerCase());
    if (t.root) {
      var r = String(t.root).toLowerCase();
      var rm = r.match(/^\/apps\/shell\/desks\/([^\/]+)\/desk\/data\/([^\/]+)/);
      if (rm) {
        candidates.push(rm[2]);
        candidates.push(rm[1].replace(/\.desk$/, ''));
        candidates.push(rm[1].replace(/\.desk$/, '') + '/' + rm[2]);
      } else {
        var rl = r.slice(r.lastIndexOf('/') + 1);
        if (rl) candidates.push(rl);
      }
    }
    if (t.href) {
      var hl = String(t.href).toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
      var seg = hl.slice(hl.lastIndexOf('/') + 1);
      if (seg && seg !== 'grubbery') candidates.push(seg);
    }
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i] === want || candidates[i] === wantLeaf) return true;
    }
    return false;
  }

  function findMatchingTile(n, tiles, kind, PS) {
    if (!Array.isArray(tiles) || !tiles.length) return null;
    var md = (n && n.metadata && typeof n.metadata === 'object') ? n.metadata : {};

    if (kind === 'permission') {
      var target = extractPermissionTarget(n, PS);
      if (target.path) {
        for (var i = 0; i < tiles.length; i++) {
          if (tiles[i] && tiles[i].root && tiles[i].root === target.path) return tiles[i];
        }
      }
      if (target.slug) {
        for (var j = 0; j < tiles.length; j++) {
          if (tileMatchesSlug(tiles[j], target.slug)) return tiles[j];
        }
      }
      return null;
    }

    // 1. Authoritative sender rail (n.from) matched against tile.root
    var fromStr = String((n && n.from) || '');
    if (fromStr) {
      var bestRoot = null, bestRootLen = 0;
      for (var k = 0; k < tiles.length; k++) {
        var tk = tiles[k];
        if (!tk || !tk.root) continue;
        if ((fromStr === tk.root || fromStr.indexOf(tk.root + '/') === 0) && tk.root.length > bestRootLen) {
          bestRoot = tk;
          bestRootLen = tk.root.length;
        }
      }
      if (bestRoot) return bestRoot;
    }

    // 2. Registered app slug matched against tile metadata
    var appSlug = String((n && n.app) || '');
    if (appSlug) {
      for (var s = 0; s < tiles.length; s++) {
        if (tileMatchesSlug(tiles[s], appSlug)) return tiles[s];
      }
    }

    // 3. Same-origin notification URL matched against tile.href
    var urlStr = safeLocalUrl(md.url) ? String(md.url).replace(/[?#].*$/, '').replace(/\/+$/, '') : '';
    if (urlStr && urlStr !== '/' && urlStr !== '/apps/grubbery') {
      var bestHref = null, bestHrefLen = 0;
      for (var u = 0; u < tiles.length; u++) {
        var tu = tiles[u];
        if (!tu || !tu.href) continue;
        var th = String(tu.href).replace(/[?#].*$/, '').replace(/\/+$/, '');
        if (!th || th === '/' || th === '/apps/grubbery') continue;
        if ((urlStr === th || urlStr.indexOf(th + '/') === 0) && th.length > bestHrefLen) {
          bestHref = tu;
          bestHrefLen = th.length;
        }
      }
      if (bestHref) return bestHref;
    }
    return null;
  }

  function resolveApp(n, tiles, PS) {
    var kind = classify(n);
    var md = (n && n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
    var tile = findMatchingTile(n, tiles || [], kind, PS);
    // Block remote tracking beacons and ignore metadata.icon on permission rows.
    var customIcon = (kind !== 'permission' && typeof md.icon === 'string' && safeLocalUrl(md.icon))
      ? md.icon
      : '';
    var tileIcon = (tile && typeof tile.image === 'string' && safeUrl(tile.image))
      ? tile.image
      : '';
    var target = kind === 'permission' ? extractPermissionTarget(n, PS) : null;
    var rawName = (tile && (tile.title || tile.name))
      || (target && target.slug)
      || cleanDupSlug((n && n.app) || '')
      || 'Notification';
    var low = rawName.toLowerCase();
    var svgKind = kind;
    if (kind === 'app') {
      if (low.indexOf('calendar') >= 0) svgKind = 'calendar';
      else if (low.indexOf('mail') >= 0) svgKind = 'mail';
    }
    return {
      name: rawName,
      image: customIcon || tileIcon,
      color: (tile && tile.color) || '',
      kind: kind,
      svgKind: svgKind,
      initial: (rawName.trim().charAt(0) || '?').toUpperCase(),
      tile: tile
    };
  }

  function formatCopy(n, kind, appInfo, PS) {
    var md = (n && n.metadata && typeof n.metadata === 'object') ? n.metadata : {};
    var time = (n && !n.ask && n.created_ms) ? ago(n.created_ms) : '';
    if (n && n.ask) {
      var sum = n.summary || (PS && PS.summarizeAsk ? PS.summarizeAsk(n.askData) : null);
      var items = (sum && Array.isArray(sum.items)) ? sum.items : [];
      var sub = 'Review access';
      if (items.length === 1) sub = items[0].label;
      else if (items.length > 1) sub = items[0].label + ' +' + (items.length - 1) + ' more';
      return {
        title: cleanDupSlug((appInfo && appInfo.name) || n.app || 'App') + ' wants permissions',
        subtitle: sub,
        badge: 'Permission',
        time: ''
      };
    }
    if (kind === 'permission') {
      var pTitle = cleanDupSlug(md.title || (((appInfo && appInfo.name) || n.app || 'App') + ' wants permissions'));
      var pBody = String(md.body || '').trim();
      if (!pBody || /^a new access request\b/i.test(pBody)) pBody = 'Review access';
      return {
        title: pTitle,
        subtitle: pBody,
        badge: 'Permission',
        time: time
      };
    }
    if (kind === 'dm') {
      var sender = String(md.sender || md.author || '').trim();
      var dTitle = cleanDupSlug(String(md.title || '').trim());
      var dBody = String(md.body || '').trim();
      if (!dTitle) dTitle = sender || (appInfo && appInfo.name) || 'Message';
      var dSub = dBody;
      if (sender && dTitle.toLowerCase().indexOf(sender.toLowerCase()) < 0) {
        dSub = dBody ? (sender + ': ' + dBody) : sender;
      }
      if (!dSub && appInfo && appInfo.name && appInfo.name.toLowerCase() !== dTitle.toLowerCase()) {
        dSub = appInfo.name;
      }
      return {
        title: dTitle,
        subtitle: dSub,
        badge: 'DM',
        time: time
      };
    }
    var aTitle = cleanDupSlug(String(md.title || '').trim()) || (appInfo && appInfo.name) || (n && n.app) || 'Notification';
    var aBody = String(md.body || '').trim();
    var aSub = aBody || ((appInfo && appInfo.name && appInfo.name.toLowerCase() !== aTitle.toLowerCase()) ? appInfo.name : '');
    return {
      title: aTitle,
      subtitle: aSub,
      badge: kind === 'system' ? 'System' : '',
      time: time
    };
  }

  function createIconEl(doc, appInfo, kind, isLightFn, baseClass) {
    var k = kind || (appInfo && appInfo.kind) || 'app';
    var svgKey = (appInfo && appInfo.svgKind) || k;
    var el = doc.createElement('span');
    el.className = (baseClass || 'inbox-icon') + ' kind-' + k;
    el.setAttribute('aria-hidden', 'true');
    var fallbackSvg = SVGS[svgKey] || SVGS[k] || SVGS.app;
    if (appInfo && appInfo.image) {
      el.classList.add('has-img');
      if (appInfo.color) el.style.backgroundColor = appInfo.color;
      var img = doc.createElement('img');
      img.className = 'inbox-icon-img';
      img.src = appInfo.image;
      img.alt = '';
      img.onerror = function () {
        el.classList.remove('has-img');
        el.style.backgroundColor = '';
        el.innerHTML = fallbackSvg;
      };
      el.appendChild(img);
      return el;
    }
    if (appInfo && appInfo.color && k === 'app' && svgKey === 'app') {
      el.style.backgroundColor = appInfo.color;
      el.style.color = (typeof isLightFn === 'function' && isLightFn(appInfo.color)) ? '#16181f' : '#ffffff';
      el.textContent = appInfo.initial || '?';
      return el;
    }
    el.innerHTML = fallbackSvg;
    return el;
  }

  return {
    SVGS: SVGS,
    safeUrl: safeUrl,
    safeLocalUrl: safeLocalUrl,
    safeNoteUrl: safeNoteUrl,
    isShellSender: isShellSender,
    cleanDupSlug: cleanDupSlug,
    ago: ago,
    classify: classify,
    priorityRank: priorityRank,
    compareNotes: compareNotes,
    extractPermissionTarget: extractPermissionTarget,
    dedupeDashboardUnread: dedupeDashboardUnread,
    resolveApp: resolveApp,
    formatCopy: formatCopy,
    createIconEl: createIconEl
  };
});
