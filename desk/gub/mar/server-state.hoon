::  server-state: HTTP binding registry
::
|_  st=server-state:nexus
++  grow
  |%
  ++  noun  st
  ++  json
    ^-  ^json
    %-  pairs:enjs:format
    :~  ['version' (numb:enjs:format 1)]
        ['binding-count' (numb:enjs:format ~(wyt by bindings.st))]
        :-  'bindings'
        :-  %a
        %+  turn  ~(tap by bindings.st)
        |=  [=binding:eyre handler=rail:tarball]
        %-  pairs:enjs:format
        :~  ['site' ?~(site.binding ~ s+u.site.binding)]
            ['path' s+(spat path.binding)]
            ['handler' s+(spat (snoc path.handler name.handler))]
            ['deep' b+(~(has in deep.st) binding)]
        ==
    ==
  ++  mime  [/application/json (as-octs:mimes:html (en:json:html json))]
  --
++  grab
  |%
  ::  a stored %0 is read as the live version
  ++  noun  server-state-from-noun:nexus
  --
--
