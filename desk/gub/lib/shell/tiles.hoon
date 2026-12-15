::  lib/shell/tiles: launcher tile classification helpers.
::
::    Separates primary user apps from foundational infrastructure and
::    system utilities ("Utilities") so normal users only see primary
::    apps on the main dashboard.
::
::    Three sources, in order. The user's own choice, from the tile
::    menu, kept in tile-kinds.json. Then what the tile says it is:
::    every tile this shell ships declares kind+s+'utility' in its
::    constructor, and an app under /apps declares one in its
::    tile.json. Then 'app', because a thing you open is an app until
::    something says otherwise.
::
::    A docket desk can do neither: its desk.docket-0 has no kind
::    field, and +docket-tile has nothing to pass but 'app'. The user
::    places those, which is why the choice comes first and why no
::    list of desk names lives here. A list in source is one ship's
::    installs shipped to every ship, where nothing can check a name
::    against a desk and a wrong one looks exactly like a right one.
::
|%
::  +kinds: the sections a tile can sit in. A write of anything else is
::  refused, so a bad pick can never strand a tile in a section the
::  launcher does not render.
::
++  kinds  ^-((set @t) (sy ~['app' 'utility']))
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
::  +tile-picks: the ship's tile-kinds.json as a map. An object of
::  slug -> section; a value that is not a section this launcher
::  renders is dropped, so a hand-edited file cannot hide a tile.
::
++  tile-picks
  |=  jon=json
  ^-  (map @ta @t)
  ?.  ?=([%o *] jon)  ~
  %-  ~(gas by *(map @ta @t))
  %+  murn  ~(tap by p.jon)
  |=  [k=@t v=json]
  ^-  (unit [@ta @t])
  ?.  ?=([%s *] v)  ~
  ?.  (~(has in kinds) p.v)  ~
  ?:  =('' k)  ~
  `[(bare-slug k) p.v]
::  +place: where a tile sits, the user's pick over what it says it is.
::  Applied once over the assembled list, so classification stays a
::  question about the tile and placement stays a question about the
::  user.
::
++  place
  |=  [name=@ta kind=@t picks=(map @ta @t)]
  ^-  @t
  (fall (~(get by picks) (bare-slug name)) kind)
::  +normalize-kind: map a tile's name and declared kind to a launcher
::  section ('app' or 'utility')
::
::    The infrastructure kinds ('utility', 'infra', 'infrastructure',
::    'system') go to 'utility'. Undeclared or 'other' tiles default to
::    'app' so primary apps that predate the kind field stay on the
::    main dashboard. What the user makes of that is +place.
::
++  normalize-kind
  |=  [name=@ta raw=@t]
  ^-  @t
  ?:  ?=(?(%'utility' %'infra' %'infrastructure' %'system' %'boiler-room') raw)
    'utility'
  ?:  |(=('' raw) =('other' raw))
    'app'
  raw
--
