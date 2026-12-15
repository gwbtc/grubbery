// Plain-language permission summarizer shared by the Permissions page
// (/apps/grubbery/permits) and the home bell panel (/apps/grubbery).
// Translates raw weir.json roads, @aliases, usergroups and link shares into
// grouped human-readable capabilities while preserving the exact underlying
// details for the collapsible Advanced view.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.grubberyPermitSummary = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERBS = { poke: 'poke', peek: 'read', make: 'create & remove files' };

  function roadOf(it) {
    return typeof it === 'string' ? it : (it && it.road) || '';
  }

  function whyOf(it) {
    return typeof it === 'string' ? '' : (it && it.why) || '';
  }

  function optOf(it) {
    return !!(typeof it === 'object' && it && it.optional);
  }

  function sameRoads(a, b) {
    a = (a || []).map(roadOf).slice().sort();
    b = (b || []).map(roadOf).slice().sort();
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function sameShare(a, b) {
    var norm = function (l) {
      return JSON.stringify(
        (l || [])
          .map(function (s) {
            return [s.alias, (s.groups || []).slice().sort()];
          })
          .sort()
      );
    };
    return norm(a) === norm(b);
  }

  // Two independent facets: pending means the current ask differs from what
  // was approved (never ruled on, or the declaration changed).
  function isAskPending(ask, approved) {
    if (!ask) return false;
    if (!approved) return true;
    var dec = approved.declared;
    if (!dec) return true;
    return !(
      sameRoads(ask.poke, dec.poke) &&
      sameRoads(ask.peek, dec.peek) &&
      sameRoads(ask.make, dec.make) &&
      sameShare(ask.names, dec.names) &&
      sameRoads(ask.groups, dec.groups)
    );
  }

  function leafOf(p) {
    p = String(p || '');
    var m = p.match(/^\/apps\/([^\/]+)\/desk\/data\/([^\/]+)$/);
    if (m) return m[1] + '/' + m[2];
    var i = p.lastIndexOf('/');
    return i === -1 ? p : p.slice(i + 1);
  }

  function displayAppName(p) {
    p = String(p || '');
    var d = p.match(/^\/apps\/shell\/desks\/([^\/]+)\/desk\/data\/([^\/]+)$/);
    if (d) {
      var desk = d[1].replace(/\.desk$/, '');
      return desk === d[2] ? d[2] : desk + '/' + d[2];
    }
    return leafOf(p);
  }

  function deskOf(p) {
    var m = String(p || '').match(/^\/apps\/shell\/desks\/([^\/]+)\/desk\/data\/[^\/]+$/);
    return m ? m[1].replace(/\.desk$/, '') : '';
  }

  function parseAtRef(ref) {
    if (!ref || ref.charAt(0) !== '@') return null;
    if (ref.charAt(1) === "'") {
      var close = ref.indexOf("'", 2);
      if (close !== -1) {
        return { alias: '@' + ref.slice(2, close), suffix: ref.slice(close + 1) };
      }
    }
    var i = ref.indexOf('/');
    return i === -1
      ? { alias: ref, suffix: '' }
      : { alias: ref.slice(0, i), suffix: ref.slice(i) };
  }

  function normRoad(r) {
    var s = String(r || '').trim();
    if (s.length > 1) s = s.replace(/\/+$/, '');
    return s;
  }

  function crossApp(s, own) {
    if (!own) return false;
    var o = String(own).replace(/\/+$/, '');
    return (
      (s.indexOf('/apps/') === 0 || s.indexOf('/desks/') === 0) &&
      s !== o &&
      s.indexOf(o + '/') !== 0
    );
  }

  function dangerLevel(r, own) {
    var s = normRoad(r);
    if (s === '' || s === '/') return 'severe';
    if (crossApp(s, own)) return 'severe';
    var segs = s.split('/').filter(Boolean);
    if (s === '/sys' || s.indexOf('/sys/') === 0) {
      if (segs.length === 1) return 'severe';
      return /^\/sys\/(eyre|iris|ames|scry)(\/|$)/.test(s) ? 'severe' : 'caution';
    }
    return segs.length <= 1 ? 'broad' : '';
  }

  function targetAppName(s) {
    var d = s.match(/^\/apps\/shell\/desks\/([^\/]+)\/desk\/data\/([^\/]+)/);
    if (d) {
      var desk = d[1].replace(/\.desk$/, '');
      return desk === d[2] ? d[2] : desk + '/' + d[2];
    }
    var n = s.match(/^\/apps\/([^\/]+)\/desk\/data\/([^\/]+)/);
    if (n) return n[1] === n[2] ? n[2] : n[1] + '/' + n[2];
    var sh = s.match(/^\/apps\/shell\/([^\/]+)/);
    if (sh) return sh[1];
    var a = s.match(/^\/(?:apps|desks)\/([^\/]+)/);
    return a ? a[1] : s;
  }

  function classifyRoad(road, own) {
    var s = normRoad(road);
    if (s === '' || s === '/') {
      return { key: 'root', kind: 'root', level: 'severe' };
    }
    if (s.charAt(0) === '@') {
      var at = parseAtRef(s);
      var alias = at ? at.alias : s;
      return { key: 'alias:' + alias, kind: 'alias', alias: alias, level: '' };
    }
    if (own) {
      var o = String(own).replace(/\/+$/, '');
      if (s === o || s.indexOf(o + '/') === 0) {
        return { key: 'own', kind: 'own', level: '' };
      }
    }
    if (crossApp(s, own)) {
      var target = targetAppName(s);
      return { key: 'cross:' + target, kind: 'cross', target: target, level: 'severe' };
    }
    var segs = s.split('/').filter(Boolean);
    if (segs[0] === 'sys') {
      if (segs.length === 1) {
        return { key: 'sys:all', kind: 'sys-all', level: 'severe' };
      }
      var svc = segs[1];
      if (svc === 'iris') {
        var isWs = segs.length >= 3 && segs[2].indexOf('ws') === 0;
        return { key: 'sys:iris', kind: 'sys-iris', isWs: isWs, level: 'severe' };
      }
      if (svc === 'ames') {
        if (segs[2] === 'usergroups') {
          return { key: 'sys:ames-groups', kind: 'sys-ames-groups', level: 'severe' };
        }
        if (segs[2] === 'ships' && segs[3]) {
          return { key: 'sys:ames-ship:' + segs[3], kind: 'sys-ames-ship', ship: segs[3], level: 'severe' };
        }
        return { key: 'sys:ames', kind: 'sys-ames', level: 'severe' };
      }
      if (svc === 'gall') {
        var agent = segs[2];
        if (agent && agent.indexOf('.') === -1) {
          return { key: 'sys:gall:' + agent, kind: 'sys-gall-agent', agent: agent, level: 'caution' };
        }
        return { key: 'sys:gall', kind: 'sys-gall', level: 'caution' };
      }
      if (svc === 'bowl' || svc === 'our' || svc === 'now' || svc === 'eny') {
        return { key: 'sys:env', kind: 'sys-env', level: 'caution' };
      }
      return { key: 'sys:' + svc, kind: 'sys-svc', svc: svc, level: dangerLevel(s, own) };
    }
    if (segs.length === 1) {
      return { key: 'top:' + s, kind: 'top', path: s, level: 'broad' };
    }
    return { key: 'path:' + s, kind: 'path', path: s, level: '' };
  }

  function hasWrite(cats) {
    return !!(cats.poke || cats.make);
  }

  function labelForGroup(g) {
    var cats = g.cats;
    var readOnly = !!cats.peek && !hasWrite(cats);
    var writeOnly = !cats.peek && hasWrite(cats);

    switch (g.kind) {
      case 'root':
        return 'Full access to everything on your ship';
      case 'sys-all':
        return 'Access all system services on your ship';
      case 'own':
        return 'Access its own files';
      case 'cross':
        if (readOnly) return 'Read another app\u2019s data (' + g.target + ')';
        if (cats.make && !cats.poke && !cats.peek) return 'Create or remove files in another app (' + g.target + ')';
        return 'Access another app\u2019s data (' + g.target + ')';
      case 'sys-iris':
        if (g.hasWs && g.hasHttp) return 'Make outbound internet requests and WebSocket connections';
        if (g.hasWs) return 'Open outbound WebSocket connections';
        return 'Make outbound internet requests';
      case 'sys-ames-groups':
        return readOnly ? 'Read your usergroups' : 'Read and manage your usergroups';
      case 'sys-ames-ship':
        return readOnly
          ? 'Read shared data from ' + g.ship
          : 'Communicate with ' + g.ship;
      case 'sys-ames':
        return readOnly
          ? 'Read shared data from other Urbit ships'
          : 'Communicate with other Urbit ships';
      case 'sys-gall-agent':
        return readOnly
          ? 'Read data from the ' + g.agent + ' Urbit agent'
          : 'Interact with the ' + g.agent + ' Urbit agent';
      case 'sys-gall':
        return readOnly ? 'Read state from other Urbit agents' : 'Interact with other Urbit agents';
      case 'sys-env':
        return 'Read basic ship info (identity, clock, or randomness)';
      case 'sys-svc':
        switch (g.svc) {
          case 'eyre':
            return readOnly ? 'Read web server routes' : 'Serve web pages and handle HTTP requests';
          case 'behn':
            return 'Schedule timers and background wake-ups';
          case 'clay':
            return readOnly ? 'Read files from Urbit desks (Clay)' : 'Read and modify Urbit desks (Clay)';
          case 'dill':
            return readOnly ? 'Read ship console logs' : 'Access the ship terminal and logs (Dojo)';
          case 'scry':
            return 'Read Urbit system state (scry)';
          case 'link':
            return readOnly ? 'Look up installed apps and services' : 'Manage app discovery names';
          case 'push':
            return 'Send push notifications to your devices';
          case 'lick':
            return 'Communicate with local host processes (IPC)';
          case 'jael':
            return 'Read ship networking and key state';
          case 'kelvin':
            return 'Read system version info';
          default:
            return (readOnly ? 'Read from' : 'Access') + ' the ' + g.svc + ' system service';
        }
      case 'alias':
        switch (g.alias) {
          case '@notifications':
            if (readOnly) return 'Read your notifications';
            if (writeOnly) return 'Send notifications to your inbox';
            return 'Read and send notifications';
          case '@contacts':
            return readOnly ? 'Read your contacts and profiles' : 'Read and update your contacts and profiles';
          case '@forge':
            return readOnly ? 'Read repositories in your local git forge' : 'Access and modify your local git forge';
          case '@github':
            return readOnly ? 'Read GitHub data via your GitHub proxy' : 'Use your GitHub proxy and repositories';
          case '@explorer':
            return readOnly ? 'Read from the file explorer' : 'Interact with the file explorer';
          case '@tools':
            return readOnly ? 'Inspect available MCP tools' : 'Run or manage MCP tools';
          default:
            if (readOnly) return 'Read data from ' + g.alias;
            if (cats.poke && !cats.peek && !cats.make) return 'Send requests to ' + g.alias;
            if (cats.make && !cats.peek && !cats.poke) return 'Create or remove files in ' + g.alias;
            return 'Interact with ' + g.alias;
        }
      case 'top':
        return readOnly
          ? 'Read files under ' + g.path
          : 'Read and modify files under ' + g.path;
      default:
        if (readOnly) return 'Read ' + g.path;
        if (cats.poke && !cats.peek && !cats.make) return 'Send actions to ' + g.path;
        if (cats.make && !cats.peek && !cats.poke) return 'Create or remove files at ' + g.path;
        return 'Access ' + g.path;
    }
  }

  function formatGroupList(groups) {
    var formatted = (groups || []).map(function (g) {
      return g === '/public' ? 'everyone (/public)' : g;
    });
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return formatted[0] + ' and ' + formatted[1];
    return formatted.slice(0, -1).join(', ') + ', and ' + formatted[formatted.length - 1];
  }

  function severityRank(item) {
    if (item.unresolved) return 0;
    if (item.kind === 'root') return 1;
    if (item.kind === 'sys-all') return 2;
    if (item.kind === 'cross') return 3;
    if (item.level === 'severe') return 4;
    if (item.level === 'broad') return 5;
    if (item.kind === 'group' || item.kind === 'share') return 7;
    if (item.optional) return 8;
    return 6;
  }

  function addRoadEntry(groupsByKey, order, entry, own, unresMap) {
    var road = entry.road;
    if (!road) return;
    var info = classifyRoad(road, own);
    var g = groupsByKey[info.key];
    if (!g) {
      g = {
        key: info.key,
        kind: info.kind,
        level: info.level,
        svc: info.svc,
        alias: info.alias,
        target: info.target,
        ship: info.ship,
        agent: info.agent,
        path: info.path,
        hasWs: false,
        hasHttp: false,
        cats: {},
        whys: [],
        whySeen: {},
        roads: [],
        allOptional: true,
        unresolved: false
      };
      groupsByKey[info.key] = g;
      order.push(g);
    }
    if (info.kind === 'sys-iris') {
      if (info.isWs) g.hasWs = true;
      else g.hasHttp = true;
    }
    g.cats[entry.cat] = true;
    if (!entry.optional) g.allOptional = false;
    var isUnres = !!(unresMap && unresMap[road]);
    if (isUnres) g.unresolved = true;
    if (entry.why && !g.whySeen[entry.why]) {
      g.whySeen[entry.why] = true;
      g.whys.push(entry.why);
    }
    g.roads.push({
      cat: entry.cat,
      road: road,
      why: entry.why || '',
      optional: !!entry.optional,
      unresolved: isUnres
    });
  }

  function buildSummaryItems(roadEntries, groupsList, shareList, own, unresMap) {
    var groupsByKey = {};
    var order = [];
    for (var i = 0; i < roadEntries.length; i++) {
      addRoadEntry(groupsByKey, order, roadEntries[i], own, unresMap);
    }

    var items = order.map(function (g, idx) {
      return {
        key: g.key,
        kind: g.kind,
        label: labelForGroup(g),
        level: g.level,
        optional: g.allOptional && g.roads.length > 0,
        unresolved: g.unresolved,
        whys: g.whys,
        roads: g.roads,
        _idx: idx
      };
    });

    (groupsList || []).forEach(function (it) {
      var k = roadOf(it);
      if (!k) return;
      var isPrefix = k.charAt(k.length - 1) === '/';
      var label;
      if (isPrefix) {
        label = 'Create and manage usergroups under ' + k;
      } else if (k === '/public') {
        label = 'Make parts of its data visible to everyone (/public)';
      } else {
        label = 'Share parts of its data with the ' + k + ' usergroup';
      }
      items.push({
        key: 'group:' + k,
        kind: 'group',
        label: label,
        level: k === '/public' ? 'caution' : '',
        optional: false,
        unresolved: false,
        whys: [],
        roads: [],
        groupKey: k,
        _idx: items.length
      });
    });

    (shareList || []).forEach(function (s) {
      if (!s || !s.alias || !s.groups || !s.groups.length) return;
      var isPub = s.groups.indexOf('/public') >= 0;
      items.push({
        key: 'share:@' + s.alias,
        kind: 'share',
        label: 'Let ' + formatGroupList(s.groups) + ' discover @' + s.alias + ' on your ship',
        level: isPub ? 'caution' : '',
        optional: false,
        unresolved: false,
        whys: [],
        roads: [],
        alias: '@' + s.alias,
        groups: s.groups.slice(),
        _idx: items.length
      });
    });

    items.sort(function (a, b) {
      var d = severityRank(a) - severityRank(b);
      return d !== 0 ? d : a._idx - b._idx;
    });
    items.forEach(function (it) { delete it._idx; });
    return items;
  }

  function summarizeAsk(ask, prior) {
    if (!ask) {
      return {
        items: [],
        totalRoads: 0,
        totalGroups: 0,
        totalShares: 0,
        unresolvedCount: 0,
        priorDeniedCount: 0,
        hasHighPrivilege: false
      };
    }
    var unresMap = {};
    (ask.unresolved || []).forEach(function (r) { unresMap[r] = true; });
    var gset = null;
    var pdset = null;
    if (prior && prior.declared) {
      gset = {};
      pdset = {};
      ['poke', 'peek', 'make'].forEach(function (cat) {
        (prior[cat] || []).forEach(function (it) { gset[cat + '|' + roadOf(it)] = true; });
        (prior.declared[cat] || []).forEach(function (it) { pdset[cat + '|' + roadOf(it)] = true; });
      });
    }
    var entries = [];
    var priorDeniedCount = 0;
    ['poke', 'peek', 'make'].forEach(function (cat) {
      (ask[cat] || []).forEach(function (it) {
        var r = roadOf(it);
        if (!r) return;
        var key = cat + '|' + r;
        if (!unresMap[r] && pdset && pdset[key] && !gset[key]) {
          priorDeniedCount++;
          return;
        }
        entries.push({
          cat: cat,
          road: r,
          why: whyOf(it),
          optional: optOf(it)
        });
      });
    });
    var groups = (ask.groups || []).filter(function (g) { return !!roadOf(g); });
    var shares = (ask.names || []).filter(function (s) { return s && s.alias && s.groups && s.groups.length; });
    var items = buildSummaryItems(entries, groups, shares, ask.app, unresMap);
    var hasHighPrivilege = items.some(function (it) {
      return it.kind === 'root' || it.kind === 'sys-all' || it.kind === 'cross' || it.level === 'severe';
    });
    return {
      items: items,
      totalRoads: entries.length,
      totalGroups: groups.length,
      totalShares: shares.length,
      unresolvedCount: Object.keys(unresMap).length,
      priorDeniedCount: priorDeniedCount,
      hasHighPrivilege: hasHighPrivilege
    };
  }

  function summarizeApplied(weir, approved, ask) {
    var own = (ask && ask.app) || '';
    // Map declared roads -> why so applied summaries still carry author reasons
    var whyByKey = {};
    if (ask) {
      ['poke', 'peek', 'make'].forEach(function (cat) {
        (ask[cat] || []).forEach(function (it) {
          var r = roadOf(it), w = whyOf(it);
          if (r && w) whyByKey[cat + '|' + r] = w;
        });
      });
    }

    var entries = [];
    var deniedCount = 0;
    var missingCount = 0;
    var unmanagedCount = 0;

    if (weir) {
      ['poke', 'peek', 'make'].forEach(function (cat) {
        var roads = weir[cat] || [];
        var all = roads.filter(function (r) { return roadOf(r) === '/' && (r.status === 'active' || r.status === 'unmanaged'); })[0];
        roads.forEach(function (r) {
          if (r.status === 'denied') deniedCount++;
          else if (r.status === 'missing') missingCount++;
          else if (r.status === 'unmanaged') unmanagedCount++;
        });
        var live = all ? [all] : roads.filter(function (r) {
          return r.status === 'active' || r.status === 'unmanaged';
        });
        live.forEach(function (r) {
          var road = roadOf(r);
          entries.push({
            cat: cat,
            road: road,
            why: whyByKey[cat + '|' + road] || '',
            optional: !!r.optional
          });
        });
      });
    } else if (approved) {
      ['poke', 'peek', 'make'].forEach(function (cat) {
        (approved[cat] || []).forEach(function (it) {
          var road = roadOf(it);
          if (!road) return;
          entries.push({
            cat: cat,
            road: road,
            why: whyByKey[cat + '|' + road] || '',
            optional: optOf(it)
          });
        });
      });
    }

    var groups = (approved && approved.groups) || [];
    var shares = ((approved && approved.names) || []).filter(function (s) {
      return s && s.alias && s.groups && s.groups.length;
    });
    var items = buildSummaryItems(entries, groups, shares, own, null);
    var totalGranted =
      ((approved && approved.poke) || []).length +
      ((approved && approved.peek) || []).length +
      ((approved && approved.make) || []).length +
      groups.length +
      shares.length;
    var frozen = !items.length && totalGranted === 0;

    return {
      items: items,
      deniedCount: deniedCount,
      missingCount: missingCount,
      unmanagedCount: unmanagedCount,
      hasDrift: missingCount > 0 || unmanagedCount > 0,
      frozen: frozen
    };
  }

  function countLabel(n) {
    if (!n) return 'no extra permissions';
    return n === 1 ? '1 permission' : n + ' permissions';
  }

  return {
    VERBS: VERBS,
    roadOf: roadOf,
    whyOf: whyOf,
    optOf: optOf,
    sameRoads: sameRoads,
    sameShare: sameShare,
    isAskPending: isAskPending,
    leafOf: leafOf,
    displayAppName: displayAppName,
    deskOf: deskOf,
    parseAtRef: parseAtRef,
    crossApp: crossApp,
    dangerLevel: dangerLevel,
    classifyRoad: classifyRoad,
    summarizeAsk: summarizeAsk,
    summarizeApplied: summarizeApplied,
    countLabel: countLabel
  };
});
