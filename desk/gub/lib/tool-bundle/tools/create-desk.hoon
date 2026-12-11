/<  tools  /lib/tools.hoon
::  create-desk: create a /desk syncer under /apps/shell/desks/.
::
!:
^-  tool:tools
|%
++  name  'create_desk'
++  description
  ^~  %-  crip
  ;:  weld
    "Create a new /desk syncer in /apps/shell/desks/. It syncs from "
    "a source code dir already in the namespace and deploys it. Provide "
    "source (~ship/path or /local/path — e.g. a git_repo's /data/tree/code)."
  ==
++  parameters
  ^-  (map @t parameter-def:tools)
  %-  ~(gas by *(map @t parameter-def:tools))
  :~  ['name' [%string 'App name (e.g. "myapp") — becomes /apps/shell/desks/myapp.desk']]
      ['source' [%string 'Source path (e.g. "~nec/apps/counter" or "/local/path")']]
  ==
++  required  ~['name']
++  handler
  ^-  tool-handler:tools
  =/  m  (fiber:fiber:nexus ,tool-result:tools)
  ^-  form:m
  ;<  st=tool-state:tools  bind:m  (get-state-as:io ,tool-state:tools)
  =/  nam=(unit @t)  (~(deg jo:json-utils [%o args.st]) /name so:dejs:format)
  ?~  nam  (pure:m [%error 'Missing required argument: name'])
  =/  app-name=@ta  u.nam
  =/  dir-name=@ta  (cat 3 app-name '.desk')
  =/  dir-path=path  /apps/shell/desks/[dir-name]
  =/  app-weir=(unit weir:nexus)
    `[make=~ poke=(sy ~[[%& %| /]]) peek=(sy ~[[%& %| /]])]
  =/  =bole:tarball  [`[`[/ %desk] app-weir %.n ~] ~]
  ;<  exists=?  bind:m  (peek-exists:io [%& %| dir-path])
  ?:  exists
    (pure:m [%error (crip "{(trip dir-name)} already exists")])
  ;<  ~  bind:m  (make:io [%& %| dir-path] &+bole)
  =/  source=(unit @t)  (~(deg jo:json-utils [%o args.st]) /source so:dejs:format)
  ::  source.json is what the desk follows; a desk without one is
  ::  standalone and waits for that poke, so there is nothing to send
  ::
  ;<  ~  bind:m
    ?~  source  (pure:(fiber:fiber:nexus ,~) ~)
    %+  poke:io  [%& %& dir-path %'source.json']
    [[/ %json] (pairs:enjs:format ~[['code' s+u.source]])]
  ::  tell it where it is: a desk does not ask the kernel. A write, not
  ::  a poke: where.json has no process, and a poke at one bangs the run
  ::
  ;<  ~  bind:m
    (put:io [%& %& dir-path %'where.json'] [[/ %json] s+(crip (spud dir-path))])
  =/  msg=tape
    ?~  source  "Created {(trip dir-name)}"
    "Created {(trip dir-name)} syncing {(trip u.source)}"
  (pure:m [%text (crip msg)])
--
