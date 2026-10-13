/-  spider, push, grub
::  TODO: root is compiled into the kernel at build time. When lib/root.hoon
::  changes on disk, we should reload the root nexus at / so the new on-load
::  takes effect without a full kernel upgrade.
/+  nexus, tarball, build, marks,
    loader, fiberio, migrations, root,
    default-agent, dbug,
    server, http-utils, html-utils, json-utils,
    multipart, web-push,
    cram, pretty-file, zlib, bytestream,
    wasm-lia
::  the date formatter the listing uses. Imported by path with a face
::  of its own: `/+ iso-8601` does not bind one here.
/=  iso  /lib/iso-8601
::  These marks and tests are imported only so they compile when the
::  agent builds. A broken mark or test then fails the commit. The
::  m- and t- faces are never referenced.
::
/=  m-  /mar/hoon
/=  m-  /mar/tang
/=  m-  /mar/mime
/=  m-  /mar/kelvin
/=  m-  /mar/noun
/=  m-  /mar/sig
/=  m-  /mar/subs
/=  m-  /mar/kids
/=  m-  /mar/tree
/=  m-  /mar/born
/=  m-  /mar/peak
/=  m-  /mar/bill
/=  m-  /mar/grubbery-intake
/=  m-  /mar/grubbery-load
/=  m-  /mar/grubbery-transfer
/=  m-  /mar/handle-http-request
/=  m-  /mar/handle-http-cancel
/=  m-  /mar/http-request
/=  m-  /mar/eyre/bindings
/=  m-  /mar/dill-blit
/=  m-  /mar/dill-told
/=  m-  /mar/timer-wake
/=  m-  /mar/jael-private-keys
/=  m-  /mar/jael-public-keys-result
/=  m-  /mar/docket-0
/=  m-  /mar/html
/=  m-  /mar/manx
/=  m-  /mar/css
/=  m-  /mar/js
/=  m-  /mar/json
/=  m-  /mar/md
/=  m-  /mar/txt
/=  m-  /mar/png
/=  m-  /mar/ico
/=  m-  /mar/svg
/=  m-  /mar/ud
/=  m-  /mar/wasm
/=  t-  /tests/nexus
/=  t-  /tests/tarball
/=  t-  /tests/build
/=  t-  /tests/loader
|%
+$  versioned-state
  $%  state-20:migrations
      state-19:migrations
      state-18:migrations
      state-17:migrations
      state-16:migrations
      state-15:migrations
      state-14:migrations
      state-13:migrations
      state-12:migrations
      state-11:migrations
      state-10:migrations
      state-9:migrations
      state-8:migrations
      state-7:migrations
      state-6:migrations
      state-5:migrations
      state-4:migrations
      state-3:migrations
      state-2:migrations
      state-1:migrations
      state-0:migrations
  ==
+$  card  card:agent:gall
::  kel: the idea of kelvin-versioning the grubbery runtime itself.
::  Start from a large number and burn many kelvins at once as the
::  space of allowable changes shrinks toward a frozen runtime.
::  Nothing consumes this yet.
::
++  kel  21.000.000
::  +dbg: the routine traces print only when this is yes. On
::  unconditionally they were a few lines per sync tick, per commit, per
::  request, and in production they bury the warnings. ~? costs nothing
::  when it is |; flip to & and recompile to see them again. Debug output
::  carries NO marker, so >, >> and >>> each keep one meaning: notice,
::  warning, error.
::
++  dbg  ^-(? |)
::  +mem: the loom gauge. Flip to & and recompile to make +gage print
::  vere's memory report at each instrumented step -- INSIDE the event,
::  which is the only place it helps: an install is one event, so |mass
::  (a card to vere) cannot be delivered until it is over, and a boot
::  that bails %meme is never over.
::
::  Off by default. Each probe is several lines of output.
::
++  mem  ^-(? |)
::  +tak: the take queue's own traces -- what +abet suspended, resumed
::  and owed. Flip to & and recompile to watch a cascade get cut into
::  events. Separate from +dbg because it is loud in a different way:
::  +dbg follows the build, this follows the drain.
::
++  tak  ^-(? |)
::  +take-budget: how many takes one event drains before it stops and
::  resumes in the next. A deep cascade -- a take that queues takes that
::  queue takes -- spends one event's loom with nothing reclaimed until
::  it returns, and a long enough chain exhausts the loom and bails
::  %meme. Stopping hands the rest to a fresh event with a fresh loom.
::
::  The floor is 1: a budget of one take per event is the slowest legal
::  setting, not a way to switch the budget off. +abet clamps, so a 0
::  here still drains one take at a time rather than draining forever.
::
::  Handling ONE take is atomic, so this is the finest cut available --
::  a single take too big for the loom is not helped by any budget.
::
++  take-budget  ^-(@ud 50)
::  +build-budget: how much source, in bytes, a live build compiles in one
::  event before it holds the rest for the next (see +build-code-with).
::  Compiling runs near 20 us a byte, so this is about two seconds; a
::  single bigger file still compiles whole, in an event of its own.
::
++  build-budget  ^-(@ud 100.000)
::  +tally-cap: how many takes /grubbery/api/queue will group by grub
::  before answering with counts alone. The grouping is a roll into a map
::  and a sort, both of which run inside the request's event.
::
++  tally-cap  ^-(@ud 10.000)
::  +take-pause: how long to wait before the next batch. Not a throttle:
::  the wait is how you get another event at all. Keep it small.
::
++  take-pause  ^-(@dr (div ~s1 1.000))
::  +took: time a computation on the console, but only under +dbg. A bare
::  %bout hint prints on every event, whatever priority it is given.
::
++  took
  |*  [lab=@tas tap=(trap)]
  ?.  dbg  $:tap
  ~>(%bout.[1 lab] $:tap)
::  +gage: print the loom's state on the way INTO a computation, under
::  +mem. The %meme hint is read before the formula runs (hint_fore), so
::  a label reads as "entering lab" -- the free space it reports is what
::  lab had to work with. Bracket a step with two gages to see its cost.
::
++  gage
  |*  [lab=@tas tap=(trap)]
  ?.  mem  $:tap
  ~>(%meme.[1 leaf+(trip lab)] $:tap)
:: The subject all code gets compiled against (/nex, /mar or /lib)
::
++  sut
  :: TODO: Need to determine how much actually needs to be in here...
  ::
  %+  slop
    !>  :*  tarball=tarball
            nexus=nexus
            marks=marks
            build=build
            loader=loader
            server=server
            multipart=multipart
            http-utils=http-utils
            html-utils=html-utils
            json-utils=json-utils
            pretty-file=pretty-file
            bytestream=bytestream
            zlib=zlib
            io=fiberio
            cram=cram
            wasm=wasm-lia
        ==
  !>(..zuse)
--
::
::  The build subject's hash, pinned once when gall constructs the
::  agent core. A leg, not an arm: an arm would rehash on every
::  reference, and it only changes with the agent itself.
::
=/  sut-hash=@uv  (sham q:sut)
=|  state-live:migrations
=*  state  -
::
=<
%-  agent:dbug
^-  agent:gall
|_  =bowl:gall
+*  this  .
    def   ~(. (default-agent this %.n) bowl)
    hc    ~(. +> bowl)
::
++  on-fail   on-fail:def
::
++  on-save
  ^-  vase
  ::  crash live processes so they rebuild in +on-load
  ::  without carrying continuations across the upgrade
  ::
  =.  pool  (bang-pool:hc pool %.y)
  ::  parked takes DO cross an upgrade. The dart path is vase-free by
  ::  construction -- $pend carries a $bask, blot plus NOUN, where
  ::  content carries a $sang, blot plus vase -- so `owed` molds like
  ::  any other state and load -> dart -> pend -> take are in the
  ::  migration chain at the ordinary price.
  ::
  ::  Emptying it would truncate a cascade the take budget had split
  ::  across events, and nack nobody: the caller would never hear.
  ::
  ::  A held build does NOT cross an upgrade: its chunks were compiled
  ::  by the compiler and the source as they were. +live-to-stored
  ::  drops them, for the same reason the pool is banged above.
  !>((live-to-stored:migrations state))
::
++  on-load
  |=  old-state=vase
  ^-  (quip card _this)
  =/  old  !<(versioned-state old-state)
  ?:  ?=(%20 -.old)
    =.  state  (stored-to-live:migrations old)
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %19 -> %20: a veto carries the wire it refused, not the dart it
  ::  refused. The asker knows what it sent on that wire; the dart was
  ::  only ever stringified. No dart reaches disk after this.
  ?:  ?=(%19 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations old))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %18 -> %19: a dart loses its tag, and %here and %kept stop being
  ::  kinds of one — a grub asks /sys/grub where it stands and what it
  ::  follows. A veto of either is dropped, from the pool and from owed.
  ?:  ?=(%18 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations old)))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %17 -> %18: a queued %news gains the read it reports, so the content
  ::  a watcher was told about is pinned until it reads. One queued before
  ::  keeps the versions alone.
  ?:  ?=(%17 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations old))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %16 -> %17: ckey and namespace leave the ject; every stored ject is
  ::  rewritten to the new shape in place.
  ?:  ?=(%16 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations old)))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %15 -> %17: the kernel gained a halt flag, and parked takes stopped
  ::  being discarded at save -- see +on-save.
  ?:  ?=(%15 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations old))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %14 -> %15: no tomb pace; a dropped version is absent.
  ?:  ?=(%14 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations old)))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %13 -> %14: the take queue gets a place to wait between events.
  ?:  ?=(%13 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations (state-13-to-14:migrations old))))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %12 -> %13: a version always references content. Every null
  ::  reference goes, and a rail left with no versions goes with them --
  ::  peak still holds its number.
  ?:  ?=(%12 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations (state-13-to-14:migrations (state-12-to-13:migrations old)))))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %11 -> %12: the %firm load carries the labels to set on the
  ::  version it promotes. A queued %firm carried none, so it gets none.
  ?:  ?=(%11 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations (state-13-to-14:migrations (state-12-to-13:migrations (state-11-to-12:migrations old))))))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %10 -> %11: a %file cite carries the grub's position. A queued
  ::  peek is given its reader's, where its mark resolved from before.
  ?:  ?=(%10 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations (state-13-to-14:migrations (state-12-to-13:migrations (state-11-to-12:migrations (state-10-to-11:migrations old)))))))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  %9 -> %10: view gained a bang. No stored view changes (pend is cold),
  ::  but a suspended process is typed by it, so +proc-9-to-proc-10 replaces
  ::  live continuations with a crash tang and the reload rebuilds them.
  ?:  ?=(%9 -.old)
    =.  state  (stored-to-live:migrations (state-19-to-20:migrations (state-18-to-19:migrations (state-17-to-18:migrations (state-16-to-17:migrations (state-15-to-16:migrations (state-14-to-15:migrations (state-13-to-14:migrations (state-12-to-13:migrations (state-11-to-12:migrations (state-10-to-11:migrations (state-9-to-10:migrations old))))))))))))
    =^  start-cards  state
      abet:cold-start:hc
    [start-cards this]
  ::  below %9: funnel up to a %7 value (the skip-queue correction,
  ::  +fsr-pool #80, where %6 is crossed; conns into agent state and the
  ::  born sweep at %7), then %8 (peak, born's shadow), then %9 (the
  ::  dead-entry sweep and peak seeded from born).
  =/  as-8=state-8:migrations
    ?:  ?=(%8 -.old)  old
    =/  as-7=state-7:migrations
      ?:  ?=(%7 -.old)  old
      =/  as-6=state-6:migrations
        ?:  ?=(%6 -.old)  old
        =/  to-4=(unit state-4:migrations)
          ?-  -.old
            %0  `(state-3-to-4:migrations (state-2-to-3:migrations (state-1-to-2:migrations (state-0-to-1:migrations old))))
            %1  `(state-3-to-4:migrations (state-2-to-3:migrations (state-1-to-2:migrations old)))
            %2  `(state-3-to-4:migrations (state-2-to-3:migrations old))
            %3  `(state-3-to-4:migrations old)
            %4  `old
            %5  ~
          ==
        =/  as-5=state-5:migrations
          ?~  to-4  ?>(?=(%5 -.old) old)
          (state-4-to-5:migrations u.to-4)
        =/  six=state-6:migrations
          (state-5-to-6:migrations as-5)
        =/  fsr=[pool-10:migrations silo-16:migrations]  (fsr-pool:hc pool.six silo.six)
        six(pool -.fsr, silo +.fsr)
      (state-6-to-7:migrations as-6)
    (state-7-to-8:migrations as-7)
  =.  state
    %-  stored-to-live:migrations
    %-  state-19-to-20:migrations
    %-  state-18-to-19:migrations
    %-  state-17-to-18:migrations
    %-  state-16-to-17:migrations
    %-  state-15-to-16:migrations
    %-  state-14-to-15:migrations
    %-  state-13-to-14:migrations
    %-  state-12-to-13:migrations
    %-  state-11-to-12:migrations
    (state-10-to-11:migrations (state-9-to-10:migrations (state-8-to-9:migrations as-8)))
  =^  start-cards  state
    abet:cold-start:hc
  [start-cards this]
::
++  on-init
  ^-  (quip card _this)
  ::  genesis-bole: the tree grubbery is born with
  ::    the root nexus and an empty /code namespace to fill in
  ::
  =/  genesis-bole=bole:tarball
    :: / with neck /root
    ::
    :*  fil=`[neck=`[/ %root] weir=~ gain=%.n contents=~]
        ^=  dir
        %+  ~(put by *(map @ta bole:tarball))
          %code
        :: /code with neck /code
        ::
        :*  fil=`[neck=`[/ %code] weir=~ gain=%.n contents=~]
            dir=~
        ==
    ==
  ::  install the seed tree, then boot it — /code's empty stub must exist
  ::  before cold-start's sync-gub fills it, or the seed stomps it after.
  =^  lbc-cards  state  abet:(load-ball-changes:hc / genesis-bole %.n)
  =^  cs-cards   state  abet:cold-start:hc
  :_(this (weld lbc-cards cs-cards))
::
++  on-poke
  |=  [=mark =vase]
  ^-  (quip card _this)
  ?+    mark  (on-poke:def mark vase)
    :: handling eyre requests to grubs
    ::
      %handle-http-request
    ::  profiling, under +dbg: which request, and how long its whole
    ::  event took. Every request pays ~110ms in this path as of 2026-09.
    =/  req=[@ta inbound-request:eyre]  !<([@ta inbound-request:eyre] vase)
    ~?  dbg  [%http method.request.+.req url.request.+.req]
    =^  cards  state
      (took %http-request |.(abet:(route-http:hc req)))
    [cards this]
    ::  a frame from a websocket we opened (groundwire eyre pokes these)
    ::
      %websocket-client-message
    ::  eyre and iris are local, so a frame only ever comes from our ship
    ?>  =(src our):bowl
    ::  profiling, under +dbg: how long one inbound frame's event took
    =^  cards  state
      (took %ws-frame |.(abet:(handle-ws-frame:hc !<([wid=@ud ws-message:nexus] vase))))
    [cards this]
    ::  remote operation from another ship, over its ship.sig dart
    ::  a "load" is a payload. it's a request a grub can make with
    ::  respect to a place in the namespace. (poke, make, peek, etc)
    ::
      %grubbery-load
    =^  cards  state
      abet:(take-remote-load:hc !<(load:remo:nexus vase))
    [cards this]
    ::  runtime-to-runtime content-addressed negotiation
    ::  cross-ship peek logic
    ::
      %grubbery-transfer
    =^  cards  state
      abet:(take-remote-transfer:hc !<(transfer:remo:nexus vase))
    [cards this]
    :: cross-ship subscription updates
    ::
      %grubbery-intake
    =^  cards  state
      abet:(process-intake:hc src.bowl !<(intake:remo:nexus vase))
    [cards this]
    ::  Scry for dill sessions, sync subscriptions and grubs
    ::  dill sessions have no push signal; only available via scry,
    ::  so you have to stay up to date manually
    ::
      %grub-cmd
    ::  the thin agent-facing surface (sur/grub): plain-typed requests
    ::  from gall agents, local or remote; outcomes go out as
    ::  %grub-fact on the caller's /client/[id] subscription
    =^  cards  state
      abet:(handle-grub-cmd:hc src.bowl !<(cmd:grub vase))
    [cards this]
    ::
      %refresh-sessions
    ?>  =(src our):bowl
    =^  cards  state
      abet:sync-dill:hc
    [cards this]
      ::
      %set-upki
    ::  Set the rail whose file backs jael PKI subscriptions.
    ::  Jael subscribes on / and /(scot %p ship); grubbery gives
    ::  %azimuth-udiffs facts when the file at this rail changes.
    ::  (must be blot /urb-udiffs)
    ::
    ?>  =(src our):bowl
    :_  this(upki [~ !<(rail:tarball vase)])
    [%pass /jael-listen %arvo %j %listen ~ [%| %grubbery]]~
    ::  Subscribe to a gall agent, materialize at /sys/gall/
    ::
      %gall-watch
    ?>  =(src our):bowl
    =+  !<([=ship agent=dude:gall =path] vase)
    =^  cards  state
      abet:(gall-sub:hc ship agent path)
    [cards this]
    ::  Unsubscribe from a materialized gall subscription
    ::
      %gall-leave
    ?>  =(src our):bowl
    =+  !<([=ship agent=dude:gall =path] vase)
    =^  cards  state
      abet:(gall-unsub:hc ship agent path)
    [cards this]
    :: easy-to-reach-from-dojo utilities
    ::
      %noun
    =/  cmd  ;;(@tas q.vase)
    ?>  =(src.bowl our.bowl)
    ?+  cmd  ~|(%unknown-noun-poke !!)
      :: Force a reload of the root nexus (reboot the whole namespace)
      ::
        %reload
      ~?  dbg  %grubbery-reload
      =^  cards  state
        abet:cold-start:hc
      [cards this]
      ::
        %revalidate
      ~?  dbg  %grubbery-revalidate
      =^  cards  state
        abet:revalidate-all:hc
      [cards this]
      :: Tomb every audit-damaged version in place (see +repair-silo).
      :: Explicitly triggered only — corruption stays loud until a
      :: human asks for the cleanup.
      ::
        %silo-repair
      ~?  dbg  %grubbery-silo-repair
      =^  cards  state
        abet:repair-silo:hc
      [cards this]
      ::  Emergency hatch: clear the /apps weir directly at agent level.
      ::  A weir on /apps locks every tool that could remove it (including
      ::  the sand dart path if anything re-establishes it at boot) — this
      ::  bypasses darts, gates, and state replay entirely.
      ::
        %open-apps
      ~?  dbg  %grubbery-open-apps
      =^  cards  state
        abet:(set-weir:hc /apps ~)
      [cards this]
      ::  Make grubbery the ship's home page: take eyre's / from whoever
      ::  holds it (%docket, on a ship with Landscape) for the shell,
      ::  which sends / to its launcher. A poke and not a default, so a
      ::  ship that keeps Landscape as its home page keeps it.
      ::
        %bind-root
      =^  cards  state
        abet:bind-root:hc
      [cards this]
      ::  Undo %bind-root: give / back to %docket if it runs.
      ::
        %free-root
      =^  cards  state
        abet:free-root:hc
      [cards this]
      ::
      ::  Read the /apps weir from BOTH sources of truth. get-weir-for
      ::  reads the materialized ball; peek-weir reads the born/silo tree
      ::  entry (what +allowed actually gates on). If they disagree,
      ::  set-weir's are-we-already-there short-circuit no-ops against
      ::  the wrong one and sands silently do nothing.
      ::
        %show-apps-weir
      ~?  dbg  [%apps-weir-ball (get-weir-for:hc /apps)]
      ~?  dbg  [%apps-weir-born (peek-weir:hc /apps)]
      [~ this]
      ::
        %show-code-map
      ~?  dbg  [%code-namespaces ~(tap in ~(key by code))]
      [~ this]
      ::
        %show-code-refs
      =/  ns-list=(list path)  ~(tap in ~(key by code))
      |-
      ?~  ns-list  [~ this]
      =/  =lode:nexus  (~(got by code) i.ns-list)
      ~?  dbg  [%code-ns i.ns-list keys=~(tap in ~(key by keys.lode))]
      $(ns-list t.ns-list)
      ::
        %show-bins
      ~?  dbg  [%bins-count ~(wyt by bins)]
      =/  entries=(list [@uv @ud ?(%vase %tang %mime)])
        %+  turn  ~(tap by bins)
        |=  [k=@uv refs=@ud =built:nexus]
        [k refs -.built]
      ~?  dbg  [%bins-summary (scag 50 entries)]
      [~ this]
    ==
  ==
::
++  on-watch
  |=  =path
  ^-  (quip card _this)
  ?+    path  (on-watch:def path)
      [%http-response *]
    ::  not limited to our ship: eyre watches as the request's identity,
    ::  which for a request with no session is a guest's
    [~ this]
      ::  iris subscribing to pull outbound frames: this IS the accept
      ::  signal for a websocket we opened (the %accept sign is not
      ::  relied on); the wid's url comes from iris's own table
      [%websocket-client @ ~]
    ?>  =(src our):bowl
    =^  cards  state  abet:(handle-ws-watch:hc (slav %ud i.t.path))
    [cards this]
      ::  agent-facing response channel: subscribe before poking
      ::  %grub-cmd requests tagged with the same id
      [%client @ ~]
    ?<  ~|(%client-chan-taken (client-chan-other:hc i.t.path src.bowl))
    [~ this]
      ::  Jael subscribes on / for all udiffs
      ::
      ~
    ?:  =(~ upki)  (on-watch:def path)
    =^  cards  state  abet:(serve-jael:hc ~)
    [cards this]
      ::  Jael subscribes on /(scot %p ship) for per-ship udiffs
      ::
      [@ ~]
    ?:  =(~ upki)  (on-watch:def path)
    =^  cards  state  abet:(serve-jael:hc path)
    [cards this]
  ==
::
++  on-leave
  |=  =path
  ^-  (quip card _this)
  ?+    path  (on-leave:def path)
      [%http-response @ ~]
    =^  cards  state  abet:(cancel-http:hc i.t.path)
    [cards this]
      ::  iris left the frame path: the socket is gone
      [%websocket-client @ ~]
    =^  cards  state  abet:(handle-ws-gone:hc (slav %ud i.t.path))
    [cards this]
      ::  a client channel died: drop the keeps it registered, so no
      ::  subscription outlives its subscriber
      [%client @ ~]
    =^  cards  state  abet:(drop-client-keeps:hc src.bowl i.t.path)
    [cards this]
  ==
::
++  on-peek
  |=  =path
  ^-  (unit (unit cage))
  ?+    path  (on-peek:def path)
      [%x %peek %file *]
    ::  Single file's sage, converted to cage for scry
    =/  here=^path  t.t.t.path
    ?~  here  ~
    =/  dir=^path  (snip `^path`here)
    =/  name=@ta  (rear here)
    =/  content=(unit sang:tarball)  (peek-grub-now dir name)
    ?~  content
      [~ ~]
    ``[name.p.u.content (need-vase:tarball u.content)]
    ::
      [%x %peek %kids *]
    ::  File names at path
    ``kids+!>((lis-born t.t.t.path))
    ::
      [%x %peek %subd *]
    ::  Subdirectory names at path
    ``kids+!>((lss-born t.t.t.path))
    ::
      [%x %peek %tree *]
    ::  Tree structure with marks, no content
    =/  sub=ball:tarball  (peek-ball-now t.t.t.path)
    ``tree+!>((ball-to-tree:tarball sub))
    ::
    ::
      [%x %peek %born *]
    ::  Born (version tracking) subtree
    ``born+!>((~(dip of born) t.t.t.path))
    ::
      [%x %peek %peak *]
    ::  Peak: the high-water cass of every rail ever written here. Read
    ::  WITH born: a peak standing above born's top is a path that no
    ::  longer exists, and its date is when it stopped.
    ``peak+!>((~(dip of peak) t.t.t.path))
    ::
      [%x %peek %silo %lobe @ ~]
    ::  Look up noun in silo by lobe hash
    =/  =nobe:nexus  (slav %uv i.t.t.t.t.path)
    =/  got=(unit noun)  (~(get si:nexus silo) nobe)
    ?~  got  [~ ~]
    ``noun+!>(u.got)
    ::
      [%x %peek %subs ~]
    ::  Internal subscriptions
    ``subs+!>(subs)
    ::
      [%x %peek %audit ~]
    ::  Silo audit: every referenced-but-absent lobe, rendered as
    ::  text lines (see +audit-silo / +audit-render)
    =/  hits  audit-silo:hc
    ~?  dbg  [%audit-hits (lent hits)]
    ``txt+!>(`wain`(audit-render:hc hits))
  ==
::
++  on-agent
  |=  [=wire =sign:agent:gall]
  ^-  (quip card _this)
  ?+    wire
    ~&  >>>  "on-agent: unhandled wire {<wire>}"
    [~ this]
      ::  ames / remote-scry ack wires. success acks are ignored — the real
      ::  response arrives as a separate poke.
      ::  TODO: on a nack, clean up the staged peek/sub and notify the grub;
      ::        right now error acks leave state dangling.
      ::
      [?(%peek %want %keep %drop %wave %pack) *]
    [~ this]
    ::
      ::  a %poke load we forwarded for a fiber: success acks are
      ::  ignored — the consumption result arrives separately as a
      ::  %pack transfer. A nack means their gate refused the load
      ::  (veto or crash at admission); report that as the %pack.
      ::
      [%grub-poke *]
    ?>  ?=(%poke-ack -.sign)
    ?~  p.sign  [~ this]
    =^  cards  state
      abet:(take-grub-poke-nack:hc wire u.p.sign)
    [cards this]
    ::
      [%gall-sub *]
    =^  cards  state
      abet:(take-gall-sub:hc t.wire sign)
    [cards this]
    ::
      [%gall-poke *]
    ?>  ?=(%poke-ack -.sign)
    =^  cards  state
      abet:(take-gall-poke:hc t.wire sign)
    [cards this]
  ==
::
++  on-arvo
  |=  [=wire sign=sign-arvo]
  ^-  (quip card _this)
  ?+    wire
    ~&  >>>  "on-arvo: unhandled wire {<wire>}"
    [~ this]
    ::
      [%dill %logs ~]
    ?>  ?=([%dill %logs *] sign)
    =^  cards  state
      abet:(save-file:hc [/sys/dill %'logs.dill-told'] [[/ %dill-told] told.sign])
    [cards this]
    ::
      [%dill %session @ ~]
    ?>  ?=([%dill %blit *] sign)
    =/  ses=@tas  i.t.t.wire
    =^  cards  state
      abet:(save-file:hc [/sys/dill/sessions ses] [[/ %dill-blit] p.sign])
    [cards this]
    ::
      [%lick *]
    ?>  ?=([%lick %soak *] sign)
    =^  cards  state
      abet:(take-lick-soak:hc name.sign mark.sign noun.sign)
    [cards this]
    ::
      [%clay-desk @ ~]
    ?>  ?=([%clay %writ *] sign)
    =/  dek=desk  (slav %tas i.t.wire)
    =^  cards  state
      abet:(on-clay-writ:hc dek +>.sign)
    [cards this]
    ::
      [%clay-build @ @ *]
    ?>  ?=([%clay %writ *] sign)
    =^  cards  state
      abet:(take-clay-build:hc t.wire +>.sign)
    [cards this]
    ::
      [%jael %public ~]
    ?>  ?=([%jael %public-keys *] sign)
    =^  cards  state
      abet:(on-jael-public:hc public-keys-result.sign)
    [cards this]
    ::
      [%jael %private ~]
    ?>  ?=([%jael %private-keys *] sign)
    =^  cards  state
      abet:(save-file:hc [/sys/jael %'private-keys.jael-private-keys'] [[/ %jael-private-keys] [life.sign vein.sign]])
    [cards this]
    ::
      [%behn %snap-pin @ @ ~]
    ?>  ?=([%behn %wake *] sign)
    =^  cards  state
      abet:(expire-snap:hc t.t.wire error.sign)
    [cards this]
    ::
      [%behn %drain ~]
    ?>  ?=([%behn %wake *] sign)
    ::  resume a cascade the budget cut short (see +abet). The wake only
    ::  moves `owed` back into the live queue; +abet drains it, and parks
    ::  whatever is still left for the next wake.
    ::
    ::  Halted there is nothing to resume into: +abet would gas the whole
    ::  queue straight back, which at a large `owed` is a full round trip
    ::  of it for no progress.
    =^  cards  state
      ?:  halt  abet:hc
      abet:resume-owed:hc
    [cards this]
    ::
      [%behn %build ~]
    ?>  ?=([%behn %wake *] sign)
    ::  the next chunk of a build too big for one event
    =^  cards  state
      abet:build-held:hc
    [cards this]
    ::
      [%behn %timer @ *]
    ?>  ?=([%behn %wake *] sign)
    ::  profiling, under +dbg: how long this wake's whole event took
    =^  cards  state
      (took %timer-wake |.(abet:(handle-timer-wake:hc t.t.wire error.sign)))
    [cards this]
    ::
      [%iris %request @ *]
    ?>  ?=([%iris %http-response *] sign)
    =^  cards  state
      abet:(handle-iris-response:hc t.t.wire client-response.sign)
    [cards this]
    ::
      [%ws %connect @ *]
    ::  [%iris %websocket-response wid event] on a groundwire runtime.
    ::  Matched as a noun: a stock lull has no such gift, and this must
    ::  build there too. The event is cast to grubbery's own copy.
    =/  raw=*  sign
    ?.  ?=([%iris %websocket-response @ *] raw)  [~ this]
    =/  wid=@ud  ;;(@ud +>-.raw)
    =/  event=ws-event:nexus  ;;(ws-event:nexus +>+.raw)
    =^  cards  state
      abet:(handle-ws-sign:hc t.t.wire event wid)
    [cards this]
    ::
      [%keen @ @ *]
    ::  The kernel answers a %keen with an %ames %sage gift, delivered
    ::  verbatim. sage = [spar dat=$@(~ (cask))]: the page bound at
    ::  the path, or ~ for nothing bound (a negative answer is still a
    ::  %sage). Other ames signs can ride this wire, an ack most of
    ::  all; anything that is not the %sage answer is ignored.
    ::
    ::  dat is the PUBLISHER's binding, fully attacker-controlled. ames
    ::  verifies the signature, not the shape: a hostile publisher can
    ::  bind a cell where the page's mark (an atom) belongs. A plain cast
    ::  passes that through, and the cell mark then crashes the
    ::  %keen-response vale downstream, which +validate-noun's mule turns
    ::  into a [%fail] that RESTARTS the reading fiber on every answer.
    ::  Clam to page inside a mule instead: a well-formed binding (mark
    ::  atom, body any noun, including a cell body) passes, and anything
    ::  malformed reads as ~ (nothing bound), a clean miss the reader
    ::  already handles. Same guard +keen:io keeps on the fiber side.
    ?.  ?=([%ames %sage *] sign)  [~ this]
    =*  sg  sage.sign
    =/  pag=(unit page)  (mole |.(;;(page `*`q.sg)))
    =^  cards  state
      abet:(take-keen-sage:hc t.wire ship.p.sg pag)
    [cards this]
    ::
      [%push %send @ *]
    ?>  ?=([%iris %http-response *] sign)
    =^  cards  state
      abet:(handle-push-response:hc t.t.wire client-response.sign)
    [cards this]
    ::
      ?([%eyre ~] [%eyre-bind ~] [%eyre-api ~] [%eyre-push ~])
    ::  surface rejected eyre bindings — silence here cost us dearly
    ~?  >>>  ?&(?=([%eyre %bound *] sign) !accepted.sign)
      [%eyre-rejected-binding path.binding.sign]
    [~ this]
  ==
--
::  the grubbery runtime. the gall arms above delegate the bulk of
::  their computation to this core, draining it through +abet.
::
::    A take is a grub input. takes is the queue of pending takes.
::    +abet lands each take in its grub's own queue and lets the grub
::    process that queue as far as it will go, which may queue
::    further takes. This proceeds, accumulating gall effects in
::    cards and modifying the grubbery namespace and state, until no
::    takes remain.
::
=|  cards=(list card)
=|  takes=(qeu take:nexus)
|_  =bowl:gall
+*  this  .
::  +carry-behn-state: one-time rename of the behn service grub from
::  its old name (main.timer-state). Reads the RAW noun via +sang-noun
::  — no mark, no validation — so it works from any past version, even
::  though the old mark file is gone and the old grub's view booms.
::  Union-merges into the new grub (same key = same timer) so a
::  both-exist pier loses nothing, then culls the old. Idempotent and
::  inert once no pier holds the old grub; cheap to keep forever.
::
++  carry-behn-state
  ^+  this
  =/  old-rail=rail:tarball  [/sys/behn %'main.timer-state']
  =/  new-rail=rail:tarball  [/sys/behn %'main.behn-state']
  =/  old-file  (peek-grub-now old-rail)
  ?~  old-file  this
  =/  old-st=(unit behn-state:nexus)
    (mole |.(;;(behn-state:nexus (sang-noun:tarball u.old-file))))
  ?~  old-st
    ~&  >>>  %carry-behn-state-unreadable-dropped
    (cull-if-exists %& old-rail)
  =/  new-file  (peek-grub-now new-rail)
  =/  new-st=behn-state:nexus
    ?~  new-file  [%0 ~]
    %+  fall
      (mole |.(;;(behn-state:nexus (sang-noun:tarball u.new-file))))
    [%0 ~]
  =/  merged=behn-state:nexus
    [%0 (~(uni by timers.u.old-st) timers.new-st)]
  =.  this  (save-file new-rail [[/ %behn-state] merged])
  (cull-if-exists %& old-rail)
++  fsr-pool
  |=  [pol=pool-10:migrations sil=silo-16:migrations]
  ^-  [pool-10:migrations silo-16:migrations]
  =^  nfil  sil
    ?~  fil.pol  [fil.pol sil]
    =^  procs  sil  (fsr-procs proc.u.fil.pol sil)
    [`u.fil.pol(proc procs) sil]
  =^  ndir  sil
    =/  kids=(list [p=@ta q=pool-10:migrations])  ~(tap by dir.pol)
    =|  acc=(map @ta pool-10:migrations)
    |-  ^-  [(map @ta pool-10:migrations) silo-16:migrations]
    ?~  kids  [acc sil]
    =^  sub  sil  (fsr-pool q.i.kids sil)
    $(kids t.kids, acc (~(put by acc) p.i.kids sub))
  [[nfil ndir] sil]
++  fsr-procs
  |=  [ps=(map @ta proc-10:migrations) sil=silo-16:migrations]
  ^-  [(map @ta proc-10:migrations) silo-16:migrations]
  =/  items=(list [p=@ta q=proc-10:migrations])  ~(tap by ps)
  =|  acc=(map @ta proc-10:migrations)
  |-  ^-  [(map @ta proc-10:migrations) silo-16:migrations]
  ?~  items  [acc sil]
  =^  sk  sil  (fsr-queue skip.q.i.items sil)
  $(items t.items, acc (~(put by acc) p.i.items q.i.items(skip sk)))
++  fsr-queue
  |=  [q=(qeu take-10:migrations) sil=silo-16:migrations]
  ^-  [(qeu take-10:migrations) silo-16:migrations]
  =/  items=(list take-10:migrations)  ~(tap to q)
  =|  acc=(list take-10:migrations)
  |-  ^-  [(qeu take-10:migrations) silo-16:migrations]
  ?~  items  [(~(gas to *(qeu take-10:migrations)) (flop acc)) sil]
  =^  tk  sil  (fsr-take i.items sil)
  $(items t.items, acc [tk acc])
::  +fsr-bump: increment a ject's refcount in a %16-shape silo. The live
::  +bump-ject-ref is typed on the current silo; this repair runs on the
::  frozen one, and a refcount is all it touches.
::
++  fsr-bump
  |=  [sil=silo-16:migrations lobe=jobe:nexus]
  ^-  silo-16:migrations
  =/  got  (~(get by jects.sil) lobe)
  ?~  got  sil
  sil(jects (~(put by jects.sil) lobe [+(refs.u.got) ject.u.got]))
++  fsr-take
  |=  [tk=take-10:migrations sil=silo-16:migrations]
  ^-  [take-10:migrations silo-16:migrations]
  ?~  in.tk  [tk sil]
  ?+    -.u.in.tk  [tk sil]
      %peep
    ?.  ?=(%& -.res.u.in.tk)  [tk sil]
    =/  present=(list [=cass:clay lobe=jobe:nexus])
      (skim p.res.u.in.tk |=([* lobe=jobe:nexus] (~(has by jects.sil) lobe)))
    =.  sil
      %+  roll  present
      |=  [[* lobe=jobe:nexus] s=_sil]
      (fsr-bump s lobe)
    [tk(in `[%peep wire.u.in.tk &+present]) sil]
  ::
      %peek
    ?+    -.cite.u.in.tk  [tk sil]
        ?(%file %ball)
      =/  lobe=jobe:nexus  lobe.cite.u.in.tk
      ?:  (~(has by jects.sil) lobe)
        [tk (fsr-bump sil lobe)]
      [tk(in `[%peek wire.u.in.tk [%none ~]]) sil]
    ==
  ==
++  cold-start
  ^-  _this
  ::  every step is gauged: under +mem each prints the loom on the way in,
  ::  so the last line before a %meme names what could not finish.
  =.  this  (gage %bootstrap-marcs |.(bootstrap-marcs))
  ::  /code source is mirrored and built here without a reload cascade;
  ::  the single reload from root below makes every other code
  ::  namespace fresh on the way down (reload-child-nexuses), before
  ::  anything it governs is touched
  =.  this  (gage %sync-gub |.((sync-gub %.n)))
  =.  this  (gage %carry-behn-state |.(carry-behn-state))
  =.  this  (gage %reload-nexus-at-root |.((reload-nexus-at / root)))
  =.  this  (gage %spawn-all-files |.((spawn-all-files / (peek-bole-now /))))
  =.  this  (gage %sync-dill |.(sync-dill))
  =.  this  (gage %sync-clay |.(sync-clay))
  ::  the desk watches are re-stated here, not assumed (see +ensure-clay-watch)
  =.  this  (gage %ensure-clay-watch |.(ensure-clay-watch))
  =.  this  (gage %sync-jael |.(sync-jael))
  =.  this  (gage %sync-bowl |.(sync-bowl))
  =.  this  (gage %sync-peer |.(sync-peer))
  =.  this  (gage %sync-gall |.(sync-gall))
  =.  this  (gage %sync-lick |.(sync-lick))
  =.  this  (gage %sync-eyre |.(sync-eyre))
  (gage %sync-push |.(sync-push))
::  +put-pace: write a pace into a born tree at the given dest lane.
::  Used to record remote peek results.
::
++  put-pace
  |=  [=born:nexus dest=lane:tarball =pace:hist:nexus]
  ^-  born:nexus
  ?-  -.dest
      %&
    =/  r=rail:tarball  p.dest
    =/  node=[fold=hist:nexus file=(map @ta hist:nexus)]
      (fall (~(get of born) path.r) default-node:~(. bo:nexus now.bowl born))
    =/  sk=hist:nexus  (fall (~(get by file.node) name.r) *hist:nexus)
    =/  top-cas=(unit cass:clay)  (top:hist:nexus sk)
    =/  next-ud=@ud  ?~(top-cas 1 +(ud.u.top-cas))
    =/  cas=cass:clay  [next-ud now.bowl]
    =/  new-hist=hist:nexus  (put-pace:hist:nexus sk cas pace)
    (~(put of born) path.r node(file (~(put by file.node) name.r new-hist)))
      %|
    =/  dir=path  p.dest
    =/  node=[fold=hist:nexus file=(map @ta hist:nexus)]
      (fall (~(get of born) dir) default-node:~(. bo:nexus now.bowl born))
    =/  top-cas=(unit cass:clay)  (top:hist:nexus fold.node)
    =/  next-ud=@ud  ?~(top-cas 1 +(ud.u.top-cas))
    =/  cas=cass:clay  [next-ud now.bowl]
    =/  new-fold=hist:nexus  (put-pace:hist:nexus fold.node cas pace)
    (~(put of born) dir node(fold new-fold))
  ==
::  +release-snap-refs: drop the silo refcounts a snap holds
::
::    A snap bumps a refcount on every lobe it references so the
::    content survives tombstoning while the snap is alive. This
::    undoes exactly those bumps when the snap is released. Call it
::    only with lobes the snap bumped, or the counts drift.
::
++  release-snap-refs
  |=  refs=lobes:nexus
  ^-  silo:nexus
  =.  silo
    %+  roll  ~(tap in jects.refs)
    |=  [=jobe:nexus s=_silo]
    (~(drop-ject si:nexus s) jobe)
  %+  roll  ~(tap in nouns.refs)
  |=  [=nobe:nexus s=_silo]
  (~(drop si:nexus s) nobe)
::  +audit-silo: report every version whose content is not fully
::  present in the silo — the landmines left by refcount bugs, each a
::  read that will boom when touched. Read-only by design: repair is
::  a separate, explicitly-triggered pass, because corruption from a
::  bug should stay loud until a human has seen it.
::
::  No tree traversal (per Thomas): content-addressing gives an
::  induction — a version's closure is fully present iff its root
::  ject is present and no present ject anywhere references anything
::  absent or broken. So: one flat pass over the silo finds broken
::  jects, a small fixpoint propagates brokenness upward, and each
::  hist entry is then a single lookup against that set.
::
++  audit-silo
  ^-  (list [pax=path name=(unit @ta) =cass:clay latest=? kind=?(%ject %noun) lobe=@])
  =/  broken=(set jobe:nexus)  broken-jects
  =/  hits=(list [pax=path name=(unit @ta) =cass:clay latest=? kind=?(%ject %noun) lobe=@])  ~
  =/  nodes=(list [pax=path node=_born])  [[/ born] ~]
  |-  ^+  hits
  ?~  nodes  hits
  =/  [pax=path node=_born]  i.nodes
  =/  more=(list [pax=path node=_born])
    %+  weld  t.nodes
    (turn ~(tap by dir.node) |=([k=@ta n=_born] [(snoc pax k) n]))
  ?~  fil.node  $(nodes more)
  =/  jobs=(list [name=(unit @ta) sk=hist:nexus])
    :-  [~ fold.u.fil.node]
    (turn ~(tap by file.u.fil.node) |=([n=@ta sk=hist:nexus] [`n sk]))
  |-  ^+  hits
  ?~  jobs  ^$(nodes more)
  =/  [name=(unit @ta) sk=hist:nexus]  i.jobs
  =/  top=(unit cass:clay)  (top:hist:nexus sk)
  =/  entries=(list [key=cass:clay val=entry:hist:nexus])  (tap:hon:hist:nexus sk)
  |-  ^+  hits
  ?~  entries  ^$(jobs t.jobs)
  =/  [key=cass:clay val=entry:hist:nexus]  i.entries
  =/  root=jobe:nexus  lobe.pace.val
  =/  absent=?  !(~(has by jects.silo) root)
  ?.  |(absent (~(has in broken) root))
    $(entries t.entries)
  =/  latest=?  =(`key top)
  $(entries t.entries, hits [[pax name key latest %ject `@`root] hits])
::  +broken-jects: every present ject whose closure is incomplete.
::  Seed: jects with an absent immediate reference (leaf noun or tree
::  child). Fixpoint: jects referencing a broken ject are broken.
::  Rounds bound = damage-chain depth.
::
++  broken-jects
  ^-  (set jobe:nexus)
  =/  broken=(set jobe:nexus)  ~
  |-
  =/  next=(set jobe:nexus)
    %+  roll  ~(tap by jects.silo)
    |=  [[j=jobe:nexus jot=[refs=@ud =ject:nexus]] acc=_broken]
    ?:  (~(has in acc) j)  acc
    =/  bad=?
      ?-    -.ject.jot
          %leaf
        !(~(has by nouns.silo) lobe.leaf.ject.jot)
          %tree
        =/  kids=(list jobe:nexus)
          %+  weld
            (turn ~(val by fil.tree.ject.jot) |=(x=jobe:nexus x))
          (turn ~(val by dir.tree.ject.jot) |=([x=jobe:nexus *] x))
        %+  lien  kids
        |=  k=jobe:nexus
        |(!(~(has by jects.silo) k) (~(has in broken) k))
      ==
    ?.(bad acc (~(put in acc) j))
  ?:  =(~(wyt in next) ~(wyt in broken))  broken
  $(broken next)
::  +audit-render: one text line per audit hit, count first
::
++  audit-render
  |=  hits=(list [pax=path name=(unit @ta) =cass:clay latest=? kind=?(%ject %noun) lobe=@])
  ^-  wain
  :-  (crip "{(a-co:co (lent hits))} referenced-but-absent lobes")
  %+  turn  hits
  |=  h=[pax=path name=(unit @ta) =cass:clay latest=? kind=?(%ject %noun) lobe=@]
  =/  fil=tape  (spud ?~(name.h pax.h (snoc pax.h u.name.h)))
  =/  ver=tape  (a-co:co ud.cass.h)
  =/  lob=tape  (scow %uv lobe.h)
  (crip "{fil}  v{ver}{?:(latest.h "  LATEST" "")}  %{(trip kind.h)}  {lob}")
::  +repair-silo: drop every audit-damaged version. The content is
::  gone; dropping the version makes the books say so instead of
::  booming readers. Latest versions are never touched. Explicitly
::  triggered only (%silo-repair poke) — never automatic.
::
++  repair-silo
  ^+  this
  ::  iterate to fixpoint: the audit attributes shared deep damage to
  ::  one referencing version per walk (the ok cache marks subtrees
  ::  visited, not verified-clean), so one sweep peels one layer.
  ::  Loop until a sweep changes nothing — remaining hits are then
  ::  latest-guarded only, and clear on their next natural demotion.
  =/  rounds=@ud  0
  |-
  ?:  (gte rounds 100)
    ~&  >>>  [%silo-repair-round-cap rounds]
    this
  =/  dmg=(list [pax=path name=(unit @ta) =cass:clay])
    =-  ~(tap in -)
    %-  sy
    %+  turn  audit-silo
    |=  [pax=path name=(unit @ta) =cass:clay latest=? kind=?(%ject %noun) lobe=@]
    [pax name cass]
  ?~  dmg
    ~?  dbg  [%silo-repair-clean rounds=rounds]
    this
  ~?  dbg  [%silo-repair round=rounds damaged-versions=(lent dmg)]
  =/  before  this
  =/  todo=(list [pax=path name=(unit @ta) =cass:clay])  dmg
  =.  this
    |-
    ?~  todo  this
    =.  this  (drop-version [pax name cass]:i.todo)
    $(todo t.todo)
  ?:  =(born.before born)
    ~?  dbg  [%silo-repair-remaining-latest-guarded (lent dmg)]
    this
  $(rounds +(rounds))
::  +drop-version: remove one hist entry whose content is gone,
::  releasing the ref the pace held (cascade prints for already-absent
::  lobes are expected and tolerated — that's the corpse being buried).
::  A dropped version is simply absent; its number lives on in $peak.
::
++  drop-version
  |=  [pax=path name=(unit @ta) =cass:clay]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) pax)
  ?~  node  this
  =/  sk=hist:nexus
    ?~  name  fold.u.node
    (fall (~(get by file.u.node) u.name) *hist:nexus)
  ?:  =(`cass (top:hist:nexus sk))
    ~&  >>>  [%silo-repair-skipping-latest pax name]
    this
  =/  ent=(unit entry:hist:nexus)  (get:hon:hist:nexus sk cass)
  ?~  ent  this
  ~?  dbg  [%silo-dropped pax name ud=ud.cass]
  =?  silo  %.y
    (~(drop-ject si:nexus silo) lobe.pace.u.ent)
  =/  new-hist=hist:nexus  +:(del:hon:hist:nexus sk cass)
  =.  born
    ?~  name  (~(put of born) pax u.node(fold new-hist))
    (~(put of born) pax u.node(file (~(put by file.u.node) u.name new-hist)))
  this
::  +discharge-peeks: discharge staged peeks whose refs have all arrived
::
::    Sweeps the staged cross-ship peeks. If every ref a peek's snap
::    names is now in the local silo, the requesting grub can read the
::    content it asked for: it gets its %peek intake and the staged
::    peek is removed.
::
++  discharge-peeks
  ^+  this
  =/  entries=(list [[=rail:tarball =wire] =peek:remo:nexus])
    ~(tap by peeks.remo)
  =/  have-jects=(set jobe:nexus)  ~(key by jects.silo)
  =/  have-nouns=(set nobe:nexus)  ~(key by nouns.silo)
  |-
  ?~  entries  this
  =/  [key=[=rail:tarball =wire] pk=peek:remo:nexus]  i.entries
  ?~  snap.pk
    ::  Still waiting for %snap — skip
    $(entries t.entries)
  =/  missing=lobes:nexus
    :-  (~(dif in jects.refs.u.snap.pk) have-jects)
    (~(dif in nouns.refs.u.snap.pk) have-nouns)
  ?.  &(=(~ jects.missing) =(~ nouns.missing))
    ::  Not all refs present yet — skip
    $(entries t.entries)
  ::  All refs present — discharge: build view from snap+silo,
  ::  send %peek intake to the requesting fiber.
  ~?  dbg  [%peek-discharged ship.pk dest.pk key=key peeks-remaining=~(wyt by peeks.remo)]
  =/  =cite:nexus
    ?-  -.dest.pk
        %|
      ::  the directory's position here is its stand-in under /sys/ames
      :*  %ball  *wave:nexus  lobe.pace.u.snap.pk  deep.pk
          (weld /sys/ames/ships/[(scot %p ship.pk)]/root p.dest.pk)
      ==
        %&
      ::  the grub's position here is its stand-in under /sys/ames
      :*  %file  cass.u.snap.pk  lobe.pace.u.snap.pk  blot.pk
          (weld /sys/ames/ships/[(scot %p ship.pk)]/root path.p.dest.pk)
      ==
    ==
  ::  Bump silo ref for data-carrying cites — %file and %ball both
  ::  carry a lobe that +hydrate drops after reading, so both must
  ::  bump here or every discharged remote file peek nets -1 and
  ::  bleeds shared content out of the silo.
  ::
  ::  Exactly ONE bump per cite. The %file branch was written twice: the
  ::  second copy arrived with the audit tooling, whose author added this
  ::  comment and a %file bump that already existed a month earlier. So
  ::  every discharged remote FILE peek netted +1 — two bumps against
  ::  +hydrate's single drop — and a ject whose refcount never reaches
  ::  zero is never collected, so the silo grew for the life of the ship.
  ::  %ball was correct throughout; only the duplicate is removed.
  =?  silo  ?=([%ball *] cite)
    (~(bump-ject-ref si:nexus silo) lobe.cite)
  =?  silo  ?=([%file *] cite)
    (~(bump-ject-ref si:nexus silo) lobe.cite)
  =.  this  (enqu-take rail.key ~ ~ %peek wire.key cite)
  =.  peeks.remo  (~(del by peeks.remo) key)
  $(entries t.entries)
::  ship-sig-rail: the /sys/ames/ships/[who]/ship.sig rail a remote ship's
::  darts arrive from. our own ship has no weir (full access); foreign ships
::  get their weir from usergroups.
::
++  ship-sig-rail
  |=  who=@p
  ^-  rail:tarball
  [/sys/ames/ships/[(scot %p who)] %'ship.sig']
::  take-remote-load: a remote ship's operation, dispatched by kind. peek/
::  keep/drop are weir-gated and answered directly; the rest become darts
::  routed through the peer system from the caller's ship.sig.
::
::  the agent-facing surface (sur/grub): thin plain-typed cmds from
::  gall agents, local or remote. One identity model for every
::  caller: the poking SHIP's ship.sig, our own included — local
::  privilege is the absence of a weir on your own path. Readers get
::  MATERIALIZED content (gnode: raw [mark noun], simplified trees);
::  the content-addressed snap protocol stays grubbery-to-grubbery.
::  Outcomes ride %grub-fact on /client/[id]: peeks answer here
::  synchronously, dart outcomes arrive via +process-take's client
::  forward.
::
::  +drop-client-keeps: remove every keep a client channel registered
::  (watcher = the ship.sig, stored wire = the channel). Runs on
::  on-leave so agent subscriptions never leak. Note: subs key by
::  watcher RAIL, so two channels of one ship keeping the same target
::  share (and clobber) one entry — a known v1 limitation.
::
++  drop-client-keeps
  |=  [src=@p id=@ta]
  ^+  this
  =/  watcher=rail:tarball  (ship-sig-rail src)
  =/  cwire=wire  /client/[id]
  =/  all  tap-fwd
  |-
  ?~  all  this
  =/  [target=lane:tarball watchers=(map rail:tarball [=wire blot=(unit blot:tarball)])]  i.all
  =/  ent  (~(get by watchers) watcher)
  =?  this  &(?=(^ ent) =(cwire wire.u.ent))
    (sub-del target watcher)
  $(all t.all)
::
++  give-client-fact
  |=  [id=@ta =res:grub]
  ^+  this
  (emit-card [%give %fact ~[/client/[id]] %grub-fact !>(`fact:grub`[id res])])
::  +client-chan-other: is a ship other than .who watching /client/[id]?
::  A channel belongs to the ship that watches it first, so the results
::  of one ship's %grub-cmd requests are never given to another.
::
++  client-chan-other
  |=  [id=@ta who=@p]
  ^-  ?
  %+  lien  ~(val by sup.bowl)
  |=  [=ship pax=path]
  &(=(pax /client/[id]) !=(ship who))
::
++  handle-grub-cmd
  |=  [src=@p =cmd:grub]
  ^+  this
  ?<  ~|(%client-chan-taken (client-chan-other chan.cmd src))
  =.  this  (ensure-peer-ship src)
  =/  caller=rail:tarball  (ship-sig-rail src)
  =/  cwire=wire  /client/[chan.cmd]
  =/  op  op.cmd
  ?-    -.op
      %poke
    %+  process-dart  caller
    [cwire [%& %& [path.op name.op]] %poke [[/ mark.op] noun.op]]
  ::
      %make-file
    ::  a conflicting make crashes the event kernel-side; answer it as
    ::  an error fact instead
    ?:  &(!force.op ?=(^ (peek-grub-now path.op name.op)))
      (give-client-fact chan.cmd [%ack `~[leaf+"already exists"]])
    %+  process-dart  caller
    :+  cwire  [%& %& [path.op name.op]]
    [%make force.op %.y %| [[/ mark.op] noun.op] ~]
  ::
      %make-dir
    ?:  &(!force.op ?=(^ (~(get of born) path.op)))
      (give-client-fact chan.cmd [%ack `~[leaf+"already exists"]])
    %+  process-dart  caller
    :+  cwire  [%& %| path.op]
    [%make force.op %.y %& `[~ ~ %.n ~] ~]
  ::
      %cull
    =/  dest=lane:tarball
      ?~  name.op  [%| path.op]
      [%& [path.op u.name.op]]
    =/  exists=?
      ?-  -.dest
        %&  ?=(^ (peek-grub-now p.dest))
        %|  ?=(^ (~(get of born) p.dest))
      ==
    ?.  exists
      (give-client-fact chan.cmd [%ack `~[leaf+"nothing there"]])
    (process-dart caller [cwire [%& dest] %cull ~])
  ::
      %keep
    ::  subscribe the channel to a target: %news facts on changes.
    ::  Gated like a read. The watcher is the caller's ship.sig with
    ::  the client wire — +notify's client branch routes it to facts.
    =/  target=lane:tarball
      ?~  name.op  [%| path.op]
      [%& [path.op u.name.op]]
    ?:  ?=([~ %|] (allowed %peek caller `target))
      (give-client-fact chan.cmd [%ack `~[leaf+"vetoed by weir"]])
    =.  this  (sub-put target caller cwire ~)
    (give-client-fact chan.cmd [%ack ~])
  ::
      %drop
    =/  target=lane:tarball
      ?~  name.op  [%| path.op]
      [%& [path.op u.name.op]]
    =.  this  (sub-del target caller)
    (give-client-fact chan.cmd [%ack ~])
  ::
      %peek
    ::  synchronous: the data is local, no snap negotiation. Weir
    ::  check first; a vetoed or absent read is a clean answer.
    =/  dest=lane:tarball
      ?~  name.op  [%| path.op]
      [%& [path.op u.name.op]]
    ?:  ?=([~ %|] (allowed %peek caller `dest))
      (give-client-fact chan.cmd [%ack `~[leaf+"vetoed by weir"]])
    ?-    -.dest
        %&
      =/  got  (peek-grub-now p.dest)
      ?~  got  (give-client-fact chan.cmd [%miss ~])
      %+  give-client-fact  chan.cmd
      [%got %file name.p.u.got (sang-noun:tarball u.got)]
    ::
        %|
      ?~  (~(get of born) p.dest)
        (give-client-fact chan.cmd [%miss ~])
      =/  =ball:tarball  (peek-ball-now p.dest)
      ?.  deep.op
        %+  give-client-fact  chan.cmd
        :+  %got  %ls
        %+  weld
          ?~(fil.ball ~ (turn ~(tap by contents.u.fil.ball) head))
        (turn ~(tap by dir.ball) head)
      (give-client-fact chan.cmd [%got (ball-to-gnode ball)])
    ==
  ==
::  +ball-to-gnode: materialize a peeked ball as a plain tree. Content
::  goes out raw via +sang-noun — booms included as their underlying
::  noun, validation is the reader's job.
::
++  ball-to-gnode
  |=  b=ball:tarball
  ^-  gnode:grub
  :-  %tree
  %-  ~(gas by *(map @ta gnode:grub))
  ^-  (list [@ta gnode:grub])
  %+  weld
    ^-  (list [@ta gnode:grub])
    ?~  fil.b  ~
    %+  turn  ~(tap by contents.u.fil.b)
    |=  [nam=@ta ent=[=sang:tarball gain=? bang=(unit tang)]]
    [nam %file name.p.sang.ent (sang-noun:tarball sang.ent)]
  %+  turn  ~(tap by dir.b)
  |=  [nam=@ta sub=ball:tarball]
  [nam (ball-to-gnode sub)]
::
++  take-remote-load
  |=  req=load:remo:nexus
  ^+  this
  =.  this  (ensure-peer-ship src.bowl)
  =/  caller=rail:tarball  (ship-sig-rail src.bowl)
  =/  dart  |=(l=load:nexus (process-dart caller [/peer [%& dest.req] l]))
  ?-  +<.req
    %peek  (process-peek caller req)
    %keep  (process-keep caller req)
    %drop  (process-drop caller req)
    ::  pokes keep the request wire so the consumption %pack lands on
    ::  the caller's ship.sig with the sender-encoded return address
    ::  (see the forward in +process-take)
    %poke  (process-dart caller [wire.req [%& dest.req] %poke bask.req])
    %make  (dart [%make force.req gain.req make.req])
    %cull  (dart [%cull ~])
    %sand  (dart [%sand weir.req])
    %load  (dart [%load ~])
  ==
::  process-peek: resolve a remote peek. weir-gate first; a blocked peek is
::  vetoed. otherwise resolve the case/pace, pin the reachable refs so they
::  survive tombstoning until the %want arrives (kind-directed — reachable
::  told us which store each lobe is in), arm a 5-minute expiry, and snap the
::  result back.
::
++  process-peek
  |=  [caller=rail:tarball req=load:remo:nexus]
  ^+  this
  ?>  ?=(%peek +<.req)
  =/  dest-lane=lane:tarball  dest.req
  ?:  ?=([~ %|] (allowed %peek caller `dest-lane))
    (respond-transfer %peek [wire.req %veto dest-lane])
  =/  snap=(unit snap:remo:nexus)
    =/  cas-pace=(unit [=cass:clay =pace:hist:nexus])
      ?-  -.dest-lane
          %&
        =/  r=rail:tarball  p.dest-lane
        =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
          (~(get of born) path.r)
        ?~  node  ~
        =/  sk=hist:nexus
          (fall (~(get by file.u.node) name.r) *hist:nexus)
        ?~  case.req
          =/  cas=(unit cass:clay)  (top:hist:nexus sk)
          ?~  cas  ~
          ::  a culled path is gone, however much of it born still holds
          ::  (+gone-file, as +peek-grub-now asks it): a peer must not read
          ::  a deleted or unpublished file's last content. A cased peek
          ::  below still reads its history.
          ?:  (~(gone-file pk:nexus peak) r u.cas)  ~
          =/  pac  (get-pace:hist:nexus sk u.cas)
          ?~  pac  ~
          (some [cass=u.cas pace=u.pac])
        =/  cp  (resolve-case:nexus u.case.req sk)
        ?~  cp  ~
        (some [cass=cass.u.cp pace=pace.u.cp])
          %|
        =/  dest=fold:tarball  p.dest-lane
        =/  sub-born=born:nexus  (~(dip of born) dest)
        ?~  fil.sub-born  ~
        =/  sk=hist:nexus  fold.u.fil.sub-born
        ?~  case.req
          =/  cas=(unit cass:clay)  (top:hist:nexus sk)
          ?~  cas  ~
          =/  pac  (get-pace:hist:nexus sk u.cas)
          ?~  pac  ~
          (some [cass=u.cas pace=u.pac])
        =/  cp  (resolve-case:nexus u.case.req sk)
        ?~  cp  ~
        (some [cass=cass.u.cp pace=pace.u.cp])
      ==
    ?~  cas-pace  ~
    =/  refs=lobes:nexus
      ?:  deep.req
        (~(reachable si:nexus silo) lobe.pace.u.cas-pace)
      (~(reachable-shallow si:nexus silo) lobe.pace.u.cas-pace)
    `[cass.u.cas-pace pace.u.cas-pace refs]
  ::  nothing there, and the caller is allowed here: the snap is empty
  ::  and says so. Existence is not a third thing to hide — the weir
  ::  already drew the line, and one side of it answers truthfully.
  ?~  snap
    (respond-transfer %peek [wire.req %snap dest-lane `@uvJ`0 ~ ~])
  =/  snap-id=@uvJ  `@uvJ`(shaz eny.bowl)
  ::  Inline the payload when it's cheaper to send than to negotiate:
  ::  the subset rides in the snap, the receiver skips want/data, and
  ::  no pin is needed since no %want will ever come.
  =/  inline=(unit silo:nexus)
    =/  n-refs=@ud
      (add ~(wyt in jects.refs.u.snap) ~(wyt in nouns.refs.u.snap))
    ?:  (gth n-refs max-inline-refs)  ~
    =/  send=silo:nexus  (snap-subset refs.u.snap)
    =/  size=@ud
      %+  roll  ~(tap by nouns.send)
      |=  [[* refs=@ud =noun] acc=@ud]
      (add acc ?@(noun (met 3 noun) (met 3 (jam noun))))
    =.  size  (add size (mul 128 ~(wyt by jects.send)))
    ?:  (gth size max-inline-bytes)  ~
    `send
  =/  pinned=?  ?=(~ inline)
  =?  silo  pinned
    =.  silo
      %+  roll  ~(tap in jects.refs.u.snap)
      |=  [=jobe:nexus s=_silo]
      (~(bump-ject-ref si:nexus s) jobe)
    %+  roll  ~(tap in nouns.refs.u.snap)
    |=  [=nobe:nexus s=_silo]
    (~(bump-ref si:nexus s) nobe)
  =/  expiry=@da  (add now.bowl ~m5)
  =?  snaps.remo  pinned
    (~(put by snaps.remo) [snap-id src.bowl] [dest-lane refs.u.snap expiry])
  =?  cards  pinned
    :_  cards
    [%pass /behn/snap-pin/[(scot %uv snap-id)]/[(scot %p src.bowl)] %arvo %b %wait expiry]
  (respond-transfer %peek [wire.req %snap dest-lane snap-id snap inline])
::  process-keep: register the caller as a remote watcher. A blocked
::  subscribe is vetoed, the same as a blocked peek: the follower is
::  waiting for a bond that is never coming, and a veto is the only
::  thing that tells it apart from a lane that has simply not changed.
::
++  process-keep
  |=  [caller=rail:tarball req=load:remo:nexus]
  ^+  this
  ?>  ?=(%keep +<.req)
  ?:  ?=([~ %|] (allowed %peek caller `dest.req))
    (respond-transfer %keep [wire.req %veto dest.req])
  (keep caller dest.req wire.req)
::  process-drop: remove the caller as a remote watcher.
::
++  process-drop
  |=  [caller=rail:tarball req=load:remo:nexus]
  ^+  this
  ?>  ?=(%drop +<.req)
  (drop caller dest.req)
::  take-remote-transfer: a content-negotiation message. snap/data/veto/miss
::  are responses to things we asked for (processed locally, no auth); want is
::  an inbound request we serve from a pinned snap.
::
++  take-remote-transfer
  |=  req=transfer:remo:nexus
  ^+  this
  =.  this  (ensure-peer-ship src.bowl)
  ?-  +<.req
    %want  (process-want req)
    %pack  (process-pack src.bowl req)
    ?(%snap %data %veto %miss)  (process-transfer src.bowl req)
  ==
::  process-pack: a remote ship reports the consumption result of a
::  poke we sent it. Decode the sender from the wire (the encoding
::  from +dart-poke's remote branch) and poke the originating grub
::  with the result — the cross-ship sibling of +take-gall-poke.
::
++  process-pack
  |=  [src=@p req=transfer:remo:nexus]
  ^+  this
  ?>  ?=(%pack +<.req)
  =/  segs=wire  wire.req
  ?.  ?=([%grub-poke @ *] segs)  this
  =/  path-len=@ud  (slav %ud i.t.segs)
  =/  from-path=path  (scag path-len t.t.segs)
  =/  rest=wire  (slag path-len t.t.segs)
  ?~  rest  this
  =/  sender=rail:tarball  [from-path i.rest]
  =/  orig-wire=wire  t.rest
  ::  deliver the cross-ship consumption result as a normal %pack on the
  ::  sender's wire — identical to a local poke's pack, so awaiters don't
  ::  fork on reach.
  (enqu-take sender ~ ~ %pack orig-wire err.req)
::  process-want: a remote ship wants the content behind a snap it holds. look
::  up the pinned snap; miss if unknown. otherwise serve every pinned lobe from
::  its store (kind-directed; a pinned lobe gone missing is a books error worth
::  hearing about), then release the snap and cancel its timer.
::
++  process-want
  |=  req=transfer:remo:nexus
  ^+  this
  ?>  ?=(%want +<.req)
  =/  pin-key=[@uvJ @p]  [snap-id.req src.bowl]
  =/  pin  (~(get by snaps.remo) pin-key)
  ?~  pin
    (respond-transfer %want [/want %miss ~])
  =/  send=silo:nexus  (snap-subset refs.u.pin)
  ::  release the snap, drop refs, cancel the pin timer
  =.  snaps.remo  (~(del by snaps.remo) pin-key)
  =/  vk  (vale-keys-of refs.u.pin)
  =.  silo  (release-snap-refs refs.u.pin)
  =.  vale  (gc-vale-keys vk)
  =.  cards
    :_  cards
    :*  %pass
        /behn/snap-pin/[(scot %uv snap-id.req)]/[(scot %p src.bowl)]
        %arvo  %b  %rest  expiry.u.pin
    ==
  (respond-transfer %want [/want %data send])
::  merge-transfer-data: fold received content into the silo and
::  settle the peeks it satisfies. Verify hashes, merge (insert at
::  refcount 1 or bump), discharge, then release exactly what this
::  handler merged — the transfer is a temporary owner that keeps
::  the data alive through the discharge sweep, where cites claim
::  their own refs. Unmerged lobes (hash mismatch, already-present
::  refs never sent) are never released: release only mirrors this
::  handler's bumps. Shared by %data transfers and inline snaps.
::
++  merge-transfer-data
  |=  [got=silo:nexus want=lobes:nexus]
  ^+  this
  ::  only lobes a staged snap names are hashed and merged. A ship
  ::  could otherwise send any amount of content we never asked for
  ::  and have this event hash and sort all of it.
  =.  got
    ^-  silo:nexus
    :-  (malt (skim ~(tap by nouns.got) |=([k=nobe:nexus *] (~(has in nouns.want) k))))
    (malt (skim ~(tap by jects.got) |=([k=jobe:nexus *] (~(has in jects.want) k))))
  =/  good-nouns=(list [=nobe:nexus =noun])
    %+  murn  ~(tap by nouns.got)
    |=  [=nobe:nexus refs=@ud =noun]
    ?.  =(nobe `@uvI`(sham noun))
      ~&  >>  [%data-hash-mismatch %noun nobe]
      ~
    `[nobe noun]
  =/  good-jects=(list [=jobe:nexus =ject:nexus])
    %+  murn  ~(tap by jects.got)
    |=  [=jobe:nexus refs=@ud =ject:nexus]
    ?.  =(jobe `@uvI`(sham ject))
      ~&  >>  [%data-hash-mismatch %ject jobe]
      ~
    `[jobe ject]
  ::  Merge verified data into silo: insert at refcount 1 if new,
  ::  bump refcount if already present.
  =.  silo
    %+  roll  good-nouns
    |=  [[=nobe:nexus =noun] s=_silo]
    =/  existing  (~(get by nouns.s) nobe)
    ?~  existing
      s(nouns (~(put by nouns.s) nobe [1 noun]))
    s(nouns (~(put by nouns.s) nobe u.existing(refs +(refs.u.existing))))
  ::  Jects must insert bottom-up: put-ject bumps a new ject's
  ::  children only if they are already present. Topologically
  ::  insert — a tree waits until its child jects are in the silo.
  =.  silo
    =/  pending=(list [=jobe:nexus =ject:nexus])  good-jects
    |-
    ?:  =(~ pending)  silo
    =/  ready=(list [=jobe:nexus =ject:nexus])
      %+  skim  `(list [=jobe:nexus =ject:nexus])`pending
      |=  [=jobe:nexus =ject:nexus]
      ?.  ?=(%tree -.ject)  %.y
      =/  kids=(list jobe:nexus)
        %+  weld
          (turn ~(val by fil.tree.ject) |=(j=jobe:nexus j))
        (turn ~(val by dir.tree.ject) |=([j=jobe:nexus *] j))
      %+  levy  kids
      |=(j=jobe:nexus (~(has by jects.silo) j))
    ::  Nothing ready but work remains: refs point outside this
    ::  transfer and are absent — insert anyway rather than loop.
    =/  batch=(list [=jobe:nexus =ject:nexus])
      ?~(ready pending ready)
    ~?  >>  =(~ ready)  [%data-merge-unresolved-children (lent pending)]
    =.  silo
      %+  roll  batch
      |=  [[=jobe:nexus =ject:nexus] s=_silo]
      +:(~(put-ject si:nexus s) ject)
    =/  done=(set jobe:nexus)  (sy (turn batch |=([j=jobe:nexus *] j)))
    %=  $
      pending  (skip pending |=([j=jobe:nexus *] (~(has in done) j)))
    ==
  ~?  dbg  [%peek-data-received nouns=(lent good-nouns) jects=(lent good-jects)]
  =/  merged=lobes:nexus
    :-  (sy (turn good-jects |=([=jobe:nexus *] jobe)))
    (sy (turn good-nouns |=([=nobe:nexus *] nobe)))
  =.  this  discharge-peeks
  =/  vk  (vale-keys-of merged)
  =.  silo  (release-snap-refs merged)
  =.  vale  (gc-vale-keys vk)
  this
::  snap-subset: the silo subset behind a ref set, served at refcount 0
::  (the receiver's merge assigns its own counts). A referenced lobe
::  missing from its store is a books error worth hearing about.
::
++  snap-subset
  |=  refs=lobes:nexus
  ^-  silo:nexus
  =/  acc=silo:nexus  *silo:nexus
  =.  acc
    %+  roll  ~(tap in jects.refs)
    |=  [=jobe:nexus a=_acc]
    =/  jot  (~(get by jects.silo) jobe)
    ?~  jot
      ~&  >>>  [%snap-subset-ject-absent jobe]
      a
    a(jects (~(put by jects.a) jobe [0 ject.u.jot]))
  %+  roll  ~(tap in nouns.refs)
  |=  [=nobe:nexus a=_acc]
  =/  got  (~(get by nouns.silo) nobe)
  ?~  got
    ~&  >>>  [%snap-subset-noun-absent nobe]
    a
  a(nouns (~(put by nouns.a) nobe [0 noun.u.got]))
::  Inline-snap thresholds: payloads under these ride inside the %snap
::  itself, skipping the want/data legs (see +process-peek).
::
++  max-inline-refs   64
++  max-inline-bytes  8.192
::  respond-transfer: poke the caller's grubbery back with a transfer, on
::  /[tag]/[caller-ship] — tag is the request kind (peek or want).
::
::  Every fixed peer wire (peek want keep drop wave pack) ends in a
::  generation, /g1. A new wire is a new ames flow, so bumping it
::  moves peers off a flow whose head plea the receiver never acked
::  (urbit/urbit#7415): ames delivers in order, and every later
::  reply would wait behind it.
::
++  respond-transfer
  |=  [tag=@tas resp=transfer:remo:nexus]
  ^+  this
  =.  cards
    :_  cards
    :*  %pass  /[tag]/[(scot %p src.bowl)]/g1
        %agent  [src.bowl %grubbery]  %poke  grubbery-transfer+!>(resp)
    ==
  this
::  +keep: register a remote watcher and send initial wave.
::  Called when a remote ship sends %keep load.
::
++  keep
  |=  [watcher=rail:tarball target=lane:tarball =wire]
  ^+  this
  =.  this  (sub-put target watcher wire ~)
  =/  =wave:nexus  (wave-at:nexus born target)
  =/  resp=intake:remo:nexus
    [wire target wave]
  =.  cards
    :_  cards
    =/  dest=@p  (slav %p (snag 3 path.watcher))
    [%pass /keep/[(scot %p dest)]/g1 %agent [dest %grubbery] %poke grubbery-intake+!>(resp)]
  this
::  +drop: remove a remote watcher.
::
++  drop
  |=  [watcher=rail:tarball target=lane:tarball]
  ^+  this
  (sub-del target watcher)
::  %snap: populate staged peeks, request missing lobes.
::  %data: merge silo, discharge fulfilled peeks.
::
++  process-transfer
  |=  [src=@p resp=transfer:remo:nexus]
  ^+  this
  ?-  +<.resp
      %snap
    ::  Solicitation check: only accept snaps we asked for
    =/  solicited=?
      %+  lien  ~(tap by peeks.remo)
      |=  [[* *] pk=peek:remo:nexus]
      &(=(ship.pk src) =(dest.pk dest.resp))
    ?.  solicited
      this
    ::  1. Populate snap on staged peeks matching this ship+dest.
    ::  2. Diff refs against silo and request missing lobes.
    ::  3. Discharge any peeks that can already be fulfilled.
    ::
    =/  matching=(list [[=rail:tarball =wire] =peek:remo:nexus])
      %+  skim  ~(tap by peeks.remo)
      |=  [[=rail:tarball =wire] pk=peek:remo:nexus]
      &(=(ship.pk src) =(dest.pk dest.resp))
    ?~  snap.resp
      ::  Nothing exists at dest — discharge with %none and remove peeks
      ~?  dbg  [%snap-not-found dest=dest.resp]
      =/  to-discharge=(list [[=rail:tarball =wire] =peek:remo:nexus])
        %+  skim  ~(tap by peeks.remo)
        |=  [[=rail:tarball =wire] pk=peek:remo:nexus]
        &(=(ship.pk src) =(dest.pk dest.resp))
      =.  this
        %+  roll  to-discharge
        |=  [[[=rail:tarball =wire] pk=peek:remo:nexus] sat=_this]
        =.  peeks.remo.sat  (~(del by peeks.remo.sat) [rail wire])
        (enqu-take:sat rail ~ ~ %peek wire [%none ~])
      this
    =.  peeks.remo
      %-  ~(run by peeks.remo)
      |=  pk=peek:remo:nexus
      ?.  &(=(ship.pk src) =(dest.pk dest.resp))
        pk
      pk(snap snap.resp, snap-id snap-id.resp)
    ::  Inline payload: the server sent the content with the snap.
    ::  Merge it through the same discipline as a %data transfer —
    ::  the want/data legs are skipped entirely.
    ?:  ?=(^ data.resp)
      ~?  dbg  [%snap-inline-from src]
      (merge-transfer-data u.data.resp refs.u.snap.resp)
    =/  missing=lobes:nexus
      :-  (~(dif in jects.refs.u.snap.resp) ~(key by jects.silo))
      (~(dif in nouns.refs.u.snap.resp) ~(key by nouns.silo))
    =/  n-missing=@ud  (add ~(wyt in jects.missing) ~(wyt in nouns.missing))
    ~?  dbg  [%snap-processed refs=(add ~(wyt in jects.refs.u.snap.resp) ~(wyt in nouns.refs.u.snap.resp)) missing=n-missing]
    ?:  =(0 n-missing)
      ::  All refs already in silo — discharge immediately
      ~?  dbg  %snap-all-refs-present-discharging
      discharge-peeks
    ::  Send %want with snap-id — server uses it to look up pinned refs
    ~?  dbg  [%snap-sending-want missing=n-missing snap-id=snap-id.resp]
    =/  want-req=transfer:remo:nexus
      [/want %want dest.resp snap-id.resp]
    =.  cards
      :_  cards
      [%pass /want/[(scot %p src)]/g1 %agent [src %grubbery] %poke grubbery-transfer+!>(want-req)]
    this
    ::
      %want
    ::  Inbound want — should not arrive here (handled in on-poke).
    ~&  >>>  [%unexpected-want-in-process-transfer src]
    this
    ::
      %data
    ~?  dbg  [%data-received-from src]
    ::  a %want went out only for a snap staged on a peek to this ship:
    ::  what those snaps name is all the data we asked this ship for
    =/  want=lobes:nexus
      %+  roll  ~(val by peeks.remo)
      |=  [pk=peek:remo:nexus acc=lobes:nexus]
      ?.  &(=(ship.pk src) ?=(^ snap.pk))  acc
      :-  (~(uni in jects.acc) jects.refs.u.snap.pk)
      (~(uni in nouns.acc) nouns.refs.u.snap.pk)
    ?:  &(=(~ jects.want) =(~ nouns.want))
      ~?  dbg  [%data-unsolicited src]
      this
    (merge-transfer-data silo.resp want)
    ::
      %veto
    ::  Remote peek was blocked by weir. Discharge matching peeks.
    ::
    ~&  >>  [%veto-received-from src dest=dest.resp]
    =/  vetoed=(list [[=rail:tarball =wire] =peek:remo:nexus])
      %+  skim  ~(tap by peeks.remo)
      |=  [[=rail:tarball =wire] pk=peek:remo:nexus]
      &(=(ship.pk src) =(dest.pk dest.resp))
    %+  roll  vetoed
    |=  [[[=rail:tarball =wire] pk=peek:remo:nexus] sat=_this]
    =.  peeks.remo.sat  (~(del by peeks.remo.sat) [rail wire])
    (enqu-take:sat rail ~ ~ %peek wire [%veto ~])
    ::
      %miss
    ::  Remote snap expired before want arrived. Discharge affected
    ::  peeks as %miss so callers can retry.
    ::
    ~&  >>  [%miss-received-from src]
    =/  stale=(list [[=rail:tarball =wire] =peek:remo:nexus])
      %+  skim  ~(tap by peeks.remo)
      |=  [[* *] pk=peek:remo:nexus]
      =(ship.pk src)
    |-
    ?~  stale  this
    =/  [key=[=rail:tarball =wire] pk=peek:remo:nexus]  i.stale
    =.  this  (enqu-take rail.key ~ ~ %peek wire.key [%miss ~])
    =.  peeks.remo  (~(del by peeks.remo) key)
    $(stale t.stale)
    ::
      %pack
    ::  Routed to +process-pack in +take-remote-transfer; unreachable.
    this
  ==
::  Subscription wave from remote watcher. Translate dest back to
::  namespaced lane and deliver %news to local watchers.
::
++  process-intake
  |=  [src=@p resp=intake:remo:nexus]
  ^+  this
  ~?  dbg  [%wave-received-from src dest=dest.resp]
  =/  ns-lane=lane:tarball
    =/  prefix=path  /sys/ames/ships/[(scot %p src)]/root
    ?-(-.dest.resp %& [%& (weld prefix path.p.dest.resp) name.p.dest.resp], %| [%| (weld prefix p.dest.resp)])
  =/  watchers=subscribers:nexus  (fwd-get ns-lane)
  =.  this
    %-  ~(rep by watchers)
    |=  [[watcher=rail:tarball =wire blot=(unit blot:tarball)] acc=_this]
    ::  self-heal: a watcher whose grub no longer exists is a leaked
    ::  subscription; drop it instead of delivering
    ?~  (peek-grub-now watcher)
      (sub-del:acc ns-lane watcher)
    (enqu-take:acc watcher ~ ~ %news wire wave.resp ~)
  ::  nobody watches this lane anymore: unsubscribe from the source,
  ::  so cross-ship cleanup rides the delivery path the same way
  ::  local self-heal does
  ?.  =(~ (fwd-get ns-lane))  this
  =/  req=load:remo:nexus  [[wire.resp dest.resp] %drop ~]
  =.  cards
    :_  cards
    [%pass /drop/[(scot %p src)]/g1 %agent [src %grubbery] %poke grubbery-load+!>(req)]
  this
::  +abet: run the take queue dry, then return cards and state
::
++  abet
  ::  Drain the take queue. No restart cap: nothing re-enqueues a fiber's
  ::  own start take any more, so the loop this used to contain cannot
  ::  form. A crash or a %fail bangs the grub (see +process-do-next), and
  ::  it is rebuilt only when a later take needs it.
  ::
  ::  +take-budget takes at most, then stop: the rest go to `owed`, and a
  ::  behn wake drains them in their own event with their own loom. A
  ::  cascade -- a take that queues takes that queue takes -- otherwise
  ::  spends one event's loom with nothing reclaimed until it returns.
  ::  The cut is only ever BETWEEN takes, since handling one is atomic.
  =|  done=@ud
  |-
  ::  halted: park whatever is live and schedule NOTHING. Nothing is
  ::  discarded and nobody is nacked -- the queue stays exactly where the
  ::  halt found it, and the kernel's own eyre routes keep answering,
  ::  which is the whole point of the flag. The wake deliberately does
  ::  not go out here: the branch below would otherwise promise a drain
  ::  that a halted kernel refuses to do, waking the ship forever.
  ::  Resume clears the flag, and then that branch schedules the drain.
  ?:  halt
    ::  counted before any test: ?=(^ takes) would narrow a recursive
    ::  type out of nesting under `to`, which is a mull-grow.
    =/  live=(list take:nexus)  ~(tap to takes)
    ~?  &(tak (gth (lent live) 0))
      "abet: halted, parking {<(lent live)>} takes"
    =.  owed  (~(gas to owed) live)
    [(flop cards) state]
  ?:  =(~ takes)
    ?:  =(~ owed)
      ::  one line per EVENT, not per batch: every poke, request, sign and
      ::  wake ends here. Under +dbg, where per-event traces belong.
      ~?  tak  "abet: 0 takes left, stopping until next input"
      [(flop cards) state]
    ::  owed work and nothing live: make sure a wake is coming for it, so
    ::  parked takes can never be stranded by an event that ends quiet.
    ~?  tak  "abet: {<(lent ~(tap to owed))>} takes owed, waking to drain"
    =.  cards
      :_  cards
      [%pass /behn/drain %arvo %b %wait (add now.bowl take-pause)]
    [(flop cards) state]
  ?:  =(done (max 1 take-budget))
    ::  budget spent with takes still queued: park them and ask behn for
    ::  another event. Every completed operation is already in the
    ::  namespace, so stopping here leaves consistent state.
    =/  left=@ud  (lent ~(tap to takes))
    ~?  tak  "abet: suspending with {<left>} takes left"
    =.  owed  (~(gas to owed) ~(tap to takes))
    =.  cards
      :_  cards
      [%pass /behn/drain %arvo %b %wait (add now.bowl take-pause)]
    [(flop cards) state]
  =^  [here=rail:tarball =take:fiber:nexus]  takes  ~(get to takes)
  =.  this  (process-take here take)
  $(done +(done))
::  Drop hist entries matching a lose spec: the entries are DELETED and
::  their silo refs released. Absence at a cass is the terminal state; a
::  dropped top gets a fresh absence above it so the file reads as gone
::  at a new number. (A tomb that carries the hash of what was dropped,
::  the way remote scry's does, is a later addition; see roadmap.)
::
++  drop-hist
  |=  [here=rail:tarball =lose:nexus]
  ^+  this
  =/  old-born=born:nexus  born
  ::  no history at this rail: nothing to drop. A +need here crashed the
  ::  whole dart, which banged the fiber that sent it -- a caller naming
  ::  the wrong rail took out the grub that asked.
  =/  got=(unit hist:nexus)  (get-born here)
  ?~  got  this
  =/  sk=hist:nexus  u.got
  =/  entries=(list [key=cass:clay val=entry:hist:nexus])
    (tap:hon:hist:nexus sk)
  =/  kept=(list [key=cass:clay val=entry:hist:nexus])  ~
  |-
  ?~  entries
    =|  new-hist=hist:nexus
    =.  new-hist
      |-
      ?~  kept  new-hist
      $(kept t.kept, new-hist (put:hon:hist:nexus new-hist key.i.kept val.i.kept))
    =.  this  (put-born here new-hist)
    =.  vale  (gc-vale-cache vale bins)
    ::  a dropped top changes what the file reads as, so the trees roll
    ::  up and watchers hear of it like any write. Dropping only older
    ::  entries changes nothing anyone reads.
    ?:  =((top:hist:nexus sk) (top:hist:nexus new-hist))  this
    (propagate old-born here)
  =/  drop=?
    ?-    -.lose
        %pick
      (~(has in cass.lose) key.i.entries)
        %date
      ?&  (fall (bind from.lose |=(d=@da (gte da.key.i.entries d))) %.y)
          (fall (bind to.lose |=(d=@da (lte da.key.i.entries d))) %.y)
      ==
        %numb
      ?&  (fall (bind from.lose |=(n=@ud (gte ud.key.i.entries n))) %.y)
          (fall (bind to.lose |=(n=@ud (lte ud.key.i.entries n))) %.y)
      ==
    ==
  ::  THE LIVE TOP IS NEVER DROPPED. %lose prunes history; deleting
  ::  the thing is +cull's job. A fold already refuses this and the two
  ::  must not diverge -- that divergence is what made +delete and
  ::  +settle disagree in the first place.
  ?:  &(drop !=(key.i.entries (fall (top:hist:nexus sk) key.i.entries)))
    =.  silo
      =/  pv=pace:hist:nexus  pace.val.i.entries
      (~(drop-ject si:nexus silo) lobe.pv)
    $(entries t.entries)
  $(entries t.entries, kept [i.entries kept])
::  Drop fold hist entries matching a lose spec: the entries are DELETED,
::  their silo refs released (which frees the entry's merkle tree if
::  nothing else owns it). The live top entry is never deleted — the
::  current tree must survive — but a matched top is DEMOTED: pace back
::  to %temp, tags cleared, lobe and refs intact.
::  Metadata + silo only: the current pace lobe is untouched, so no
::  rollup — write the node back directly.
::
++  drop-fold-hist
  |=  [pax=path =lose:nexus]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) pax)
  ?~  node  this
  =/  sk=hist:nexus  fold.u.node
  =/  top=(unit cass:clay)  (top:hist:nexus sk)
  =/  entries=(list [key=cass:clay val=entry:hist:nexus])
    (tap:hon:hist:nexus sk)
  =/  kept=(list [key=cass:clay val=entry:hist:nexus])  ~
  |-
  ?~  entries
    =|  new-hist=hist:nexus
    =.  new-hist
      |-
      ?~  kept  new-hist
      $(kept t.kept, new-hist (put:hon:hist:nexus new-hist key.i.kept val.i.kept))
    =.  born  (~(put of born) pax u.node(fold new-hist))
    =.  vale  (gc-vale-cache vale bins)
    this
  =/  match=?
    ?-    -.lose
        %pick
      (~(has in cass.lose) key.i.entries)
        %date
      ?&  (fall (bind from.lose |=(d=@da (gte da.key.i.entries d))) %.y)
          (fall (bind to.lose |=(d=@da (lte da.key.i.entries d))) %.y)
      ==
        %numb
      ?&  (fall (bind from.lose |=(n=@ud (gte ud.key.i.entries n))) %.y)
          (fall (bind to.lose |=(n=@ud (lte ud.key.i.entries n))) %.y)
      ==
    ==
  ?.  match
    $(entries t.entries, kept [i.entries kept])
  ?:  =(`key.i.entries top)
    ::  matched top: demote to %temp and clear tags, keep the tree
    =/  pv=pace:hist:nexus  pace.val.i.entries
    =/  demoted=pace:hist:nexus
      [%temp lobe.pv]
    $(entries t.entries, kept [[key.i.entries [demoted ~]] kept])
  =.  silo
    =/  pv=pace:hist:nexus  pace.val.i.entries
    (~(drop-ject si:nexus silo) lobe.pv)
  $(entries t.entries)
::  Set gain flag on a lane: single file or recursive on directory.
::  Rewrites each file's leaf ject with the new gain flag, then rolls
::  the trees up and notifies, as any write does. Without the rollup a
::  parent tree kept naming the old leaf, so the file and its directory
::  disagreed and nobody watching heard of it. The trees roll up once
::  per directory, deepest first, not once per file.
::
++  set-gain-lane
  |=  [=lane:tarball flag=?]
  ^+  this
  ?-    -.lane
      %&
    ::  File: set gain on the leaf ject at this rail
    =/  here=rail:tarball  p.lane
    =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
      (~(get of born) path.here)
    ?~  node  this
    =/  fh=(unit hist:nexus)  (~(get by file.u.node) name.here)
    ?~  fh  this
    =/  got=(unit [key=cass:clay val=entry:hist:nexus])
      (ram:hon:hist:nexus u.fh)
    ?~  got  this
    =/  jot  (~(get by jects.silo) lobe.pace.val.u.got)
    ?~  jot  this
    ?.  ?=(%leaf -.ject.u.jot)  this
    ?:  =(gain.leaf.ject.u.jot flag)  this
    ::  Rewrite leaf ject with new gain flag.
    ::
    ::  The new leaf goes IN before the old ref is dropped. Both name the
    ::  same content noun, and the gain flag changes the leaf's hash, so
    ::  they are two jects over one noun. Dropping first takes the old
    ::  leaf's refs to zero, which deletes it and drops the noun with it;
    ::  +put-ject then bumps a ref on a lobe that is gone, and +bump-ref
    ::  on an absent noun returns the silo unchanged. The file's content
    ::  was collected and the new leaf named nothing -- quietly, with no
    ::  bang and no crash. Putting first holds the noun throughout.
    =/  new-leaf=leaf:nexus  leaf.ject.u.jot(gain flag)
    =/  [new-jobe=jobe:nexus new-silo=silo:nexus]
      (~(put-ject si:nexus silo) [%leaf new-leaf])
    =.  silo  new-silo
    =.  silo  (~(drop-ject si:nexus silo) lobe.pace.val.u.got)
    ::  Update hist to point to new ject lobe
    =/  =pace:hist:nexus  ?:(flag [%firm new-jobe] [%temp new-jobe])
    =/  new-hist=hist:nexus
      (put-pace:hist:nexus u.fh key.u.got pace)
    =.  this  (put-born here new-hist)
    this
      %|
    ::  Directory: set the DIRECTORY'S OWN gain -- that is the policy
    ::  new files inherit (+fold-gain reads it) -- then sweep what is
    ::  already inside, so existing files match the new policy too.
    =.  this  (set-fold-gain p.lane flag)
    =/  sub-ball=ball:tarball  (peek-ball-now p.lane)
    =/  entries=(list [pax=path lp=lump:tarball])  ~(tap of sub-ball)
    |-
    ?~  entries  this
    =/  files=(list @ta)  ~(tap in ~(key by contents.lp.i.entries))
    |-
    ?~  files  ^$(entries t.entries)
    =.  this  (set-gain-lane &+[(weld p.lane pax.i.entries) i.files] flag)
    $(files t.files)
  ==
::  Promote current hist entry to %firm at a rail, with optional tags.
::
++  firm-hist
  |=  [here=rail:tarball tags=(set @t)]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) path.here)
  ?~  node  this
  =/  fh=(unit hist:nexus)  (~(get by file.u.node) name.here)
  ?~  fh  this
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus u.fh)
  ?~  got  this
  ?-    -.pace.val.u.got
      %firm
    ?:  =(tags tags.val.u.got)  this
    =/  new-hist=hist:nexus
      (put:hon:hist:nexus u.fh key.u.got val.u.got(tags (~(uni in tags.val.u.got) tags)))
    =.  this  (put-born here new-hist)
    this
      %temp
    =/  new-hist=hist:nexus
      (put:hon:hist:nexus u.fh key.u.got [[%firm lobe.pace.val.u.got] tags])
    =.  this  (put-born here new-hist)
    this
  ==
::  Promote current fold hist entry to %firm at a path.
::  Metadata-only: the pace lobe is untouched, so no rollup or
::  silo changes — write the node back directly.
::
++  firm-fold
  |=  [pax=path tags=(set @t)]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) pax)
  ?~  node  this
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  this
  ?-    -.pace.val.u.got
      %firm
    ?:  =(tags tags.val.u.got)  this
    =/  new-hist=hist:nexus
      (put:hon:hist:nexus fold.u.node key.u.got val.u.got(tags (~(uni in tags.val.u.got) tags)))
    =.  born  (~(put of born) pax u.node(fold new-hist))
    this
      %temp
    =/  new-hist=hist:nexus
      (put:hon:hist:nexus fold.u.node key.u.got [[%firm lobe.pace.val.u.got] tags])
    =.  born  (~(put of born) pax u.node(fold new-hist))
    this
  ==
::  Set tags on a fold hist entry at a path.
::
++  tag-fold
  |=  [pax=path cas=(unit case:nexus) tags=(set @t)]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) pax)
  ?~  node  this
  =/  target=(unit cass:clay)
    ?~  cas  (top:hist:nexus fold.u.node)
    =/  cp  (resolve-case:nexus u.cas fold.u.node)
    ?~(cp ~ `cass.u.cp)
  ?~  target  this
  =/  new-hist=hist:nexus  (tag:hist:nexus fold.u.node u.target tags)
  =.  born  (~(put of born) pax u.node(fold new-hist))
  this
::  Set tags on the current hist entry at a rail.
::
++  tag-hist
  |=  [here=rail:tarball cas=(unit case:nexus) tags=(set @t)]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) path.here)
  ?~  node  this
  =/  fh=(unit hist:nexus)  (~(get by file.u.node) name.here)
  ?~  fh  this
  =/  target=(unit cass:clay)
    ?~  cas  (top:hist:nexus u.fh)
    =/  cp  (resolve-case:nexus u.cas u.fh)
    ?~(cp ~ `cass.u.cp)
  ?~  target  this
  =/  new-hist=hist:nexus  (tag:hist:nexus u.fh u.target tags)
  =.  this  (put-born here new-hist)
  this
::  Find all [rail cass] pairs in a subtree whose hist contains a lobe
::
++  seek-lobe
  |=  [=lane:tarball target=nobe:nexus]
  ^-  (list [=rail:tarball =cass:clay])
  ?-    -.lane
      %&
    ::  Single file: check its hist
    =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
      (~(get of born) path.p.lane)
    ?~  node  ~
    =/  sk=(unit hist:nexus)  (~(get by file.u.node) name.p.lane)
    ?~  sk  ~
    (match-hist p.lane u.sk target)
      %|
    ::  Directory: walk all files in born subtree
    =/  sub-born=born:nexus  (~(dip of born) p.lane)
    =/  nodes=(list [pax=path fold=hist:nexus file=(map @ta hist:nexus)])
      ~(tap of sub-born)
    (seek-nodes p.lane nodes target)
  ==
::
++  seek-nodes
  |=  [base=path nodes=(list [pax=path fold=hist:nexus file=(map @ta hist:nexus)]) target=nobe:nexus]
  ^-  (list [=rail:tarball =cass:clay])
  ?~  nodes  ~
  =/  files=(list [@ta hist:nexus])  ~(tap by file.i.nodes)
  =/  hits=(list [=rail:tarball =cass:clay])
    (seek-files base pax.i.nodes files target)
  (weld hits $(nodes t.nodes))
::
++  seek-files
  |=  [base=path pax=path files=(list [@ta hist:nexus]) target=nobe:nexus]
  ^-  (list [=rail:tarball =cass:clay])
  ?~  files  ~
  =/  hits=(list [=rail:tarball =cass:clay])
    (match-hist [(weld base pax) -.i.files] +.i.files target)
  (weld hits $(files t.files))
::
::  match-hist: find hist entries whose leaf ject contains target noun-lobe
++  match-hist
  |=  [here=rail:tarball =hist:nexus target=nobe:nexus]
  ^-  (list [=rail:tarball =cass:clay])
  %+  murn  (tap:hon:hist:nexus hist)
  |=  [key=cass:clay val=entry:hist:nexus]
  =/  jot  (~(get by jects.silo) lobe.pace.val)
  ?~  jot  ~
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%leaf -.jt)  ~
  ?.  =(lobe.leaf.jt target)  ~
  `[here key]
::
++  emit-card
  |=  =card
  this(cards [card cards])
::
++  emit-cards
  |=  cadz=(list card)
  this(cards (welp (flop cadz) cards))
::
::  +resume-owed: move the parked takes back into the live queue. +abet
::  does the draining, so this is the whole of it.
::
++  resume-owed
  ^+  this
  ?:  =(~ owed)  this
  =/  back=(list take:nexus)  ~(tap to owed)
  ~?  tak  "abet: resuming with {<(lent back)>} takes left"
  =.  owed  ~
  |-  ^+  this
  ?~  back  this
  ::  a $take is [here [give in]], which is +enqu-take's sample exactly
  $(back t.back, this (enqu-take i.back))
::
++  enqu-take
  |=  [here=rail:tarball give=(unit give:nexus) in=(unit pend:fiber:nexus)]
  this(takes (~(put to takes) [here give in]))
::  Validate a noun using a vale gate $-(* vase)
::
++  validate-vase
  |=  [vale=$-(* vase) noun=*]
  ^-  (each vase tang)
  (~(mule vi %.n) |.((vale noun)))
::  Find the code nexus governing a given path.
::  Walks up ancestors, checking if any immediate child is in the code map.
::  Code namespace governance
::
::  Every path is governed by the code namespaces in code-candidates
::  order: its sibling /code, then each ancestor's, ending at root
::  /code. Resolution of a mark or nexus walks that list and takes the
::  first namespace that has the artifact — a closer namespace shadows
::  a farther one, root /code is the fallback for everyone. An artifact
::  is addressed by its SOURCE RAIL (source-rail:tarball turns a blot
::  or neck into one); a lode's keys map source rails to build keys,
::  and bins holds the artifacts by key.
::
::  +find-code-ns: find the /code namespace governing a path
::
++  find-code-ns
  |=  pax=path
  ^-  (unit fold:tarball)
  =/  cands=(list fold:tarball)  (code-candidates:tarball pax)
  |-
  ?~  cands  ~
  ?:  (~(has by code) i.cands)  `i.cands
  $(cands t.cands)
::  +resolve-built: the compiled artifact for a mark (%mar) or nexus
::  (%nex) at address `addr` (a blot or neck rail), resolved from `pax`
::  by walking code-candidates. ~ if no candidate has it.
::
++  resolve-built
  |=  [pax=path kind=?(%mar %nex) addr=rail:tarball]
  ^-  (unit [namespace=fold:tarball source=rail:tarball ckey=@uv =built:nexus])
  =/  src=rail:tarball  (source-rail:tarball kind addr)
  =/  cands=(list fold:tarball)  (code-candidates:tarball pax)
  |-
  ?~  cands  ~
  =/  ns=(unit lode:nexus)  (~(get by code) i.cands)
  ?~  ns  $(cands t.cands)
  =/  ckey=(unit @uv)  (~(get by keys.u.ns) src)
  ?~  ckey  $(cands t.cands)
  =/  entry=(unit [refs=@ud =built:nexus])  (~(get by bins) u.ckey)
  ?~  entry  ~
  `[i.cands src u.ckey built.u.entry]
::
::  +mark-position: where a grub's mark resolves from. Its own
::  position when a marc is reachable there (a desk-local mark reads
::  from anywhere), else the reader's.
::
++  mark-position
  |=  [reader=path at=path =blot:tarball]
  ^-  path
  ?~  (resolve-built at %mar blot)  reader
  at
::
++  get-built
  |=  [pax=path kind=?(%mar %nex) addr=rail:tarball]
  ^-  (unit built:nexus)
  =/  res  (resolve-built pax kind addr)
  ?~  res  ~
  `built.u.res
::
++  get-marc
  |=  [pax=path =blot:tarball]
  ^-  marc:tarball
  =/  res=(unit [namespace=fold:tarball source=rail:tarball ckey=@uv =built:nexus])
    (resolve-built pax %mar blot)
  ?~  res
    =/  nam=@tas  (rail-to-arm:tarball blot)
    ~&  >>>  "get-marc: %{(trip nam)} not found from {(spud pax)}"
    ~|([%marc-not-found nam pax] !!)
  ?.  ?=(%vase -.built.u.res)
    =/  nam=@tas  (rail-to-arm:tarball blot)
    ~&  >>>  "get-marc: %{(trip nam)} failed (tang) from {(spud pax)}"
    ~|([%marc-failed nam pax] !!)
  !<(marc:tarball vase.built.u.res)
::
++  get-vale
  |=  [pax=path =blot:tarball]
  ^-  $-(* vase)
  vale:(get-marc pax blot)
::
::  Vale cache: check/store validation results by [lobe ckey]. The lobe
::  is the noun's sham. A caller that read the noun out of the silo
::  already holds it and passes it in (+validate-known), so only a noun
::  of unknown origin is hashed, once (gwbtc/grubbery#120).
::
::  Vale cache read: check if [lobe ckey] has been validated
::
++  vale-hit
  |=  [lob=nobe:nexus ckey=@uv]
  ^-  (unit (unit tang))
  (~(get by vale) [lob ckey])
::  Vale cache write: store validation result
::
++  vale-put
  |=  [lob=nobe:nexus ckey=@uv res=(unit tang)]
  ^+  this
  this(vale (~(put by vale) [lob ckey] res))
::  Check vale cache for a prior validation result.
::  Returns ~ on miss, [~ (each vase tang)] on hit.
::  On cached success, reconstructs vase from marc type + noun.
::
++  check-vale-cache
  |=  [pax=path =blot:tarball noun=* lob=nobe:nexus]
  ^-  (unit (each vase tang))
  =/  built-res  (resolve-built pax %mar blot)
  ?~  built-res  ~
  =/  hit  (vale-hit lob ckey.u.built-res)
  ?~  hit  ~
  ?^  u.hit  `|+u.u.hit
  ?.  ?=(%vase -.built.u.built-res)  ~
  =/  marc-res=(each marc:tarball tang)
    (mule |.(!<(marc:tarball vase.built.u.built-res)))
  ?.  ?=(%& -.marc-res)  ~
  `&+[type:p.marc-res noun]
::
++  cache-validation
  |=  [pax=path =blot:tarball lob=nobe:nexus res=(each * tang)]
  ^+  this
  ::  Only cache silo-resident nouns. One-shot payloads (pokes, http
  ::  bodies) sham to a key that can never recur, so caching them
  ::  only grows the map. Recorded grubs get their entry from +record.
  ?.  (~(has by nouns.silo) lob)  this
  =/  built-res  (resolve-built pax %mar blot)
  ?~  built-res  this
  (vale-put lob ckey.u.built-res ?:(?=(%& -.res) ~ `p.res))
::  Validate a noun against its mark, using the cache if possible.
::  Caches the result on miss. Returns validated vase or error tang.
::
++  validate-cached
  |=  [pax=path =blot:tarball noun=*]
  ^-  [(each vase tang) _this]
  =/  lob=nobe:nexus  (sham noun)
  =/  cached  (check-vale-cache pax blot noun lob)
  ?^  cached  [u.cached this]
  =/  res=(each vase tang)  (validate-noun pax blot noun)
  [res (cache-validation pax blot lob res)]
::  Validate a silo noun whose lobe the caller holds: a cache hit costs
::  a lookup, not a hash of the noun. Read-only, for paths that cannot
::  thread state (peek hydration); a miss validates without caching,
::  as those paths always did.
::
++  validate-known
  |=  [pax=path =blot:tarball noun=* lob=nobe:nexus]
  ^-  (each sage:tarball tang)
  =/  cached  (check-vale-cache pax blot noun lob)
  ?~  cached  (validate-bask pax [blot noun])
  ?:  ?=(%| -.u.cached)  |+p.u.cached
  &+[blot p.u.cached]
::
++  get-tube
  |=  [pax=path =bars:tarball]
  ^-  tube:clay
  =/  via-grow=(each tube:clay tang)
    (~(mule vi %.n) |.((grow:(get-marc pax a.bars) b.bars)))
  ?:  ?=(%& -.via-grow)  p.via-grow
  (grab:(get-marc pax b.bars) a.bars)
::  Validate file content via compiled marc
::
++  validate-noun
  |=  [pax=path =blot:tarball noun=*]
  ^-  (each vase tang)
  =/  res  (resolve-built pax %mar blot)
  ?^  res
    ?.  ?=(%vase -.built.u.res)
      =/  nam=@tas  (rail-to-arm:tarball blot)
      |+~[leaf+"validate-noun: marc for %{(trip nam)} failed at {(spud pax)}"]
    =/  nam=@tas  (rail-to-arm:tarball blot)
    =/  marc-res=(each marc:tarball tang)
      ~|  [%validate-noun %marc-extract-failed nam pax]
      (mule |.(!<(marc:tarball vase.built.u.res)))
    ?:  ?=(%| -.marc-res)
      |+[leaf+"validate-noun: marc for %{(trip nam)} broke at {(spud pax)}" p.marc-res]
    ::  computing the marc's arms runs +build-vale's slap against the
    ::  stored artifact. For some artifacts that slap crashes (-find),
    ::  and an unguarded crash here kills the whole event. Trap both
    ::  arm computations so a bad artifact reads as a validation error
    ::  carrying the real trace instead.
    =/  vale-gate=(each $-(* vase) tang)
      (~(mule vi %.n) |.(vale:p.marc-res))
    ?:  ?=(%| -.vale-gate)
      |+[leaf+"validate-noun: vale build for %{(trip nam)} crashed at {(spud pax)}" p.vale-gate]
    =/  val-res=(each vase tang)
      (validate-vase p.vale-gate noun)
    ?:  ?=(%| -.val-res)  val-res
    =/  typ=(each type tang)
      (~(mule vi %.n) |.(type:p.marc-res))
    ?:  ?=(%| -.typ)
      |+[leaf+"validate-noun: type build for %{(trip nam)} crashed at {(spud pax)}" p.typ]
    &+[p.typ noun]
  =/  nam=@tas  (rail-to-arm:tarball blot)
  |+~[leaf+"validate-noun: no marc for %{(trip nam)} at {(spud pax)}"]
::  Validate a sage at sandbox boundary
::  Used when data crosses a weir filter from untrusted source.
::
++  validate-sage
  |=  [pax=path =sage:tarball]
  ^-  (each sage:tarball tang)
  =/  result=(each vase tang)
    (validate-noun pax p.sage q.q.sage)
  ?:  ?=(%| -.result)
    result
  &+[p.sage p.result]
::  Validate sang: re-validate noun through its mark.
::  Boom (%| reus) is re-tried; success heals it.
::
++  validate-sang
  |=  [pax=path =sang:tarball]
  ^-  sang:tarball
  =/  noun=*  (sang-noun:tarball sang)
  =/  res=(each vase tang)  (validate-noun pax p.sang noun)
  ?:  ?=(%| -.res)
    [p.sang %| [p.res noun]]
  [p.sang %& p.res]
::  Validate a bask (blot + noun) into a sage.
::  Used when reading historical data from the silo.
::
++  validate-bask
  |=  [pax=path =bask:tarball]
  ^-  (each sage:tarball tang)
  =/  res=(each vase tang)  (validate-noun pax p.bask q.bask)
  ?:  ?=(%| -.res)  res
  &+[p.bask p.res]
::  Look up gain flag for a file from its current leaf ject.
::  Returns %.n if file doesn't exist or has no leaf ject.
::
++  lookup-gain
  |=  here=rail:tarball
  ^-  ?
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) path.here)
  ?~  node  %.n
  =/  fh=(unit hist:nexus)  (~(get by file.u.node) name.here)
  ?~  fh  %.n
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus u.fh)
  ?~  got  %.n
  =/  jot  (~(get by jects.silo) lobe.pace.val.u.got)
  ?~  jot  %.n
  ?.  ?=(%leaf -.ject.u.jot)  %.n
  gain.leaf.ject.u.jot
::  Peek a single file by ject-lobe.  Looks up the leaf ject in silo,
::  fetches the raw noun, validates via vale cache, returns sang.
::
::  TODO: a grub under a desk read from OUTSIDE the desk comes back as a
::  boom, "mark not in bins", while the desk's own code resolves the mark
::  fine (seen 2026-10-02 on the wallet desk's stores: every one read as a
::  boom from the mcp tools instance, and copied fine as a raw noun). The
::  leaf's recorded namespace is what the lookup below trusts; when that
::  record is stale or `/`, the fallback resolves against the wrong place.
::  Resolve the marc from the GRUB's position (code-candidates of its own
::  path), not from the record, and keep the record as a cache only. Until
::  then a reader that cannot build the vase should be told so distinctly
::  rather than handed a boom indistinguishable from bad data.
::
++  peek-grub
  |=  [at=path =jobe:nexus]
  ^-  (unit sang:tarball)
  =/  jot  (~(get by jects.silo) jobe)
  ?~  jot  ~
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%leaf -.jt)  ~
  =/  raw  (~(get si:nexus silo) lobe.leaf.jt)
  ?~  raw  ~
  =/  =blot:tarball  blot.leaf.jt
  ::  resolve the mark fresh from the current build at this position; the
  ::  ckey and namespace are derived here, never read off the leaf
  =/  res  (resolve-built at %mar blot)
  ?~  res
    `[blot %| [~[leaf+"peek-grub: mark not resolvable {<blot>} from {(spud at)}"] u.raw]]
  =/  ckey=@uv  ckey.u.res
  =/  hit  (vale-hit lobe.leaf.jt ckey)
  ?.  ?=(%vase -.built.u.res)
    `[blot %| [~[leaf+"peek-grub: mark not a vase {<blot>} ckey={<ckey>}"] u.raw]]
  =/  marc-res=(each marc:tarball tang)
    (mule |.(!<(marc:tarball vase.built.u.res)))
  ?:  ?=(%| -.marc-res)
    `[blot %| [(weld ~[leaf+"peek-grub: marc extraction failed {<blot>}"] p.marc-res) u.raw]]
  ?^  hit
    ::  Cache hit: valid → reconstruct vase from marc type
    ?^  u.hit  `[blot %| [u.u.hit u.raw]]
    `[blot %& type:p.marc-res u.raw]
  ::  Cache miss: validate via marc
  =/  val-res=(each vase tang)
    (~(mule vi %.n) |.((vale:p.marc-res u.raw)))
  ?:  ?=(%| -.val-res)  `[blot %| [p.val-res u.raw]]
  `[blot %& p.val-res]
::  Peek a ball subtree by ject-lobe.  If the lobe is a tree ject,
::  recurse into fil (leaf children) and dir (tree children).
::
++  peek-ball
  |=  [at=path =jobe:nexus]
  ^-  ball:tarball
  =/  jot  (~(get by jects.silo) jobe)
  ?~  jot  *ball:tarball
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%tree -.jt)  *ball:tarball
  =/  nek=(unit neck:tarball)  nek.tree.jt
  =/  contents=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    %-  ~(gas by *(map @ta [=sang:tarball gain=? bang=(unit tang)]))
    %+  murn  ~(tap by fil.tree.jt)
    |=  [name=@ta =jobe:nexus]
    ^-  (unit [@ta [=sang:tarball gain=? bang=(unit tang)]])
    =/  got  (peek-grub at jobe)
    ?~  got  ~
    =/  leaf-jot  (~(get by jects.silo) jobe)
    =/  leaf-gain=?
      ?~  leaf-jot  %.n
      ?.  ?=(%leaf -.ject.u.leaf-jot)  %.n
      gain.leaf.ject.u.leaf-jot
    =/  leaf-bang=(unit tang)
      ?~  leaf-jot  ~
      ?.  ?=(%leaf -.ject.u.leaf-jot)  ~
      ?~  bang.leaf.ject.u.leaf-jot  ~
      =/  tn  (~(get si:nexus silo) u.bang.leaf.ject.u.leaf-jot)
      ?~  tn  ~
      `!<(tang [-:!>(*tang) u.tn])
    `[name u.got leaf-gain leaf-bang]
  ::  Resolve directory-level bang
  =/  dir-bang=(unit tang)
    ?~  bang.tree.jt  ~
    =/  tn  (~(get si:nexus silo) u.bang.tree.jt)
    ?~  tn  ~
    `!<(tang [-:!>(*tang) u.tn])
  =/  =lump:tarball  [nek ~ gain.tree.jt dir-bang contents]
  =/  sub-dirs=(map @ta ball:tarball)
    %-  ~(gas by *(map @ta ball:tarball))
    %+  turn  ~(tap by dir.tree.jt)
    |=  [name=@ta =jobe:nexus weir=(unit weir:tarball)]
    ^-  [@ta ball:tarball]
    =/  child=ball:tarball  (peek-ball (snoc `path`at name) jobe)
    =/  child-fil=lump:tarball  (fall fil.child [~ ~ %.n ~ ~])
    [name child(fil `child-fil(weir weir))]
  [`lump sub-dirs]
::  Peek bole: raw nouns, no vase construction or bang resolution.
::
++  peek-bole
  |=  =jobe:nexus
  ^-  bole:tarball
  =/  jot  (~(get by jects.silo) jobe)
  ?~  jot  *bole:tarball
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%tree -.jt)  *bole:tarball
  =/  nek=(unit neck:tarball)  nek.tree.jt
  =/  contents=(map @ta [=bask:tarball gain=?])
    %-  ~(gas by *(map @ta [=bask:tarball gain=?]))
    %+  murn  ~(tap by fil.tree.jt)
    |=  [name=@ta =jobe:nexus]
    ^-  (unit [@ta [=bask:tarball gain=?]])
    =/  leaf-jot  (~(get by jects.silo) jobe)
    ?~  leaf-jot  ~
    ?.  ?=(%leaf -.ject.u.leaf-jot)  ~
    =/  raw  (~(get si:nexus silo) lobe.leaf.ject.u.leaf-jot)
    ?~  raw  ~
    =/  =blot:tarball  blot.leaf.ject.u.leaf-jot
    =/  leaf-gain=?  gain.leaf.ject.u.leaf-jot
    `[name [blot u.raw] leaf-gain]
  =/  weir=(unit weir:nexus)  ~
  =/  =pulp:tarball  [nek weir gain.tree.jt contents]
  =/  sub-dirs=(map @ta bole:tarball)
    %-  ~(gas by *(map @ta bole:tarball))
    %+  turn  ~(tap by dir.tree.jt)
    |=  [name=@ta =jobe:nexus weir=(unit weir:tarball)]
    ^-  [@ta bole:tarball]
    [name (peek-bole jobe)]
  [`pulp sub-dirs]
::
++  peek-bole-now
  |=  =fold:tarball
  ^-  bole:tarball
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  *bole:tarball
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  *bole:tarball
  ::  a culled directory is gone, however much of it born still holds
  ?:  (~(gone-fold pk:nexus peak) fold key.u.got)  *bole:tarball
  =/  =pace:hist:nexus  pace.val.u.got
  (peek-bole lobe.pace)
::  Shallow peek: resolve files at this level, subdirs as empty balls.
::  No recursion — O(files at this level) instead of O(all files).
::
++  peek-ball-shallow
  |=  [at=path =jobe:nexus]
  ^-  ball:tarball
  =/  jot  (~(get by jects.silo) jobe)
  ?~  jot  *ball:tarball
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%tree -.jt)  *ball:tarball
  =/  nek=(unit neck:tarball)  nek.tree.jt
  =/  contents=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    %-  ~(gas by *(map @ta [=sang:tarball gain=? bang=(unit tang)]))
    %+  murn  ~(tap by fil.tree.jt)
    |=  [name=@ta =jobe:nexus]
    ^-  (unit [@ta [=sang:tarball gain=? bang=(unit tang)]])
    =/  got  (peek-grub at jobe)
    ?~  got  ~
    =/  leaf-jot  (~(get by jects.silo) jobe)
    =/  leaf-gain=?
      ?~  leaf-jot  %.n
      ?.  ?=(%leaf -.ject.u.leaf-jot)  %.n
      gain.leaf.ject.u.leaf-jot
    =/  leaf-bang=(unit tang)
      ?~  leaf-jot  ~
      ?.  ?=(%leaf -.ject.u.leaf-jot)  ~
      ?~  bang.leaf.ject.u.leaf-jot  ~
      =/  tn  (~(get si:nexus silo) u.bang.leaf.ject.u.leaf-jot)
      ?~  tn  ~
      `!<(tang [-:!>(*tang) u.tn])
    `[name u.got leaf-gain leaf-bang]
  =/  dir-bang=(unit tang)
    ?~  bang.tree.jt  ~
    =/  tn  (~(get si:nexus silo) u.bang.tree.jt)
    ?~  tn  ~
    `!<(tang [-:!>(*tang) u.tn])
  =/  =lump:tarball  [nek ~ gain.tree.jt dir-bang contents]
  ::  Preserve parent-owned weir on children (content left empty for shallow)
  =/  sub-dirs=(map @ta ball:tarball)
    %-  ~(gas by *(map @ta ball:tarball))
    %+  turn  ~(tap by dir.tree.jt)
    |=  [name=@ta =jobe:nexus weir=(unit weir:tarball)]
    ^-  [@ta ball:tarball]
    [name [`[~ weir %.n ~ ~] ~]]
  [`lump sub-dirs]
::  Peek the current sang at a rail (born lookup + peek-grub).
::
::  +grub-lives: does a grub currently exist — the hist walk from
::  +peek-grub-now without the silo fetch, for existence gates on
::  hot paths
::
++  grub-lives
  |=  =rail:tarball
  ^-  ?
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) path.rail)
  ?~  node  %.n
  =/  sok=(unit hist:nexus)  (~(get by file.u.node) name.rail)
  ?~  sok  %.n
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus u.sok)
  ?~  got  %.n
  ::  a culled path is gone, however much of it born still holds
  !(~(gone-file pk:nexus peak) rail key.u.got)
::
::  +lobe-now: the lobe of the grub at a rail, now — without fetching
::  what it names. A lobe IS the content, hashed, so it changes when and
::  only when the bytes do: it answers "which version of this is here"
::  for a reader that may already hold that version.
::
++  lobe-now
  |=  =rail:tarball
  ^-  (unit jobe:nexus)
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) path.rail)
  ?~  node  ~
  =/  sok=(unit hist:nexus)  (~(get by file.u.node) name.rail)
  ?~  sok  ~
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus u.sok)
  ?~  got  ~
  ::  a culled path is gone, however much of it born still holds:
  ::  retention keeps a gained path's record past its death, and read
  ::  as its content now it made the cull never take for a reader
  ?:  (~(gone-file pk:nexus peak) rail key.u.got)  ~
  =/  =pace:hist:nexus  pace.val.u.got
  `lobe.pace
::
++  peek-grub-now
  |=  =rail:tarball
  ^-  (unit sang:tarball)
  =/  lob=(unit jobe:nexus)  (lobe-now rail)
  ?~  lob  ~
  (peek-grub path.rail u.lob)
::  Peek the current ball at a fold (born lookup + peek-ball).
::
++  peek-ball-now
  |=  =fold:tarball
  ^-  ball:tarball
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  *ball:tarball
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  *ball:tarball
  ::  a culled directory is gone, however much of it born still holds
  ?:  (~(gone-fold pk:nexus peak) fold key.u.got)  *ball:tarball
  =/  =pace:hist:nexus  pace.val.u.got
  (peek-ball fold lobe.pace)
::  Look up a directory's weir from its parent's tree ject.
::
++  get-weir-for
  |=  =fold:tarball
  ^-  (unit weir:tarball)
  ?~  fold  ~
  =/  parent=fold:tarball  (snip `path`fold)
  =/  name=@ta  (rear fold)
  =/  parent-node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) parent)
  ?~  parent-node  ~
  =/  parent-got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.parent-node)
  ?~  parent-got  ~
  =/  =pace:hist:nexus  pace.val.u.parent-got
  =/  jot  (~(get by jects.silo) lobe.pace)
  ?~  jot  ~
  ?.  ?=(%tree -.ject.u.jot)  ~
  =/  entry  (~(get by dir.tree.ject.u.jot) name)
  ?~  entry  ~
  weir.u.entry
::  get-neck-for: the neck of the nexus rooted at fold, read straight from its
::  tree ject in born/silo — no subtree materialization (the get-weir-for
::  pattern). ~ if there's no node, no live pace, or it isn't a directory tree.
::
++  get-neck-for
  |=  =fold:tarball
  ^-  (unit neck:tarball)
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  ~
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  ~
  ::  a culled directory is gone, however much of it born still holds
  ?:  (~(gone-fold pk:nexus peak) fold key.u.got)  ~
  =/  =pace:hist:nexus  pace.val.u.got
  =/  jot  (~(get by jects.silo) lobe.pace)
  ?~  jot  ~
  ?.  ?=(%tree -.ject.u.jot)  ~
  nek.tree.ject.u.jot
::  Shallow peek: files at fold + subdir names, no recursion.
::
++  peek-ball-shallow-now
  |=  =fold:tarball
  ^-  ball:tarball
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  *ball:tarball
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  *ball:tarball
  ::  a culled directory is gone, however much of it born still holds
  ?:  (~(gone-fold pk:nexus peak) fold key.u.got)  *ball:tarball
  =/  =pace:hist:nexus  pace.val.u.got
  (peek-ball-shallow fold lobe.pace)
::  List file names at a directory (from born).
::
++  lis-born
  |=  =fold:tarball
  ^-  (list @ta)
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  ~
  ~(tap in ~(key by file.u.node))
::  List subdirectory names at a directory (from born).
::
++  lss-born
  |=  =fold:tarball
  ^-  (list @ta)
  =/  sub=born:nexus  (~(dip of born) fold)
  ~(tap in ~(key by dir.sub))
::  Validate all cages in a ball subtree, crash on failure
::
::  Validates every file in the ball through its mark's vale gate.
::
++  validate-ball
  |=  [cod=path =ball:tarball]
  ^-  [ball:tarball _this]
  =|  here=path
  |-
  =/  validated-contents=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    ?~  fil.ball  ~
    =/  files=(list [@ta [=sang:tarball gain=? bang=(unit tang)]])  ~(tap by contents.u.fil.ball)
    =|  out=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    |-
    ?~  files  out
    =/  [name=@ta =sang:tarball gain=? bang=(unit tang)]  i.files
    =/  noun=*  (sang-noun:tarball sang)
    ~|  [%validate-ball name (weld cod here) p.sang]
    =^  res=(each vase tang)  this
      (validate-cached cod p.sang noun)
    ?.  ?=(%& -.res)
      ~&  >>  "validate-ball: vale via mark %{(trip name.p.sang)} crashed for file '{(trip name)}' cod={<cod>} here={<here>}"
      $(files t.files, out (~(put by out) name [[p.sang %| [p.res noun]] gain bang]))
    $(files t.files, out (~(put by out) name [[p.sang %& p.res] gain bang]))
  =/  validated-dir=(map @ta ball:tarball)
    =/  kids=(list [@ta ball:tarball])  ~(tap by dir.ball)
    =|  out=(map @ta ball:tarball)
    |-
    ?~  kids  out
    =/  [name=@ta kid=ball:tarball]  i.kids
    =^  validated-kid  this  ^$(here (snoc here name), ball kid)
    $(kids t.kids, out (~(put by out) name validated-kid))
  :-  :_  validated-dir
      ?~  fil.ball  ~
      `u.fil.ball(contents validated-contents)
  this
::  Validate all basks in a bole subtree, producing a ball
::
::  Converts each bask (blot + noun) to sage (blot + vase) via validate-bask.
::  Used after on-load returns a bole.
::
++  validate-bole
  |=  [cod=path =bole:tarball]
  ^-  ball:tarball
  =|  here=path
  |-
  =/  validated-contents=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    ?~  fil.bole  ~
    =/  files=(list [@ta [=bask:tarball gain=?]])  ~(tap by contents.u.fil.bole)
    =|  out=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    |-
    ?~  files  out
    =/  [name=@ta =bask:tarball gain=?]  i.files
    =/  res=(each sage:tarball tang)
      ~|  [%validate-bole name (weld cod here) p.bask]
      (validate-bask (weld cod here) bask)
    ?.  ?=(%& -.res)
      ~&  >>  "validate-bole: boom {(trip name)} at {(spud (weld cod here))}"
      $(files t.files, out (~(put by out) name [[p.bask %| [p.res q.bask]] gain ~]))
    $(files t.files, out (~(put by out) name [(sage-to-sang:tarball p.res) gain ~]))
  =/  validated-dir=(map @ta ball:tarball)
    =/  kids=(list [@ta bole:tarball])  ~(tap by dir.bole)
    =|  out=(map @ta ball:tarball)
    |-
    ?~  kids  out
    =/  [name=@ta kid=bole:tarball]  i.kids
    $(kids t.kids, out (~(put by out) name ^$(here (snoc here name), bole kid)))
  :_  validated-dir
  ?~  fil.bole  ~
  `[neck.u.fil.bole weir.u.fil.bole gain.u.fil.bole ~ validated-contents]
::  +bang-pool: prepare pool for persistence
::
::  Bangs processes to crash tangs (gates can't survive reload).
::  If latest=%.n, also clears skip/next queues.
::
::  A %veto carries the wire it refused, not the dart, so a pend no
::  longer references a dart or a load and a queue survives a load
::  change on its own. Clearing is now only for the case the caller
::  asks for, not a hedge against nesting failures.
::
::  bang-pool: neutralize every running process in the pool, replacing its
::  live continuation with a %| "rebuild me" marker so on-load re-spawns it
::  from current source (a continuation can't survive a code change). `latest`:
::  %.y keeps each process's pending take-queues (in-flight work survives the
::  reload); %.n clears them too.
++  bang-pool
  |=  [=pool:nexus latest=?]
  ^-  pool:nexus
  =/  new-fil=(unit pipe:nexus)
    ?~  fil.pool  ~
    =/  =pipe:nexus  u.fil.pool
    :-  ~
    %=  pipe
      proc  %-  ~(run by proc.pipe)
             |=  =proc:fiber:nexus
             ?:  latest
               ?:  ?=(%| -.process.proc)  proc
               proc(process |+~[leaf+"saving for reload"])
             ?:  ?=(%| -.process.proc)
               proc(next ~, skip ~)
             proc(process |+~[leaf+"saving for reload"], next ~, skip ~)
    ==
  =/  new-dir=(map @ta pool:nexus)
    (~(run by dir.pool) |=(p=pool:nexus (bang-pool p latest)))
  [new-fil new-dir]
::
++  store-proc
  |=  [here=rail:tarball =proc:fiber:nexus]
  ^+  this
  =/  old=pipe:nexus  (fall (~(get of pool) path.here) *pipe:nexus)
  =/  =pipe:nexus  old(proc (~(put by proc.old) name.here proc))
  this(pool (~(put of pool) path.here pipe))
::  Bang a nexus directory — store tang on pipe + ject,
::  stay all processes under it.
::
++  bang-nexus
  |=  [dest=fold:tarball err=tang]
  ^+  this
  ::  a nexus whose code namespace is still mid-build is not broken: its
  ::  code lands with the last chunk, and +reload-changed-nexuses brings
  ::  it up then. it is marked inert the same way, without the noise; if
  ::  the finished build still cannot make it, that reload bangs aloud.
  =/  loud=?  !(building dest)
  %-  ?.(loud same (slog [leaf+"BANG nexus {(spud dest)}" err]))
  ::  Set bang on the pipe at dest
  =/  old=pipe:nexus  (fall (~(get of pool) dest) *pipe:nexus)
  =.  pool  (~(put of pool) dest old(bang `err))
  ::  Persist bang to fold ject in silo
  =.  this  (bang-fold dest err)
  ::  Bang every file under dest (set process to |+err)
  =/  sub  (peek-ball-now dest)
  ::  silently per file, one count line for the sweep: the tang printed
  ::  once above, and a nexus with a thousand grubs must not print a
  ::  thousand lines
  =/  files=(list [=rail:tarball *])  ~(tap ba:tarball sub)
  ~?  >>>  loud  "BANG nexus {(spud dest)}: {<(lent files)>} files marked"
  =/  marked=(list rail:tarball)
    %+  turn  files
    |=([=rail:tarball *] `rail:tarball`[(weld dest path.rail) name.rail])
  ::  the sweep knows its change set, so it marks everything first and
  ::  tells the ship once, the way a single write does through
  ::  +propagate. Per file it was a tree walk to the root AND a whole
  ::  namespace +diff-born-state apiece; at eight thousand files that is
  ::  what made a bang take minutes.
  ::
  ::  taken before any of it, so the one diff holds every banged file
  =/  old-born=born:nexus  born
  =.  this
    %+  roll  marked
    |=  [=rail:tarball acc=_this]
    (set-bang-at:acc rail err %.n)
  ::  one walk per directory that held a file, not one per file: the walk
  ::  goes from a directory up to the root, so distinct directories are
  ::  what it can be given -- it cannot be told a subtree.
  =.  this
    %+  roll  ~(tap in (silt (turn marked |=(=rail:tarball path.rail))))
    |=  [dir=path acc=_this]
    (record-trees:acc dir)
  =.  this  (notify old-born)
  ::  Replace all processes under dest with +stay
  (stay-all-procs dest)
::  +building: a code namespace that governs .pax has a build held open
::
++  building
  |=  pax=path
  ^-  ?
  %+  lien  (code-candidates:tarball pax)
  |=(cod=fold:tarball (~(has by held) cod))
::  Bang a file — store tang on its process and persist to ject.
::  Records trees and notifies subscribers. Loud (a file failing on
::  its own) prints the head of the tang; the line always prints.
::
++  bang-file
  |=  [here=rail:tarball err=tang]
  ^+  this
  (mark-bang here err %.y)
++  mark-bang
  |=  [here=rail:tarball err=tang loud=?]
  ^+  this
  ::  taken before the write, so the diff holds the banged file itself
  ::  and its own watchers hear of the bang, not just its parent's
  =/  old-born=born:nexus  born
  =.  this  (set-bang-at here err loud)
  =.  this  (record-trees path.here)
  (notify old-born)
::  +set-bang-at: the bang itself, telling nobody.
::
::    One file banging on its own propagates for itself (+mark-bang).
::    A whole nexus banging does not: +bang-nexus marks every file
::    under it and then walks and notifies ONCE for the lot, because
::    the change set is the most obvious thing there is -- everything
::    under dest. Per file it was a tree walk to the root and a whole
::    namespace +diff-born-state apiece, which at eight thousand files
::    is the reason a bang took minutes.
::
++  set-bang-at
  |=  [here=rail:tarball err=tang loud=?]
  ^+  this
  ~?  >>>  loud  "BANG file {(spud (snoc path.here name.here))}"
  %-  ?.(loud same (slog (scag 10 err)))
  ::  Set bang on pipe/proc
  =/  =pipe:nexus  (fall (~(get of pool) path.here) *pipe:nexus)
  =/  old=(unit proc:fiber:nexus)  (~(get by proc.pipe) name.here)
  =/  =proc:fiber:nexus
    ?~  old  [|+err ~ ~]
    [|+err next.u.old skip.u.old]
  =.  this  (store-proc here proc)
  ::  Persist bang to leaf ject in silo
  =/  sok=(unit hist:nexus)  (get-born here)
  ?~  sok  this
  =/  cas=(unit cass:clay)  (top:hist:nexus u.sok)
  ?~  cas  this
  =/  pv=(unit pace:hist:nexus)  (get-pace:hist:nexus u.sok u.cas)
  ?~  pv  this
  =/  [new-jobe=jobe:nexus new-silo=silo:nexus]
    (~(set-bang si:nexus silo) lobe.u.pv err)
  =/  new-cass=cass:clay  (~(next-cass bo:nexus now.bowl born) u.cas)
  =.  silo  new-silo
  ::  the version this one follows goes by the ordinary rule: %temp is
  ::  deleted and its ject released together, %firm keeps both
  =^  dropped=hist:nexus  silo
    =/  res  (~(drop-temp si:nexus silo) u.sok u.cas)
    [+.res -.res]
  =/  new-sok=hist:nexus
    (put-pace:hist:nexus dropped new-cass [%temp new-jobe])
  (put-born here new-sok)
::  Bang a fold (directory) ject — persist tang to tree ject in silo.
::  Records trees and notifies subscribers.
::
++  bang-fold
  |=  [dest=fold:tarball err=tang]
  ^+  this
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) dest)
  ?~  node  this
  =/  cas=(unit cass:clay)  (top:hist:nexus fold.u.node)
  ?~  cas  this
  =/  pv=(unit pace:hist:nexus)  (get-pace:hist:nexus fold.u.node u.cas)
  ?~  pv  this
  =/  [new-jobe=jobe:nexus new-silo=silo:nexus]
    (~(set-bang si:nexus silo) lobe.u.pv err)
  =/  new-cass=cass:clay  (~(next-cass bo:nexus now.bowl born) u.cas)
  =.  silo  new-silo
  =^  dropped=hist:nexus  silo
    =/  res  (~(drop-temp si:nexus silo) fold.u.node u.cas)
    [+.res -.res]
  =/  new-fold=hist:nexus
    (put-pace:hist:nexus dropped new-cass [%temp new-jobe])
  ::  taken before the write, as in +mark-bang
  =/  old-born=born:nexus  born
  =.  born  (~(put of born) dest u.node(fold new-fold))
  =.  this  (record-trees dest)
  (notify old-born)
::  Replace all processes under a directory with +stay
::
++  stay-all-procs
  |=  dest=fold:tarball
  ^+  this
  =/  sub-pool=pool:nexus  (~(dip of pool) dest)
  (stay-pipe dest sub-pool)
::
++  stay-pipe
  |=  [here=fold:tarball sub=pool:nexus]
  ^+  this
  ::  Stay all files in this directory's pipe
  =.  this
    ?~  fil.sub  this
    =/  files=(list [@ta proc:fiber:nexus])  ~(tap by proc.u.fil.sub)
    |-
    ?~  files  this
    =/  old=proc:fiber:nexus  +.i.files
    =/  stay-proc=proc:fiber:nexus
      [&+stay:(fiber:fiber:nexus ,~) next.old skip.old]
    =.  this  (store-proc [here -.i.files] stay-proc)
    $(files t.files)
  ::  Recurse into subdirectories
  =/  kids=(list [@ta pool:nexus])  ~(tap by dir.sub)
  |-
  ?~  kids  this
  =.  this  (stay-pipe (snoc here -.i.kids) +.i.kids)
  $(kids t.kids)
::  Clear all bangs (nexus and file) under a directory
::
++  clear-bangs-under
  |=  dest=fold:tarball
  ^+  this
  =.  pool  (clear-pool-bangs-at pool dest)
  (clear-ject-bangs-under dest)
::
++  clear-pool-bangs-at
  |=  [pol=pool:nexus dest=fold:tarball]
  ^-  pool:nexus
  ?~  dest  (clear-pool-bangs pol)
  =/  kid=pool:nexus  (~(gut by dir.pol) i.dest ^+(pol [~ ~]))
  pol(dir (~(put by dir.pol) i.dest $(pol kid, dest t.dest)))
::
++  clear-pool-bangs
  |=  pol=pool:nexus
  ^-  pool:nexus
  =.  fil.pol
    ?~  fil.pol  ~
    `[~ proc.u.fil.pol]
  %=  pol
    dir  %-  ~(run by dir.pol)
         |=(sub=pool:nexus ^-(pool:nexus (clear-pool-bangs sub)))
  ==
::  Walk born under dest, clear bang on every ject (fold + file).
::
++  clear-ject-bangs-under
  |=  dest=fold:tarball
  ^+  this
  =/  sub-born=born:nexus  (~(dip of born) dest)
  (clear-ject-bangs-born dest sub-born)
::
++  clear-ject-bangs-born
  |=  [pax=fold:tarball bor=born:nexus]
  ^+  this
  ::  Clear fold-level bang
  =.  this
    ?~  fil.bor  this
    =/  fold-cas=(unit cass:clay)  (top:hist:nexus fold.u.fil.bor)
    ?~  fold-cas  this
    =/  pv=(unit pace:hist:nexus)  (get-pace:hist:nexus fold.u.fil.bor u.fold-cas)
    ?~  pv  this
    =/  cleared  (~(clear-bang si:nexus silo) lobe.u.pv)
    ?~  cleared  this
    =/  new-cass=cass:clay  (~(next-cass bo:nexus now.bowl born) u.fold-cas)
    =.  silo  silo.u.cleared
    =^  dropped=hist:nexus  silo
      =/  res  (~(drop-temp si:nexus silo) fold.u.fil.bor u.fold-cas)
      [+.res -.res]
    =/  new-fold=hist:nexus
      (put-pace:hist:nexus dropped new-cass [%temp lobe.u.cleared])
    =.  born
      =/  node  (fall (~(get of born) pax) *[fold=hist:nexus file=(map @ta hist:nexus)])
      (~(put of born) pax node(fold new-fold))
    this
  ::  Clear file-level bangs
  =.  this
    ?~  fil.bor  this
    =/  files=(list [@ta hist:nexus])  ~(tap by file.u.fil.bor)
    |-
    ?~  files  this
    =/  [name=@ta sok=hist:nexus]  i.files
    =/  cas=(unit cass:clay)  (top:hist:nexus sok)
    ?~  cas  $(files t.files)
    =/  pv=(unit pace:hist:nexus)  (get-pace:hist:nexus sok u.cas)
    ?~  pv  $(files t.files)
    =/  cleared  (~(clear-bang si:nexus silo) lobe.u.pv)
    ?~  cleared  $(files t.files)
    =/  here=rail:tarball  [pax name]
    =/  new-cass=cass:clay  (~(next-cass bo:nexus now.bowl born) u.cas)
    =.  silo  silo.u.cleared
    =^  dropped=hist:nexus  silo
      =/  res  (~(drop-temp si:nexus silo) sok u.cas)
      [+.res -.res]
    =/  new-sok=hist:nexus
      (put-pace:hist:nexus dropped new-cass [%temp lobe.u.cleared])
    =.  this  (put-born here new-sok)
    $(files t.files)
  ::  Recurse into subdirectories
  =/  kids=(list [name=@ta kid=born:nexus])  ~(tap by dir.bor)
  |-
  ?~  kids  this
  =.  this  (clear-ject-bangs-born (snoc pax name.i.kids) kid.i.kids)
  $(kids t.kids)
::  Check if a file's nexus is banged (any ancestor directory has bang)
::
++  is-nexus-banged
  |=  here=rail:tarball
  ^-  ?
  =/  pax=path  path.here
  |-
  =/  pip=pipe:nexus  (fall (~(get of pool) pax) *pipe:nexus)
  ?:  ?=(^ bang.pip)  &
  ?~  pax  |
  $(pax (snip `path`pax))
::  Delete a file from pool, ball and born. History is for things that
::  exist: the record goes with the grub, and only its number remains,
::  in peak, where every write already put it. A later grub at this
::  rail numbers after it. Gain governs what a hist retains in life
::  (firm vs temp), not what survives death: nothing does.
::
::  +drop-grub: the path stops holding anything.
::
::    A PATH is what carries versions, not the grub at it. So deletion
::    is an event on that timeline, the same shape as creation: +init
::    opens every path with a version holding nothing, and this closes
::    it with one. A path deleted and remade has one history, with the
::    gap visible in it, rather than two orphans.
::
::    Both ways a grub can go come through here -- an explicit delete,
::    and a settle that finds it gone from the tree -- so they cannot
::    drift apart. They had: +delete destroyed the timeline instead.
::
::    The replaced version follows the ordinary retention rule, exactly
::    as a write does: %temp goes, %firm stays. Without that a nexus's
::    requests dir, which makes and culls a grub per HTTP request, would
::    keep every one of them forever.
::
++  drop-grub
  |=  [dir=path name=@ta]
  ^+  this
  =/  here=rail:tarball  [dir name]
  =.  this  (sub-wipe here)
  =.  this
    =/  sok=(unit hist:nexus)  (get-born here)
    ?~  sok  this
    =/  cas=(unit cass:clay)  (top:hist:nexus u.sok)
    ?~  cas  this
    ::  THE DEATH IS A NUMBER, NOT A VERSION. peak rises above born's
    ::  top and nothing is stored: a version always references content,
    ::  so "gone" cannot be a version. A path whose peak stands above
    ::  its top is a path that no longer exists, and peak's date is when
    ::  it stopped -- the absence is read from the pair.
    =/  death=cass:clay  (~(next-cass bo:nexus now.bowl born) u.cas)
    =.  peak  (~(put-file pk:nexus peak) here death)
    ::  what it held goes by the ordinary retention rule: a %temp top is
    ::  released with its entry, a %firm one is kept history
    =/  prev-leaf=(unit leaf:nexus)  (hist-leaf u.sok u.cas)
    =^  dropped=hist:nexus  silo
      =/  res  (~(drop-temp si:nexus silo) u.sok u.cas)
      [+.res -.res]
    =?  vale  ?=(~ (get-pace:hist:nexus dropped u.cas))  (gc-vale-prev prev-leaf)
    ::  NOTHING WAS KEPT, SO NOTHING REMAINS. An un-gained rail is one
    ::  nobody asked to remember, and a short-lived one costs its
    ::  directory a record per life -- a record every later reader of
    ::  that directory walks past. Its number lives on in peak, which is
    ::  what a later grub at this rail numbers after.
    ?:  =(~ (tap:hon:hist:nexus dropped))
      =.  born  (~(del bo:nexus now.bowl born) here)
      this
    ::  put-born raises peak to the hist top, which is now BELOW the
    ::  death; put-file only ever rises, so the death stands.
    (put-born here dropped)
  ::  queued inputs are answered, not dropped on the floor
  =/  old-proc=(unit proc:fiber:nexus)
    =/  pip=pipe:nexus  (fall (~(get of pool) dir) *pipe:nexus)
    (~(get by proc.pip) name)
  =?  this  ?=(^ old-proc)
    =.  this  (nack-poke-takes here next.u.old-proc ~[leaf+"deleted"])
    (nack-poke-takes here skip.u.old-proc ~[leaf+"deleted"])
  =/  pip=pipe:nexus  (fall (~(get of pool) dir) *pipe:nexus)
  this(pool (~(put of pool) dir pip(proc (~(del by proc.pip) name))))
::
++  delete
  |=  [dir=path name=@ta]
  ^+  this
  ::  deleting what is already gone is a no-op, not a fault
  ~?  &(dbg ?=(~ (peek-grub-now [dir name])))
    "no grub at {(spud (weld dir /[name]))}"
  =/  old-born=born:nexus  born
  =.  this  (drop-grub dir name)
  =.  this  (propagate old-born [dir name])
  ::  Rebuild if deletion is inside a code nexus
  =/  cod=(unit path)
    (owner-code dir)
  ?~  cod  this
  ~?  dbg  "delete: triggering build-code from {(spud dir)}"
  (build-code u.cod `(sy `(list rail:tarball)`~[[dir name]]))
::  Send ack/nack back to poke source
::  - Internal (%&): enqueue %pack intake to source path
::  - External (%|): emit gall card
::
::  For internal pokes, sanitizes a nack's tang if the source can't peek
::  the target. That check is a probe, not a gate — it decides the
::  message, blocks nothing — so it runs quiet and only when there is
::  an error to sanitize.
::
++  give-poke-ack
  |=  [here=rail:tarball =from:nexus =wire err=(unit tang)]
  ^+  this
  =/  err=(unit tang)
    ?~  err  ~
    ?.  ?=([~ %|] (allowed-quiet %peek from `[%& here]))
      err
    `~[leaf+"poke failed"]
  (enqu-take from ~ ~ %pack wire err)
::
++  give-poke-sign
  |=  [here=rail:tarball =took:eval]
  ^+  this
  ?.  ?=([~ %poke *] in.take.took)  this
  ?~  give.take.took  this
  (give-poke-ack here from.u.give.take.took wire.u.give.take.took err.took)
::
++  give-poke-signs
  |=  [here=rail:tarball done=(list took:eval)]
  ^+  this
  ?~  done  this
  =.  this  (give-poke-sign here i.done)
  $(done t.done)
::
++  nack-poke-takes
  |=  [here=rail:tarball takes=(qeu take:fiber:nexus) err=tang]
  ^+  this
  ?:  =(~ takes)  this
  =^  =take:fiber:nexus  takes  ~(get to takes)
  =.  this  (drop-pend-refs in.take)
  =.  this  (give-poke-sign here [take `err])
  $(takes takes)
::  Drop silo refs held by lobes in a pend
::
++  drop-pend-refs
  |=  in=(unit pend:fiber:nexus)
  ^+  this
  ?~  in  this
  ?+  -.u.in  this
      %peek
    ?+  -.cite.u.in  this
      %file  this(silo (~(drop-ject si:nexus silo) lobe.cite.u.in))
      %ball  this(silo (~(drop-ject si:nexus silo) lobe.cite.u.in))
    ==
      %news
    ?~  read.u.in  this
    ?+  -.u.read.u.in  this
      %file  this(silo (~(drop-ject si:nexus silo) lobe.u.read.u.in))
      %ball  this(silo (~(drop-ject si:nexus silo) lobe.u.read.u.in))
    ==
      %peep
    ?.  ?=(%& -.res.u.in)  this
    =-  this(silo -)
    %+  roll  p.res.u.in
    |=  [[* =jobe:nexus] acc=_silo]
    (~(drop-ject si:nexus acc) jobe)
  ==
::  Nack all queued pokes in a pool subtree
::
++  nack-pool
  |=  [here=fold:tarball =pool:nexus err=tang]
  ^+  this
  ::  Nack pokes in procs at this level
  =.  this
    ?~  fil.pool  this
    =/  procs=(list [name=@ta =proc:fiber:nexus])  ~(tap by proc.u.fil.pool)
    |-
    ?~  procs  this
    =/  proc-rail=rail:tarball  [here name.i.procs]
    =.  this  (nack-poke-takes proc-rail next.proc.i.procs err)
    =.  this  (nack-poke-takes proc-rail skip.proc.i.procs err)
    $(procs t.procs)
  ::  Recurse into subdirectories
  =/  kids=(list [@ta pool:nexus])  ~(tap by dir.pool)
  |-
  ?~  kids  this
  =.  this  ^$(here (snoc here -.i.kids), pool +.i.kids)
  $(kids t.kids)
::  Run nexus on-loads top-down recursively
::
++  run-on-loads
  |=  [here=fold:tarball sub-ball=ball:tarball]
  ^-  ball:tarball
  ::  Check if this node has a nexus (skip on compile failure during boot)
  =/  nex=(unit nexus:nexus)
    ?~  fil.sub-ball  ~
    ?~  neck.u.fil.sub-ball  ~
    =/  res  (build-nexus here u.neck.u.fil.sub-ball)
    ?:  ?=(%& -.res)  `p.res
    ~&  >>  "run-on-loads: nexus build error at {(spud here)}"
    ~
  ::  Run on-load if nexus exists
  ::
  ::  IMPORTANT: The weir at the root lump is preserved from the parent.
  ::  A nexus cannot control its own sandboxing - that would defeat the purpose.
  ::  Sandboxing is always imposed from above. The nexus can only set weirs
  ::  for its children, never for itself.
  ::
  =/  parent-weir=(unit weir:nexus)
    ?~  fil.sub-ball  ~
    weir.u.fil.sub-ball
  =/  parent-neck=(unit neck:tarball)
    ?~(fil.sub-ball ~ neck.u.fil.sub-ball)
  =/  upd-ball=ball:tarball
    ?~  nex  sub-ball
    =/  =bole:tarball  (on-load:u.nex sub-ball)
    =/  restored-pulp=pulp:tarball  (fall fil.bole *pulp:tarball)
    =.  bole  bole(fil `restored-pulp(neck parent-neck, weir parent-weir))
    (validate-bole here bole)
  ::  Enforce parent weir and parent neck on ball.
  ::  A nexus cannot change its own sandboxing or its own identity.
  ::
  =/  restored-lump=lump:tarball
    (fall fil.upd-ball *lump:tarball)
  =.  sub-ball  upd-ball(fil `restored-lump(neck parent-neck, weir parent-weir))
  ::  Recurse into subdirectories
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.sub-ball)
  |-
  ?~  kids  sub-ball
  =/  kid-name=@ta  -.i.kids
  =/  kid-ball=ball:tarball  +.i.kids
  =/  new-kid-ball=ball:tarball
    ^$(here (snoc here kid-name), sub-ball kid-ball)
  =.  dir.sub-ball  (~(put by dir.sub-ball) kid-name new-kid-ball)
  $(kids t.kids)
::  Reload a single nexus at dest (re-run on-load)
::
++  reload-nexus
  |=  dest=fold:tarball
  ^+  this
  =/  sub-ball  (peek-ball-now dest)
  =/  nek=(unit neck:tarball)
    ?~(fil.sub-ball ~ neck.u.fil.sub-ball)
  ::  nothing to reload. A caller reaches a nexus by a path it recorded,
  ::  and a deleted app outlives the record, so this is the ordinary way
  ::  a stale path arrives -- not an error of the asking fiber, which is
  ::  where the crash landed: a failed %load travels back to its sender.
  ?~  nek
    ~&  >>  "reload-nexus: no nexus at {(spud dest)}"
    this
  ?:  =([/ %code] u.nek)
    (build-code dest ~)
  =/  nex=(each nexus:nexus tang)
    (build-nexus dest u.nek)
  ?:  ?=(%| -.nex)
    ~&  >>  "reload-nexus: build error at {(spud dest)}"
    (bang-nexus dest p.nex)
  =.  this  (reload-nexus-at dest p.nex)
  (spawn-all-files dest (peek-bole-now dest))
::  Run on-load for a nexus at dest and apply results
::
::  Reload a nexus: run on-load, write ball, recurse into child nexuses.
::  Does NOT spawn processes — callers spawn after the full tree is settled.
::
++  reload-nexus-at
  |=  [dest=fold:tarball nex=nexus:nexus]
  ^+  this
  =/  old-sub  (peek-ball-now dest)
  =/  sub-ball=ball:tarball  old-sub
  =/  parent-weir=(unit weir:nexus)
    ?~  fil.sub-ball  ~
    weir.u.fil.sub-ball
  =/  parent-neck=(unit neck:tarball)  ?~(fil.sub-ball ~ neck.u.fil.sub-ball)
  ::  Clear all bangs under this nexus before reloading
  ::  (reload will re-bang anything that still fails)
  =.  this  (clear-bangs-under dest)
  ::  Run on-load (may crash)
  =/  load-res=(each bole:tarball tang)
    (~(mule vi %.n) |.((on-load:nex sub-ball)))
  ?:  ?=(%| -.load-res)
    (bang-nexus dest p.load-res)
  =/  upd-bole=bole:tarball  p.load-res
  ::  Enforce parent weir and parent neck on bole
  =/  restored-pulp=pulp:tarball  (fall fil.upd-bole *pulp:tarball)
  =.  upd-bole
    upd-bole(fil `restored-pulp(neck parent-neck, weir parent-weir))
  ::  Put results back — load-ball-changes writes bole and does bookkeeping
  =.  this  (load-ball-changes dest upd-bole %.n)
  =.  this  (bump-weir-changes dest (ball-to-bole:tarball old-sub) upd-bole)
  =.  this  (audit-weir dest)
  =.  this  (reload-child-nexuses dest)
  ::  Propagate tree ject changes upward to root after child nexuses reload.
  =.  this  (record-trees dest)
  this
::  Recursively reload all child nexuses top-to-bottom.
::  Every directory with a neck loads state and recurses into its children.
::
::  Code namespaces go first. dest/code governs everything below dest
::  (never dest itself), so making it fresh before any sibling is
::  touched guarantees that every nexus built on the way down resolves
::  into a namespace already compiled against the current agent
::  subject. This ordering IS the stale-code and new-namespace pass:
::  there is no separate sweep.
::
++  reload-child-nexuses
  |=  dest=fold:tarball
  ^+  this
  =/  sub  (peek-ball-now dest)
  =?  this  (~(has by dir.sub) %code)
    (ensure-code-namespace (snoc dest %code))
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.sub)
  |-
  ?~  kids  this
  =/  [kid-name=@ta kid-ball=ball:tarball]  i.kids
  =/  kid-path=fold:tarball  (snoc dest kid-name)
  =.  this
    ::  Directory with a neck — reload it (recurses into its children)
    ?.  ?&  ?=(^ fil.kid-ball)
            ?=(^ neck.u.fil.kid-ball)
        ==
      ::  Non-nexus directory — recurse deeper (its own /code first)
      ^$(dest kid-path)
    ::  /code necks are code namespaces, not nexuses — handled above
    ?:  =([/ %code] u.neck.u.fil.kid-ball)
      this
    =/  kid-nex=(each nexus:nexus tang)
      (build-nexus kid-path u.neck.u.fil.kid-ball)
    ?:  ?=(%| -.kid-nex)
      (bang-nexus kid-path p.kid-nex)
    (reload-nexus-at kid-path p.kid-nex)
  $(kids t.kids)
::  +ensure-code-namespace: make a code namespace fresh, if it is one.
::
::    A code namespace is a directory named code whose neck is /code
::    (find-code-ns resolves by that name). Unregistered: register and
::    build. Registered but compiled against a previous agent subject
::    (sentinel mismatch): rebuild. Otherwise nothing — source changes
::    at runtime already build on write. Never cascades reloads: the
::    caller is the walk.
::
++  ensure-code-namespace
  |=  here=fold:tarball
  ^+  this
  ?~  here  this
  ?.  =(%code (rear here))  this
  =/  sub  (peek-ball-now here)
  ?.  ?&(?=(^ fil.sub) ?=(^ neck.u.fil.sub) =([/ %code] u.neck.u.fil.sub))
    this
  =/  lod=(unit lode:nexus)  (~(get by code) here)
  ?~  lod
    ~?  dbg  "register-code-namespace: {(spud here)}"
    (build-code-with here ~ %.n)
  ?:  =(`sut-hash (~(get by keys.u.lod) sut-rail:nexus))  this
  ~?  dbg  "ensure-code-namespace: subject changed, rebuilding {(spud here)}"
  (build-code-with here ~ %.n)
::  +spawn-all-files: spawn a process for every file in a bole
::
::    Walks the bole recursively. At each directory carrying a neck
::    the governing nexus is built once and passed down as the scope;
::    each file gets its spool from the scope nexus and is spawned.
::    Files at levels with no governing nexus are skipped.
::
++  spawn-all-files
  |=  [here=fold:tarball new=bole:tarball]
  ^+  this
  (spawn-all-files-in here new ~)
::  +spawn-all-files-in: the recursive worker for +spawn-all-files
::
++  spawn-all-files-in
  |=  $:  here=fold:tarball
          new=bole:tarball
          scope=(unit [nex-path=path nex=nexus:nexus])
      ==
  ^+  this
  ::  If this level has a neck, build nexus once (overrides parent scope).
  ::  A failed build bangs the whole subtree and spawns nothing under it —
  ::  same as the reload path. The [/ %code] sentinel is not a nexus,
  ::  it marks a code namespace — no neck as far as spawning goes.
  =/  built=(unit (each nexus:nexus tang))
    ?~  fil.new  ~
    ?~  neck.u.fil.new  ~
    ?:  =([/ %code] u.neck.u.fil.new)  ~
    `(build-nexus here u.neck.u.fil.new)
  ?:  ?=([~ %| *] built)
    (bang-nexus here p.u.built)
  =/  nex-scope=(unit [nex-path=path nex=nexus:nexus])
    ?~  built  scope
    `[here p.u.built]
  ::  Spawn files at this level
  =/  files=(list [@ta [=bask:tarball gain=?]])
    ?~  fil.new  ~
    ~(tap by contents.u.fil.new)
  =/  ns  nex-scope
  =.  this
    ?:  |(=(~ files) =(~ ns))  this
    =/  nxp=path  nex-path:(need ns)
    =/  nxc=nexus:nexus  nex:(need ns)
    |-
    ?~  files  this
    =/  file-name=@ta  -.i.files
    =/  file-rail=rail:tarball  [here file-name]
    =/  =blot:tarball  p.bask.i.files
    =/  rel=rail:tarball  (relativize-rail:tarball nxp file-rail)
    =/  spool-res=(each spool:fiber:nexus tang)
      (~(mule vi %.n) |.((on-file:nxc rel blot)))
    =.  this  ?^((get-born file-rail) this (init-born file-rail))
    =.  this  (spawn-proc-with file-rail ~ spool-res)
    $(files t.files)
  ::  Recurse into children
  =/  kids=(list [@ta bole:tarball])  ~(tap by dir.new)
  |-
  ?~  kids  this
  =/  kid-name=@ta  -.i.kids
  =.  this  ^$(here (snoc here kid-name), new +.i.kids, scope nex-scope)
  $(kids t.kids)
::
::  =subs: Subscription management
::
::  Axal helpers for fwd/rev indices
::
++  fwd-get
  |=  target=lane:tarball
  ^-  subscribers:nexus
  =/  pax=path  ?-(-.target %| p.target, %& path.p.target)
  =/  node=[dir=subscribers:nexus fil=(map @ta subscribers:nexus)]
    (fall (~(get of fwd.subs) pax) [~ ~])
  ?-(-.target %| dir.node, %& (fall (~(get by fil.node) name.p.target) ~))
::
++  fwd-set
  |=  [target=lane:tarball watchers=subscribers:nexus]
  ^+  fwd.subs
  =/  pax=path  ?-(-.target %| p.target, %& path.p.target)
  =/  node=[dir=subscribers:nexus fil=(map @ta subscribers:nexus)]
    (fall (~(get of fwd.subs) pax) [~ ~])
  =.  node
    ?-  -.target
      %|  node(dir watchers)
      %&  ?~  watchers  node(fil (~(del by fil.node) name.p.target))
          node(fil (~(put by fil.node) name.p.target watchers))
    ==
  ?:  &(=(~ dir.node) =(~ fil.node))
    (~(del of fwd.subs) pax)
  (~(put of fwd.subs) pax node)
::
++  rev-get
  |=  watcher=rail:tarball
  ^-  subscriptions:nexus
  =/  node=(map @ta subscriptions:nexus)
    (fall (~(get of rev.subs) path.watcher) ~)
  (fall (~(get by node) name.watcher) ~)
::
++  rev-set
  |=  [watcher=rail:tarball targets=subscriptions:nexus]
  ^+  rev.subs
  =/  node=(map @ta subscriptions:nexus)
    (fall (~(get of rev.subs) path.watcher) ~)
  =.  node
    ?~  targets  (~(del by node) name.watcher)
    (~(put by node) name.watcher targets)
  ?~  node  (~(del of rev.subs) path.watcher)
  (~(put of rev.subs) path.watcher node)
::
++  tap-fwd
  =/  fwd=_fwd.subs  fwd.subs
  =|  pax=path
  =|  acc=(list [lane:tarball subscribers:nexus])
  |-  ^+  acc
  =.  acc
    ?~  fil.fwd  acc
    =+  nod=u.fil.fwd
    =.  acc  ?~(dir.nod acc [[[%| pax] dir.nod] acc])
    =/  fils  ~(tap by fil.nod)
    |-  ?~  fils  acc
    =?  acc  ?=(^ q.i.fils)  [[[%& pax p.i.fils] q.i.fils] acc]
    $(fils t.fils)
  =/  kids  ~(tap by dir.fwd)
  |-  ?~  kids  acc
  =.  acc  ^$(pax (snoc pax p.i.kids), fwd q.i.kids)
  $(kids t.kids)
::
++  tap-rev
  =/  rev=_rev.subs  rev.subs
  =|  pax=path
  =|  acc=(list [rail:tarball subscriptions:nexus])
  |-  ^+  acc
  =.  acc
    ?~  fil.rev  acc
    =/  entries  ~(tap by u.fil.rev)
    |-  ?~  entries  acc
    =?  acc  ?=(^ q.i.entries)  [[[pax p.i.entries] q.i.entries] acc]
    $(entries t.entries)
  =/  kids  ~(tap by dir.rev)
  |-  ?~  kids  acc
  =.  acc  ^$(pax (snoc pax p.i.kids), rev q.i.kids)
  $(kids t.kids)
::
::  Add subscription: watcher subscribes to target with wire
::
++  sub-put
  |=  [target=lane:tarball watcher=rail:tarball =wire blot=(unit blot:tarball)]
  ^+  this
  ::  Add to forward index: target → (watcher → [wire blot])
  =/  watchers=subscribers:nexus  (fwd-get target)
  =.  fwd.subs  (fwd-set target (~(put by watchers) watcher [wire blot]))
  ::  Add to reverse index: watcher → targets
  =/  targets=subscriptions:nexus  (rev-get watcher)
  =.  rev.subs  (rev-set watcher (~(put in targets) target))
  this
::  Remove subscription: watcher unsubscribes from target
::
++  sub-del
  |=  [target=lane:tarball watcher=rail:tarball]
  ^+  this
  ::  Remove from forward index
  =/  watchers=subscribers:nexus  (~(del by (fwd-get target)) watcher)
  =.  fwd.subs  (fwd-set target watchers)
  ::  Remove from reverse index
  =/  targets=subscriptions:nexus  (~(del in (rev-get watcher)) target)
  =.  rev.subs  (rev-set watcher targets)
  this
::  Remove all subscriptions from a watcher (for cleanup on death)
::
++  sub-wipe
  |=  watcher=rail:tarball
  ^+  this
  =/  targets=(set lane:tarball)  (rev-get watcher)
  =.  this
    %-  ~(rep in targets)
    |=  [target=lane:tarball acc=_this]
    (sub-del:acc target watcher)
  this
::  Send %news to all subscribers watching changed lanes
::
++  notify
  |=  old-born=born:nexus
  ^+  this
  (notify-lanes (diff-born-state:nexus old-born born))
::  +notify-lanes: send %news for a change set the caller already has.
::
++  notify-lanes
  |=  changed=(set lane:tarball)
  ^+  this
  ?:  =(~ changed)  this
  ::  a group's files changed, by whatever write: the ship weirs derived
  ::  from them are recomputed in the same event
  =?  this  (lien ~(tap in changed) usergroups-lane)  recompute-all-weirs
  ::  If the upki file changed, give udiffs to gall subscribers
  =.  this  (maybe-give-jael changed)
  ::  Only the watchers on the changed paths are told: walk fwd.subs
  ::  down each changed lane instead of listing every watcher
  =/  reached=(list [target=lane:tarball watchers=subscribers:nexus relevant=(set lane:tarball)])
    ~(tap by (reach-fwd:nexus fwd.subs changed))
  |-
  ?~  reached  this
  =/  [target=lane:tarball watchers=subscribers:nexus relevant=(set lane:tarball)]  i.reached
  ::  Build wavefront for relevant lanes, relativized to target
  =/  =wave:nexus  (wave-at:nexus born target)
  ::  Send wavefront to each watcher
  =.  this
    %-  ~(rep by watchers)
    |=  [[watcher=rail:tarball =wire blot=(unit blot:tarball)] acc=_this]
    ::  self-heal: a watcher whose grub no longer exists is a leaked
    ::  subscription; drop it instead of delivering
    ?~  (peek-grub-now watcher)
      (sub-del:acc target watcher)
    ::  agent watcher (thin surface): a ship.sig watcher whose wire
    ::  is a client channel gets a %news fact instead of a grubbery-
    ::  intake poke — gall fans it to the channel's subscribers,
    ::  local or cross-ship
    ?:  ?&  ?=([%sys %ames %ships @ *] path.watcher)
            ?=([%client @ *] wire)
        ==
      =/  id=@ta  i.t.wire
      =/  news=[=path name=(unit @ta)]
        ?-  -.target
          %&  [path.p.target `name.p.target]
          %|  [p.target ~]
        ==
      (give-client-fact:acc id [%news news])
    ::  Remote watcher: poke wave to subscriber ship
    ?:  ?=([%sys %ames %ships @ *] path.watcher)
      =/  dest=@p  (slav %p i.t.t.t.path.watcher)
      =/  resp=intake:remo:nexus
        [wire target wave]
      =.  cards.acc
        :_  cards.acc
        [%pass /wave/[(scot %p dest)]/g1 %agent [dest %grubbery] %poke grubbery-intake+!>(resp)]
      acc
    ::  Local watcher: the versions, and a read of the lane at them. The
    ::  ref is bumped per watcher, inside this fold: each queued take
    ::  holds its own, released when that take is consumed or its queue
    ::  is dropped.
    =/  cit=(unit cite:nexus)  (cite-at:acc target blot)
    ?.  ?=([~ ?(%file %ball) *] cit)
      (enqu-take:acc watcher ~ ~ %news wire wave ~)
    =.  silo.acc  (~(bump-ject-ref si:nexus silo.acc) lobe.u.cit)
    (enqu-take:acc watcher ~ ~ %news wire wave cit)
  $(reached t.reached)
::  Handle jael on-watch: give initial udiffs on subscription.
::  path=~ gives all udiffs, path=[@ ~] filters per ship.
::
++  serve-jael
  |=  =path
  ^+  this
  =/  js  upki
  ?~  js  this
  =/  content=(unit sang:tarball)  (peek-grub-now u.js)
  ?~  content  this
  ?~  path
    ::  / — give all udiffs
    =.  cards
      [[%give %fact ~ %azimuth-udiffs (need-vase:tarball u.content)] cards]
    this
  ::  /[ship] — give filtered udiffs
  =/  who=(unit @p)  (slaw %p i.path)
  ?~  who  this
  =+  !<(uds=udiffs:point:jael (need-vase:tarball u.content))
  =/  filtered=udiffs:point:jael
    (skim uds |=([=ship *] =(ship u.who)))
  =.  cards
    [[%give %fact ~ %azimuth-udiffs !>(filtered)] cards]
  this
::  If the upki rail changed, give %azimuth-udiffs to gall subs.
::  Sends on / (all udiffs) and on /(scot %p ship) (filtered per ship).
::
++  maybe-give-jael
  |=  changed=(set lane:tarball)
  ^+  this
  =/  js  upki
  ?~  js  this
  =/  src-lane=lane:tarball  [%& u.js]
  ?.  (~(has in changed) src-lane)  this
  =/  content=(unit sang:tarball)  (peek-grub-now u.js)
  ?~  content  this
  =+  !<(uds=udiffs:point:jael (need-vase:tarball u.content))
  ?:  =(~ uds)  this
  ::  Give full batch on /
  =.  cards
    [[%give %fact ~[/] %azimuth-udiffs !>(uds)] cards]
  ::  Give per-ship filtered batches on /(scot %p ship)
  =/  remaining=(list @p)
    %+  turn  uds
    |=([=ship *] ship)
  |-
  ?~  remaining  this
  =/  filtered=udiffs:point:jael
    (skim uds |=([s=^ship *] =(s i.remaining)))
  =.  cards
    [[%give %fact ~[/(scot %p i.remaining)] %azimuth-udiffs !>(filtered)] cards]
  $(remaining t.remaining)
::  Fell a single subscription: remove from indices, send %fell to watcher
::
++  fell-sub
  |=  [target=lane:tarball watcher=rail:tarball]
  ^+  this
  =/  val=[=wire blot=(unit blot:tarball)]  (~(got by (fwd-get target)) watcher)
  =.  this  (sub-del target watcher)
  (enqu-take watcher ~ ~ %fell wire.val)
::  Re-check subscriptions after weir change: fell any that are now blocked
::
++  audit-weir
  |=  base=path
  ^+  this
  ::  Find watchers whose path is under (or equal to) the changed weir
  =/  affected=(list [watcher=rail:tarball targets=subscriptions:nexus])
    %+  skim  tap-rev
    |=  [watcher=rail:tarball *]
    ?=(^ (decap:tarball base path.watcher))
  |-
  ?~  affected  this
  =/  watcher=rail:tarball  watcher.i.affected
  =/  tgts=(list lane:tarball)  ~(tap in targets.i.affected)
  =.  this
    |-
    ?~  tgts  this
    =/  =filt:nexus  (allowed %peek watcher `i.tgts)
    =?  this  ?=([~ %|] filt)  (fell-sub i.tgts watcher)
    $(tgts t.tgts)
  $(affected t.affected)
::
++  process-darts
  |=  [here=rail:tarball darts=(list dart:nexus)]
  ^+  this
  ?~  darts  this
  =.  this  (process-dart here i.darts)
  $(darts t.darts)
::
::  +build-nexus: compile a nexus via ancestor resolution
::
++  build-nexus
  |=  [pax=path =neck:tarball]
  ^-  (each nexus:nexus tang)
  ?:  =([/ %root] neck)  &+root
  =/  nek=tape  (trip (rail-to-arm:tarball [path.neck name.neck]))
  =/  res  (resolve-built pax %nex neck)
  ?~  res  |+~[leaf+"build-nexus: no built nexus %{nek} at {(spud (weld /nex path.neck))} (from {(spud pax)})"]
  =/  where=tape  "%{nek} in {(spud namespace.u.res)} (from {(spud pax)})"
  ?+  -.built.u.res
    |+~[leaf+"build-nexus: unexpected artifact type {<-.built.u.res>} for {where}"]
    %tang  |+tang.built.u.res
    %vase
  =/  nex=(unit nexus:nexus)
    (mole |.(!<(nexus:nexus vase.built.u.res)))
  ?^  nex  &+u.nex
  ::  the compiled type doesn't nest the kernel's nexus:nexus. That
  ::  means a namespace built against an older agent subject and not
  ::  rebuilt yet — name it, and say whether its sentinel agrees.
  =/  stale=?
    =/  lod=(unit lode:nexus)  (~(get by code) namespace.u.res)
    ?~  lod  %.y
    !=(`sut-hash (~(get by keys.u.lod) sut-rail:nexus))
  :-  %|
  :~  leaf+"build-nexus: failed to extract nexus {where}"
      :-  %leaf
      ?:  stale
        "namespace {(spud namespace.u.res)} was built against an older agent subject and has not been rebuilt"
      "namespace {(spud namespace.u.res)} is current, yet the compiled type does not nest nexus:nexus"
  ==
  ==
::
++  find-nearest-nexus
  |=  here=rail:tarball
  ^-  (unit (pair path neck:tarball))
  =/  here-path=path  (snoc path.here name.here)
  |-
  ::  walk up, reading each level's neck directly from born/silo (no ball
  ::  materialization); return the nearest ancestor that carries one.
  =/  nek=(unit neck:tarball)  (get-neck-for here-path)
  ?^  nek  `[here-path u.nek]
  ?~  here-path  ~
  $(here-path (snip `path`here-path))
::
::
++  build-spool
  |=  here=rail:tarball
  ^-  (each (unit spool:fiber:nexus) tang)
  ::  Get the file from the ball - must exist
  =/  file-data  (peek-grub-now path.here name.here)
  ?~  file-data  &+~
  ::  Extract blot from the sage
  =/  =blot:tarball  p.u.file-data
  ::  Find the nearest parent nexus. The [/ %code] sentinel marks a
  ::  code namespace, not a nexus — absence, not failure.
  =/  nex-info  (find-nearest-nexus here)
  ?~  nex-info  &+~
  ?:  =([/ %code] q.u.nex-info)  &+~
  ::  Build the nexus from the neck.
  ::  A build failure is an answer, not an absence — surface the tang
  ::  so callers bang the file instead of silently spawning default-spool.
  =/  nex-res=(each nexus:nexus tang)
    (build-nexus path.here q.u.nex-info)
  ?:  ?=(%| -.nex-res)  nex-res
  ::  Call on-file with rail relative to nexus location
  =/  rel=rail:tarball  (relativize-rail:tarball p.u.nex-info here)
  &+`(on-file:p.nex-res rel blot)
::
++  process-dart
  |=  [here=rail:tarball =dart:nexus]
  ^+  this
  =/  [=jump:nexus dest=(unit lane:tarball)]  (dart-to-dest here dart)
  ::  a road into the peer tree under OUR OWN ship names nothing. We are
  ::  not our own peer (+ensure-peer-ship refuses to make us one), so the
  ::  road resolves to no place and the dart dies here. It is not
  ::  rewritten to the local lane it looks like it means: a caller that
  ::  addressed us as a peer has a bug, and quietly rerouting it would
  ::  hide the bug and hand the dart a path its own weir never granted.
  ::  Sent on to ames instead, it came back from our own ship and was
  ::  admitted as our unweired ship.sig — the whole ball, to any grub
  ::  that could reach /sys/ames/ships/.
  =?  dest  ?=(^ dest)  ?:((self-peer-lane u.dest) ~ dest)
  ::  %node dart with an unresolvable road — refused at admission, and
  ::  the caller is TOLD. It gets the same %veto intake a blocked dart
  ::  gets: from where the caller stands a road that names nothing and a
  ::  road it may not take are the same answer, and either way its fiber
  ::  has to move. Dropping in silence left the fiber waiting forever —
  ::  an HTTP request on the other end of it hung with no response.
  ?:  ?=(~ dest)
    ~&  >>  [%node-bad-road here road.dart]
    ?:  ?=([%sys %ames %ships @ ~] path.here)
      ~|  [%peer-bad-road name.here road.dart]
      !!
    (enqu-take here ~ ~ %veto wire.dart)
  =/  =filt:nexus  (allowed jump here dest)
  ?+    filt  (handle-dart here dart filt dest)
      [~ %|]
    ::  Vetoed — crash for foreign ship darts (gall nacks the sender),
    ::  send %veto intake back to source for internal darts.
    ~&  >>>  [%process-dart-vetoed jump=jump here=here dest=dest filt=filt load=-.load.dart]
    ?:  ?=([%sys %ames %ships @ ~] path.here)
      ~|  [%peer-vetoed name.here dest]
      !!
    (enqu-take here ~ ~ %veto wire.dart)
    ::
      [~ %&]
    ::  Weir boundary allowed — validation happens in handler for all dart types.
    ::  Peek results are validated inside handle-dart (data flows back).
    (handle-dart here dart filt dest)
  ==
::  Extract jump category and destination from a dart for weir filtering.
::  Returns [jump dest] where:
::    - jump: the filter category (%make, %poke, %peek)
::    - dest: absolute destination lane, or ~ for system darts
::
++  dart-to-dest
  |=  [here=rail:tarball =dart:nexus]
  ^-  [jump:nexus (unit lane:tarball)]
  =/  dest-lane=(unit lane:tarball)  (lane-from-road:tarball [%& here] road.dart)
  :_  dest-lane
  ?-  -.load.dart
    ?(%peek %keep %drop %seek %peep %code %born)  %peek  :: read operations
    %poke                       %poke
      $?  %make  %cull  %sand  %load
          %lose  %gain  %firm  %tags
      ==
    %make  :: all modify tree structure
  ==
::
::  +self-peer-lane: does this lane address US in the peer tree? The
::  peer tree is the inbound face — one directory per ship whose darts
::  arrive here — and we never arrive at ourselves, so such a lane
::  names no place at all.
::
++  self-peer-lane
  |=  =lane:tarball
  ^-  ?
  =/  remote=(unit [@p lane:tarball])  (resolve-remote lane)
  ?~  remote  %.n
  =(our.bowl -.u.remote)
::  +resolve-remote: check if a lane is under /sys/ames/ships/ and
::  extract the target ship and real (non-ames) dest lane.
::
++  resolve-remote
  |=  =lane:tarball
  ^-  (unit [@p lane:tarball])
  =/  pax=path
    ?-(-.lane %& path.p.lane, %| p.lane)
  ?.  ?=([%sys %ames %ships @ %root *] pax)
    ~
  =/  target=@p  (slav %p i.t.t.t.pax)
  =/  real-path=path  t.t.t.t.t.pax
  :-  ~  :-  target
  ?-(-.lane %& [%& real-path name.p.lane], %| [%| real-path])
::
++  handle-dart
  |=  $:  here=rail:tarball
          =dart:nexus
          =filt:nexus
          dest=(unit lane:tarball)
      ==
  ^+  this
  =/  cod=path  path.here
  ::  Road was resolved in process-dart; bad roads are dropped there,
  ::  so a dart always has a dest by the time it lands here.
  ?>  ?=(^ dest)
  =*  dest-lane  dest
    ?-    -.load.dart
        %poke
      ?>  ?=(^ dest-lane)
      (dart-poke here dart u.dest-lane)
      ::
        %make
      ::  Create file or directory.
      ::  If mark is set on a file make, convert the content via
      ::  cached tube before storing.
      =/  mak=make:nexus  make.load.dart
      =/  res=(each _this tang)
        (mule |.((make path.here u.dest-lane force.load.dart gain.load.dart mak)))
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %made wire.dart ~)
          %|
        ?:  =(/sys (scag 1 path.here))
          (mean p.res)
        (enqu-take here ~ ~ %made wire.dart `p.res)
      ==
      ::
        %cull
      ::  Delete file or directory at dest
      =/  res=(each _this tang)  (mule |.((cull u.dest-lane)))
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %gone wire.dart ~)
          %|
        ?:  =(/sys (scag 1 path.here))
          (mean p.res)
        (enqu-take here ~ ~ %gone wire.dart `p.res)
      ==
      ::
        %sand
      ::  Set weir at dest (must be a directory)
      ?>  ?=(%| -.u.dest-lane)
      =/  dest=fold:tarball  p.u.dest-lane
      ~?  dbg  [%sand-applying dest=dest weir=weir.load.dart from=path.here]
      =/  res=(each _this tang)  (mule |.((set-weir dest weir.load.dart)))
      ?-  -.res
        %&  ~&  >  [%sand-applied dest=dest]
            (enqu-take:p.res here ~ ~ %sand wire.dart ~)
          %|
        ::  a sand that dies in the mule mails its tang to a take nobody
        ::  may be listening to — say it out loud too
        ~&  >>>  [%sand-crashed dest=dest]
        %-  (slog p.res)
        (enqu-take here ~ ~ %sand wire.dart `p.res)
      ==
      ::
        %load
      ::  Reload nexus at dest (must be a directory with a nexus)
      ?>  ?=(%| -.u.dest-lane)
      =/  dest=fold:tarball  p.u.dest-lane
      =/  res=(each _this tang)  (mule |.((reload-nexus dest)))
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %load wire.dart ~)
        %|  (enqu-take here ~ ~ %load wire.dart `p.res)
      ==
      ::
        %peek
      ?>  ?=(^ dest-lane)
      (dart-peek here dart u.dest-lane)
      ::
        %code
      ?>  ?=(^ dest-lane)
      (dart-code here dart u.dest-lane)
      ::
        %keep
      ::  Subscribe to changes at dest (uses peek permission)
      ?>  ?=(^ dest-lane)
      =/  remote=(unit [@p lane:tarball])  (resolve-remote u.dest-lane)
      ?^  remote
        ::  Remote subscribe: register locally and send %keep to remote
        =/  [target=@p real-dest=lane:tarball]  u.remote
        =.  this  (sub-put u.dest-lane here wire.dart blot.load.dart)
        =/  req=load:remo:nexus
          [[wire.dart real-dest] %keep ~]
        =.  cards
          :_  cards
          [%pass /keep/[(scot %p target)]/g1 %agent [target %grubbery] %poke grubbery-load+!>(req)]
        this
      ::  Local subscribe
      =.  this  (sub-put u.dest-lane here wire.dart blot.load.dart)
      =/  =wave:nexus  (wave-at:nexus born u.dest-lane)
      =/  cit=(unit cite:nexus)  (cite-at u.dest-lane blot.load.dart)
      ?.  ?=([~ ?(%file %ball) *] cit)
        (enqu-take here ~ ~ %news wire.dart wave ~)
      =.  silo  (~(bump-ject-ref si:nexus silo) lobe.u.cit)
      (enqu-take here ~ ~ %news wire.dart wave cit)
      ::
        %drop
      ::  Unsubscribe from dest
      ?>  ?=(^ dest-lane)
      =/  remote=(unit [@p lane:tarball])  (resolve-remote u.dest-lane)
      ?^  remote
        ::  Remote unsubscribe
        =/  [target=@p real-dest=lane:tarball]  u.remote
        =.  this  (sub-del u.dest-lane here)
        =/  req=load:remo:nexus
          [[wire.dart real-dest] %drop ~]
        =.  cards
          :_  cards
          [%pass /drop/[(scot %p target)]/g1 %agent [target %grubbery] %poke grubbery-load+!>(req)]
        ::  the peer never answers a drop, so the %fell the dropping fiber
        ::  waits on (+drop = send %drop, +take-fell) has to come from here,
        ::  as it does for a local road. Without it a fiber that drops a
        ::  remote subscription parks forever — a desk following another
        ::  ship's code did, on every source.json poke, and stopped
        ::  following version bumps with no line logged.
        (enqu-take here ~ ~ %fell wire.dart)
      =.  this  (sub-del u.dest-lane here)
      (enqu-take here ~ ~ %fell wire.dart)
      ::
        %seek
      ::  Find all [rail cass] pairs with matching lobe in subtree
      =/  res=(each (list [=rail:tarball =cass:clay]) tang)
        (mule |.((seek-lobe u.dest-lane nobe.load.dart)))
      (enqu-take here ~ ~ %seek wire.dart res)
      ::
        %peep
      ?>  ?=(^ dest-lane)
      (dart-peep here dart u.dest-lane)
      ::
        %born
      ::  Read hist metadata at dest: file hist (%&) or fold hist (%|).
      ::  Pure metadata — no lobes leave the runtime, no silo refs.
      =/  sk=(unit hist:nexus)
        ?-  -.u.dest-lane
          %&  (get-born p.u.dest-lane)
          %|  =/  node  (~(get of born) p.u.dest-lane)
              ?~(node ~ `fold.u.node)
        ==
      ?~  sk
        (enqu-take here ~ ~ %born wire.dart |+~[leaf+"no history at dest"])
      =/  entries=(list [=cass:clay tags=(set @t)])
        %+  turn  (tap:hon:hist:nexus u.sk)
        |=  [key=cass:clay val=entry:hist:nexus]
        [key tags.val]
      (enqu-take here ~ ~ %born wire.dart &+entries)
      ::      ::
        %lose
      ::  Drop hist entries and decrement silo refs (file or fold)
      =/  res=(each _this tang)
        %-  mule  |.
        ?-  -.u.dest-lane
          %&  (drop-hist p.u.dest-lane lose.load.dart)
          %|  (drop-fold-hist p.u.dest-lane lose.load.dart)
        ==
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %lost wire.dart ~)
        %|  (enqu-take here ~ ~ %lost wire.dart `p.res)
      ==
      ::
        %gain
      ::  Set gain flag. Recursive on directories, single file on rails.
      =/  res=(each _this tang)
        (mule |.((set-gain-lane u.dest-lane flag.load.dart)))
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %gain wire.dart ~)
        %|  (enqu-take here ~ ~ %gain wire.dart `p.res)
      ==
      ::
        %firm
      ::  Promote current hist entry to %firm (file or fold).
      =/  res=(each _this tang)
        %-  mule  |.
        ?-  -.u.dest-lane
          %&  (firm-hist p.u.dest-lane tags.load.dart)
          %|  (firm-fold p.u.dest-lane tags.load.dart)
        ==
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %held wire.dart ~)
        %|  (enqu-take here ~ ~ %held wire.dart `p.res)
      ==
      ::
        %tags
      ::  Set tags on current hist entry (file or fold).
      =/  res=(each _this tang)
        %-  mule  |.
        ?-  -.u.dest-lane
          %&  (tag-hist p.u.dest-lane case.load.dart tags.load.dart)
          %|  (tag-fold p.u.dest-lane case.load.dart tags.load.dart)
        ==
      ?-  -.res
        %&  (enqu-take:p.res here ~ ~ %held wire.dart ~)
        %|  (enqu-take here ~ ~ %held wire.dart `p.res)
      ==
  ==
::  dart-peek: resolve a %peek dart. a remote dest (under /sys/ames/ships/…)
::  stages the peek and forwards a %peek load to the owning ship, suspending
::  until the intake discharges it. a local dir returns ball+born, a local
::  file returns its cage; %none when nothing lives at dest.
::
++  dart-peek
  |=  [here=rail:tarball =dart:nexus dest-lane=lane:tarball]
  ^+  this
  ?>  ?=([%peek *] load.dart)
  ::  Remote peek: if dest is under /sys/ames/ships/[ship]/root/,
  ::  stage the peek and send %peek load to the remote ship.
  ::  The fiber suspends until discharge-peeks sends the intake back.
  =/  remote=(unit [@p lane:tarball])  (resolve-remote dest-lane)
  ?^  remote
    =/  [target=@p real-dest=lane:tarball]  u.remote
    =/  key=[rail:tarball wire]  [here wire.dart]
    =.  peeks.remo
      %+  ~(put by peeks.remo)  key
      [target real-dest deep.load.dart blot.load.dart ~ *@uvJ]
    =/  req=load:remo:nexus
      [[wire.dart real-dest] %peek case.load.dart deep.load.dart]
    =.  cards
      :_  cards
      [%pass /peek/[(scot %p target)]/g1 %agent [target %grubbery] %poke grubbery-load+!>(req)]
    this
  ::  Peek at dest - directory returns ball+born, file returns cage
  ::  Returns %none if directory doesn't exist or has no lump
  ::  ver: if set, read historical version from hist via silo
  ?-    -.dest-lane
      %|
    =/  dest=fold:tarball  p.dest-lane
    =/  sub-born=born:nexus  (~(dip of born) dest)
    ?:  &(=(~ fil.sub-born) =(~ dir.sub-born))
      (enqu-take here ~ ~ %peek wire.dart [%none ~])
    ::  a culled directory is gone, however much of it born still holds,
    ::  and a peek of it answers %none the way a culled file's does
    =/  dest-top=(unit cass:clay)
      ?~  fil.sub-born  ~
      (top:hist:nexus fold.u.fil.sub-born)
    ?:  &(?=(^ dest-top) (~(gone-fold pk:nexus peak) dest u.dest-top))
      (enqu-take here ~ ~ %peek wire.dart [%none ~])
    ::  Get root tree ject lobe from born fold hist:
    ::  historical if case is set, current top otherwise.
    =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
      fil.sub-born
    =/  root-lobe=(unit jobe:nexus)
      ?~  node  ~
      ?^  case.load.dart
        =/  cp  (resolve-case:nexus u.case.load.dart fold.u.node)
        ?~  cp  ~
        `lobe.pace.u.cp
      =/  got=(unit [key=cass:clay val=entry:hist:nexus])
        (ram:hon:hist:nexus fold.u.node)
      ?~  got  ~
      `lobe.pace.val.u.got
    ?~  root-lobe
      ::  empty answer: a cased peek that found nothing is a %miss (the
      ::  dir exists, that REVISION doesn't) — honest and distinct from
      ::  %none (nothing here at all).
      =/  empty=cite:nexus  ?:(?=(^ case.load.dart) [%miss ~] [%none ~])
      (enqu-take here ~ ~ %peek wire.dart empty)
    ::  Bump ref to keep tree alive while queued
    =.  silo  (~(bump-ject-ref si:nexus silo) u.root-lobe)
    =/  =wave:nexus  (wave-from-born:nexus sub-born)
    (enqu-take here ~ ~ %peek wire.dart [%ball wave u.root-lobe deep.load.dart dest])
    ::
      %&
    =/  dest=rail:tarball  p.dest-lane
    =/  content  (peek-grub-now path.dest name.dest)
    ?:  &(?=(~ content) ?=(~ case.load.dart))
      (enqu-take here ~ ~ %peek wire.dart [%none ~])
    =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
      (~(get of born) path.dest)
    =/  sk=hist:nexus
      ?~  node  *hist:nexus
      (fall (~(get by file.u.node) name.dest) *hist:nexus)
    ::  Resolve lobe: historical from silo or current from born
    =/  src-lobe=(unit jobe:nexus)
      ?^  case.load.dart
        =/  cp  (resolve-case:nexus u.case.load.dart sk)
        ?~  cp  ~
        `lobe.pace.u.cp
      ::  Current: get lobe from born pace
      =/  got=(unit [key=cass:clay val=entry:hist:nexus])
        (ram:hon:hist:nexus sk)
      ?~  got  ~
      `lobe.pace.val.u.got
    ?~  src-lobe
      ::  a cased peek that found nothing is a %miss (that revision isn't
      ::  here), distinct from %none (nothing here at all).
      =/  empty=cite:nexus  ?:(?=(^ case.load.dart) [%miss ~] [%none ~])
      (enqu-take here ~ ~ %peek wire.dart empty)
    ::  Bump silo ref to keep ject alive while queued
    =.  silo  (~(bump-ject-ref si:nexus silo) u.src-lobe)
    =/  =cass:clay  (fall (top:hist:nexus sk) *cass:clay)
    (enqu-take here ~ ~ %peek wire.dart [%file cass u.src-lobe blot.load.dart path.dest])
  ==
::  dart-code: peek the /code bins slice at dest — walk up to the governing
::  code nexus (lode), return its refs at the inner path. a file may resolve a
::  /tub/from/to tube request via the marc grow gate, caching the built tube in
::  bins so it can be referenced by ckey.
::
++  dart-code
  |=  [here=rail:tarball =dart:nexus dest-lane=lane:tarball]
  ^+  this
  ?-    -.dest-lane
      %|
    =/  dest=fold:tarball  p.dest-lane
    =/  nex=(unit fold:tarball)
      (owner-code dest)
    ?~  nex
      (enqu-take here ~ ~ %code wire.dart |+|+~[leaf+"code: no code nexus at {(spud dest)}"])
    =/  =lode:nexus  (~(got by code) u.nex)
    =/  inner=fold:tarball  (slag (lent u.nex) dest)
    ::  the artifacts under inner, as an axal of source filenames
    =/  sub=(axal (map @ta @uv))
      %+  roll  ~(tap by (artifacts:nexus keys.lode))
      |=  [[r=rail:tarball ckey=@uv] acc=(axal (map @ta @uv))]
      ?.  =(inner (scag (lent inner) path.r))  acc
      =/  rel=path  (slag (lent inner) path.r)
      =/  node=(map @ta @uv)  (fall (~(get of acc) rel) *(map @ta @uv))
      (~(put of acc) rel (~(put by node) name.r ckey))
    (enqu-take here ~ ~ %code wire.dart &+sub)
    ::
      %&
    =/  dest=rail:tarball  p.dest-lane
    =/  nex=(unit fold:tarball)
      (owner-code path.dest)
    ?~  nex
      (enqu-take here ~ ~ %code wire.dart |+|+~[leaf+"code: no code nexus at {(spud path.dest)}"])
    =/  =lode:nexus  (~(got by code) u.nex)
    =/  inner=path  (slag (lent u.nex) path.dest)
    ::  artifacts are addressed by source filename; a bare name (no
    ::  extension) means the .hoon source of that name
    =/  src=rail:tarball  [inner (source-name:tarball name.dest)]
    =/  ckey=(unit @uv)  (~(get by keys.lode) src)
    ?^  ckey
      (enqu-take here ~ ~ %code wire.dart |+&+u.ckey)
    ::  Tube requests: /tub/from/to — resolve via marc grow gate
    ?.  ?=([%tub @ ~] inner)
      (enqu-take here ~ ~ %code wire.dart |+|+~[leaf+"code: {(trip name.dest)} not found at {(spud path.dest)}"])
    =/  from=blot:tarball  [/ i.t.inner]
    =/  to=blot:tarball  [/ name.dest]
    =/  tube-res=(each tube:clay tang)
      (~(mule vi %.n) |.((grow:(get-marc (snip `path`u.nex) from) to)))
    ?:  ?=(%| -.tube-res)
      (enqu-take here ~ ~ %code wire.dart |+|+p.tube-res)
    ::  Store tube in bins so it can be referenced by ckey
    =/  =built:nexus  [%vase !>(p.tube-res)]
    =/  tube-ckey=@uv  (sham built)
    =.  bins  (~(put by bins) tube-ckey [1 built])
    (enqu-take here ~ ~ %code wire.dart |+&+tube-ckey)
  ==
::  dart-poke: route a poke dart to a file. pokes under /sys/ are validated and
::  consumed immediately — timer-set / eyre-action / push-action and other sys
::  intercepts are handled inline; everything else (and all non-sys pokes) is
::  enqueued as a bask, validated at consumption.
::
++  dart-poke
  |=  [here=rail:tarball =dart:nexus dest-lane=lane:tarball]
  ^+  this
  ?>  ?=([%poke *] load.dart)
  ::  Poke destination must be a file
  ?>  ?=(%& -.dest-lane)
  =/  dest=rail:tarball  p.dest-lane
  ::  Remote poke: forward a %poke load to the owning ship with the
  ::  sender and wire encoded for the return trip. No %pack is given
  ::  here — a %pack means "consumed", and consumption happens on the
  ::  other ship. The result arrives later as a %pack poke: from
  ::  +process-pack when their grub consumes it, or from the
  ::  %grub-poke on-agent case if their gate nacks the load itself.
  =/  remote=(unit [@p lane:tarball])  (resolve-remote dest-lane)
  ?^  remote
    =/  [target=@p real-dest=lane:tarball]  u.remote
    =/  grub-wire=path
      :-  %grub-poke
      :-  (scot %ud (lent path.here))
      (weld path.here [name.here wire.dart])
    =/  req=load:remo:nexus
      [[grub-wire real-dest] %poke bask.load.dart]
    =.  cards
      :_  cards
      [%pass grub-wire %agent [target %grubbery] %poke grubbery-load+!>(req)]
    this
  ::  a peer's poke at a grub that is not there is refused exactly as a
  ::  vetoed one (gall nacks it, the peer reads a %pack veto): an
  ::  outsider never learns whether a path exists. Local pokes keep
  ::  queueing on the rail.
  ?:  ?&  ?=([%sys %ames %ships @ ~] path.here)
          ?=(~ (peek-grub-now dest))
      ==
    ~|  [%peer-vetoed name.here `dest-lane]
    !!
  ::  /sys/ intercepts: validate and consume immediately.
  ::  Direct validation, no cache: poke payloads are transient
  ::  (never silo-resident), so the sham-keyed vale cache can only
  ::  miss — probing it just hashes the full payload twice.
  ?:  ?=([%sys *] path.dest)
    =/  validated=(each vase tang)
      (validate-noun path.dest p.bask.load.dart q.bask.load.dart)
    ?:  ?=(%| -.validated)
      ::  No marc or validation failed — fall through to general poke
      =/  rel=from:fiber:nexus  (relativize-from:nexus dest here)
      (enqu-take dest `[here wire.dart] ~ %poke rel bask.load.dart)
    =/  =sage:tarball  [p.bask.load.dart p.validated]
    ?:  ?&  =([/sys/behn %'main.behn-state'] dest)
            =([/ %timer-set] p.sage)
        ==
      =.  this  (handle-timer-set here wire.dart q.sage)
      (enqu-take here ~ ~ %pack wire.dart ~)
    ?:  ?&  =([/sys/behn %'main.behn-state'] dest)
            =([/ %timer-rest] p.sage)
        ==
      =.  this  (handle-timer-rest here q.sage)
      (enqu-take here ~ ~ %pack wire.dart ~)
    ?:  ?&  =([/sys/eyre %'main.server-state'] dest)
            =([/ %eyre-action] p.sage)
        ==
      =^  err=(unit tang)  this  (handle-eyre-action here wire.dart q.sage)
      (enqu-take here ~ ~ %pack wire.dart err)
    ?:  ?&  =([/sys/push %'main.push-state'] dest)
            =([/ %push-action] p.sage)
        ==
      =.  this  (handle-push-action here wire.dart q.sage)
      (enqu-take here ~ ~ %pack wire.dart ~)
    =/  sys=(unit _this)
      (handle-sys-poke dest here wire.dart sage)
    ?^  sys  u.sys
    ::  /sys/ poke not intercepted — enqueue as bask
    =/  rel=from:fiber:nexus  (relativize-from:nexus dest here)
    (enqu-take dest `[here wire.dart] ~ %poke rel bask.load.dart)
  ::  General poke: enqueue as bask, validate at consumption
  =/  rel=from:fiber:nexus  (relativize-from:nexus dest here)
  (enqu-take dest `[here wire.dart] ~ %poke rel bask.load.dart)
::  dart-peep: query the hist entries at a file matching the dart's find spec
::  (case-set, date range, or block number), returning the matched [cass lobe]
::  pairs — bumping a silo ref on each so the jects survive while queued.
::
++  dart-peep
  |=  [here=rail:tarball =dart:nexus dest-lane=lane:tarball]
  ^+  this
  ?>  ?=([%peep *] load.dart)
  ?>  ?=(%& -.dest-lane)
  =/  dest=rail:tarball  p.dest-lane
  =/  sk=(unit hist:nexus)  (get-born dest)
  ?~  sk
    (enqu-take here ~ ~ %peep wire.dart |+~[leaf+"no history for {(spud (snoc path.dest name.dest))}"])
  =/  entries=(list [key=cass:clay val=entry:hist:nexus])
    (tap:hon:hist:nexus u.sk)
  =/  hits=(list [cass:clay jobe:nexus])
    %+  murn  entries
    |=  [key=cass:clay val=entry:hist:nexus]
    ^-  (unit [cass:clay jobe:nexus])
    =/  match=?
      ?-    -.find.load.dart
          %pick
        (~(has in cass.find.load.dart) key)
          %date
        ?&  (fall (bind from.find.load.dart |=(d=@da (gte da.key d))) %.y)
            (fall (bind to.find.load.dart |=(d=@da (lte da.key d))) %.y)
        ==
          %numb
        ?&  (fall (bind from.find.load.dart |=(n=@ud (gte ud.key n))) %.y)
            (fall (bind to.find.load.dart |=(n=@ud (lte ud.key n))) %.y)
        ==
      ==
    ?.  match  ~
    `[key lobe.pace.val]
  ::  Bump silo refs for all matched lobes (pace lobes are jects)
  =.  silo
    %+  roll  hits
    |=  [[* =jobe:nexus] acc=_silo]
    (~(bump-ject-ref si:nexus acc) jobe)
  (enqu-take here ~ ~ %peep wire.dart &+hits)
::
++  spawn-proc
  |=  [here=rail:tarball =prod:fiber:nexus]
  ^+  this
  ::  Skip if nexus is banged — don't try to build processes
  ?:  (is-nexus-banged here)
    this
  ::  Build spool and process — bang file on crash or build failure
  =/  spool-got
    (build-spool here)
  =/  spool-res=(each spool:fiber:nexus tang)
    ?:  ?=(%| -.spool-got)  spool-got
    (~(mule vi %.n) |.((fall p.spool-got default-spool)))
  (spawn-proc-with here prod spool-res)
::  Spawn a process with a pre-built spool result.
::  Used by spawn-all-files to avoid redundant silo lookups.
::
++  spawn-proc-with
  |=  [here=rail:tarball =prod:fiber:nexus spool-res=(each spool:fiber:nexus tang)]
  ^+  this
  ?:  (is-nexus-banged here)
    ~?  dbg  [%spawn-skip-banged (snoc path.here name.here)]
    this
  ?:  ?=(%| -.spool-res)
    ~&  >>  "spawn-proc: bang {(spud (snoc path.here name.here))} — on-file crash"
    (bang-file here p.spool-res)
  =/  proc-res=(each process:fiber:nexus tang)
    (~(mule vi %.n) |.((p.spool-res prod)))
  ?:  ?=(%| -.proc-res)
    ~&  >>  "spawn-proc: bang {(spud (snoc path.here name.here))} — spool crash"
    (bang-file here p.proc-res)
  ::  Success — process is live. Move existing next into skip so the
  ::  fresh process doesn't consume stale takes meant for the old one.
  ::  They merge back on %cont when the process is ready.
  =/  =process:fiber:nexus  p.proc-res
  =/  =pipe:nexus  (fall (~(get of pool) path.here) *pipe:nexus)
  =/  old=(unit proc:fiber:nexus)  (~(get by proc.pipe) name.here)
  =/  old-next=(qeu take:fiber:nexus)  ?~(old ~ next.u.old)
  =/  old-skip=(qeu take:fiber:nexus)  ?~(old ~ skip.u.old)
  =/  merged-skip=(qeu take:fiber:nexus)
    (~(gas to old-skip) ~(tap to old-next))
  ::  a restarting process takes ~ first: step one reads state or sends
  ::  darts, it never consumes an input
  =/  kick=(qeu take:fiber:nexus)  (~(put to *(qeu take:fiber:nexus)) [~ ~])
  =.  this  (store-proc here [&+process kick merged-skip])
  (enqu-take here ~ ~)
::
++  default-spool
  ^-  spool:fiber:nexus
  |=  prod:fiber:nexus
  stay:(fiber:fiber:nexus ,~)
::
++  process-take
  |=  [here=rail:tarball =take:fiber:nexus]
  ^+  this
  ::  a %pack landing on a ship.sig with a %grub-poke wire is the
  ::  consumption result of a poke that ship sent us — forward it
  ::  home as a %pack transfer instead of feeding the representative
  ::  fiber
  ?:  ?&  ?=([%sys %ames %ships @ ~] path.here)
          =(%'ship.sig' name.here)
          ?=([* ~ %pack * *] take)
          ?=([%grub-poke *] wire.u.in.take)
      ==
    =/  target=(unit @p)  (slaw %p i.t.t.t.path.here)
    ?~  target  this
    =/  =transfer:remo:nexus  [wire.u.in.take %pack err.u.in.take]
    (emit-card [%pass /pack/g1 %agent [u.target %grubbery] %poke grubbery-transfer+!>(transfer)])
  ::  an outcome landing on a ship.sig with a %client wire is the
  ::  result of a grub-cmd from an external agent on that ship (the
  ::  thin surface, sur/grub) — give it as a %grub-fact on the
  ::  client's subscription instead of feeding the representative
  ::  fiber. %pack/%made/%gone/%sand/%load all carry [wire err].
  ?:  ?&  ?=([%sys %ames %ships @ ~] path.here)
          =(%'ship.sig' name.here)
          ?=(^ in.take)
          ?=(?(%pack %made %gone %sand %load) -.u.in.take)
          ?=([%client @ *] wire.u.in.take)
      ==
    =/  id=@ta  i.t.wire.u.in.take
    (give-client-fact id [%ack err.u.in.take])
  ::  a vetoed client dart: same channel, as an error ack
  ?:  ?&  ?=([%sys %ames %ships @ ~] path.here)
          =(%'ship.sig' name.here)
          ?=(^ in.take)
          ?=([%veto *] u.in.take)
          ?=([%client @ *] wire.u.in.take)
      ==
    =/  id=@ta  i.t.wire.u.in.take
    (give-client-fact id [%ack `~[leaf+"vetoed by weir"]])
  ::  anything else landing on a ship.sig that is not a poke is the
  ::  outcome of a dart run for that ship (+take-remote-load: a make,
  ::  cull, sand or load, or a veto), which no one waits for: the ship
  ::  learns the result by reading again. The representative is inert
  ::  (+stay), so feeding it one crashed and banged it, and every later
  ::  take paid a rebuild. Drop it, releasing any refs it carries.
  ::  Pokes still reach the representative, which nacks them.
  ?:  ?&  ?=([%sys %ames %ships @ ~] path.here)
          =(%'ship.sig' name.here)
          ?=(^ in.take)
          !?=(%poke -.u.in.take)
      ==
    (drop-pend-refs in.take)
  ::  Get pipe at directory
  =/  =pipe:nexus  (fall (~(get of pool) path.here) *pipe:nexus)
  ::  Get proc for this file - must exist
  =/  prc=(unit proc:fiber:nexus)  (~(get by proc.pipe) name.here)
  ?~  prc
    ::  no process at this rail: nack pokes instead of silently
    ::  dropping them, and release any silo refs the take carries
    =.  this  (drop-pend-refs in.take)
    ?.  ?=([* ~ %poke *] take)  this
    %+  give-poke-sign  here
    [take `~[leaf+"no process at {(spud (snoc path.here name.here))}"]]
  =/  =proc:fiber:nexus  u.prc
  ::  A BANGED grub rebuilds when ANY take arrives for it. Nothing
  ::  retries a bang on its own -- no timer, no restart loop -- so the
  ::  trigger is real work: whatever wants the grub is what asks for it
  ::  back. Any take, not just a poke, because a grub driven only by
  ::  subscriptions is never poked and would otherwise sit banged for
  ::  ever with news piling up behind it.
  ::
  ::  A failed rebuild is a failed build-spool, which is not cached, so
  ::  this is not free -- the printf below is there to make the cost
  ::  visible if it ever matters.  ::
  ::  The rebuilt fiber starts CLEAN (prod ~). It has no use for the tang
  ::  that killed it: waiting-for-a-poke after a crash only ever guarded
  ::  against being auto-restarted, and nothing auto-restarts now.
  ::
  =^  proc  this
    ?.  ?=(%| -.process.proc)  [proc this]
    ::  loud on purpose: a rebuild is a build-spool, and a grub that will
    ::  not build pays for one on EVERY take while it stays banged. If
    ::  this line repeats, that is the cost showing itself rather than
    ::  hiding in a slow event.
    ~&  >>  "rebuild {(spud (snoc path.here name.here))}: banged, a take arrived"
    =/  rebuilt=_this  (spawn-proc here ~)
    =/  pip=pipe:nexus  (fall (~(get of pool.rebuilt) path.here) *pipe:nexus)
    =/  got=(unit proc:fiber:nexus)  (~(get by proc.pip) name.here)
    [?~(got proc u.got) rebuilt]
  ::  Still banged — nack pokes with the tang, queue everything else so
  ::  it replays when the grub does come back (news and acks have no
  ::  return address to nack).
  ?:  ?=(%| -.process.proc)
    ?:  ?=([* ~ %poke *] take)
      (give-poke-sign here [take `p.process.proc])
    =.  proc  proc(next (~(put to next.proc) take))
    (store-proc here proc)
  ::  Add take to queue, store, and run
  =.  proc  proc(next (~(put to next.proc) take))
  =.  this  (store-proc here proc)
  (process-do-next here)
::
++  clam-output
  |=  [here=rail:tarball =blot:tarball old=vase new=*]
  ^-  (each [vase _this] tang)
  ?:  =(new q.old)  [%& old this]
  =^  res=(each vase tang)  this
    (validate-cached path.here blot new)
  ?:  ?=(%& -.res)
    [%& p.res this]
  [%| p.res]
::
::  +cite-at: the cite for a read of this lane as it stands now.
::
::    The cold half of a read -- the lobe the content lives under -- so a
::    queued take carries the content it names and cannot have it
::    collected out from under it. ~ when there is nothing there to cite,
::    and always for a directory: hydrating one reads every grub under it,
::    and a write of n grubs queues n waves, so the watcher would pay for
::    the whole tree n times. It peeks for what it wants.
::
++  cite-at
  |=  [=lane:tarball conv=(unit blot:tarball)]
  ^-  (unit cite:nexus)
  ?:  ?=(%| -.lane)  ~
  =/  dest=rail:tarball  p.lane
  =/  node  (~(get of born) path.dest)
  ?~  node  ~
  =/  sk=hist:nexus  (fall (~(get by file.u.node) name.dest) *hist:nexus)
  =/  got  (ram:hon:hist:nexus sk)
  ?~  got  ~
  :^  ~  %file  (fall (top:hist:nexus sk) *cass:clay)
  [lobe.pace.val.u.got conv path.dest]
::  +cite-to-view: the content a cite stands for, resolved from the silo.
::
::    A cite is the cold form of a read: a lobe and where it was read,
::    carried through the take queue so the content it names cannot be
::    collected before the fiber gets it. Resolving it is the same work
::    whichever kind of take carried it, so both read it from here.
::
::    `cod` is the reader's own position, for resolving a mark the grub's
::    own position does not answer.
::
++  cite-to-view
  |=  [cod=path =cite:nexus]
  ^-  view:nexus
  ?-  -.cite
    %none  [%none ~]
    %miss  [%miss ~]
    %veto  [%veto ~]
      %file
    =/  jot  (~(get by jects.silo) lobe.cite)
    ?~  jot  [%none ~]
    =/  jt=ject:nexus  ject.u.jot
    ?.  ?=(%leaf -.jt)  [%none ~]
    =/  got=(unit noun)  (~(get si:nexus silo) lobe.leaf.jt)
    ?~  got  [%none ~]
    ::  the bang rides with the grub, resolved from the ject the same
    ::  way a ball's per-file bang is
    =/  bang=(unit tang)
      ?~  bang.leaf.jt  ~
      =/  tn  (~(get si:nexus silo) u.bang.leaf.jt)
      ?~  tn  ~
      `!<(tang [-:!>(*tang) u.tn])
    =/  =bask:tarball  [blot.leaf.jt u.got]
    ::  the mark resolves from the grub's own position when it is
    ::  found there, else from the reader's
    =/  pos=path  (mark-position cod at.cite p.bask)
    =/  res  (validate-known pos p.bask q.bask lobe.leaf.jt)
    ?:  ?=(%| -.res)
      [%file cass.cite [blot.leaf.jt %| [p.res u.got]] bang]
    =/  =sage:tarball  p.res
    =/  result=sang:tarball
      ?~  conv.cite  (sage-to-sang:tarball sage)
      ?:  =(p.sage u.conv.cite)  (sage-to-sang:tarball sage)
      =/  =tube:clay  (get-tube pos [p.sage u.conv.cite])
      (sage-to-sang:tarball [u.conv.cite (tube q.sage)])
    [%file cass.cite result bang]
      %ball
    =/  sub-ball
      ?:  deep.cite
        (peek-ball at.cite lobe.cite)
      (peek-ball-shallow at.cite lobe.cite)
    [%ball wave.cite sub-ball]
  ==
::
++  hydrate
  |=  [cod=path in=(unit pend:fiber:nexus)]
  ^-  [(each (unit intake:fiber:nexus) tang) _this]
  ?~  in  [&+~ this]
  ?+    -.u.in  [&+`u.in this]
      %poke
    ::  bask → sage: validate noun through compiled type.
    ::  Direct, no cache — transient poke payloads can't hit it (see
    ::  the /sys/ intercept note at the dispatch site).
    =/  validated=(each vase tang)
      (validate-noun cod p.bask.u.in q.bask.u.in)
    ?:  ?=(%| -.validated)
      :-  |+[leaf+"hydrate: poke validation failed for {<p.bask.u.in>} at {(spud cod)}" p.validated]
      this
    [&+`[%poke from.u.in [p.bask.u.in p.validated]] this]
      %peek
    ::  The cite's ref is released by the eval loop when THIS take is
    ::  CONSUMED (+drop-pend-refs), not here. A skipped take is hydrated
    ::  again on every re-offer; dropping per read over-drops the jobe and
    ::  deletes a live grub's shared, content-addressed leaf. See #80.
    [&+`[%peek wire.u.in (cite-to-view cod cite.u.in)] this]
      %news
    ::  a subscription update carries the versions that changed and, when
    ::  the lane is ours, a read of it -- resolved through the same cite a
    ::  peek uses. A wave pushed by another ship has no content here: the
    ::  watcher peeks that ship for it. The ref is released on consume
    ::  with the peek's, below.
    :_  this
    :-  %&
    :+  ~  %news
    :+  wire.u.in  wave.u.in
    ?~  read.u.in  ~
    `(cite-to-view cod u.read.u.in)
      %peep
    ::  Resolve lobes to sages
    ?:  ?=(%| -.res.u.in)
      [&+`[%peep wire.u.in |+p.res.u.in] this]
    =/  hits=(list [cass:clay sage:tarball])
      %+  murn  p.res.u.in
      |=  [cas=cass:clay =jobe:nexus]
      ^-  (unit [cass:clay sage:tarball])
      =/  jot  (~(get by jects.silo) jobe)
      ?~  jot  ~
      =/  jt=ject:nexus  ject.u.jot
      ?.  ?=(%leaf -.jt)  ~
      =/  got=(unit noun)  (~(get si:nexus silo) lobe.leaf.jt)
      ?~  got  ~
      =/  res  (validate-known cod blot.leaf.jt u.got lobe.leaf.jt)
      ?:  ?=(%| -.res)  ~
      `[cas p.res]
    ::  Refs released on consume (+drop-pend-refs), not per read: see the
    ::  %peek note above and #80.
    [&+`[%peep wire.u.in &+hits] this]
      %code
    ::  Resolve ckeys to builts
    ?:  ?=(%| -.res.u.in)
      ?:  ?=(%| -.p.res.u.in)
        [&+`[%code wire.u.in |+[%tang p.p.res.u.in]] this]
      =/  ckey=@uv  p.p.res.u.in
      =/  entry=(unit [refs=@ud =built:nexus])  (~(get by bins) ckey)
      ?~  entry
        [&+`[%code wire.u.in |+[%tang ~[leaf+"code: artifact missing"]]] this]
      [&+`[%code wire.u.in |+built.u.entry] this]
    ::  Directory: resolve ckey tree to built tree
    =/  materialized=(axal (map @ta built:nexus))
      %+  roll  ~(tap of p.res.u.in)
      |=  [[pax=path node=(map @ta @uv)] acc=(axal (map @ta built:nexus))]
      =/  resolved=(map @ta built:nexus)
        %-  ~(gas by *(map @ta built:nexus))
        %+  murn  ~(tap by node)
        |=  [nam=@ta key=@uv]
        =/  entry=(unit [refs=@ud =built:nexus])  (~(get by bins) key)
        ?~  entry  ~
        `[nam built.u.entry]
      (~(put of acc) pax resolved)
    [&+`[%code wire.u.in &+materialized] this]
  ==
::
++  eval
  |%
  ++  output  (output-raw:fiber:nexus ,~)
  +$  result
    $%  [%next ~]
        [%fail err=tang]
        [%done ~]
    ==
  +$  took  [=take:fiber:nexus err=(unit tang)]
  ++  take
    =|  darts=(list dart:nexus)
    =|  done=(list took)
    |=  [here=rail:tarball state=vase =proc:fiber:nexus]
    ^-  [(list dart:nexus) (list took) vase proc:fiber:nexus result _this]
    =/  file-data  (peek-grub-now path.here name.here)
    =/  =blot:tarball
      ?~  file-data  [/ %noun]
      p.u.file-data
    =^  =take:fiber:nexus  next.proc  ~(get to next.proc)
    |-
    ::  Hydrate pend → intake at consumption time
    =^  hydrated=(each (unit intake:fiber:nexus) tang)  this
      (hydrate path.here in.take)
    ?:  ?=(%| -.hydrated)
      =/  =tang  [leaf+"hydrate failed" p.hydrated]
      =.  this  (drop-pend-refs in.take)
      :*  darts
          :_(done [take `tang])
          state
          proc
          [%fail tang]
          this
      ==
    =/  hot-in=(unit intake:fiber:nexus)  p.hydrated
    =/  res=(each output tang)
      ?>  ?=(%& -.process.proc)
      (~(mule vi %.n) |.((p.process.proc state hot-in)))
    ?:  ?=(%| -.res)
      =/  =tang  [leaf+"crash" p.res]
      %-  (slog ~[leaf+"%fiber-crash {(spud (snoc path.here name.here))} in={<in-tag=?~(in.take ~ `-.u.in.take)>}"])
      %-  (slog tang)
      =.  this  (drop-pend-refs in.take)
      :*  darts
          :_(done [take `tang])
          state
          proc
          [%fail tang]
          this
      ==
    =/  =output  p.res
    =/  clam=(each [vase _this] tang)
      ?:  ?=(?(%fail %skip) -.next.output)  [%& state this]
      (clam-output here blot state state.output)
    ?:  ?=(%| -.clam)
      =/  =tang  [leaf+"state validation failed at {(spud (snoc path.here name.here))}"]~
      =.  this  (drop-pend-refs in.take)
      :*  darts
          :_(done [take `tang])
          state
          proc
          [%fail tang]
          this
      ==
    =.  this  +.p.clam
    =/  val=vase  -.p.clam
    ::  consume releases the cite's ref exactly once; a %skip re-queues the
    ::  take with its ref intact, to be released when it is really consumed
    ::  (or when the process dies, via +nack-poke-takes). See #80.
    =?  this  !?=(%skip -.next.output)  (drop-pend-refs in.take)
    ?-    -.next.output
        %fail
      :*  darts
          :_(done [take `err.next.output])
          state
          proc
          [%fail err.next.output]
          this
      ==
        %done
      :*  (weld darts darts.output)
          :_(done [take ~])
          val
          proc
          [%done ~]
          this
      ==
        %cont
      %=  $
        darts         (weld darts darts.output)
        done          :_(done [take ~])
        state         val
        next.proc     (~(gas to next.proc) ~(tap to skip.proc))
        skip.proc     ~
        process.proc  &+self.next.output
        take          [give.take ~]
      ==
        %wait
      =.  darts  (weld darts darts.output)
      =.  done   :_(done [take ~])
      ?.  =(~ next.proc)
        =^  top  next.proc  ~(get to next.proc)
        %=  $
          take       top
          state      val
        ==
      :*  darts
          done
          val
          proc
          [%next ~]
          this
      ==
        %skip
      ?:  =(~ in.take)
        =/  =tang  [leaf+"cannot skip null input" ~]
        :*  darts
            :_(done [take `tang])
            state
            proc
            [%fail tang]
            this
        ==
      =.  skip.proc  (~(put to skip.proc) take)
      ?.  =(~ next.proc)
        =^  top  next.proc  ~(get to next.proc)
        $(take top)
      :*  darts
          done
          state
          proc
          [%next ~]
          this
      ==
    ==
  --
::
++  process-do-next
  |=  here=rail:tarball
  ^+  this
  ::  Get proc from pool
  =/  =pipe:nexus  (fall (~(get of pool) path.here) *pipe:nexus)
  =/  prc=(unit proc:fiber:nexus)  (~(get by proc.pipe) name.here)
  ?~  prc  this
  =/  =proc:fiber:nexus  u.prc
  ::  Crashed process — takes accumulate in next, don't evaluate
  ?:  ?=(%| -.process.proc)  this
  ::  Get file state from ball
  =/  file-data
    (peek-grub-now path.here name.here)
  ?~  file-data  this
  ?:  (is-boom:tarball u.file-data)  this
  =/  fil-state=vase  (need-vase:tarball u.file-data)
  ::  Run the evaluator (mule to catch hard crashes like !< mismatches)
  =/  eval-res=(each [darts=(list dart:nexus) done=(list took:eval) new-state=vase new-proc=proc:fiber:nexus res=result:eval core=_this] tang)
    (mule |.((take:eval here fil-state proc)))
  ?:  ?=(%| -.eval-res)
    ::  Runtime crash: BANG. Nothing restarts a fiber on its own.
    ::
    ::  This used to rebuild the process here and enqueue a fresh start
    ::  take, which is why +restart-cap had to exist: a fiber that
    ::  crashed on its own restart take looped inside one event. A crash
    ::  now makes the grub inert, with its tang, and it comes back when
    ::  something needs it (+process-take rebuilds on the next take) --
    ::  triggered repair, not self-healing. Queued pokes are nacked with
    ::  the tang on arrival, so no caller is left waiting.
    ?:  (is-nexus-banged here)  this
    (bang-file here p.eval-res)
  =/  [darts=(list dart:nexus) done=(list took:eval) new-state=vase new-proc=proc:fiber:nexus res=result:eval core=_this]
    p.eval-res
  ::  Restore core with updated vale cache
  =.  this  core
  ::  Process darts (emit cards or enqueue takes)
  =.  this  (process-darts here darts)
  ::  Ack consumed pokes
  =.  this  (give-poke-signs here done)
  ::  State already validated inside eval loop
  ?-    -.res
      %next
    ::  Save state (bumps aeon only if content changed)
    =.  this  (save-file here [p.u.file-data q.new-state])
    (store-proc here new-proc)
      %done
    ::  Save final state so subscribers see it, then delete
    =.  this  (save-file here [p.u.file-data q.new-state])
    =/  err=tang  ~[leaf+"process completed"]
    :: only nack-pokes when we're done
    ::
    =.  this  (nack-poke-takes here next.new-proc err)
    =.  this  (nack-poke-takes here skip.new-proc err)
    (delete path.here name.here)
      %fail
    ::  Progress is STEP-atomic: the failing step contributed nothing
    ::  (its state and darts were annulled in the eval loop), but every
    ::  completed step before it stands — commit the accumulated
    ::  last-validated state, exactly as %next does. (The old don't-
    ::  save rollback was half a transaction: darts always leaked, so
    ::  discarding the state only made effects and state diverge —
    ::  and re-running from stale state double-executed work.)
    ::  Then restart. Subs survive (wires still route). Sync queues
    ::  (consumed takes removed), rebuild process, enqueue.
    =.  this  (save-file here [p.u.file-data q.new-state])
    ?:  (is-nexus-banged here)  this
    ::  A consumed take never comes back. The eval popped the failing take
    ::  from new-proc; store that copy before any bang below, since
    ::  +mark-bang carries the pool's queues and the pool still holds the
    ::  pre-step snapshot with the take in it.
    =.  this  (store-proc here new-proc)
    ::  A %veto gets NO special case. A weir refusing a dart is the weir
    ::  answering correctly, not a fault: the fiber asked for something it
    ::  is not permitted and was told so. A fiber that crashes while
    ::  consuming that answer is an ordinary grub bug — it failed to handle
    ::  a normal outcome — so it restarts like any other crash, and if it
    ::  cannot handle the refusal it loops and the restart cap below bangs
    ::  it for looping, which is the true reason.
    ::
    ::  (This used to bang on the veto directly, reporting a compilation
    ::  state about a grub that compiled fine and then mishandled a
    ::  permission answer.)
    ::  a fiber that returned %fail bangs, same as a crash: inert with
    ::  its tang until something needs it again.
    (bang-file here err.res)
  ==
::
++  poke
  |=  [give=(unit give:nexus) here=rail:tarball =bask:tarball]
  ^+  this
  =/  rel-from=from:fiber:nexus
    ?~  give  *from:fiber:nexus
    (relativize-from:nexus here from.u.give)
  (enqu-take here give ~ %poke rel-from bask)
::
++  make
  |=  [src=fold:tarball dest=lane:tarball force=? gain=? =make:nexus]
  ^+  this
  ?-    -.dest
      %|
    ::  Make directory — sync bole into dest, fail if exists without force
    ?>  ?=(%& -.make)
    =/  dest-path=fold:tarball  p.dest
    =/  new-bole=bole:tarball  p.make
    ?.  force
      =/  existing=born:nexus  (~(dip of born) dest-path)
      ?~  fil.existing  $(force %.y)
      =/  fold-cas=(unit cass:clay)
        (top:hist:nexus fold.u.fil.existing)
      ?~  fold-cas  $(force %.y)
      ::  a culled directory is gone, however much of it born still
      ::  holds: retention keeps a gained path's record past its death,
      ::  so born's top is not the question. The make lands as the next
      ::  version of the history already recorded here.
      ?:  (~(gone-fold pk:nexus peak) dest-path u.fold-cas)  $(force %.y)
      ~|("make failed: directory {(spud dest-path)} already exists" !!)
    ::  reload=%.y: a recompile reloads the directories it governs, always.
    ::  The walk below covers only the MADE subtree, and a namespace's
    ::  governed directories need not be under it (a desk lands /desk/code
    ::  alone; its apps live beside it). The cascade is filtered to the
    ::  directories whose recorded namespace is the one that rebuilt, so a
    ::  bole carrying both a /code and its apps reloads those apps twice,
    ::  once here and once in the walk — wasted, not wrong. Only the boot
    ::  walk, which reloads everything anyway, passes %.n.
    =.  this  (load-ball-changes dest-path new-bole %.y)
    ::  born gained: set retention on the whole made subtree in the same
    ::  event — after content lands, before anything can run against it.
    ::  Guarded: an unguarded %.n sweep would strip gains the bole set.
    =?  this  gain  (set-gain-lane dest %.y)
    ::  record the made bole's ROOT weir. Kid weirs ride the tree build,
    ::  but the root's own weir lives in its PARENT's dir entry and was
    ::  never recorded — making make-with-weir silently partial. Set it
    ::  before any on-load/spawn below so the nexus never runs unjailed.
    ::  ONLY when the maker sits OUTSIDE the made dir: sandboxing is
    ::  imposed from above, and a grub remaking its own root must never
    ::  smuggle in its own weir (self-escalation by rebirth).
    =?  this
      ?&  ?=(^ fil.new-bole)
          ?=(^ weir.u.fil.new-bole)
          !=(dest-path (prefix:tarball dest-path src))
      ==
      (set-weir dest-path weir.u.fil.new-bole)
    ::  the made directory may itself be a code namespace: register it
    ::  before its siblings and children are reloaded
    =.  this  (ensure-code-namespace dest-path)
    ::  Reload nexuses in the new bole (runs on-load, recurses children)
    =/  sub-ball  (peek-ball-now dest-path)
    =.  this
      ?:  ?&(?=(^ fil.sub-ball) ?=(^ neck.u.fil.sub-ball) !=([/ %code] u.neck.u.fil.sub-ball))
        =/  nex=(each nexus:nexus tang)
          (build-nexus dest-path u.neck.u.fil.sub-ball)
        ?:(?=(%| -.nex) (bang-nexus dest-path p.nex) (reload-nexus-at dest-path p.nex))
      (reload-child-nexuses dest-path)
    (spawn-all-files dest-path (peek-bole-now dest-path))
    ::
      %&
    ::  Make file — fail if exists without force
    ?>  ?=(%| -.make)
    =/  dest-rail=rail:tarball  p.dest
    ?.  force
      =/  sk=(unit hist:nexus)  (get-born dest-rail)
      ?~  sk  $(force %.y)
      =/  latest=(unit [key=cass:clay val=entry:hist:nexus])
        (ram:hon:hist:nexus u.sk)
      ?~  latest  $(force %.y)
      ::  a culled file is gone, however much of it born still holds.
      ::  Same as the directory above: born's top outlives a death.
      ?:  (~(gone-file pk:nexus peak) dest-rail key.u.latest)  $(force %.y)
      ~|("make failed: file {(spud (snoc path.dest-rail name.dest-rail))} already exists" !!)
    ::  Convert mark if blot override is set
    =/  =bask:tarball
      ?.  ?&  ?=(^ blot.p.make)
              !=(p.bask.p.make u.blot.p.make)
          ==
        bask.p.make
      =/  src=(each vase tang)  (validate-noun path.dest-rail p.bask.p.make q.bask.p.make)
      ?:  ?=(%| -.src)  ~|("make: source validation failed" (mean p.src))
      ::  a REQUESTED conversion must succeed, and its result must be a
      ::  valid noun of the target blot, or the make fails and the poke
      ::  nacks: the caller asked for a typed grub and gets one or an
      ::  error. (Storing the raw result "unvalidated" here left a grub
      ::  that boomed on every read, with only a dojo line to say so.)
      =/  from=tape  (spud (rail-to-path:tarball p.bask.p.make))
      =/  to=tape  (spud (rail-to-path:tarball u.blot.p.make))
      =/  what=tape  (spud (snoc path.dest-rail name.dest-rail))
      =/  conv=(each vase tang)
        (~(mule vi %.n) |.(((get-tube path.dest-rail [p.bask.p.make u.blot.p.make]) p.src)))
      ?:  ?=(%| -.conv)
        ~|("make: no conversion from {from} to {to} for {what}" (mean p.conv))
      =/  chk=(each vase tang)  (validate-noun path.dest-rail u.blot.p.make q.p.conv)
      ?:  ?=(%| -.chk)
        ~|("make: conversion from {from} to {to} gave an invalid {to} for {what}" (mean p.chk))
      [u.blot.p.make q.p.conv]
    ::  Validate the bask before storing — but a validation failure (a bad
    ::  noun, or no marc for this blot) must NEVER drop the write. +record
    ::  stores the raw noun regardless and a read surfaces the boom lazily,
    ::  so store it as-is and skip the spawn (a grub that didn't validate has
    ::  nothing runnable). The stored boom is the loud, inspectable bug report.
    =^  validated=(each vase tang)  this
      (validate-cached path.dest-rail p.bask q.bask)
    ?:  ?=(%| -.validated)
      %-  (slog leaf+"make: stored unvalidated {(spud (snoc path.dest-rail name.dest-rail))}" p.validated)
      (save-file dest-rail [p.bask q.bask])
    =.  this
      (save-file dest-rail [p.bask q.p.validated])
    ::  born gained: same event as the save — no window for a fast
    ::  process's self-clean to tomb the grub before retention lands
    =?  this  gain  (set-gain-lane dest %.y)
    ::  Spawn process (respawns if already exists via store-proc)
    (spawn-proc dest-rail ~)
  ==
::
++  cull
  |=  dest=lane:tarball
  ^+  this
  ?-    -.dest
      %|
    ::  Cull directory — sync with empty ball deletes everything
    =/  dest-path=fold:tarball  p.dest
    ::  Nack all queued pokes in subtree
    =.  this  (nack-pool dest-path (~(dip of pool) dest-path) ~[leaf+"culled"])
    ::  Remove from pool
    =.  pool  (~(lop of pool) dest-path)
    =.  this  (drop-bindings-of dest)
    =.  this  (drop-pages-of dest)
    (load-ball-changes dest-path *bole:tarball %.y)
    ::
      %&
    ::  Cull file - delete single file
    =/  dest-rail=rail:tarball  p.dest
    =/  dest-path=path  (rail-to-path:tarball dest-rail)
    ::  Nack queued pokes for this file
    =.  this  (nack-pool dest-path (~(dip of pool) dest-path) ~[leaf+"culled"])
    =.  this  (drop-bindings-of dest)
    =.  this  (drop-pages-of dest)
    ::  Bump and remove from pool and ball
    (delete path.dest-rail name.dest-rail)
  ==
::  Walk two ball trees and bump weir cass in born for changed weirs
::
++  bump-weir-changes
  |=  [here=fold:tarball old=bole:tarball new=bole:tarball]
  ^+  this
  =/  old-weir=(unit weir:nexus)  ?~(fil.old ~ weir.u.fil.old)
  =/  new-weir=(unit weir:nexus)  ?~(fil.new ~ weir.u.fil.new)
  =?  this  !=(old-weir new-weir)
    =/  old-born=born:nexus  born
    =.  this  (record-trees here)
    (notify old-born)
  =/  all-kids=(list @ta)
    ~(tap in (~(uni in ~(key by dir.old)) ~(key by dir.new)))
  |-
  ?~  all-kids  this
  =/  kid-old=bole:tarball  (fall (~(get by dir.old) i.all-kids) *bole:tarball)
  =/  kid-new=bole:tarball  (fall (~(get by dir.new) i.all-kids) *bole:tarball)
  =.  this  ^$(here (snoc here i.all-kids), old kid-old, new kid-new)
  $(all-kids t.all-kids)
::
++  set-weir
  |=  [dest=path weir=(unit weir:nexus)]
  ^+  this
  ?>  ?=(^ dest)  :: root should always have system access
  ::  Read old weir from materialized ball
  =/  old-weir=(unit weir:nexus)  (get-weir-for dest)
  ?:  =(old-weir weir)  this
  ::  Update parent's tree ject with new child weir
  =/  parent=path  (snip `path`dest)
  =/  child-name=@ta  (rear dest)
  =/  parent-born=born:nexus  (~(dip of born) parent)
  =/  boo  ~(. bo:nexus now.bowl born)
  =/  node=[fold=hist:nexus file=(map @ta hist:nexus)]
    (fall fil.parent-born default-node:boo)
  =/  existing-tree=tree:nexus
    =/  top-fold  top:hist:nexus
    =/  fold-top=(unit cass:clay)  (top-fold fold.node)
    ?~  fold-top  [~ %.n ~ ~ ~]
    =/  pac=(unit pace:hist:nexus)  (get-pace:hist:nexus fold.node u.fold-top)
    ?~  pac  [~ %.n ~ ~ ~]
    =/  jot  (~(get by jects.silo) lobe.u.pac)
    ?~  jot  [~ %.n ~ ~ ~]
    ?.  ?=(%tree -.ject.u.jot)  [~ %.n ~ ~ ~]
    tree.ject.u.jot
  =/  old-entry=[=jobe:nexus weir=(unit weir:nexus)]
    (fall (~(get by dir.existing-tree) child-name) [*jobe:nexus ~])
  =/  new-tree=tree:nexus
    existing-tree(dir (~(put by dir.existing-tree) child-name old-entry(weir weir)))
  =/  old-born=born:nexus  born
  =/  [* new-born=born:nexus new-silo=silo:nexus]
    (put-tree:nexus born silo peak now.bowl parent node new-tree)
  =.  born  new-born
  =.  silo  new-silo
  ::  the parent's tree is already the new one, so record from the
  ::  grandparent up: a walk from the parent finds its hash unchanged
  ::  and stops, leaving every ancestor naming the old tree. Notify
  ::  against the born from before the write.
  =/  old-born=born:nexus  born
  =?  this  ?=(^ parent)  (record-trees (snip `path`parent))
  =.  this  (gage %set-weir-notify |.((notify old-born)))
  ::  Re-check subscriptions from watchers under this weir
  (audit-weir dest)
::  Walk up from a grub's rail, revealing path segments while allowed.
::  Pant is in path order (outermost-first).
::
++  walk-here
  |=  here=rail:tarball
  ^-  here:nexus
  =/  remaining=path  path.here
  =|  =pant:nexus
  |-
  ?~  remaining
    ::  At root — check if allowed to peek root
    =/  =filt:nexus  (allowed %peek here `[%| /])
    [pant name.here !?=([~ %|] filt)]
  =/  ancestor=path  (snip `path`remaining)
  =/  dir=@ta  (rear remaining)
  ::  Can this grub peek this ancestor directory?
  =/  =filt:nexus  (allowed %peek here `[%| remaining])
  ?:  ?=([~ %|] filt)
    ::  Blocked — return what we have so far
    [pant name.here %.n]
  ::  Allowed — look up neck from tree ject at this path
  =/  sub=born:nexus  (~(dip of born) remaining)
  =/  neck=(unit neck:tarball)
    ?~  fil.sub  ~
    =/  fold-top=(unit [key=cass:clay val=entry:hist:nexus])
      (ram:hon:hist:nexus fold.u.fil.sub)
    ?~  fold-top  ~
    =/  =pace:hist:nexus  pace.val.u.fold-top
    =/  jot  (~(get by jects.silo) lobe.pace)
    ?~  jot  ~
    =/  jt=ject:nexus  ject.u.jot
    ?.  ?=(%tree -.jt)  ~
    nek.tree.jt
  $(remaining ancestor, pant [[dir neck] pant])
::
::  Sandboxing / weir filtering
::
::  The "governor" is the nearest directory strictly ABOVE both source
::  and destination - the neutral authority that rules over both.
::  We walk up from here TO the governor, checking weirs at each step,
::  but don't check the governor's weir (we reach it, not pass through).
::  Downward movement from the governor to dest is always free.
::
::  Dest-less darts (%kept) never reach here: a dart that names no
::  destination crosses no boundary, so +allowed passes it unfiltered.
::
++  nearest-governor
  |=  [here=rail:tarball dest=(unit lane:tarball)]
  ^-  (unit fold:tarball)
  ?~  dest  ~  :: unreachable from +allowed; no dest, no governor
  ?-    -.u.dest
      ::  File destination: governor is just the common prefix.
      %&
    [~ (prefix:tarball path.here path.p.u.dest)]
      ::  Directory destination: if dest is at-or-above here's dir, the
      ::  operation touches a dir whose entry the parent owns, so the
      ::  governor must be strictly above dest. Otherwise (dest strictly
      ::  inside here's namespace, or disjoint) the common prefix
      ::  governs, same as file destinations.
      ::
      %|
    =/  pref=fold:tarball  (prefix:tarball path.here p.u.dest)
    ?.  =(pref p.u.dest)
      [~ pref]
    ?~  pref
      [~ ~]
    [~ (snip `fold:tarball`pref)]
  ==
::
++  allowed
  |=  [=jump:nexus here=rail:tarball dest=(unit lane:tarball)]
  ^-  filt:nexus
  (allowed-loud & jump here dest)
::  +sys-open: a service every grub may reach without saying so. Only
::  /sys/grub, whose every answer is about the asker and is cut to what
::  the asker may already see.
::
++  sys-open
  |=  =lane:tarball
  ^-  ?
  ?.  ?=(%& -.lane)  |
  =([/sys/grub %'main.sig'] p.lane)
::  +allowed-quiet: the same check with no veto printf. For probes that
::  only ask the question (e.g. +give-poke-ack deciding whether to
::  sanitize a nack) — a veto there blocks nothing, so it must not log
::  as one.
::
++  allowed-quiet
  |=  [=jump:nexus here=rail:tarball dest=(unit lane:tarball)]
  ^-  filt:nexus
  (allowed-loud | jump here dest)
::
++  allowed-loud
  |=  [loud=? =jump:nexus here=rail:tarball dest=(unit lane:tarball)]
  ^-  filt:nexus
  ::  A dart that names no destination crosses no boundary, so no weir
  ::  has jurisdiction over it
  ?~  dest  ~
  ::  /sys/grub answers a grub's questions about ITSELF, and answers
  ::  them against the asker's own weir: +walk-here stops at the first
  ::  ancestor the asker may not peek. A grant would therefore gate
  ::  nothing a weir does not already gate, and requiring one would
  ::  mean every app declaring a road to learn where it stands.
  ?:  (sys-open u.dest)  ~
  =/  gov=(unit fold:tarball)  (nearest-governor here dest)
  =/  dest-lane=lane:tarball  u.dest
  =|  =filt:nexus
  |-
  ::  Reached governor - stop (don't check its weir)
  ?:  &(?=(^ gov) =(path.here u.gov))
    filt
  ::  Check weir at current location (stored on parent's tree dir entry)
  =/  weir-here=(unit weir:nexus)  (peek-weir path.here)
  =/  next=filt:nexus
    (next-filt:nexus filt (filter:nexus jump path.here dest-lane weir-here))
  ?:  ?=([~ %|] next)
    ::  name the boundary that said no — a veto without a WHERE is torture
    ~?  >>>  loud
      [%weir-veto-at boundary=path.here weir=weir-here jump=jump dest=dest-lane]
    [~ |]
  ::  Reached root - stop
  ?~  path.here
    next
  $(filt next, path.here (snip `fold:tarball`path.here))
::  Read weir for a directory from its parent's tree ject dir entry.
::  A directory's weir is owned by its parent, not by itself.
::
++  peek-weir
  |=  here=fold:tarball
  ^-  (unit weir:nexus)
  ?~  here  ~
  =/  parent=path  (snip `path`here)
  =/  child-name=@ta  (rear here)
  =/  parent-born=born:nexus  (~(dip of born) parent)
  ?~  fil.parent-born  ~
  =/  fold-top=(unit cass:clay)
    (top:hist:nexus fold.u.fil.parent-born)
  ?~  fold-top  ~
  =/  got=(unit pace:hist:nexus)
    (get-pace:hist:nexus fold.u.fil.parent-born u.fold-top)
  ?~  got  ~
  =/  jot  (~(get by jects.silo) lobe.u.got)
  ?~  jot  ~
  ?.  ?=(%tree -.ject.u.jot)  ~
  =/  entry  (~(get by dir.tree.ject.u.jot) child-name)
  ?~  entry  ~
  weir.u.entry
::  =born: Thin wrappers around ++bo in lib/nexus.hoon
::  See ++bo for documentation of semantics and invariants.
::
++  get-born
  |=  here=rail:tarball
  ^-  (unit hist:nexus)
  (~(get bo:nexus now.bowl born) here)
::
++  get-dir-cass
  |=  dir=fold:tarball
  ^-  (unit cass:clay)
  (~(get-dir-cass bo:nexus now.bowl born) dir)
::  +live-children: the names a directory holds RIGHT NOW, one level
::  deep. Its current tree ject, read as a membership test -- no
::  recursion, no history.
::
++  live-children
  |=  dir=path
  ^-  [folds=(set @ta) grubs=(set @ta)]
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) dir)
  ?~  node  [~ ~]
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  [~ ~]
  ::  a culled directory is gone, however much of it born still holds
  ?:  (~(gone-fold pk:nexus peak) dir key.u.got)  [~ ~]
  =/  =pace:hist:nexus  pace.val.u.got
  =/  jot  (~(get by jects.silo) lobe.pace)
  ?~  jot  [~ ~]
  =/  jt=ject:nexus  ject.u.jot
  ?.  ?=(%tree -.jt)  [~ ~]
  [~(key by dir.tree.jt) ~(key by fil.tree.jt)]
::  +ghosts-under: the names written directly beneath a directory that
::  are no longer there -- what a listing shows greyed beside its live
::  children. peak names every rail ever written here; whatever the
::  directory does not hold now is a ghost, dated by its peak.
::
::  Membership, not arithmetic. Comparing the peak to born's top says
::  "gone" for a grub, but a FOLD's peak rises past its hist (/docs
::  stands at peak 61 against a top of 8 and is plainly still there),
::  so the pair cannot answer this for directories.
::
::  Both kinds come back. One that was gained has its whole history in
::  born and reads like any past version; one that was not has only the
::  peak, so its name and its date are all there is.
::
++  ghosts-under
  |=  dir=path
  ^-  (list [name=@ta fold=? =cass:clay])
  =/  here=peak:nexus  (~(dip of peak) dir)
  =/  live  (live-children dir)
  =/  folds=(list [name=@ta fold=? =cass:clay])
    %+  murn  ~(tap by dir.here)
    |=  [name=@ta kid=peak:nexus]
    ^-  (unit [name=@ta fold=? cass=cass:clay])
    ?~  fil.kid  ~
    =/  top=(unit cass:clay)  fold.u.fil.kid
    ?~  top  ~
    ?:  (~(has in folds.live) name)  ~
    `[name %.y u.top]
  =/  grubs=(list [name=@ta fold=? =cass:clay])
    ?~  fil.here  ~
    %+  murn  ~(tap by file.u.fil.here)
    |=  [name=@ta mark=cass:clay]
    ^-  (unit [name=@ta fold=? cass=cass:clay])
    ?:  (~(has in grubs.live) name)  ~
    `[name %.n mark]
  %+  sort  (weld folds grubs)
  |=  [a=[name=@ta *] b=[name=@ta *]]
  (aor name.a name.b)
::  peak is born's shadow: the high-water cass of every rail ever
::  written, raised with every write (+put-born) and never deleted. A
::  born record may then be dropped at any time; a re-creation starts
::  above the peak, so [rail cass] never rebinds.
++  init-born
  |=  here=rail:tarball
  ^+  this
  =.  born  (~(init bo:nexus now.bowl born) here)
  this
::  +put-born: the one way a file's hist is written. The peak is raised
::  to the hist's top in the same step, so the mark exists before any
::  record there is to lose.
++  put-born
  |=  [here=rail:tarball sok=hist:nexus]
  ^+  this
  =.  born  (~(put bo:nexus now.bowl born) here sok)
  (raise-peak here)
++  raise-peak
  |=  here=rail:tarball
  ^+  this
  =/  sok=(unit hist:nexus)  (get-born here)
  ?~  sok  this
  =/  top=(unit cass:clay)  (top:hist:nexus u.sok)
  ?~  top  this
  this(peak (~(put-file pk:nexus peak) here u.top))
::
::  +propagate: repair ancestors and notify, after a leaf mutation
::
::    The mandatory tail of every write. Whatever was done to the
::    leaf: recording a new version, tombing a deletion, or syncing
::    a subtree, the ancestor tree hashes above it must be rebuilt
::    and watchers notified by diffing against the born from before
::    the mutation. Callers snapshot old-born first.
::
++  propagate
  |=  [old-born=born:nexus here=rail:tarball]
  ^+  this
  ::  the walk names the dirs it bumped and the leaf is this very
  ::  write, so the change set is known. no need to go find it.
  =^  bumped=(set lane:tarball)  this  (record-trees-lanes path.here)
  (notify-lanes (~(put in bumped) &+here))
::  Record tree objects from dir up to root into silo + fold hist.
::  Only bumps fold when tree hash actually changes. Stops propagating
::  when a level produces the same hash (nothing above can change).
::
++  record-trees
  |=  dir=path
  ^+  this
  +:(record-trees-lanes dir)
::  +record-trees-lanes: +record-trees, handing back the bumped lanes.
::
++  record-trees-lanes
  |=  dir=path
  ^-  [(set lane:tarball) _this]
  =/  [bumped=(set lane:tarball) new-born=born:nexus new-silo=silo:nexus]
    (record-trees-lanes:nexus born silo peak code now.bowl dir ~)
  =.  this  this(born new-born, silo new-silo)
  ::  every fold the walk bumped raises its peak, the way +put-born
  ::  raises a grub's. Without it a directory's number never rises and
  ::  a deleted one cannot be told from one that never existed.
  [bumped (raise-fold-peaks bumped)]
::  +raise-fold-peaks: peak follows born for the dirs just written.
::
++  raise-fold-peaks
  |=  lanes=(set lane:tarball)
  ^+  this
  =/  dirs=(list lane:tarball)  ~(tap in lanes)
  |-
  ?~  dirs  this
  ?.  ?=(%| -.i.dirs)  $(dirs t.dirs)
  =/  top=(unit cass:clay)
    =/  n  (~(get of born) p.i.dirs)
    ?~(n ~ (top:hist:nexus fold.u.n))
  ?~  top  $(dirs t.dirs)
  =.  peak  (~(put-fold pk:nexus peak) p.i.dirs u.top)
  $(dirs t.dirs)
::  Ensure a directory exists in the namespace.
::
::  TODO: the reload flag belongs to the OPERATION, not the call site.
::
::    +load-ball-changes takes reload=? and every caller picks a constant.
::    The correct value depends on what encloses the write: during
::    +cold-start a per-write reload is redundant (it ends with one
::    reload of the whole tree, which is why +sync-gub passes %.n), while
::    the same write from a live poke must reload. +ensure-dir cannot
::    know which it is in, so whatever it passes is wrong half the time
::    -- and it passes %.y, the wrong one for cold-start, where it is
::    called most.
::
::    It should be a property of `this` -- a deferral set for the
::    duration of cold-start and read inside +load-ball-changes, with
::    the reloads done once at the end -- which also drops the parameter
::    from every arm that currently just passes it along. The invariant
::    is unchanged either way: a write that changes code always reloads,
::    except while an operation that will reload everything is running.
::
::    Measured, NOT the cost of +ensure-dir: an empty directory adds no
::    rails, +ball-diff compares rails only, so `affected` is empty and
::    the flag is never read on this path. Flipping it to %.n made no
::    difference to a 2GB install. The cost is elsewhere in
::    +load-ball-changes.
::
++  ensure-dir
  |=  here=fold:tarball
  ^+  this
  =/  node  (~(get of born) here)
  ?^  node  this
  (load-ball-changes here [`[~ ~ %.n ~] ~] %.y)
::  Record noun+blot in silo and append to file hist.
::
++  record
  |=  [here=rail:tarball =bask:tarball gain=? cas=(unit cass:clay)]
  ^+  this
  =/  sok=hist:nexus  (fall (get-born here) *hist:nexus)
  =/  top=(unit cass:clay)  (top:hist:nexus sok)
  =/  mark=(unit cass:clay)  (~(get-file pk:nexus peak) here)
  ::  peak is the high-water mark. A rail whose peak stands above born's
  ::  top holds NOTHING now, however much of it born still remembers.
  =/  dead=?  ?&(?=(^ top) (~(gone-file pk:nexus peak) here u.top))
  ::  a rail with no versions yet -- or one that is gone -- has nothing
  ::  to be replaced: both of si:record's lookups miss, so any cass does.
  ::  Without the gone case a create is deduped against the leaf the cull
  ::  left behind, writes nothing, and the rail can never come back.
  =/  file-cass=cass:clay  ?:(|(?=(~ top) dead) [0 now.bowl] u.top)
  ::  provided cass, else the next above the HIGH-WATER MARK -- the
  ::  greater of born's top and peak -- so a new version always rises
  ::  past any death and [rail cass] never rebinds
  =/  new-cass=cass:clay
    ?^  cas  u.cas
    =/  high=(unit cass:clay)
      ?~  top  mark
      ?~  mark  top
      ?:((gth ud.u.mark ud.u.top) mark top)
    ?~(high [0 now.bowl] (~(next-cass bo:nexus now.bowl born) u.high))
  =/  resolved  (resolve-built path.here %mar p.bask)
  =/  marc-ckey=@uv   ?~(resolved 0v0 ckey.u.resolved)
  =/  marc-ns=path     ?~(resolved / namespace.u.resolved)
  =/  raw=*  q.bask
  ::  the leaf at the current top, for the vale cache below -- the LIVE
  ::  one. A culled path is gone however much of it born still holds, so
  ::  its top leaf is not what is here now: deduping a write against it
  ::  compares new content to a corpse, finds them equal, writes nothing,
  ::  and the path stays dead however many times it is created.
  =/  prev-leaf=(unit leaf:nexus)
    ?~  top  ~
    ?:  (~(gone-file pk:nexus peak) here u.top)  ~
    (hist-leaf sok u.top)
  ::  A version is filled once. A caller naming a cass that already holds
  ::  a leaf may only re-record the SAME thing — content, blot, marc, ns
  ::  and gain, the five si:record dedupes on — in which case nothing is
  ::  written. Anything else would put new bytes under an old number: a
  ::  read at that version would answer differently depending on when it
  ::  was asked, and +notify, which diffs versions, would never hear of
  ::  it. That is how every reload's rewrites went silent (sync-bole
  ::  pinned the cass). Crash here, at the caller, rather than land it.
  ?:  ?&  ?=(^ cas)
          =(u.cas file-cass)
          ?=(^ prev-leaf)
          ?|  !=((~(hash si:nexus silo) raw) lobe.u.prev-leaf)
              !=(p.bask blot.u.prev-leaf)
              !=(gain gain.u.prev-leaf)
          ==
      ==
    ~|  "record: {(spud path.here)}/{(trip name.here)} already holds a different leaf at {<u.cas>}; a version is filled once"
    !!
  =/  [=nobe:nexus new-silo=silo:nexus new-sok=hist:nexus]
    (~(record si:nexus silo) raw p.bask marc-ckey marc-ns gain new-cass file-cass sok)
  =.  silo  new-silo
  =.  vale  (gc-vale-prev prev-leaf)
  =.  this  (put-born here new-sok)
  ::  Populate vale cache so reads never miss
  ?:  =(marc-ckey 0v0)  this
  =/  entry  (~(get by bins) marc-ckey)
  ?~  entry  this
  ?.  ?=(%vase -.built.u.entry)  this
  =/  marc-res=(each marc:tarball tang)
    (mule |.(!<(marc:tarball vase.built.u.entry)))
  ?:  ?=(%| -.marc-res)
    ~&  >>  "record: marc stale for {(spud path.p.bask)}/{(trip name.p.bask)}"
    this
  =/  res=(each vase tang)
    (~(mule vi %.n) |.((vale:p.marc-res raw)))
  (vale-put nobe marc-ckey ?:(?=(%& -.res) ~ `p.res))
::  Sync a bole into the namespace.  One function for make, reload, and
::  cull (cull = empty bole).  Bottom-up walk: children settle before
::  parent builds its tree.  New bole is sole source of truth.
::
::  +set-fold-gain: write a directory's retention policy onto its tree
::  ject, the way +set-gain-lane writes a grub's onto its leaf.
::
++  set-fold-gain
  |=  [dir=path flag=?]
  ^+  this
  =/  node  (~(get of born) dir)
  ?~  node  this
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  this
  =/  jot  (~(get by jects.silo) lobe.pace.val.u.got)
  ?~  jot  this
  ?.  ?=(%tree -.ject.u.jot)  this
  ?:  =(gain.tree.ject.u.jot flag)  this
  =/  new-tree=tree:nexus  tree.ject.u.jot(gain flag)
  =.  silo  (~(drop-ject si:nexus silo) lobe.pace.val.u.got)
  =/  [new-jobe=jobe:nexus new-silo=silo:nexus]
    (~(put-ject si:nexus silo) [%tree new-tree])
  =.  silo  new-silo
  =/  =pace:hist:nexus  ?:(flag [%firm new-jobe] [%temp new-jobe])
  =/  new-fold=hist:nexus
    (put:hon:hist:nexus fold.u.node key.u.got [pace tags.val.u.got])
  this(born (~(put of born) dir u.node(fold new-fold)))
::  +fold-gain: a directory's retention policy, from its tree ject.
::
::    %.n when the directory has no versions yet (nothing has said
::    otherwise) or its ject is missing.
::
++  fold-gain
  |=  dir=path
  ^-  ?
  =/  node  (~(get of born) dir)
  ?~  node  %.n
  =/  top=(unit cass:clay)  (top:hist:nexus fold.u.node)
  ?~  top  %.n
  =/  pc=(unit pace:hist:nexus)  (get-pace:hist:nexus fold.u.node u.top)
  ?~  pc  %.n
  =/  jot  (~(get by jects.silo) lobe.u.pc)
  ?~  jot  %.n
  ?.  ?=(%tree -.ject.u.jot)  %.n
  gain.tree.ject.u.jot
::  +owner-code: the code namespace a path is INSIDE — the nearest
::  ancestor (itself included) registered in the code map. Containment,
::  not governance: the namespace whose build a source file belongs to.
::
++  owner-code
  |=  pax=path
  ^-  (unit fold:tarball)
  |-
  ?:  (~(has by code) pax)  `pax
  ?~  pax  ~
  $(pax (snip `path`pax))
::  +load-ball-changes: land a bole at here — the one bulk write path
::  (reloads, makes, culls, syncs all come through it). Derived build
::  state follows the write, here, once: code namespaces that no longer
::  exist under here are deregistered, and every changed source rebuilds
::  the namespace it is inside — one build per namespace, with exactly
::  the changed rails. Nothing rescans the tree afterwards.
::
::  reload=%.n when a reload walk follows (it reloads what the builds
::  changed); %.y when this write is the only trigger.
::
++  load-ball-changes
  |=  [here=fold:tarball =bole:tarball reload=?]
  ^+  this
  =/  old-born=born:nexus  born
  =/  old-ball=ball:tarball  (gage %lbc-peek-old |.((peek-ball-now here)))
  =.  this  (gage %lbc-sync-bole |.((sync-bole here bole)))
  =?  this  !=(~ here)
    (gage %lbc-record-trees |.((record-trees (snip `path`here))))
  =/  new-ball=ball:tarball  (gage %lbc-peek-new |.((peek-ball-now here)))
  =.  this  (gage %lbc-deregister |.((deregister-code-under here new-ball)))
  =.  this  (gage %lbc-rebuild |.((rebuild-changed here old-ball new-ball reload)))
  (gage %lbc-notify |.((notify old-born)))
::  +deregister-code-under: drop lodes whose directory under here is
::  gone or no longer carries the /code neck; release their artifacts.
::
++  deregister-code-under
  |=  [here=fold:tarball new-ball=ball:tarball]
  ^+  this
  =/  cods=(list fold:tarball)  ~(tap in ~(key by code))
  |-
  ?~  cods  this
  ?.  =(here (scag (lent here) i.cods))  $(cods t.cods)
  =/  sub=(unit ball:tarball)
    (~(dap ba:tarball new-ball) (slag (lent here) i.cods))
  ?:  ?&  ?=(^ sub)  ?=(^ fil.u.sub)  ?=(^ neck.u.fil.u.sub)
          =([/ %code] u.neck.u.fil.u.sub)
      ==
    $(cods t.cods)
  ~?  dbg  "deregister-code-namespace: {(spud i.cods)}"
  =/  =lode:nexus  (~(got by code) i.cods)
  =.  bins  (refs-dec (artifacts:nexus keys.lode))
  $(cods t.cods, code (~(del by code) i.cods), held (~(del by held) i.cods))
::  +rebuild-changed: the rails that differ between the ball before and
::  after a write, grouped by the code namespace each is inside; each
::  namespace built once with just those rails.
::
++  rebuild-changed
  |=  [here=fold:tarball old=ball:tarball new=ball:tarball reload=?]
  ^+  this
  =/  affected=(map fold:tarball (set rail:tarball))
    %+  roll  ~(tap in (ball-diff old new))
    |=  [r=rail:tarball acc=(map fold:tarball (set rail:tarball))]
    =/  abs=rail:tarball  [(weld here path.r) name.r]
    =/  cod=(unit fold:tarball)  (owner-code path.abs)
    ?~  cod  acc
    (~(put by acc) u.cod (~(put in (~(gut by acc) u.cod ~)) abs))
  =/  todo=(list [cod=fold:tarball rails=(set rail:tarball)])  ~(tap by affected)
  |-
  ?~  todo  this
  ~?  dbg  "rebuild-changed: {(spud cod.i.todo)} ({<~(wyt in rails.i.todo)>} changed)"
  =.  this  (build-code-with cod.i.todo `rails.i.todo reload)
  $(todo t.todo)
::  Bottom-up recursive sync: at each level, record files, delete
::  stale refs, build tree from settled born.
::
++  sync-bole
  |=  [here=fold:tarball bol=bole:tarball]
  ^+  this
  ::  1. Recurse children bottom-up (union of bole + born kids)
  =/  sub-born=born:nexus  (~(dip of born) here)
  =/  all-kids=(list @ta)
    ~(tap in (~(uni in ~(key by dir.bol)) ~(key by dir.sub-born)))
  =.  this
    |-
    ?~  all-kids  this
    =/  kid-bole=bole:tarball
      (fall (~(get by dir.bol) i.all-kids) *bole:tarball)
    =.  this  ^$(here (snoc here i.all-kids), bol kid-bole)
    $(all-kids t.all-kids)
  ::  2. Record files: store jects for bole files, drop the record of
  ::  any the tree no longer has
  =/  new-files=(map @ta [=bask:tarball gain=?])
    ?~(fil.bol ~ contents.u.fil.bol)
  =/  new-names=(set @ta)  ~(key by new-files)
  ::  RETENTION IS INHERITED. A directory's gain is the policy for what
  ::  is written into it, not a one-time sweep over what is already
  ::  there -- gaining an empty directory has to protect what lands in
  ::  it next, or it protects nothing. A writer that asks for gain still
  ::  gets it; this only ever adds.
  =/  dir-gain=?  (fold-gain here)
  ::  Record bole files (init born if new)
  =/  to-record=(list @ta)  ~(tap in new-names)
  =.  this
    |-
    ?~  to-record  this
    =/  name=@ta  i.to-record
    =.  this  ?^((get-born [here name]) this (init-born [here name]))
    =/  entry  (~(got by new-files) name)
    ::  cas=~: a file whose bytes changed gets the NEXT cass, so born
    ::  moves and keeps on it are told. Pinning the existing cass here
    ::  re-recorded a reload's rewrites in place — new bytes, same
    ::  version — and +notify, which diffs versions, saw nothing: a
    ::  nexus could rebuild a derived view and no follower of it ever
    ::  heard. No churn either way: si:record hashes the noun and skips
    ::  a file whose content, blot, marc and gain are unchanged, so the
    ::  cass advances only when something actually differs.
    =.  this  (record [here name] bask.entry |(gain.entry dir-gain) ~)
    $(to-record t.to-record)
  ::  Delete files in born but not in ball
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    fil:(~(dip of born) here)
  =/  boo  ~(. bo:nexus now.bowl born)
  =.  this
    ?~  node  this
    =/  to-delete=(list @ta)
      ~(tap in (~(dif in ~(key by file.u.node)) new-names))
    |-
    ?~  to-delete  this
    =.  this  (drop-grub here i.to-delete)
    $(to-delete t.to-delete)
  ::  3. Build tree from settled born + update fold
  ::  If bole has no content here, delete the fold
  ::  A FOLD DIES AS A GRUB DOES: its versions go by the ordinary
  ::  retention rule and nothing is appended. What it held is born's
  ::  business; whether it still exists is read from peak standing
  ::  above born's top.
  ?:  &(=(~ fil.bol) =(~ dir.bol))
    =/  fold-node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
      fil:(~(dip of born) here)
    ?~  fold-node  this
    =/  fold-cas=(unit cass:clay)  (top:hist:nexus fold.u.fold-node)
    ?~  fold-cas  this
    ::  the death is a number: peak rises above born's top and nothing
    ::  is stored, exactly as a grub's death works
    =/  death=cass:clay  (next-cass:boo u.fold-cas)
    =.  peak  (~(put-fold pk:nexus peak) here death)
    =^  dropped=hist:nexus  silo
      =/  res  (~(drop-temp si:nexus silo) fold.u.fold-node u.fold-cas)
      [+.res -.res]
    this(born (~(put of born) here u.fold-node(fold dropped)))
  ::  Build tree: file lobes + child fold lobes from born
  =/  settled-born=born:nexus  (~(dip of born) here)
  =/  settled-node=[fold=hist:nexus file=(map @ta hist:nexus)]
    (fall fil.settled-born default-node:boo)
  ::  Neck from bole. The governing build and namespace are derived at
  ::  read, not stored, so the neck carries through as-is.
  =/  nek=(unit neck:tarball)
    ?~  fil.bol  ~
    neck.u.fil.bol
  ::  File lobes from born, the dead ones left out
  =/  fil=(map @ta jobe:nexus)
    %-  ~(rep by file.settled-node)
    |=  [[name=@ta sk=hist:nexus] out=(map @ta jobe:nexus)]
    =/  cas=(unit cass:clay)  (top:hist:nexus sk)
    ?~  cas  out
    ?:  (~(gone-file pk:nexus peak) [here name] u.cas)  out
    =/  val=(unit pace:hist:nexus)  (get-pace:hist:nexus sk u.cas)
    ?~  val  out
    (~(put by out) name lobe.u.val)
  ::  Dir lobes from born, the dead ones left out
  =/  dir-map=(map @ta [jobe:nexus weir=(unit weir:nexus)])
    %-  ~(rep by dir.settled-born)
    |=  [[name=@ta kid=born:nexus] out=(map @ta [jobe:nexus weir=(unit weir:nexus)])]
    =/  kid-node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])  fil.kid
    ?~  kid-node  out
    =/  cas=(unit cass:clay)  (top:hist:nexus fold.u.kid-node)
    ?~  cas  out
    ?:  (~(gone-fold pk:nexus peak) (snoc here name) u.cas)  out
    =/  got=(unit pace:hist:nexus)
      (get-pace:hist:nexus fold.u.kid-node u.cas)
    ?~  got  out
    =/  kid-weir=(unit weir:nexus)
      =/  kid-bol=(unit bole:tarball)  (~(get by dir.bol) name)
      ?~  kid-bol  ~
      ?~  fil.u.kid-bol  ~
      weir.u.fil.u.kid-bol
    (~(put by out) name [lobe.u.got kid-weir])
  =/  tree-gain=?  ?~(fil.bol %.n gain.u.fil.bol)
  =/  =tree:nexus  [nek tree-gain ~ fil dir-map]
  =/  [changed=? new-born=born:nexus new-silo=silo:nexus]
    (put-tree:nexus born silo peak now.bowl here settled-node tree)
  this(born new-born, silo new-silo)
::  Mirror Clay desks to /sys/clay/desks/[desk]/
::
++  sync-clay
  ^+  this
  ~?  dbg  "sync-clay: start"
  ::  MIRRORS NOTHING. The directory and the clay-state grub exist; no desk
  ::  is read here.
  ::
  ::  This arm used to scry clay for every desk on the ship and mirror each
  ::  one, reading every file typed (.^ %cr). On-load is atomic, so all of
  ::  that spent a single event's loom and a pill boot with fourteen desks
  ::  bailed %meme at 2GB and at 8GB alike -- the work is proportional to
  ::  total desk content, so no loom size is enough.
  ::
  ::  Nothing needs a mirror to exist at on-load. /code comes from +sync-gub,
  ::  which scries the grubbery desk directly, and the shell's launcher reads
  ::  each desk's docket straight from clay. A desk arrives here only when
  ::  someone mounts it with +mount-to-grubbery, and the clay subscription
  ::  +sync-clay-desk leaves behind keeps it current from then on.
  =.  this  (ensure-dir /sys/clay/desks)
  =/  known=(set desk)  (silt (lss-born /sys/clay/desks))
  =/  clay-rail=rail:tarball  [/sys/clay %'main.clay-state']
  (save-file clay-rail [[/ %clay-state] [%0 known]])
::
::  +ensure-clay-watch: the desk subscriptions this agent must hold.
::  %grubbery always — its commits are what /code is made of — plus every
::  desk already mirrored under /sys/clay/desks, which is the set someone
::  asked for. A %warp on the same wire REPLACES the one before it, so
::  this is idempotent: run it and the watch is live whether or not it
::  already was.
::
::  It has to be STATED, not inherited. The live subscription is a %next,
::  one shot, renewed by +on-clay-writ when the writ arrives. Miss one —
::  an event that failed, a pier restored from an older snapshot, an agent
::  that came up without it — and nothing renews it ever again. The desk
::  still mounts, |commit still reports the commit, and /code sits frozen
::  at the last sync with no error anywhere. ~bud spent a night in that
::  state (2026-11-17); hence an invariant re-stated at every cold start.
::
++  ensure-clay-watch
  ^+  this
  =/  known=(set desk)  (silt (lss-born /sys/clay/desks))
  =/  all=(list desk)  ~(tap in (~(put in known) %grubbery))
  |-  ^+  this
  ?~  all  this
  =.  this
    %-  emit-card
    [%pass /clay-desk/[i.all] %arvo %c %warp our.bowl i.all `[%next %z da+now.bowl /]]
  $(all t.all)
::
++  sync-clay-desk
  |=  dek=desk
  ^+  this
  =/  base=path  /sys/clay/desks/[dek]
  =/  pax=path   /(scot %p our.bowl)/[dek]/(scot %da now.bowl)
  ::  Scry for all file paths in desk
  ::  Each path is like /app/foo/hoon where last element is mark
  =/  files=(list path)  .^((list path) %ct pax)
  ::  Build the desk as ONE bole and land it with a single ball update:
  ::  one notify for the whole commit (a dir keep gets one news, not one
  ::  per file), and files gone from Clay are tombed by +sync-bole because
  ::  they are absent from the bole. Unchanged files cost nothing —
  ::  +record:si skips when content, blot, marc and gain all match.
  =/  bol=bole:tarball
    %+  roll  files
    |=  [fyl=path acc=bole:tarball]
    ^+  acc
    ?.  ?=([@ @ *] fyl)  acc
    =/  mar=@tas   (rear fyl)
    =/  sans=path  (snip `(list @ta)`fyl)
    =/  stem=@ta   (rear sans)
    =/  dir=path   (snip `(list @ta)`sans)
    =/  name=@ta   (cat 3 stem (cat 3 '.' mar))
    =/  new-vase=vase  .^(vase %cr (weld pax fyl))
    =/  res=(each vase tang)
      (validate-noun / [/ mar] q.new-vase)
    ?.  ?=(%& -.res)
      ~&  >>  [%sync-clay-vale-failed mar fyl]
      acc
    (~(put bo:tarball acc) [dir name] [[/ mar] q.p.res])
  ::  per-file gain from born (+put:bo writes %.n), so a bulk write never
  ::  flips a file's gain; the root pulp keeps the dir's own neck/weir/gain.
  =.  bol
    =/  cur=lump:tarball  (fall fil:(peek-ball-now base) *lump:tarball)
    =/  root=pulp:tarball  (fall fil.bol *pulp:tarball)
    =.  bol  bol(fil `root(neck neck.cur, weir weir.cur, gain gain.cur))
    |^  (walk bol base)
    ++  walk
      |=  [b=bole:tarball at=path]
      ^-  bole:tarball
      :_  (~(urn by dir.b) |=([k=@ta kid=bole:tarball] (walk kid (snoc at k))))
      ?~  fil.b  ~
      :-  ~
      %=  u.fil.b
        contents
          %-  ~(urn by contents.u.fil.b)
          |=  [name=@ta e=[=bask:tarball gain=?]]
          e(gain (lookup-gain [at name]))
      ==
    --
  =.  this  (load-ball-changes base bol %.y)
  ::  Subscribe to %next %z on desk root
  ~?  dbg  "sync-clay-desk: subscribing to {<dek>}"
  %-  emit-card
  [%pass /clay-desk/[dek] %arvo %c %warp our.bowl dek `[%next %z da+now.bowl /]]
::  +refs-inc: bump the bins refcount of every artifact key in a lode's
::  keys (one reference per rail). New keys store the built from builds.
::
++  refs-inc
  |=  [=keys:nexus builds=(map @uv built:nexus)]
  ^-  bins:nexus
  %+  roll  ~(tap by keys)
  |=  [[* ckey=@uv] acc=_bins]
  =/  existing=(unit [refs=@ud =built:nexus])  (~(get by acc) ckey)
  ?^  existing
    (~(put by acc) ckey u.existing(refs +(refs.u.existing)))
  (~(put by acc) ckey [1 (~(got by builds) ckey)])
::  +refs-dec: drop one reference per rail; delete at zero.
::
++  refs-dec
  |=  =keys:nexus
  ^-  bins:nexus
  %+  roll  ~(tap by keys)
  |=  [[* ckey=@uv] acc=_bins]
  =/  entry=(unit [refs=@ud =built:nexus])  (~(get by acc) ckey)
  ?~  entry  acc
  ?:  (lte refs.u.entry 1)
    (~(del by acc) ckey)
  (~(put by acc) ckey u.entry(refs (dec refs.u.entry)))
::  Seed bins with hardcoded bootstrap marcs so peek-grub can
::  validate files before the build system compiles mark files.
::
++  bootstrap-marcs
  ::  Compile the 4 foundational marks from their real source in /gub/mar/.
  ::  Needed before sync-gub so marks exist to validate incoming files.
  ::  build-code forces these same sources into every code nexus later.
  ::
  ^+  this
  =/  pax=path  /(scot %p our.bowl)/grubbery/(scot %da now.bowl)
  =/  names=(list @ta)  ~[%hoon %tang %mime %kelvin]
  %+  roll  names
  |=  [nam=@ta acc=_this]
  =/  src=@t  !<(@t .^(vase %cr (weld pax /gub/mar/[nam]/hoon)))
  =/  compiled=(each vase tang)
    (build-hoon:build sut /gub/mar/[nam]/hoon src 0)
  ?.  ?=(%& -.compiled)
    ~&  >>>  "bootstrap-marcs: FAILED to compile {(trip nam)}"
    %-  (slog p.compiled)
    acc
  =/  =marc:tarball  (build-marc:marks p.compiled)
  =/  marc-vase=vase  !>(marc)
  =/  =built:nexus  [%vase marc-vase]
  =/  ckey=@uv  (sham built)
  =.  bins.acc  (~(put by bins.acc) ckey [1 built])
  ::  Register in the root code namespace under its source rail
  =/  =lode:nexus  (fall (~(get by code.acc) /code) *lode:nexus)
  =.  keys.lode  (~(put by keys.lode) (source-rail:tarball %mar [/ nam]) ckey)
  =.  code.acc  (~(put by code.acc) /code lode)
  acc
::  +skip-set: rails safe to reuse for an incremental build.
::
::    Returns [skip skip-deps] for build-inc; empty means full sweep.
::    Sweeps unless the changed set is known, a prior graph exists,
::    and no changed rail is new to the graph — creates can change
::    import resolution of unchanged files, so they always sweep.
::    This is load-bearing, not an optimization shortcut.
::    Foundational mark rails are force-injected from gub into every
::    fold's ball, so they can change without a write under the fold:
::    always treat them as changed (they cache-hit when stable). The
::    subject is a dep of every file: if its recorded key is not the
::    current hash it is a changed dep, and its reverse closure is
::    everything — the ordinary rule sweeps, no sentinel branch.
::    Otherwise every keyed rail outside the reverse closure of the
::    changed set is reused, carrying its prior key, result (from
::    bins; missing means rebuild normally), and graph edges.
::
++  skip-set
  |=  [cod=path =lode:nexus changed=(unit (set rail:tarball))]
  ^-  $:  skip=(map rail:tarball [key=@uv res=build-result:build])
          skip-deps=(map rail:tarball (set rail:tarball))
      ==
  =/  none
    ^-  $:  skip=(map rail:tarball [key=@uv res=build-result:build])
            skip-deps=(map rail:tarball (set rail:tarball))
        ==
    [~ ~]
  ?~  changed  none
  ?:  =(~ deps.lode)  none
  ::  Relativize changed rails to the fold. A rail outside the fold
  ::  or absent from the prior graph (a create) forces a sweep.
  =/  rel=(unit (set rail:tarball))
    =/  out  *(set rail:tarball)
    =/  todo  ~(tap in u.changed)
    |-
    ?~  todo  `out
    ?.  =(cod (scag (lent cod) path.i.todo))  ~
    =/  rr=rail:tarball  [(slag (lent cod) path.i.todo) name.i.todo]
    ?.  (~(has by deps.lode) rr)  ~
    $(todo t.todo, out (~(put in out) rr))
  ?~  rel
    ~?  dbg  "skip-set: create or foreign rail in diff, full sweep"
    none
  ::  Foundational marks: changed by fiat, every build
  =/  seed=(set rail:tarball)
    %+  roll  `(list @ta)`~[%hoon %tang %mime %kelvin]
    |=  [nam=@ta acc=_u.rel]
    =/  r=rail:tarball  [/mar (cat 3 nam '.hoon')]
    ?.((~(has by deps.lode) r) acc (~(put in acc) r))
  ::  The subject: a changed dep like any other
  =?  seed  !=(`sut-hash (~(get by keys.lode) sut-rail:nexus))
    ~?  dbg  "skip-set: subject changed"
    (~(put in seed) sut-rail:nexus)
  =/  closure=(set rail:tarball)  (reverse-closure:build deps.lode seed)
  %+  roll  ~(tap by keys.lode)
  |=  [[=rail:tarball key=@uv] acc=_none]
  ?:  (~(has in closure) rail)  acc
  =/  entry=(unit [refs=@ud =built:nexus])  (~(get by bins) key)
  ?~  entry  acc
  =/  res=(unit build-result:build)
    ?-  -.built.u.entry
      %vase  `[%& vase.built.u.entry]
      %tang  `[%| tang.built.u.entry]
      %mime  ~
    ==
  ?~  res  acc
  :-  (~(put by skip.acc) rail [key u.res])
  (~(put by skip-deps.acc) rail (~(gut by deps.lode) rail ~))
::  +ball-diff: rails that differ between two balls (either side
::  missing, or blot/content changed).
::
++  ball-diff
  |=  [a=ball:tarball b=ball:tarball]
  ^-  (set rail:tarball)
  =/  ma  (~(gas by *(map rail:tarball sang:tarball)) ~(tap ba:tarball a))
  =/  mb  (~(gas by *(map rail:tarball sang:tarball)) ~(tap ba:tarball b))
  %-  ~(gas in *(set rail:tarball))
  %+  weld
    %+  murn  ~(tap by ma)
    |=  [r=rail:tarball s=sang:tarball]
    ^-  (unit rail:tarball)
    =/  t=(unit sang:tarball)  (~(get by mb) r)
    ?~  t  `r
    ?:  ?&(=(p.s p.u.t) =((sang-noun:tarball s) (sang-noun:tarball u.t)))  ~
    `r
  %+  murn  ~(tap by mb)
  |=  [r=rail:tarball *]
  ^-  (unit rail:tarball)
  ?:((~(has by ma) r) ~ `r)
::  Compile a code nexus into its lode in the code map.
::
::  The subject is a dependency. An agent upgrade changes sut, and a
::  nexus built against the old subject fails !< extraction at the
::  kernel boundary — so every file depends on sut-rail:nexus, a node
::  in deps.lode keyed by the subject hash (state %3). A changed
::  subject is a changed dep: skip-set's reverse closure sweeps
::  everything, and +ensure-code-namespace asks the same "is this
::  dep's recorded key current" as it would of any file, as the reload
::  walk enters each directory. No-op when the subject is unchanged —
::  ordinary restarts stay free.
::
::  The same rule elsewhere: derived state is updated at the write that
::  changes the truth it derives from. +load-ball-changes deregisters
::  vanished namespaces and rebuilds changed sources as part of the
::  write; nothing rescans the tree afterwards.
::
++  build-code
  |=  [cod=path changed=(unit (set rail:tarball))]
  ^+  this
  (build-code-with cod changed %.y)
::  +build-held: the next chunk of the first held build, and another wake
::  while any is held. Halted, nothing runs; resume asks for the wake.
::
++  build-held
  ^+  this
  ?:  |(halt =(~ held))  this
  ::  nothing new changed: the hold already knows what did
  =.  this  (build-code-with -:(snag 0 ~(tap by held)) `~ %.y)
  ?:  =(~ held)  this
  =.  cards
    :_  cards
    [%pass /behn/build %arvo %b %wait (add now.bowl take-pause)]
  this
::  +build-code-with: build-code, choosing whether to cascade reloads.
::
::  reload=%.n when the caller is itself a reload walk (cold-start's
::  sync-gub, ensure-code-namespace): the walk reloads everything the
::  namespace governs on its way down. Cascading from inside the build
::  would reload directories whose nexuses resolve into namespaces the
::  walk hasn't reached yet — stale artifacts, failed extracts, bangs.
::  %.y for a live source change, where the build is the only trigger.
::
::  A live build is also the one that may take more than one event. It
::  compiles +build-budget of source and, with work left, holds the
::  rest in `held` and asks behn for a wake; +build-held runs the next
::  chunk. Until the last chunk lands the namespace keeps its old lode,
::  so its nexuses run the code they had, and a request waits at most
::  one chunk rather than the whole build. A held namespace written to
::  again adds the rails to its hold. A reload walk cannot wait: it
::  builds whatever is held to the end, at once.
::
++  build-code-with
  |=  [cod=path changed=(unit (set rail:tarball)) reload=?]
  ^+  this
  ~?  dbg  "build-code: start {(spud cod)}"
  ::  1. Source: get ball, force foundational marks
  ::
  =/  src-ball  (peek-ball-now cod)
  =^  src-ball  this  (force-foundational-marks cod src-ball)
  ::  2. Compile: reconstruct cache, run incremental build
  ::
  ::  changed is the set of ball-absolute rails known to have changed;
  ::  ~ means unknown and forces a full sweep. skip-set turns it into
  ::  the rails provably safe to reuse. A hold adds what changed since
  ::  the lode, and what its earlier chunks compiled.
  ::
  =/  =lode:nexus   (fall (~(get by code) cod) *lode:nexus)
  =/  old-keys       keys.lode
  =/  hol=(unit hold:nexus)  (~(get by held) cod)
  =?  changed  ?=(^ hol)
    ?:  |(?=(~ changed) ?=(~ changed.u.hol))  ~
    `(~(uni in u.changed) u.changed.u.hol)
  =/  old-cache=build-cache:build
    %-  ~(uni by (took %bins-to-cache |.((bins-to-cache:build bins))))
    ?~(hol ~ made.u.hol)
  =/  skp            (took %build-skip-set |.((skip-set cod lode changed)))
  =/  budget=@ud     ?:(reload build-budget 0)
  =/  res
    %+  took  %build-all
    |.
    %-  build-inc:build
    :*  sut  src-ball  old-cache  skip.skp  skip-deps.skp
        budget  ?~(hol ~ fails.u.hol)
    ==
  ?.  done.res
    ~?  dbg  "build-code: holding {(spud cod)} for the next event"
    ::  the wake goes out when the first hold does; +build-held asks
    ::  for each one after
    =?  cards  =(~ held)
      :_  cards
      [%pass /behn/build %arvo %b %wait (add now.bowl take-pause)]
    this(held (~(put by held) cod [changed cache.res fails.res]))
  =.  held  (~(del by held) cod)
  ~?  dbg  "build-code: compiled {<~(wyt by results.res)>} results"
  ::  3. Index: the built artifact for each result, by key
  ::
  =/  builds=(map @uv built:nexus)
      (took %index-results |.((index-results res src-ball)))
  ::  ONE line for every file that did not build, not one per file: each
  ::  failure is stored as a %tang where the explorer shows it.
  ::
  =/  bad=@ud
    (lent (skim ~(val by builds) |=(b=built:nexus ?=(%tang -.b))))
  ~?  >>  (gth bad 0)
    "grubbery: {<bad>} files under {(spud cod)} did not compile; the explorer shows each trace"
  ::  4. Update bins: one reference per artifact rail, new then old
  ::
  =.  bins  (took %refs-inc |.((refs-inc (artifacts:nexus keys.res) builds)))
  =.  bins  (took %refs-dec |.((refs-dec (artifacts:nexus old-keys))))
  ::  5. GC vale cache: drop entries whose marc was removed
  ::
  =.  vale  (gc-vale-cache vale bins)
  ::  6. Store lode. keys.res carries the subject node's key (the hash
  ::  it was built under) alongside every file's, so a later build can
  ::  see a changed subject as a changed dep.
  ::
  =.  lode  [keys.res deps.res]
  =.  code  (~(put by code) cod lode)
  ::  7. Validate marks: re-clam grubs through changed marks
  ::
  =.  this
    (took %validate-marks |.((validate-marks cod old-keys keys.res)))
  ::  8. Reload nexuses whose compiled code changed (unless the caller
  ::  reloads the whole tree afterwards — cold-start)
  ::
  =?  this  reload
    (took %reload-changed-nexuses |.((reload-changed-nexuses cod old-keys keys.res)))
  ~?  dbg  "build-code: done"
  this
::  Force foundational mark sources into born and the src-ball.
::  Overwrites any user modifications; these marks are immutable.
::
++  force-foundational-marks
  |=  [cod=path src-ball=ball:tarball]
  ^-  [ball:tarball _this]
  =/  pax=path  /(scot %p our.bowl)/grubbery/(scot %da now.bowl)
  %+  roll  `(list @ta)`~[%hoon %tang %mime %kelvin]
  |=  [nam=@ta [acc=_src-ball sat=_this]]
  =/  src=vase  .^(vase %cr (weld pax /gub/mar/[nam]/hoon))
  =/  val=(each vase tang)  (validate-noun:sat cod [/ %hoon] q.src)
  ?.  ?=(%& -.val)  [acc sat]
  =/  dest=rail:tarball  [(weld cod /mar) (cat 3 nam '.hoon')]
  =/  =sang:tarball  [[/ %hoon] %& p.val]
  ::  write to born (record skips if unchanged)
  =.  sat  ?^((get-born:sat dest) sat (init-born:sat dest))
  =.  sat  (record:sat dest [[/ %hoon] q.src] %.n ~)
  ::  inject into src-ball
  [(~(put ba:tarball acc) [/mar (cat 3 nam '.hoon')] sang) sat]
++  index-results
  |=  [res=build-out:build src-ball=ball:tarball]
  ^-  (map @uv built:nexus)
  ::  mimes are self-compiled artifacts: the mime itself
  =/  builds=(map @uv built:nexus)
    %+  roll  ~(tap ba:tarball src-ball)
    |=  [[=rail:tarball =sang:tarball] bld=(map @uv built:nexus)]
    ?.  &(=([/ %mime] p.sang) ?=(%& -.q.sang))  bld
    =/  =mime  !<(mime (need-vase:tarball sang))
    (~(put by bld) (~(got by keys.res) rail) [%mime mime])
  ::  compiled hoon results
  %+  roll  ~(tap by results.res)
  |=  [[=rail:tarball =build-result:build] bld=_builds]
  =/  sang=(unit sang:tarball)  (~(get ba:tarball src-ball) rail)
  ?:  ?&(?=(^ sang) =([/ %mime] p.u.sang))  bld
  =/  =built:nexus
    ?:  ?=(%| -.build-result)
      ~?  dbg  "build-code: {(spud (snoc path.rail name.rail))} did not compile"
      [%tang p.build-result]
    =/  val-err=(unit tang)  (validate-build rail p.build-result)
    ?^  val-err
      ~?  dbg  "build-code: validate-build failed: {(spud (snoc path.rail name.rail))}"
      [%tang u.val-err]
    ::  Stored as a raw vase; every reader (+get-marc, +build-nexus, the
    ::  %code take) does the !< extraction again, and validate-build has
    ::  just done it once here to check the shape. The clean form is a
    ::  built kind per artifact — [%marc marc], [%nexus nexus] — extracted
    ::  once at index time, as bootstrap-marcs already does for the
    ::  foundational marks. Not built: built is in bins and in the %code
    ::  take, so it is a derived-state migration plus a type ripple
    ::  through every reader, for a per-read saving. Do it when the
    ::  readers are being touched anyway.
    [%vase p.build-result]
  (~(put by bld) (~(got by keys.res) rail) built)
::
++  gc-vale-cache
  |=  [=vale:nexus =bins:nexus]
  ^-  vale:nexus
  %-  ~(gas by *vale:nexus)
  %+  skip  ~(tap by vale)
  |=  [[lob=nobe:nexus ckey=@uv] *]
  ::  drop if mark was removed or lobe was tombstoned from silo
  |(!(~(has by bins) ckey) !(~(has by nouns.silo) lob))
::  Look up the leaf ject a hist entry points at, if any.
::
++  hist-leaf
  |=  [sok=hist:nexus cas=cass:clay]
  ^-  (unit leaf:nexus)
  =/  pv=(unit pace:hist:nexus)  (get-pace:hist:nexus sok cas)
  ?~  pv  ~
  =/  got  (~(get by jects.silo) lobe.u.pv)
  ?~  got  ~
  ?.  ?=(%leaf -.ject.u.got)  ~
  `leaf.ject.u.got
::  Incremental vale GC for the record/delete hot path: when a
::  replaced or tombed leaf's noun no longer lives in the silo,
::  drop just its cache entry. O(log V) instead of the full sweep,
::  which stays at the sites where lobes die in bulk (drop-hist,
::  snap release, build-code).
::
::  NB: precise eviction covers the record/delete path only. Entries
::  orphaned indirectly (bang-noun ref cascades, the same content
::  cached under a second mark) persist until a bulk-sweep site runs,
::  so vale can leak slowly on a quiet ship. If that ever matters,
::  add an opportunistic full sweep at commit/snap — or size-cap and
::  clear the whole map, since every entry rebuilds lazily on miss
::  and staleness is impossible (keys are content-addressed).
::
++  gc-vale-prev
  |=  prev=(unit leaf:nexus)
  ^-  vale:nexus
  ?~  prev  vale
  ?:  (~(has by nouns.silo) lobe.u.prev)  vale
  ::  evict every cached verdict for this noun, across any build key —
  ::  the ckey is derived at read now, not stored on the leaf. Over-
  ::  eviction is harmless: entries rebuild lazily on miss.
  %-  ~(gas by *vale:nexus)
  %+  skip  ~(tap by vale)
  |=  [[n=nobe:nexus @uv] (unit tang)]
  =(n lobe.u.prev)
::  The same incremental eviction for a transfer's released refs. A
::  transfer used to run the full +gc-vale-cache sweep, which rebuilds
::  the whole map, on every want, data merge and snap expiry
::  (gwbtc/grubbery#119). Read the cache keys of the leaves a release
::  names BEFORE releasing them (+vale-keys-of), then drop the entries
::  whose noun the release took out of the silo (+gc-vale-keys).
::  Cascades through released trees are left to the bulk sweeps, as
::  for +gc-vale-prev.
::
++  vale-keys-of
  |=  refs=lobes:nexus
  ^-  (list nobe:nexus)
  %+  murn  ~(tap in jects.refs)
  |=  j=jobe:nexus
  ^-  (unit nobe:nexus)
  =/  got  (~(get by jects.silo) j)
  ?~  got  ~
  ?.  ?=(%leaf -.ject.u.got)  ~
  `lobe.leaf.ject.u.got
::
++  gc-vale-keys
  |=  nobes=(list nobe:nexus)
  ^-  vale:nexus
  =/  gone=(set nobe:nexus)  (silt nobes)
  %-  ~(gas by *vale:nexus)
  %+  skip  ~(tap by vale)
  |=  [[n=nobe:nexus @uv] (unit tang)]
  &((~(has in gone) n) !(~(has by nouns.silo) n))
::  Validate marks: for each changed mark in bin/mar/, build a vale gate
::  Walk ball under a code namespace, pruning at child code namespaces.
::  Returns all [fold lump] pairs governed by this code namespace —
::  i.e. under scope but not under a deeper code namespace.
::
++  governed-dirs
  |=  cod=path
  ^-  (list [=fold:tarball =lump:tarball])
  =/  scope=path  (snip `(list @ta)`cod)
  =/  sub=ball:tarball  (peek-ball-now scope)
  =/  out=(list [=fold:tarball =lump:tarball])  ~
  =|  here=path
  |-
  ::  Check if any child is a code namespace — if so, this directory
  ::  is another code namespace's scope, not ours. Prune entirely.
  ::  Exception: here=~ is our own scope (we expect our own /code child).
  =/  has-child-code=?
    %+  lien  ~(tap by dir.sub)
    |=  [name=@ta kid=ball:tarball]
    ?&(=(%code name) ?=(^ fil.kid) ?=(^ neck.u.fil.kid) =([/ %code] u.neck.u.fil.kid))
  ::  Collect this node if it has a lump
  =?  out  ?=(^ fil.sub)
    [[(weld scope here) u.fil.sub] out]
  ::  Child code namespace means everything below is governed by it, not us.
  ::  Collect the node but don't descend. Exception: here=~ is our own scope.
  ?:  ?&(has-child-code !=(here ~))
    out
  ::  Descend into children, skipping the code directory itself
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.sub)
  |-
  ?~  kids  out
  =/  [name=@ta kid=ball:tarball]  i.kids
  =?  out  !=(name %code)
    ^$(here (snoc here name), sub kid)
  $(kids t.kids)
::  Walk ball under a code namespace, collecting all files governed by it.
::  Prunes at child code namespaces.
::
++  governed-files
  |=  cod=path
  ^-  (list [=rail:tarball =sang:tarball lob=jobe:nexus])
  =/  dirs=(list [=fold:tarball =lump:tarball])  (governed-dirs cod)
  %-  zing
  %+  turn  dirs
  |=  [=fold:tarball =lump:tarball]
  %+  murn  ~(tap by contents.lump)
  |=  [name=@ta =sang:tarball gain=? bang=(unit tang)]
  =/  sk=(unit hist:nexus)  (~(get bo:nexus now.bowl born) [fold name])
  ?~  sk  ~
  =/  top=(unit [key=cass:clay val=entry:hist:nexus])  (ram:hon:hist:nexus u.sk)
  ?~  top  ~
  `[[fold name] sang lobe.pace.val.u.top]
::  and clam all grubs with that mark through validate-vase.
::  On success, updates grubs in ball with clammed vases.
::  On failure, downgrades the mark to .tang in new-bin.
::
::  +changed-artifacts: the marks (%mar) or nexuses (%nex) whose build
::  key differs between two key maps — new or rebuilt — with their
::  address (blot or neck) and current artifact. The one diff both
::  post-build sweeps run on.
::
++  changed-artifacts
  |=  [kind=?(%mar %nex) old=keys:nexus new=keys:nexus]
  ^-  (list [ckey=@uv addr=rail:tarball =built:nexus])
  %+  murn  ~(tap by new)
  |=  [r=rail:tarball ckey=@uv]
  ^-  (unit [@uv rail:tarball built:nexus])
  =/  addr=(unit [?(%mar %nex) rail:tarball])  (rail-addr:tarball r)
  ?~  addr  ~
  ?.  =(kind -.u.addr)  ~
  ?:  =(`ckey (~(get by old) r))  ~
  =/  entry=(unit [refs=@ud =built:nexus])  (~(get by bins) ckey)
  ?~  entry  ~
  `[ckey +.u.addr built.u.entry]
::
++  validate-marks
  |=  [cod=path old=keys:nexus new=keys:nexus]
  ^+  this
  =/  changed=(list [ckey=@uv =blot:tarball =built:nexus])
    (changed-artifacts %mar old new)
  ::  Collect all grubs whose mark.ns = this code namespace.
  ::
  ::  This is a scan of every grub in born, per build, as is the
  ::  directory scan in +reload-changed-nexuses. Correct, and O(the
  ::  whole tree) each time. When builds are noticeably slow the fix is
  ::  a reverse index maintained at write time — blot -> grubs here,
  ::  neck -> directories there — so a changed artifact finds its
  ::  consumers by lookup. Not built: it is new state with its own
  ::  invariants, and nothing is slow yet.
  =/  all-grubs=(list [=rail:tarball lob=jobe:nexus =leaf:nexus])
    %-  zing
    %+  turn  ~(tap of born)
    |=  [fold=path node=[fold=hist:nexus file=(map @ta hist:nexus)]]
    %+  murn  ~(tap by file.node)
    |=  [name=@ta sk=hist:nexus]
    =/  top=(unit [key=cass:clay val=entry:hist:nexus])
      (ram:hon:hist:nexus sk)
    ?~  top  ~
    ::  a culled grub is retained in born but gone to any reader; it is
    ::  not live state to validate, and re-recording it would un-cull it
    ?:  (~(gone-file pk:nexus peak) [fold name] key.u.top)  ~
    =/  entry  (~(get by jects.silo) lobe.pace.val.u.top)
    ?~  entry  ~
    ?.  ?=(%leaf -.ject.u.entry)  ~
    ::  the namespace a grub resolves its mark from is derived at its
    ::  position, not stored; keep only grubs governed by the namespace
    ::  whose marks changed
    =/  res  (resolve-built fold %mar blot.leaf.ject.u.entry)
    ?~  res  ~
    ?.  =(cod namespace.u.res)  ~
    `[[fold name] lobe.pace.val.u.top leaf.ject.u.entry]
  ::  Process each changed mark
  =/  remaining=_changed  changed
  |-
  ?~  remaining  this
  =/  [ckey=@uv =blot:tarball =built:nexus]  i.remaining
  =/  nam=@tas  (rail-to-arm:tarball blot)
  ::  Skip foundational marks -- re-validating all .hoon/.mime/etc
  ::  files through them would cascade into build-code loops.
  ?:  ?=(?(%hoon %tang %mime %kelvin) nam)
    $(remaining t.remaining)
  ::  Find all grubs with this mark
  =/  grubs=(list [=rail:tarball lob=jobe:nexus =leaf:nexus])
    %+  skim  all-grubs
    |=  [=rail:tarball lob=jobe:nexus =leaf:nexus]
    =(blot blot.leaf)
  ?~  grubs  $(remaining t.remaining)
  ::  Get marc, or skip if mark failed to compile
  =/  marc-res=(each marc:tarball tang)
    ?.  ?=(%vase -.built)
      |+?:(?=(%tang -.built) tang.built ~[leaf+"validate-marks: {(trip nam)} failed"])
    (mule |.(!<(marc:tarball vase.built)))
  ?:  ?=(%| -.marc-res)
    ~&  >>  "validate-marks: {(trip nam)} marc failed"
    $(remaining t.remaining)
  ::  Validate each grub, threading state for cache
  =/  grubs=(list [=rail:tarball lob=jobe:nexus =leaf:nexus])  grubs
  =/  [n-ok=@ud n-boom=@ud]  [0 0]
  =.  this
    |-
    ?~  grubs  this
    =/  [=rail:tarball lob=jobe:nexus =leaf:nexus]  i.grubs
    =/  noun=*  noun:(~(got by nouns.silo) lobe.leaf)
    =/  hit  (vale-hit lob ckey)
    =/  res=(each vase tang)
      ?^  hit
        ?~  u.hit  &+[type:p.marc-res noun]
        |+u.u.hit
      =/  val  (validate-vase vale:p.marc-res noun)
      ?:(?=(%| -.val) val &+[type:p.marc-res noun])
    =?  this  ?=(~ hit)
      (vale-put lob ckey ?:(?=(%& -.res) ~ `p.res))
    ?:  ?=(%& -.res)
      =.  this  (save-file rail [blot.leaf noun])
      =.  n-ok  +(n-ok)
      $(grubs t.grubs)
    ~&  >>  "validate-marks: boom {(spud (snoc path.rail name.rail))}"
    %-  (slog p.res)
    =.  this
      (save-file rail [blot noun])
    =.  n-boom  +(n-boom)
    $(grubs t.grubs)
  ~?  dbg  "validate-marks: {(trip nam)} — {<n-ok>} ok, {<n-boom>} boom"
  $(remaining t.remaining)
::
++  revalidate-all
  ^+  this
  ~?  dbg  "revalidate-all: start"
  =/  all-grubs=(list [=rail:tarball lob=jobe:nexus =leaf:nexus])
    %-  zing
    %+  turn  ~(tap of born)
    |=  [fold=path node=[fold=hist:nexus file=(map @ta hist:nexus)]]
    %+  murn  ~(tap by file.node)
    |=  [name=@ta sk=hist:nexus]
    =/  top=(unit [key=cass:clay val=entry:hist:nexus])
      (ram:hon:hist:nexus sk)
    ?~  top  ~
    =/  entry  (~(get by jects.silo) lobe.pace.val.u.top)
    ?~  entry  ~
    ?.  ?=(%leaf -.ject.u.entry)  ~
    `[[fold name] lobe.pace.val.u.top leaf.ject.u.entry]
  ~?  dbg  "revalidate-all: {<(lent all-grubs)>} grubs"
  =/  [n-ok=@ud n-boom=@ud n-skip=@ud]  [0 0 0]
  |-
  ?~  all-grubs
    ~?  dbg  "revalidate-all: done — {<n-ok>} ok, {<n-boom>} boom, {<n-skip>} skip"
    this
  =/  [=rail:tarball lob=jobe:nexus =leaf:nexus]  i.all-grubs
  =/  nam=@tas  (rail-to-arm:tarball blot.leaf)
  ?:  ?=(?(%hoon %tang %mime %kelvin) nam)
    $(all-grubs t.all-grubs, n-skip +(n-skip))
  ::  resolve the mark fresh from the current build at this position; the
  ::  ckey and namespace are derived here, never read off the leaf
  =/  res-built  (resolve-built path.rail %mar blot.leaf)
  ?~  res-built
    ~&  >>  "revalidate-all: mark not resolvable for {(trip nam)}"
    $(all-grubs t.all-grubs, n-skip +(n-skip))
  =/  mark-ckey=@uv  ckey.u.res-built
  =/  marc-res=(each marc:tarball tang)
    ?.  ?=(%vase -.built.u.res-built)
      |+~[leaf+"revalidate-all: {(trip nam)} not a vase"]
    (mule |.(!<(marc:tarball vase.built.u.res-built)))
  ?:  ?=(%| -.marc-res)
    ~&  >>  "revalidate-all: marc failed for {(trip nam)}"
    $(all-grubs t.all-grubs, n-skip +(n-skip))
  =/  noun=*  noun:(~(got by nouns.silo) lobe.leaf)
  =/  res=(each vase tang)
    =/  val  (validate-vase vale:p.marc-res noun)
    ?:(?=(%| -.val) val &+[type:p.marc-res noun])
  =.  this  (vale-put lob mark-ckey ?:(?=(%& -.res) ~ `p.res))
  ?:  ?=(%& -.res)
    =.  this  (save-file rail [blot.leaf noun])
    $(all-grubs t.all-grubs, n-ok +(n-ok))
  ~&  >>  "revalidate-all: boom {(spud (snoc path.rail name.rail))}"
  %-  (slog p.res)
  =.  this  (save-file rail [blot.leaf noun])
  $(all-grubs t.all-grubs, n-boom +(n-boom))
::  Reload nexuses: for each changed nexus in bin/nex/, find all
::  directories using that neck, run on-load with the new code, and
::  apply the results (like reload-nexus). Crashes if any on-load fails.
::
++  reload-changed-nexuses
  |=  [cod=path old=keys:nexus new=keys:nexus]
  ^+  this
  =/  changed=(list [=neck:tarball =built:nexus])
    %+  turn  (changed-artifacts %nex old new)
    |=([* addr=rail:tarball =built:nexus] [addr built])
  ::  Process each changed nexus
  =/  remaining=_changed  changed
  |-
  ?~  remaining  this
  =/  [=neck:tarball =built:nexus]  i.remaining
  ::  Extract nexus or propagate error
  =/  nex-res=(each nexus:nexus tang)
    ?+  -.built  |+~[leaf+"reload-changed-nexuses: unexpected built type {<-.built>}"]
      %tang  |+tang.built
      %vase  (mule |.(!<(nexus:nexus vase.built)))
    ==
  ::  Find all directories using this neck, whose nek.ns = this namespace
  =/  dirs=(list fold:tarball)
    %+  murn  ~(tap of born)
    |=  [pax=path node=[fold=hist:nexus file=(map @ta hist:nexus)]]
    =/  top=(unit [key=cass:clay val=entry:hist:nexus])
      (ram:hon:hist:nexus fold.node)
    ?~  top  ~
    =/  entry  (~(get by jects.silo) lobe.pace.val.u.top)
    ?~  entry  ~
    ?.  ?=(%tree -.ject.u.entry)  ~
    ?~  nek.tree.ject.u.entry  ~
    ?.  =(neck u.nek.tree.ject.u.entry)  ~
    ::  the namespace this nexus builds from is derived at its position,
    ::  not stored; keep only dirs governed by the namespace that changed
    =/  res  (resolve-built pax %nex u.nek.tree.ject.u.entry)
    ?~  res  ~
    ?.  =(cod namespace.u.res)  ~
    `pax
  ?~  dirs  $(remaining t.remaining)
  ::  Run on-load and apply results for each directory
  ::  (reload-nexus-at handles bang/clear internally)
  =/  dir-remaining=(list fold:tarball)  dirs
  |-
  ?~  dir-remaining  ^$(remaining t.remaining)
  =/  dest=fold:tarball  i.dir-remaining
  ?:  ?=(%| -.nex-res)
    ~&  >>  "reload-changed-nexuses: bang {(spud (weld path.neck ~[name.neck]))} at {(spud dest)}"
    =.  this  (bang-nexus dest p.nex-res)
    $(dir-remaining t.dir-remaining)
  ~?  dbg  "reload-changed-nexuses: reloading {(spud (weld path.neck ~[name.neck]))} at {(spud dest)}"
  ~?  dbg  "reload-changed-nexuses: reload-nexus-at start"
  =.  this  (reload-nexus-at dest p.nex-res)
  ~?  dbg  "reload-changed-nexuses: reload-nexus-at done"
  =/  reload-bole  (peek-bole-now dest)
  ~?  dbg  "reload-changed-nexuses: spawn-all-files start"
  =.  this  (spawn-all-files dest reload-bole)
  ~?  dbg  "reload-changed-nexuses: spawn-all-files done"
  $(dir-remaining t.dir-remaining)
::  Validate a compiled artifact based on its source path.
::
::  Returns ~ if valid, (unit tang) if the artifact doesn't match
::  the expected type for its location:
::    mar/*        — mark door (has +grab, +grow)
::    nex/*        — nexus:nexus
::
++  validate-build
  |=  [=rail:tarball =vase]
  ^-  (unit tang)
  =/  dir=path  path.rail
  ::  Marks: validated by build-marc after compilation, not here.
  ::  Cached entries are marcs (not raw doors), so slob won't find arms.
  ?:  =(/mar (scag 1 dir))  ~
  ?:  =(/nex (scag 1 dir))
    =/  res=(each nexus:nexus tang)
      (mule |.(!<(nexus:nexus vase)))
    ?:(?=(%& -.res) ~ `(weld ~[leaf+"nexus {(trip name.rail)}: type mismatch"] p.res))
  ::  No validation for other paths (e.g. lib/*.hoon)
  ~
::  +gub-ball: build the /code ball from the desk's /gub files
::
::    Reads every file under /gub in the desk at pax and translates
::    each into a grub, restoring the dotted filename clay split
::    apart: /lib/foo/hoon becomes foo.hoon under /lib. A .hoon file
::    is stored under the hoon mark, sys.kelvin under the kelvin mark
::    at the root, and any other file is converted to mime through a
::    clay tube. Files that fail validation are reported and skipped.
::
::    Convention: a directory named bundle/ or *-bundle/ is a BUNDLE —
::    source that is DATA to the nexus that imports it, not code of this
::    namespace. A host nexus /&-imports the bundle and seeds it into a
::    tools nexus's own /code, where it compiles against that nexus's
::    subject. Compiling it here would run it against the wrong subject
::    and, under /nex, validate it as a nexus — a failure that bangs the
::    host nexus for a file it never executes. So everything under a
::    bundle directory is stored as mime, untouched. (tool-bundle,
::    notifications-bundle, forge/tool-bundle.)
::
::  +is-bundle-dir: the bundle convention — a directory segment that is
::  bundle or ends in -bundle
::
++  is-bundle-dir
  |=  seg=@ta
  ^-  ?
  =/  t=tape  (trip seg)
  =/  len=@ud  (lent t)
  ?|  =("bundle" t)
      &((gth len 7) =("-bundle" (slag (sub len 7) t)))
  ==
::
++  gub-ball
  |=  pax=path
  ^-  ball:tarball
  =/  files=(list path)  .^((list path) %ct (weld pax /gub))
  %+  roll  files
  |=  [fyl=path acc=ball:tarball]
  ?.  ?=([@ @ @ *] fyl)  acc
  =/  mar=@tas   (rear fyl)
  =/  sans=path  (snip `(list @ta)`fyl)
  =/  stem=@ta   (rear sans)
  =/  rel-dir=path  (slag 1 (snip `(list @ta)`sans))
  =/  name=@ta   (cat 3 stem (cat 3 '.' mar))
  =/  bundled=?  (lien rel-dir is-bundle-dir)
  ::  sys.kelvin: store as kelvin mark at root
  ?:  =(%'sys.kelvin' name)
    =/  =vase  .^(vase %cr (weld pax fyl))
    =/  val=(each ^vase tang)  (validate-noun /code [/ %kelvin] q.vase)
    ?.  ?=(%& -.val)
      ~&  >>>  "sync-gub: kelvin validation failed"
      acc
    (~(put ba:tarball acc) [/ %'sys.kelvin'] [[/ %kelvin] %& p.val])
  ?:  &(=(mar %hoon) !bundled)
    =/  =vase  .^(vase %cr (weld pax fyl))
    =/  val=(each ^vase tang)  (validate-noun /code [/ mar] q.vase)
    ?.  ?=(%& -.val)
      ~&  >>>  "sync-gub: validation failed for {(trip name)}: {(trip (render-tang:build p.val))}"
      acc
    (~(put ba:tarball acc) [rel-dir name] [[/ mar] %& p.val])
  ::  Non-hoon: convert to mime via tube, validate as %mime
  =/  =vase  .^(vase %cr (weld pax fyl))
  =/  tub=tube:clay  .^(tube:clay %cc (weld pax /[mar]/mime))
  =/  =mime  !<(mime (tub vase))
  =/  val=(each ^vase tang)  (validate-noun /code [/ %mime] [p q]:mime)
  ?.  ?=(%& -.val)
    ~&  >>>  "sync-gub: mime validation failed for {(trip name)}"
    acc
  (~(put ba:tarball acc) [rel-dir name] [[/ %mime] %& p.val])
::  +sync-gub: mirror /gub/ from clay into /code/, then build.
::  reload=%.n at cold-start (the tree is reloaded once from root after
::  every namespace is rebuilt); %.y on a live clay change.
::
++  sync-gub
  |=  reload=?
  ^+  this
  ~?  dbg  "sync-gub: start"
  =/  pax=path  /(scot %p our.bowl)/grubbery/(scot %da now.bowl)
  ::  Build the target ball for /code/ (see +gub-ball)
  =/  new-src=ball:tarball  (gub-ball pax)
  ::  Ensure %code neck on the source ball
  =/  src-lump=lump:tarball  (fall fil.new-src *lump:tarball)
  =.  new-src  new-src(fil `src-lump(neck `[/ %code]))
  ::  Land the source. The write rebuilds /code with exactly the changed
  ::  rails; then make sure /code is registered and current (first boot,
  ::  agent upgrade).
  ~?  dbg  "sync-gub: load-ball-changes start"
  =.  this  (load-ball-changes /code (ball-to-bole:tarball new-src) reload)
  ~?  dbg  "sync-gub: load-ball-changes done"
  (ensure-code-namespace /code)
::  List all files mirrored under a /sys/clay/desks/[desk] path
::  Returns Clay-style paths (like /app/foo/hoon) with mark as last element
::
++  list-clay-files
  |=  base=path
  ^-  (list path)
  (ball-to-paths / (peek-ball-now base))
::
++  ball-to-paths
  |=  [prefix=path bal=ball:tarball]
  ^-  (list path)
  =/  files=(list path)
    ?~  fil.bal  ~
    %+  turn  ~(tap by contents.u.fil.bal)
    |=  [name=@ta =sang:tarball gain=? bang=(unit tang)]
    ::  Reconstruct Clay path from dotted name: foo.hoon -> /prefix/foo/hoon
    =/  parts=(list @ta)  (split-dot name)
    ?~  parts  (snoc prefix name)
    (weld (snoc prefix i.parts) t.parts)
  =/  kids=(list path)
    %-  zing
    %+  turn  ~(tap by dir.bal)
    |=  [name=@ta sub=ball:tarball]
    ^$(prefix (snoc prefix name), bal sub)
  (weld files kids)
::  Split a @ta on the last dot: foo.hoon -> [foo /hoon]
::
++  split-dot
  |=  name=@ta
  ^-  (list @ta)
  =/  t=tape  (trip name)
  =/  idx=(unit @ud)
    =/  i=@ud  (lent t)
    |-  ^-  (unit @ud)
    ?:  =(0 i)  ~
    =.  i  (dec i)
    ?:  =('.' (snag i t))  `i
    $
  ?~  idx  ~[name]
  =/  pre=tape  (scag u.idx t)
  =/  suf=tape  (slag +(u.idx) t)
  ?:  |(=(~ pre) =(~ suf))  ~[name]
  ~[(crip pre) (crip suf)]
::  Handle %writ from Clay desk subscription
::
++  on-clay-writ
  |=  [dek=desk =riot:clay]
  ^+  this
  ?~  riot
    ::  Desk was deleted — unsub, remove mirror
    ~&  >>  "on-clay-writ: desk deleted {<dek>}"
    (unmount-clay-desk dek)
  ::  Desk changed — re-sync files and re-subscribe
  ~?  dbg  "on-clay-writ: desk changed {<dek>}"
  =.  this  (sync-clay-desk dek)
  =?  this  =(dek %grubbery)
    ~?  dbg  "on-clay-writ: triggering sync-gub"
    (sync-gub %.y)
  this
::
++  unmount-clay-desk
  |=  dek=desk
  ^+  this
  =.  this  (emit-card [%pass /clay-desk/[dek] %arvo %c %warp our.bowl dek ~])
  (cull [%| /sys/clay/desks/[dek]])
::  Subscribe to dill logs and sessions, create grubs for both.
::
++  sync-dill
  ^+  this
  ::  Create dill/logs grub and subscribe
  =.  this  (save-file [/sys/dill %'logs.dill-told'] [[/ %dill-told] *told:dill])
  =.  this  (set-gain-lane [%& /sys/dill %'logs.dill-told'] %.y)
  =.  this  (emit-card [%pass /dill/logs %arvo %d %logs `~])
  ::  Scry for sessions
  =/  sessions=(list @tas)
    ~(tap in .^((set @tas) %dy /(scot %p our.bowl)/$/(scot %da now.bowl)/sessions))
  ::  Unsubscribe from sessions no longer in dill
  =/  old=(list @ta)  (lis-born /sys/dill/sessions)
  =/  new=(set @tas)  (~(gas in *(set @tas)) sessions)
  =.  this
    %-  emit-cards
    %+  murn  old
    |=  ses=@ta
    ?:  (~(has in new) ses)  ~
    `[%pass /dill/session/[ses] %arvo %d %shot ses %flee ~]
  ::  Create grubs and subscribe
  =.  this
    %+  roll  sessions
    |=  [ses=@tas acc=_this]
    =/  acc  (save-file:acc [/sys/dill/sessions ses] [[/ %dill-blit] *(list blit:dill)])
    (set-gain-lane:acc [%& /sys/dill/sessions ses] %.y)
  %-  emit-cards
  %+  turn  sessions
  |=(ses=@tas [%pass /dill/session/[ses] %arvo %d %shot ses %view ~])
::  +sync-jael: mirror our keys into /sys/jael and subscribe to jael
::
++  sync-jael
  ^+  this
  ::  Ensure jael directory exists (properly tracked via load-ball-changes)
  =.  this  (ensure-dir /sys/jael)
  ::  Create grubs and subscribe
  =.  this
    (save-file [/sys/jael %'private-keys.jael-private-keys'] [[/ %jael-private-keys] *[life (map life ring)]])
  =.  this
    (save-file [/sys/jael %'public-keys.jael-public-keys-result'] [[/ %jael-public-keys-result] *public-keys-result:jael])
  ::  Subscribe to private keys
  =.  this
    (emit-card [%pass /jael/private %arvo %j %private-keys ~])
  ::  Subscribe to public keys for our ship
  %-  emit-cards
  ~[[%pass /jael/public %arvo %j %public-keys (silt ~[our.bowl])]]
::
++  on-jael-public
  |=  =public-keys-result:jael
  ^+  this
  (save-file [/sys/jael %'public-keys.jael-public-keys-result'] [[/ %jael-public-keys-result] public-keys-result])
::  /sys/gall: materialized gall subscriptions
::
::  Poke %grubbery with %gall-watch to subscribe to a gall agent.
::  Incoming facts are validated via marc and materialized as files.
::  Any grub can peek or watch the materialized data.
::
::  Poke format:
::    %gall-watch  [ship=@p agent=dude:gall path=path]
::    %gall-leave  [ship=@p agent=dude:gall path=path]
::
::  Directory structure per subscription:
::    /sys/gall/[ship]/[agent]/[path...]/
::      data         latest fact (blot from incoming cage mark)
::      live         loob: %.y when subscribed, %.n on kick/nack
::
::  Behavior:
::    - On %fact: look up marc for cage mark in /code/mar, validate,
::      save-file to data. Skip if no marc found.
::    - On %kick: set live to %.n, auto-resubscribe, set live to
::      %.y on successful %watch-ack.
::    - On %watch-ack with error: set live to %.n, don't retry.
::    - All files retain history in silo.
::    - Wire format: /gall-sub/{ship}/{agent}/{path...}
::
::
++  gall-sub-dir
  |=  [=ship agent=dude:gall =path]
  ^-  ^path
  (weld /sys/gall/subs/[(scot %p ship)]/[agent] path)
::
++  gall-sub-wire
  |=  [=ship agent=dude:gall =path]
  ^-  wire
  (weld /gall-sub/[(scot %p ship)]/[agent] path)
::  Subscribe to a gall agent, materialize at /sys/gall/
::
::  ============================ TODO ============================
::  !!  GAIN GALL SUBSCRIPTION GRUBS  !!
::  The materialized sub state under /sys/gall/subs/<ship>/<agent>/<path>/
::  (`live` + `data`) is NOT gained, so the self-clean/tomb GC can tomb it
::  WHILE THE SUBSCRIPTION IS STILL LIVE. Gain these grubs (%.y) for as long
::  as the sub is alive, so they persist as long as the sub does. Open q:
::  clear them on reboot if the sub itself doesn't survive a reboot.
::  =============================================================
::
++  gall-sub
  |=  [=ship agent=dude:gall =path]
  ^+  this
  =/  dir=^path  (gall-sub-dir ship agent path)
  =/  wir=wire   (gall-sub-wire ship agent path)
  ::  Ensure directory exists
  =.  this  (ensure-dir dir)
  ::  Create live file (%.y = subscribing)
  =.  this  (save-file [dir %live] [[/ %loob] %.y])
  ::  Subscribe
  ~?  dbg  "gall-sub: subscribing to {<ship>}/{(trip agent)}/{(spud path)}"
  (emit-card [%pass wir %agent [ship agent] %watch path])
::  Unsubscribe from a materialized gall subscription
::
++  gall-unsub
  |=  [=ship agent=dude:gall =path]
  ^+  this
  =/  dir=^path  (gall-sub-dir ship agent path)
  =/  wir=wire   (gall-sub-wire ship agent path)
  ~?  dbg  "gall-unsub: leaving {<ship>}/{(trip agent)}/{(spud path)}"
  =.  this  (emit-card [%pass wir %agent [ship agent] %leave ~])
  ::  Delete the subscription tree
  =.  pool  (~(lop of pool) dir)
  (load-ball-changes dir *bole:tarball %.y)
::  Handle signs from materialized gall subscriptions
::
++  take-gall-sub
  |=  [wir=wire =sign:agent:gall]
  ^+  this
  ::  Parse wire: /[ship]/[agent]/[path...]
  ?>  ?=([@ @ *] wir)
  =/  =ship  (slav %p i.wir)
  =/  agent=dude:gall  i.t.wir
  =/  =path  t.t.wir
  =/  dir=^path  (gall-sub-dir ship agent path)
  ?-    -.sign
      %poke-ack
    ~&  >>>  "gall-sub: unexpected poke-ack on sub wire"
    this
  ::
      %watch-ack
    ?~  p.sign
      ::  Success — set live to %.y
      ~?  dbg  "gall-sub: watch-ack ok {<ship>}/{(trip agent)}/{(spud path)}"
      (save-file [dir %live] [[/ %loob] %.y])
    ::  Failed — set live to %.n, don't retry
    ~&  >>>  "gall-sub: watch-ack failed {<ship>}/{(trip agent)}/{(spud path)}"
    %-  (slog u.p.sign)
    (save-file [dir %live] [[/ %loob] %.n])
  ::
      %fact
    ::  Validate via marc, save to data
    =/  mar=@tas  p.cage.sign
    =/  =blot:tarball  [/ mar]
    =/  vale=(unit $-(* vase))
      =/  res=(unit built:nexus)  (get-built / %mar blot)
      ?~  res  ~
      ?.  ?=(%vase -.u.res)  ~
      (mole |.(vale:!<(marc:tarball vase.u.res)))
    ?~  vale
      ::  No marc — fall back to page (original mark + raw noun)
      ~?  dbg  "gall-sub: no marc for {<mar>}, storing as page"
      (save-file [dir %data] [[/ %page] `[p=@tas q=*]`[mar q.q.cage.sign]])
    =/  res=(each vase tang)
      (validate-vase u.vale q.q.cage.sign)
    ?.  ?=(%& -.res)
      ~&  >>>  "gall-sub: vale failed for {<mar>}"
      this
    (save-file [dir %data] [[/ mar] q.p.res])
  ::
      %kick
    ::  Set live to %.n, auto-resubscribe
    ~?  dbg  "gall-sub: kicked from {<ship>}/{(trip agent)}/{(spud path)}, resubscribing"
    =.  this  (save-file [dir %live] [[/ %loob] %.n])
    (emit-card [%pass (gall-sub-wire ship agent path) %agent [ship agent] %watch path])
  ==
::  Resubscribe all existing gall subs on reload
::
++  sync-gall
  ^+  this
  =.  this  (ensure-dir /sys/gall)
  ::  Walk existing subscriptions under /sys/gall/subs/
  =/  subs=ball:tarball  (peek-ball-now /sys/gall/subs)
  =/  ships=(list [@ta ball:tarball])  ~(tap by dir.subs)
  |-
  ?~  ships  this
  =/  [ship-ta=@ta ship-ball=ball:tarball]  i.ships
  =/  agents=(list [@ta ball:tarball])  ~(tap by dir.ship-ball)
  =.  this
    |-
    ?~  agents  this
    =/  [agent-ta=@ta agent-ball=ball:tarball]  i.agents
    =.  this  (resub-gall-tree ship-ta agent-ta / agent-ball)
    $(agents t.agents)
  $(ships t.ships)
::  Recursively find subscription leaves (dirs with a 'live' file)
::  and resubscribe them.
::
++  resub-gall-tree
  |=  [ship-ta=@ta agent-ta=@ta pax=path sub=ball:tarball]
  ^+  this
  ::  If this dir has a live file, it's a subscription leaf — resubscribe
  =/  has-live=?
    ?&  ?=(^ fil.sub)
        (~(has by contents.u.fil.sub) %live)
    ==
  =.  this
    ?.  has-live  this
    =/  =ship  (slav %p ship-ta)
    =/  agent=dude:gall  agent-ta
    =/  wir=wire  (gall-sub-wire ship agent pax)
    ~?  dbg  "sync-gall: resubscribing {<ship>}/{(trip agent)}/{(spud pax)}"
    (emit-card [%pass wir %agent [ship agent] %watch pax])
  ::  Recurse into subdirectories
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.sub)
  |-
  ?~  kids  this
  =.  this  ^$(pax (snoc pax -.i.kids), sub +.i.kids)
  $(kids t.kids)
::  /sys/lick: local IPC ports (lick vane; unix sockets under .urb/dev/)
::
::    - A nexus opens a port by poking /sys/lick with blot [/ %lick-spin]
::      and a path payload; vere serves the socket at
::      <pier>/.urb/dev/grubbery/<name> (agent dir + port path, verbatim).
::    - Inbound %soak messages are materialized at /sys/lick/<name>/in as
::      [seq=@ud =mark noun=*]. seq increments per message so identical
::      payloads still fire a wave. Connection state (%connect/%disconnect
::      soaks from the runtime) lives at /sys/lick/<name>/live as a loobean.
::    - Outbound: blot [/ %lick-spit] with [name mark noun] payload.
::      Blot [/ %lick-shut] closes the port and deletes its tree.
::    - Ports are respun from the tree on reload (sync-lick); the vane
::      itself re-registers sockets with vere on %born.
::    - /live is advisory: %connect/%disconnect are ordinary soak marks,
::      so a local client could spoof them. The socket is same-user-only
::      (unix perms), so this is a footgun note, not a security boundary.
::    - Runtime port errors (%error soaks) persist at /sys/lick/<name>/err.
::
++  lick-dir
  |=  name=path
  ^-  path
  (weld /sys/lick name)
::
++  lick-wire
  |=  name=path
  ^-  wire
  (weld /lick name)
::
++  handle-lick-spin
  |=  [name=path gained=?]
  ^+  this
  ?~  name
    ~&  >>>  "lick: refusing to spin empty port name"
    this
  =/  dir=path  (lick-dir name)
  =.  this  (ensure-dir dir)
  =.  this
    ?^  (peek-grub-now dir %live)  this
    (save-file [dir %live] [[/ %loob] %.n])
  =?  this  gained
    (set-gain-lane [%& dir %in] %.y)
  ~?  dbg  "lick: spinning {(spud name)}"
  (emit-card [%pass (lick-wire name) %arvo %l %spin name])
::
++  handle-lick-shut
  |=  name=path
  ^+  this
  =/  dir=path  (lick-dir name)
  ~?  dbg  "lick: shutting {(spud name)}"
  =.  this  (emit-card [%pass (lick-wire name) %arvo %l %shut name])
  =.  pool  (~(lop of pool) dir)
  (load-ball-changes dir *bole:tarball %.y)
::
++  handle-lick-spit
  |=  req=[name=path =mark noun=*]
  ^+  this
  (emit-card [%pass (lick-wire name.req) %arvo %l %spit req])
::  Handle a %soak gift: connection state to /live, data to /in
::
++  take-lick-soak
  |=  [name=path =mark noun=*]
  ^+  this
  =/  dir=path  (lick-dir name)
  ::  drop soaks for ports we no longer track (tree culled or shut):
  ::  save-file would silently resurrect a half-tree otherwise, and the
  ::  socket keeps producing events regardless of tree state.
  ?:  ?=(~ (peek-grub-now dir %live))
    ~&  >>  "lick: dropping soak for unknown port {(spud name)}"
    this
  ?:  =(%connect mark)
    (save-file [dir %live] [[/ %loob] %.y])
  ?:  =(%disconnect mark)
    (save-file [dir %live] [[/ %loob] %.n])
  ?:  =(%error mark)
    ~&  >>>  "lick: error on {(spud name)}: {<noun>}"
    (save-file [dir %err] [[/ %page] `[p=@tas q=*]`[%error noun]])
  ::  data message: bump seq so equal payloads still fire a wave
  =/  old=(unit sang:tarball)  (peek-grub-now dir %in)
  =/  seq=@ud
    ?~  old  0
    =/  prev  !<([seq=@ud @tas *] (need-vase:tarball u.old))
    +(seq.prev)
  (save-file [dir %in] [[/ %lick-in] [seq mark noun]])
::  Respin all recorded ports on reload
::
++  sync-lick
  ^+  this
  =.  this  (ensure-dir /sys/lick)
  (respin-lick-tree / (peek-ball-now /sys/lick))
::
++  respin-lick-tree
  |=  [pax=path sub=ball:tarball]
  ^+  this
  =/  has-live=?
    ?&  ?=(^ fil.sub)
        (~(has by contents.u.fil.sub) %live)
    ==
  ::  no /live reset here: the socket (and its client) survive agent
  ::  reloads in vere, so no new %connect would arrive to undo a forced
  ::  %.n. %connect/%disconnect soaks own /live.
  =.  this
    ?.  has-live  this
    ~?  dbg  "sync-lick: respinning {(spud pax)}"
    (emit-card [%pass (lick-wire pax) %arvo %l %spin pax])
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.sub)
  |-
  ?~  kids  this
  =.  this  ^$(pax (snoc pax -.i.kids), sub +.i.kids)
  $(kids t.kids)
::  +sync-bowl: reset bowl service state and ensure /sys/bowl.sig
::
++  sync-bowl
  ^+  this
  =.  last  [now=now.bowl eny=eny.bowl]
  =?  this  =(~ (peek-grub-now [/sys %'bowl.sig']))
    (save-file [/sys %'bowl.sig'] [[/ %sig] ~])
  this
::  +sync-peer: create the /sys/ames peer infrastructure
::
::    Creates the /sys/ames/ directory structure for foreign ship
::    management. Usergroups are .grp directories under
::    /sys/ames/usergroups/ with who.ships and how.weir files. Groups
::    can be nested in namespaces, for example
::    /sys/ames/usergroups/contacts/friends.grp/. Ship directories
::    are created lazily on first foreign poke. Weirs recompute
::    atomically on any usergroup change.
::
++  sync-peer
  ^+  this
  =.  this  (gage %peer-dirs |.((ensure-dir /sys/ames)))
  =.  this  (gage %peer-dirs-ug |.((ensure-dir /sys/ames/usergroups)))
  =.  this  (gage %peer-dirs-ships |.((ensure-dir /sys/ames/ships)))
  ::  the usergroup registry is gone: the shell writes every group's
  ::  files from its own record. A ship still holding the registry grub
  ::  loses it, and the watches it kept on its registrants.
  =/  reg-rail=rail:tarball  [/sys/ames %'registry']
  =.  this  (gage %peer-registry-check |.(this))
  =?  this  ?=(^ (peek-grub-now reg-rail))
    =.  this  (sub-wipe reg-rail)
    (delete /sys/ames %'registry')
  =.  this  (gage %ensure-public-group |.(ensure-public-group))
  ::  a ship that still holds a directory for ITSELF under the peer tree
  ::  loses it: we are not our own peer, and that directory was the one
  ::  unweired place a dart addressed to us could come back to.
  ::  reap the guest directories nobody named (see +cull-stale-peers)
  =.  this  (gage %cull-stale-peers |.(cull-stale-peers))
  =/  self-dir=path  /sys/ames/ships/[(scot %p our.bowl)]
  =.  this  (gage %peer-self-check |.(this))
  ?.  ?=(^ (~(get of born) self-dir))  this
  =.  this  (sub-wipe [self-dir %'ship.sig'])
  (cull [%| self-dir])
::  Ensure /sys/ames/usergroups/public.grp/ exists with who.ships and how.weir.
::  The public group's weir applies to all foreign ships regardless of membership.
::
++  ensure-public-group
  ^+  this
  =/  pub-dir=path  (grp-storage-path /public)
  =/  who-rail=rail:tarball  [pub-dir %'who.ships']
  =/  how-rail=rail:tarball  [pub-dir %'how.weir']
  =/  man-rail=rail:tarball  [pub-dir %'man.md']
  =.  this  (ensure-dir pub-dir)
  =?  this  =(~ (~(get bo:nexus now.bowl born) pub-dir %'who.ships'))
    (save-file who-rail [[/ %ships] *(set @p)])
  =?  this  =(~ (~(get bo:nexus now.bowl born) pub-dir %'how.weir'))
    (save-file how-rail [[/ %weir] *weir:nexus])
  =?  this  =(~ (~(get bo:nexus now.bowl born) pub-dir %'man.md'))
    =/  default-man=mime
      :-  /text/markdown
      %-  as-octs:mimes:html
      ^-  @t
      '''
      # Public

      The default usergroup for all foreign ships. Every ship that connects to this grubbery is automatically a member of the public group.

      ## Permissions

      The public group's weir controls what unauthenticated or unrecognized ships can do:

      - **make** — create files or directories
      - **poke** — send actions to running processes
      - **peek** — read files and directories

      Each permission is a set of path prefixes. A request is allowed if its destination matches any prefix in the relevant set. An empty set means that category is blocked.
      '''
    (save-file man-rail [[/ %mime] default-man])
  ::  No weir here. A usergroup is data; the grant it declares is
  ::  enforced where askers stand, under /sys/ames/ships.
  this
::  Ensure /sys/ames/ships/~ship/ exists with ship.sig and computed weir.
::  Our ship gets no weir (full access). Foreign ships get weir from usergroups.
::
++  ensure-peer-ship
  |=  src=@p
  ^+  this
  ::  OUR OWN SHIP IS NOT A PEER. /sys/ames/ships is the inbound face:
  ::  one directory per ship whose darts arrive here, carrying the weir
  ::  we judge them by. We never arrive at ourselves, so there is
  ::  nothing to represent, and a directory for us could only be an
  ::  unweired place inside the peer tree — the thing a loopback dart
  ::  used to land on. +ship-sig-rail still names us: it is an identity,
  ::  not a grub, and a caller with no weir above it is unrestricted,
  ::  which is what local privilege means.
  ?:  =(src our.bowl)  this
  =/  ship-ta=@ta  (scot %p src)
  =/  ship-dir=path  /sys/ames/ships/[ship-ta]
  ::  Always ensure dir, /root, and ship.sig exist
  =.  this  (ensure-dir ship-dir)
  =.  this  (ensure-dir (weld ship-dir /root))
  =?  this  =(~ (~(get bo:nexus now.bowl born) ship-dir %'ship.sig'))
    =/  ship-rail=rail:tarball  [ship-dir %'ship.sig']
    =.  this  (save-file ship-rail [[/ %sig] ~])
    (spawn-proc ship-rail ~)
  ::  when this ship was last heard from. +cull-stale-peers reads it to
  ::  drop the directories of ships nobody grouped and nobody has talked
  ::  to -- an eyre guest's identity is a fresh comet per session, so
  ::  without this they accumulate forever.
  =.  this  (save-file [ship-dir %'last.time'] [[/ %time] now.bowl])
  =/  =weir:nexus  (compute-peer-weir src)
  =.  this  (set-weir ship-dir `weir)
  ::  Aggregate man pages from this ship's usergroups
  (sync-peer-man src ship-dir)
::  Copy man pages from this ship's usergroups into /man/ under its dir.
::
++  sync-peer-man
  |=  [src=@p ship-dir=path]
  ^+  this
  =/  man=(map path mime)  read-peer-man
  =/  who=(map path (set @p))  read-peer-who
  =/  peer-src=(map @p (set path))  (build-peer-src who)
  =/  ship-groups=(set path)
    %-  ~(uni in (fall (~(get by peer-src) src) *(set path)))
    (~(gas in *(set path)) ~[/public])
  =/  man-dir=path  (weld ship-dir /man)
  =.  this  (ensure-dir man-dir)
  %+  roll  ~(tap in ship-groups)
  |=  [grp=path sat=_this]
  =/  grp-man=(unit mime)  (~(get by man) grp)
  ?~  grp-man  sat
  ?~  grp  sat
  (save-file:sat [man-dir (cat 3 (rear grp) '.md')] [[/ %mime] u.grp-man])
::  Usergroup helpers: .grp directory convention
::
::  Groups live under /sys/ames/usergroups/ and are identified by path
::  (e.g. /public, /contacts/friends). Storage directories use a .grp
::  suffix on the last segment to mark group boundaries.
::
++  grp-dir-name
  |=  name=@ta
  ^-  @ta
  (cat 3 name '.grp')
::
++  grp-storage-path
  |=  grp=path
  ^-  path
  ?~  grp  /sys/ames/usergroups
  %+  weld  /sys/ames/usergroups
  (snoc (snip `path`grp) (grp-dir-name (rear grp)))
::
++  is-grp-name
  |=  name=@ta
  ^-  ?
  =/  t=tape  (trip name)
  =/  len=@ud  (lent t)
  ?&  (gte len 5)
      =(".grp" (slag (sub len 4) t))
  ==
::
++  strip-grp-suffix
  |=  name=@ta
  ^-  @ta
  =/  t=tape  (trip name)
  (crip (scag (sub (lent t) 4) t))
::  Recursively find all .grp directories in a ball.
::  Returns [group-path group-ball] pairs.
::
++  find-groups
  |=  [pax=path ug=ball:tarball]
  ^-  (list [name=path grp=ball:tarball])
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.ug)
  =|  acc=(list [name=path grp=ball:tarball])
  |-
  ?~  kids  acc
  =/  [kid-name=@ta kid=ball:tarball]  i.kids
  ?:  (is-grp-name kid-name)
    $(kids t.kids, acc [[(snoc pax (strip-grp-suffix kid-name)) kid] acc])
  $(kids t.kids, acc (weld acc ^$(pax (snoc pax kid-name), ug kid)))
::
++  read-peer-who
  ^-  (map path (set @p))
  =/  ug=ball:tarball
    (peek-ball-now /sys/ames/usergroups)
  =/  groups=(list [name=path grp=ball:tarball])  (find-groups / ug)
  %-  ~(gas by *(map path (set @p)))
  %+  murn  groups
  |=  [name=path grp=ball:tarball]
  ^-  (unit [path (set @p)])
  =/  c=(unit sang:tarball)  (~(get ba:tarball grp) [/ %'who.ships'])
  ?~  c  ~
  =/  res  (mule |.(!<((set @p) (need-vase:tarball u.c))))
  ?:(?=(%| -.res) ~ `[name p.res])
::
++  read-peer-how
  ^-  (map path weir:nexus)
  =/  ug=ball:tarball
    (peek-ball-now /sys/ames/usergroups)
  =/  groups=(list [name=path grp=ball:tarball])  (find-groups / ug)
  %-  ~(gas by *(map path weir:nexus))
  %+  murn  groups
  |=  [name=path grp=ball:tarball]
  ^-  (unit [path weir:nexus])
  =/  c=(unit sang:tarball)  (~(get ba:tarball grp) [/ %'how.weir'])
  ?~  c  ~
  =/  res  (mule |.(!<(weir:nexus (need-vase:tarball u.c))))
  ?:(?=(%| -.res) ~ `[name p.res])
::
++  read-peer-man
  ^-  (map path mime)
  =/  ug=ball:tarball
    (peek-ball-now /sys/ames/usergroups)
  =/  groups=(list [name=path grp=ball:tarball])  (find-groups / ug)
  %-  ~(gas by *(map path mime))
  %+  murn  groups
  |=  [name=path grp=ball:tarball]
  ^-  (unit [path mime])
  =/  c=(unit sang:tarball)  (~(get ba:tarball grp) [/ %'man.md'])
  ?~  c  ~
  =/  res  (mule |.(!<(mime (need-vase:tarball u.c))))
  ?:(?=(%| -.res) ~ `[name p.res])
::  Build reverse index: ship → group paths
::
++  build-peer-src
  |=  who=(map path (set @p))
  ^-  (map @p (set path))
  =/  groups=(list [path (set @p)])  ~(tap by who)
  =|  acc=(map @p (set path))
  |-
  ?~  groups  acc
  =/  [name=path members=(set @p)]  i.groups
  =/  ships=(list @p)  ~(tap in members)
  =.  acc
    |-
    ?~  ships  acc
    =/  existing=(set path)  (fall (~(get by acc) i.ships) ~)
    $(ships t.ships, acc (~(put by acc) i.ships (~(put in existing) name)))
  $(groups t.groups)
::  +peer-grouped: has this ship been enrolled in a usergroup?
::
::    Membership is the tell for whether a foreign ship gets an identity
::    in our namespace. Eyre mints a guest session's @p itself, from +og
::    over eny (eyre.hoon +start-session), so a walk-in's name is random
::    and unguessable — it can never be a group we wrote. A ship we
::    deliberately enrolled can. /public is not membership: belonging to
::    it is the default and grants only the public weir, which is what an
::    unenrolled ship already gets without a directory.
::
++  peer-grouped
  |=  =ship
  ^-  ?
  =/  src=(map @p (set path))  (build-peer-src read-peer-who)
  =/  groups=(set path)  (fall (~(get by src) ship) ~)
  !=(~ (~(del in groups) /public))
::  +peer-stale: how long a ship may go unheard before +cull-stale-peers
::  will drop its directory. Grouped ships are never dropped, however
::  quiet; this only reaps askers nobody named.
::
++  peer-stale  ~d30
::  +cull-stale-peers: drop the directory of every ship that is in no
::  usergroup and has not been heard from in +peer-stale.
::
::    An eyre guest's identity is a fresh comet per session, and every
::    asker gets a directory, so without this they accumulate forever.
::    Dropping one costs nothing: the next request from that ship
::    recreates it, and its weir is /public's grant either way.
::
::    Never our own ship, never a grouped ship, and never one whose
::    last.time is missing or unreadable -- absence is not evidence of
::    staleness, so an unreadable stamp is left alone and stays loud.
::
++  cull-stale-peers
  ^+  this
  =/  ships-ball=ball:tarball  (peek-ball-now /sys/ames/ships)
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.ships-ball)
  |-  ^+  this
  ?~  kids  this
  =/  ship-name=@ta  -.i.kids
  =/  ship=(unit @p)  (slaw %p ship-name)
  ?~  ship  $(kids t.kids)
  ?:  =(u.ship our.bowl)  $(kids t.kids)
  ?:  (peer-grouped u.ship)  $(kids t.kids)
  =/  ship-dir=path  /sys/ames/ships/[ship-name]
  =/  got=(unit sang:tarball)  (peek-grub-now [ship-dir %'last.time'])
  ?~  got  $(kids t.kids)
  =/  res=(each @da tang)  (mule |.(!<(@da (need-vase:tarball u.got))))
  ?:  ?=(%| -.res)  $(kids t.kids)
  ?:  (lth (sub now.bowl p.res) peer-stale)  $(kids t.kids)
  ~&  >  "cull-stale-peers: dropping {<u.ship>}, last heard {<p.res>}"
  =.  this  (sub-wipe [ship-dir %'ship.sig'])
  $(kids t.kids, this (cull [%| ship-dir]))
::  +asker-rail: the position an HTTP request's authority comes from
::
::    The HTTP counterpart of the first two lines of +take-remote-load,
::    which resolves an ames peer to the rail its darts originate from.
::    Everything downstream is then identical: +process-dart runs
::    +allowed itself (grubbery.hoon, +dart-to-dest derives the jump from
::    the load), so an op needs no permission argument — only a correct
::    caller.
::
::    Our own ship gets its own directory, which carries no weir. An
::    enrolled ship gets its directory, created on demand. Everyone else
::    — every eyre guest identity included — is judged from the public
::    group, so a drive-by page visit mints no directory, no ship.sig, no
::    process and no man-page copy, and writes nothing to the event log.
::
++  asker-rail
  |=  src=@p
  ^-  [rail:tarball _this]
  ?:  =(src our.bowl)
    [(ship-sig-rail src) this]
  ::  an unenrolled asker is an ordinary ship in no groups, and
  ::  +compute-peer-weir-from already unions every ship's weir with
  ::  /public's grant -- so it needs no position of its own, and no
  ::  usergroup carries a weir for it to stand in.
  ::
  ::  An unauthenticated request arrives as a fresh guest comet, so
  ::  materializing a directory here costs three grubs and three fibers
  ::  per request, bounded only by how many requests arrive. No
  ::  directory means no grub representation means no access.
  ::  =.  this  (ensure-peer-ship src)
  [(ship-sig-rail src) this]
::  +asker-allowed: pre-check an HTTP op so a veto becomes a 403
::
::    +process-dart enforces the weir regardless, but its veto path is
::    shaped for ames: it crashes for darts originating under
::    /sys/ames/ships so gall nacks the sender, and enqueues a %veto
::    intake otherwise. Neither is an HTTP response, so a request is
::    checked before dispatch and answered 403. The dart's own check
::    still stands behind this one.
::
++  asker-allowed
  |=  [caller=rail:tarball =jump:nexus dest=lane:tarball]
  ^-  ?
  !?=([~ %|] (allowed-quiet jump caller `dest))
::  +jobe-at-case: the ject a path held at a given version.
::
::    The bridge that makes the PAST BROWSABLE. A fold's tree ject names
::    each child's jobe, and every ancestor is bumped on any write
::    beneath it, so a directory at a cass resolves its whole subtree as
::    it stood. Feeding that jobe to +peek-ball / +peek-ball-shallow
::    reuses the present-day rendering unchanged -- a past listing is the
::    same listing, read from a different tree.
::
::    ~ covers every way a version fails to resolve, and the reasons
::    differ: no such version, a tomb, a pace holding nothing, or a
::    jobe the silo does not have. +case-gone tells them apart for the
::    reader; this gate only says whether there is a ject.
::
++  jobe-at-case
  |=  [here=lane:tarball cas=@ud]
  ^-  (unit jobe:nexus)
  =/  sk=(unit hist:nexus)
    ?-  -.here
      %&  (get-born p.here)
      %|  =/(n (~(get of born) p.here) ?~(n ~ `fold.u.n))
    ==
  ?~  sk  ~
  =/  cp  (resolve-case:nexus [%ud cas] u.sk)
  ?~  cp  ~
  `lobe.pace.u.cp
::  +jobe-under: a descendant's ject INSIDE an ancestor's version.
::
::    Standing in version N of a directory, the things under it are the
::    things it held then -- not those paths as they are now. A tree
::    ject names its children's jects directly, so this is a walk down
::    from the anchor's jobe, one segment at a time, and costs nothing
::    like reading the subtree.
::
::    `rel` is the path from the anchor down. Its last segment is a file
::    when `file` is set, a directory otherwise.
::
++  jobe-under
  |=  [anchor=jobe:nexus rel=path file=?]
  ^-  (unit jobe:nexus)
  ?~  rel  ?:(file ~ `anchor)
  =/  jot  (~(get by jects.silo) anchor)
  ?~  jot  ~
  ?.  ?=(%tree -.ject.u.jot)  ~
  =/  =tree:nexus  tree.ject.u.jot
  ?~  t.rel
    ?:  file  (~(get by fil.tree) i.rel)
    =/  kid  (~(get by dir.tree) i.rel)
    ?~(kid ~ `lobe.u.kid)
  =/  kid  (~(get by dir.tree) i.rel)
  ?~  kid  ~
  $(anchor lobe.u.kid, rel t.rel)
::  +ud-arg: a version number as a URL carries it.
::
::    slaw %ud and dem:ag both want hoon's dotted form (1.000), and a
::    url carries the plain number. Every version >= 1000 therefore
::    parsed as ~ -- and a ~ case means "now", so the request silently
::    served the PRESENT under a past label. dim:ag is the bare-digit
::    parser; dots are stripped first so both spellings work.
::
++  ud-arg
  |=  t=@t
  ^-  (unit @ud)
  (rush (crip (skip (trip t) |=(a=@tD =('.' a)))) dim:ag)
::  +asof-arg: the ?asof= a request asked for.
::
::    Spelled <path>:<version> -- /apps/shell/forge/repos:14 -- so
::    one argument carries both halves: WHOSE version, and which. A case
::    says "this path at version N"; an asof says "this path as it was
::    inside version N of that ancestor".
::
++  asof-arg
  |=  args=quay:eyre
  ^-  (unit [anchor=path cas=@ud])
  =/  a=(unit @t)  (get-key:kv:html-utils 'asof' args)
  ?~  a  ~
  =/  txt=tape  (trip u.a)
  ::  paths hold no colon, so the first one is the separator
  =/  idx=(unit @ud)  (find ":" txt)
  ?~  idx  ~
  =/  num=(unit @ud)  (ud-arg (crip (slag +(u.idx) txt)))
  ?~  num  ~
  `[(stab (crip (scag u.idx txt))) u.num]
::  +asof-jobe: resolve a path as of an ancestor's version.
::
++  asof-jobe
  |=  [as=[anchor=path cas=@ud] =path file=?]
  ^-  (unit jobe:nexus)
  ?.  =(anchor.as (scag (lent anchor.as) path))  ~   ::  not under the anchor
  =/  root  (jobe-at-case [%| anchor.as] cas.as)
  ?~  root  ~
  (jobe-under u.root (slag (lent anchor.as) path) file)
::  +case-gone: why a version would not resolve.
::
::    no entry                      -- never recorded, or since collected
::    entry, a jobe not in the silo -- a fault
::
::    There is no third case: a version always references content, so it
::    cannot say the path held nothing. Whether the path still exists is
::    $peak's answer, not a version's.
::
++  case-gone
  |=  [here=lane:tarball cas=@ud]
  ^-  @t
  =/  sk=(unit hist:nexus)
    ?-  -.here
      %&  (get-born p.here)
      %|  =/(n (~(get of born) p.here) ?~(n ~ `fold.u.n))
    ==
  ?~  sk  'no such version'
  =/  cp  (resolve-case:nexus [%ud cas] u.sk)
  ?~  cp  'no such version'
  'this version references an object that is not in the silo; that cannot happen, and means something is broken'
::  +case-arg: the ?case= a request asked for, if any and if a number
::
++  case-arg
  |=  args=quay:eyre
  ^-  (unit @ud)
  =/  c=(unit @t)  (get-key:kv:html-utils 'case' args)
  ?~  c  ~
  (ud-arg u.c)
::  +ball-op-jump: which jump does this endpoint perform?
::
::    One endpoint per dart, named after it. Authority is decided here,
::    once. The groupings are +dart-to-dest's: %cull and %sand file
::    under %make there, %keep and %born under %peek.
::
::    ~ means "not a namespace op" — nothing to gate, and nothing that
::    reads or writes a grub.
::
::  +wash-tang: a tang as flat lines, for reporting a failed build.
::  Flopped first: a tang is innermost-frame-first, and the line you
::  need is the outermost. Same shape as strandio and as the forge's
::  own +format-told.
::
++  wash-tang
  |=  =tang
  ^-  wall
  (zing (turn (flop tang) (cury wash [0 80])))
::  +api-max: the most rows a /bang or /procs answer lists. Both are one
::  event; on a whole ship either could be thousands of rows, and the
::  answer says when it stopped short.
::
++  api-max  500
::  +fold-jobe: the tree ject a fold holds now, if any
::
++  fold-jobe
  |=  =fold:tarball
  ^-  (unit jobe:nexus)
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  ~
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  ~
  `lobe.pace.val.u.got
::  +ject-bangs: every banged grub and directory under a tree ject, read
::  from the jects' bang fields alone, stopping after `max` hits. /bang
::  used +ball-bangs over +peek-ball-now, which validates every grub in
::  the subtree only to look at its bang, all in one event: over a big
::  tree that killed a production serf twice (gwbtc/grubbery#121).
::
::  TODO: this disagrees with itself by scope. /bang over /apps answers 0
::  while /bang over /apps/shell/desks/hatchery.desk answers 1, for the
::  same banged grub (.../desk/data/test.web-test/main.sig). Either the
::  walk stops short of a nested tree ject or a ject's bang field is not
::  where the bang lives at depth. Find which and fix the walk.
::
++  ject-bangs
  |=  [sub=path top=jobe:nexus max=@ud]
  ^-  (list [where=path kind=@tas =tang])
  =|  out=(list [where=path kind=@tas =tang])
  =|  n=@ud
  =/  todo=(list [p=path j=jobe:nexus])  ~[[sub top]]
  =/  tang-at
    |=  b=(unit nobe:nexus)
    ^-  (unit tang)
    ?~  b  ~
    =/  tn  (~(get si:nexus silo) u.b)
    ?~  tn  ~
    `!<(tang [-:!>(*tang) u.tn])
  |-  ^-  (list [where=path kind=@tas =tang])
  ?:  (gte n max)  (flop out)
  ?~  todo  (flop out)
  =/  jot  (~(get by jects.silo) j.i.todo)
  ?~  jot  $(todo t.todo)
  ?.  ?=(%tree -.ject.u.jot)  $(todo t.todo)
  =/  tr  tree.ject.u.jot
  =/  hits=(list [where=path kind=@tas =tang])
    %+  weld
      ^-  (list [where=path kind=@tas =tang])
      =/  db  (tang-at bang.tr)
      ?~(db ~ ~[[p.i.todo %dir u.db]])
    %+  murn  ~(tap by fil.tr)
    |=  [name=@ta lj=jobe:nexus]
    ^-  (unit [where=path kind=@tas =tang])
    =/  lot  (~(get by jects.silo) lj)
    ?~  lot  ~
    ?.  ?=(%leaf -.ject.u.lot)  ~
    =/  gb  (tang-at bang.leaf.ject.u.lot)
    ?~  gb  ~
    `[(snoc p.i.todo name) %grub u.gb]
  =/  kids=(list [p=path j=jobe:nexus])
    %+  turn  ~(tap by dir.tr)
    |=([name=@ta cj=jobe:nexus *] [(snoc p.i.todo name) cj])
  %=  $
    todo  (weld t.todo kids)
    out   (weld (flop hits) out)
    n     (add n (lent hits))
  ==
::  +pool-procs: every fiber under a path as the kernel holds it: crashed
::  or live, and the depth of its held (next) and skipped (skip) intakes
::  with the kinds of what it skipped. A fiber parked on a dart shows as
::  live with a skip queue full of %poke -- the only materialized trace
::  of "where it is waiting", since the position itself is a closure.
::
++  pool-procs
  |=  [sub=path pp=pool:nexus]
  ^-  (list [where=path crashed=? next=@ud skip=@ud kinds=(list [@tas @ud])])
  =/  here=(list [where=path crashed=? next=@ud skip=@ud kinds=(list [@tas @ud])])
    ?~  fil.pp  ~
    %+  turn  ~(tap by proc.u.fil.pp)
    |=  [n=@ta pr=proc:fiber:nexus]
    ^-  [where=path crashed=? next=@ud skip=@ud kinds=(list [@tas @ud])]
    =/  tally=(map @tas @ud)
      %+  roll  ~(tap to skip.pr)
      |=  [t=take:fiber:nexus acc=(map @tas @ud)]
      =/  k=@tas  ?~(in.t %start -.u.in.t)
      (~(put by acc) k +((fall (~(get by acc) k) 0)))
    :*  (snoc sub n)
        ?=(%| -.process.pr)
        (lent ~(tap to next.pr))
        (lent ~(tap to skip.pr))
        ~(tap by tally)
    ==
  %+  roll  ~(tap by dir.pp)
  |=  [[nam=@ta kid=pool:nexus] acc=_here]
  (weld acc (pool-procs (snoc sub nam) kid))
++  ball-op-jump
  |=  [method=@tas endpoint=@tas]
  ^-  (unit jump:nexus)
  ?+    [method endpoint]  ~
      [%'GET' ?(%peek %keep %born %peak %build %bang %queue %procs)]  `%peek
      [%'POST' %poke]                `%poke
      [%'POST' %load]                `%make
      [%'PUT' ?(%make %sand)]        `%make
      [%'DELETE' ?(%cull %sand %lose)]  `%make
  ==
::  +api-lane: which lane does an api path address?
::
::    The trailing slash is the whole rule: /foo/ is the FOLD at /foo,
::    /foo the grub. Written without one, a path that holds no grub is
::    the fold — a directory keeps working unslashed, and a grub and a
::    fold of the same name stay tellable apart.
::
++  api-grub
  |=  api-path=path
  ^-  (unit sang:tarball)
  ?~  api-path  ~
  (peek-grub-now [(snip `path`api-path) (rear api-path)])
::  +api-fold-exists: is there a directory here? +peek-ball-now answers an
::  absent one with an empty ball, which a reader cannot tell from an empty
::  directory — and a peek of nothing must 404, not describe a void.
::
++  api-fold-exists
  |=  =fold:tarball
  ^-  ?
  =/  node=(unit [fold=hist:nexus file=(map @ta hist:nexus)])
    (~(get of born) fold)
  ?~  node  %.n
  =/  got=(unit [key=cass:clay val=entry:hist:nexus])
    (ram:hon:hist:nexus fold.u.node)
  ?~  got  %.n
  ::  a culled directory is gone, however much of it born still holds
  !(~(gone-fold pk:nexus peak) fold key.u.got)
::
++  api-lane
  |=  api-path=path
  ^-  (unit lane:tarball)
  ?~  api-path  `[%| /]
  ::  an empty last name is the nameless grub when one is there
  ?^  (api-grub api-path)  `[%& [(snip `path`api-path) (rear api-path)]]
  ?:  =('' (rear api-path))  `[%| (snip `path`api-path)]
  `[%| api-path]
::  +ball-op-dest: which lane does this endpoint address?
::
++  ball-op-dest
  |=  [endpoint=@tas api-path=path]
  ^-  (unit lane:tarball)
  ::  a weir is set on a directory, never on a grub; a nexus is loaded at
  ::  its fold, likewise
  ?:  ?=(?(%sand %load) endpoint)
    =/  bare=path
      ?:  ?&(?=(^ api-path) =('' (rear api-path)))  (snip `path`api-path)
      api-path
    `[%| bare]
  (api-lane api-path)
::  Union two weirs
::
++  union-weirs
  |=  [a=weir:nexus b=weir:nexus]
  ^-  weir:nexus
  :+  (~(uni in make.a) make.b)
    (~(uni in poke.a) poke.b)
  (~(uni in peek.a) peek.b)
::  Compute weir for a ship from usergroup data.
::  Union of all group weirs the ship belongs to, plus public weir.
::
++  compute-peer-weir
  |=  =ship
  ^-  weir:nexus
  =/  who=(map path (set @p))  read-peer-who
  =/  how=(map path weir:nexus)  read-peer-how
  (compute-peer-weir-from ship (build-peer-src who) how)
::
++  compute-peer-weir-from
  |=  [=ship src=(map @p (set path)) how=(map path weir:nexus)]
  ^-  weir:nexus
  =/  public-weir=weir:nexus
    (fall (~(get by how) /public) *weir:nexus)
  =/  ship-groups=(set path)
    (fall (~(get by src) ship) ~)
  =/  ship-weir=weir:nexus
    %+  roll  ~(tap in ship-groups)
    |=  [name=path acc=weir:nexus]
    (union-weirs acc (fall (~(get by how) name) *weir:nexus))
  (union-weirs ship-weir public-weir)
::  /sys/eyre: ensure directory structure + register /grubbery/api
::
++  sync-eyre
  ^+  this
  ::  Ensure /sys/eyre directory structure exists
  =.  this  (ensure-dir /sys/eyre)
  =.  this  (ensure-dir /sys/eyre/requests)
  ::  Register /grubbery/api and /grubbery/push, and reconcile every
  ::  binding in server-state with eyre — eyre's table and ours can
  ::  drift (nukes, rejected connects), and ours is authoritative.
  =/  st=server-state:nexus  get-server-state
  =?  this  server-state-stale  (save-server-state st)
  %-  emit-cards
  %+  weld
    ^-  (list card)
    :~  [%pass /eyre-api %arvo %e %connect [~ /grubbery/api] dap.bowl]
        [%pass /eyre-push %arvo %e %connect [~ /grubbery/push] dap.bowl]
    ==
  ^-  (list card)
  %+  turn  ~(tap by bindings.st)
  |=  [=binding:eyre *]
  ^-  card
  [%pass /eyre-bind %arvo %e %connect binding dap.bowl]
::  /sys/eyre: read/write server state, find bindings
::
++  get-server-state
  ^-  server-state:nexus
  =/  eyre-rail=rail:tarball  [/sys/eyre %'main.server-state']
  =/  old=(unit sang:tarball)  (peek-grub-now eyre-rail)
  ?~  old  *server-state:nexus
  ?:  (is-boom:tarball u.old)  *server-state:nexus
  =/  vax=vase  (need-vase:tarball u.old)
  ?:  ?=([%1 *] q.vax)  !<(server-state:nexus vax)
  ::  stored before .deep; +sync-eyre writes it back as the live version
  (server-state-from-noun:nexus q.vax)
::  +server-state-stale: is the stored server-state an old version?
::
++  server-state-stale
  ^-  ?
  =/  old=(unit sang:tarball)  (peek-grub-now [/sys/eyre %'main.server-state'])
  ?~  old  |
  ?:  (is-boom:tarball u.old)  |
  ?!  ?=([%1 *] (sang-noun:tarball u.old))
::
++  save-server-state
  |=  st=server-state:nexus
  ^+  this
  ::  Call this ONLY when bindings changed. Every call runs the full
  ::  grub write path (hist rebuild, gc-vale-cache, silo), which on a
  ::  real ship is about 4.5KB of permanent event log and about a
  ::  second of eyre latency. bindings are authoritative and stay in
  ::  the namespace; they change rarely, at bind and unbind time.
  (save-file [/sys/eyre %'main.server-state'] [[/ %server-state] st])
::  +get-eyre-pages: the ledger of pages grubbery has cached in eyre
::
++  get-eyre-pages
  ^-  eyre-pages:nexus
  =/  old=(unit sang:tarball)  (peek-grub-now [/sys/eyre %'main.eyre_pages'])
  ?~  old  ~
  ?:  (is-boom:tarball u.old)  ~
  !<(eyre-pages:nexus (need-vase:tarball u.old))
::
++  save-eyre-pages
  |=  pages=eyre-pages:nexus
  ^+  this
  (save-file [/sys/eyre %'main.eyre_pages'] [[/eyre %pages] pages])
::  cancel-http: a client dropped an http subscription — cancel its in-flight
::  request. no binding means it was a ball-API request (cull the request
::  fiber); a bound request is dropped from conns and its handler told to cancel.
::
++  cancel-http
  |=  eyre-id=@ta
  ^+  this
  =/  conn-binding=(unit binding:eyre)  (~(get by conns) eyre-id)
  ?~  conn-binding
    (cull-if-exists [%& /sys/eyre/requests eyre-id])
  ::  dropping a connection is agent state only. read the grub after
  ::  the ball-API case has returned, so the common cancel never pays
  ::  for a server-state peek.
  =.  conns  (~(del by conns) eyre-id)
  =/  st=server-state:nexus  get-server-state
  =/  handler=rail:tarball
    (fall (~(get by bindings.st) u.conn-binding) *rail:tarball)
  (poke ~ handler [[/ %handle-http-cancel] eyre-id])
::  route-http: dispatch an inbound eyre request by URL.
::  /grubbery/push is the notification endpoint.
::  /grubbery/api spawns a ball-API request fiber.
::  any other path is matched against the eyre bindings.
::
++  route-http
  |=  [eyre-id=@ta req=inbound-request:eyre]
  ^+  this
  ::  every owner check downstream asks src == our. Eyre on our kelvins
  ::  already sends a guest identity for a request with no session, but
  ::  an older or forked Eyre sends our own ship for every request. So
  ::  an unauthenticated request never reaches a handler as our: it
  ::  goes on as a fresh comet-sized guest, as Eyre's own guests do.
  =/  who=@p
    ?.  &(=(src.bowl our.bowl) !authenticated.req)  src.bowl
    (end 7 (shas %grubbery-guest eny.bowl))
  =/  [site=path args=quay:eyre]  (parse-url:http-utils url.request.req)
  ::  every owner gate downstream asks only src == our, which the
  ::  session cookie decides, and a browser sends that cookie on a write
  ::  from any site. A write that carries the owner's session must come
  ::  from our own origin. Websocket upgrades would be method GET and
  ::  so pass this gate unconditionally, but no inbound upgrade path
  ::  reaches it: the only websockets here are outbound client sockets
  ::  through iris, poked from our own ship.
  =/  cross=(unit [mode=(unit @t) site=(unit @t)])  (cross-site-write req)
  ?^  cross
    %-  emit-cards
    %+  give-simple-payload:app:server  eyre-id
    (cross-origin-forbidden:http-utils u.cross)
  ?+    site
    (forward-http eyre-id who req site)
    ::
      [%grubbery %push *]
    (handle-push-http eyre-id who req t.t.site args)
    ::
      [%grubbery %api *]
    ::  AUTHORITY: the kernel gates exactly what the kernel itself does.
    ::  These built-in endpoints are its own operations, so they are
    ::  gated here, once, before the sync/fiber split below — and it
    ::  cannot be left to the fiber half, because a request grub lives at
    ::  /sys/eyre/requests/[id] and its darts originate there under
    ::  eyre's authority, never the asker's.
    ::
    ::  A request forwarded to a grub's own binding is deliberately NOT
    ::  gated here (see +forward-http): that grub's darts come from its
    ::  own rail, so its own weir already confines it whoever asks, and
    ::  it receives src.bowl to apply whatever finer policy it wants.
    ::  That is the advanced path, and it is meant to be rare.
    ::
    ::  +asker-rail is the HTTP counterpart of +take-remote-load's first
    ::  two lines. Our own ship's rail carries no weir, so all of this is
    ::  a no-op for local requests.
    ::
    =^  gated=?  this
      =/  site-rest=path  t.t.site
      ?~  site-rest  [& this]
      =/  endpoint=@tas  i.site-rest
      =/  jump=(unit jump:nexus)
        (ball-op-jump method.request.req endpoint)
      ::  not a namespace op: no grub is read or written, nothing to gate
      ?~  jump  [& this]
      =/  dest=(unit lane:tarball)  (ball-op-dest endpoint t.site-rest)
      ?~  dest  [& this]
      =^  caller=rail:tarball  this  (asker-rail who)
      ::  a foreign asker is judged by its computed weir -- its usergroups
      ::  unioned with /public's -- whether or not it has a directory under
      ::  /sys/ames/ships. Having no representative here is not the same as
      ::  having no weir, and the walk alone reads an absent directory as an
      ::  absent filter, which lets a guest through unfiltered.
      =/  pub-ok=?
        ?:  =(who our.bowl)  &
        =/  pw=weir:nexus  (compute-peer-weir who)
        !?=([~ %|] (filter:nexus u.jump path.caller u.dest `pw))
      [?&(pub-ok (asker-allowed caller u.jump u.dest)) this]
    ?.  gated
      %-  emit-cards
      %-  give-simple-payload:app:server
      :-  eyre-id
      [[403 ~] `(as-octs:mimes:html 'Forbidden')]
    ::  POST /grubbery/api/halt, POST /grubbery/api/resume: the kernel's
    ::  own throttle. Handled HERE for two reasons that both rule out the
    ::  obvious homes. +serve-api-read-sync cannot do it: that arm returns
    ::  cards only, so nothing in it can change state. And a grub cannot
    ::  do it either -- an HTTP write becomes a dart becomes a take, so
    ::  the un-halt would park behind the halt and the ship would be
    ::  unrecoverable short of a suspend.
    ::
    ::  A halt parks takes and drains nothing. It discards nothing and
    ::  nacks nobody: the queue stays where the halt found it. Meanwhile
    ::  these kernel-served routes go on answering, which is the entire
    ::  point -- a saturated event queue is only diagnosable while
    ::  something still replies.
    ::
    ::  Resume needs no kick: clearing the flag is enough, because +abet
    ::  runs at the end of this event, sees owed work with nothing live,
    ::  and schedules the drain wake itself.
    ::
    ?:  ?&  =(%'POST' method.request.req)
            ?=([%grubbery %api ?(%halt %resume) *] site)
        ==
      ::  owner only, the same src == our gate every write asks
      ?.  =(our.bowl src.bowl)
        %-  emit-cards
        %-  give-simple-payload:app:server
        :-  eyre-id
        [[403 ~] `(as-octs:mimes:html 'Forbidden')]
      =/  want=?  =(%halt i.t.t.site)
      =.  halt  want
      ::  a halted wake dropped its held build; resume picks it up again
      =?  cards  &(!want !=(~ held))
        :_  cards
        [%pass /behn/build %arvo %b %wait (add now.bowl take-pause)]
      ::  counted without a ?=(^ owed) test: narrowing a qeu, a recursive
      ::  type, stops it nesting under the `to` door's sample.
      =/  owing=@ud  (lent ~(tap to owed))
      ~&  >  ?:(want [%grubbery-halted owed=owing] [%grubbery-resumed owed=owing])
      %-  emit-cards
      %+  give-simple-payload:app:server  eyre-id
      :+  [200 ['content-type' 'application/json']~]
        ~
      %-  as-octs:mimes:html
      %-  en:json:html
      %-  pairs:enjs:format
      :~  ['halt' b+want]
          ['owed' (numb:enjs:format owing)]
      ==
    ::  POST /grubbery/api/flush: drop everything owed.
    ::
    ::  Each is nacked first, so a caller waiting on one hears that it
    ::  failed rather than waiting forever. Only the namespace is
    ::  reified: a fiber that must survive this writes its intent to a
    ::  grub before acting, and resumes from there.
    ::
    ?:  ?&  =(%'POST' method.request.req)
            ?=([%grubbery %api %flush *] site)
        ==
      ?.  =(our.bowl src.bowl)
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[403 ~] `(as-octs:mimes:html 'Forbidden')]
      =/  owing=(list take:nexus)  ~(tap to owed)
      =/  dropped=@ud  (lent owing)
      =.  owed  ~
      =.  this
        |-  ^+  this
        ?~  owing  this
        =.  this
          %^    nack-poke-takes
              here.i.owing
            (~(gas to *(qeu take:fiber:nexus)) ~[+.i.owing])
          ~[leaf+"flushed"]
        $(owing t.owing)
      %-  emit-cards
      %+  give-simple-payload:app:server  eyre-id
      :+  [200 ['content-type' 'application/json']~]
        ~
      %-  as-octs:mimes:html
      %-  en:json:html
      (pairs:enjs:format ~[['flushed' (numb:enjs:format dropped)]])
    ::  POST /grubbery/api/load/<fold>/: run a nexus's on-load.
    ::
    ::  +reload-nexus rebuilds the nexus and runs its on-load against
    ::  `this`, so the outcome is settled before the response is written.
    ::  A fold that holds no nexus is nothing for it to do, so the fold is
    ::  checked here: the caller asked for a load and deserves a 404,
    ::  not a 200 over a reload that did not happen.
    ::
    ?:  ?&  =(%'POST' method.request.req)
            ?=([%grubbery %api %load *] site)
        ==
      =/  raw=path  t.t.t.site
      =/  fold=path
        ?:  ?&(?=(^ raw) =('' (rear raw)))  (snip `path`raw)
        raw
      =/  b=ball:tarball  (peek-ball-now fold)
      ?.  ?&  ?=(^ fil.b)
              ?=(^ neck.u.fil.b)
          ==
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[404 ~] `(as-octs:mimes:html 'No nexus here')]
      =.  this  (reload-nexus fold)
      %-  emit-cards
      %+  give-simple-payload:app:server  eyre-id
      [[200 ~] `(as-octs:mimes:html 'Loaded')]
    ::  DELETE /grubbery/api/cull/<path>: culled HERE, by the kernel.
    ::
    ::  A cull is a kernel operation: it applies to `this` in this event
    ::  and its outcome is settled before the response is written. Served
    ::  through a request fiber it would need a TAKE to run, and so would
    ::  not run at all on a halted kernel.
    ::
    ::  What the cull provokes -- news to whoever was subscribed to what
    ::  just went away -- queues as takes like any other consequence, and
    ::  parks if the kernel is halted. That part is meant to be
    ::  asynchronous; the deletion itself never was.
    ::
    ::  Gating already happened above: +ball-op-dest maps %cull to a
    ::  %make jump and +asker-allowed judged it from the asker's rail.
    ::
    ?:  ?&  =(%'DELETE' method.request.req)
            ?=([%grubbery %api %cull *] site)
        ==
      =/  raw=path  t.t.t.site
      ::  +api-lane answers an EMPTY path with [%| /] -- the whole
      ::  namespace. ball-api refuses that case and so must this.
      ?~  raw
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[400 ~] `(as-octs:mimes:html 'Path required')]
      =/  dest=(unit lane:tarball)  (api-lane raw)
      ?~  dest
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[400 ~] `(as-octs:mimes:html 'Path required')]
      ::  absent is a 404, not a silent success -- same as +serve-file-cull
      =/  present=?
        ?-  -.u.dest
          %&  ?=(^ (peek-grub-now p.u.dest))
          %|  (api-fold-exists p.u.dest)
        ==
      ?.  present
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[404 ~] `(as-octs:mimes:html 'Not found')]
      =.  this  (cull u.dest)
      %-  emit-cards
      %+  give-simple-payload:app:server  eyre-id
      [[200 ~] `(as-octs:mimes:html 'Deleted')]
    ::  DELETE /grubbery/api/lose/<path> -- drop remembered versions at a
    ::  path, grub or directory. ?from= and ?to= bound the run by NUMBER
    ::  (inclusive, open-ended when absent), so with neither it drops
    ::  everything droppable. THE LIVE TOP IS NEVER DROPPED -- that is
    ::  +cull's job -- so this prunes what born remembers and nothing
    ::  else. Like a cull it applies to `this` in this event.
    ::
    ?:  ?&  =(%'DELETE' method.request.req)
            ?=([%grubbery %api %lose *] site)
        ==
      =/  raw=path  t.t.t.site
      ?~  raw
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[400 ~] `(as-octs:mimes:html 'Path required')]
      =/  dest=(unit lane:tarball)  (api-lane raw)
      ?~  dest
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[400 ~] `(as-octs:mimes:html 'Path required')]
      =/  args=quay:eyre  +:(parse-url:http-utils url.request.req)
      =/  numb=(unit @ud)
        |^  (bind (get-key:kv:html-utils 'from' args) parse)
        ++  parse  |=(t=@t `@ud`(rash t dem))
        --
      =/  tonu=(unit @ud)
        |^  (bind (get-key:kv:html-utils 'to' args) parse)
        ++  parse  |=(t=@t `@ud`(rash t dem))
        --
      =/  =lose:nexus  [%numb numb tonu]
      =/  res=(each _this tang)
        %-  mule  |.
        ?-  -.u.dest
          %&  (drop-hist p.u.dest lose)
          %|  (drop-fold-hist p.u.dest lose)
        ==
      ?:  ?=(%| -.res)
        %-  emit-cards
        %+  give-simple-payload:app:server  eyre-id
        [[500 ~] `(as-octs:mimes:html 'lose failed')]
      =.  this  p.res
      %-  emit-cards
      %+  give-simple-payload:app:server  eyre-id
      [[200 ~] `(as-octs:mimes:html 'Dropped')]
    ::  ARCHITECTURAL RULE: a request enters the namespace (materializes
    ::  as a grub in /sys/eyre/requests, spawning a fiber) ONLY if it
    ::  needs a general-purpose ASYNCHRONOUS script to handle it — one
    ::  that emits darts and awaits responses. That is keep-SSE, which is
    ::  a long-lived subscription, and multipart upload, which is many
    ::  steps. Everything else is served inline here: no grub, no
    ::  make+cull cascade, no permanent event-log record per request.
    ::
    ::  A make, a cull or a sand applies to `this` in this event and its
    ::  outcome is settled before the response is written, so none of
    ::  them is asynchronous and none belongs in a fiber. Poke carries
    ::  the one genuine asynchrony: enqueueing is immediate, being
    ::  CONSUMED is not, and a caller may want to hear about either.
    ::
    =/  handled=(unit (list card:agent:gall))
      (serve-api-read-sync eyre-id who req)
    ?^  handled
      (emit-cards u.handled)
    ::  needs a fiber: materialize the request grub as before
    (make /sys/eyre [%& /sys/eyre/requests eyre-id] %.n %.n [%| [[/ %http-request] [who req]] ~])
  ==
::  +cross-site-write: the fetch metadata of a write from another site
::  that carries the owner's session, or ~ to let it through. A guest
::  request gains nothing from another site, and a read changes
::  nothing. Sec-Fetch-Site same-origin or none passes. With no
::  Sec-Fetch-Site, an Origin naming our own host passes, and so does
::  no Origin at all: browsers send one on every cross-site write, so
::  that is a native client. A moz-extension:// origin passes on its
::  scheme prefix alone: the check cannot verify that the add-on is
::  one the owner installed, only that the request came from a
::  browser extension context rather than a web page. The host is
::  compared without the scheme, since
::  a ship behind a TLS proxy sees plain http.
::
++  cross-site-write
  |=  req=inbound-request:eyre
  ^-  (unit [mode=(unit @t) site=(unit @t)])
  ?.  authenticated.req  ~
  ?:  ?=(?(%'GET' %'HEAD' %'OPTIONS') method.request.req)  ~
  =/  hed=header-list:http  header-list.request.req
  =/  site=(unit @t)  (get-header:http 'sec-fetch-site' hed)
  =/  mode=(unit @t)  (get-header:http 'sec-fetch-mode' hed)
  =/  origin=(unit @t)  (get-header:http 'origin' hed)
  ?:  &(?=(^ origin) =('moz-extension://' (end [3 16] u.origin)))  ~
  ?^  site
    ?:  ?=(?(%'same-origin' %'none') u.site)  ~
    `[mode site]
  ?~  origin  ~
  =/  host=(unit @t)  (get-header:http 'host' hed)
  =/  o=tape  (trip u.origin)
  =/  bare=tape
    ?:  =("https://" (scag 8 o))  (slag 8 o)
    ?:  =("http://" (scag 7 o))  (slag 7 o)
    o
  ?:  &(?=(^ host) =((crip bare) u.host))  ~
  `[mode site]
::
::  +serve-api-read-sync: answer a /grubbery/api request inline when it
::  is a pure read of current state. Returns [~ cards] when handled (the
::  response, or an error response), ~ when the request needs an async
::  fiber and route-http should +make the grub. Mirrors the read half of
::  +dispatch:ball-api, but synchronous — the peeks resolve from state
::  directly and the response is emitted with give-simple-payload rather
::  than routed up through a request fiber.
::
++  serve-api-read-sync
  |=  [eyre-id=@ta src=@p req=inbound-request:eyre]
  ^-  (unit (list card:agent:gall))
  =/  err
    |=  [code=@ud msg=@t]
    ^-  (unit (list card:agent:gall))
    `(give-simple-payload:app:server eyre-id [[code ~] `(as-octs:mimes:html msg)])
  =/  ok-payload
    |=  =simple-payload:http
    ^-  (unit (list card:agent:gall))
    `(give-simple-payload:app:server eyre-id simple-payload)
  =/  ok-mime
    |=  =mime
    (ok-payload (mime-response:http-utils mime))
  =/  ok-json
    |=  =json
    (ok-mime [/application/json (as-octs:mimes:html (en:json:html json))])
  ::  +gone: nothing is here. Whoever is asking was already allowed here
  ::  by +route-http, and inside the line a weir draws the answer is the
  ::  plain truth — the same %none a peer gets from +process-peek.
  =/  gone
    |=  msg=@t
    ^-  (unit (list card:agent:gall))
    (err 404 msg)
  ::  No src == our check — see +route-http, which gated this request from
  ::  the asker's own position before dispatching here.
  =/  [site=path args=quay:eyre]  (parse-url:http-utils url.request.req)
  ?.  ?=([%grubbery %api @ *] site)  ~
  =/  endpoint=@tas  i.t.t.site
  =/  raw-path=path  t.t.t.site
  ::  the trailing slash names the fold; strip it and the handlers below
  ::  read the path exactly as they always have
  =/  slashed=?  ?&(?=(^ raw-path) =('' (rear raw-path)))
  ::  a last segment of $ is the empty name: the nameless grub, spelled
  =/  api-path=path
    ?:  slashed  (snip `path`raw-path)
    ?:  &(?=(^ raw-path) =('$' (rear raw-path)))  (snoc (snip `path`raw-path) '')
    raw-path
  ::  ?as= picks which rendering of a peek you want; without it a grub
  ::  comes back as its contents and a fold as its children. The arms
  ::  below are the renderings, named as they were.
  ::  %$ for anything that is not one of the read darts: no arm below
  ::  answers it, so it is not a sync read and never reaches one of these
  ::  handlers behind a name +ball-op-jump does not gate.
  =/  shape=@tas
    ?+    endpoint  %$
        %peek
      ::  a fold asked for by name, or anything with no grub at it, reads
      ::  as a directory; otherwise as the grub's own contents
      =/  natural=@tas
        ?:  |(slashed ?=(~ (api-grub api-path)))  %kids
        %file
      ?+  (fall (get-key:kv:html-utils 'as' args) '')  natural
        %tree   %tree
        %tar    %tar
        %weirs  %sand
      ==
    ::
        %born
      ?:(=('1' (fall (get-key:kv:html-utils 'ghosts' args) '')) %ghost %born)
    ::
        %peak   %peak
        %build  %build
        %bang   %bang
        %queue  %queue
        %procs  %procs
    ==
  ::  a directory rendering of a path that holds no directory is a 404,
  ::  not an empty listing. At a past version the arms answer for
  ::  themselves, with 410 and what was there instead.
  ?:  ?&  ?=(?(%kids %tree %sand) shape)
          ?=(~ (case-arg args))
          ?=(~ (asof-arg args))
          !(api-fold-exists api-path)
      ==
    (gone 'Not found')
  ?+  [method.request.req shape]  ~   ::  ~ = not a sync read; needs a fiber
      ::  GET /grubbery/api/build/<code namespace> -- what compiled and what
      ::  did not, straight from the kernel. The shell's check_bin answers
      ::  the same question better for one file, but it is an MCP tool: a
      ::  shell that will not compile cannot report why it will not compile.
      ::  This arm has no such dependency -- gall serves it, so it answers
      ::  while every nexus on the ship is banged.
      ::
      ::  The path is the code namespace itself (/code, or a desk's
      ::  /apps/.../desk/code). Failures first and in full: a tang is what
      ::  you came for. ?all=1 adds the ones that built.
      ::
      [%'GET' %build]
    =/  ns=(unit lode:nexus)  (~(get by code) api-path)
    ?~  ns  (gone (crip "no code namespace at {(spud api-path)}"))
    =/  want-all=?  =('1' (fall (get-key:kv:html-utils 'all' args) ''))
    ::  sorted by source: an unordered tap shuffles between calls, and
    ::  this is read by eye and diffed against the last run
    =/  rows=(list [rail:tarball built:nexus])
      %+  sort
        %+  murn  ~(tap by keys.u.ns)
        |=  [r=rail:tarball k=@uv]
        ^-  (unit [rail:tarball built:nexus])
        =/  e=(unit [refs=@ud =built:nexus])  (~(get by bins) k)
        ?~  e  ~
        `[r built.u.e]
      |=  [a=[r=rail:tarball *] b=[r=rail:tarball *]]
      (aor (spud (snoc path.r.a name.r.a)) (spud (snoc path.r.b name.r.b)))
    =/  bad=(list [rail:tarball built:nexus])
      (skim rows |=([* b=built:nexus] ?=([%tang *] b)))
    =/  show=(list [rail:tarball built:nexus])  ?:(want-all rows bad)
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['namespace' s+(crip (spud api-path))]
        ['total' (numb:enjs:format (lent rows))]
        ['failed' (numb:enjs:format (lent bad))]
      ::
        :-  'files'
        :-  %a
        %+  turn  show
        |=  [r=rail:tarball b=built:nexus]
        ^-  json
        %-  pairs:enjs:format
        :~  ['source' s+(crip (spud (snoc path.r name.r)))]
            ['status' s+(scot %tas -.b)]
          ::
            ::  ?= on the whole value, not on -.b: testing the tag alone
            ::  leaves b unrefined, and reading tang.b off an unrefined
            ::  $% sends the compiler fusing through tank's recursion
            :-  'error'
            ?.  ?=([%tang *] b)  ~
            a+(turn (wash-tang tang.b) |=(l=tape s+(crip l)))
        ==
    ==
  ::
      ::  GET /grubbery/api/bang/<path> -- every banged grub and directory
      ::  under here, with the tang that banged it. The companion to
      ::  /build: that one says what would not COMPILE, this one says what
      ::  is not RUNNING. A banged nexus serves nothing, so the shell can
      ::  never report its own bang; gall serves this.
      ::
      [%'GET' %bang]
    ?.  (api-fold-exists api-path)  (gone 'nothing there')
    =/  all=(list [where=path kind=@tas =tang])
      =/  fj=(unit jobe:nexus)  (fold-jobe api-path)
      ?~  fj  ~
      (ject-bangs api-path u.fj +(api-max))
    =/  hits  (scag api-max all)
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['path' s+(crip (spud api-path))]
        ['banged' (numb:enjs:format (lent hits))]
        ['truncated' b+(gth (lent all) api-max)]
      ::
        :-  'hits'
        :-  %a
        %+  turn  hits
        |=  [where=path kind=@tas =tang]
        ^-  json
        %-  pairs:enjs:format
        :~  ['where' s+(crip (spud where))]
            ['kind' s+(scot %tas kind)]
            ['error' a+(turn (wash-tang tang) |=(l=tape s+(crip l)))]
        ==
    ==
  ::
      ::  GET /grubbery/api/queue -- how much work is pending and whose it
      ::  is. `takes` is the live queue +abet drains; `owed` is what a spent
      ::  budget parked for the next behn wake. Both are agent state and
      ::  neither was readable from anywhere, so "why is the ship busy" has
      ::  only ever been answerable by guessing. Grouped by the grub each
      ::  take addresses: a queue that is thousands deep against ONE grub is
      ::  a loop, and against many is a backlog, and those want opposite
      ::  fixes.
      ::
      [%'GET' %queue]
    =/  live=(list take:nexus)  ~(tap to takes)
    =/  park=(list take:nexus)  ~(tap to owed)
    =/  tally
      |=  ts=(list take:nexus)
      ^-  (list [@t @ud])
      =/  cnt=(map @t @ud)
        %+  roll  ts
        |=  [t=take:nexus acc=(map @t @ud)]
        =/  k=@t  (crip (spud (snoc path.here.t name.here.t)))
        (~(put by acc) k +((fall (~(get by acc) k) 0)))
      %+  sort  ~(tap by cnt)
      |=([a=[* n=@ud] b=[* n=@ud]] (gth n.a n.b))
    =/  rows  |=(l=(list [@t @ud]) ^-(json a+(turn (scag 20 l) |=([k=@t n=@ud] (pairs:enjs:format ~[['grub' s+k] ['takes' (numb:enjs:format n)]])))))
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['takes' (numb:enjs:format (lent live))]
        ['owed' (numb:enjs:format (lent park))]
        ['budget' (numb:enjs:format take-budget)]
        ::  halted, nothing is draining and `owed` only grows. Without
        ::  this the readout looks like an idle ship with a backlog.
        ['halt' b+halt]
        ::  the tally rolls every take into a map and sorts it, which is
        ::  affordable at a backlog and not at a flood -- and a flood is
        ::  when this is worth reading. Past the cap the counts above
        ::  still answer and the breakdown is empty.
        ['tallied' b+(lte (max (lent live) (lent park)) tally-cap)]
        ['live-by-grub' ?:((gth (lent live) tally-cap) a+~ (rows (tally live)))]
        ['owed-by-grub' ?:((gth (lent park) tally-cap) a+~ (rows (tally park)))]
    ==
  ::
      ::  GET /grubbery/api/procs/<path> -- the fibers under here as the
      ::  kernel holds them: crashed or live, held and skipped intake
      ::  depth, and what kinds were skipped. See +pool-procs.
      ::
      [%'GET' %procs]
    =/  all  (pool-procs api-path (~(dip of pool) api-path))
    =/  rows  (scag api-max all)
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['path' s+(crip (spud api-path))]
        ['fibers' (numb:enjs:format (lent all))]
        ['truncated' b+(gth (lent all) api-max)]
      ::
        :-  'procs'
        :-  %a
        %+  turn  rows
        |=  [where=path crashed=? next=@ud skip=@ud kinds=(list [@tas @ud])]
        ^-  json
        %-  pairs:enjs:format
        :~  ['where' s+(crip (spud where))]
            ['crashed' b+crashed]
            ['next' (numb:enjs:format next)]
            ['skip' (numb:enjs:format skip)]
            ['skipped' a+(turn kinds |=([k=@tas n=@ud] (pairs:enjs:format ~[['kind' s+(scot %tas k)] ['n' (numb:enjs:format n)]])))]
        ==
    ==
  ::
      [%'GET' %kids]
    =/  cas=(unit @ud)  (case-arg args)
    =/  as=(unit [anchor=path cas=@ud])  (asof-arg args)
    =/  bal=(unit ball:tarball)
      ?^  as
        =/  jb  (asof-jobe u.as api-path %.n)
        ?~(jb ~ `(peek-ball-shallow api-path u.jb))
      ?~  cas  `(peek-ball-now api-path)
      =/  jb  (jobe-at-case [%| api-path] u.cas)
      ?~(jb ~ `(peek-ball-shallow api-path u.jb))
    ?~  bal
      ?^  as  (err 410 'that directory was not there in that version')
      (err 410 (case-gone [%| api-path] (need cas)))
    =/  =ball:tarball  u.bal
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['files' [%a (turn (~(lis ba:tarball ball) /) |=(n=@ta s+n))]]
        ['dirs' [%a (turn (~(lss ba:tarball ball) /) |=(n=@ta s+n))]]
    ==
  ::
      [%'GET' %tree]
    =/  cas=(unit @ud)  (case-arg args)
    =/  as=(unit [anchor=path cas=@ud])  (asof-arg args)
    =/  bal=(unit ball:tarball)
      ?^  as
        =/  jb  (asof-jobe u.as api-path %.n)
        ?~(jb ~ `(peek-ball api-path u.jb))
      ?~  cas  `(peek-ball-now api-path)
      =/  jb  (jobe-at-case [%| api-path] u.cas)
      ?~(jb ~ `(peek-ball api-path u.jb))
    ?~  bal
      ?^  as  (err 410 'that directory was not there in that version')
      (err 410 (case-gone [%| api-path] (need cas)))
    (ok-json (tree-to-json:tarball (ball-to-tree:tarball u.bal)))
  ::
      [%'GET' %sand]
    =/  =ball:tarball  (peek-ball-now api-path)
    (ok-json (ball-weirs-to-json:nexus ball))
  ::
      [%'GET' %born]
    ::  the SURVIVING MOMENTS of a path -- the versions whose record is
    ::  still here, for a grub or a directory alike. Sparse by nature:
    ::  the past is mostly collected, and what is left is what was kept.
    ::  `firm` marks a version somebody promoted, `tomb` one whose
    ::  content is gone though its record remains.
    ::
    ::  A directory's own cass is a real recursive snapshot: its tree
    ::  ject names each child's jobe, and every ancestor is bumped on
    ::  any write beneath it (+record-trees-lanes recurses to the root),
    ::  so a fold at a cass resolves its whole subtree as it was.
    ::  ?fold=1 asks for the DIRECTORY's history at this path. Without it
    ::  a path that reads as both -- a grub `x` in /a and a directory
    ::  /a/x -- answers with the grub's, while +jobe-at-case resolves a
    ::  directory against the fold's. Two different histories for one
    ::  path: the version list and the versions it navigates to did not
    ::  belong to the same thing.
    =/  want-fold=?  =([~ '1'] (get-key:kv:html-utils 'fold' args))
    =/  as-fold=(unit hist:nexus)
      =/  n  (~(get of born) api-path)
      ?~(n ~ `fold.u.n)
    =/  sk=(unit hist:nexus)
      ?~  api-path  =/(n (~(get of born) /) ?~(n ~ `fold.u.n))
      ?:  want-fold  as-fold
      =/  as-file=(unit hist:nexus)
        (get-born [(snip `path`api-path) (rear api-path)])
      ?^  as-file  as-file
      as-fold
    ?~  sk  (err 404 'no history at that path')
    %-  ok-json
    :-  %a
    %+  turn  (tap:hon:hist:nexus u.sk)
    |=  [key=cass:clay val=entry:hist:nexus]
    ::  `broken` names an object the silo does not have. That cannot
    ::  happen and means something is wrong -- but it belongs IN THE
    ::  LIST, not only in the answer when the version is opened, so an
    ::  unreadable version can be seen and dropped without clicking
    ::  every row to find it.
    ::
    ::  There is no `empty`: a version always references content.
    =/  broken=?  !(~(has by jects.silo) lobe.pace.val)
    %-  pairs:enjs:format
    :~  ['ud' (numb:enjs:format ud.key)]
        ['da' s+(scot %da da.key)]
        ['tags' [%a (turn ~(tap in tags.val) |=(t=@t s+t))]]
        ['firm' b+?=(%firm -.pace.val)]
        ['broken' b+broken]
    ==
  ::
      [%'GET' %peak]
    ::  the HIGH-WATER cass of this directory and of every grub in it:
    ::  the number each has ever reached, whether or not it is still
    ::  here. Read WITH born -- a peak standing above born's top is a
    ::  path that no longer exists, and its date is when it stopped.
    ::  Without this the only way to tell a deleted path from one that
    ::  never was is to infer it, which is how a name ends up wedged.
    =/  node=(unit [fold=(unit cass:clay) file=(map @ta cass:clay)])
      (~(get of peak) api-path)
    ?~  node  (err 404 'no peak at that path')
    =/  cass-json
      |=  =cass:clay  ^-  json
      %-  pairs:enjs:format
      :~  ['ud' (numb:enjs:format ud.cass)]
          ['da' s+(scot %da da.cass)]
      ==
    %-  ok-json
    %-  pairs:enjs:format
    :~  ['fold' ?~(fold.u.node ~ (cass-json u.fold.u.node))]
        :-  'file'
        %-  pairs:enjs:format
        %+  turn  ~(tap by file.u.node)
        |=  [nam=@ta =cass:clay]
        [nam (cass-json cass)]
    ==
  ::
      [%'GET' %ghost]
    ::  the GHOSTS under a directory -- the children that used to be
    ::  here. The listing draws them greyed beside the living ones, so
    ::  a deletion is visible at the place it happened instead of only
    ::  in the history of a path you have to already know about.
    ::
    ::  `case` is the version it died at: a ghost with history opens
    ::  there, one without has nothing behind the name.
    %-  ok-json
    :-  %a
    %+  turn  (ghosts-under api-path)
    |=  [name=@ta fold=? =cass:clay]
    %-  pairs:enjs:format
    :~  ['name' s+name]
        ['fold' b+fold]
        ['case' (numb:enjs:format ud.cass)]
        ::  the listing's own format, so a ghost sorts in the Modified
        ::  column beside the siblings that outlived it
        ['modified' s+(crip (en:datetime-local:iso da.cass))]
    ==
  ::
      [%'GET' %file]
    ?~  api-path  (err 400 'File path required')
    =/  dir=path  (snip `path`api-path)
    =/  name=@ta  (rear api-path)
    ::  ?case=N serves a PAST version of this grub. Without it, now.
    ::  The peek has always taken a case (load's %peek carries one); it
    ::  was simply never reachable over HTTP, so an old version could be
    ::  listed and not read. A tomb is a version whose record survived
    ::  its content, and says so rather than 404ing as if it never was.
    =/  cas=(unit @ud)  (case-arg args)
    =/  as=(unit [anchor=path cas=@ud])  (asof-arg args)
    ::  which bytes these are, decided before any of them are fetched. The
    ::  lobe names the content; the rest of the tag names what else the
    ::  response depends on — which conversion was asked for, and whether
    ::  this grub may be served runnable, since a weir can change that
    ::  without the grub moving at all.
    =/  lob=(unit jobe:nexus)
      ?^  as  (asof-jobe u.as api-path %.y)
      ?~  cas  (lobe-now dir name)
      (jobe-at-case [%& [dir name]] u.cas)
    =/  eyre-lane=lane:tarball  [%& /sys/eyre %'main.server-state']
    =/  file-rail=rail:tarball  [dir name]
    =/  eyre-privileged=?
      ?|  !?=([~ %|] (allowed-quiet %poke file-rail `eyre-lane))
          !?=([~ %|] (allowed-quiet %make file-rail `eyre-lane))
      ==
    =/  blot-param=(unit @t)  (get-key:kv:html-utils 'blot' args)
    =/  tag=(unit @t)
      ?~  lob  ~
      :-  ~
      %+  rap  3
      ^-  (list @t)
      :~  '"'  (crip (scow %uv u.lob))
          '.'  (fall blot-param '')
          '.'  ?:(eyre-privileged 'p' 's')
          '"'
      ==
    ::  the reader already holds these bytes: say so and send none of them
    ?:  ?&  ?=(^ tag)
            =(tag (get-header:http 'if-none-match' header-list.request.req))
        ==
      (ok-payload (not-modified:http-utils u.tag))
    =/  content=(unit sang:tarball)
      ?~  lob  ~
      (peek-grub dir u.lob)
    ?~  content
      ?^  as  (err 410 'that file was not there in that version')
      ?~  cas  (gone 'Not found')
      (err 410 (case-gone [%& [dir name]] u.cas))
    ::  A BOOM is the noun surviving its type: it is here, and it does not
    ::  clam with the blot it is stored under. That is not special to old
    ::  versions -- a blot is a convention, marcs are meant to stay
    ::  backward compatible, and when one does not the honest answer is to
    ::  say so and name the blot, rather than serve a jam blob. The noun
    ::  is still readable through ?pretty.
    ?:  (is-boom:tarball u.content)
      %-  err
      :-  409
      %-  crip
      ;:  weld
        "does not clam with the present "
        (trip (spat (snoc path.p.u.content name.p.u.content)))
        " blot; the noun is intact -- read it with ?pretty"
      ==
    =/  =sage:tarball  [p.u.content (need-vase:tarball u.content)]
    ::  optional ?blot= conversion, then blot->mime, all synchronous via
    ::  get-tube (resolved from the grub's own governing code nexus).
    ::  +blot-param is read above, where the etag is built: which
    ::  conversion was asked for is part of which bytes come back.
    =/  target=blot:tarball
      ?~  blot-param  p.sage
      =/  tp=path  (stab u.blot-param)
      ?~(tp p.sage [(snip `path`tp) (rear tp)])
    =/  conv=(each sage:tarball tang)
      ?:  =(p.sage target)  &+sage
      (~(mule vi %.n) |.(`sage:tarball`[target ((get-tube dir [p.sage target]) q.sage)]))
    ?:  ?=(%| -.conv)  (err 400 'No tube for mark conversion')
    =/  cs=sage:tarball  p.conv
    ::  serve-sandbox: a grub may be served to the browser as runnable code
    ::  only if it could itself poke or make /sys/eyre unmolested by its own
    ::  weir — browser execution runs with the session's authority, so
    ::  serving a sandboxed grub runnable would elevate it past its weir.
    ::  Otherwise downgrade to inert text/plain (+ nosniff vs MIME sniffing).
    ::  The gate is pure +allowed, no /sys special-case; a grub with no
    ::  restricting weir passes (privilege is the absence of a weir).
    ::  +eyre-privileged is decided above, where the etag is built: which
    ::  of these two shapes a reader got is part of what it holds.
    =/  stamp
      |=  =simple-payload:http  ^-  simple-payload:http
      ?~(tag simple-payload (tagged:http-utils simple-payload u.tag))
    =/  serve-mime
      |=  =mime  ^-  (unit (list card:agent:gall))
      ?:  |(eyre-privileged !(runnable-mime:http-utils p.mime))
        (ok-payload (stamp (mime-response:http-utils mime)))
      ::  and say so: a reader (the explorer, loading a declared pane's
      ::  script) can then tell "sandboxed, served inert" from "missing"
      ::  or "broken", which look the same from the browser's side
      (ok-payload (stamp (inert-response:http-utils q.mime)))
    ?:  =([/ %mime] p.cs)
      (serve-mime !<(mime q.cs))
    =/  mres=(each vase tang)
      (~(mule vi %.n) |.((`tube:clay`(get-tube dir [p.cs [/ %mime]]) q.cs)))
    ?:  ?=(%| -.mres)
      (serve-mime [/application/x-urb-jam (as-octs:mimes:html (jam q.cs))])
    (serve-mime !<(mime p.mres))
  ==
::  forward-http: match a request against the eyre bindings and hand it to the
::  bound handler, recording the connection; 404 if nothing matches.
::
++  forward-http
  |=  [eyre-id=@ta who=@p req=inbound-request:eyre site=path]
  ^+  this
  =/  match=(unit [=binding:eyre handler=rail:tarball])
    (find-eyre-binding bindings:get-server-state site)
  ?~  match
    ~?  dbg  [%eyre-no-binding site]
    ::  emit-cards (flop-correct) NOT a raw weld into `cards`, which is
    ::  reversed and flopped at abet — a raw weld ships the response
    ::  facts to eyre in the wrong order (data before header).
    (emit-cards (give-simple-payload:app:server eyre-id [[404 ~] `(as-octs:mimes:html 'Not Found')]))
  ::  recording the connection is agent state only. this runs on every
  ::  inbound request, so it must never reach save-server-state.
  =.  conns  (~(put by conns) eyre-id binding.u.match)
  (poke ~ handler.u.match [[/ %handle-http-request] [eyre-id who req]])
::
++  find-eyre-binding
  |=  [bindings=(map binding:eyre rail:tarball) site=path]
  ^-  (unit [=binding:eyre handler=rail:tarball])
  =|  best=(unit [=binding:eyre handler=rail:tarball])
  =/  entries=(list [=binding:eyre handler=rail:tarball])
    ~(tap by bindings)
  |-
  ?~  entries  best
  =/  suffix=(unit path)
    =+  [prefix=path.binding.i.entries full=site]
    |-  ^-  (unit path)
    ?~  prefix  `full
    ?~  full    ~
    ?.  =(i.prefix i.full)  ~
    $(prefix t.prefix, full t.full)
  ?~  suffix
    $(entries t.entries)
  ?~  best  $(best `i.entries, entries t.entries)
  ?:  (gth (lent path.binding.i.entries) (lent path.binding.u.best))
    $(best `i.entries, entries t.entries)
  $(entries t.entries)
::  /sys/push: ensure directory structure
::
++  sync-push
  ^+  this
  =.  this  (ensure-dir /sys/push)
  ::  Auto-init VAPID keypair if not yet configured
  =/  st=push-state:nexus  get-push-state
  ?^  config.st  this
  =/  sub=@t  (rap 3 ~['mailto:' (scot %p our.bowl) '@urbit.org'])
  =/  new-config=push-config:push  (generate-vapid-keypair:web-push eny.bowl sub)
  ~?  dbg  "%push: generated VAPID keypair"
  (save-push-state st(config `new-config))
::
::  /sys/push: read/write push state
::
++  get-push-state
  ^-  push-state:nexus
  =/  push-rail=rail:tarball  [/sys/push %'main.push-state']
  =/  old=(unit sang:tarball)  (peek-grub-now push-rail)
  ?~  old  *push-state:nexus
  ?.  ?=(%| -.q.u.old)
    !<(push-state:nexus p.q.u.old)
  ~&  >>>  "get-push-state: push-state grub is boomed, using default"
  %-  (slog tang.p.q.u.old)
  *push-state:nexus
::
++  save-push-state
  |=  st=push-state:nexus
  ^+  this
  (save-file [/sys/push %'main.push-state'] [[/ %push-state] st])
::
++  handle-push-action
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  act=push-action:nexus  !<(push-action:nexus vaz)
  =/  st=push-state:nexus  get-push-state
  ?-    -.act
      %init
    ?^  config.st  this  :: already initialized
    ::  the key pair comes from the kernel's entropy, never the poke's: a
    ::  caller who chose it would know the private key. eny.act stays in
    ::  the mark for the apps that send it, and is ignored.
    =.  last  last(eny (shaz (cat 3 eny.bowl eny.last)))
    =/  new-config=push-config:push  (generate-vapid-keypair:web-push eny.last sub.act)
    (save-push-state st(config `new-config))
  ::
      %subscribe
    =.  subs.st  (~(put by subs.st) sub-id.act [ship.act subscription.act])
    (save-push-state st)
  ::
      %unsubscribe
    =.  subs.st  (~(del by subs.st) sub-id.act)
    (save-push-state st)
  ::
      %send
    ?~  config.st  this
    =/  config=push-config:push  u.config.st
    =/  msg=push-message:push  msg.push-send.act
    =/  payload=octs  (message-to-json:web-push msg)
    ::  Determine target subscriptions
    =/  target-subs=(list [@ta push-sub:nexus])
      %+  skim  ~(tap by subs.st)
      |=  [id=@ta ps=push-sub:nexus]
      ?:  (~(has in exclude.push-send.act) ship.ps)  %.n
      ?:  =(~ targets.push-send.act)  %.y  :: empty = all
      (~(has in targets.push-send.act) ship.ps)
    ~?  dbg  ["%push send:" subs=~(wyt by subs.st) targets=(lent target-subs)]
    ::  Send to each subscription
    =/  unix-now=@ud  (div (sub now.bowl ~1970.1.1) ~s1)
    =/  exp=@ud  (add unix-now 86.400)
    |-
    ?~  target-subs  this
    =/  [sub-id=@ta ps=push-sub:nexus]  i.target-subs
    =/  sub=subscription:push  subscription.ps
    ::  a send's key and nonce come from the kernel's entropy, rolled for
    ::  each send as a bowl read rolls it, so no two sends share them. A
    ::  caller who chose them could repeat a nonce under one key and undo
    ::  the encryption. eny.act is ignored.
    =.  last  last(eny (shaz (cat 3 eny.bowl eny.last)))
    =/  eny=@uvJ  eny.last
    =/  req=request:http
      (send-notification:web-push sub config payload exp eny)
    ::  Build push wire: /push/send/{path-len}/{path...}/{name}/{sub-id}/{notif-id}
    ::  notif-id keeps concurrent sends to the same sub on distinct wires
    =/  notif-id=@ta  (scot %uv (end [3 8] (shax (cat 3 eny sub-id))))
    =/  push-wire=path
      :-  %push
      :-  %send
      :-  (scot %ud (lent path.sender))
      (weld path.sender [name.sender sub-id notif-id ~])
    =.  inflight.st  (~(put by inflight.st) push-wire sender)
    =.  this  (save-push-state st)
    =.  this  (emit-card [%pass push-wire %arvo %i %request req *outbound-config:iris])
    $(target-subs t.target-subs)
  ==
::
++  handle-push-response
  |=  [segs=wire =client-response:iris]
  ^+  this
  =/  st=push-state:nexus  get-push-state
  =/  push-wire=path  [%push %send segs]
  =.  inflight.st  (~(del by inflight.st) push-wire)
  ::  self-reporting: record the outcome where tools can read it
  =.  this
    %+  save-file  [/sys/push %'last-response.json']
    :-  [/ %json]
    ^-  json
    %-  pairs:enjs:format
    :~  ['at_ms' (numb:enjs:format (unm:chrono:userlib now.bowl))]
        :-  'outcome'
        ?.  ?=(%finished -.client-response)
          s+(crip "failed: {(trip -.client-response)}")
        (numb:enjs:format status-code.response-header.client-response)
    ==
  ::  If push service returns 404/410, subscription is stale — remove it
  ?:  ?=(%finished -.client-response)
    =/  code=@ud  status-code.response-header.client-response
    ~?  dbg  ["%push response:" code]
    ?:  |(=(404 code) =(410 code))
      ::  Extract sub-id from wire (second-to-last segment, before notif-id)
      =/  sub-id=@ta  (rear (snip segs))
      =.  subs.st  (~(del by subs.st) sub-id)
      (save-push-state st)
    (save-push-state st)
  ~&  >>>  ["%push response: request failed" -.client-response]
  (save-push-state st)
::
++  handle-push-http
  |=  [eyre-id=@ta src=@p req=inbound-request:eyre site=path args=quay:eyre]
  ^+  this
  =/  respond
    |=  =simple-payload:http
    ^+  this
    (emit-cards (give-simple-payload:app:server eyre-id simple-payload))
  =/  json-ok
    |=  =json
    =/  body=@t  (en:json:html json)
    (respond [[200 ['content-type' 'application/json'] ~] `(as-octs:mimes:html body)])
  ::  Serve service worker publicly (no auth required)
  ?:  ?=([%sw ~] site)
    =/  sw-js=@t
      '''
      self.addEventListener('install', function(e) { self.skipWaiting(); });
      self.addEventListener('activate', function(e) { e.waitUntil(clients.claim()); });
      self.addEventListener('push', function(event) {
        var data = event.data ? event.data.json() : {};
        var title = data.title || 'Notification';
        var options = {
          body: data.body || '',
          icon: data.icon || '/grubbery/ball/favicon.svg',
          data: { url: data.url || '/grubbery/tiles' }
        };
        // a tag makes same-tag notifications silently REPLACE each
        // other with no new banner -- only tag if explicitly sent,
        // and renotify so replacements still alert
        if (data.tag) { options.tag = data.tag; options.renotify = true; }
        event.waitUntil(self.registration.showNotification(title, options));
      });

      self.addEventListener('notificationclick', function(event) {
        event.notification.close();
        const url = event.notification.data && event.notification.data.url;
        if (url) {
          event.waitUntil(clients.openWindow(url));
        }
      });
      '''
    (respond [[200 ['content-type' 'application/javascript'] ['service-worker-allowed' '/'] ~] `(as-octs:mimes:html sw-js)])
  ::  All other push routes require authentication
  ?.  authenticated.req
    (respond [[403 ~] `(as-octs:mimes:html '"not authenticated"')])
  ?+    site
    (respond [[404 ~] `(as-octs:mimes:html '"not found"')])
  ::
      [%vapid-key ~]
    ::  GET: return VAPID public key as base64url
    =/  st=push-state:nexus  get-push-state
    ?~  config.st
      (respond [[503 ~] `(as-octs:mimes:html '"push not configured"')])
    =/  pub-b64=@t
      (en-base64url:web-push [65 (rev 3 65 public-key.u.config.st)])
    (respond [[200 ['content-type' 'text/plain'] ~] `(as-octs:mimes:html pub-b64)])
  ::
      [%subscribe ~]
    ::  POST: save browser push subscription
    ?.  =(%'POST' method.request.req)
      (respond [[405 ~] `(as-octs:mimes:html '"method not allowed"')])
    ?~  body.request.req
      (respond [[400 ~] `(as-octs:mimes:html '"missing body"')])
    =/  jon=(unit json)  (de:json:html q.u.body.request.req)
    ?~  jon
      (respond [[400 ~] `(as-octs:mimes:html '"invalid json"')])
    ?.  ?=(%o -.u.jon)
      (respond [[400 ~] `(as-octs:mimes:html '"expected object"')])
    =/  obj=(map @t json)  p.u.jon
    =/  endpoint=(unit @t)
      ?~  e=(~(get by obj) 'endpoint')  ~
      ?.  ?=([~ %s *] e)  ~
      `p.u.e
    =/  p256dh=(unit @t)
      ?~  k=(~(get by obj) 'p256dh')  ~
      ?.  ?=([~ %s *] k)  ~
      `p.u.k
    =/  auth-key=(unit @t)
      ?~  a=(~(get by obj) 'auth')  ~
      ?.  ?=([~ %s *] a)  ~
      `p.u.a
    ?:  |(?=(~ endpoint) ?=(~ p256dh) ?=(~ auth-key))
      (respond [[400 ~] `(as-octs:mimes:html '"missing endpoint, p256dh, or auth"')])
    ::  Decode base64url keys to raw bytes
    =/  p256dh-octs=(unit octs)  (de-base64url:web-push u.p256dh)
    =/  auth-octs=(unit octs)    (de-base64url:web-push u.auth-key)
    ?:  |(?=(~ p256dh-octs) ?=(~ auth-octs))
      (respond [[400 ~] `(as-octs:mimes:html '"invalid key encoding"')])
    ?.  &(=(65 p.u.p256dh-octs) =(16 p.u.auth-octs))
      (respond [[400 ~] `(as-octs:mimes:html '"invalid key length"')])
    ::  Convert to MSB-first atoms (crypto convention)
    =/  p256dh-raw=@  (rev 3 p.u.p256dh-octs q.u.p256dh-octs)
    =/  auth-raw=@    (rev 3 p.u.auth-octs q.u.auth-octs)
    ::  Reject off-curve points now; deserialize-p256 asserts at send time
    ?~  (mole |.((deserialize-p256:web-push p256dh-raw)))
      (respond [[400 ~] `(as-octs:mimes:html '"invalid p256dh key"')])
    =/  sub=subscription:push  [u.endpoint p256dh-raw auth-raw]
    ::  Generate sub-id from endpoint hash
    =/  sub-id=@ta  (scot %uv (end [3 16] (shax u.endpoint)))
    =/  st=push-state:nexus  get-push-state
    =.  subs.st  (~(put by subs.st) sub-id [src sub])
    =.  this  (save-push-state st)
    =/  body=@t  (en:json:html [%o (~(gas by *(map @t json)) ~[['ok' [%b %.y]] ['sub_id' [%s sub-id]]])])
    (emit-cards (give-simple-payload:app:server eyre-id [[200 ['content-type' 'application/json'] ~] `(as-octs:mimes:html body)]))
  ::
      [%unsubscribe ~]
    ::  POST: remove subscription
    ?.  =(%'POST' method.request.req)
      (respond [[405 ~] `(as-octs:mimes:html '"method not allowed"')])
    ?~  body.request.req
      (respond [[400 ~] `(as-octs:mimes:html '"missing body"')])
    =/  jon=(unit json)  (de:json:html q.u.body.request.req)
    ?~  jon
      (respond [[400 ~] `(as-octs:mimes:html '"invalid json"')])
    ?.  ?=(%o -.u.jon)
      (respond [[400 ~] `(as-octs:mimes:html '"expected object"')])
    =/  sub-id=(unit @t)
      ?~  s=(~(get by p.u.jon) 'sub_id')  ~
      ?.  ?=([~ %s *] s)  ~
      `p.u.s
    ?~  sub-id
      (respond [[400 ~] `(as-octs:mimes:html '"missing sub_id"')])
    =/  st=push-state:nexus  get-push-state
    =.  subs.st  (~(del by subs.st) u.sub-id)
    =.  this  (save-push-state st)
    =/  body=@t  (en:json:html [%o (~(gas by *(map @t json)) ~[['ok' [%b %.y]]])])
    (emit-cards (give-simple-payload:app:server eyre-id [[200 ['content-type' 'application/json'] ~] `(as-octs:mimes:html body)]))
  ==
::
++  cull-if-exists
  |=  dest=lane:tarball
  ^+  this
  ?>  ?=(%& -.dest)
  =/  dest-file  (peek-grub-now p.dest)
  ?~  dest-file  this
  (cull dest)
::
::  Save file state and bump ONLY if content actually changed.
::  This is the ONLY correct way to update file state.
::  Invariant: file aeon changes iff file content changes.
::
++  save-file
  |=  [here=rail:tarball new-content=bask:tarball]
  ^+  this
  ::  Init born if needed
  =.  this  ?^((get-born here) this (init-born here))
  ::  Only bump if content actually changed
  =/  old=(unit sang:tarball)  (peek-grub-now here)
  ?:  ?&  ?=(^ old)
          =(p.u.old p.new-content)
          =(q.new-content (sang-noun:tarball u.old))
      ==
    this
  ::  record the new version, then propagate; preserve the gain flag
  =/  old-born=born:nexus  born
  =/  file-gain=?  (lookup-gain here)
  =.  this  (record here new-content file-gain ~)
  =.  this  (propagate old-born here)
  =/  cod=(unit path)
    (owner-code path.here)
  =.  this
    ?~  cod  this
    (build-code u.cod `(sy `(list rail:tarball)`~[here]))
  this
::
::  /sys/ namespace services
::  Grubs interact with vanes through /sys/ namespace pokes.
::  The agent intercepts these pokes, translates them to arvo
::  cards, and routes responses back to the sender.
::
::  /sys/ service dispatch
::  Intercepts pokes to /sys/ rails before they reach fibers.
::  Returns ~ to fall through to normal poke handling.
::
++  handle-sys-poke
  |=  [dest=rail:tarball here=rail:tarball wir=path =sage:tarball]
  ^-  (unit _this)
  ?:  =(dest [/sys %'bowl.sig'])
    ?.  =([/ %bowl-req] p.sage)  ~
    =.  this  (handle-bowl-req here wir q.sage)
    `(enqu-take here ~ ~ %pack wir ~)
  ?.  ?=([%sys @ *] path.dest)  ~
  =/  service=@tas  i.t.path.dest
  ?+  service  ~
      %grub
    ?.  =([/ %grub-req] p.sage)  ~
    =.  this  (handle-grub-req here wir q.sage)
    `(enqu-take here ~ ~ %pack wir ~)
      %clay
    ?:  =([/ %mount-desk] p.sage)
      =/  dek=desk  !<(desk q.sage)
      =.  this  (handle-clay-mount dek)
      `(enqu-take here ~ ~ %pack wir ~)
    ::  the write handlers emit their own %pack: each guards the
    ::  kernel desks itself and answers a refusal with a failed pack
    ::  (see +kernel-desk)
    ?:  =([/ %unmount-desk] p.sage)
      =/  dek=desk  !<(desk q.sage)
      `(handle-clay-unmount here wir dek)
    ?:  =([/ %new-desk] p.sage)
      =/  dek=desk  !<(desk q.sage)
      `(handle-clay-new-desk here wir dek)
    ?:  =([/ %clay-info] p.sage)
      =/  [dek=desk files=(list [path (unit mime)])]
        !<([desk (list [path (unit mime)])] q.sage)
      `(handle-clay-info here wir dek files)
    ~  :: unknown clay poke, fall through
  ::
      %dill
    ?:  =([/ %dill-belt] p.sage)
      =/  [session=@tas =belt:dill]  !<([@tas belt:dill] q.sage)
      =.  this  (emit-card [%pass /dill/belt %arvo %d %shot session %belt belt])
      `(enqu-take here ~ ~ %pack wir ~)
    ::  a session task: open a session (its grub appears and is viewed
    ::  from then on, as +sync-dill does for the ones found at boot),
    ::  shut one (stop viewing; the grub and its history stay), or tell
    ::  dill the size of the terminal looking at it
    ?.  =([/ %dill-task] p.sage)  ~
    =/  [ses=@tas task=session-task:dill]  !<([@tas session-task:dill] q.sage)
    ::  dill crashes on a task for a session that is not there (or an
    ::  open of one that is), and that crash would be this event's: a
    ::  task that does not fit the sessions dill has is dropped
    =/  have=?
      %.  ses
      %~  has  in
      .^((set @tas) %dy /(scot %p our.bowl)/$/(scot %da now.bowl)/sessions)
    ?:  =(have ?=(%open -.task))  `(enqu-take here ~ ~ %pack wir ~)
    ?+    -.task  ~
        %open
      =.  this  (emit-card [%pass /dill/session/[ses] %arvo %d %shot ses task])
      =.  this  (save-file [/sys/dill/sessions ses] [[/ %dill-blit] *(list blit:dill)])
      =.  this  (set-gain-lane [%& /sys/dill/sessions ses] %.y)
      =.  this  (emit-card [%pass /dill/session/[ses] %arvo %d %shot ses %view ~])
      `(enqu-take here ~ ~ %pack wir ~)
    ::
        %shut
      =.  this  (emit-card [%pass /dill/session/[ses] %arvo %d %shot ses %flee ~])
      =.  this  (emit-card [%pass /dill/session/[ses] %arvo %d %shot ses task])
      `(enqu-take here ~ ~ %pack wir ~)
    ::
        %blew
      =.  this  (emit-card [%pass /dill/session/[ses] %arvo %d %shot ses task])
      `(enqu-take here ~ ~ %pack wir ~)
    ==
  ::
      %gall
    ?.  =([/ %gall-poke] p.sage)  ~
    =.  this  (handle-gall-poke here wir q.sage)
    `(enqu-take here ~ ~ %pack wir ~)
  ::
      %iris
    ?:  =([/ %iris-request] p.sage)
      =.  this  (handle-iris-request here wir q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ::  the websocket table, /sys/iris/ws.ws-state
    ?:  =([/ %ws-connect] p.sage)
      =.  this  (handle-ws-connect here wir !<([key=wire url=@t] q.sage))
      `(enqu-take here ~ ~ %pack wir ~)
    ::  a socket is its opener's: send and close act only for it
    ?:  =([/ %ws-send] p.sage)
      =/  [wid=@ud text=@t]  !<([wid=@ud text=@t] q.sage)
      ?.  (ws-owns here wid)
        `(enqu-take here ~ ~ %pack wir `~[leaf+"websocket {<wid>} is not yours"])
      =.  this  (handle-ws-send wid text)
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %ws-close] p.sage)
      =/  wid=@ud  !<(@ud q.sage)
      ?.  (ws-owns here wid)
        `(enqu-take here ~ ~ %pack wir `~[leaf+"websocket {<wid>} is not yours"])
      =.  this  (handle-ws-close wid)
      `(enqu-take here ~ ~ %pack wir ~)
    ~
  ::
      %scry
    ?:  =([/ %scry-request] p.sage)
      ::  every other handler in this branch updates state and lets the
      ::  dispatch site emit the %pack; +handle-typed-scry owns its own
      ::  %pack because it must also emit the result %poke first, and on
      ::  a guarded miss it emits the failed %pack instead of either
      `(handle-typed-scry here wir q.sage)
    ::  remote-scry farm writes. Weir-gated as ordinary /sys pokes by
    ::  arrival here; gall consumes the emitted cards and signs
    ::  nothing back, so each is fire-and-forget on this %pack.
    ?:  =([/ %scry-grow] p.sage)
      =.  this  (handle-scry-grow q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %scry-tomb] p.sage)
      =.  this  (handle-scry-tomb q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %scry-cull] p.sage)
      =.  this  (handle-scry-cull q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ::  remote-scry reads: the answer arrives later as a
    ::  %keen-response poke-back (see +take-keen-sage); the request
    ::  itself packs immediately like every consumed service poke.
    ?:  =([/ %scry-keen] p.sage)
      =.  this  (handle-scry-keen here q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %scry-yawn] p.sage)
      =.  this  (handle-scry-yawn here q.sage)
      `(enqu-take here ~ ~ %pack wir ~)
    ~
  ::
      %lick
    ?:  =([/ %lick-spin] p.sage)
      =/  req=[name=path gained=?]  !<([path ?] q.sage)
      =.  this  (handle-lick-spin req)
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %lick-shut] p.sage)
      =.  this  (handle-lick-shut !<(path q.sage))
      `(enqu-take here ~ ~ %pack wir ~)
    ?:  =([/ %lick-spit] p.sage)
      =/  req=[name=path =mark noun=*]  !<([path @tas *] q.sage)
      =.  this  (handle-lick-spit req)
      `(enqu-take here ~ ~ %pack wir ~)
    ~
  ::
  ==
::  /sys/behn/ timer service
::
++  handle-timer-set
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  req=[=^wire when=@da]  !<([^wire @da] vaz)
  =/  timer-rail=rail:tarball  [/sys/behn %'main.behn-state']
  ::  Read current state
  =/  old=(unit sang:tarball)  (peek-grub-now timer-rail)
  =/  st=behn-state:nexus
    ?~  old  [%0 ~]
    !<(behn-state:nexus (need-vase:tarball u.old))
  ::  Same-key replace: rest the superseded arvo timer so it never
  ::  fires (its wake would be dropped as stale anyway, but why wake)
  =/  prev=(unit @da)  (~(get by timers.st) [sender wire.req])
  =?  this  &(?=(^ prev) !=(u.prev when.req))
    =/  old-wire=^wire
      :-  %behn
      :-  %timer
      :-  (scot %da u.prev)
      :-  (scot %ud (lent path.sender))
      (weld path.sender [name.sender wire.req])
    (emit-card [%pass old-wire %arvo %b %rest u.prev])
  ::  Update state
  =.  timers.st  (~(put by timers.st) [sender wire.req] when.req)
  =.  this  (save-file timer-rail [[/ %behn-state] st])
  ::  Build behn wire: /behn/timer/{da}/{path-len}/{path...}/{name}/{wire...}
  =/  timer-wire=^wire
    :-  %behn
    :-  %timer
    :-  (scot %da when.req)
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender wire.req])
  (emit-card [%pass timer-wire %arvo %b %wait when.req])
::  Cancel a timer previously set with %timer-set, keyed by [sender wire].
::  No-op if no such timer is live (it already fired or was never set).
::  %rest must carry the same wire and @da the %wait went out with, so
::  both are reconstructed from the stored entry.
::
++  handle-timer-rest
  |=  [sender=rail:tarball vaz=vase]
  ^+  this
  =/  req=wire  !<(wire vaz)
  =/  timer-rail=rail:tarball  [/sys/behn %'main.behn-state']
  =/  old=(unit sang:tarball)  (peek-grub-now timer-rail)
  =/  st=behn-state:nexus
    ?~  old  [%0 ~]
    !<(behn-state:nexus (need-vase:tarball u.old))
  =/  when=(unit @da)  (~(get by timers.st) [sender req])
  ?~  when  this
  =.  timers.st  (~(del by timers.st) [sender req])
  =.  this  (save-file timer-rail [[/ %behn-state] st])
  =/  timer-wire=wire
    :-  %behn
    :-  %timer
    :-  (scot %da u.when)
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender req])
  (emit-card [%pass timer-wire %arvo %b %rest u.when])
::  expire-snap: a snap-pin timer fired — release the snap's held refs and
::  drop it. no-op if the snap was already released (a %want beat the timer).
::  wire tail is [snap-id ship ~].
::
++  expire-snap
  |=  [tail=wire error=(unit tang)]
  ^+  this
  ?^  error
    ~&(>>> [%snap-pin-timer-error u.error] this)
  ?>  ?=([@ @ ~] tail)
  =/  snap-id=@uvJ  (slav %uv i.tail)
  =/  ship=@p       (slav %p i.t.tail)
  =/  snap-key=[@uvJ @p]  [snap-id ship]
  =/  snap  (~(get by snaps.remo) snap-key)
  ?~  snap  this
  =/  vk           (vale-keys-of refs.u.snap)
  =.  silo         (release-snap-refs refs.u.snap)
  =.  vale         (gc-vale-keys vk)
  =.  snaps.remo   (~(del by snaps.remo) snap-key)
  this
::
++  handle-timer-wake
  |=  [segs=wire error=(unit tang)]
  ^+  this
  ?^  error
    %-  (slog leaf+"%behn: timer error" u.error)
    this
  ::  Decode wire: {da}/{path-len}/{path...}/{name}/{wire...}
  ?>  ?=(^ segs)
  =/  when=@da  (slav %da i.segs)
  =/  rest=wire  t.segs
  ?>  ?=(^ rest)
  =/  path-len=@ud  (slav %ud i.rest)
  =/  from-path=path  (scag path-len t.rest)
  =/  rest2=wire  (slag path-len t.rest)
  ?>  ?=(^ rest2)
  =/  from-name=@ta  i.rest2
  =/  req-wire=wire  t.rest2
  =/  sender=rail:tarball  [from-path from-name]
  ::  Remove from state
  =/  timer-rail=rail:tarball  [/sys/behn %'main.behn-state']
  =/  old=(unit sang:tarball)  (peek-grub-now timer-rail)
  =/  st=behn-state:nexus
    ?~  old  [%0 ~]
    !<(behn-state:nexus (need-vase:tarball u.old))
  ::  A wake is only delivered if it matches the live entry: a
  ::  replaced or cancelled timer's in-flight wake is stale — drop it
  ::  without touching state or the sleeping fiber
  =/  live=(unit @da)  (~(get by timers.st) [sender req-wire])
  ?.  &(?=(^ live) =(u.live when))
    this
  =.  timers.st  (~(del by timers.st) [sender req-wire])
  =.  this  (save-file timer-rail [[/ %behn-state] st])
  ::  Poke sender back with timer-wake
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender timer-rail)
  (enqu-take sender ~ ~ %poke rel [[/ %timer-wake] req-wire])
::  /sys/clay/ desk sync service
::
++  handle-clay-mount
  |=  dek=desk
  ^+  this
  =/  clay-rail=rail:tarball  [/sys/clay %'main.clay-state']
  =/  old=(unit sang:tarball)  (peek-grub-now clay-rail)
  =/  st=clay-state:nexus
    ?~  old  [%0 ~]
    !<(clay-state:nexus (need-vase:tarball u.old))
  =.  desks.st  (~(put in desks.st) dek)
  =.  this  (save-file clay-rail [[/ %clay-state] st])
  ::  Ensure directory exists
  =.  this  (ensure-dir /sys/clay/desks/[dek])
  (sync-clay-desk dek)
::
::  +kernel-desk: %base and %grubbery are the ship's own code: writing
::  either through /sys/clay is a kernel upgrade. Every clay write
::  handler checks this itself, first thing, so a handler added later
::  inherits no silent gap, and answers with a failed pack rather than
::  an event crash (the sys-clay wart: a grub holding /sys/clay poke
::  access must get a no it can read, not a crashed event).
::
++  kernel-desk
  |=  dek=desk
  ^-  ?
  |(=(%base dek) =(%grubbery dek))
::
++  clay-refuse
  |=  [here=rail:tarball wir=path dek=desk]
  ^+  this
  =/  msg=tape  "%{(trip dek)} is not written through /sys/clay"
  ~&  >>>  msg
  (enqu-take here ~ ~ %pack wir `~[leaf+msg])
::
++  handle-clay-unmount
  |=  [here=rail:tarball wir=path dek=desk]
  ^+  this
  ?:  (kernel-desk dek)  (clay-refuse here wir dek)
  =/  clay-rail=rail:tarball  [/sys/clay %'main.clay-state']
  =/  old=(unit sang:tarball)  (peek-grub-now clay-rail)
  =/  st=clay-state:nexus
    ?~  old  [%0 ~]
    !<(clay-state:nexus (need-vase:tarball u.old))
  =.  desks.st  (~(del in desks.st) dek)
  =.  this  (save-file clay-rail [[/ %clay-state] st])
  =.  this  (unmount-clay-desk dek)
  (enqu-take here ~ ~ %pack wir ~)
::
++  handle-clay-new-desk
  |=  [here=rail:tarball wir=path dek=desk]
  ^+  this
  ?:  (kernel-desk dek)  (clay-refuse here wir dek)
  =/  base-paths=(list path)
    :~  /sys/kelvin
        /mar/bill/hoon
        /mar/hoon/hoon
        /mar/mime/hoon
        /mar/noun/hoon
        /mar/kelvin/hoon
        /lib/dbug/hoon
        /lib/default-agent/hoon
        /lib/verb/hoon
        /sur/verb/hoon
    ==
  =/  files=(map path page:clay)
    %-  ~(gas by *(map path page:clay))
    :-  :-  /app/[dek]/hoon
        :-  %hoon
        .^(noun %cx (scot %p our.bowl) %base (scot %da now.bowl) /lib/skeleton/hoon)
    %+  turn  base-paths
    |=  =path
    ^-  [^path page:clay]
    :-  path
    :-  (rear path)
    .^(noun %cx (scot %p our.bowl) %base (scot %da now.bowl) path)
  =.  this  (emit-card [%pass /new-desk %arvo (new-desk:cloy dek ~ files)])
  =.  this  (emit-card [%pass /desk-bill %arvo %c %info dek %& [/desk/bill %ins bill+!>(~[dek])]~])
  (enqu-take here ~ ~ %pack wir ~)
::  /sys/clay/ file write service
::
::  Every file arrives as a mime and goes to Clay as a %mime cage, the
::  same way a Unix |commit does. Clay tube-converts to the mark named
::  by the path's last segment. The mime is wrapped with !> here, in
::  agent context, so the cage carries a real vase; grubs never build
::  cages, and a malformed payload is rejected at the poke boundary by
::  the clay-info mark instead of crashing inside Clay.
::
++  handle-clay-info
  |=  [here=rail:tarball wir=path dek=desk files=(list [path (unit mime)])]
  ^+  this
  ?:  (kernel-desk dek)  (clay-refuse here wir dek)
  =/  mis=(list [path miso:clay])
    %+  turn  files
    |=  [pax=path fil=(unit mime)]
    ^-  [path miso:clay]
    ?~  fil  [pax %del ~]
    [pax %ins %mime !>(u.fil)]
  =.  this  (emit-card [%pass /clay-info %arvo %c %info dek %& mis])
  (enqu-take here ~ ~ %pack wir ~)
::  /sys/eyre/ HTTP server service
::
++  eyre-response-cards
  |=  [eyre-id=@ta upd=eyre-update:nexus]
  ^-  (list card)
  ?-    -.upd
      %header
    [%give %fact ~[/http-response/[eyre-id]] http-response-header+!>(response-header.upd)]~
      %data
    [%give %fact ~[/http-response/[eyre-id]] http-response-data+!>(data.upd)]~
      %kick
    [%give %kick ~[/http-response/[eyre-id]] ~]~
      %simple
    (give-simple-payload:app:server eyre-id simple-payload.upd)
  ==
::
::  +drop-bindings: forget eyre bindings. Open connections on them are
::  kicked, and the server-state grub is written once.
::
++  drop-bindings
  |=  gone=(list binding:eyre)
  ^+  this
  ?:  =(~ gone)  this
  =/  set-gone=(set binding:eyre)  (sy gone)
  =/  orphans=(list @ta)
    %+  murn  ~(tap by conns)
    |=  [eid=@ta =binding:eyre]
    ?.  (~(has in set-gone) binding)  ~
    `eid
  =.  this
    %-  emit-cards
    %+  turn  orphans
    |=  eid=@ta
    ^-  card
    [%give %kick ~[/http-response/[eid]] ~]
  =.  conns
    %-  ~(gas by *(map @ta binding:eyre))
    %+  skip  ~(tap by conns)
    |=  [eid=@ta =binding:eyre]
    (~(has in set-gone) binding)
  =/  st=server-state:nexus  get-server-state
  =.  bindings.st
    %-  ~(gas by *(map binding:eyre rail:tarball))
    %+  skip  ~(tap by bindings.st)
    |=  [=binding:eyre *]
    (~(has in set-gone) binding)
  =.  deep.st  (~(dif in deep.st) set-gone)
  (save-server-state st)
::  +root-handler: the grub that answers eyre's / after %bind-root: the
::  shell's router, which sends / to the launcher
::
++  root-handler  `rail:tarball`[/apps/shell/ui %'http.sig']
::  +bind-root: bind / to +root-handler. eyre replaces a binding at the
::  same path, so this takes / from %docket; +sync-eyre takes it again
::  on every load, since server-state holds it from here on
::
++  bind-root
  ^+  this
  ?.  ?=(^ (peek-grub-now root-handler))
    ~|(%bind-root-no-shell !!)
  =/  st=server-state:nexus  get-server-state
  =.  bindings.st  (~(put by bindings.st) [~ /] root-handler)
  =.  deep.st  (~(del in deep.st) [~ /])
  =.  this  (save-server-state st)
  (emit-card [%pass /eyre-bind %arvo %e %connect [~ /] dap.bowl])
::  +free-root: forget /, and hand it to %docket as eyre had it before
::  +bind-root. with no %docket running, / is left unbound
::
++  free-root
  ^+  this
  =.  this  (drop-bindings ~[[~ /]])
  ?:  .^(? %gu /(scot %p our.bowl)/docket/(scot %da now.bowl)/$)
    (emit-card [%pass /eyre-bind %arvo %e %connect [~ /] %docket])
  (emit-card [%pass /eyre-bind %arvo %e %disconnect [~ /]])
::  +drop-bindings-of: forget every eyre binding whose handler is a culled
::  grub: a request to its route would be poked at nothing and never
::  answered. Lane %| names a subtree, %& one file.
::
++  drop-bindings-of
  |=  dest=lane:tarball
  ^+  this
  =/  gone=(list binding:eyre)
    %+  murn  ~(tap by bindings:get-server-state)
    |=  [=binding:eyre handler=rail:tarball]
    ^-  (unit binding:eyre)
    ?-  -.dest
      %&  ?:(=(p.dest handler) `binding ~)
      %|  ?:(=(p.dest (scag (lent p.dest) path.handler)) `binding ~)
    ==
  (drop-bindings gone)
::
::  +drop-pages-of: clear every page a culled grub put in eyre's cache,
::  so eyre falls through to its bindings again. Lane %| names a
::  subtree, %& one file.
::
++  drop-pages-of
  |=  dest=lane:tarball
  ^+  this
  =/  pages=eyre-pages:nexus  get-eyre-pages
  =/  gone=(list @t)
    %+  murn  ~(tap by pages)
    |=  [url=@t owner=rail:tarball *]
    ^-  (unit @t)
    ?-  -.dest
      %&  ?:(=(p.dest owner) `url ~)
      %|  ?:(=(p.dest (scag (lent p.dest) path.owner)) `url ~)
    ==
  ?:  =(~ gone)  this
  =.  this
    %-  save-eyre-pages
    %+  roll  gone
    |=  [url=@t acc=_pages]
    (~(del by acc) url)
  %-  emit-cards
  %+  turn  gone
  |=  url=@t
  ^-  card
  [%pass /eyre-cache %arvo %e %set-response url ~]
::  +refuse-page: why .sender may not cache a page at .url, or ~ if it
::  may. .have is the ledger's entry for .url.
::
++  refuse-page
  |=  [sender=rail:tarball url=@t have=(unit [owner=rail:tarball hash=@uv])]
  ^-  (unit tang)
  =/  pax=(unit path)  (page-path:nexus url)
  ?~  pax
    `~[leaf+"set-response: {(trip url)} is not a path eyre can cache"]
  ::  eyre serves its own pages under these
  ?:  ?=([?(%'~' %'~_~' %'_~_') *] u.pax)
    `~[leaf+"set-response: eyre reserves {(trip url)}"]
  ?:  ?&(?=(^ have) !=(sender owner.u.have))
    =*  own  owner.u.have
    `~[leaf+"set-response: {(spud (snoc path.own name.own))} owns {(trip url)}"]
  ::  a live entry we have no record of was cached by another agent
  =/  cache=(map @t [aeon=@ud val=(unit cache-entry:eyre)])
    .^  (map @t [aeon=@ud val=(unit cache-entry:eyre)])
        %e  /(scot %p our.bowl)/cache/(scot %da now.bowl)
    ==
  ?:  ?&  ?=(~ have)
          ?=([~ [* ^]] (~(get by cache) url))
      ==
    `~[leaf+"set-response: another agent has cached {(trip url)}"]
  ::  the cache answers before bindings do, so a page must not cover
  ::  anyone else's binding. a binding at / claims only /, or every
  ::  page would fall under landscape's. a grubbery binding is the
  ::  sender's own when its handler sits in the sender's directory, or
  ::  above the sender in a binding that opened its subtree.
  =/  st=server-state:nexus  get-server-state
  =/  bound=(list [=binding:eyre =duct =action:eyre])
    .^  (list [=binding:eyre =duct =action:eyre])
        %e  /(scot %p our.bowl)/bindings/(scot %da now.bowl)
    ==
  |-  ^-  (unit tang)
  ?~  bound  ~
  =*  bin  binding.i.bound
  ?.  ?:  =(~ path.bin)  =(~ u.pax)
      =(path.bin (scag (lent path.bin) u.pax))
    $(bound t.bound)
  =/  handler=(unit rail:tarball)  (~(get by bindings.st) bin)
  ?:  ?&  =([%app dap.bowl] action.i.bound)
          ?=(^ handler)
          %:  may-cover:nexus
            sender  u.pax  path.bin  u.handler
            (~(has in deep.st) bin)
          ==
      ==
    $(bound t.bound)
  `~[leaf+"set-response: {(trip url)} falls under the binding {(spud path.bin)}"]
::  +put-deep: record whether .binding opened its subtree. a rebind
::  says it again, so a binding that drops .deep closes the subtree.
::
++  put-deep
  |=  [deep=(set binding:eyre) =binding:eyre on=?]
  ^-  (set binding:eyre)
  ?:  on  (~(put in deep) binding)
  (~(del in deep) binding)
::  +handle-eyre-action: run an eyre action for .sender. a tang says
::  why it was refused, and goes back to the sender as a nack.
::
++  handle-eyre-action
  |=  [sender=rail:tarball =wire vaz=vase]
  ^-  [(unit tang) _this]
  =/  act=eyre-action:nexus  !<(eyre-action:nexus vaz)
  ::  a route belongs to the grub that bound it. Anyone who may poke
  ::  /sys/eyre could otherwise take over another app's route, unbind
  ::  it, or answer its requests. A handler owns the grubs under its
  ::  own directory too: its per-request grubs live there and send.
  =/  owns
    |=  handler=rail:tarball
    =(path.handler (prefix:tarball path.handler path.sender))
  ::  a binding held by a handler that no longer exists may be taken
  ::  over, so an app that moved or was deleted cannot pin its route
  =/  may-bind
    |=  =binding:eyre
    =/  cur=(unit rail:tarball)  (~(get by bindings:get-server-state) binding)
    ?|  ?=(~ cur)
        =(sender u.cur)
        ?=(~ (peek-grub-now u.cur))
    ==
  ::  the server-state grub is read per branch, not up front. %send
  ::  fires on every header, body chunk and kick, and it needs the
  ::  grub only to find the handler of a bound connection.
  ?:  ?=(%set-response -.act)
    =/  pages=eyre-pages:nexus  get-eyre-pages
    =/  have=(unit [owner=rail:tarball hash=@uv])  (~(get by pages) url.act)
    =/  hash=@uv  (sham entry.act)
    ::  unchanged, as when an agent reload restarts every fiber
    ?:  ?&  ?=(^ have)
            =(sender owner.u.have)
            =(hash hash.u.have)
        ==
      [~ this]
    =/  err=(unit tang)  (refuse-page sender url.act have)
    ?^  err  [err this]
    ::  nothing to clear
    ?:  &(?=(~ have) ?=(~ entry.act))  [~ this]
    =.  this
      %-  save-eyre-pages
      ?~  entry.act  (~(del by pages) url.act)
      (~(put by pages) url.act [sender hash])
    :-  ~
    (emit-card [%pass /eyre-cache %arvo %e %set-response url.act entry.act])
  :-  ~
  ?-    -.act
      %bind
    ::  NB: avoid dots in binding paths. Eyre parses a dotted final
    ::  segment of a request URL as a file extension and matches
    ::  bindings against the STRIPPED path, so a binding ending in
    ::  a dotted segment never matches a slash-less URL (it falls
    ::  through to docket's catch-all). Bind dot-free paths.
    ::  the handler is the sender: +bind-http names its own rail
    ?.  &(=(sender handler.act) (may-bind binding.act))
      ~&  >>  [%eyre-bind-refused sender path.binding.act]
      this
    =/  st=server-state:nexus  get-server-state
    =.  bindings.st  (~(put by bindings.st) binding.act handler.act)
    =.  deep.st  (put-deep deep.st binding.act deep.act)
    =.  this  (save-server-state st)
    (emit-card [%pass /eyre-bind %arvo %e %connect binding.act dap.bowl])
  ::
      %bind-self
    ::  bind requests to the SENDER — the kernel already knows who poked,
    ::  so the caller needn't walk to root (get-here-abs) to self-report a
    ::  handler rail. This is the common case: a nexus serving its own UI.
    ?.  (may-bind binding.act)
      ~&  >>  [%eyre-bind-refused sender path.binding.act]
      this
    =/  st=server-state:nexus  get-server-state
    =.  bindings.st  (~(put by bindings.st) binding.act sender)
    =.  deep.st  (put-deep deep.st binding.act deep.act)
    =.  this  (save-server-state st)
    (emit-card [%pass /eyre-bind %arvo %e %connect binding.act dap.bowl])
  ::
      %unbind
    ::  the refusal is the fix; the sweep below it is +drop-bindings now
    =/  cur=(unit rail:tarball)
      (~(get by bindings:get-server-state) binding.act)
    ?:  &(?=(^ cur) !(owns u.cur))
      ~&  >>  [%eyre-unbind-refused sender path.binding.act]
      this
    (drop-bindings ~[binding.act])
  ::
      %send
    ::  only the handler of a bound connection answers it. A /grubbery/api
    ::  request is no bound connection: its own request grub answers. A
    ::  send on no connection at all is quietly dropped: a cancel can
    ::  land before a request fiber's last send, and Eyre has no one to
    ::  give it to anyway.
    =/  bid=(unit binding:eyre)  (~(get by conns) eyre-id.act)
    ?~  bid
      ?.  =(sender [/sys/eyre/requests eyre-id.act])
        ~?  >>  dbg  [%eyre-send-no-conn sender eyre-id.act]
        this
      (emit-cards (eyre-response-cards eyre-id.act eyre-update.act))
    =/  hand=(unit rail:tarball)  (~(get by bindings:get-server-state) u.bid)
    ?.  &(?=(^ hand) (owns u.hand))
      ~&  >>  [%eyre-send-refused sender eyre-id.act]
      this
    =/  crds=(list card)
      (eyre-response-cards eyre-id.act eyre-update.act)
    ::  %kick and %simple end the connection, so forget it. %header and
    ::  %data leave it open. either way this is agent state only, and a
    ::  del on an absent eyre-id is a no-op.
    =?  conns  ?=(?(%kick %simple) -.eyre-update.act)
      (~(del by conns) eyre-id.act)
    (emit-cards crds)
  ==
::  /sys/gall/ agent poke service
::
++  handle-gall-poke
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  [=dock =page]  !<([dock page] vaz)
  ::  Remote pokes: wrap noun as-is, remote gall validates on arrival
  ::  Local pokes: clam through code nexus marc
  =/  =vase
    ?.  =(our.bowl p.dock)
      !>(`*`q.page)
    ::  Split mark on hyphens (like Clay +segments) to find matching file
    =/  dek=desk
      .^(desk %gd /(scot %p p.dock)/[q.dock]/(scot %da now.bowl)/$)
    =/  segs=(list path)  (segments:clay p.page)
    =/  marc-res=(unit built:nexus)
      |-
      ?~  segs  ~
      =/  seg=path  i.segs
      =/  dir=path  (snip seg)
      =/  nam=@ta   (rear seg)
      ::  Try /mar/clay/[desk]/ then /mar/clay/base/, each resolved
      ::  from the sender's position like any other mark: its app's
      ::  own /code first, root /code last. So an app can ship the
      ::  typed marc for an agent it pokes.
      =/  res=(unit built:nexus)
        (get-built path.sender %mar [(weld /clay/[dek] dir) nam])
      ?^  res  res
      =/  res=(unit built:nexus)
        (get-built path.sender %mar [(weld /clay/base dir) nam])
      ?^  res  res
      $(segs t.segs)
    =/  =marc:tarball
      ?~  marc-res
        ~|([%marc-not-found p.page dek] !!)
      ?.  ?=(%vase -.u.marc-res)
        ~|([%marc-failed p.page dek] !!)
      !<(marc:tarball vase.u.marc-res)
    (vale:marc q.page)
  ::  Encode sender in wire: /gall-poke/{path-len}/{path...}/{name}/{wire...}
  =/  gall-wire=path
    :-  %gall-poke
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender wire])
  (emit-card [%pass gall-wire %agent dock %poke p.page vase])
::
++  take-gall-poke
  |=  [segs=wire =sign:agent:gall]
  ^+  this
  ::  Decode wire: {path-len}/{path...}/{name}/{wire...}
  ?>  ?=(^ segs)
  =/  path-len=@ud  (slav %ud i.segs)
  =/  from-path=path  (scag path-len t.segs)
  =/  rest=wire  (slag path-len t.segs)
  ?>  ?=(^ rest)
  =/  sender=rail:tarball  [from-path i.rest]
  =/  orig-wire=wire  t.rest
  ?>  ?=(%poke-ack -.sign)
  ::  Step 3: tell the requester what happened by POKING it back — a
  ::  poke-ack-marked [wire (unit tang)], keyed to the requester's own wire
  ::  so it correlates its own ack (NOT a %pack — that was already given for
  ::  the request poke to /sys/gall itself).
  =/  =from:fiber:nexus  (relativize-from:nexus sender [/sys/gall %'main.sig'])
  (enqu-take sender ~ ~ %poke from [[/ %poke-ack] [orig-wire p.sign]])
::  take-grub-poke-nack: a remote ship's gate refused a %poke load we
::  forwarded (never reached its grub). Decode the sender from the
::  wire — the same encoding as +take-gall-poke — and report the nack
::  as a %pack, exactly as a consumption nack would arrive.
::
++  take-grub-poke-nack
  |=  [segs=wire err=tang]
  ^+  this
  ?>  ?=([%grub-poke ^] segs)
  =/  path-len=@ud  (slav %ud i.t.segs)
  =/  from-path=path  (scag path-len t.t.segs)
  =/  rest=wire  (slag path-len t.t.segs)
  ?>  ?=(^ rest)
  =/  sender=rail:tarball  [from-path i.rest]
  =/  orig-wire=wire  t.rest
  (enqu-take sender ~ ~ %pack orig-wire `err)
::  /sys/iris/ HTTP client service
::
++  handle-iris-request
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  =request:http  !<(request:http vaz)
  =/  iris-rail=rail:tarball  [/sys/iris %'main.iris-state']
  ::  Build iris wire: /iris/request/{path-len}/{path...}/{name}/{wire...}
  =/  iris-wire=path
    :-  %iris
    :-  %request
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender wire])
  ::  Update state
  =/  old=(unit sang:tarball)  (peek-grub-now iris-rail)
  =/  st=iris-state:nexus
    ?~  old  [%0 ~]
    !<(iris-state:nexus (need-vase:tarball u.old))
  =.  requests.st  (~(put by requests.st) iris-wire [sender url.request])
  =.  this  (save-file iris-rail [[/ %iris-state] st])
  (emit-card [%pass iris-wire %arvo %i %request request *outbound-config:iris])
::
++  handle-iris-response
  |=  [segs=wire =client-response:iris]
  ^+  this
  ::  Decode wire: {path-len}/{path...}/{name}/{wire...}
  ?>  ?=(^ segs)
  =/  path-len=@ud  (slav %ud i.segs)
  =/  from-path=path  (scag path-len t.segs)
  =/  rest=wire  (slag path-len t.segs)
  ?>  ?=(^ rest)
  =/  from-name=@ta  i.rest
  =/  req-wire=wire  t.rest
  =/  sender=rail:tarball  [from-path from-name]
  ::  Remove from state
  =/  iris-rail=rail:tarball  [/sys/iris %'main.iris-state']
  =/  iris-wire=path  [%iris %request segs]
  =/  old=(unit sang:tarball)  (peek-grub-now iris-rail)
  =/  st=iris-state:nexus
    ?~  old  [%0 ~]
    !<(iris-state:nexus (need-vase:tarball u.old))
  =.  requests.st  (~(del by requests.st) iris-wire)
  =.  this  (save-file iris-rail [[/ %iris-state] st])
  ::  Poke sender back with http-response
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender iris-rail)
  (enqu-take sender ~ ~ %poke rel [[/ %http-response] client-response])
::  /sys/iris/ws.ws-state websocket client service (groundwire vere, UIP-125).
::  Design and lessons: .grubbery/docs/sys-ws.md.
::
::  The fiber-facing contract, all at that rail:
::    [/ %ws-connect] [key url]    → [/ %ws-open] wid | [/ %ws-fail] tang
::                                 key = a wire the fiber chooses; one
::                                 socket per [owner key], a connect on
::                                 a key it already holds closes that
::                                 socket first (behn's same-key rule)
::    [/ %ws-send] [wid text]      one text frame out
::    [/ %ws-close] wid            → [/ %ws-closed] wid
::    inbound frames               → [/ %ws-frame] [wid ws-message]
::    socket gone                  → [/ %ws-closed] wid
::  Nothing in it names the vane; only the arms below know arvo.
::
::  How the runtime side works (groundwire iris):
::    connect  %websocket-connect task, passed on a wire that encodes
::             the sender rail; the row parks in `pending` under it.
::    accept   iris gives %websocket-response %accept on that wire AND
::             THEN subscribes to us on /websocket-client/<wid> to pull
::             outbound frames. The subscription is the promotion point
::             (on-watch → handle-ws-watch): promoting on the sign let
::             the owner send before anyone was subscribed and gall
::             dropped the fact. The wid's url comes from iris's own
::             table (%ix scry /ws/<app>/id/<wid>) to find the row.
::    frames   eyre pokes us %websocket-client-message [wid msg]; the
::             row's owner is poked [/ %ws-frame].
::    send     a %fact [%message msg] on /websocket-client/<wid>.
::    close    a %fact %disconnect there; the row is dropped and the
::             owner told at once, not when iris leaves — after a
::             runtime restart iris never will.
::    gone     iris leaving the path (on-leave), or %reject/%disconnect
::             on the connect wire before accept → row dropped, owner
::             told [/ %ws-fail] or [/ %ws-closed].
::
::  Respins and restarts: a respun fiber connects again on its key and
::  the service closes what that key held — the fiber carries no state
::  and reads no table. Sockets die with the runtime and no sign says
::  so; a row for a dead socket lingers until its key is reused or its
::  owner closes it, and when the runtime reuses its wid the watch
::  evicts it (owner told [/ %ws-closed]). An accept with no pending
::  row (its connect was replaced, or its fiber died) is closed on the
::  spot. Types are grubbery's own (ws-message/ws-event in lib/nexus)
::  and the connect card is built from a vase, so the desk builds on a
::  stock runtime and connects there fail with a tang instead.
::
++  ws-rail  ^-  rail:tarball  [/sys/iris %'ws.ws-state']
++  ws-st
  ^-  ws-state:nexus
  =/  old=(unit sang:tarball)  (peek-grub-now ws-rail)
  ?~  old  *ws-state:nexus
  ::  a table written by an older shape is only stale rows: start fresh
  (fall (mole |.(!<(ws-state:nexus (need-vase:tarball u.old)))) *ws-state:nexus)
++  save-ws  |=(st=ws-state:nexus (save-file ws-rail [[/ %ws-state] st]))
++  ws-tell
  |=  [owner=rail:tarball =blot:tarball =noun]
  ^+  this
  =/  rel=from:fiber:nexus  (relativize-from:nexus owner ws-rail)
  (enqu-take owner ~ ~ %poke rel [blot noun])
::
++  handle-ws-connect
  |=  [sender=rail:tarball =wire key=path url=@t]
  ^+  this
  ::  /ws/connect/{path-len}/{path...}/{name}/{key...}/{nonce}: the
  ::  sender and its key (the socket's identity), plus a nonce so this
  ::  connect's signs are its own — the socket being replaced under
  ::  the same key still has %disconnect in flight on ITS wire, and
  ::  must not be read as this handshake failing
  =/  ws-wire=path
    :-  %ws
    :-  %connect
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender (snoc key (scot %uv (end 6 eny.bowl)))])
  ::  the task is built from a vase, not written as a card: on a stock
  ::  lull %websocket-connect is not an iris task and the nest fails at
  ::  runtime rather than the desk failing to build. That failure is the
  ::  answer: the runtime has no websockets.
  =/  try=(each card tang)
    %-  mule
    |.  !<(card !>([%pass ws-wire %arvo %i %websocket-connect dap.bowl url]))
  ?:  ?=(%| -.try)
    (ws-tell sender [/ %ws-fail] `tang`~[leaf+"runtime has no websocket support"])
  ::  same-key replace, as behn does for timers: whatever this owner
  ::  already has under this key goes. An open socket is closed and its
  ::  owner told; a pending handshake is forgotten (when it accepts, no
  ::  row matches and handle-ws-watch closes it as an orphan).
  =/  st=ws-state:nexus  ws-st
  =/  olds=(list @ud)
    %+  murn  ~(tap by open.st)
    |=([wid=@ud r=ws-row:nexus] ?:(&(=(owner.r sender) =(key.r key)) `wid ~))
  =.  this
    |-
    ?~  olds  this
    =.  this  (handle-ws-close i.olds)
    $(olds t.olds)
  =/  st=ws-state:nexus  ws-st
  ::  a pending handshake under this key is forgotten too (its accept,
  ::  if it comes, is an orphan and gets closed)
  =.  pending.st
    %-  ~(gas by *(map path ws-row:nexus))
    %+  skip  ~(tap by pending.st)
    |=([* r=ws-row:nexus] &(=(owner.r sender) =(key.r key)))
  =.  pending.st  (~(put by pending.st) ws-wire [sender key url])
  =.  this  (save-ws st)
  (emit-card p.try)
::
++  handle-ws-sign
  |=  [segs=wire event=ws-event:nexus wid=@ud]
  ^+  this
  =/  ws-wire=path  [%ws %connect segs]
  =/  st=ws-state:nexus  ws-st
  =/  row=(unit ws-row:nexus)  (~(get by pending.st) ws-wire)
  ?-  -.event
      ::  the handshake succeeded, but iris has not yet subscribed for
      ::  our outbound frames (that watch follows this sign): promoting
      ::  here would let the owner send into nothing. handle-ws-watch
      ::  promotes; the row stays pending until then.
      %accept  this
  ::
      %reject
    ?~  row  this
    =.  pending.st  (~(del by pending.st) ws-wire)
    =.  this  (save-ws st)
    (ws-tell owner.u.row [/ %ws-fail] `tang`~[leaf+"websocket rejected: {(trip url.u.row)}"])
  ::
      %disconnect
    ::  before %accept: a failed connect. after: iris also leaves the
    ::  /websocket-client path, which is where we drop the open row
    ?~  row  this
    =.  pending.st  (~(del by pending.st) ws-wire)
    =.  this  (save-ws st)
    (ws-tell owner.u.row [/ %ws-fail] `tang`~[leaf+"websocket dropped during connect: {(trip url.u.row)}"])
  ::
      %message  this
  ==
::
::  +handle-ws-watch: iris opened /websocket-client/<wid>: the socket is
::  live. Its url (scried from iris) picks the pending row to promote.
++  handle-ws-watch
  |=  wid=@ud
  ^+  this
  =/  st=ws-state:nexus  ws-st
  ::  a row already open on this wid is a socket that died with a
  ::  previous runtime (wids restart from 0): tell its owner, take over
  =.  this
    ?~  old=(~(get by open.st) wid)  this
    (ws-tell owner.u.old [/ %ws-closed] wid)
  =.  open.st  (~(del by open.st) wid)
  =/  sock=(unit [wid=@ud url=@t status=?(%accepted %pending)])
    .^  (unit [wid=@ud url=@t status=?(%accepted %pending)])
        %ix
        /(scot %p our.bowl)//(scot %da now.bowl)/ws/[dap.bowl]/id/(scot %ud wid)
    ==
  ?~  sock
    ~&  >>>  [%ws-watch-unknown-wid wid]
    this
  =/  rows=(list [=wire r=ws-row:nexus])  ~(tap by pending.st)
  =/  hit=(unit [=wire r=ws-row:nexus])
    |-  ^-  (unit [=wire r=ws-row:nexus])
    ?~  rows  ~
    ?:  =(url.u.sock url.r.i.rows)  `i.rows
    $(rows t.rows)
  ?~  hit
    ::  an orphan: its connect was replaced (same key again) or its
    ::  fiber is gone. Nobody will ever read it, so close it now rather
    ::  than let it stream into nothing.
    ~&  >>>  [%ws-watch-orphan-closed wid url.u.sock]
    (emit-card [%give %fact ~[/websocket-client/(scot %ud wid)] %disconnect !>(~)])
  =.  pending.st  (~(del by pending.st) wire.u.hit)
  =.  open.st  (~(put by open.st) wid r.u.hit)
  =.  this  (save-ws st)
  (ws-tell owner.r.u.hit [/ %ws-open] wid)
::
++  handle-ws-frame
  |=  [wid=@ud msg=ws-message:nexus]
  ^+  this
  =/  st=ws-state:nexus  ws-st
  =/  row=(unit ws-row:nexus)  (~(get by open.st) wid)
  ?~  row
    ~&  >>>  [%ws-frame-unknown-wid wid]
    this
  (ws-tell owner.u.row [/ %ws-frame] [wid msg])
::
++  handle-ws-send
  |=  [wid=@ud text=@t]
  ^+  this
  =/  msg=ws-message:nexus  [1 `(as-octs:mimes:html text)]
  (emit-card [%give %fact ~[/websocket-client/(scot %ud wid)] %message !>(msg)])
::
++  handle-ws-close
  |=  wid=@ud
  ^+  this
  =.  this  (emit-card [%give %fact ~[/websocket-client/(scot %ud wid)] %disconnect !>(~)])
  ::  drop the row now: if the socket is already dead (runtime restart)
  ::  iris never leaves the path and handle-ws-gone never runs
  (handle-ws-gone wid)
::
::  +ws-owns: did .who open socket .wid? The connect side records the
::  opener on each row.
::
++  ws-owns
  |=  [who=rail:tarball wid=@ud]
  ^-  ?
  =/  st=ws-state:nexus  ws-st
  =/  row=(unit ws-row:nexus)  (~(get by open.st) wid)
  ?~(row | =(who owner.u.row))
::
++  handle-ws-gone
  |=  wid=@ud
  ^+  this
  =/  st=ws-state:nexus  ws-st
  =/  row=(unit ws-row:nexus)  (~(get by open.st) wid)
  ?~  row  this
  =.  open.st  (~(del by open.st) wid)
  =.  this  (save-ws st)
  (ws-tell owner.u.row [/ %ws-closed] wid)
::  /sys/scry/ typed scry service
::
::
::  The caller names the scry. A scry that fails takes the kernel's whole
::  event down: +mule hands a scry through to the event's own, so no mole
::  and no fiber trap catches it, and the caller is left waiting for good.
::  Clay answers whether a file exists, and gall whether an agent runs,
::  without ever failing, so a miss there is caught first and goes back as
::  a failed pack, the same
::  take a refused poke gives. A scry of another vane, or of a path a
::  running agent does not answer, still fails the event; only scoping
::  what a caller may scry closes that.
::
++  handle-typed-scry
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  [mark=@tas pat=path]  !<([@tas path] vaz)
  =/  scry-rail=rail:tarball  [/sys/scry %'main.sig']
  =/  fail
    |=  why=tape
    (enqu-take sender ~ ~ %pack wire `~[leaf+"{why}: {(spud pat)}"])
  ?.  ?=([@ @ *] pat)  (fail "scry needs a care and a desk")
  =/  at=path  [(scot %p our.bowl) i.t.pat (scot %da now.bowl) t.t.pat]
  =/  vane=@t  (end 3 i.pat)
  ::  %cu answers whether a FILE exists, so it guards the file read (%cx)
  ::  and nothing else: it is false for every directory. A tree read (%ct)
  ::  needs no guard, clay lists a missing directory or desk as ~; a %cy
  ::  or %cs of a directory has no file and goes through as asked
  ?:  &(=(%cx i.pat) !.^(? %cu at))
    (fail "no such file")
  ?:  &(=('g' vane) !=(%gu i.pat) !.^(? %gu /(scot %p our.bowl)/[i.t.pat]/(scot %da now.bowl)/$))
    (fail "no such agent")
  ::  a build (%ca) fails whenever the source does not compile, and no
  ::  scry says so first. Clay answers a %warp of one with ~ instead of
  ::  crashing, so it is asked that way, and +take-clay-build replies.
  ::  Wire is /clay-build/{mark}/{path-len}/{path...}/{name}/{wire...}
  ?:  =(%ca i.pat)
    =/  build-wire=path
      :^  %clay-build  mark  (scot %ud (lent path.sender))
      (weld path.sender [name.sender wire])
    %-  emit-card
    :*  %pass  build-wire  %arvo  %c  %warp  our.bowl  i.t.pat
        ~  %sing  %a  da+now.bowl  t.t.pat
    ==
  =/  res=*  .^(* i.pat at)
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender scry-rail)
  =.  this  (enqu-take sender ~ ~ %poke rel [[/ mark] res])
  (enqu-take sender ~ ~ %pack wire ~)
::  +take-clay-build: clay's answer to a %ca typed scry. ~ is a file that
::  does not compile or is not there, and goes back as a failed pack.
::
++  take-clay-build
  |=  [segs=wire =riot:clay]
  ^+  this
  ::  Decode wire: {mark}/{path-len}/{path...}/{name}/{wire...}
  ?>  ?=([@ @ *] segs)
  =/  path-len=@ud  (slav %ud i.t.segs)
  =/  rest=wire  (slag path-len t.t.segs)
  ?>  ?=(^ rest)
  =/  sender=rail:tarball  [(scag path-len t.t.segs) i.rest]
  ?~  riot
    (enqu-take sender ~ ~ %pack t.rest `~[leaf+"clay could not build the file"])
  =/  rel=from:fiber:nexus
    (relativize-from:nexus sender [/sys/scry %'main.sig'])
  =.  this  (enqu-take sender ~ ~ %poke rel [[/ i.segs] q.q.r.u.riot])
  (enqu-take sender ~ ~ %pack t.rest ~)
::  /sys/scry remote-scry farm service, write side. Semantics ported
::  from nisfeb's PR #41 (the dart-shaped original); delivery moved to
::  service pokes so weirs gate it with no special cases and no state
::  migration. Malformed payloads slog and drop rather than crash: the
::  service is reachable by any fiber whose weir grants /sys.
::
::  scry-state: outstanding-keen bookkeeping, in the service's state
::  grub (the iris-state pattern — a grub, so no agent-state
::  migration). Entries are added on keen, removed on answer or yawn;
::  an entry orphaned by a crash is harmless (a %yawn on a dead wire
::  is a no-op).
::
++  scry-state-rail  `rail:tarball`[/sys/scry %'main.scry-state']
::  Always answers the CURRENT shape. A pier carrying the %0 grub keeps
::  its keens and starts with an empty farm ledger, which is the honest
::  state: we do not know what it bound before the ledger existed, and
::  +farm-top treats not-known as not-bound (leak, never crash).
::
++  get-scry-state
  ^-  scry-state-1:nexus
  =/  old=(unit sang:tarball)  (peek-grub-now scry-state-rail)
  ?~  old  [%1 ~ ~]
  =/  st=(unit scry-state:nexus)
    (mole |.(!<(scry-state:nexus (need-vase:tarball u.old))))
  ?~  st  [%1 ~ ~]
  ?-  -.u.st
    %1  u.st
    %0  [%1 keens.u.st ~]
  ==
++  save-scry-state
  |=  st=scry-state-1:nexus
  ^+  this
  (save-file scry-state-rail [[/ %scry-state] st])
::  +handle-scry-grow: publish a page at spur, typed as $page.
::
++  handle-scry-grow
  |=  vaz=vase
  ^+  this
  =/  req=(unit [pax=path pag=page])  (mole |.(!<([path page] vaz)))
  ?~  req  ~&(>>> %scry-grow-malformed this)
  ::  record the case this grow lands on, so +farm-top never has to ask
  ::  the namespace. gall's +grow takes key+1, so the new top is one
  ::  above whatever is there now (0 when nothing is).
  =/  st=scry-state-1:nexus  get-scry-state
  =/  nxt=@ud  +((fall (~(get by farm.st) pax.u.req) 0))
  =.  farm.st  (~(put by farm.st) pax.u.req nxt)
  =.  this  (save-scry-state st)
  (emit-card [%pass /scry-grow %grow pax.u.req pag.u.req])
::
++  handle-scry-tomb
  |=  vaz=vase
  ^+  this
  =/  req=(unit [case=@ud pax=path])  (mole |.(!<([@ud path] vaz)))
  ?~  req  ~&(>>> %scry-tomb-malformed this)
  (emit-card [%pass /scry-tomb %tomb ud+case.u.req pax.u.req])
::  +handle-scry-cull: retract every case bound at spur. Only the
::  spur's current top case clears it (gall's +ap-cull range-checks
::  and no-ops outside the bound keys), so resolve that top here. A
::  spur with nothing bound emits no card and still packs.
::
++  handle-scry-cull
  |=  vaz=vase
  ^+  this
  =/  req=(unit path)  (mole |.(!<(path vaz)))
  ?~  req  ~&(>>> %scry-cull-malformed this)
  =/  top=(unit @ud)  (farm-top u.req)
  ::  nothing we know of is bound there: no card, and no crash. This is
  ::  the re-cull an app used to have to prevent by bookkeeping.
  ?~  top  this
  =/  st=scry-state-1:nexus  get-scry-state
  =.  farm.st  (~(del by farm.st) u.req)
  =.  this  (save-scry-state st)
  (emit-card [%pass /scry-cull %cull ud+u.top u.req])
::  +farm-top: the highest case currently bound at spur in our own
::  farm, ~ when nothing is published there. Ported from PR #41, and
::  no longer a scry.
::
::  It used to be a %gt/%gw pair, and the PR's own caveat said why that
::  can never be safe: gall keeps an emptied plot after a full cull, so
::  %gt still lists a spur %gw would crash on. %gw is a PARTIAL read -
::  it answers [~ ~] for a spur it does not hold, +mink turns that into
::  a crash, and a failing .^ cannot be softened from inside the event
::  (+mute hands the scry back out to the real namespace, so the crash
::  lands outside the simulation). The caveat's advice was that callers
::  "gate re-culls on their own records".
::
::  That advice is the bug. A caller keeping a parallel count of what it
::  has grown is a second record of one truth, with no way to compare
::  the two and no recovery when they diverge - and one divergence makes
::  every later cull crash an event, with a stack trace containing no
::  caller code at all. Observed in lattice, which kept exactly such a
::  counter: every publish answered 500 and its own repair route died on
::  the same read.
::
::  So the record lives here instead, in scry-state's `farm`. Every
::  %grow and %cull in the system is emitted by the two handlers above,
::  which means the ledger is complete by construction and no app needs
::  to keep one. It also subsumes what the old pending-card fold was
::  for: a multi-publish event (a folder move) saw its own earlier grows
::  only because the fold replayed this event's cards, and the ledger is
::  simply written before each card is emitted.
::
++  farm-top
  |=  pax=path
  ^-  (unit @ud)
  ::  A lookup, not a scry. See above for why.
  (~(get by farm:get-scry-state) pax)
::  +handle-scry-keen: read a path from a remote ship's farm. Nothing
::  is staged: the requester's return address (rail + wire) rides the
::  arvo keen wire, the iris idiom, so the %sage finds its way home
::  through +take-keen-sage with no state to clean up.
::
++  handle-scry-keen
  |=  [sender=rail:tarball vaz=vase]
  ^+  this
  =/  req=(unit [who=@p pax=path ret=path])
    (mole |.(!<([@p path path] vaz)))
  ?~  req  ~&(>>> %scry-keen-malformed this)
  =/  keen-wire=wire
    :-  %keen
    :-  (scot %p who.u.req)
    :-  (scot %ud (lent path.sender))
    (weld path.sender [name.sender ret.u.req])
  =/  st=scry-state-1:nexus  get-scry-state
  =.  keens.st  (~(put by keens.st) keen-wire [who.u.req pax.u.req sender])
  =.  this  (save-scry-state st)
  (emit-card [%pass keen-wire %keen %.n who.u.req pax.u.req])
::  +handle-scry-yawn: cancel the CALLER's outstanding keens at a spar,
::  precisely. ames %yawn cancels by duct, so the cancel must ride the
::  same wire the keen did — the service records every keen's wire in
::  scry-state (see +handle-scry-keen) and replays %yawn on each wire
::  the yawning grub holds at that spar. Other grubs' keens at the
::  same spar stay waiting: the longpoll pattern has many grubs waiting
::  on one name, and a by-spar %wham would cancel them all (PR #44's
::  interim fix). %wham remains only as the fallback when bookkeeping
::  has no record — better a broad cancel than a keen that
::  retransmits forever.
::
++  handle-scry-yawn
  |=  [sender=rail:tarball vaz=vase]
  ^+  this
  =/  req=(unit [who=@p pax=path])  (mole |.(!<([@p path] vaz)))
  ?~  req  ~&(>>> %scry-yawn-malformed this)
  =/  st=scry-state-1:nexus  get-scry-state
  =/  mine=(list [=wire * * *])
    %+  skim  ~(tap by keens.st)
    |=  [* rec=[=ship pax=path sender=rail:tarball]]
    &(=(ship.rec who.u.req) =(pax.rec pax.u.req) =(sender.rec sender))
  ?:  =(~ mine)
    (emit-card [%pass /scry-yawn %arvo %a %wham who.u.req pax.u.req])
  =.  keens.st
    (roll mine |=([[=wire * * *] acc=_keens.st] (~(del by acc) wire)))
  =.  this  (save-scry-state st)
  %+  roll  mine
  |=  [[=wire * * *] acc=_this]
  (emit-card:acc [%pass wire %arvo %a %yawn who.u.req pax.u.req])
::  +take-keen-sage: an ames %sage answered a keen we passed for a
::  fiber. Decode the return address from the wire, drop an answer
::  whose spar names a different ship than the wire asked for, and
::  poke the requesting grub back with the page typed as arvo's $page
::  under the %keen-response mark — hydrated through the normal mark
::  pipeline like any poke, extracted by the fiber with !<.
::  Wire tail is {ship}/{path-len}/{path...}/{name}/{ret-wire...}.
::
++  take-keen-sage
  |=  [segs=wire =ship pag=(unit page)]
  ^+  this
  ?>  ?=([@ @ *] segs)
  =/  who=@p  (slav %p i.segs)
  =/  path-len=@ud  (slav %ud i.t.segs)
  =/  from-path=path  (scag path-len t.t.segs)
  =/  rest=wire  (slag path-len t.t.segs)
  ?~  rest  this
  =/  sender=rail:tarball  [from-path i.rest]
  =/  ret=wire  t.rest
  ?.  =(who ship)  this
  =/  st=scry-state-1:nexus  get-scry-state
  =.  keens.st  (~(del by keens.st) `wire`[%keen segs])
  =.  this  (save-scry-state st)
  =/  scry-rail=rail:tarball  [/sys/scry %'main.sig']
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender scry-rail)
  (enqu-take sender ~ ~ %poke rel [[/ %keen-response] [ret pag]])
::
::  +handle-grub-req: what a grub may ask about itself.
::
::    The answer is poked back the way bowl's is. Nothing here is
::    filtered at the door: +walk-here already stops at the first
::    ancestor the asker may not peek, so a grub learns exactly as
::    much about where it stands as its own weir lets it read.
::
++  handle-grub-req
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  req=grub-req:nexus  !<(grub-req:nexus vaz)
  =/  grub-rail=rail:tarball  [/sys/grub %'main.sig']
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender grub-rail)
  ?-    -.req
      %here
    (enqu-take sender ~ ~ %poke rel [[/ %here] (walk-here sender)])
      %kept
    =/  targets=(set lane:tarball)  (rev-get sender)
    =/  =kept:nexus
      %-  ~(gas in *kept:nexus)
      %+  turn  ~(tap in targets)
      |=(target=lane:tarball (make-bend:tarball sender target))
    (enqu-take sender ~ ~ %poke rel [[/ %kept] kept])
  ==
::
++  handle-bowl-req
  |=  [sender=rail:tarball =wire vaz=vase]
  ^+  this
  =/  req=@tas  !<(@tas vaz)
  =/  bowl-rail=rail:tarball  [/sys %'bowl.sig']
  =/  rel=from:fiber:nexus  (relativize-from:nexus sender bowl-rail)
  ?+  req  this
    %our  (enqu-take sender ~ ~ %poke rel [[/ %ship] our.bowl])
      %now
    =.  last  last(now ?:((gte now.last now.bowl) (add now.last (div ~s1 1.000)) now.bowl))
    (enqu-take sender ~ ~ %poke rel [[/ %time] now.last])
      %eny
    =.  last  last(eny (shaz (cat 3 eny.bowl eny.last)))
    (enqu-take sender ~ ~ %poke rel [[/ %entropy] eny.last])
  ==
::  +usergroups-lane: a lane under /sys/ames/usergroups — a change to one
::  means some group's files changed; +notify-lanes recomputes the ship
::  weirs on it, whatever wrote (a dart, a fiber's replace, a reload).
::
++  usergroups-lane
  |=  l=lane:tarball
  ^-  ?
  ?=([%sys %ames %usergroups *] ?-(-.l %& path.p.l, %| p.l))
::
++  recompute-all-weirs
  ^+  this
  ::  Only ship directories carry weirs. /public's grant reaches every
  ::  ship through +compute-peer-weir-from, which unions it in.
  =/  ships-ball=ball:tarball  (peek-ball-now /sys/ames/ships)
  =/  kids=(list [@ta ball:tarball])  ~(tap by dir.ships-ball)
  |-
  ?~  kids  this
  =/  ship-name=@ta  -.i.kids
  =/  ship=(unit @p)  (slaw %p ship-name)
  ?~  ship  $(kids t.kids)
  ?:  =(u.ship our.bowl)  $(kids t.kids)
  =/  =weir:nexus  (compute-peer-weir u.ship)
  =.  this  (set-weir /sys/ames/ships/[ship-name] `weir)
  $(kids t.kids)
--
