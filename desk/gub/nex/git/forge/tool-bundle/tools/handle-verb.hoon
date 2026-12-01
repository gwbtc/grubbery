/<  tools     /lib/tools.hoon
/<  git-run   /lib/git-run.hoon
::  handle_verb: the forge's typed commands.
::
::  The pane sends the verb, the rest of the line untouched, and the moment
::  it was typed at. Everything the structured tools take as an argument and
::  a person would not type — which repo, which path — is read from the
::  moment here, where the forge's own tree shape is known; a client has no
::  business knowing what a .git_repo is.
::
::  It dispatches. The work lives in the same libraries the structured tools
::  call, so `git status` typed and git_cmd called cannot drift into two
::  notions of what running a command means.
::
::  /verb.json beside the forge lists these for completion. The list is for
::  completion only: a verb this handler takes still runs when it is typed,
::  listed or not, because this is the authority on what it accepts.
::
!:
^-  tool:tools
|%
++  name  'handle_verb'
++  description
  ^~  %-  crip
  ;:  weld
    "Run one of the forge's typed commands, as the explorer's : prompt "
    "sends them. Takes the verb, the rest of the line verbatim, and the "
    "moment it was typed at — the repo is read from that moment, so "
    "'git status' standing anywhere inside a repo needs no path. Verbs: "
    "git <command>, log [limit=N], repos. The answer says how to show "
    "itself: one line, many lines, or an error."
  ==
++  parameters
  ^-  (map @t parameter-def:tools)
  %-  ~(gas by *(map @t parameter-def:tools))
  :~  ['verb' [%string 'The verb, e.g. "git"']]
      ['args' [%string 'The rest of the line, verbatim, e.g. commit -m "msg"']]
      ['moment' [%string 'Where it was typed: a namespace path or @name']]
  ==
++  required  ~['verb']
++  handler
  ^-  tool-handler:tools
  =/  m  (fiber:fiber:nexus ,tool-result:tools)
  ^-  form:m
  ;<  st=tool-state:tools  bind:m  (get-state-as:io ,tool-state:tools)
  =/  get-str
    |=  [key=@t default=@t]
    ^-  @t
    =/  v  (~(get by args.st) key)
    ?.  ?=([~ %s *] v)  default
    ?:(=('' p.u.v) default p.u.v)
  =/  verb=@t    (get-str 'verb' '')
  =/  rest=@t    (get-str 'args' '')
  =/  moment=@t  (get-str 'moment' '')
  ?:  =('' verb)  (pure:m [%error 'no verb'])
  ::  A moment standing at a fold carries the trailing slash that spells one,
  ::  and +stap does not take it. Drop it: a verb is told WHERE it was typed,
  ::  and a place is the same place whether a fold or a grub sits at it.
  =/  place=@t
    =/  t=tape  (trip moment)
    =/  n=@ud  (lent t)
    ?:  =(0 n)  moment
    ?.  =('/' (rear t))  moment
    ?:  =(1 n)  '/'
    (crip (scag (dec n) t))
  ::  the moment, as a path. A verb that needs to know where it stands says
  ::  so itself; one that does not never looks.
  =/  at=(unit path)
    ?:  =('' place)  ~
    =/  got=(each path @t)  (parse-path:tools place)
    ?:(?=(%| -.got) ~ `p.got)
  ?+    verb  (pure:m [%error (cat 3 'no verb ' verb)])
      %git
    ?~  at  (pure:m [%error 'git needs a moment: stand in a repo'])
    =/  repo  (repo-of:git-run u.at)
    ?~  repo
      (pure:m [%error 'not inside a repo — git runs where a .git_repo is'])
    ?:  =('' rest)
      (pure:m [%error 'git needs a command, e.g. status'])
    ::  a read answers from the data nexus; everything that CHANGES the
    ::  repo goes through its serial queue.
    ?:  =('status' (first-word:git-run rest))
      (git-status:git-run u.repo)
    (run-git:git-run u.repo rest)
  ==
--
