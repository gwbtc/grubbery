::  lib/shell/notifications: the notifications inbox, a service of the shell.
::
::  A human-addressed message bus. Applications register a name, then
::  send notifications; the inbox owns delivery (push) and ack
::  tracking; payloads are opaque jobjs (title/body/url are
::  conventions, not protocol). Senders find it by NAME: the /sys/link
::  entry `notifications` points at the shell's /notifications directory, so
::  @notifications/main.sig is the poke target, as it always was.
::
::    <shell>/notifications/main.sig       pokes: register / notify / ack / clear
::    <shell>/notifications/registry.json  { "<abs path of registrant dir>": "app" }
::                                 a registrant covers its whole subtree
::    <shell>/notifications/inbox.inbox    one mop of notifications, newest first;
::                                 ack is a state flip inside it
::    <shell>/notifications/pending.json   ids owed a banner, emptied when the
::                                 window closes
::
::  Every road below is relative to the serving grub, so the service
::  reads and writes only its own directory wherever the shell lives.
::
/<  nib  /lib/inbox.hoon
|%
::  +serve: the main.sig loop. Takes pokes forever; a malformed poke is
::  skipped, never fatal.
::
++  serve
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ::  a batch open when the ship went down is still owed its banner, and
  ::  the timer did not survive. The pending list did, so re-arm from it
  ::  before taking anything: otherwise that batch waits for the next
  ::  notify, and on a quiet ship that is a long time.
  ::
  ;<  ib=inbox:nib  bind:m  read-inbox
  ;<  ids=(list @uv)  bind:m  read-pending
  ;<  now=@da  bind:m  get-time:io
  ;<  ~  bind:m  (arm-batch ib ids now)
  |-
  ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
  ::  a wake is the batch window closing, not a poke to read: its body is
  ::  the wire, so it must be caught before anything parses json.
  ::
  ?:  =([/ %timer-wake] p.sage)
    =/  wak=(unit path)  (mole |.(!<(path q.sage)))
    ?.  ?=([~ %batch *] wak)  $
    ;<  ~  bind:m  flush
    $
  =/  jon=json  (fall (mole |.(!<(json q.sage))) *json)
  ?.  ?=(%o -.jon)  $
  =/  act=@t  (gs jon 'action')
  ::  from is a bend relative to this grub; resolve to the sender's
  ::  absolute rail
  ;<  here=rail:tarball  bind:m  get-here-abs:io
  =/  sender=rail:tarball  (resolve-bend:io here from)
  ?:  =('register' act)
    =/  name=@t  (gs jon 'name')
    ?:  =('' name)  $
    ;<  reg=(map @t json)  bind:m  read-registry
    =/  key=@t  (crip (spud path.sender))
    ;<  ~  bind:m  (write-registry (~(put by reg) key s+name))
    $
  ?:  =('notify' act)
    ;<  reg=(map @t json)  bind:m  read-registry
    =/  app=(unit @t)  (lookup-app reg path.sender)
    ?~  app
      ~&  >>>  "%shell notifications: unregistered sender {(spud path.sender)}"
      $
    =/  metadata=(map @t json)
      =/  md=(unit json)  (~(get by p.jon) 'metadata')
      ?.(?=([~ %o *] md) ~ p.u.md)
    ;<  now=@da  bind:m  get-time:io
    ;<  eny=@uvJ  bind:m  get-entropy:io
    =/  id=@uv  (end [3 8] eny)
    ;<  ib=inbox:nib  bind:m  read-inbox
    =/  key=@da
      |-(?:((has:on-inbox:nib ib now) $(now +(now)) now))
    ::  push records what was sent, so it starts false and the flush sets
    ::  it. What is OWED a banner is the pending list, written here and
    ::  emptied there -- a durable grub, so a restart keeps the batch.
    ::
    =/  note=notification:nib
      [id u.app sender key | ~ metadata]
    =/  ib=inbox:nib  (put:on-inbox:nib ib key note)
    ;<  ~  bind:m  (write-inbox ib)
    ;<  ids=(list @uv)  bind:m  read-pending
    =/  ids=(list @uv)  (snoc ids id)
    ;<  ~  bind:m  (write-pending ids)
    ;<  ~  bind:m  (arm-batch ib ids now)
    $
  ?:  =('ack' act)
    =/  id=(unit @uv)  (slaw %uv (gs jon 'id'))
    ?~  id  $
    ;<  now=@da  bind:m  get-time:io
    ;<  ib=inbox:nib  bind:m  read-inbox
    =/  hit=(unit [key=@da n=notification:nib])  (find-note ib u.id)
    ?~  hit  $
    ;<  ~  bind:m
      (write-inbox (put:on-inbox:nib ib key.u.hit n.u.hit(mack `now)))
    $
  ::  every unacked note, acked at one time. The page can ask for a hundred
  ::  of these at once -- marking a long list read is one gesture -- and a
  ::  hundred pokes is a hundred requests against an origin a browser gives
  ::  six connections. One poke, one read, one write.
  ::
  ?:  =('ack-all' act)
    ;<  now=@da  bind:m  get-time:io
    ;<  ib=inbox:nib  bind:m  read-inbox
    ::  rebuilt rather than put to a key at a time: it is one write either
    ::  way, and a put apiece is a rebalance apiece for a tree about to be
    ::  written whole
    =/  ib=inbox:nib
      %+  gas:on-inbox:nib  *inbox:nib
      %+  turn  (tap:on-inbox:nib ib)
      |=  [key=@da n=notification:nib]
      ^-  [@da notification:nib]
      ?^  mack.n  [key n]
      [key n(mack `now)]
    ;<  ~  bind:m  (write-inbox ib)
    $
  ?:  =('clear' act)
    =/  id=(unit @uv)  (slaw %uv (gs jon 'id'))
    ?~  id  $
    ;<  ib=inbox:nib  bind:m  read-inbox
    =/  hit=(unit [key=@da n=notification:nib])  (find-note ib u.id)
    ?~  hit  $
    ;<  ~  bind:m
      (write-inbox +:(del:on-inbox:nib ib key.u.hit))
    $
  $
++  gs
  |=  [jon=json k=@t]
  ^-  @t
  ?.  ?=(%o -.jon)  ''
  (fall (bind (~(get by p.jon) k) |=(=json ?>(?=(%s -.json) p.json))) '')
::
++  md-str
  |=  [md=(map @t json) k=@t]
  ^-  @t
  =/  j=(unit json)  (~(get by md) k)
  ?.(?=([~ %s *] j) '' p.u.j)
::
::  +window: how long a notification is held so a burst can coalesce
::
::    Short enough that one notification still arrives as itself, long
::    enough that a desk waking up and asking for forty permissions is
::    one banner. Waiting drops nothing: the window only decides how
::    many notes a banner covers, never whether one is sent.
::
++  window  ~s10
::  +owed: the notifications waiting on the open window, oldest first
::
::    The pending list names them. Reading the batch out of the inbox
::    instead -- every note not yet pushed -- cannot work: push is a
::    record of what was sent, and every note written before the service
::    owned delivery holds false meaning "was not sent", so the first
::    run on a ship with any history would collect all of it into one
::    banner. A list that starts empty has no history to find.
::
::    An id with no note is one cleared since: dropped, not an error.
::
++  owed
  |=  [ib=inbox:nib ids=(list @uv)]
  ^-  (list [key=@da n=notification:nib])
  %+  sort  (murn ids |=(i=@uv (find-note ib i)))
  |=  [a=[key=@da n=notification:nib] b=[key=@da n=notification:nib]]
  (lth key.a key.b)
::  +read-pending: the ids owed a banner
::
++  read-pending
  =/  m  (fiber:fiber:nexus ,(list @uv))
  ^-  form:m
  ;<  =view:nexus  bind:m
    (peek:io (cord-to-road:tarball './pending.json') ~)
  %-  pure:m
  ?.  ?=([%file *] view)  ~
  =/  j=json  (fall (mole |.(!<(json (need-vase:tarball sang.view)))) *json)
  ?.  ?=([%a *] j)  ~
  %+  murn  p.j
  |=(e=json ?.(?=([%s *] e) ~ (slaw %uv p.e)))
::  +write-pending: replace the pending list
::
++  write-pending
  |=  ids=(list @uv)
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  %+  over:io  (cord-to-road:tarball './pending.json')
  :-  [/ %json]
  `json`[%a (turn ids |=(i=@uv `json`s+(scot %uv i)))]
::  +arm-batch: set the timer that closes the open window
::
++  arm-batch
  |=  [ib=inbox:nib ids=(list @uv) now=@da]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  due=(list [key=@da n=notification:nib])  (owed ib ids)
  ?~  due  (pure:m ~)
  ::  anchored to the OLDEST note owed and never to now: a steady
  ::  stream of notifications would otherwise push the deadline ahead
  ::  of itself forever and nothing would ever banner. Setting the same
  ::  wire again replaces the pending timer, so re-arming on every
  ::  notify costs nothing and needs no record of what is already set.
  ::
  =/  at=@da  (add key.i.due window)
  (set-timer:io /batch ?:((lth at now) now at))
::  +flush: one banner for everything the window collected
::
++  flush
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  ib=inbox:nib  bind:m  read-inbox
  ;<  ids=(list @uv)  bind:m  read-pending
  ?~  ids  (pure:m ~)
  ::  the window is closing, so the list empties whatever comes of it:
  ::  an id whose note was cleared meanwhile leaves nothing to banner
  ::  and must still not be carried into the next window.
  ::
  ;<  ~  bind:m  (write-pending ~)
  =/  due=(list [key=@da n=notification:nib])  (owed ib ids)
  ?~  due  (pure:m ~)
  ::  written as told BEFORE the send: nothing retries a push, so a note
  ::  left false after a failed send would be collected again by the
  ::  next window and the reader would hear the same thing twice.
  ::
  =/  told=inbox:nib
    =/  rest=(list [key=@da n=notification:nib])  due
    =/  acc=inbox:nib  ib
    |-  ^-  inbox:nib
    ?~  rest  acc
    $(rest t.rest, acc (put:on-inbox:nib acc key.i.rest n.i.rest(push &)))
  ;<  ~  bind:m  (write-inbox told)
  =/  one=notification:nib  n.i.due
  =/  many=?  ?=(^ t.due)
  ::  a lone notification banners as itself; a batch says how many and
  ::  names them, and points at the inbox because it has no one place.
  ::
  =/  title=@t
    ?.  many  (md-str metadata.one 'title')
    (crip "{<(lent due)>} notifications")
  =/  body=@t
    ?.  many  (md-str metadata.one 'body')
    %-  crip
    =/  rest=(list [key=@da n=notification:nib])  due
    |-  ^-  tape
    ?~  rest  ""
    =/  this=tape  (trip (md-str metadata.n.i.rest 'title'))
    ?~  t.rest  this
    :(weld this ", " $(rest t.rest))
  =/  url=@t  ?:(many '' (md-str metadata.one 'url'))
  %-  send-push:io
  :^  ~  ~  ~
  :*  title
      body
      ~
      ?:(=('' url) `'/apps/grubbery' `url)
      ~
  ==
::
++  read-registry
  =/  m  (fiber:fiber:nexus ,(map @t json))
  ^-  form:m
  ;<  =view:nexus  bind:m
    (peek:io (cord-to-road:tarball './registry.json') ~)
  %-  pure:m
  ?.  ?=([%file *] view)  ~
  =/  j=json  (fall (mole |.(!<(json (need-vase:tarball sang.view)))) *json)
  ?.(?=(%o -.j) ~ p.j)
::
++  write-registry
  |=  reg=(map @t json)
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  (over:io (cord-to-road:tarball './registry.json') [[/ %json] `json`[%o reg]])
::  +lookup-app: longest registered path-prefix of the sender wins: a
::  registrant covers its subtree
::
++  lookup-app
  |=  [reg=(map @t json) sender=path]
  ^-  (unit @t)
  =/  best=(unit [len=@ud name=@t])  ~
  =/  entries  ~(tap by reg)
  |-
  ?~  entries
    ?~(best ~ `name.u.best)
  =/  [key=@t val=json]  i.entries
  ?.  ?=(%s -.val)  $(entries t.entries)
  =/  pax=(unit path)  (mole |.((stab key)))
  ?~  pax  $(entries t.entries)
  ?.  (is-prefix u.pax sender)  $(entries t.entries)
  =/  len=@ud  (lent u.pax)
  ?:  |(?=(~ best) (gth len len.u.best))
    $(entries t.entries, best `[len p.val])
  $(entries t.entries)
::
++  is-prefix
  |=  [pre=path pax=path]
  ^-  ?
  |-
  ?~  pre  %.y
  ?~  pax  %.n
  ?.  =(i.pre i.pax)  %.n
  $(pre t.pre, pax t.pax)
::
++  read-inbox
  =/  m  (fiber:fiber:nexus ,inbox:nib)
  ^-  form:m
  ;<  =view:nexus  bind:m
    (peek:io (cord-to-road:tarball './inbox.inbox') ~)
  %-  pure:m
  ?.  ?=([%file *] view)  *inbox:nib
  (fall (mole |.(!<(inbox:nib (need-vase:tarball sang.view)))) *inbox:nib)
::
++  write-inbox
  |=  ib=inbox:nib
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  (over:io (cord-to-road:tarball './inbox.inbox') [[/ %inbox] ib])
::
++  find-note
  |=  [ib=inbox:nib id=@uv]
  ^-  (unit [key=@da n=notification:nib])
  =/  entries=(list [key=@da n=notification:nib])  (tap:on-inbox:nib ib)
  |-
  ?~  entries  ~
  ?:  =(id id.n.i.entries)  `i.entries
  $(entries t.entries)
--
