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
  ?:  ?=(?(%'utility' %'boiler-room' %'infra' %'infrastructure' %'system') raw)
    'utility'
  ?:  |(=('' raw) =('other' raw))
    'app'
  raw
::  +tile-vis: user visibility overrides for launcher tiles.
::    hide: explicitly hidden by user
::    show: explicitly unhidden by user (overrides default-hidden on suspended apps)
::
+$  tile-vis  [hide=(set @t) show=(set @t)]
::
++  json-str-set
  |=  items=(list json)
  ^-  (set @t)
  %-  silt
  (murn items |=(j=json ?:(?=([%s *] j) `p.j ~)))
::  +parse-tile-vis: read legacy array ["a","b"] or {"hide":[...],"show":[...]}
::
++  parse-tile-vis
  |=  hv=(unit json)
  ^-  tile-vis
  ?~  hv  [~ ~]
  ?:  ?=([%a *] u.hv)
    [(json-str-set p.u.hv) ~]
  ?.  ?=([%o *] u.hv)  [~ ~]
  =/  h=(unit json)  (~(get by p.u.hv) 'hide')
  =/  s=(unit json)  (~(get by p.u.hv) 'show')
  :-  ?:(?=([~ %a *] h) (json-str-set p.u.h) ~)
  ?:(?=([~ %a *] s) (json-str-set p.u.s) ~)
::  +encode-tile-vis: serialize overrides (legacy array when show is empty)
::
++  encode-tile-vis
  |=  vis=tile-vis
  ^-  json
  ?:  =(~ show.vis)
    [%a (turn ~(tap in hide.vis) |=(n=@t s+n))]
  %-  pairs:enjs:format
  :~  hide+[%a (turn ~(tap in hide.vis) |=(n=@t s+n))]
      show+[%a (turn ~(tap in show.vis) |=(n=@t s+n))]
  ==
::  +set-tile-vis: apply a user Hide/Unhide toggle
::
++  set-tile-vis
  |=  [vis=tile-vis name=@t hide=?]
  ^-  tile-vis
  ?:  hide
    [(~(put in hide.vis) name) (~(del in show.vis) name)]
  [(~(del in hide.vis) name) (~(put in show.vis) name)]
::  +is-tile-hidden: effective tile visibility
::    explicit hide > explicit show > default-hidden when suspended
::
++  is-tile-hidden
  |=  [vis=tile-vis name=@t suspended=?]
  ^-  ?
  ?:  (~(has in hide.vis) name)  %.y
  ?:  (~(has in show.vis) name)  %.n
  suspended
::  +suspended-from-pikes: extract non-%live desks from /gx/hood/kiln/pikes/noun
::
++  suspended-from-pikes
  |=  raw=*
  ^-  (set desk)
  =/  got=(each (map desk [(unit [ship desk]) @uv zest:clay (set weft)]) tang)
    (mule |.(;;((map desk [(unit [ship desk]) @uv zest:clay (set weft)]) raw)))
  ?:  ?=(%| -.got)  ~
  %-  silt
  %+  murn  ~(tap by p.got)
  |=  [dk=desk * * z=zest:clay *]
  ?:(=(%live z) ~ `dk)
::  +docket-entry: cached representation of a classic Clay docket tile.
::  Stored under /cache/docket-tiles.json with a 2-minute TTL so GET
::  /grubbery/tiles/tiles.json avoids 40+ sequential Clay scries per load.
::
+$  docket-entry
  $:  name=@ta
      title=@t
      info=@t
      color=@t
      image=@t
      href=@t
      kind=@t
      suspended=?
  ==
::
++  jstr-or-empty
  |=  [jon=json key=@t]
  ^-  @t
  ?.  ?=([%o *] jon)  ''
  =/  v=(unit json)  (~(get by p.jon) key)
  ?.(?=([~ %s *] v) '' p.u.v)
::
++  docket-entry-to-json
  |=  e=docket-entry
  ^-  json
  %-  pairs:enjs:format
  :~  name+s+name.e
      title+s+title.e
      info+s+info.e
      color+s+color.e
      image+s+image.e
      href+s+href.e
      kind+s+kind.e
      suspended+b+suspended.e
  ==
::
++  docket-entry-from-json
  |=  jon=json
  ^-  (unit docket-entry)
  ?.  ?=([%o *] jon)  ~
  =/  nm=@t  (jstr-or-empty jon 'name')
  ?:  =('' nm)  ~
  =/  sn=(unit @ta)  ((sand %ta) nm)
  ?~  sn  ~
  =/  susp=?  =([~ %b %.y] (~(get by p.jon) 'suspended'))
  `[u.sn (jstr-or-empty jon 'title') (jstr-or-empty jon 'info') (jstr-or-empty jon 'color') (jstr-or-empty jon 'image') (jstr-or-empty jon 'href') (jstr-or-empty jon 'kind') susp]
::
++  encode-docket-cache
  |=  [now=@da entries=(list docket-entry)]
  ^-  json
  %-  pairs:enjs:format
  :~  ['ts' s+(scot %da now)]
      ['tiles' [%a (turn entries docket-entry-to-json)]]
  ==
::
++  parse-docket-cache
  |=  [jon=json now=@da ttl=@dr]
  ^-  (unit (list docket-entry))
  ?.  ?=([%o *] jon)  ~
  =/  ts=(unit @da)  (slaw %da (jstr-or-empty jon 'ts'))
  ?~  ts  ~
  ?.  ?&((lte u.ts now) (lth (sub now u.ts) ttl))  ~
  =/  arr=(unit json)  (~(get by p.jon) 'tiles')
  ?.  ?=([~ %a *] arr)  ~
  `(murn p.u.arr docket-entry-from-json)
--
