/<  test   /lib/test.hoon
/<  tiles  /lib/shell/tiles.hoon
::  tests for +bare-slug and +normalize-kind in lib/shell/tiles
::
%-  run-tests:test
!>
|%
::  +test-bare-slug: strips desk prefixes and file/nexus extensions
::
++  test-bare-slug
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(%trunk) !>((bare-slug:tiles %trunk)))
    (expect-eq:test !>(%trunk) !>((bare-slug:tiles 'trunk.json')))
    (expect-eq:test !>(%trunk) !>((bare-slug:tiles 'gw-suite/trunk.json')))
    (expect-eq:test !>(%gabulote) !>((bare-slug:tiles 'gw-suite/gabulote.json')))
    (expect-eq:test !>(%nebulot) !>((bare-slug:tiles 'a/b/nebulot.json')))
    (expect-eq:test !>(%forge) !>((bare-slug:tiles 'forge.git_forge')))
    (expect-eq:test !>('') !>((bare-slug:tiles '')))
    (expect-eq:test !>('') !>((bare-slug:tiles 'gw-suite/')))
  ==
::  +test-place-puts-the-user-first: where a tile sits is the user's,
::  over whatever the tile says it is
::
::    A docket desk declares nothing -- +docket-tile has only 'app' to
::    pass -- so a pick is the only way one reaches Utilities. The
::    reverse holds too: a tile that calls itself a utility goes to
::    Apps if that is where the user put it.
::
++  test-place-puts-the-user-first
  |.  ^-  tang
  =/  picks=(map @ta @t)
    (~(gas by *(map @ta @t)) ~[[%trunk 'utility'] [%explorer 'app']])
  ;:  weld
    ::  a docket desk the user placed
    (expect-eq:test !>('utility') !>((place:tiles %trunk 'app' picks)))
    ::  the slug is what is matched, so a prefixed or suffixed name
    ::  finds the same pick
    (expect-eq:test !>('utility') !>((place:tiles 'gw-suite/trunk.json' 'app' picks)))
    ::  a pick overrides what the tile declares, in either direction
    (expect-eq:test !>('app') !>((place:tiles %explorer 'utility' picks)))
    ::  a tile the user never placed keeps what it says it is
    (expect-eq:test !>('utility') !>((place:tiles %forge 'utility' picks)))
    (expect-eq:test !>('app') !>((place:tiles %calendar 'app' picks)))
    ::  and with nothing placed at all, nothing moves
    (expect-eq:test !>('app') !>((place:tiles %trunk 'app' ~)))
  ==
::  +test-tile-picks-refuses-nonsense: the stored file is read, not
::  trusted. A section the launcher does not render would strand its
::  tile in a tab that is never drawn.
::
++  test-tile-picks-refuses-nonsense
  |.  ^-  tang
  =/  good=json
    (pairs:enjs:format ~[['trunk' s+'utility'] ['calendar' s+'app']])
  =/  bad=json
    %-  pairs:enjs:format
    :~  ['trunk' s+'wharf']        ::  not a section
        ['nebula' [%n '1']]        ::  not a string
        ['' s+'utility']           ::  no name
    ==
  ;:  weld
    (expect-eq:test !>(`@ud`2) !>((lent ~(tap by (tile-picks:tiles good)))))
    (expect-eq:test !>(`(unit @t)``'utility') !>((~(get by (tile-picks:tiles good)) %trunk)))
    ::  every row of `bad` is dropped, and the file is still a map
    (expect-eq:test !>(`@ud`0) !>((lent ~(tap by (tile-picks:tiles bad)))))
    ::  a file that is not an object at all is no picks, not a crash
    (expect-eq:test !>(`@ud`0) !>((lent ~(tap by (tile-picks:tiles s+'nope')))))
  ==
::  +test-explicit-utility-kinds: utility synonyms all normalize to utility
::
++  test-explicit-utility-kinds
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %custom 'utility')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %custom 'infra')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %custom 'infrastructure')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %custom 'system')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %custom 'boiler-room')))
  ==
::  +test-primary-apps-stay-in-apps: explicit app, omitted, and legacy other stay in app
::
++  test-primary-apps-stay-in-apps
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>('app') !>((normalize-kind:tiles %calendar 'app')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles %orrery 'app')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles %lattice '')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles 'auspex.json' '')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles %furum 'other')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles %groups 'app')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles 'gw-suite/wallet.json' '')))
    ::  a terminal is something you open to do work, like the explorer
    ::  beside it, so it is reached from Apps and declares its own kind
    (expect-eq:test !>('app') !>((normalize-kind:tiles %webterm '')))
    (expect-eq:test !>('app') !>((normalize-kind:tiles %terminal '')))
    (expect-eq:test !>('experiment') !>((normalize-kind:tiles %lab 'experiment')))
  ==
--
