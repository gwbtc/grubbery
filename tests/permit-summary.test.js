'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const PS = require('../desk/gub/nex/shell/ui/permit-summary.js');

test('groups /sys/eyre poke and make into one plain-language HTTP capability', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/shell/desks/calendar.desk/desk/data/calendar',
    poke: [{ road: '/sys/eyre/main.server-state', why: 'Serve the calendar web UI' }],
    peek: [],
    make: [{ road: '/sys/eyre/requests', why: 'Handle browser requests' }],
    groups: [],
    names: []
  });

  assert.equal(sum.items.length, 1);
  assert.equal(sum.items[0].key, 'sys:eyre');
  assert.equal(sum.items[0].label, 'Serve web pages and handle HTTP requests');
  assert.deepEqual(sum.items[0].whys, ['Serve the calendar web UI', 'Handle browser requests']);
  assert.equal(sum.items[0].roads.length, 2);
  assert.equal(sum.items[0].level, 'severe');
  assert.equal(sum.totalRoads, 2);
  assert.equal(sum.hasHighPrivilege, true);
});

test('distinguishes /sys/iris HTTP, WebSocket, and combined asks', () => {
  const httpOnly = PS.summarizeAsk({
    app: '/apps/weather',
    poke: ['/sys/iris/main.iris-state'],
    peek: [],
    make: []
  });
  assert.equal(httpOnly.items[0].label, 'Make outbound internet requests');
  assert.equal(httpOnly.items[0].level, 'severe');
  assert.equal(httpOnly.hasHighPrivilege, true);

  const wsOnly = PS.summarizeAsk({
    app: '/apps/live',
    poke: ['/sys/iris/ws.ws-state'],
    peek: [],
    make: []
  });
  assert.equal(wsOnly.items[0].label, 'Open outbound WebSocket connections');
  assert.equal(wsOnly.items[0].level, 'severe');
  assert.equal(wsOnly.hasHighPrivilege, true);

  const both = PS.summarizeAsk({
    app: '/apps/sync',
    poke: ['/sys/iris/main.iris-state', '/sys/iris/ws.ws-state'],
    peek: [],
    make: []
  });
  assert.equal(both.items.length, 1);
  assert.equal(both.items[0].label, 'Make outbound internet requests and WebSocket connections');
  assert.equal(both.items[0].level, 'severe');
  assert.equal(both.hasHighPrivilege, true);
});

test('translates system services, gall agents, and ames paths cleanly', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/shell/desks/orrery.desk/desk/data/orrery',
    poke: [
      '/sys/behn/main.behn-state',
      '/sys/gall/trunk/main.sig',
      '/sys/push/main.sig'
    ],
    peek: [
      '/sys/ames/usergroups',
      '/sys/ames/ships/~zod/shared/data',
      '/sys/dill/logs.dill-told',
      '/sys/clay/desks/base',
      '/sys/bowl/our',
      '/sys/now/time'
    ],
    make: []
  });

  const labels = new Map(sum.items.map((it) => [it.key, it.label]));
  assert.equal(labels.get('sys:behn'), 'Schedule timers and background wake-ups');
  assert.equal(labels.get('sys:gall:trunk'), 'Interact with the trunk Urbit agent');
  assert.equal(labels.get('sys:push'), 'Send push notifications to your devices');
  assert.equal(labels.get('sys:ames-groups'), 'Read your usergroups');
  assert.equal(labels.get('sys:ames-ship:~zod'), 'Read shared data from ~zod');
  assert.equal(labels.get('sys:dill'), 'Read ship console logs');
  assert.equal(labels.get('sys:clay'), 'Read files from Urbit desks (Clay)');
  assert.equal(labels.get('sys:env'), 'Read basic ship info (identity, clock, or randomness)');
});

test('translates built-in and custom @aliases, including quoted aliases', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/shell/desks/cal.desk/desk/data/cal',
    poke: [
      '@notifications/main.sig',
      "@'team/notes'/inbox.sig"
    ],
    peek: [
      '@contacts/profiles',
      '@lattice/know'
    ],
    make: []
  });

  const labels = new Map(sum.items.map((it) => [it.key, it.label]));
  assert.equal(labels.get('alias:@notifications'), 'Send notifications to your inbox');
  assert.equal(labels.get('alias:@contacts'), 'Read your contacts and profiles');
  assert.equal(labels.get('alias:@lattice'), 'Read data from @lattice');
  assert.equal(labels.get('alias:@team/notes'), 'Send requests to @team/notes');
});

test('translates usergroups and link name shares into plain language', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/shell/desks/pad.desk/desk/data/pad',
    poke: [],
    peek: [],
    make: [],
    groups: ['/public', '/friends', '/pad/'],
    names: [
      { alias: 'pad', groups: ['/public'] },
      { alias: 'docs', groups: ['/friends', '/team'] }
    ]
  });

  const labels = new Map(sum.items.map((it) => [it.key, it.label]));
  assert.equal(labels.get('group:/public'), 'Make parts of its data visible to everyone (/public)');
  assert.equal(labels.get('group:/friends'), 'Share parts of its data with the /friends usergroup');
  assert.equal(labels.get('group:/pad/'), 'Create and manage usergroups under /pad/');
  assert.equal(labels.get('share:@pad'), 'Let everyone (/public) discover @pad on your ship');
  assert.equal(labels.get('share:@docs'), 'Let /friends and /team discover @docs on your ship');
  assert.equal(sum.totalGroups, 3);
  assert.equal(sum.totalShares, 2);
  assert.equal(sum.hasHighPrivilege, false);
  assert.equal(sum.items.find((it) => it.key === 'group:/public').level, 'caution');
  assert.equal(sum.items.find((it) => it.key === 'group:/friends').level, '');
  assert.equal(sum.items.find((it) => it.key === 'share:@pad').level, 'caution');
  assert.equal(sum.items.find((it) => it.key === 'share:@docs').level, '');
});

test('summarizeAsk excludes previously denied roads when prior approval is supplied', () => {
  const ask = {
    app: '/apps/shell/desks/cal.desk/desk/data/cal',
    poke: [
      '/sys/eyre/main.server-state',
      '@notifications/main.sig',
      '/sys/behn/main.behn-state',
      '@missing/main.sig'
    ],
    peek: [],
    make: [],
    unresolved: ['@missing/main.sig']
  };
  const prior = {
    poke: ['/sys/eyre/main.server-state'],
    peek: [],
    make: [],
    declared: {
      poke: ['/sys/eyre/main.server-state', '@notifications/main.sig', '@missing/main.sig'],
      peek: [],
      make: []
    }
  };

  const withPrior = PS.summarizeAsk(ask, prior);
  assert.equal(withPrior.priorDeniedCount, 1);
  assert.ok(!withPrior.items.some((it) => it.key === 'alias:@notifications'));
  assert.ok(withPrior.items.some((it) => it.key === 'sys:eyre'));
  assert.ok(withPrior.items.some((it) => it.key === 'sys:behn'));
  assert.ok(withPrior.items.some((it) => it.key === 'alias:@missing' && it.unresolved));

  const withoutPrior = PS.summarizeAsk(ask);
  assert.equal(withoutPrior.priorDeniedCount, 0);
  assert.ok(withoutPrior.items.some((it) => it.key === 'alias:@notifications'));
});

test('flags high-privilege root and cross-app roads and orders them first', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/shell/desks/reader.desk/desk/data/reader',
    poke: [
      { road: '@notifications/main.sig', optional: true },
      '/apps/shell/desks/wallet.desk/desk/data/wallet/keys'
    ],
    peek: ['/'],
    make: []
  });

  assert.equal(sum.hasHighPrivilege, true);
  assert.equal(sum.items[0].key, 'root');
  assert.equal(sum.items[0].label, 'Full access to everything on your ship');
  assert.equal(sum.items[1].key, 'cross:wallet');
  assert.equal(sum.items[1].label, 'Access another app\u2019s data (wallet)');
  const notif = sum.items.find((it) => it.key === 'alias:@notifications');
  assert.equal(notif.optional, true);
});

test('marks capability optional only when every road in the group is optional', () => {
  const mixed = PS.summarizeAsk({
    app: '/apps/test',
    poke: [
      { road: '/sys/eyre/main.server-state', optional: false },
      { road: '/sys/eyre/requests', optional: true }
    ],
    peek: [],
    make: []
  });
  assert.equal(mixed.items[0].optional, false);

  const allOpt = PS.summarizeAsk({
    app: '/apps/test',
    poke: [{ road: '@notifications/main.sig', optional: true }],
    peek: [],
    make: []
  });
  assert.equal(allOpt.items[0].optional, true);
});

test('surfaces unresolved alias references at top priority', () => {
  const sum = PS.summarizeAsk({
    app: '/apps/test',
    poke: ['/sys/behn/main.behn-state', '@ghost/main.sig'],
    peek: [],
    make: [],
    unresolved: ['@ghost/main.sig']
  });

  assert.equal(sum.unresolvedCount, 1);
  assert.equal(sum.items[0].key, 'alias:@ghost');
  assert.equal(sum.items[0].unresolved, true);
});

test('summarizeApplied reflects active roads, drift, denied counts, and frozen state', () => {
  const ask = {
    app: '/apps/shell/desks/cal.desk/desk/data/cal',
    poke: [
      { road: '/sys/eyre/main.server-state', why: 'Serve web pages' },
      { road: '@notifications/main.sig', why: 'Send event reminders' }
    ],
    peek: [],
    make: []
  };
  const weir = {
    poke: [
      { road: '/sys/eyre/main.server-state', status: 'active' },
      { road: '@notifications/main.sig', status: 'denied' },
      { road: '/sys/behn/main.behn-state', status: 'unmanaged' }
    ],
    peek: [{ road: '/sys/ames/usergroups', status: 'missing' }],
    make: []
  };
  const approved = {
    poke: ['/sys/eyre/main.server-state'],
    peek: ['/sys/ames/usergroups'],
    make: [],
    groups: ['/public'],
    names: [{ alias: 'cal', groups: ['/public'] }]
  };

  const applied = PS.summarizeApplied(weir, approved, ask);
  assert.equal(applied.frozen, false);
  assert.equal(applied.deniedCount, 1);
  assert.equal(applied.missingCount, 1);
  assert.equal(applied.unmanagedCount, 1);
  assert.equal(applied.hasDrift, true);
  assert.ok(applied.items.some((it) => it.key === 'sys:eyre' && it.whys[0] === 'Serve web pages'));
  assert.ok(applied.items.some((it) => it.key === 'sys:behn'));
  assert.ok(applied.items.some((it) => it.key === 'group:/public'));
  assert.ok(applied.items.some((it) => it.key === 'share:@cal'));
  assert.ok(!applied.items.some((it) => it.key === 'alias:@notifications'));

  const frozen = PS.summarizeApplied(
    { poke: [], peek: [], make: [] },
    { poke: [], peek: [], make: [], groups: [], names: [] },
    ask
  );
  assert.equal(frozen.frozen, true);
  assert.equal(frozen.items.length, 0);
});

test('isAskPending detects road, group, and name share changes', () => {
  const baseAsk = {
    app: '/apps/a',
    poke: ['/sys/eyre/main.server-state'],
    peek: [],
    make: [],
    groups: ['/public'],
    names: [{ alias: 'a', groups: ['/public'] }]
  };
  const settled = { declared: JSON.parse(JSON.stringify(baseAsk)) };

  assert.equal(PS.isAskPending(baseAsk, null), true);
  assert.equal(PS.isAskPending(baseAsk, settled), false);
  assert.equal(
    PS.isAskPending({ ...baseAsk, groups: ['/public', '/friends'] }, settled),
    true
  );
  assert.equal(
    PS.isAskPending({ ...baseAsk, names: [{ alias: 'a', groups: ['/friends'] }] }, settled),
    true
  );
});

test('leafOf and displayAppName format desk-nested apps appropriately', () => {
  assert.equal(PS.leafOf('/apps/shell/desks/calendar.desk/desk/data/calendar'), 'calendar');
  assert.equal(PS.displayAppName('/apps/shell/desks/calendar.desk/desk/data/calendar'), 'calendar');
  assert.equal(PS.leafOf('/apps/shell/desks/suite.desk/desk/data/worker'), 'worker');
  assert.equal(PS.displayAppName('/apps/shell/desks/suite.desk/desk/data/worker'), 'suite/worker');
  assert.equal(PS.countLabel(0), 'no extra permissions');
  assert.equal(PS.countLabel(1), '1 permission');
  assert.equal(PS.countLabel(3), '3 permissions');
});
