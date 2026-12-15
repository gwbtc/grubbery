::  lib/shell/tiles: launcher tile classification helpers.
::
::    Separates primary user apps from foundational infrastructure and
::    system utilities ("Utilities") so normal users only see primary
::    apps on the main dashboard.
::
|%
::  +utility-desks: foundational infrastructure and system-utility
::  desk/app slugs that belong in Utilities rather than Apps
::
++  utility-desks
  ^-  (set @ta)
  %-  sy
  :~  %trunk
      %gevolut
      %nebula
      %nebulot
      %nebulote
      %gabulote
      %gabulot
      %gw-btc
      %groundwire
      %node
      %bitcoin
      %docket
      %garden
      %docs
      %silo
      %forge
      %github
      %tools
      %explorer
      %mcp
  ==
::  +bare-slug: extract the bare app or desk slug from a tile name
::
::    Strips any leading '<desk>/' path prefix and any trailing '.ext'
::    suffix (such as '.json' or '.nexus').
::
++  bare-slug
  |=  name=@ta
  ^-  @ta
  =/  raw=tape  (trip name)
  =/  last=tape
    =/  slash=(unit @ud)  (find "/" (flop raw))
    ?~  slash  raw
    (slag (sub (lent raw) u.slash) raw)
  =/  dot=(unit @ud)  (find "." last)
  ?~  dot  `@ta`(crip last)
  `@ta`(crip (scag u.dot last))
::  +normalize-kind: map a tile's name and declared kind to a launcher
::  section ('app' or 'utility')
::
::    Infrastructure kinds ('utility', 'infra', 'infrastructure',
::    'system') and known foundational desks in +utility-desks go to
::    'utility' (Utilities). Undeclared or 'other' tiles default to
::    'app' so primary apps that predate the kind field stay on the
::    main dashboard.
::
++  normalize-kind
  |=  [name=@ta raw=@t]
  ^-  @t
  ?:  ?=(?(%'utility' %'infra' %'infrastructure' %'system' %'boiler-room') raw)
    'utility'
  ?:  (~(has in utility-desks) (bare-slug name))
    'utility'
  ?:  |(=('' raw) =('other' raw))
    'app'
  raw
--
