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
  |-
  ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
  =/  jon=json  (fall (mole |.(!<(json q.sage))) *json)
  ?.  ?=([%o *] jon)  $
  =/  act=@t  (gs jon 'action')
  ::  from is a bend relative to this grub; resolve to the sender's
  ::  absolute rail
  ;<  here=rail:tarball  bind:m  get-here-abs:io
  =/  sender=rail:tarball  (resolve-bend:io here from)
  ?:  =('register' act)
    =/  name=@t  (gs jon 'name')
    ?:  =('' name)  $
    =/  shell-root=path  (snip path.here)
    ?:  &((is-reserved-name name) !(is-shell-sender shell-root path.sender))
      ~&  >>>  "%shell notifications: reserved name {(trip name)} refused for {(spud path.sender)}"
      $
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
    =/  push=?  (gb jon 'push')
    =/  metadata=(map @t json)
      =/  md=(unit json)  (~(get by p.jon) 'metadata')
      ?.(?=([~ %o *] md) ~ p.u.md)
    ;<  now=@da  bind:m  get-time:io
    ;<  eny=@uvJ  bind:m  get-entropy:io
    =/  id=@uv  (end [3 8] eny)
    ;<  ib=inbox:nib  bind:m  read-inbox
    =/  key=@da
      |-(?:((has:on-inbox:nib ib now) $(now +(now)) now))
    =/  note=notification:nib
      [id u.app sender key push ~ metadata]
    ;<  ~  bind:m  (write-inbox (put:on-inbox:nib ib key note))
    ;<  ~  bind:m
      ?.  push  (pure:(fiber:fiber:nexus ,~) ~)
      %-  send-push:io
      :^  ~  ~  ~
      :*  (md-str metadata 'title')
          (md-str metadata 'body')
          ~
          `(safe-push-url (md-str metadata 'url'))
          ~
      ==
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
  ?.  ?=([%o *] jon)  ''
  =/  v=(unit json)  (~(get by p.jon) k)
  ?.  ?=([~ %s *] v)  ''
  p.u.v
::  +gb: extract boolean flag from json object (boolean or 'true')
::
++  gb
  |=  [jon=json k=@t]
  ^-  ?
  ?.  ?=([%o *] jon)  %.n
  =/  v=(unit json)  (~(get by p.jon) k)
  ?:  ?=([~ %b *] v)  p.u.v
  ?:  ?=([~ %s *] v)  =('true' p.u.v)
  %.n
::  +md-str: extract string field from metadata map, or empty cord
::
++  md-str
  |=  [md=(map @t json) k=@t]
  ^-  @t
  =/  j=(unit json)  (~(get by md) k)
  ?.(?=([~ %s *] j) '' p.u.j)
::  +safe-push-url: allow only same-origin root-relative paths (not // or /\)
::
++  safe-push-url
  |=  url=@t
  ^-  @t
  =/  t=tape  (trip url)
  ?~  t  '/apps/grubbery'
  ?.  =('/' i.t)  '/apps/grubbery'
  ?:  &(?=(^ t.t) |(=('/' i.t.t) =('\\' i.t.t)))
    '/apps/grubbery'
  url
::
++  read-registry
  =/  m  (fiber:fiber:nexus ,(map @t json))
  ^-  form:m
  ;<  =view:nexus  bind:m
    (peek:io (cord-to-road:tarball './registry.json') ~)
  %-  pure:m
  ?.  ?=([%file *] view)  ~
  =/  j=json  (fall (mole |.(!<(json (need-vase:tarball sang.view)))) *json)
  ?.(?=([%o *] j) ~ p.j)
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
  ?.  ?=([%s *] val)  $(entries t.entries)
  =/  pax=(unit path)  (mole |.((stab key)))
  ?~  pax  $(entries t.entries)
  ?.  (is-prefix u.pax sender)  $(entries t.entries)
  =/  len=@ud  (lent u.pax)
  ?:  |(?=(~ best) (gth len len.u.best))
    $(entries t.entries, best `[len p.val])
  $(entries t.entries)
::
++  is-reserved-name
  |=  name=@t
  ^-  ?
  =/  low=@t  (cass-cord name)
  ?|  =('permissions' low)
      =('permits' low)
      =('weir' low)
      =('system' low)
      =('shell' low)
      =('grubbery' low)
  ==
::  +cass-cord: lowercase ASCII letters in a cord
::
++  cass-cord
  |=  t=@t
  ^-  @t
  (crip (cass (trip t)))
::  +is-shell-sender: true if sender lives inside shell-root outside /desks
::
++  is-shell-sender
  |=  [shell-root=path sender=path]
  ^-  ?
  ?&  (is-prefix shell-root sender)
      !(is-prefix (snoc shell-root %desks) sender)
  ==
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
