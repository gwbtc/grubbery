::  lib/git-run: put one command through a repo's serial queue and wait for
::  what it actually did.
::
::  Both the git_cmd tool and the verb handler run git, and there is one
::  notion of what running it means: poke /run.git-action with `reply` set,
::  then wait for the queue to say how it went. +poke:io returns on the
::  %pack, which means the queue CONSUMED the command, not that it ran —
::  reporting that as the outcome is the whole trap this avoids.
::
/<  tools  /lib/tools.hoon
|%
::  +run-git: the command's real outcome, or what to read when it outlives
::  the wait. A command still running is neither a success nor a failure,
::  so it says where the answer will land instead of claiming either.
::
++  run-git
  |=  [pax=path command=@t]
  =/  m  (fiber:fiber:nexus ,tool-result:tools)
  ^-  form:m
  =/  run-rd=road:tarball  [%& %& [pax %'run.git-action']]
  =/  req=json
    %-  pairs:enjs:format
    :~  ['command' s+command]
        ['reply' b+%.y]
    ==
  ;<  ~  bind:m  (poke:io run-rd [[/ %json] req])
  ::  +with-timeout takes [wire time computation], so it is applied with
  ::  parens. Under-applied it leaves the take unarmed, the queue's reply
  ::  lands on a fiber with no handler, and the tool waits out its own
  ::  timeout with the answer sitting undelivered.
  =/  waiting
    =/  m  (fiber:fiber:nexus ,sage:tarball)
    ^-  form:m
    ;<  [* =sage:tarball]  bind:m  take-poke-from:io
    (pure:m sage)
  ;<  rep=(unit sage:tarball)  bind:m
    ((with-timeout:io sage:tarball) /git-run ~m5 waiting)
  ?~  rep
    %-  pure:m
    :-  %text
    (cat 3 'still running: read /run.git-action for the outcome — ' command)
  =/  jon=json  (fall (mole |.(!<(json q.u.rep))) *json)
  =/  obj=(map @t json)  ?:(?=(%o -.jon) p.jon ~)
  =/  msg=@t
    =/  got  (~(get by obj) 'message')
    ?.(?=([~ %s *] got) '(no message)' p.u.got)
  =/  ok=?
    =/  got  (~(get by obj) 'ok')
    ?=([~ %b %.y] got)
  ?.  ok  (pure:m [%error msg])
  (pure:m [%text msg])
::  +repo-of: the repo a path is standing in — the prefix up to and
::  including its <name>.git_repo segment. ~ when the path is not inside
::  one, which is what lets a verb say so rather than guessing a repo.
::
++  repo-of
  |=  pax=path
  ^-  (unit path)
  =/  ends-repo
    |=  seg=@ta
    ^-  ?
    =/  t=tape  (trip seg)
    =/  n=@ud  (lent t)
    ?&((gte n 9) =(".git_repo" (slag (sub n 9) t)))
  =|  seen=path
  |-  ^-  (unit path)
  ?~  pax  ~
  =/  here  (snoc seen i.pax)
  ?:((ends-repo i.pax) `here $(pax t.pax, seen here))
--
