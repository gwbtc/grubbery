::  tools nexus: the tool registry + execution engine. A reusable
::  top-level nexus (neck [/ %tools]) that any nexus mounts an instance
::  of — mcp mounts one at /tools and keeps the HTTP/JSON-RPC
::  shell, delegating discovery and execution here.
::
::  Tree layout:
::    /main.sig          supervisor: accept call/cull pokes
::    /code              this instance's own code nexus, seeded by the
::                       host with a tool bundle — the tools live here,
::                       compiled; discovery is just reading it
::    /runs/{id}         a tool execution grub (mark %tool-state)
::
::  Internal API (the calls/ pattern, same as the LLM proxies):
::    - list: the host reads /code/lib/tools directly (no cache)
::    - call: subscribe to /runs/{id}, poke main.sig with
::            {id, name, arguments}; main.sig makes the run grub, the
::            run fiber executes the handler and overwrites itself with
::            the result at %done; the caller reads on news and culls.
::
::  Tools run under THIS nexus's weir. Contained by a host nexus, it is
::  bounded by the host's weir — so where you mount it IS the sandbox.
::
::  what a tool is, and how to find one in a code ball
::
/<  tools  /lib/tools.hoon  ::  the tool and tool-state types, and the naming rules that map a tool's name to its source
::  the manual
::
/&  standard  ../man/tools/standard.md  ::  served at /standard.md
=<  ^-  nexus:nexus
    |%
    ++  on-load
      |=  =ball:tarball
      ^-  bole:tarball
      %+  spin:loader  ball
      :~  (manifest:loader 0)
          ::  running a tool: a poke opens a run, and the run's own process
          ::  executes the handler and overwrites itself with the result
          ::
          [%fall %& [/ %'main.sig'] [[/ %sig] ~]]                ::  supervisor: takes the call and cull pokes
          [%fall %| /runs empty-dir:loader]                      ::  one grub per execution, %tool-state, read by the caller
          ::  where the tools are: this instance's own code nexus, seeded by
          ::  the host with a bundle. The only place they come from -- there
          ::  is no fallback to root /code, so what the host seeded is what
          ::  this instance can run
          ::
          [%fall %| /code [`[`[/ %code] ~ %.n ~] ~]]             ::  compiled tools; discovery is reading it
          ::  the manual
          ::
          [%over %& [/ %'standard.md'] [[/ %mime] standard]]     ::  how to write a tool
      ==
    ::
    ++  on-file
      |=  [here=rail:tarball =blot:tarball]
      ^-  spool:fiber:nexus
      |=  =prod:fiber:nexus
      =/  m  (fiber:fiber:nexus ,~)
      ^-  process:fiber:nexus
      =/  fc  ~(. fc [here blot])   ::  the on-file core, bound to this grub
      ?+    here  stay:m
        ::  main.sig - the supervisor
        ::
        ::    data: none. A sig holds no content; the pokes it takes are its
        ::    only input, and each is one $command
        ::
        ::      - list:  what tools are here
        ::      - call:  run one, under an id the caller chose
        ::      - cull:  forget a run the caller has read
        ::
        ::    process: runs the command and loops. A call opens the run as a
        ::    file under runs/ and stops there -- that file's own process is
        ::    what executes the handler, so nothing runs here
        ::
          [~ %'main.sig']
        ::  take one poke, run the command it names, come back for the next
        ::
        |-
        ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
        ::  one mark, json, keyed by a "cmd" field: a queued poke has to
        ::  stay hydrate-valid, and json is a mark that already exists
        ::
        ?.  =([/ %json] p.sage)
          ~&  >>>  [%tools-poke-not-json from=from mark=p.sage]
          $
        ::  soft: a poke we cannot read must not take the supervisor down
        ::  with it, since a crashed fiber nacks every later poke
        ::
        =/  cmd  (mule |.((parse-command !<(json q.sage))))
        ?:  ?=(%| -.cmd)
          ~&  >>>  [%tools-bad-poke from=from mark=p.sage]
          ((slog p.cmd) $)
        ;<  ~  bind:m
          ?-    -.p.cmd
            %list  (answer-tools:fc from)
            %call  (open-run:fc +.p.cmd)
            ::
              %cull
            ;<  err=(unit tang)  bind:m
              (cull-soft:io %| (lent path.here) %& /runs id.p.cmd)
            ?~(err (pure:m ~) (trace:io u.err))
          ==
        $
        ::  runs/<id> - one tool execution, under the id the caller chose
        ::
        ::    data: a %tool-state grub
        ::
        ::      - tool:    which tool to run
        ::      - args:    what it was called with
        ::      - step:    where the handler has got to. %done is the only
        ::                 reserved one: it means answered, and this process
        ::                 stops at it. Anything else is the handler's own,
        ::                 so a multi-step tool names its own stages and
        ::                 parks between them. A run opens at %start
        ::      - data:    a handler's own scratch, kept across its steps
        ::      - update:  the result, once there is one
        ::
        ::    process: compiles that tool out of this instance's /code, runs
        ::    its handler, and overwrites the file at %done with the result.
        ::    A tool that errors or will not build is a result like any
        ::    other. A handler that CRASHES is not: the grub bangs, the tang
        ::    lands beside the value, and nothing here writes %done -- it is
        ::    the caller's keep that learns of it
        ::
          [[%runs ~] @]
        ;<  st=tool-state:tools  bind:m  (get-state-as:io ,tool-state:tools)
        :: if already done, do nothing
        ::
        ?:  =(%done step.st)  stay:m
        ::  the tool this run names, compiled out of our own /code
        ::
        ;<  got=(each tool:tools tang)  bind:m  (build-tool:fc tool.st)
        ::  a tool that will not build is answered with its build tang: the
        ::  caller gets a result either way, never silence
        ::
        ;<  ~  bind:m
          =/  m  (fiber:fiber:nexus ,~)
          ?:  ?=(%| -.got)
            :: if compilation fails, persist the error
            ::
            (finish:fc st (error-json (render-tang:build p.got)))
          :: run the tool process and persist its result
          ::
          ;<  result=tool-result:tools  bind:m  handler.p.got
          (finish:fc st (result-json result))
        stay:m
      ==
    --
|%
::  $command: what a poke on main.sig asks for.
::
+$  command
  $%  [%list ~]
      [%cull id=@t]
      [%call id=@t name=@t args=(map @t json)]
  ==
::  +parse-command: the command a poke asks for. Crashes on anything else,
::  naming what it wanted.
::
++  parse-command
  |=  jon=json
  ^-  command
  =/  jo  ~(. jo:json-utils jon)
  ?+    (gut-string:jo 'cmd' '')  ~|(%tools-unknown-cmd !!)
      %list  [%list ~]
      %cull  [%cull (gut-string:jo 'id' '')]
      %call
    :^    %call
        (gut-string:jo 'id' '')
      (gut-string:jo 'name' '')
    =/  a=(unit json)  (get-field:jo 'arguments')
    ?.  ?=([~ %o *] a)  ~
    p.u.a
  ==
::  +error-json: a failure as a result. The shape a caller reads either
::  way, so a tool that could not be built reports like one that ran and
::  failed.
::
++  error-json
  |=  message=@t
  ^-  json
  %-  pairs:enjs:format
  :~  ['type' s+'error']
      ['message' s+message]
  ==
::  +result-json: what a handler answered, as the json a caller reads.
::  Mime comes back base64 with its media type beside it, since json
::  carries no bytes.
::
++  result-json
  |=  =tool-result:tools
  ^-  json
  ?-    -.tool-result
    %error  (error-json message.tool-result)
    ::
      %text
    %-  pairs:enjs:format
    :~  ['type' s+'text']
        ['text' s+text.tool-result]
    ==
    ::
      %mime
    %-  pairs:enjs:format
    :~  ['type' s+'mime']
        ['media_type' s+(mite-to-cord:tools p.mime.tool-result)]
        ['data' s+(en:base64:mimes:html q.mime.tool-result)]
    ==
  ==
::  +tool-schema: one tool as a protocol-neutral schema entry. The host
::  reshapes this into whatever wire format it speaks.
::
++  tool-schema
  |=  =tool:tools
  ^-  json
  %-  pairs:enjs:format
  :~  ['name' s+name.tool]
      ['description' s+description.tool]
      ['required' [%a (turn required.tool |=(f=@t s+f))]]
      :-  'parameters'
      :-  %o
      %-  ~(run by parameters.tool)
      |=  param=parameter-def:tools
      %-  pairs:enjs:format
      :~  ['type' s+`@t`type.param]
          ['description' s+description.param]
      ==
  ==
::  +fc: the fibers that reach this instance's own grubs.
::
::  Sampled on the rail the process is running at, so +walk builds every
::  road from where the fiber actually sits. An instance is mounted by its
::  host at a path it does not know, and these roads are the same whether
::  main.sig or a run is asking.
::
++  fc
  |_  [here=rail:tarball =blot:tarball]
  ::  +walk: a road to one of this instance's own grubs
  ::
  ++  walk
    |=  =lane:tarball
    ^-  road:tarball
    [%| (lent path.here) lane]
  ::  +answer-tools: the schemas of every tool this instance holds, poked
  ::  straight back to whoever asked.
  ::
  ::  A plain request and response: nothing is written anywhere, and the
  ::  listing is a live scan rather than a cache, so a tool the host seeded
  ::  a moment ago is in it.
  ::
  ++  answer-tools
    |=  =from:fiber:nexus
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    :: collect tools from our namespace
    ::
    ;<  tools=(map @t tool:tools)  bind:m  scan-tools
    :: reply to the requesting grub with a list of tools
    :: XX: this approach is deprecated: this /tools nexus may be
    ::     sandboxed such that while the poking grub may be allowed
    ::     to poke /tools, /tools may not be allowed to poke the poking grub
    ::
    %+  poke:io  (from-road:fiber:nexus from)
    [[/ %json] [%a (turn ~(val by tools) tool-schema)]]
  ::  +open-run: start a tool running, as a grub under runs/ at %start. Its
  ::  own process picks it up from there; nothing executes here.
  ::
  ::  An id already taken is left alone rather than refused: the id is the
  ::  caller's, and a repeated poke is the caller asking again for the run
  ::  it already has, not a second run.
  ::
  ++  open-run
    |=  [id=@t name=@t args=(map @t json)]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  road=road:tarball  (walk [%& /runs `@ta`id])
    ;<  exists=?  bind:m  (peek-exists:io road)
    ?:  exists  (pure:m ~)
    =/  st=tool-state:tools  [name args %start ~ ~]
    (make:io road |+[[[/ %tool-state] st] ~])
  ::  +finish: the run, answered. Overwrites itself at %done with the
  ::  result, which is the write the caller is waiting on.
  ::
  ++  finish
    |=  [st=tool-state:tools result=json]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    (replace:io `tool-state:tools`[tool.st args.st %done data.st `result])
  ::  +scan-tools: every tool compiled out of this instance's own seeded
  ::  /code/lib/tools, by name.
  ::
  ::  An instance knows exactly one set of tools: its own. There is no
  ::  fallback to root /code -- what the host seeded is what you get.
  ::  Falling back would be a /code-level affordance, not this engine's,
  ::  and scanning /apps for app-shipped tools is mcp's.
  ::
  ::  A file that will not build, or builds to something that is not a
  ::  tool, is skipped: one bad tool must not hide the rest.
  ::
  ++  scan-tools
    =/  m  (fiber:fiber:nexus ,(map @t tool:tools))
    ^-  form:m
    ;<  src=view:nexus  bind:m  (peek:io (walk [%| /code/lib/tools]) ~)
    ?.  ?=([%ball *] src)  (pure:m ~)
    =/  pairs=(list [sub=path file=@ta])  (ball-code-files:tools ~ ball.src)
    =/  result=(map @t tool:tools)  ~
    |-
    ?~  pairs  (pure:m result)
    =/  [sub=path file=@ta]  i.pairs
    ;<  res=built:nexus  bind:m
      %-  get-code-full:io
      (walk [%& (weld /code/lib/tools sub) (strip-hoon:tools file)])
    ?.  ?=(%vase -.res)  $(pairs t.pairs)
    =/  got=(each tool:tools tang)  (mule |.(!<(tool:tools vase.res)))
    ?.  ?=(%& -.got)  $(pairs t.pairs)
    $(pairs t.pairs, result (~(put by result) (derive-name:tools sub file) p.got))
  ::  +build-tool: the compiled handler a tool name refers to, out of this
  ::  instance's own seeded /code, or the tang saying why it would not
  ::  build. There is no fallback: a tool that fails to build reports that,
  ::  rather than a lookup somewhere else.
  ::
  ::  A name is never a path. A /-prefixed name would be a source road,
  ::  compiling and running whatever it named with this instance's
  ::  authority, so it is refused. A tool that lives elsewhere is reached
  ::  by call_tool.
  ::
  ++  build-tool
    |=  tool-name=@t
    =/  m  (fiber:fiber:nexus ,(each tool:tools tang))
    ^-  form:m
    ?:  =('/' (end 3 tool-name))
      (pure:m [%| ~[leaf+"tool names are not paths: {(trip tool-name)}"]])
    =/  [sub=path arm=@ta]  (name-to-place:tools tool-name)
    ;<  res=built:nexus  bind:m
      (get-code-full:io (walk [%& (weld /code/lib/tools sub) arm]))
    ?-    -.res
        %tang
      (pure:m [%| [leaf+"tool {(trip tool-name)} failed to build:" tang.res]])
        %mime
      (pure:m [%| ~[leaf+"tool {(trip tool-name)} is not hoon source"]])
        %vase
      =/  got=(each tool:tools tang)  (mule |.(!<(tool:tools vase.res)))
      ?:  ?=(%& -.got)  (pure:m [%& p.got])
      (pure:m [%| [leaf+"tool {(trip tool-name)} is not a tool:" p.got]])
    ==
  --
--