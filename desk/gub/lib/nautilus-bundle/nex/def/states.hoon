::  states: whams whose condition you assert, and that forget
::
::  A wham is something you want to know the condition of -- a server, a
::  plant, a backup, a chore. You put it in one of three places and it
::  stays there until its rule comes round, at which point it goes back
::  to not-known. A list of not-knowns is the wham to go and look at.
::
::  One grub per wham, because one wham is one process: its fiber arms
::  a timer for the tick ahead of it, and when that rings it blanks the
::  wham, steps the index on and arms the next. Nothing polls and no
::  reader runs a rule -- the grub holds where the wham stands.
::
::    things/<id>  one tracked condition, and the timer it is waiting on
::    main.sig     the pokes that make, set, rerule and forget them
::    seeded.json  whether the household whams have been put in yet
::
::  Two http routes carry the page's traffic, both under the binding, so
::  the page addresses this app by relative path and knows nothing about
::  where the desk is installed:
::
::    GET   data  every wham as it stands, and the ship's clock
::    POST  do    one command, in the same shape main.sig takes
::
::  Both routes end in the same +apply as a poke does.
::
::  the record, and the operations over it
::
/<  st  /lib/def/states.hoon  ::  $wham, $rule, $health, +moment, +arm
::  the rules a wham can be tracked on.
::
::  Every kind in /lib/def/rules is imported here and named in +kinds, so a
::  rule is addressed by name and the gate is in hand at compile time.
::  Nothing resolves a kind out of the namespace at run time.
::
/<  rules        /lib/def/rules.hoon
/<  k-once       /lib/def/rules/once.hoon
/<  k-every      /lib/def/rules/every.hoon
/<  k-daily      /lib/def/rules/daily.hoon
/<  k-weekly     /lib/def/rules/weekly.hoon
/<  k-monthly    /lib/def/rules/monthly.hoon
/<  k-monthly-nth  /lib/def/rules/monthly-nth.hoon
/<  k-yearly     /lib/def/rules/yearly.hoon
/<  k-cron       /lib/def/rules/cron.hoon
::  the page -- its assets
::
/<  ui-js    ./states.js   ::  the pane that draws it
/<  ui-icon  ./states-icon.svg  ::  the mark the desktop wears
::  the json this nexus ships - the name it answers to, its tile, and the
::  roads it asks for. Each is the file beside it.
::
=,  st
=<  ^-  nexus:nexus
    |%
    ++  on-load
      |=  =ball:tarball
      ^-  bole:tarball
      %+  spin:loader  ball
      :~  (manifest:loader 8)
          ::  the record and the one process that changes it
          ::
          [%fall %| /whams empty-dir:loader]                   ::  one grub per wham, each on its own timer
          [%fall %& [/ %'seeded.json'] [[/ %json] b+|]]         ::  whether the household whams went in
          [%over %& [/ %'main.sig'] [[/ %sig] ~]]               ::  takes the pokes that make and set them
          ::  its face: what it looks like and how it opens. A room
          ::  holds one of these per room, so it binds no route and
          ::  takes no name -- two instances would fight over both.
          ::  The explorer reads this and mounts the pane; the desktop
          ::  reads the same icon and colour and draws the tile.
          ::
          :^  %over  %&  [/ %'view.json']
          :-  [/ %json]
          %-  pairs:enjs:format
          :~  ['title' s+'states']
              ['icon' s+'./icon.svg']
              ['color' s+'#2f6f4f']
              :-  'rules'
              :-  %a
              :~  %-  pairs:enjs:format
                  :~  ['match' s+'']
                      ['kind' s+'dir']
                      ['icon' s+'./icon.svg']
                      :-  'pane'
                      %-  pairs:enjs:format
                      :~  ['view' s+'states']
                          ['script' s+'./states.js']
                          ::  in a document of its own, the same way the
                          ::  todo beside it is: the workspace frames the
                          ::  pane page for this moment and the page runs
                          ::  the script above.
                          ::
                          ['page' b+&]
                      ==
                  ==
              ==
          ==
          [%over %& [/ %'states.js'] [[/ %mime] ui-js]]         ::  the pane
          [%over %& [/ %'icon.svg'] [[/ %mime] ui-icon]]        ::  its mark
      ==
    ::
    ++  on-file
      |=  [=rail:tarball =blot:tarball]
      ^-  spool:fiber:nexus
      |=  =prod:fiber:nexus
      =/  m  (fiber:fiber:nexus ,~)
      ^-  process:fiber:nexus
      =/  fc  ~(. fc [rail blot])   ::  the on-file core, bound to this grub
      ?+    rail  stay:m
        ::  main.sig - the one way whams are made and set
        ::
        ::    data: none. A sig holds no content; the pokes it takes are
        ::    its only input, and each is one $command
        ::
        ::    process: put the household whams in on first run, then
        ::    apply each command to the grubs under things/ and loop. No
        ::    answer goes back, because the asker reads the grubs
        ::
          [~ %'main.sig']
        ;<  ~  bind:m  seed:fc
        |-
        ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
        ::  one mark, json, keyed by a "do" field, so a queued poke stays
        ::  hydrate-valid without a mark per command
        ::
        ?.  =([/ %json] p.sage)
          ~&  >>>  [%states-poke-not-json from=from mark=p.sage]
          $
        ::  soft: a poke we cannot read must not take the dispatcher down
        ::  with it, since a crashed fiber nacks every later poke
        ::
        ;<  now=@da  bind:m  get-time:io
        =/  cmd  (mule |.((parse-command !<(json q.sage) now)))
        ?:  ?=(%| -.cmd)
          ~&  >>>  [%states-bad-poke from=from]
          ((slog p.cmd) $)
        ;<  ~  bind:m  (apply:fc p.cmd)
        $
        ::  things/<id> - one tracked condition
        ::
        ::    data: a /json grub -- where the wham stands, when it got
        ::    there, and the tick it is waiting for. Plain json, not a mark
        ::    of its own, so a change to $wham leaves what is stored
        ::    readable instead of booming every grub
        ::
        ::    process: arm the tick, then wait for whichever comes first.
        ::
        ::      - the timer rings: the word it covered is spent, so blank
        ::        the wham, step the index on and arm the tick after it
        ::      - an order arrives: set the wham where it is told, or
        ::        put it on a different rule and arm that instead
        ::
        ::    Either way it writes itself and goes round again. This is
        ::    the only writer of this grub: main.sig makes it and culls
        ::    it and never touches what is inside, so the state this
        ::    fiber is holding is never changed underneath it
        ::
          [[%whams ~] @]
        ?>  ?=([~ %json] blot)
        |-
        ;<  jon=json  bind:m  (get-state-as:io ,json)
        =/  t=wham  (wham-of jon)
        ::  a moment that has gone never arrives: behn delivers nothing
        ::  for an instant already past, so a wham that missed its tick
        ::  -- the ship was busy, or was not running -- would wait on it
        ::  for good. Catch up here instead: the word it covered is just
        ::  as spent as if we had been listening when it ran out.
        ::
        ;<  before=@da  bind:m  get-time:io
        ?:  ?&(?=(^ until.t) (lte u.until.t before))
          ;<  ~  bind:m  (tell-stale t)
          ;<  ~  bind:m
            %-  replace:io
            %-  json-of
            (arm (kind-for rule.t) t(health ~, at before, idx +(idx.t)) before)
          $
        ;<  ~  bind:m
          ?~  until.t  (pure:m ~)
          (send-wait:io u.until.t)
        ;<  what=(each ~ sage:tarball)  bind:m  take-ring-or-order
        ;<  now=@da  bind:m  get-time:io
        ::  every ring is news. A rule names occurrences, not one
        ::  event: a wham tracked every three days that nobody has
        ::  spoken for is a fresh thing to look at on each tick, and the
        ::  tick is the whole reason the rule was written. An order is
        ::  not news -- someone saying where a wham stands is looking at
        ::  it already.
        ;<  ~  bind:m
          ?.  ?=(%& -.what)  (pure:m ~)
          (tell-stale t)
        =/  next=wham
          ::  the kind comes from the rule being armed, which on a rerule
          ::  is the NEW one, not the rule the wham arrived with
          ::
          ?:  ?=(%& -.what)
            (arm (kind-for rule.t) t(health ~, at now, idx +(idx.t)) now)
          ::  an order we cannot read is the sender's mistake, not this
          ::  wham's: say so and stand where we are
          ::
          =/  ord  (mule |.((order-of !<(json q.p.what) now)))
          ?:  ?=(%| -.ord)
            ((slog leaf+"states: bad order for {(trip name.t)}" p.ord) t)
          ?-  -.p.ord
            %say      t(health health.p.ord, at now)
            %rename   t(name name.p.ord)
            %rehome   t(room room.p.ord)
            ::  the instance is which occurrence of the rule the timer is
            ::  for. Setting it forward skips occurrences; setting it back
            ::  lands on the one holding now, because +arm only ever arms a
            ::  tick still ahead
            ::
            %reindex  (arm (kind-for rule.t) t(idx idx.p.ord) now)
            ::  a wham given no rule keeps no timer: nothing moves it
            ::
              %rerule
            =/  k=(unit kind:rules)  (kind-for rule.p.ord)
            (arm k t(rule rule.p.ord, health ~, at now, idx 0) now)
          ==
        ;<  ~  bind:m  (replace:io (json-of next))
        $
      ==
    --
|%
::  $command: what a poke asks.
::
::  An id names a grub under things/. %say carries no moment: a wham is
::  set when the poke lands, and a caller that could name its own moment
::  could backdate a claim.
::
+$  command
  $%  [%add name=@t room=@ta rule=(unit recur)]
      [%say id=@ta =health]
      [%forget id=@ta]
      [%rerule id=@ta rule=(unit recur)]
      [%rename id=@ta name=@t]
      [%rehome id=@ta room=@ta]
      [%reindex id=@ta idx=@ud]
  ==
::  +parse-command: the command a poke asks for. Crashes on anything else,
::  naming what it wanted.
::
++  parse-command
  |=  [jon=json now=@da]
  ^-  command
  ?+    (text jon 'do')  ~|(%states-unknown-command !!)
      %add
    ~|  %states-add-wants-a-name
    =/  name=@t  (text jon 'name')
    ?>  !=('' name)
    [%add name `@ta`(text jon 'room') (rule-of jon now)]
      %say
    [%say (id-of jon) (health-of jon)]
      %forget
    [%forget (id-of jon)]
      %rerule
    [%rerule (id-of jon) (rule-of jon now)]
      %rename
    ~|  %states-rename-wants-a-name
    =/  name=@t  (text jon 'name')
    ?>  !=('' name)
    [%rename (id-of jon) name]
      %rehome
    [%rehome (id-of jon) `@ta`(text jon 'room')]
      %reindex
    [%reindex (id-of jon) (number jon 'instance')]
  ==
::  +id-of: which wham a command is about
::
++  id-of
  |=  jon=json
  ^-  @ta
  =/  raw=@t  (text jon 'id')
  ~|  %states-command-wants-an-id
  ?>  !=('' raw)
  `@ta`raw
::  $order: what a wham's own grub can be told to do.
::
::  A command that changes one wham becomes an order poked at that
::  wham, because its fiber is the only wham that writes it.
::
+$  order
  $%  [%say =health]
      [%rerule rule=(unit recur)]
      [%rename name=@t]
      [%rehome room=@ta]
      [%reindex idx=@ud]
  ==
::  +order-of: the order a poke at a wham is asking for
::
++  order-of
  |=  [jon=json now=@da]
  ^-  order
  ?+    (text jon 'do')  ~|(%states-unknown-order !!)
    %say      [%say (health-of jon)]
    %rerule   [%rerule (rule-of jon now)]
      %rename
    ~|  %states-rename-wants-a-name
    =/  name=@t  (text jon 'name')
    ?>  !=('' name)
    [%rename name]
      %rehome
    [%rehome `@ta`(text jon 'room')]
      %reindex
    [%reindex (number jon 'instance')]
  ==
::  +take-ring-or-order: whichever reaches a wham first.
::
::  Its timer and its orders arrive the same way, as pokes, so one
::  intake takes both: %& for the timer ringing, %| for an order and
::  the sage it came in.
::
::  The timer wire is the stable one +send-wait uses, which behn-state
::  validates against its own record -- so a wake delivered here is the
::  current one and a superseded one never arrives.
::
++  take-ring-or-order
  =/  m  (fiber:fiber:nexus ,(each ~ sage:tarball))
  ^-  form:m
  |=  input:fiber:nexus
  :+  ~  q.state
  ?+    in  [%skip ~]
      ~  [%wait ~]
      [~ %veto *]
    [%fail ~[leaf+"vetoed on wire {(spud wire.u.in)}"]]
      [~ %poke * *]
    ?:  =([/ %timer-wake] p.sage.u.in)
      =/  wak=path  !<(path q.sage.u.in)
      ?.(?=([%wait *] wak) [%skip ~] [%done %& ~])
    ?:  =([/ %json] p.sage.u.in)
      [%done %| sage.u.in]
    [%skip ~]
  ==
::  +notify-target: the rooms' poke surface, reached by walking up to
::  the shell this room hangs off
::
::    Not by name: nautilus is the shell itself rather than a service
::    standing beside it, and a states instance only ever stands inside
::    one. The poke stays within /nautilus, which is the governor of
::    both ends, so it crosses no boundary that could refuse it.
::
++  notify-target
  (ancestor-road:io [/ %shell] [%& /nautilus %'main.sig'])
::  +tell-stale: a wham has gone back to not-known, and that is worth
::  looking at.
::
::    The note names no room: nautilus reads that off the poke's own
::    address.
::
++  tell-stale
  |=  t=wham
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  nt=road:tarball  bind:m  notify-target
  ::  a moment is a place to look, and the place to look at a wham that
  ::  has gone quiet is the record it stands in: this grub is
  ::  <instance>/whams/<id>, so the instance is its directory less the
  ::  whams it holds. Opening the note puts the list in front of you
  ::  rather than the one grub or the room's door.
  ::
  ::    Spelled with its slash, because it is a directory and a reader
  ::    matches a moment by its spelling: a pane already showing this
  ::    place holds it slashed, and a moment without one opens a second
  ::    pane beside the first instead of going to it.
  ::
  ;<  here=rail:tarball  bind:m  get-here-abs:io
  ;<  *  bind:m
    %+  poke-soft:io  nt
    :-  [/ %json]
    %-  pairs:enjs:format
    :~  ['do' s+'note']
        ['title' s+name.t]
        ['body' s+'is no longer known']
        ['moment' s+(crip (weld (spud (snip path.here)) "/"))]
    ==
  (pure:m ~)
::  +kinds: every rule a wham can be tracked on, by name.
::
::  The gates come from the imports at the top of this file, so this map
::  is the whole set and a name outside it is not a rule here.
::
++  kinds
  ^-  (map @tas kind:rules)
  %-  malt
  ^-  (list [@tas kind:rules])
  :~  [%once k-once]
      [%every k-every]
      [%daily k-daily]
      [%weekly k-weekly]
      [%monthly k-monthly]
      [%monthly-nth k-monthly-nth]
      [%yearly k-yearly]
      [%cron k-cron]
  ==
::  +kind-of: the gate a rule names, crashing on a name that is not one
::
++  kind-of
  |=  name=@tas
  ^-  kind:rules
  ~|  [%states-unknown-rule-kind name]
  (~(got by kinds) name)
::  +kind-for: the kind a wham's rule names, or ~ for a wham with none
::
++  kind-for
  |=  rule=(unit recur)
  ^-  (unit kind:rules)
  ?~(rule ~ `(kind-of kind.u.rule))
::  +da-of / +ms-of: an urbit date and a count of milliseconds since 1970.
::
::  A recurrence crosses the wire with its anchor in milliseconds, which is
::  what /lib/calendar's +recur-json does and what a browser already speaks.
::  Nothing has to agree on a date format.
::
++  ms-of  |=(d=@da `@ud`(div (mul (sub d ~1970.1.1) 1.000) ~s1))
++  da-of  |=(ms=@ud `@da`(add ~1970.1.1 (div (mul ms ~s1) 1.000)))
::  +rule-of: the rule a command puts a wham on.
::
::  args pass through verbatim -- the kind file is the only wham that
::  knows what they mean.
::
::  An absent anchor means now, so a wham's periods run from when it was
::  made rather than from a grid shared with every other ship. An absent
::  zone means UTC, which is only the right answer for a rule with no
::  wall-clock time in it: a rule that says nine on sunday needs a zone
::  to say which nine, and the caller is the one who knows it.
::
++  rule-of
  |=  [jon=json now=@da]
  ^-  (unit recur)
  ::  no rule field, or a null one, is a wham nothing moves -- which is
  ::  an answer, not a malformed command
  ::
  =/  r=(unit json)  (~(get jo:json-utils jon) /rule)
  ?.  ?=([~ %o *] r)  ~
  =/  c=json  u.r
  =/  name=@tas  `@tas`(text c 'kind')
  ~|  [%states-unknown-rule-kind name]
  ?>  (~(has by kinds) name)
  =/  args=(map @t json)
    =/  a=(unit json)  (~(get by `(map @t json)`?.(?=([%o *] c) ~ p.c)) 'args')
    ?.(?=([~ %o *] a) ~ p.u.a)
  =/  start=@da
    =/  ms=@ud  (number c 'start_ms')
    ?:(=(0 ms) now (da-of ms))
  =/  zone=(unit @t)
    =/  z=@t  (text c 'zone')
    ?:(=('' z) ~ `z)
  `[name args start zone]
::  +text: a json object's field as a string, '' for anything else.
::
::  +get-string is only safe where the field is certainly a string: it
::  runs a string decoder over whatever is there, so a field carrying
::  null -- which is how an absent one is forwarded -- crashes it. Every
::  optional field is read through here instead.
::
++  text
  |=  [jon=json k=@t]
  ^-  @t
  =/  v=(unit json)  (~(get jo:json-utils jon) ~[k])
  ?.(?=([~ %s *] v) '' p.u.v)
::  +number: a json object's field as a number, 0 for anything else
::
++  number
  |=  [jon=json k=@t]
  ^-  @ud
  =/  v=(unit json)  (~(get jo:json-utils jon) ~[k])
  ?.  ?=([~ %n *] v)  0
  (rash p.u.v dem)
::  +json-of / +wham-of: a wham as it is stored, and back.
::
::  A wham grub is a /json grub and not a mark of its own. The shape is
::  this nexus's business either way, and json survives a change to the
::  type: a stored noun tied to a hoon type booms every grub the day the
::  type moves, and the explorer cannot read it meanwhile.
::
++  json-of
  |=  =wham
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' s+name.wham]
      ['room' s+room.wham]
      ['ok' ?~(health.wham ~ b+u.health.wham)]
      ['at_ms' (numb:enjs:format (ms-of at.wham))]
      ['until_ms' ?~(until.wham ~ (numb:enjs:format (ms-of u.until.wham)))]
      ['idx' (numb:enjs:format idx.wham)]
      ::  rule is null for a wham nothing moves
      ::
      :-  'rule'
      ?~  rule.wham  ~
      %-  pairs:enjs:format
      :~  ['kind' s+kind.u.rule.wham]
          ['args' [%o args.u.rule.wham]]
          ['start_ms' (numb:enjs:format (ms-of start.u.rule.wham))]
          ['zone' ?~(zone.u.rule.wham ~ s+u.zone.u.rule.wham)]
      ==
  ==
::  +wham-of: the wham a stored grub holds.
::
::  Every field is read for shape, so a grub written by an older version
::  of this nexus reads as far as it can rather than crashing the fiber
::  that owns it. A missing health is not known, which is true.
::
++  wham-of
  |=  jon=json
  ^-  wham
  :*  (text jon 'name')
      `@ta`(text jon 'room')
      (rule-of jon (da-of (number jon 'at_ms')))
      (health-of jon)
      (da-of (number jon 'at_ms'))
      =/  ms=@ud  (number jon 'until_ms')
      ?:(=(0 ms) ~ `(da-of ms))
      (number jon 'idx')
  ==
::  +every-days: an %every rule of a whole number of days.
::
::  %every takes its period in minutes and no wall-clock time, so there
::  is no zone to place: the phase is real time from the anchor, and a
::  tick falls that many days after the last one wherever you are.
::
++  every-days
  |=  [days=@ud now=@da]
  ^-  recur
  :^    %every
      (malt ~[['period' (numb:enjs:format (mul 1.440 days))]])
    now
  ~
::  +as-text: a crash's tang as one line, for an http body
::
++  as-text
  |=  =tang
  ^-  @t
  %-  crip
  %-  of-wall:format
  (turn tang |=(t=tank (of-wall:format (wash [0 80] t))))
::  +health-of: where the caller is putting the wham.
::
::  ok true is good, ok false is bad, and ok null -- or no ok at all --
::  is the caller saying they looked and could not tell.
::
++  health-of
  |=  jon=json
  ^-  health
  =/  v=(unit json)  (~(get jo:json-utils jon) /ok)
  ?~  v  ~
  ?.  ?=([%b *] u.v)  ~
  `p.u.v
::  +fc: the fibers that reach this nexus's own grubs.
::
::  Sampled on the rail the process runs at, and every road is built with
::  +walk, which takes its ups from here. That is the whole reason this
::  core can be shared by fibers at different depths -- main.sig sits at
::  the root, a request and a wham one level under it -- without any of
::  them saying so.
::
++  fc
  |_  [here=rail:tarball =blot:tarball]
  ::  +walk: a road to one of this nexus's own grubs
  ::
  ++  walk  |=(=lane:tarball `road:tarball`[%| (lent path.here) lane])
  ::  +wham-road: the road to one wham's grub
  ::
  ++  wham-road  |=(id=@ta (walk [%& /whams id]))
  ::  +seed: put the household whams in, once.
  ::
  ::  on-load cannot do this: a wham is anchored at the moment it is
  ::  made and on-load has no clock. So main.sig does it on its first
  ::  run, and seeded.json is what keeps it from happening twice --
  ::  forgetting every wham is then a wham you did, not something this
  ::  undoes behind you.
  ::
  ++  seed
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  flag=road:tarball  (walk [%& / %'seeded.json'])
    ;<  done=(unit json)  bind:m  (peek-as:io flag ,json)
    ?:  =(`[%b &] done)  (pure:m ~)
    ;<  now=@da  bind:m  get-time:io
    =/  seeds=(list [name=@t days=@ud])
      :~  ['water the plants' 3]
          ['run the dishwasher' 1]
          ['empty the dishwasher' 1]
          ['do laundry' 7]
          ['fold laundry' 2]
          ['get groceries' 7]
          ['take out the trash' 3]
      ==
    |-
    ?~  seeds  (over:io flag [[/ %json] b+&])
    ;<  ~  bind:m  (apply [%add name.i.seeds '' `(every-days days.i.seeds now)])
    $(seeds t.seeds)
  ::  +apply: carry out one command.
  ::
  ::  Making and culling a wham belong here, because a grub cannot make
  ::  or cull itself. Everything else is poked at the wham and handled
  ::  by its own fiber -- the only writer of its content -- so nothing
  ::  here ever reaches inside a grub that is running.
  ::
  ++  apply
    |=  =command
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  now=@da  bind:m  get-time:io
    ?-  -.command
        %add
      ;<  id=@ta  bind:m  fresh-id
      =/  k=(unit kind:rules)  (kind-for rule.command)
      =/  t=wham  (arm k [name.command room.command rule.command ~ now ~ 0] now)
      ::  made with its timer already written, so the grub never exists
      ::  without one and its fiber has something to wait on at once
      ::
      (make:io (wham-road id) |+[[[/ %json] (json-of t)] ~])
        %say
      %+  poke:io  (wham-road id.command)
      :-  [/ %json]
      %-  pairs:enjs:format
      :~  ['do' s+'say']
          ['ok' ?~(health.command ~ b+u.health.command)]
      ==
        %forget
      (cull:io (wham-road id.command))
        %rename
      %+  poke:io  (wham-road id.command)
      :-  [/ %json]
      (pairs:enjs:format ~[['do' s+'rename'] ['name' s+name.command]])
        %rehome
      %+  poke:io  (wham-road id.command)
      :-  [/ %json]
      (pairs:enjs:format ~[['do' s+'rehome'] ['room' s+room.command]])
        %reindex
      %+  poke:io  (wham-road id.command)
      :-  [/ %json]
      %-  pairs:enjs:format
      :~  ['do' s+'reindex']
          ['instance' (numb:enjs:format idx.command)]
      ==
        %rerule
      %+  poke:io  (wham-road id.command)
      :-  [/ %json]
      %-  pairs:enjs:format
      :~  ['do' s+'rerule']
          :-  'rule'
          ?~  rule.command  ~
          %-  pairs:enjs:format
          :~  ['kind' s+kind.u.rule.command]
              ['args' [%o args.u.rule.command]]
              ['start_ms' (numb:enjs:format (ms-of start.u.rule.command))]
              ['zone' ?~(zone.u.rule.command ~ s+u.zone.u.rule.command)]
          ==
      ==
    ==
  ::  +fresh-id: a name for a new wham's grub, from entropy
  ::
  ++  fresh-id
    =/  m  (fiber:fiber:nexus ,@ta)
    ^-  form:m
    ;<  eny=@uvJ  bind:m  get-entropy:io
    (pure:m (crip ((x-co:co 16) (end 6 eny))))
  ::  +serve-record: GET data -- every wham as it stands, and the clock.
  ::
  ::  Each grub is read through /json, which is the mark rendering the
  ::  wham as stored: nothing is computed here, because nothing needs
  ::  to be. now rides alongside so the page can measure its own clock
  ::  against the ship's.
  ::
  ++  serve-record
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  dir=view:nexus  bind:m  (peek:io (walk [%| /whams]) ~)
    ;<  now=@da  bind:m  get-time:io
    ::  +file-entries answers ~ for a view that is not a directory, so
    ::  an empty things/ and a things/ that is not there read the same
    ::
    =/  ids=(list @ta)
      (sort (turn (file-entries:io dir) |=([n=@ta *] n)) aor)
    ;<  rows=(list json)  bind:m  (read-whams ids)
    %+  send-json  eyre-id
    %-  pairs:enjs:format
    :~  ['now_ms' (numb:enjs:format (ms-of now))]
        ['whams' [%a rows]]
    ==
  ::  +read-whams: each named wham as json, skipping any that has gone.
  ::
  ::  Read natively and rendered here rather than peeked through /json:
  ::  the grub holds a $wham, this core already has the type, and one
  ::  read is one read.
  ::
  ++  read-whams
    |=  ids=(list @ta)
    =/  m  (fiber:fiber:nexus ,(list json))
    ^-  form:m
    =|  out=(list json)
    |-
    ?~  ids  (pure:m (flop out))
    ::  read as json and handed on as json: the grub holds the wham's own
    ::  fields, and the only wham added is the name it is filed under
    ::
    ;<  cur=(unit json)  bind:m  (peek-as:io (wham-road i.ids) ,json)
    ?~  cur  $(ids t.ids)
    =/  row=json
      ?.  ?=([%o *] u.cur)  u.cur
      [%o (~(put by p.u.cur) 'id' s+i.ids)]
    $(ids t.ids, out [row out])
  ::  +take-command: POST do -- one command, in the shape a poke takes.
  ::
  ::  A body that cannot be read is the caller's mistake, so it answers
  ::  400 and names what it wanted rather than crashing the request.
  ::
  ++  take-command
    |=  [eyre-id=@ta =request:http]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ?.  =(%'POST' method.request)
      (reply eyre-id 405 'POST a command here')
    ?~  body.request
      (reply eyre-id 400 'a command, as json')
    =/  jon=(unit json)  (de:json:html q.u.body.request)
    ?~  jon
      (reply eyre-id 400 'a command, as json')
    ;<  now=@da  bind:m  get-time:io
    =/  cmd  (mule |.((parse-command u.jon now)))
    ?:  ?=(%| -.cmd)
      (reply eyre-id 400 (as-text p.cmd))
    ;<  ~  bind:m  (apply p.cmd)
    (reply eyre-id 200 'ok')
  ::  +serve-file: one of our own mime grubs as the response, or a 404
  ::
  ++  serve-file
    |=  [eyre-id=@ta filename=@ta]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  v=view:nexus  bind:m  (peek:io (walk [%& / filename]) `[/ %mime])
    ?.  ?=([%file *] v)  (reply eyre-id 404 'Not found')
    =/  =mime  !<(mime (need-vase:tarball sang.v))
    (send-simple:http-res:io eyre-id (mime-response:http-utils mime))
  ::  +send-json: a json body as a 200
  ::
  ++  send-json
    |=  [eyre-id=@ta jon=json]
    =/  bod=octs  (as-octs:mimes:html (en:json:html jon))
    %+  send-simple:http-res:io  eyre-id
    [[200 ['content-type' 'application/json'] ~] `bod]
  ::  +reply: a status code and a short text as the response
  ::
  ++  reply
    |=  [eyre-id=@ta code=@ud msg=@t]
    (send-simple:http-res:io eyre-id [[code ~] `(as-octs:mimes:html msg)])
  --
--
