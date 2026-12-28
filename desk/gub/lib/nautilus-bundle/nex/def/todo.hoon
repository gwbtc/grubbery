::  def/todo nexus: a room's list of things to do.
::
::    Mounted by making a directory with the neck [/def %todo] anywhere
::    a room's code namespace governs. Every room that does gets its
::    own list: the nexus is the shape, the directory is the instance,
::    and nothing is shared between two of them but the code.
::
::    Tree layout:
::      /list.json   the items, in the order they were written
::      /main.sig    the poke surface: add, strike, drop, clear
::
::    The logic is lib/def/todo, which takes a list and gives one back.
::    Everything here is the part that cannot be tested without a ship:
::    reading the grub, writing it, and reading a poke.
::
/<  todo  /lib/def/todo.hoon
::  its face: the pane that draws the list and the icon the desktop and
::  the tab wear. Imported, then declared as rows below -- a file merely
::  placed beside a nexus does NOT survive its next load, because the
::  loader drops whatever the rows do not name.
::
/&  ui-js    /nex/def/todo.js
/&  ui-icon  /nex/def/todo-icon.svg
=<  ^-  nexus:nexus
    |%
    ++  on-load
      |=  =ball:tarball
      ^-  bole:tarball
      %+  spin:loader  ball
      :~  (manifest:loader 0)
          ::  the list. %fall, so a room that already has one keeps it:
          ::  the whole point is that it is the room's, not the code's
          ::
          [%fall %& [/ %'list.json'] [[/ %json] [%a ~]]]
          ::  the poke surface. A sig holds nothing; the pokes it takes
          ::  are its only input
          ::
          [%fall %& [/ %'main.sig'] [[/ %sig] ~]]
          ::  what this nexus looks like and how it opens. %over, not
          ::  %fall: these are the nexus's, not the room's, so an
          ::  improved pane reaches every instance on the next load.
          ::
          ::  The rule claims the nexus ROOT ('' matches the declaring
          ::  directory itself), so opening the todo opens the todo --
          ::  not a listing of the grubs it keeps.
          :^  %over  %&  [/ %'view.json']
          :-  [/ %json]
          %-  pairs:enjs:format
          :~  ['title' s+'todo']
              ['icon' s+'./icon.svg']
              ::  the ground the desktop draws it on. The icon is a mark,
              ::  not a picture of a tile, so the colour is said once here
              ::  rather than baked into every drawing of it.
              ['color' s+'#272b36']
              :-  'rules'
              :-  %a
              :~  %-  pairs:enjs:format
                  :~  ['match' s+'']
                      ['kind' s+'dir']
                      ['icon' s+'./icon.svg']
                      :-  'pane'
                      %-  pairs:enjs:format
                      :~  ['view' s+'todo']
                          ['script' s+'./todo.js']
                          ::  in a document of its own: a workspace frames
                          ::  the pane page for this moment, and the page
                          ::  runs the script above. The same list either
                          ::  way, and openable in a browser tab on its own.
                          ::
                          ['page' b+&]
                          ::  the list is the rendering: when it moves,
                          ::  wherever from -- this pane, another, another
                          ::  ship, a poke -- the pane is told and reads it
                          ::  again. Without this a todo only changes for
                          ::  whoever changed it.
                          ::
                          :-  'follow'
                          :-  %a
                          :~  (pairs:enjs:format ~[['road' s+'./list.json']])
                          ==
                      ==
                  ==
              ==
          ==
          [%over %& [/ %'todo.js'] [[/ %mime] ui-js]]
          [%over %& [/ %'icon.svg'] [[/ %mime] ui-icon]]
      ==
    ::
    ++  on-file
      |=  [here=rail:tarball =blot:tarball]
      ^-  spool:fiber:nexus
      |=  =prod:fiber:nexus
      =/  m  (fiber:fiber:nexus ,~)
      ^-  process:fiber:nexus
      ?+    here  stay:m
          [~ %'main.sig']
        ::  take one poke, do what it says, come back for the next
        |-
        ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
        ?.  =([/ %json] p.sage)
          ~&  >>>  [%todo-poke-not-json from=from mark=p.sage]
          $
        ::  a poke we cannot read must not take the surface down with
        ::  it: a crashed fiber nacks every later poke
        =/  cmd  (mule |.((parse-command !<(json q.sage))))
        ?:  ?=(%| -.cmd)
          ~&  >>>  [%todo-bad-poke from=from]
          ((slog p.cmd) $)
        ;<  ~  bind:m  (run-command here p.cmd)
        $
      ==
    --
|%
::  $command: what a poke asks of the list.
::
::    An index names a line by its position, which is what the page has
::    to hand. A line that moved under you is a line you did not mean,
::    so a page that has been open a while should read before it writes.
::
+$  command
  $%  [%add said=@t]
      [%strike i=@ud]
      [%drop i=@ud]
      [%clear ~]
  ==
::  +parse-command: a poke's json as a command. Crashes on anything
::  else, which the caller catches.
::
++  parse-command
  |=  jon=json
  ^-  command
  ?>  ?=([%o *] jon)
  =/  cmd=@t  (need-string (~(get by p.jon) 'cmd'))
  ?:  =('add' cmd)     [%add (need-string (~(get by p.jon) 'said'))]
  ?:  =('strike' cmd)  [%strike (need-number (~(get by p.jon) 'i'))]
  ?:  =('drop' cmd)    [%drop (need-number (~(get by p.jon) 'i'))]
  ?:  =('clear' cmd)   [%clear ~]
  !!
::
++  need-string
  |=  v=(unit json)
  ^-  @t
  ?>  ?=([~ %s *] v)
  p.u.v
::
++  need-number
  |=  v=(unit json)
  ^-  @ud
  ?>  ?=([~ %n *] v)
  (rash p.u.v dem)
::  +run-command: read the list, change it, write it back.
::
::    Read every time rather than keeping it: the grub is the list, and
::    a process that remembered one would disagree with a page that
::    wrote the file some other way.
::
++  run-command
  |=  [here=rail:tarball =command]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ::  the list beside me, not /list.json at the root: a road is relative
  ::  with an up-count (%|), the way tools.hoon reaches its own /runs
  =/  road=road:tarball  [%| (lent path.here) %& / %'list.json']
  ;<  got=(unit json)  bind:m  (peek-as:io road ,json)
  ;<  when=@da  bind:m  get-time:io
  =/  was=list-of:todo  ?~(got ~ (json-to-items u.got))
  =/  now=list-of:todo
    ?-  -.command
      %add     (add:todo was said.command when)
      %strike  (strike:todo was i.command when)
      %drop    (drop-at:todo was i.command)
      %clear   (clear-done:todo was)
    ==
  ?:  =(was now)  (pure:m ~)
  (over:io road [[/ %json] (items-to-json now)])
::  +items-to-json / +json-to-items: the list as it is kept.
::
::    An array, not an object: the order is the order you wrote them,
::    and an object would lose it.
::
::    Times go out as milliseconds since the epoch because the page is
::    the only reader and that is what a browser takes. A line written
::    before times were kept has no born, and says so with null rather
::    than a zero that would read as 1970.
::
++  items-to-json
  |=  l=list-of:todo
  ^-  json
  :-  %a
  %+  turn  l
  |=  i=item:todo
  %-  pairs:enjs:format
  :~  ['said' s+said.i]
      ['done' b+done.i]
      ['born' ?~(born.i ~ (numb:enjs:format (ms u.born.i)))]
      :-  'past'
      :-  %a
      %+  turn  past.i
      |=  c=change:todo
      %-  pairs:enjs:format
      ~[['when' (numb:enjs:format (ms when.c))] ['done' b+done.c]]
  ==
::
++  json-to-items
  |=  jon=json
  ^-  list-of:todo
  ?.  ?=([%a *] jon)  ~
  %+  murn  p.jon
  |=  j=json
  ^-  (unit item:todo)
  ?.  ?=([%o *] j)  ~
  =/  s=(unit json)  (~(get by p.j) 'said')
  ?.  ?=([~ %s *] s)  ~
  :-  ~
  :*  p.u.s
      ?=([~ %b %.y] (~(get by p.j) 'done'))
      (da (~(get by p.j) 'born'))
      (json-to-past (~(get by p.j) 'past'))
  ==
::  +json-to-past: the history as it was kept, in order.
::
::    An entry without a time is dropped: a change is a time and a state,
::    and one missing half of that says nothing.
::
++  json-to-past
  |=  v=(unit json)
  ^-  (list change:todo)
  ?.  ?=([~ %a *] v)  ~
  %+  murn  p.u.v
  |=  j=json
  ^-  (unit change:todo)
  ?.  ?=([%o *] j)  ~
  =/  w=(unit @da)  (da (~(get by p.j) 'when'))
  ?~  w  ~
  `[u.w ?=([~ %b %.y] (~(get by p.j) 'done'))]
::  +ms: a time as milliseconds since the epoch
::
++  ms
  |=  d=@da
  ^-  @ud
  (div (mul (sub d ~1970.1.1) 1.000) ~s1)
::  +da: a json number of milliseconds back as a time
::
::    +dem and not +slaw, which wants a number written with dots: this
::    parses what +numb wrote, which is bare digits.
::
++  da
  |=  v=(unit json)
  ^-  (unit @da)
  ?.  ?=([~ %n *] v)  ~
  =/  n=(unit @ud)  (rush p.u.v dem)
  ?~  n  ~
  `(add ~1970.1.1 (div (mul u.n ~s1) 1.000))
--
