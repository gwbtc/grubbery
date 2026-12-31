::  lib/shell/nautilus: rooms, a service of the shell.
::
::  A room is a place with a name, a look, and doors to its neighbours. You
::  are in one room at a time; the way to another is through a door. What a
::  room is FOR is whatever is kept in it, so this is the ship and not the
::  furniture.
::
::  A room is a DIRECTORY, because that is what a room is: a named place
::  that holds things and can hold other places. Nothing here builds a
::  graph on the side -- the namespace is the graph.
::
::  A room is also a WORKSPACE. The explorer's page takes a session named
::  by its host and an arrangement handed in whole (see browse.js, hosted),
::  so the room's own directory holds what a session used to need a
::  protocol for: a session is flat and anonymous and two tabs may claim
::  it; a room has a name, a place and an owner.
::
::    <shell>/nautilus/at/<name>/room.json       one room: title, floor, look
::    <shell>/nautilus/at/<name>/workspace.json  the arrangement it was left in
::    <shell>/nautilus/at/<name>/*               whatever is kept in it
::    <shell>/nautilus/at/doors.json             every door, as unordered pairs
::    <shell>/nautilus/at/floors.json            the floors, in stacking order
::    <shell>/nautilus/at/notes.json             notes from before the stores merged,
::                                               read and never written
::    <shell>/ui/nautilus/*                      the page
::
::    A door between two rooms on different floors is a lift. Nothing says
::    so: a door is a pair either way round, which is what a lift is, and
::    the floors its two ends are on are what make it one.
::
::  A door is two-way and belongs to the container, not to either room it
::  joins. One pair in one grub cannot disagree with itself, which two
::  lists of exits kept room by room eventually would. A room's neighbours
::  are read off that list rather than stored: every pair that names it.
::
::  Every road climbs to the shell by its neck, so the service reads and
::  writes the shell's own tree wherever the shell lives.
::
::  Rooms share one code nexus, <shell>/nautilus/code. What ships with
::  the shell lives under a def/ in each of its parts, and the loader
::  rewrites those on every load; anything beside them is the user's and
::  is left alone. So a default can be improved and every room gets the
::  improvement, while a room that writes its own code keeps it.
::
::  Copying def/todo to todo-mine is how you take a default and make it
::  yours. The copy stops following the original, which is the point and
::  also the cost: it will not get the next fix.
::
::  The source ships under a -bundle directory because that is the only
::  form a /& can import: a .hoon anywhere else is compiled as this
::  shell's own source and never becomes the mime a directory import
::  reads (+is-bundle-dir). It is other namespaces that compile it.
::
::  A /& is resolved when THIS file is built, so editing a file inside
::  the bundle is not enough to put it in the namespace: the served copy
::  stays as it was until nautilus.hoon itself rebuilds. A bundle change
::  that appears to have done nothing has almost always only done that.
::
/<  nib      /lib/inbox.hoon
/<  tools    /lib/tools.hoon
/&  defs     /lib/nautilus-bundle/
/&  ui-html  /nex/shell/ui/nautilus/index.html
/&  ui-js    /nex/shell/ui/nautilus/app.js
/&  ui-phone  /nex/shell/ui/nautilus/phone.js
/&  ui-css   /nex/shell/ui/nautilus/style.css
/&  ui-icon  /nex/shell/ui/nautilus/icon.svg
|%
::  +seed-code: the shipped defaults as a code nexus. The import mirrors
::  the layout it lands in, so lib/def/todo.hoon in the source is
::  /nautilus/code/lib/def/todo on the ship.
::
++  seed-code
  |=  srcs=(axal (map @ta mime))
  ^-  bole:tarball
  =/  tree=bole:tarball  (mimes-to-bole:tools srcs)
  [`[`[/ %code] ~ %.n ~] dir.tree]
::  +code-bole: the defaults laid over what is there. The live subtree is
::  read back and the fresh defaults merged ON TOP, so a def/ file
::  returns to what ships and a file the user put beside it survives.
::  Same move as the tools nexus makes with its bundle.
::
++  code-bole
  |=  [=ball:tarball srcs=(axal (map @ta mime))]
  ^-  bole:tarball
  =/  existing=bole:tarball
    =/  sub=(unit ball:tarball)  (~(dap ba:tarball ball) /nautilus/code)
    ?~  sub  *bole:tarball
    (ball-to-bole:tarball u.sub)
  (merge-boles:tools existing (seed-code srcs))
::  +rows: what the shell keeps for rooms.
::
::    Declared BEFORE any room lands in it and never renamed afterwards:
::    apply-bill prunes a /desk/data child that the bill stops naming, so a
::    renamed row would take every room with it.
::
++  rows
  |=  =ball:tarball
  ^-  (list row:loader)
  :~  [%fall %| /nautilus empty-dir:loader]
      ::  the shared code nexus: what ships, laid over what is there
      [%over %| /nautilus/code (code-bole ball defs)]
      ::  the ship: one directory per room
      [%fall %| /nautilus/at empty-dir:loader]
      [%fall %& [/nautilus/at %'doors.json'] [[/ %json] [%a ~]]]
      [%fall %& [/nautilus/at %'floors.json'] [[/ %json] [%a ~]]]
      ::  kept so notes written before the merge still show. Nothing
      ::  writes it now; when it is empty on every ship, the row goes
      [%fall %& [/nautilus/at %'notes.json'] [[/ %json] [%a ~]]]
      ::  the poke surface: a grub says what happened, not where
      [%fall %& [/nautilus %'main.sig'] [[/ %sig] ~]]
  ==
::  $command: what a poke asks of the ship.
::
::  A room is named by the directory it lives in, so a name is an @ta and
::  the same name twice is the same room.
::
+$  command
  $%  [%make name=@ta room=json]
      [%decorate name=@ta decor=json]
      [%dig a=@ta b=@ta label=@t]
      [%seal a=@ta b=@ta]
      [%demolish name=@ta]
      [%floor name=@ta title=@t]
      [%refloor order=(list @ta)]
      [%raze name=@ta]
      [%stow name=@ta spec=json]
      [%rename was=@ta now=@ta]
      ::  A notification is a thing that happened somewhere worth looking.
      ::  `moment` is the place to look -- a path, which is what a pane
      ::  shows. `rooms` is who it is for; none named means it is for the
      ::  whole ship.
      [%note moment=@t rooms=(list @ta) title=@t body=@t]
      [%seen id=@t]
      ::  every unread note at once: one poke, because a list long enough
      ::  to want this is long enough for one-per-note to be a flood
      [%seen-all ~]
      [%forget id=@t]
  ==
::  +parse-command: the command a poke asks for
::
++  parse-command
  |=  jon=json
  ^-  command
  ?+    (text jon 'do')  ~|(%nautilus-unknown-command !!)
      %make
    ~|  %nautilus-make-wants-a-name
    =/  name=@ta  (name-of jon 'name')
    ::  a room arrives whole -- its title and where it stands -- so it is
    ::  never briefly a room with no place, which a reader would have to
    ::  put somewhere and then move
    ::
    =/  room=json  (fall (~(get jo:json-utils jon) /room) *json)
    =/  titled=json
      ?.  ?=([%o *] room)  (pairs:enjs:format ~[['title' s+name]])
      ?:  (~(has by p.room) 'title')  room
      [%o (~(put by p.room) 'title' s+name)]
    [%make name titled]
      %decorate
    [%decorate (name-of jon 'name') (fall (~(get jo:json-utils jon) /decor) [%o ~])]
      %dig
    [%dig (name-of jon 'a') (name-of jon 'b') (text jon 'label')]
      %seal
    [%seal (name-of jon 'a') (name-of jon 'b')]
      %demolish
    [%demolish (name-of jon 'name')]
      %floor
    [%floor (name-of jon 'name') (text jon 'title')]
      %note
    :*  %note
        (text jon 'moment')
        (names-of jon 'rooms')
        (text jon 'title')
        (text jon 'body')
    ==
      %seen
    [%seen (text jon 'id')]
      %seen-all
    [%seen-all ~]
      %forget
    [%forget (text jon 'id')]
      %stow
    [%stow (name-of jon 'name') (fall (~(get jo:json-utils jon) /spec) ~)]
      %rename
    [%rename (name-of jon 'was') (name-of jon 'now')]
      %refloor
    [%refloor (names-of jon 'order')]
      %raze
    [%raze (name-of jon 'name')]
  ==
::  +name-of: the name a command is about -- a room's, or a floor's
::
++  name-of
  |=  [jon=json k=@t]
  ^-  @ta
  =/  raw=@t  (text jon k)
  ~|  [%nautilus-wants-a-name k]
  ?>  !=('' raw)
  `@ta`raw
::  +names-of: a json object's field as a list of names, none for anything else
::
++  names-of
  |=  [jon=json k=@t]
  ^-  (list @ta)
  =/  v=(unit json)  (~(get jo:json-utils jon) ~[k])
  ?.  ?=([~ %a *] v)  ~
  %+  murn  p.u.v
  |=  j=json
  ^-  (unit @ta)
  ?.  ?=([%s *] j)  ~
  [~ `@ta`p.j]
::  +text: a json object's field as a string, '' for anything else.
::
::  +get-string runs a string decoder over whatever is there, so a field
::  carrying null crashes it. Every optional field is read through here.
::
++  text
  |=  [jon=json k=@t]
  ^-  @t
  =/  v=(unit json)  (~(get jo:json-utils jon) ~[k])
  ?.(?=([~ %s *] v) '' p.u.v)
::  +as-text: a crash's tang as one line, for an http body
::
++  as-text
  |=  =tang
  ^-  @t
  %-  crip
  %-  of-wall:format
  (turn tang |=(t=tank (of-wall:format (wash [0 80] t))))
::  +room-at: a room with a title and a place on the plan
::
++  room-at
  |=  [title=@t floor=@ta x=@ud y=@ud]
  ^-  json
  %-  pairs:enjs:format
  :~  ['title' s+title]
      ['floor' s+floor]
      :-  'places'
      %-  pairs:enjs:format
      ~[['x' (numb:enjs:format x)] ['y' (numb:enjs:format y)]]
  ==
::  +floor-json: one floor as it is stored
::
::    A floor is laid on a grid, and which grid is a fact about the floor
::    rather than about whoever is looking at it: the layout it keeps is
::    the layout for that grid.
::
++  floor-json
  |=  [name=@ta title=@t grid=@ta]
  ^-  json
  (pairs:enjs:format ~[['name' s+name] ['title' s+title] ['grid' s+grid]])
::  +floor-at: one floor's entry, or none
::
++  floor-at
  |=  [flrs=(list json) name=@ta]
  ^-  (unit json)
  =/  hit=(list json)  (skim flrs |=(j=json =(name (floor-of j))))
  ?~(hit ~ `i.hit)
::  +floor-of: a floor's name, read off the list the ship keeps
::
++  floor-of
  |=  jon=json
  ^-  @ta
  `@ta`(text jon 'name')
::  +moved: a room as it stands on another floor
::
::    Its places go with the old floor. A layout belongs to a floor, so a
::    room arriving on a new one is a room the plan has not placed yet, and
::    it is fitted in beside its neighbours there like any other.
::
++  moved
  |=  [room=json onto=@ta]
  ^-  json
  ?.  ?=([%o *] room)  room
  =.  p.room  (~(del by p.room) 'places')
  [%o (~(put by p.room) 'floor' s+onto)]
::  +door-of: one door, read off the list the ship keeps.
::
::  A door is a pair and a label. The pair is unordered: a door read back
::  the other way round is the same door, which is what makes it two-way
::  without anything being written twice.
::
++  door-of
  |=  jon=json
  ^-  [a=@ta b=@ta label=@t]
  [`@ta`(text jon 'a') `@ta`(text jon 'b') (text jon 'label')]
::  +door-json: one door as it is stored
::
++  door-json
  |=  [a=@ta b=@ta label=@t]
  ^-  json
  (pairs:enjs:format ~[['a' s+a] ['b' s+b] ['label' s+label]])
::  +joins: whether a door is the one between these two rooms, either way
::
++  joins
  |=  [d=[a=@ta b=@ta label=@t] x=@ta y=@ta]
  ^-  ?
  ?|  &(=(a.d x) =(b.d y))
      &(=(a.d y) =(b.d x))
  ==
::  +room-names: every room the ship holds.
::
::  A room is a child directory of at/, which holds nothing else. Keeping
::  the rooms in a place of their own is what lets this say "every child
::  is a room" rather than naming the nexus's own directories to skip.
::
++  room-names
  |=  =view:nexus
  ^-  (list @ta)
  ?.  ?=([%ball *] view)  ~
  (turn ~(tap by dir.ball.view) |=([nam=@ta *] nam))
::  +url-for: where the inbox should send a reader of this note
::
::    The shell's inbox shows every notification and offers one link.
::    A note for one room points at that room; a note for all of them
::    has no one place, so it points at the plan.
::
++  url-for
  |=  rooms=(list @ta)
  ^-  @t
  ?~  rooms  '/grubbery/nautilus'
  (crip "/grubbery/nautilus/s/{(trip i.rooms)}")
::  +rooms-of-sender: the rooms a note from this grub is for
::
::    A grub inside a room is in exactly one: every room's contents live
::    under /nautilus/at/<room>/, so the room is the segment after the
::    one this sig stands in. Read off the poke's own address and not
::    off what it said, so a grub cannot put a note in a room it is not
::    standing in.
::
::    A sender from anywhere else names no room, and a note naming none
::    is for the ship. Falling back to the ship is right because the
::    alternative is losing word of something for want of a room to file
::    it under.
::
++  rooms-of-sender
  |=  [at=path sender=rail:tarball]
  ^-  (list @ta)
  ?.  =(at (scag (lent at) path.sender))  ~
  =/  rest=path  (slag (lent at) path.sender)
  ?~  rest  ~
  ~[`@ta`i.rest]
::  +serve: the main.sig loop -- a grub asking for a note
::
::    Only %note is taken. The rest of $command rearranges the ship
::    itself, and that is the page's to ask for through its own route.
::
::    The rooms the poke named are dropped for the ones its address
::    proves, so the command that reaches +apply is the same shape the
::    page's route produces and differs only in where it is trusted
::    from.
::
++  serve
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ::  say who we are before saying anything else: the inbox keeps a
  ::  registry of sender paths and drops a note from one it does not
  ::  know. A registrant covers its whole subtree, so this one
  ::  registration answers for every room.
  ::
  ;<  base=road:tarball  bind:m  (ancestor-road:io [/ %shell] [%| /nautilus])
  =/  fc  ~(. fc ?:(?=(%| -.base) p.p.base 0))
  ;<  *  bind:m
    %+  poke-soft:io  inbox-sig:fc
    :-  [/ %json]
    (pairs:enjs:format ~[['action' s+'register'] ['name' s+'rooms']])
  |-
  ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
  ?.  =([/ %json] p.sage)  $
  =/  jon=json  (fall (mole |.(!<(json q.sage))) *json)
  ?.  ?=(%o -.jon)  $
  =/  cmd  (mule |.((parse-command jon)))
  ?:  ?=(%| -.cmd)  $
  ?.  ?=(%note -.p.cmd)  $
  ;<  here=rail:tarball  bind:m  get-here-abs:io
  =/  sender=rail:tarball  (resolve-bend:io here from)
  ;<  ~  bind:m
    (apply:fc p.cmd(rooms (rooms-of-sender (snoc path.here %at) sender)))
  $
::  +fc: the fibers that reach this nexus's own grubs.
::
::  Every road is built with +walk, which takes its ups from here, so the
::  same core is right for a fiber at any depth in this nexus.
::
++  fc
  |_  up=@ud
  ::  +walk: a road to one of the shell's own nautilus grubs.
  ::
  ::    `up` is how far it is from the serving grub to the shell, asked for
  ::    once and kept: ancestor-road costs a dart each time, and a handler
  ::    wants several roads.
  ::
  ++  walk  |=(=lane:tarball `road:tarball`[%| up lane])
  ::  +doors: the road to the ship's door list
  ::
  ++  doors  (walk [%& /nautilus/at %'doors.json'])
  ::  +floors: the road to the ship's floor list
  ::
  ++  floors  (walk [%& /nautilus/at %'floors.json'])
  ::  +notes: the road to what has happened worth looking at
  ::
  ::    One list for the ship rather than one per room, because a
  ::    notification names the rooms it is for and may name none: a thing
  ::    kept per room has nowhere to put the ones that are for all of them.
  ::
  ++  notes  (walk [%& /nautilus/at %'notes.json'])
  ::  +inbox: the road to the ship's one notification store
  ::
  ::    The rooms keep no notifications of their own. A room-scoped note
  ::    and a ship-wide one are the same kind of thing told to the same
  ::    person, so they live in one mop and a room is a way of reading
  ::    it, not a place it is kept.
  ::
  ++  inbox  (walk [%& /notifications %'inbox.inbox'])
  ::  +inbox-sig: the service's poke surface, for writing and acking
  ::
  ++  inbox-sig  (walk [%& /notifications %'main.sig'])
  ::  +room-road: the road to one room's decor
  ::
  ++  room-road  |=(name=@ta (walk [%& /nautilus/at/[name] %'room.json']))
  ::  +work-road: the road to one room's workspace
  ::
  ::    The arrangement of panes you left standing in the room. It lives in
  ::    the room's own directory because that is what it belongs to: a room
  ::    has a name, a place and an owner, so there is nothing for a session
  ::    protocol to arbitrate. Walking in reads it; walking out writes it.
  ::
  ++  work-road  |=(name=@ta (walk [%& /nautilus/at/[name] %'workspace.json']))
  ::  +seed: put the first rooms in, once.
  ::
  ::  A ship with no rooms has nowhere to stand, so there is somewhere to
  ::  arrive the first time the page is opened. seeded.json is what keeps
  ::  it from happening twice -- demolishing every room is then something
  ::  you did, not something this undoes behind you.
  ::
  ++  seed
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  flag=road:tarball  (walk [%& / %'seeded.json'])
    ;<  done=(unit json)  bind:m  (peek-as:io flag ,json)
    ?:  =(`[%b &] done)  (pure:m ~)
    ;<  ~  bind:m  (apply [%floor %ground 'Ground Floor'])
    ;<  ~  bind:m  (apply [%make %hall (room-at 'The Hall' %ground 200 120)])
    ;<  ~  bind:m  (apply [%make %kitchen (room-at 'Kitchen' %ground 120 120)])
    ;<  ~  bind:m  (apply [%make %study (room-at 'Study' %ground 200 200)])
    ::  dug with nothing said about them: a door is a door
    ;<  ~  bind:m  (apply [%dig %hall %kitchen ''])
    ;<  ~  bind:m  (apply [%dig %hall %study ''])
    (over:io flag [[/ %json] b+&])
  ::  +apply: carry out one command.
  ::
  ::  A room is a directory with its decor inside it; a door is an entry
  ::  in the one list the ship keeps. Nothing writes a room's neighbours,
  ::  because nothing stores them.
  ::
  ++  apply
    |=  =command
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ?-  -.command
        %make
      =/  dir=road:tarball  (walk [%| /nautilus/at/[name.command]])
      ;<  live=?  bind:m  (peek-exists:io dir)
      ?:  live  (pure:m ~)
      ;<  ~  bind:m  (make:io dir &+`bole:tarball`[~ ~])
      (make:io (room-road name.command) |+[[[/ %json] room.command] ~])
        %rename
      ::  A room's name is its directory, its url and the key its workspace
      ::  is kept under, so renaming is a move rather than a relabel: the
      ::  room goes to the new name, every door that said the old one says
      ::  the new one, and the old directory goes.
      ::
      ::  The DIRECTORY moves, not a list of the files in it. A room holds
      ::  whatever you have put in it -- its decor and its arrangement, what
      ::  it says about itself, and whatever is on its desktop -- and naming
      ::  the files to carry across meant everything else was culled with the
      ::  old name. A room is a place, so it is moved as one.
      ::
      ?:  =(was.command now.command)  (pure:m ~)
      ;<  cur=(unit json)  bind:m  (peek-as:io (room-road was.command) ,json)
      ?~  cur  (pure:m ~)
      ;<  taken=?  bind:m  (peek-exists:io (walk [%| /nautilus/at/[now.command]]))
      ?:  taken  (pure:m ~)
      ;<  ~  bind:m
        %+  move-fold:io
          (walk [%| /nautilus/at/[was.command]])
        (walk [%| /nautilus/at/[now.command]])
      ;<  doors-now=(list json)  bind:m  read-doors
      =/  renamed=(list json)
        %+  turn  doors-now
        |=  j=json
        =/  d  (door-of j)
        =/  a=@ta  ?:(=(a.d was.command) now.command a.d)
        =/  b=@ta  ?:(=(b.d was.command) now.command b.d)
        (door-json a b label.d)
      (over:io doors [[/ %json] [%a renamed]])
        %note
      ::  The rooms keep no store: this is the ship's one notification
      ::  service, told the room along with the rest. rooms rides in the
      ::  metadata, which the service treats as opaque, so a reader that
      ::  knows nothing of rooms is unaffected by its being there.
      ;<  *  bind:m
        %+  poke-soft:io  inbox-sig
        :-  [/ %json]
        %-  pairs:enjs:format
        :~  ['action' s+'notify']
            :-  'metadata'
            %-  pairs:enjs:format
            :~  ['title' s+title.command]
                ['body' s+body.command]
                ['moment' s+moment.command]
                ['url' s+(url-for rooms.command)]
                ['rooms' [%a (turn rooms.command |=(r=@ta `json`s+r))]]
            ==
        ==
      (pure:m ~)
        %seen
      ::  seen is the service's mack, so saying a note was seen is
      ::  acking it and nothing of ours
      ;<  *  bind:m
        %+  poke-soft:io  inbox-sig
        :-  [/ %json]
        (pairs:enjs:format ~[['action' s+'ack'] ['id' s+id.command]])
      (pure:m ~)
        %seen-all
      ;<  *  bind:m
        %+  poke-soft:io  inbox-sig
        :-  [/ %json]
        (pairs:enjs:format ~[['action' s+'ack-all']])
      (pure:m ~)
        %forget
      ;<  *  bind:m
        %+  poke-soft:io  inbox-sig
        :-  [/ %json]
        (pairs:enjs:format ~[['action' s+'clear'] ['id' s+id.command]])
      (pure:m ~)
        %stow
      ::  only a room that is there keeps a workspace, so a stow for a room
      ::  that has gone writes nothing rather than making a stray directory
      ;<  cur=(unit json)  bind:m  (peek-as:io (room-road name.command) ,json)
      ?~  cur  (pure:m ~)
      (over:io (work-road name.command) [[/ %json] spec.command])
        %decorate
      ;<  cur=(unit json)  bind:m  (peek-as:io (room-road name.command) ,json)
      ?~  cur  (pure:m ~)
      ::  the decor replaces what was there, title and all: the page sends
      ::  the whole room back, so a field it omits was meant to go
      ::
      (over:io (room-road name.command) [[/ %json] decor.command])
        %dig
      ?:  =(a.command b.command)  (pure:m ~)
      ;<  cur=(list json)  bind:m  read-doors
      =/  door  [a.command b.command label.command]
      ::  one pair per two rooms: digging again relabels the door rather
      ::  than making a second one
      ::
      =/  rest=(list json)
        (skip cur |=(j=json (joins (door-of j) a.command b.command)))
      (over:io doors [[/ %json] [%a (snoc rest (door-json door))]])
        %seal
      ;<  cur=(list json)  bind:m  read-doors
      =/  rest=(list json)
        (skip cur |=(j=json (joins (door-of j) a.command b.command)))
      (over:io doors [[/ %json] [%a rest]])
        %demolish
      ::  a room's doors go with it: a door to nowhere is not a door
      ::
      ;<  cur=(list json)  bind:m  read-doors
      =/  rest=(list json)
        %+  skip  cur
        |=  j=json
        =/  d  (door-of j)
        |(=(a.d name.command) =(b.d name.command))
      ;<  ~  bind:m  (over:io doors [[/ %json] [%a rest]])
      (cull:io (walk [%| /nautilus/at/[name.command]]))
        %floor
      ::  one entry per name: naming a floor that is there retitles it where
      ::  it stands, rather than moving it to the top of the stack
      ::
      ;<  cur=(list json)  bind:m  read-floors
      =/  was=(unit json)  (floor-at cur name.command)
      ::  the grid it is laid on is not this command's to change
      ::
      =/  on=@ta  ?~(was '' `@ta`(text u.was 'grid'))
      =/  row=json  (floor-json name.command title.command on)
      =/  next=(list json)
        ?~  was  (snoc cur row)
        (turn cur |=(j=json ?.(=(name.command (floor-of j)) j row)))
      (over:io floors [[/ %json] [%a next]])
        %refloor
      ::  the order asked for, then any floor it did not name, so a page
      ::  working from an older ship cannot lose a floor by reordering
      ::
      ;<  cur=(list json)  bind:m  read-floors
      =/  named=(list json)
        %+  murn  order.command
        |=  n=@ta
        ^-  (unit json)
        =/  hit=(list json)  (skim cur |=(j=json =(n (floor-of j))))
        ?~(hit ~ `i.hit)
      =/  rest=(list json)
        %+  skip  cur
        |=(j=json (lien order.command |=(n=@ta =(n (floor-of j)))))
      (over:io floors [[/ %json] [%a (weld named rest)]])
        %raze
      ::  The rooms on a floor that goes move to the floor under it, the way
      ::  taking out a row does not take out what stood in it. The last
      ::  floor stays, because its rooms would have nowhere to go.
      ::
      ;<  cur=(list json)  bind:m  read-floors
      =/  stack=(list @ta)  (turn cur floor-of)
      =/  where=(unit @ud)  (find [name.command]~ stack)
      ?~  where  (pure:m ~)
      ?:  (lth (lent stack) 2)  (pure:m ~)
      =/  onto=@ta  (snag ?:(=(0 u.where) 1 (dec u.where)) stack)
      ::  shallow for the same reason: only the room names are read from it
      ;<  dir=view:nexus  bind:m  (peek-shallow:io (walk [%| /nautilus/at]) ~)
      ;<  held=(list json)  bind:m  (read-rooms (sort (room-names dir) aor))
      =/  moving=(list json)
        (skim held |=(j=json =(name.command `@ta`(text j 'floor'))))
      ;<  ~  bind:m  (shift moving onto)
      %+  over:io  floors
      [[/ %json] [%a (skip cur |=(j=json =(name.command (floor-of j))))]]
    ==
  ::  +shift: put these rooms on that floor, one at a time
  ::
  ++  shift
    |=  [held=(list json) onto=@ta]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    |-
    ?~  held  (pure:m ~)
    =/  who=@ta  `@ta`(text i.held 'name')
    ;<  ~  bind:m  (over:io (room-road who) [[/ %json] (moved i.held onto)])
    $(held t.held)
  ::  +read-floors: the ship's floor list, or none
  ::
  ++  read-floors
    =/  m  (fiber:fiber:nexus ,(list json))
    ^-  form:m
    ;<  cur=(unit json)  bind:m  (peek-as:io floors ,json)
    ?.  ?=([~ %a *] cur)  (pure:m ~)
    (pure:m p.u.cur)
  ::  +read-doors: the ship's door list, or none
  ::
  ++  read-doors
    =/  m  (fiber:fiber:nexus ,(list json))
    ^-  form:m
    ;<  cur=(unit json)  bind:m  (peek-as:io doors ,json)
    ?.  ?=([~ %a *] cur)  (pure:m ~)
    (pure:m p.u.cur)
  ::  +read-notes: what has happened, newest first, or none yet
  ::
  ++  read-notes
    =/  m  (fiber:fiber:nexus ,(list json))
    ^-  form:m
    ;<  me=rail:tarball  bind:m  get-here-abs:io
    =/  at=path  (snoc (weld (scag (sub (lent path.me) up) path.me) /nautilus) %at)
    ;<  ib=(unit inbox:nib)  bind:m  (peek-as:io inbox ,inbox:nib)
    ;<  old=(unit json)  bind:m  (peek-as:io notes ,json)
    =/  legacy=(list json)  ?.(?=([~ %a *] old) ~ p.u.old)
    =/  mine=(list json)
      ?~  ib  ~
      %+  turn  (tap:on-inbox:nib u.ib)
      |=([@da n=notification:nib] (note-of at n))
    (pure:m (weld mine legacy))
  ::  +note-of: one inbox notification as the plan reads a note
  ::
  ::    The page has always been given {id, moment, rooms, title, body,
  ::    seen} and still is: the shape is the reader's, not the store's,
  ::    so moving the store changes nothing above this arm.
  ::
  ::    rooms is stated when the sender knew it and derived otherwise.
  ::    Every note carries from -- the sender's own rail, resolved by
  ::    the service and not claimable -- so a note poked by a grub
  ::    standing in a room is in that room whether or not it said so,
  ::    and notes written before any of this get their room for free.
  ::
  ++  note-of
    |=  [at=path n=notification:nib]
    ^-  json
    =/  md=(map @t json)  metadata.n
    =/  said=(unit json)  (~(get by md) 'rooms')
    =/  rooms=(list json)
      ?:  ?=([~ %a *] said)  p.u.said
      %+  turn  (rooms-of-sender at from.n)
      |=(r=@ta `json`s+r)
    %-  pairs:enjs:format
    :~  ['id' s+(scot %uv id.n)]
        ['moment' (md-str md 'moment')]
        ['rooms' [%a rooms]]
        ['title' (md-str md 'title')]
        ['body' (md-str md 'body')]
        ['seen' b+?=(^ mack.n)]
    ==
  ::  +md-str: a metadata field as a string, null for anything else
  ::
  ++  md-str
    |=  [md=(map @t json) k=@t]
    ^-  json
    =/  v=(unit json)  (~(get by md) k)
    ?.(?=([~ %s *] v) ~ u.v)
  ::  +note-id: a notification's id, read off the list
  ::
  ++  note-id  |=(j=json `@t`(text j 'id'))
  ::  +serve-ship: GET data -- every room, and every door.
  ::
  ::  The whole ship goes at once. A ship is a handful of rooms, and the
  ::  point of the page is walking between them: having it already is what
  ::  makes a door feel like a door rather than a page load.
  ::
  ++  serve-ship
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ::  SHALLOW: what is wanted here is the names of the rooms. A deep peek
    ::  walks every grub in every room to hand +room-names the child names
    ::  it already had at the top level -- the whole ship read to answer a
    ::  question about its first level. A room is a directory and may hold
    ::  as much as you put in it; the cost of reading the ship must not
    ::  grow with what the rooms contain.
    ;<  dir=view:nexus  bind:m  (peek-shallow:io (walk [%| /nautilus/at]) ~)
    ;<  dors=(list json)  bind:m  read-doors
    ;<  flrs=(list json)  bind:m  read-floors
    ;<  nots=(list json)  bind:m  read-notes
    =/  names=(list @ta)  (sort (room-names dir) aor)
    ;<  rooms=(list json)  bind:m  (read-rooms names)
    %+  send-json  eyre-id
    %-  pairs:enjs:format
    :~  ['rooms' [%a rooms]]
        ['doors' [%a dors]]
        ['floors' [%a flrs]]
        ['notes' [%a nots]]
    ==
  ::  +read-rooms: each named room as json, under the name it is filed by
  ::
  ++  read-rooms
    |=  names=(list @ta)
    =/  m  (fiber:fiber:nexus ,(list json))
    ^-  form:m
    =|  out=(list json)
    |-
    ?~  names  (pure:m (flop out))
    ;<  cur=(unit json)  bind:m  (peek-as:io (room-road i.names) ,json)
    ::  the room's workspace rides along with the room. Walking through a
    ::  door is a change of arrangement, and an arrangement fetched at the
    ::  moment you walk makes the door as slow as the ship is -- you stand
    ::  in the new room looking at the last one until it lands.
    ;<  work=(unit json)  bind:m  (peek-as:io (work-road i.names) ,json)
    ::  A room whose decor has gone is STILL A ROOM. Its directory is there,
    ::  the doors still name it, its arrangement and its files are still in
    ::  it -- only what it looked like is lost. Skipping it took the room off
    ::  the map and out of the ship, which is a place disappearing because
    ::  one file in it did, with nothing said about either.
    ::
    ::  It comes back under its own directory name, marked lost, so the page
    ::  can say what happened rather than quietly having fewer rooms.
    =/  base=json
      ?^  cur  u.cur
      (pairs:enjs:format ~[['title' s+i.names] ['lost' b+%.y]])
    =/  row=json
      ?.  ?=([%o *] base)  base
      =.  p.base  (~(put by p.base) 'name' s+i.names)
      =?  p.base  ?=(^ work)  (~(put by p.base) 'workspace' u.work)
      [%o p.base]
    $(names t.names, out [row out])
  ::  +take-command: POST do -- one command, in the shape a poke takes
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
    =/  cmd  (mule |.((parse-command u.jon)))
    ?:  ?=(%| -.cmd)
      (reply eyre-id 400 (as-text p.cmd))
    ;<  ~  bind:m  (apply p.cmd)
    (reply eyre-id 200 'ok')
  ::  +serve-file: one of our own mime grubs as the response, or a 404
  ::
  ::    The page is imported at build time rather than read back out of
  ::    the tree: the files ARE the service, so there is no moment where
  ::    one of them is missing and the page half-arrives.
  ::
  ++  serve-file
    |=  [eyre-id=@ta filename=@ta]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  got=(unit mime)
      ?+  filename  ~
        %'index.html'  `ui-html
        %'app.js'      `ui-js
        %'phone.js'    `ui-phone
        %'style.css'   `ui-css
        %'icon.svg'    `ui-icon
      ==
    ?~  got  (reply eyre-id 404 'Not found')
    (send-simple:http-res:io eyre-id (mime-response:http-utils u.got))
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
::  +serve-request: one request under /grubbery/nautilus.
::
::    The plan is what the bare url means, and /s/<room> is standing in one.
::    The same page serves both and reads the url. A room's name is kept
::    under /s/ so it never collides with a route: the names here are ours
::    and growing, the names under /s/ are yours.
::
++  serve-request
  |=  =rail:tarball
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  eyre-id=@ta  name.rail
  ;<  [src=@p req=inbound-request:eyre]  bind:m
    (get-state-as:io ,[src=@p inbound-request:eyre])
  ;<  our=@p  bind:m  get-our:io
  ?.  =(src our)
    ;<  ~  bind:m
      (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'Forbidden')])
    (pure:m ~)
  ::  how far it is to the shell, asked once: every road below is built
  ::  from it rather than costing a dart of its own
  ;<  base=road:tarball  bind:m  (ancestor-road:io [/ %shell] [%| /nautilus])
  =/  up=@ud  ?:(?=(%| -.base) p.p.base 0)
  =/  fc  ~(. fc up)
  =/  [site=path *]  (parse-url:http-utils url.request.req)
  =/  suffix=path  (slag (lent `path`/grubbery/nautilus) site)
  ?:  ?=([%data ~] suffix)
    (serve-ship:fc eyre-id)
  ?:  ?=([%do ~] suffix)
    (take-command:fc eyre-id request.req)
  ?:  ?=([%s @ ~] suffix)
    (serve-file:fc eyre-id 'index.html')
  (serve-file:fc eyre-id ?~(suffix 'index.html' i.suffix))
--
