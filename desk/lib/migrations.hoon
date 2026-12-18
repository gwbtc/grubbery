::  migrations: agent state versions
::
::  The discipline:
::
::  A state version's types must be FROZEN — written against the shapes
::  as they were, not against live library types that keep moving. Only
::  the chain that actually changed is frozen; everything else refers
::  to live types precisely because it is unchanged. If a later change
::  touches a type a frozen chain refers to, that chain must deepen.
::
::  No dart persists, as of %20. A veto carries the wire it refused,
::  so a pend names no dart and no load, and a change to either
::  freezes nothing. Before %20 a dart reached disk through pend's
::  [%veto =dart] in two places -- pool process queues and owed -- and
::  every load change froze the chain load -> dart -> pend -> take ->
::  proc -> pipe -> pool. The frozen chains below are what that cost.
::
::  The process slot widens to * : +on-save's bang-pool guarantees only
::  %| tangs persist, and old continuations are never resumed -- they
::  are replaced wholesale by the reload machinery.
::
::  state-0 -> state-1: %make loads grew a gain=? flag (born-gained
::  grubs, no make-then-gain race).
::  state-1 -> state-2: the %tag load was renamed %tags.
::  state-2 -> state-3: lode keys are one hash per rail (in and out
::  were always equal), and the build subject is an ordinary node in
::  the dependency graph (sut-rail:nexus, keyed by the subject hash)
::  instead of a [hash hash] sentinel under the fake rail [/ %$].
::  code is derived state, so this chain is a pure map; its fallback
::  would be reset-and-rebuild.
::  state-3 -> state-4: the %font load and take are gone (the question
::  it answered — which /code governs a path — is a namespace fact,
::  see /lib/code-src). A persisted %font veto is dropped.
::  state-4 -> state-5: lode loses refs. It was a second index of keys
::  (artifact stem -> key, as an axal) carrying the same values; an
::  artifact is addressed by its source rail, which keys already maps.
::  Derived state: a field drop, pure map.
::
/+  nexus, tarball
=,  tarball
=,  nexus
=,  fiber:nexus
|%
+|  %frozen-0
::
+$  load-0
  $%  [%poke =bask:tarball]
      [%make force=? =make]
      [%cull ~]
      [%sand weir=(unit weir)]
      [%load ~]
      [%peek blot=(unit blot:tarball) case=(unit case) deep=?]
      [%keep blot=(unit blot:tarball)]
      [%drop ~]
      [%lose =lose]
      [%gain flag=?]
      [%firm ~]
      [%tag case=(unit case) tags=(set @t)]
      [%seek =nobe]
      [%peep =find]
      [%born ~]
      [%code ~]
      [%font ~]
  ==
::
+$  dart-0
  $%  [%node =wire road=road:tarball load=load-0]
      [%here =wire]
      [%kept =wire]
  ==
::
+$  pend-0
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-10]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-0]
      [%font =wire res=(unit (unit bend:tarball))]
      [%here =wire =here]
  ==
::
+$  take-0  [give=(unit give) in=(unit pend-0)]
+$  proc-0
  $:  process=(each * tang)
      next=(qeu take-0)
      skip=(qeu take-0)
  ==
+$  pipe-0  [bang=(unit tang) proc=(map @ta proc-0)]
+$  pool-0  (axal pipe-0)
::
+|  %frozen-1
::  load-1: %make carries gain=?; the tag load is still %tag. Everything
::  from dart-1 down is shape-identical to the live types except for
::  the load it carries.
::
+$  load-1
  $%  [%poke =bask:tarball]
      [%make force=? gain=? =make]
      [%cull ~]
      [%sand weir=(unit weir)]
      [%load ~]
      [%peek blot=(unit blot:tarball) case=(unit case) deep=?]
      [%keep blot=(unit blot:tarball)]
      [%drop ~]
      [%lose =lose]
      [%gain flag=?]
      [%firm ~]
      [%tag case=(unit case) tags=(set @t)]
      [%seek =nobe]
      [%peep =find]
      [%born ~]
      [%code ~]
      [%font ~]
  ==
::
+$  dart-1
  $%  [%node =wire road=road:tarball load=load-1]
      [%here =wire]
      [%kept =wire]
  ==
::
+$  pend-1
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-10]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-1]
      [%font =wire res=(unit (unit bend:tarball))]
      [%here =wire =here]
  ==
::
+$  take-1  [give=(unit give) in=(unit pend-1)]
+$  proc-1
  $:  process=(each * tang)
      next=(qeu take-1)
      skip=(qeu take-1)
  ==
+$  pipe-1  [bang=(unit tang) proc=(map @ta proc-1)]
+$  pool-1  (axal pipe-1)
::
+|  %frozen-2
::  The build index as it was through state-2: two keys per rail (in
::  and out, always equal) and the subject hash smuggled into keys as a
::  [hash hash] pair under the fake rail [/ %$], absent from deps.
::
+$  refs-4  (axal (map @ta @uv))
+$  keys-2  (map rail:tarball [in=@uv out=@uv])
+$  lode-2  [keys=keys-2 =deps:nexus refs=refs-4]
+$  code-2  (map fold:tarball lode-2)
++  sut-rail-2  `rail:tarball`[/ %$]
::
+|  %frozen-4
::  The build index through state-4: one key per rail, subject as a
::  dep, plus the refs axal that keys made redundant.
::
+$  lode-4  [=keys:nexus =deps:nexus refs=refs-4]
+$  code-4  (map fold:tarball lode-4)
::
+|  %frozen-3
::  load-3: the load with %font, as it was through state-3; pend-3 has
::  the %font take. Everything else below is shape-identical to live.
::
+$  load-3
  $%  [%poke =bask:tarball]
      [%make force=? gain=? =make]
      [%cull ~]
      [%sand weir=(unit weir)]
      [%load ~]
      [%peek blot=(unit blot:tarball) case=(unit case) deep=?]
      [%keep blot=(unit blot:tarball)]
      [%drop ~]
      [%lose =lose]
      [%gain flag=?]
      [%firm ~]
      [%tags case=(unit case) tags=(set @t)]
      [%seek =nobe]
      [%peep =find]
      [%born ~]
      [%code ~]
      [%font ~]
  ==
::
+$  dart-3
  $%  [%node =wire road=road:tarball load=load-3]
      [%here =wire]
      [%kept =wire]
  ==
::
+$  pend-3
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-10]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-3]
      [%font =wire res=(unit (unit bend:tarball))]
      [%here =wire =here]
  ==
::
+$  take-3  [give=(unit give) in=(unit pend-3)]
+$  proc-3
  $:  process=(each * tang)
      next=(qeu take-3)
      skip=(qeu take-3)
  ==
+$  pipe-3  [bang=(unit tang) proc=(map @ta proc-3)]
+$  pool-3  (axal pipe-3)
::
+|  %frozen-17
::  %18 gives a queued %news the read it reports -- the cite of the lane
::  at its new version -- so the content a watcher was told about cannot
::  be collected before it reads. A %17 news carries versions only. The
::  chain pend -> take -> proc -> pipe -> pool freezes here; cite is
::  untouched and stays live.
::
+$  pend-17
  $%  [%poke =from =bask:tarball]
      [%peek =wire =cite]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t)]) tang)]
      [%fell =wire]
      [%veto dart=dart-14]
      [%here =wire =here]
  ==
+$  ftake-17  [give=(unit give) in=(unit pend-17)]
+$  otake-17  [here=rail:tarball ftake-17]
+$  proc-17
  $:  process=(each * tang)
      next=(qeu ftake-17)
      skip=(qeu ftake-17)
  ==
+$  pipe-17  [bang=(unit tang) proc=(map @ta proc-17)]
+$  pool-17  (axal pipe-17)
::  %18 -> %19: a dart is no longer tagged, and %here and %kept are no
::  longer kinds of one. A grub asks /sys/grub where it stands and what
::  it follows, so every dart names a place and the tag distinguished
::  nothing. The chain dart -> pend -> take -> proc -> pipe -> pool
::  freezes here, and so does owed, the OTHER place a dart persists.
::
+$  pend-18
  $%  [%poke =from =bask:tarball]
      [%peek =wire =cite]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave read=(unit cite)]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t)]) tang)]
      [%fell =wire]
      [%veto dart=dart-14]
      [%here =wire =here]
  ==
+$  ftake-18  [give=(unit give) in=(unit pend-18)]
+$  otake-18  [here=rail:tarball ftake-18]
+$  proc-18
  $:  process=(each * tang)
      next=(qeu ftake-18)
      skip=(qeu ftake-18)
  ==
+$  pipe-18  [bang=(unit tang) proc=(map @ta proc-18)]
+$  pool-18  (axal pipe-18)
::  %19 -> %20: a veto carries the wire it refused, not the dart. The
::  dart was only ever stringified for an error message the asker could
::  have written itself, and carrying it is the single reason a dart
::  persisted at all -- see the warning on +bang-pool. With this the
::  chain dart -> pend -> take -> proc -> pipe -> pool is cut for good:
::  no future change to a dart or a load freezes anything.
::
+$  dart-19  [=wire road=road:tarball =load]
+$  pend-19
  $%  [%poke =from =bask:tarball]
      [%peek =wire =cite]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave read=(unit cite)]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t)]) tang)]
      [%fell =wire]
      [%veto dart=dart-19]
      [%here =wire =here]
  ==
+$  ftake-19  [give=(unit give) in=(unit pend-19)]
+$  otake-19  [here=rail:tarball ftake-19]
+$  proc-19
  $:  process=(each * tang)
      next=(qeu ftake-19)
      skip=(qeu ftake-19)
  ==
+$  pipe-19  [bang=(unit tang) proc=(map @ta proc-19)]
+$  pool-19  (axal pipe-19)
::
+|  %versions
::  state-0: the full state of the grubbery agent, frozen.
::
::  Each field is one of three kinds. Truth fields are the namespace
::  itself and cannot be regenerated. Derived fields can be rebuilt
::  from the truth fields. Live fields are runtime state and also
::  cannot be regenerated.
::
+$  state-0
  $:  %0
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-0   ::  live: the running process for each grub (frozen)
      code=code-2   ::  derived: the build index for each code namespace (frozen)
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::  state-1: %make loads carry gain=?. Pool frozen (still %tag).
::
+$  state-1
  $:  %1
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-1   ::  live: the running process for each grub (frozen)
      code=code-2   ::  derived: the build index for each code namespace (frozen)
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::  state-2: %tag renamed %tags. Pool frozen (still %font); code frozen
::  (two-key lode).
::
+$  state-2
  $:  %2
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-3   ::  live: the running process for each grub (frozen)
      code=code-2   ::  derived: the build index for each code namespace (frozen)
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::  state-3: one key per rail, subject as a dep. Pool frozen (still
::  %font); code frozen (still refs).
::
+$  state-3
  $:  %3
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-3   ::  live: the running process for each grub (frozen)
      code=code-4   ::  derived: the build index for each code namespace (frozen)
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::
::  state-4: no %font. Pool live; code frozen (still refs).
::
+$  state-4
  $:  %4
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-10    ::  live: the running process for each grub
      code=code-4   ::  derived: the build index for each code namespace (frozen)
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::
::  state-5: lode is [keys deps]. Same fields, live types.
::
+$  state-5
  $:  %5
      born=born-12  ::  truth: version history for every directory and file
      silo=silo-16  ::  truth: content-addressed object store with refcounts
      =subs:nexus   ::  live: subscription indexes, by target and by watcher
      pool=pool-10    ::  live: the running process for each grub
      =code:nexus   ::  derived: the build index for each code namespace
      =bins:nexus   ::  derived: compiled artifacts, keyed by build hash
      =vale:nexus   ::  derived: cached validation results
      remo=remo-12   ::  live: pending cross-ship peeks and pinned snapshots
      =upki:nexus   ::  live: the rail that backs jael pki subscriptions
      =last:nexus   ::  live: monotonic time and entropy for the bowl
  ==
::  state-6: the cite-drop fix (#80) plus its one-time skip-queue
::  correction. Shape-identical to %5; the version only records that the
::  correction has run, so it runs exactly once, at the upgrade.
+$  state-6
  $:  %6
      born=born-12
      silo=silo-16
      =subs:nexus
      pool=pool-10
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
  ==
::  state-7: conns, the eyre-id to binding map, is agent state, not a
::  grub. Same fields as %6 plus conns.
::
::  conns is per-request bookkeeping with no meaning across a reload, so
::  a grub is the wrong home for it. Holding it there drags the whole
::  write path on every inbound HTTP request: hist rebuild, gc-vale-cache,
::  silo. Measured on a real ship, that put about 4.5KB into the
::  permanent event log for a read-only GET and cost about a second per
::  request in grubbery's eyre layer. bindings are truth and stay in the
::  namespace.
::
+$  state-7
  $:  %7
      born=born-12
      silo=silo-16
      =subs:nexus
      pool=pool-10
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      ::  live: which eyre binding is serving each open eyre-id
      conns=(map @ta binding:eyre)
  ==
::
+|  %migrations
::
++  state-0-to-1
  |=  old=state-0
  ^-  state-1
  ~>  %slog.[0 leaf+"grubbery: migrating state %0 -> %1"]
  :*  %1
      born.old
      silo.old
      subs.old
      (pool-0-to-1 pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
  ==
::
++  state-1-to-2
  |=  old=state-1
  ^-  state-2
  ~>  %slog.[0 leaf+"grubbery: migrating state %1 -> %2"]
  :*  %2
      born.old
      silo.old
      subs.old
      (pool-1-to-pool pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
  ==
::
++  state-2-to-3
  |=  old=state-2
  ^-  state-3
  ~>  %slog.[0 leaf+"grubbery: migrating state %2 -> %3"]
  :*  %3
      born.old
      silo.old
      subs.old
      pool.old
      (code-2-to-4 code.old)
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
  ==
::
++  state-3-to-4
  |=  old=state-3
  ^-  state-4
  ~>  %slog.[0 leaf+"grubbery: migrating state %3 -> %4"]
  :*  %4
      born.old
      silo.old
      subs.old
      (pool-3-to-pool pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
  ==
::
::  state-6 -> state-7: conns moves into agent state (starts empty), and a
::  one-time sweep of born. Until now a culled grub left its record behind,
::  so a ship that had served traffic carried one dead record per request
::  ever made. Both the tree walk and the born diff scan those records on
::  every later write in the same directory. New ones stop appearing at
::  the source (+cull drops an un-gained grub's record), and this clears
::  what already piled up.
::
::  state-8: peak, born's shadow. Born's skeleton with every history
::  collapsed to its highest cass, raised on every write and never
::  deleted: numbering lives here, so a born record is history and may
::  be dropped. Starts empty: every rail re-created before its first
::  write under %8 numbers from zero once more (the one rebind this
::  chain allows, at the crossing).
::
+$  state-8
  $:  %8
      born=born-12
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-10
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
::  state-9: same shape as %8. The crossing is a one-time sweep: every
::  history loses the dead entries the old write path left behind (a
::  tomb per replaced temp pace, one absence per reload-deletion), and
::  peak is seeded from born so every rail that exists today has its
::  mark before any record of it can be dropped. Under %8 writes a
::  rail's number only reached peak on its next write; a rail last
::  written before %8 and culled after would have numbered from zero.
::
+|  %frozen-9
::  state-9 borrowed live `pool`, and %10 moves a type inside it: `view`
::  gained a `bang`, and a suspended `process` is a GATE whose mold names
::  intake -> view. No view noun is ever stored (pend is cold: "no vases
::  — lobes and ckeys only", and hydrate resolves cite -> view at
::  consumption time) but the continuation's TYPE drags it in, so the
::  chain deepens here. Only the process slot widens to *; take/pend/cite
::  are untouched by this crossing, and are frozen at %10 below.
::
+$  proc-9
  $:  process=(each * tang)
      next=(qeu take-10)
      skip=(qeu take-10)
  ==
+$  pipe-9  [bang=(unit tang) proc=(map @ta proc-9)]
+$  pool-9  (axal pipe-9)
::
+$  state-9
  $:  %9
      born=born-12
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-9
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
::  state-10: `view` carries the grub's bang, so a fiber that follows a
::  grub learns it banged from the thing it already watches instead of
::  having to peek the parent directory's ball.
::
+$  state-10
  $:  %10
      born=born-12
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-10
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
++  state-9-to-10
  |=  old=state-9
  ^-  state-10
  ~>  %slog.[0 leaf+"grubbery: migrating state %9 -> %10"]
  :*  %10
      born.old
      peak.old
      silo.old
      subs.old
      (pool-9-to-pool-10 pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
      conns.old
  ==
++  pool-9-to-pool-10
  |=  p=pool-9
  ^-  pool-10
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-9-to-proc-10)]
  (~(run by dir.p) pool-9-to-pool-10)
::  a live continuation cannot be re-typed, and is never resumed: the
::  reload machinery rebuilds it. A %| tang passes through untouched.
::
++  proc-9-to-proc-10
  |=  p=proc-9
  ^-  proc-10
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (view gained bang)"]
    next.p
  skip.p
+|  %frozen-10
::  state-10 borrowed live `pool`, and %11 moves a type inside it: a
::  %file cite gained `at`, the grub's position, which is where its mark
::  resolves from. A queued peek persists in a proc's next and skip as a
::  pend holding its cite, so the chain cite -> pend -> take -> proc ->
::  pipe -> pool freezes here.
::
+$  cite-10
  $%  [%file =cass:clay lobe=jobe conv=(unit blot:tarball)]
      [%ball =wave lobe=jobe deep=?]
      [%none ~]
      [%miss ~]
      [%veto ~]
      [%tomb ~]
  ==
+$  pend-10
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-10]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-11]
      [%here =wire =here]
  ==
+$  take-10  [give=(unit give) in=(unit pend-10)]
+$  proc-10
  $:  process=(each * tang)
      next=(qeu take-10)
      skip=(qeu take-10)
  ==
+$  pipe-10  [bang=(unit tang) proc=(map @ta proc-10)]
+$  pool-10  (axal pipe-10)
::  state-11: a %file cite says where the grub is, so its mark resolves
::  from the grub's own code namespace and a desk-local mark reads from
::  anywhere; the reader's namespace is the fallback.
::
+$  state-11
  $:  %11
      born=born-12
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-11
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
++  state-10-to-11
  |=  old=state-10
  ^-  state-11
  ~>  %slog.[0 leaf+"grubbery: migrating state %10 -> %11"]
  :*  %11
      born.old
      peak.old
      silo.old
      subs.old
      (pool-10-to-pool / pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
      conns.old
  ==
::  a queued peek's answer did not say where it was read. It is given
::  its reader's position, which is where its mark resolved from under
::  %10, so nothing already queued reads differently.
::
++  pool-10-to-pool
  |=  [here=path p=pool-10]
  ^-  pool-11
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) (cury proc-10-to-proc here))]
  %-  ~(urn by dir.p)
  |=([k=@ta kid=pool-10] ^$(here (snoc here k), p kid))
::
++  proc-10-to-proc
  |=  [here=path p=proc-10]
  ^-  proc-11
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (cite gained at)"]
    (takes-10-to-takes here next.p)
  (takes-10-to-takes here skip.p)
::
++  takes-10-to-takes
  |=  [here=path q=(qeu take-10)]
  ^-  (qeu take-11)
  (~(gas to *(qeu take-11)) (turn ~(tap to q) (cury take-10-to-take here)))
::
++  take-10-to-take
  |=  [here=path t=take-10]
  ^-  take-11
  ?~  in.t  [give.t ~]
  [give.t `(pend-10-to-pend here u.in.t)]
::
++  pend-10-to-pend
  |=  [here=path p=pend-10]
  ^-  pend-11
  ?.  ?=(%peek -.p)  p
  ::  a %tomb answer was a dead path; a dead path answers %none
  ?:  ?=(%tomb -.cite.p)  [%peek wire.p [%none ~]]
  ?.  ?=(%file -.cite.p)  [%peek wire.p cite.p]
  [%peek wire.p [%file cass.cite.p lobe.cite.p conv.cite.p here]]
++  state-8-to-9
  |=  old=state-8
  ^-  state-9
  ~>  %slog.[0 leaf+"grubbery: migrating state %8 -> %9"]
  ::  the peak is seeded from the swept born: same tops, and a damaged
  ::  history's right spine is never read
  =/  swept=born-12  (sweep-dead-born born.old)
  :*  %9
      swept
      (seed-peak swept peak.old)
      silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old
      conns.old
  ==
::  +sweep-dead-born: drop every dead entry below the top of each file
::  and fold history. Dead = a tomb, or an absence (a pace with no
::  content); neither points at a ject, so no silo ref is released. The
::  top entry stays whatever it is: it is the rail's current state.
::
++  sweep-dead-born
  |=  bon=born-12
  ^-  born-12
  =|  pax=path
  |-  ^-  born-12
  =?  fil.bon  ?=(^ fil.bon)
    :-  ~
    %=  u.fil.bon
      fold  (sweep-hist pax fold.u.fil.bon)
      file  %-  ~(urn by file.u.fil.bon)
            |=([n=@ta h=hist-12] (sweep-hist (snoc pax n) h))
    ==
  %=  bon
    dir  %-  ~(urn by dir.bon)
         |=([n=@ta kid=born-12] ^$(bon kid, pax (snoc pax n)))
  ==
::
::  +sweep-hist: one walk over the history's raw tree, keeping only what
::  survives: the top entry, whatever it is, and every entry that still
::  names content. A %7 kernel tombed the previous write on every write,
::  so a hot file (/sys/behn/main.behn-state, one write per timer) and
::  every directory above it carry millions of tombs. Listing them all
::  with +tap, filtering, then rebuilding held the whole history in
::  memory at once, four times over, in the one event that runs this
::  migration: on ~dinnyt-divsud that was 3.9 million entries per
::  history, and the event never finished. Here a tomb is recognised by
::  its shape and dropped as it is seen; only the survivors are checked
::  against the type and kept. A node that is not [n l r] (a %7 root
::  history held one with an atom tail, and +tap crashed on it) is
::  skipped and counted, and the walk goes on.
::
++  sweep-hist
  |=  [pax=path sk=hist-12]
  ^-  hist-12
  =/  acc
    :*  live=*(list [key=cass:clay val=entry-12])
        top=*(unit [key=cass:clay val=entry-12])
        seen=0
        bad=0
    ==
  =.  acc
    =/  t=*  sk
    |-  ^+  acc
    ?@  t  acc
    =.  acc  (sweep-node -.t acc)
    ?@  +.t  acc(bad +(bad.acc))
    =.  acc  $(t +<.t)
    $(t +>.t)
  ?:  =(0 seen.acc)  *hist-12
  ~?  |((gth bad.acc 0) (gth seen.acc 10.000))
    :-  %grubbery-swept-history
    [pax seen=seen.acc kept=(lent live.acc) damaged=bad.acc]
  =/  keep=(list [key=cass:clay val=entry-12])
    ?~(top.acc live.acc [u.top.acc live.acc])
  (gas:hon-12 *hist-12 keep)
::  +sweep-node: account for one node of a history tree in +sweep-hist
::
++  sweep-node
  |=  $:  n=*
          $=  acc
          $:  live=(list [key=cass:clay val=entry-12])
              top=(unit [key=cass:clay val=entry-12])
              seen=@ud
              bad=@ud
      ==  ==
  ^+  acc
  ?.  ?=([[@ @] [@ *] *] n)  acc(bad +(bad.acc))
  =.  seen.acc  +(seen.acc)
  =/  ud=@ud  -<.n
  =/  higher=?  |(?=(~ top.acc) (gth ud ud.key.u.top.acc))
  ::  a tomb, or a pace naming nothing: dead, unless it is the top
  ?:  |(?=([* [%tomb *] *] n) ?=([* [@ ~] *] n))
    ?.  higher  acc
    =/  e  (mole |.(;;([key=cass:clay val=entry-12] n)))
    ?~  e  acc(bad +(bad.acc))
    acc(top e)
  =/  e  (mole |.(;;([key=cass:clay val=entry-12] n)))
  ?~  e  acc(bad +(bad.acc))
  =.  live.acc  [u.e live.acc]
  ?.(higher acc acc(top e))
::  +seed-peak: born collapsed to its high-water casses, merged over the
::  peak as it stands (a peak only ever rises).
::
++  seed-peak
  |=  [bon=born-12 pk=peak:nexus]
  ^-  peak:nexus
  =/  here=(unit [fold=(unit cass:clay) file=(map @ta cass:clay)])
    ?~  fil.bon  ~
    :-  ~
    :-  (top-12 fold.u.fil.bon)
    %-  ~(rep by file.u.fil.bon)
    |=  [[nom=@ta sk=hist-12] out=(map @ta cass:clay)]
    =/  t=(unit cass:clay)  (top-12 sk)
    ?~  t  out
    (~(put by out) nom u.t)
  =/  merged=(unit [fold=(unit cass:clay) file=(map @ta cass:clay)])
    ?~  here  fil.pk
    ?~  fil.pk  here
    :-  ~
    :-  (max-cass fold.u.here fold.u.fil.pk)
    %-  ~(rep by file.u.here)
    |=  [[nom=@ta c=cass:clay] out=_file.u.fil.pk]
    =/  cur=(unit cass:clay)  (~(get by out) nom)
    ?:  &(?=(^ cur) (gte ud.u.cur ud.c))  out
    (~(put by out) nom c)
  =/  kids=(set @ta)  (~(uni in ~(key by dir.bon)) ~(key by dir.pk))
  :-  merged
  %-  ~(gas by *(map @ta peak:nexus))
  %+  turn  ~(tap in kids)
  |=  k=@ta
  :-  k
  %+  seed-peak
    (fall (~(get by dir.bon) k) *born-12)
  (fall (~(get by dir.pk) k) *peak:nexus)
::
++  max-cass
  |=  [a=(unit cass:clay) b=(unit cass:clay)]
  ^-  (unit cass:clay)
  ?~  a  b
  ?~  b  a
  ?:((gte ud.u.a ud.u.b) a b)
::
++  state-7-to-8
  |=  old=state-7
  ^-  state-8
  ~>  %slog.[0 leaf+"grubbery: migrating state %7 -> %8"]
  :*  %8
      born.old  *peak:nexus
      silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old
      conns.old
  ==
++  state-6-to-7
  |=  old=state-6
  ^-  state-7
  ~>  %slog.[0 leaf+"grubbery: migrating state %6 -> %7"]
  :*  %7
      (prune-dead-born born.old)
      silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old
      ~
  ==
::  +prune-dead-born: drop file records with nothing left to read.
::
::    A record survives if any revision still points at a ject. A gained
::    grub keeps its revisions, so it survives a delete and keeps ordering
::    its future re-creations. An un-gained one has had its revisions
::    tombed already, so nothing here is reachable and nothing references
::    the silo. Dropping it releases no refcounts because it holds none.
::
++  prune-dead-born
  |=  bon=born-12
  ^-  born-12
  =?  fil.bon  ?=(^ fil.bon)
    :-  ~
    %=    u.fil.bon
        file
      %-  ~(rep by file.u.fil.bon)
      |=  [[nom=@ta sk=hist-12] out=(map @ta hist-12)]
      ?.  (hist-readable sk)  out
      (~(put by out) nom sk)
    ==
  %=    bon
      dir
    %-  ~(run by dir.bon)
    |=(kid=born-12 ^$(bon kid))
  ==
::  +hist-readable: does any revision of this file still point at a ject?
::
++  hist-readable
  |=  sk=hist-12
  ^-  ?
  %+  lien  (tap:hon-12 sk)
  |=  [key=cass:clay val=entry-12]
  ?:  ?=(%tomb -.pace.val)  %.n
  ?=(^ p.pace.val)
::
++  state-5-to-6
  |=  old=state-5
  ^-  state-6
  ~>  %slog.[0 leaf+"grubbery: migrating state %5 -> %6"]
  :*  %6
      born.old  silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old
  ==
++  state-4-to-5
  |=  old=state-4
  ^-  state-5
  ~>  %slog.[0 leaf+"grubbery: migrating state %4 -> %5"]
  :*  %5
      born.old
      silo.old
      subs.old
      pool.old
      (code-4-to-code code.old)
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
  ==
::
+|  %frozen-11
::  %12 widens the %firm load to carry tags: +firm-hist always took
::  them, the dart never supplied them. Loads persist in pool process
::  queues via pend's [%veto =dart], so the documented chain freezes
::  here: load -> dart -> pend -> take -> proc -> pipe -> pool.
::
+$  load-11
  $%  [%poke =bask:tarball]
      [%make force=? gain=? =make]
      [%cull ~]
      [%sand weir=(unit weir)]
      [%load ~]
      [%peek blot=(unit blot:tarball) case=(unit case) deep=?]
      [%keep blot=(unit blot:tarball)]
      [%drop ~]
      [%lose =lose]
      [%gain flag=?]
      [%firm ~]
      [%tags case=(unit case) tags=(set @t)]
      [%seek =nobe]
      [%peep =find]
      [%born ~]
      [%code ~]
  ==
::
+$  dart-11
  $%  [%node =wire road=road:tarball load=load-11]
      [%here =wire]
      [%kept =wire]
  ==
::
+$  pend-11
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-14]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-11]
      [%here =wire =here]
  ==
::
+$  take-11  [give=(unit give) in=(unit pend-11)]
+$  proc-11
  $:  process=(each * tang)
      next=(qeu take-11)
      skip=(qeu take-11)
  ==
+$  pipe-11  [bang=(unit tang) proc=(map @ta proc-11)]
+$  pool-11  (axal pipe-11)
::  state-12: a %firm load carries the labels to set on the version it
::  promotes, so committing a version and naming it is one write.
::
+$  state-12
  $:  %12
      born=born-12
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-14
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-12
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
++  state-11-to-12
  |=  old=state-11
  ^-  state-12
  ~>  %slog.[0 leaf+"grubbery: migrating state %11 -> %12"]
  :*  %12
      born.old
      peak.old
      silo.old
      subs.old
      (pool-11-to-pool pool.old)
      code.old
      bins.old
      vale.old
      remo.old
      upki.old
      last.old
      conns.old
  ==
::  a queued %firm carried no labels, so it gets none.
::
++  pool-11-to-pool
  |=  p=pool-11
  ^-  pool-14
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-11-to-proc)]
  (~(run by dir.p) pool-11-to-pool)
::
++  proc-11-to-proc
  |=  p=proc-11
  ^-  proc-14
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (%firm gained tags)"]
    (takes-11-to-takes next.p)
  (takes-11-to-takes skip.p)
::
++  takes-11-to-takes
  |=  q=(qeu take-11)
  ^-  (qeu take-14)
  (~(gas to *(qeu take-14)) (turn ~(tap to q) take-11-to-take))
::
++  take-11-to-take
  |=  t=take-11
  ^-  take-14
  ?~  in.t  [give.t ~]
  [give.t `(pend-11-to-pend u.in.t)]
::
++  pend-11-to-pend
  |=  p=pend-11
  ^-  pend-14
  ?.  ?=(%veto -.p)  p
  [%veto (dart-11-to-dart dart.p)]
::
++  dart-11-to-dart
  |=  d=dart-11
  ^-  dart-14
  ?.  ?=(%node -.d)  d
  [%node wire.d road.d (load-11-to-load load.d)]
::
++  load-11-to-load
  |=  l=load-11
  ^-  load:nexus
  ?.  ?=(%firm -.l)  l
  [%firm ~]
::
+|  %frozen-14
::  %15 has no tomb pace; a dropped version is absent, its number in
::  $peak. The chain pace -> entry -> hist -> born freezes here, and so
::  does remo, whose staged peeks hold a pace; states %13 and %14 hold
::  these.
::
+$  pace-14
  $%  [%firm lobe=jobe:nexus]
      [%temp lobe=jobe:nexus]
      [%tomb ~]
  ==
+$  entry-14  [pace=pace-14 tags=(set @t)]
+$  hist-14   ((mop cass:clay entry-14) cor:hist:nexus)
++  hon-14    ((on cass:clay entry-14) cor:hist:nexus)
+$  born-14   (axal [fold=hist-14 file=(map @ta hist-14)])
::  a peek answer could say %tomb; now a dead path answers %none. The
::  pool's queued takes and the owed queue hold pends, so they freeze.
::
+$  cite-14
  $%  [%file =cass:clay lobe=jobe:nexus conv=(unit blot:tarball) at=path]
      [%ball =wave:nexus lobe=jobe:nexus deep=?]
      [%none ~]
      [%miss ~]
      [%veto ~]
      [%tomb ~]
  ==
::  the dart as it stood through %17: %here and %kept were kinds of
::  their own, before a grub came to ask /sys/grub where it stands and
::  what it follows. %14, %16 and %17 all held this shape, so they
::  share it, as %10 and %11 share dart-11. The load is live: it has
::  not moved since.
::
+$  dart-14
  $%  [%node =wire road=road:tarball =load]
      [%here =wire]
      [%kept =wire]
  ==
+$  pend-14
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-14]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t) tomb=?]) tang)]
      [%fell =wire]
      [%veto dart=dart-14]
      [%here =wire =here]
  ==
+$  take-14  [give=(unit give) in=(unit pend-14)]
+$  otake-14  [here=rail:tarball take-14]                        ::  the kernel's take, owed between events
+$  proc-14
  $:  process=(each * tang)
      next=(qeu take-14)
      skip=(qeu take-14)
  ==
+$  pipe-14  [bang=(unit tang) proc=(map @ta proc-14)]
+$  pool-14  (axal pipe-14)
+$  snap-14   [=cass:clay pace=pace-14 refs=lobes:nexus]
+$  peek-14   [ship=@p dest=lane:tarball deep=? blot=(unit blot:tarball) snap=(unit snap-14) snap-id=@uvJ]
+$  peeks-14  (map [rail:tarball wire] peek-14)
+$  remo-14   [peeks=peeks-14 snaps=snaps:remo:nexus]
::  state-17: ject identity sheds its compile key and namespace. A leaf
::  is [lobe blot gain bang]; a tree's neck carries no ckey or ns. Which
::  build interpreted a grub, and from which namespace, is derived at
::  read, not stored -- so a mark recompile no longer rewrites or
::  re-versions every grub that mark touches.
::
+$  state-17
  $:  %17
      =born:nexus
      =peak:nexus
      =silo:nexus
      =subs:nexus
      pool=pool-17
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-17)
      halt=_|
  ==
+$  state-18
  $:  %18
      =born:nexus
      =peak:nexus
      =silo:nexus
      =subs:nexus
      pool=pool-18
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-18)
      halt=_|
  ==
::  state-19: the dart loses its tag, and with it %here and %kept.
::
+$  state-19
  $:  %19
      =born:nexus
      =peak:nexus
      =silo:nexus
      =subs:nexus
      pool=pool-19
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-19)
      halt=_|
  ==
::  state-20: a veto carries the wire it refused. No dart persists.
::
+$  state-20
  $:  %20
      =born:nexus
      =peak:nexus
      =silo:nexus
      =subs:nexus
      =pool:nexus
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu take:nexus)
      halt=_|
  ==
::  state-15-to-16: the kernel gained a halt flag. A %15 disk predates
::  the ckey/ns split and the %ball cite's reader position, so its silo,
::  pool and owed already hold the %16 shapes and pass straight through;
::  rewriting the ject and the cite belongs to state-16-to-17. Parked
::  takes are carried, not emptied (a ship upgrading mid-cascade keeps
::  its place), and an upgrade is never itself a halt.
::
++  state-15-to-16
  |=  old=state-15
  ^-  state-16
  ~>  %slog.[0 leaf+"grubbery: migrating state %15 -> %16"]
  :*  %16
      born.old  peak.old  silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old
      conns.old  owed.old
      |
  ==
::  state-16: the kernel can be halted. A halted kernel parks every take
::  in `owed` and drains none of it, while eyre's kernel-served routes go
::  on answering -- the door that has to stay open when a fiber loop has
::  saturated the event queue.
::
::  Its ject carries the compile key and namespace on the leaf and tree,
::  and its %ball cite carries no reader position. The shapes below are
::  frozen only to read a %16 disk; nothing produces them, and the state
::  is identical to %17 but for silo and the cite inside owed and pool.
::
+$  leaf-16
  $:  lobe=nobe:nexus
      mark=[=blot:tarball ckey=@uv ns=path]
      gain=?
      bang=(unit nobe:nexus)
  ==
+$  tree-16
  $:  nek=(unit [=neck:tarball ckey=@uv ns=path])
      gain=?
      bang=(unit nobe:nexus)
      fil=(map @ta jobe:nexus)
      dir=(map @ta [lobe=jobe:nexus weir=(unit weir:nexus)])
  ==
+$  ject-16
  $%  [%leaf leaf=leaf-16]
      [%tree tree=tree-16]
  ==
+$  silo-16
  $:  nouns=(map nobe:nexus [refs=@ud =noun])
      jects=(map jobe:nexus [refs=@ud ject=ject-16])
  ==
::  the %16 cite: a %ball peek carries no reader position, so peek-ball
::  had no namespace to resolve a mark from. These sit inside queued
::  takes, in owed and in every fiber's input queues.
::
+$  cite-16
  $%  [%file =cass:clay lobe=jobe conv=(unit blot:tarball) at=path]
      [%ball =wave lobe=jobe deep=?]
      [%none ~]
      [%miss ~]
      [%veto ~]
  ==
+$  pend-16
  $%  [%poke =from =bask:tarball]
      [%peek =wire cite=cite-16]
      [%peep =wire res=(each (list [=cass:clay lobe=jobe]) tang)]
      [%code =wire res=(each (axal (map @ta @uv)) (each @uv tang))]
      [%news =wire =wave]
      [%kept =wire =kept]
      [%made =wire err=(unit tang)]
      [%gone =wire err=(unit tang)]
      [%pack =wire err=(unit tang)]
      [%sand =wire err=(unit tang)]
      [%load =wire err=(unit tang)]
      [%lost =wire err=(unit tang)]
      [%gain =wire err=(unit tang)]
      [%held =wire err=(unit tang)]
      [%seek =wire res=(each (list [=rail:tarball =cass:clay]) tang)]
      [%born =wire res=(each (list [=cass:clay tags=(set @t)]) tang)]
      [%fell =wire]
      [%veto dart=dart-14]
      [%here =wire =here]
  ==
::  ftake-16: the fiber-level take (held in a process's queues). otake-16:
::  the kernel-level take in owed, which also carries its grub position.
::
+$  ftake-16  [give=(unit give) in=(unit pend-16)]
+$  otake-16  [here=rail:tarball ftake-16]
+$  proc-16
  $:  process=(each * tang)
      next=(qeu ftake-16)
      skip=(qeu ftake-16)
  ==
+$  pipe-16  [bang=(unit tang) proc=(map @ta proc-16)]
+$  pool-16  (axal pipe-16)
+$  state-16
  $:  %16
      =born:nexus
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-16
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-16)
      halt=_|
  ==
::  state-16-to-17: a non-destructive, in-place rewrite. Every durable
::  thing is preserved -- born's full version history, the silo, peak,
::  subs, remo, code, bins, vale. Nothing is wiped and nothing replayed.
::
::  Each stored ject is rewritten to the new shape, dropping the compile
::  key and namespace from the leaf and the tree's neck. The jobe key is
::  kept as it stands -- it named the old-shape content and now names the
::  new; born and every queued reference still resolve, and a rail
::  re-hashes to its pure-content key on its next write. The only things
::  that do not survive are ephemeral: live fiber continuations are
::  rebuilt on load (as +pool-14-to-pool already does), and a queued
::  %ball peek, which carried no reader position, is given root.
::
++  state-16-to-17
  |=  old=state-16
  ^-  state-17
  ~>  %slog.[0 leaf+"grubbery: migrating state %16 -> %17"]
  =/  new-jects=(map jobe:nexus [refs=@ud ject=ject:nexus])
    %-  ~(run by jects.silo.old)
    |=  [refs=@ud j=ject-16]
    ^-  [refs=@ud ject=ject:nexus]
    :-  refs
    ?-  -.j
        %leaf
      =/  l=leaf-16  leaf.j
      [%leaf lobe.l blot.mark.l gain.l bang.l]
        %tree
      =/  t=tree-16  tree.j
      [%tree (bind nek.t |=([n=neck:tarball *] n)) gain.t bang.t fil.t dir.t]
    ==
  :*  %17
      born.old  peak.old
      [nouns.silo.old new-jects]
      subs.old
      (pool-16-to-pool pool.old)
      code.old  bins.old  vale.old  remo.old
      upki.old  last.old  conns.old
      (otakes-16-to-otakes owed.old)
      halt.old
  ==
::  %16 -> %17 cite: a %ball peek gains a reader position. A queued peek
::  has none to recover, so it is given root -- a mark resolved from there
::  finds every desk-wide mark, and these are in-flight reads that rerun.
::
++  cite-16-to-cite
  |=  c=cite-16
  ^-  cite:nexus
  ?.  ?=(%ball -.c)  c
  [%ball wave.c lobe.c deep.c /]
++  pend-16-to-pend
  |=  p=pend-16
  ^-  pend-17
  ?.  ?=(%peek -.p)  p
  [%peek wire.p (cite-16-to-cite cite.p)]
++  ftake-16-to-ftake
  |=  t=ftake-16
  ^-  ftake-17
  [give.t ?~(in.t ~ `(pend-16-to-pend u.in.t))]
++  ftakes-16-to-ftakes
  |=  q=(qeu ftake-16)
  ^-  (qeu ftake-17)
  (~(gas to *(qeu ftake-17)) (turn ~(tap to q) ftake-16-to-ftake))
++  otakes-16-to-otakes
  |=  q=(qeu otake-16)
  ^-  (qeu otake-17)
  %-  ~(gas to *(qeu otake-17))
  %+  turn  ~(tap to q)
  |=  t=otake-16
  ^-  otake-17
  [here.t (ftake-16-to-ftake +.t)]
++  proc-16-to-proc
  |=  p=proc-16
  ^-  proc-17
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (%16 -> %17)"]
    (ftakes-16-to-ftakes next.p)
  (ftakes-16-to-ftakes skip.p)
++  pool-16-to-pool
  |=  p=pool-16
  ^-  pool-17
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-16-to-proc)]
  (~(run by dir.p) pool-16-to-pool)
::  %17 -> %18: a queued %news gains the read it reports. One queued
::  before was never given a pinned cite, so it keeps the versions alone
::  and the fiber reads the lane itself -- which is what it did.
::
++  pend-17-to-pend
  |=  p=pend-17
  ^-  pend-18
  ?.  ?=(%news -.p)  p
  [%news wire.p wave.p ~]
++  ftake-17-to-ftake
  |=  t=ftake-17
  ^-  ftake-18
  [give.t ?~(in.t ~ `(pend-17-to-pend u.in.t))]
++  ftakes-17-to-ftakes
  |=  q=(qeu ftake-17)
  ^-  (qeu ftake-18)
  (~(gas to *(qeu ftake-18)) (turn ~(tap to q) ftake-17-to-ftake))
++  otakes-17-to-otakes
  |=  q=(qeu otake-17)
  ^-  (qeu otake-18)
  %-  ~(gas to *(qeu otake-18))
  %+  turn  ~(tap to q)
  |=  t=otake-17
  ^-  otake-18
  [here.t (ftake-17-to-ftake +.t)]
++  proc-17-to-proc
  |=  p=proc-17
  ^-  proc-18
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (%17 -> %18)"]
    (ftakes-17-to-ftakes next.p)
  (ftakes-17-to-ftakes skip.p)
++  pool-17-to-pool
  |=  p=pool-17
  ^-  pool-18
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-17-to-proc)]
  (~(run by dir.p) pool-17-to-pool)
::  a dart sheds its tag, and a veto of a %here or %kept dart goes with
::  the kinds themselves — the %font drop again, the question having
::  moved into the namespace. A dart persists in TWO places, the pool's
::  process queues and owed, and both are walked here.
::
++  pend-18-to-pend
  |=  p=pend-18
  ^-  (unit pend-19)
  ?.  ?=(%veto -.p)  `p
  ?.  ?=(%node -.dart.p)  ~
  `[%veto wire.dart.p road.dart.p load.dart.p]
++  ftake-18-to-ftake
  |=  t=ftake-18
  ^-  (unit ftake-19)
  ?~  in.t  `[give.t ~]
  =/  p=(unit pend-19)  (pend-18-to-pend u.in.t)
  ?~  p  ~
  `[give.t p]
++  ftakes-18-to-ftakes
  |=  q=(qeu ftake-18)
  ^-  (qeu ftake-19)
  (~(gas to *(qeu ftake-19)) (murn ~(tap to q) ftake-18-to-ftake))
++  otakes-18-to-otakes
  |=  q=(qeu otake-18)
  ^-  (qeu otake-19)
  %-  ~(gas to *(qeu otake-19))
  %+  murn  ~(tap to q)
  |=  t=otake-18
  ^-  (unit otake-19)
  =/  f=(unit ftake-19)  (ftake-18-to-ftake +.t)
  ?~  f  ~
  `[here.t u.f]
++  proc-18-to-proc
  |=  p=proc-18
  ^-  proc-19
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (%18 -> %19)"]
    (ftakes-18-to-ftakes next.p)
  (ftakes-18-to-ftakes skip.p)
++  pool-18-to-pool
  |=  p=pool-18
  ^-  pool-19
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-18-to-proc)]
  (~(run by dir.p) pool-18-to-pool)
::  the last of this family: a veto keeps only the wire it refused, so
::  no dart reaches disk and nothing downstream of a dart ever needs
::  freezing again.
::
++  pend-19-to-pend
  |=  p=pend-19
  ^-  pend:fiber:nexus
  ?.  ?=(%veto -.p)  p
  [%veto wire.dart.p]
++  ftake-19-to-ftake
  |=  t=ftake-19
  ^-  take:fiber:nexus
  [give.t ?~(in.t ~ `(pend-19-to-pend u.in.t))]
++  ftakes-19-to-ftakes
  |=  q=(qeu ftake-19)
  ^-  (qeu take:fiber:nexus)
  (~(gas to *(qeu take:fiber:nexus)) (turn ~(tap to q) ftake-19-to-ftake))
++  otakes-19-to-otakes
  |=  q=(qeu otake-19)
  ^-  (qeu take:nexus)
  %-  ~(gas to *(qeu take:nexus))
  %+  turn  ~(tap to q)
  |=  t=otake-19
  ^-  take:nexus
  [here.t (ftake-19-to-ftake +.t)]
++  proc-19-to-proc
  |=  p=proc-19
  ^-  proc:fiber:nexus
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (%19 -> %20)"]
    (ftakes-19-to-ftakes next.p)
  (ftakes-19-to-ftakes skip.p)
++  pool-19-to-pool
  |=  p=pool-19
  ^-  pool:nexus
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-19-to-proc)]
  (~(run by dir.p) pool-19-to-pool)
++  state-19-to-20
  |=  old=state-19
  ^-  state-20
  ~>  %slog.[0 leaf+"grubbery: migrating state %19 -> %20"]
  :*  %20
      born.old  peak.old  silo.old  subs.old
      (pool-19-to-pool pool.old)
      code.old  bins.old  vale.old  remo.old
      upki.old  last.old  conns.old
      (otakes-19-to-otakes owed.old)
      halt.old
  ==
++  state-18-to-19
  |=  old=state-18
  ^-  state-19
  ~>  %slog.[0 leaf+"grubbery: migrating state %18 -> %19"]
  :*  %19
      born.old  peak.old  silo.old  subs.old
      (pool-18-to-pool pool.old)
      code.old  bins.old  vale.old  remo.old
      upki.old  last.old  conns.old
      (otakes-18-to-otakes owed.old)
      halt.old
  ==
++  state-17-to-18
  |=  old=state-17
  ^-  state-18
  ~>  %slog.[0 leaf+"grubbery: migrating state %17 -> %18"]
  :*  %18
      born.old  peak.old  silo.old  subs.old
      (pool-17-to-pool pool.old)
      code.old  bins.old  vale.old  remo.old
      upki.old  last.old  conns.old
      (otakes-17-to-otakes owed.old)
      halt.old
  ==
::  state-live: the state as the agent runs it -- %20's, and the code
::  namespaces whose build is held open across events.
::
::  A hold is half of a compile: artifacts and a changed set made by the
::  compiler and the source as they stood. Carrying that across an
::  upgrade would resume a build against code that has moved, which is
::  the one thing +on-save already refuses for the pool. So it never
::  reaches disk: +on-save writes a $state-20 without it, +on-load
::  starts it empty, and the stored version stays %20.
::
::  Nothing is lost by dropping it. An empty hold is a build not yet
::  begun, and the next write to the namespace begins it.
::
+$  state-live
  $:  %20
      =born:nexus
      =peak:nexus
      =silo:nexus
      =subs:nexus
      =pool:nexus
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu take:nexus)
      halt=_|
      =held:nexus
  ==
::  +stored-to-live: what was saved, with no build under way.
::
++  stored-to-live
  |=  old=state-20
  ^-  state-live
  :*  %20
      born.old  peak.old  silo.old  subs.old  pool.old
      code.old  bins.old  vale.old  remo.old
      upki.old  last.old  conns.old  owed.old  halt.old
      ~
  ==
::  +live-to-stored: what to keep, which is everything but the holds.
::
++  live-to-stored
  |=  liv=state-live
  ^-  state-20
  :*  %20
      born.liv  peak.liv  silo.liv  subs.liv  pool.liv
      code.liv  bins.liv  vale.liv  remo.liv
      upki.liv  last.liv  conns.liv  owed.liv  halt.liv
  ==
::  state-15: the tomb pace is gone from the type. Nothing minted one
::  since %9 except a silo repair, so a stored history should hold none;
::  one that does loses that entry, which referenced nothing anyway.
::
+$  state-15
  $:  %15
      =born:nexus
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-16
      =code:nexus
      =bins:nexus
      =vale:nexus
      =remo:nexus
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-16)
  ==
++  state-14-to-15
  |=  old=state-14
  ^-  state-15
  ~>  %slog.[0 leaf+"grubbery: migrating state %14 -> %15"]
  :*  %15
      (born-14-to-born born.old)
      peak.old  silo.old  subs.old  (pool-14-to-pool pool.old)  code.old
      bins.old  vale.old  (remo-14-to-remo remo.old)  upki.old  last.old
      conns.old  (owed-14-to-owed owed.old)
  ==
++  owed-14-to-owed
  |=  q=(qeu otake-14)
  ^-  (qeu otake-16)
  %-  ~(gas to *(qeu otake-16))
  (turn ~(tap to q) |=(t=otake-14 [here.t (take-14-to-take +.t)]))
++  pool-14-to-pool
  |=  p=pool-14
  ^-  pool-16
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-14-to-proc)]
  (~(run by dir.p) pool-14-to-pool)
++  proc-14-to-proc
  |=  p=proc-14
  ^-  proc-16
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load (no tomb)"]
    (takes-14-to-takes next.p)
  (takes-14-to-takes skip.p)
++  takes-14-to-takes
  |=  q=(qeu take-14)
  ^-  (qeu ftake-16)
  (~(gas to *(qeu ftake-16)) (turn ~(tap to q) take-14-to-take))
++  take-14-to-take
  |=  t=take-14
  ^-  ftake-16
  ?~  in.t  [give.t ~]
  [give.t `(pend-14-to-pend u.in.t)]
::  a %born answer carried a tomb flag per entry and a peek could answer
::  %tomb; neither exists. A dead path answers %none.
::
++  pend-14-to-pend
  |=  p=pend-14
  ^-  pend-16
  ?:  ?=(%born -.p)
    :+  %born  wire.p
    ?:  ?=(%| -.res.p)  res.p
    [%& (turn p.res.p |=([=cass:clay tags=(set @t) *] [cass tags]))]
  ?:  ?=(%peek -.p)
    :+  %peek  wire.p
    ?-  -.cite.p
      %tomb  [%none ~]
      %none  [%none ~]
      %miss  [%miss ~]
      %veto  [%veto ~]
      %file  cite.p
      %ball  [%ball wave.cite.p lobe.cite.p deep.cite.p]
    ==
  p
++  born-14-to-born
  |=  b=born-14
  ^-  born:nexus
  :-  ?~  fil.b  ~
      =/  files=(map @ta hist:nexus)
        %-  ~(gas by *(map @ta hist:nexus))
        %+  murn  ~(tap by file.u.fil.b)
        |=  [nom=@ta h=hist-14]
        ^-  (unit [@ta hist:nexus])
        =/  kept=hist:nexus  (hist-14-to-hist h)
        ?:  =(~ kept)  ~
        `[nom kept]
      `[(hist-14-to-hist fold.u.fil.b) files]
  (~(run by dir.b) born-14-to-born)
++  hist-14-to-hist
  |=  h=hist-14
  ^-  hist:nexus
  %+  gas:hon:hist:nexus  *hist:nexus
  %+  murn  (tap:hon-14 h)
  |=  [key=cass:clay val=entry-14]
  ^-  (unit [cass:clay entry:hist:nexus])
  ?-  -.pace.val
    %tomb  ~
    %firm  `[key [[%firm lobe.pace.val] tags.val]]
    %temp  `[key [[%temp lobe.pace.val] tags.val]]
  ==
++  remo-14-to-remo
  |=  r=remo-14
  ^-  remo:nexus
  :_  snaps.r
  %-  ~(run by peeks.r)
  |=  p=peek-14
  ^-  peek:remo:nexus
  :*  ship.p  dest.p  deep.p  blot.p
      ?~  snap.p  ~
      ?-  -.pace.u.snap.p
        %tomb  ~
        %firm  `[cass.u.snap.p [%firm lobe.pace.u.snap.p] refs.u.snap.p]
        %temp  `[cass.u.snap.p [%temp lobe.pace.u.snap.p] refs.u.snap.p]
      ==
      snap-id.p
  ==
+|  %frozen-12
::  %13 makes emptiness unrepresentable: a version always references
::  content. The chain pace -> entry -> hist -> born freezes here, and
::  born is a state field, so every state up to %12 holds the old one.
::
+$  pace-12
  $%  [%firm p=(unit jobe)]
      [%temp p=(unit jobe)]
      [%tomb ~]
  ==
+$  entry-12  [pace=pace-12 tags=(set @t)]
+$  hist-12   ((mop cass:clay entry-12) cor:hist:nexus)
++  hon-12    ((on cass:clay entry-12) cor:hist:nexus)
+$  born-12   (axal [fold=hist-12 file=(map @ta hist-12)])
::  pace is reachable from TWO places, not one: a staged cross-ship peek
::  holds the pace it negotiated, so remo freezes alongside born.
::
+$  snap-12   [=cass:clay pace=pace-12 refs=lobes:nexus]
+$  peek-12
  $:  ship=@p
      dest=lane:tarball
      deep=?
      blot=(unit blot:tarball)
      snap=(unit snap-12)
      snap-id=@uvJ
  ==
+$  peeks-12  (map [rail:tarball wire] peek-12)
+$  remo-12   [peeks=peeks-12 snaps=snaps:remo:nexus]
++  top-12
  |=  h=hist-12
  ^-  (unit cass:clay)
  =/  got=(unit [key=cass:clay val=entry-12])  (ram:hon-12 h)
  ?~(got ~ `key.u.got)
::  state-13: a version cannot say the path held nothing. What exists is
::  $peak's answer -- a peak above born's top is a path that no longer
::  does -- and what it held is born's. The two no longer blur.
::
+$  state-13
  $:  %13
      born=born-14
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-14
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-14
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
  ==
++  state-12-to-13
  |=  old=state-12
  ^-  state-13
  ~>  %slog.[0 leaf+"grubbery: migrating state %12 -> %13"]
  :*  %13
      (born-12-to-born born.old)
      peak.old
      silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  (remo-12-to-remo remo.old)  upki.old  last.old
      conns.old
  ==
::  state-14: the take queue outlives its event. Draining to empty spends
::  one event's loom on a whole cascade; with a budget the leftover takes
::  wait here and a behn wake drains the next batch. Empty means nothing
::  is owed, which is every ship that never hit the budget.
::
::  $take is NOT frozen here, and does not join the freeze chain
::  load -> dart -> pend -> take. +on-save empties `owed` the way
::  +bang-pool neutralizes the pool, so it is always ~ in a saved state
::  and the live type never molds an older shape. Loads still persist in
::  exactly one place.
::
+$  state-14
  $:  %14
      born=born-14
      =peak:nexus
      silo=silo-16
      =subs:nexus
      pool=pool-14
      =code:nexus
      =bins:nexus
      =vale:nexus
      remo=remo-14
      =upki:nexus
      =last:nexus
      conns=(map @ta binding:eyre)
      owed=(qeu otake-14)
  ==
++  state-13-to-14
  |=  old=state-13
  ^-  state-14
  ~>  %slog.[0 leaf+"grubbery: migrating state %13 -> %14"]
  :*  %14
      born.old  peak.old  silo.old  subs.old  pool.old  code.old
      bins.old  vale.old  remo.old  upki.old  last.old  conns.old
      ::  nothing was owed before there was a place to owe it from: a
      ::  cascade either finished inside its event or bailed and rolled
      ::  the whole event back.
      ~
  ==
::  Every null reference goes. A version that referenced nothing was one
::  of two things and neither survives: +init's placeholder, a leftover
::  of the old [%file ~] / [%fold ~] kind sentinel, and the marker a
::  deletion used to append. A rail left with no versions goes with
::  them -- it kept no history, and $peak still holds its number, so a
::  later grub there still numbers above it.
::
::  Nothing is released: these paces name no ject, so they hold no silo
::  refs to drop.
::
::  a staged peek whose negotiated pace referenced nothing cannot be
::  represented, and could not have been read anyway: the snap goes and
::  the peek renegotiates.
::
++  remo-12-to-remo
  |=  r=remo-12
  ^-  remo-14
  :_  snaps.r
  %-  ~(run by peeks.r)
  |=  p=peek-12
  ^-  peek-14
  :*  ship.p
      dest.p
      deep.p
      blot.p
      ?~  snap.p  ~
      ?:  ?=(%tomb -.pace.u.snap.p)
        `[cass.u.snap.p [%tomb ~] refs.u.snap.p]
      ?~  p.pace.u.snap.p  ~
      :-  ~
      :+  cass.u.snap.p
        ?-  -.pace.u.snap.p
          %firm  [%firm u.p.pace.u.snap.p]
          %temp  [%temp u.p.pace.u.snap.p]
        ==
      refs.u.snap.p
      snap-id.p
  ==
::
++  born-12-to-born
  |=  b=born-12
  ^-  born-14
  :-  ?~  fil.b  ~
      =/  files=(map @ta hist-14)
        %-  ~(gas by *(map @ta hist-14))
        %+  murn  ~(tap by file.u.fil.b)
        |=  [nom=@ta h=hist-12]
        ^-  (unit [@ta hist-14])
        =/  kept=hist-14  (hist-12-to-hist h)
        ?:  =(~ kept)  ~
        `[nom kept]
      `[(hist-12-to-hist fold.u.fil.b) files]
  (~(run by dir.b) born-12-to-born)
::
++  hist-12-to-hist
  |=  h=hist-12
  ^-  hist-14
  %+  gas:hon-14  *hist-14
  %+  murn  (tap:hon-12 h)
  |=  [key=cass:clay val=entry-12]
  ^-  (unit [cass:clay entry-14])
  ?:  ?=(%tomb -.pace.val)  `[key [[%tomb ~] tags.val]]
  ?~  p.pace.val  ~
  :+  ~  key
  :_  tags.val
  ?-  -.pace.val
    %firm  [%firm u.p.pace.val]
    %temp  [%temp u.p.pace.val]
  ==
::
+|  %pool-0-to-1
::
++  pool-0-to-1
  |=  p=pool-0
  ^-  pool-1
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-0-to-1)]
  (~(run by dir.p) pool-0-to-1)
::
++  proc-0-to-1
  |=  p=proc-0
  ^-  proc-1
  :+  ?:  ?=(%| -.process.p)  process.p
      ::  cannot happen: bang-pool replaces every live process with a
      ::  %| tang before save. Defensive: never resume an old gate.
      |+~[leaf+"migrated: process rebuilt on load"]
    (takes-0-to-1 next.p)
  (takes-0-to-1 skip.p)
::
++  takes-0-to-1
  |=  q=(qeu take-0)
  ^-  (qeu take-1)
  %-  ~(gas to *(qeu take-1))
  (turn ~(tap to q) take-0-to-1)
::
++  take-0-to-1
  |=  t=take-0
  ^-  take-1
  :-  give.t
  ?~  in.t  ~
  `(pend-0-to-1 u.in.t)
::
++  pend-0-to-1
  |=  p=pend-0
  ^-  pend-1
  ?.  ?=(%veto -.p)  p
  [%veto (dart-0-to-1 dart.p)]
::
++  dart-0-to-1
  |=  d=dart-0
  ^-  dart-1
  ?.  ?=(%node -.d)  d
  [%node wire.d road.d (load-0-to-1 load.d)]
::
++  load-0-to-1
  |=  l=load-0
  ^-  load-1
  ?.  ?=(%make -.l)  l
  [%make force.l %.n make.l]
::
+|  %pool-1-to-3
::
++  pool-1-to-pool
  |=  p=pool-1
  ^-  pool-3
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-1-to-3)]
  (~(run by dir.p) pool-1-to-pool)
::
++  proc-1-to-3
  |=  p=proc-1
  ^-  proc-3
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load"]
    (takes-1-to-3 next.p)
  (takes-1-to-3 skip.p)
::
++  takes-1-to-3
  |=  q=(qeu take-1)
  ^-  (qeu take-3)
  %-  ~(gas to *(qeu take-3))
  (turn ~(tap to q) take-1-to-3)
::
++  take-1-to-3
  |=  t=take-1
  ^-  take-3
  :-  give.t
  ?~  in.t  ~
  `(pend-1-to-3 u.in.t)
::
++  pend-1-to-3
  |=  p=pend-1
  ^-  pend-3
  ?.  ?=(%veto -.p)  p
  [%veto (dart-1-to-3 dart.p)]
::
++  dart-1-to-3
  |=  d=dart-1
  ^-  dart-3
  ?.  ?=(%node -.d)  d
  [%node wire.d road.d (load-1-to-3 load.d)]
::
++  load-1-to-3
  |=  l=load-1
  ^-  load-3
  ?.  ?=(%tag -.l)  l
  [%tags case.l tags.l]
::
+|  %pool-3-to-10
::  Drops what no longer exists: a queued %font take, and a vetoed dart
::  whose load was %font. Everything else passes through. The result is
::  the %10 pool: states %4 through %10 share that shape.
::
++  pool-3-to-pool
  |=  p=pool-3
  ^-  pool-10
  :-  ?~  fil.p  ~
      `[bang.u.fil.p (~(run by proc.u.fil.p) proc-3-to-proc)]
  (~(run by dir.p) pool-3-to-pool)
::
++  proc-3-to-proc
  |=  p=proc-3
  ^-  proc-10
  :+  ?:  ?=(%| -.process.p)  process.p
      |+~[leaf+"migrated: process rebuilt on load"]
    (takes-3-to-takes next.p)
  (takes-3-to-takes skip.p)
::
++  takes-3-to-takes
  |=  q=(qeu take-3)
  ^-  (qeu take-10)
  %-  ~(gas to *(qeu take-10))
  (murn ~(tap to q) take-3-to-take)
::
++  take-3-to-take
  |=  t=take-3
  ^-  (unit take-10)
  ?~  in.t  `[give.t ~]
  =/  p=(unit pend-10)  (pend-3-to-pend u.in.t)
  ?~  p  ~
  `[give.t p]
::
++  pend-3-to-pend
  |=  p=pend-3
  ^-  (unit pend-10)
  ?:  ?=(%font -.p)  ~
  ?.  ?=(%veto -.p)  `p
  ?:  ?=([%node * * %font ~] dart.p)  ~
  `[%veto (dart-3-to-dart dart.p)]
::
++  dart-3-to-dart
  |=  d=dart-3
  ^-  dart-11
  ?.  ?=(%node -.d)  d
  ?<  ?=(%font -.load.d)
  [%node wire.d road.d load.d]
::
+|  %code-2-to-4
::  Per lode: the sentinel pair becomes the subject node's key under
::  sut-rail:nexus; every other key keeps its (single) hash; every
::  file's deps gain the subject; the subject node has no deps. refs
::  are unchanged. The old ckeys were computed with the subject hash
::  folded in explicitly rather than via dep-keys, so they will not
::  match new keys on the next build — one full recompile per
::  namespace, then steady state. Correct and loud.
::
++  code-2-to-4
  |=  c=code-2
  ^-  code-4
  %-  ~(run by c)
  |=  l=lode-2
  ^-  lode-4
  =/  sut-key=(unit @uv)
    =/  pair  (~(get by keys.l) sut-rail-2)
    ?~(pair ~ `in.u.pair)
  =/  =keys:nexus
    %-  ~(gas by *keys:nexus)
    %+  murn  ~(tap by keys.l)
    |=  [r=rail:tarball in=@uv out=@uv]
    ?:  =(sut-rail-2 r)  ~
    `[r in]
  =?  keys  ?=(^ sut-key)  (~(put by keys) sut-rail:nexus u.sut-key)
  =/  =deps:nexus
    %+  ~(put by (~(run by deps.l) |=(s=(set rail:tarball) (~(put in s) sut-rail:nexus))))
      sut-rail:nexus
    ~
  [keys deps refs.l]
::
+|  %code-4-to-live
::  Drop refs. keys already maps every artifact's source rail to its
::  key; the stem-keyed axal was the same information.
::
++  code-4-to-code
  |=  c=code-4
  ^-  code:nexus
  (~(run by c) |=(l=lode-4 `lode:nexus`[keys.l deps.l]))
--
