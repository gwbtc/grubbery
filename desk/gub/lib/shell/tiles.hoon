::  lib/shell/tiles: launcher tile classification helpers.
::
::    Separates primary user apps from foundational infrastructure and
::    system utilities (the "Boiler Room") so normal users only see
::    primary apps on the main dashboard.
::
|%
::  +boiler-room-desks: foundational infrastructure and system-utility
::  desk/app slugs that belong in the Boiler Room rather than Apps
::
++  boiler-room-desks
  ^-  (set @ta)
  %-  sy
  :~  %trunk
      %nebula
      %nebulot
      %nebulote
      %gabulote
      %gabulot
      %webterm
      %terminal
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
::    Infrastructure kinds ('utility', 'boiler-room', 'infra',
::    'infrastructure', 'system') and known foundational desks in
::    +boiler-room-desks go to 'utility' (the Boiler Room). Undeclared
::    or 'other' tiles default to 'app' so primary apps that predate
::    the kind field stay on the main dashboard.
::
++  normalize-kind
  |=  [name=@ta raw=@t]
  ^-  @t
  ?:  ?=(?(%'utility' %'boiler-room' %'infra' %'infrastructure' %'system') raw)
    'utility'
  ?:  (~(has in boiler-room-desks) (bare-slug name))
    'utility'
  ?:  |(=('' raw) =('other' raw))
    'app'
  raw
--
