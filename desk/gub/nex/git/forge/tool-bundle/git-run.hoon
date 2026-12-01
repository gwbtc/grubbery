::  lib/git-run: put one command through a repo's serial queue and wait for
::  what it actually did.
::
::  Both the git_cmd tool and the verb handler run git, and there is one
::  notion of what running it means: poke /run.git-action with `reply` set,
::  then wait for the queue to say how it went. +poke:io returns on the
::  %pack, which means the queue CONSUMED the command, not that it ran —
::  reporting that as the outcome is the whole trap this avoids.
::
::  The queue is for commands that CHANGE the repo. A command that only
::  reads it reads the data nexus's own view instead, which is already
::  built and already current: putting a read in the serial queue would
::  make it wait behind a push for an answer that was sitting there.
::
/<  tools  /lib/tools.hoon
|%
::  +first-word: the command word of a command line, e.g. `status` from
::  `status`, `commit` from `commit -m "msg"`. What picks the route.
::
++  first-word
  |=  txt=@t
  ^-  @t
  =/  t=tape  (trip txt)
  =/  i=(unit @ud)  (find " " t)
  ?~(i txt (crip (scag u.i t)))
::  +git-status: the repo's status, as git prints it. Reads the data
::  nexus's status and current views; absent means the repo has not been
::  read yet, which is a different thing from a clean tree and says so.
::
++  git-status
  |=  repo=path
  =/  m  (fiber:fiber:nexus ,tool-result:tools)
  ^-  form:m
  =/  ui=path  (weld repo /data/ui)
  ;<  status=(unit json)  bind:m
    (peek-as:io [%& %& [ui %'status.json']] ,json)
  ;<  cur=(unit json)  bind:m
    (peek-as:io [%& %& [ui %'current.json']] ,json)
  ?~  status
    (pure:m [%error 'no status built yet for this repo'])
  =/  obj=(map @t json)  ?:(?=([%o *] u.status) p.u.status ~)
  ::  one status group as [path state] rows. A row that is not shaped
  ::  like a row is dropped rather than rendered as a blank line.
  =/  group
    |=  key=@t
    ^-  (list [pax=@t st=@t])
    =/  got=(unit json)  (~(get by obj) key)
    ?.  ?=([~ %a *] got)  ~
    %+  murn  p.u.got
    |=  j=json
    ^-  (unit [@t @t])
    ?.  ?=([%o *] j)  ~
    =/  p=(unit json)  (~(get by p.j) 'path')
    =/  s=(unit json)  (~(get by p.j) 'status')
    ?.  ?=([~ %s *] p)  ~
    ?.  ?=([~ %s *] s)  ~
    `[p.u.p p.u.s]
  =/  branch=@t
    ?~  cur  ''
    ?.  ?=([%o *] u.cur)  ''
    =/  got=(unit json)  (~(get by p.u.cur) 'branch')
    ?.(?=([~ %s *] got) '' p.u.got)
  ::  the rendering is cords throughout. A tape is a recursive list, and
  ::  joining the types a wet +weld and +zing infer over one fuse-loops;
  ::  +rap takes atoms and there is nothing to reach through.
  =/  pad
    |=  st=@t
    ^-  @t
    =/  n=@ud  (met 3 st)
    (cat 3 st (crip (reap (sub 10 (min 10 n)) ' ')))
  =/  section
    |=  [title=@t rows=(list [pax=@t st=@t])]
    ^-  @t
    ?~  rows  ''
    %+  rap  3
    :-  (rap 3 ~['\0a' title ':\0a'])
    ^-  (list @t)
    %+  turn  rows
    |=  [pax=@t st=@t]
    (rap 3 ~['  ' (pad st) pax '\0a'])
  =/  head=@t
    ?:(=('' branch) 'detached HEAD' (cat 3 'On branch ' branch))
  =/  body=@t
    %+  rap  3
    ^-  (list @t)
    :~  (section 'Changes to be committed' (group 'staged'))
        (section 'Changes not staged for commit' (group 'unstaged'))
        (section 'Untracked files' (group 'untracked'))
    ==
  %-  pure:m
  :-  %text
  ?:  =('' body)
    (cat 3 head '\0anothing to commit, working tree clean')
  (cat 3 head body)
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
