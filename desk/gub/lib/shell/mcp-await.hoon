::  lib/shell/mcp-await: wait for a tool run to finish, and say what it said.
::
::  A tool that rejects its arguments finishes INSIDE the poke that starts
::  it, so its %done is written before a watcher armed afterwards is
::  listening. Nothing wakes that watcher again, so waiting first answers a
::  slow run and never answers a fast one — which is every "missing
::  required argument" in every tool, arriving as a timeout instead of a
::  sentence.
::
::  So: read the run, and only wait when it is genuinely unfinished.
::
::  It hands back the update itself rather than the state holding it. The
::  caller wants the json; taking the state would make it prove all over
::  again that the update is there, and that proof is exactly what a bind
::  does not carry.
::
/<  tools  /lib/tools.hoon
|%
::  +await-done: the finished run's update. Loops until the grub says
::  %done and carries one.
::
++  await-done
  |=  [=road:tarball wire=path]
  =/  m  (fiber:fiber:nexus ,json)
  ^-  form:m
  |-
  ;<  =view:nexus  bind:m  (peek:io road ~)
  ::  a handler that crashed bangs the run, and nothing will ever write
  ::  %done: the bang is the answer
  ?:  ?=([%file * * ^] view)
    %-  pure:m
    %-  pairs:enjs:format
    :~  ['type' s+'error']
        :-  'message'
        =/  lines=(list @t)
          (turn (flop u.bang.view) |=(=tank (crip ~(ram re tank))))
        s+(rap 3 (join '\0a' `(list @t)`['the tool crashed:' lines]))
    ==
  =/  st=tool-state:tools
    ?.  ?=([%file *] view)  *tool-state:tools
    =/  got  (mole |.(!<(tool-state:tools (need-vase:tarball sang.view))))
    ?~(got *tool-state:tools u.got)
  ::  each test stays a bare one on the face: that is what proves the
  ::  update is there by the time it is read
  ?.  =(%done step.st)
    ;<  ~  bind:m  (await-news wire)
    $
  ?~  update.st
    ;<  ~  bind:m  (await-news wire)
    $
  (pure:m u.update.st)
::  +await-news: news on .wire, or five seconds, whichever comes first.
::  A bang sends no news to the run's keepers, so a crashed run is
::  found only by reading it again.
::
++  await-news
  |=  wire=path
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  *  bind:m
    %^  (with-timeout:io ,wave:nexus)  /await-poll  ~s5
    (take-news:io wire)
  (pure:m ~)
--
