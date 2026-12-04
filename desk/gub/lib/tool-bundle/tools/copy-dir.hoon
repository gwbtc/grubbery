/<  tools  /lib/tools.hoon
::  copy-dir: copy a directory within the grubbery ball
::
!:
=>
|%
::  +code-bole: a source tree (raw git mime) prepared as one bole for a make
::  into a /code dir -- every .hoon mime file rewritten to a %hoon blot
::  (build-code ignores a mime .hoon), publisher necks and weirs stripped
::  from every level (they are the source's governance, not the copy's). A
::  bundle dir (bundle or *-bundle) is DATA the nexus /&-imports, not code of
::  this namespace, so its files stay mime.
::
++  code-bole
  |=  b=ball:tarball
  ^-  bole:tarball
  (strip-nested (hoonify-bole (ball-to-bole:tarball b) %.n))
++  strip-nested
  |=  bol=bole:tarball
  ^-  bole:tarball
  =?  fil.bol  ?=(^ fil.bol)  `u.fil.bol(neck ~, weir ~)
  %=    bol
      dir
    %-  ~(run by dir.bol)
    |=  kid=bole:tarball
    (strip-nested kid)
  ==
++  is-bundle-dir
  |=  seg=@ta
  ^-  ?
  =/  t=tape  (trip seg)
  =/  len=@ud  (lent t)
  ?|  =("bundle" t)
      &((gth len 7) =("-bundle" (slag (sub len 7) t)))
  ==
++  hoonify-bole
  |=  [bol=bole:tarball bundled=?]
  ^-  bole:tarball
  =?  fil.bol  &(!bundled ?=(^ fil.bol))
    =/  p=pulp:tarball  u.fil.bol
    =.  contents.p
      %-  ~(urn by contents.p)
      |=  [name=@ta [=bask:tarball gain=?]]
      [(hoonify-bask name bask) gain]
    `p
  =/  kids=(map @ta bole:tarball)
    %-  ~(urn by dir.bol)
    |=([k=@ta kid=bole:tarball] (hoonify-bole kid |(bundled (is-bundle-dir k))))
  bol(dir kids)
++  hoonify-bask
  |=  [name=@ta =bask:tarball]
  ^-  bask:tarball
  =/  t=tape  (trip name)
  ?.  ?&  (gth (lent t) 5)
          =(".hoon" (slag (sub (lent t) 5) t))
          =([/ %mime] p.bask)
      ==
    bask
  =/  mim=(unit mime)  ((soft mime) q.bask)
  ?~  mim  bask
  [[/ %hoon] `@t`(crip (trip q.q.u.mim))]
--
^-  tool:tools
|%
++  name  'copy_dir'
++  description  'Copy a directory and all its contents within the grubbery ball. Source and destination are absolute paths. With code_nexus, the destination is sealed as a %code nexus: raw-mime .hoon files (a git source tree) are rewritten to %hoon blots so the copy compiles.'
++  parameters
  ^-  (map @t parameter-def:tools)
  %-  ~(gas by *(map @t parameter-def:tools))
  :~  ['src' [%string 'Source directory path (e.g. "/code/lib/nex")']]
      ['dst' [%string 'Destination directory path (e.g. "/claw.claw_app/agents/testing/apps/code/lib/nex")']]
      ['code_nexus' [%boolean 'Seal the destination as a %code nexus: rewrite raw-mime .hoon files to %hoon blots so a git source tree copies in buildable (default: false)']]
  ==
++  required  ~['src' 'dst']
++  handler
  ^-  tool-handler:tools
  =/  m  (fiber:fiber:nexus ,tool-result:tools)
  ^-  form:m
  ;<  st=tool-state:tools  bind:m  (get-state-as:io ,tool-state:tools)
  =/  src=(unit @t)  (~(deg jo:json-utils [%o args.st]) /src so:dejs:format)
  =/  dst=(unit @t)  (~(deg jo:json-utils [%o args.st]) /dst so:dejs:format)
  ?~  src  (pure:m [%error 'Missing required argument: src'])
  ?~  dst  (pure:m [%error 'Missing required argument: dst'])
  =/  as-code=?
    =/  p  (~(get jo:json-utils [%o args.st]) /'code_nexus')
    ?~  p  %.n
    ?+  u.p  %.n
      [%b *]  p.u.p
    ==
  =/  src-road=road:tarball  [%& %| (stab u.src)]
  =/  dst-road=road:tarball  [%& %| (stab u.dst)]
  ::  read source directory
  ;<  =view:nexus  bind:m  (peek:io src-road ~)
  ?.  ?=([%ball *] view)
    (pure:m [%error (crip "Source not found or not a directory: {(trip u.src)}")])
  ::  the bole to make: a plain mirror, or -- with code_nexus -- the tree
  ::  hoonified and sealed as a %code nexus, so build-code compiles the copy
  =/  bol=bole:tarball
    ?.  as-code  (ball-to-bole:tarball ball.view)
    =/  hooned=bole:tarball  (code-bole ball.view)
    =/  root=pulp:tarball  (fall fil.hooned `pulp:tarball`[~ ~ %.n ~])
    hooned(fil `root(neck `[/ %code], weir `[~ ~ ~]))
  ;<  ~  bind:m  (make:io dst-road &+bol)
  (pure:m [%text (crip "Copied {(trip u.src)} -> {(trip u.dst)}{?:(as-code " (as %code)" "")}")])
--
