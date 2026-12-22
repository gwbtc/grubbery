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
::  +test-tile-vis-and-suspended-defaults: suspended apps default hidden and respect overrides
::
++  test-tile-vis-and-suspended-defaults
  |.  ^-  tang
  =/  legacy=tile-vis:tiles
    (parse-tile-vis:tiles `[%a ~[s+'old-hidden']])
  =/  unhid=tile-vis:tiles
    (set-tile-vis:tiles legacy 'groups' %.n)
  =/  rehid=tile-vis:tiles
    (set-tile-vis:tiles unhid 'groups' %.y)
  =/  roundtrip=tile-vis:tiles
    (parse-tile-vis:tiles `(encode-tile-vis:tiles unhid))
  ;:  weld
    ::  suspended app with no override defaults to hidden
    (expect-eq:test !>(%.y) !>((is-tile-hidden:tiles legacy 'groups' %.y)))
    ::  live app with no override defaults to visible
    (expect-eq:test !>(%.n) !>((is-tile-hidden:tiles legacy 'groups' %.n)))
    ::  legacy hidden tile stays hidden
    (expect-eq:test !>(%.y) !>((is-tile-hidden:tiles legacy 'old-hidden' %.n)))
    ::  explicit unhide overrides suspended default and round-trips through JSON
    (expect-eq:test !>(%.n) !>((is-tile-hidden:tiles unhid 'groups' %.y)))
    (expect-eq:test !>(%.n) !>((is-tile-hidden:tiles roundtrip 'groups' %.y)))
    (expect-eq:test !>(%.y) !>((is-tile-hidden:tiles roundtrip 'old-hidden' %.n)))
    ::  re-hiding puts it back in hide
    (expect-eq:test !>(%.y) !>((is-tile-hidden:tiles rehid 'groups' %.y)))
  ==
::  +test-suspended-from-pikes: %dead and %held desks are suspended, %live are not
::
++  test-suspended-from-pikes
  |.  ^-  tang
  =/  pikes=(map desk [(unit [ship desk]) @uv zest:clay (set weft)])
    %-  my
    :~  [%groups [~ 0v1 %dead ~]]
        [%talk [~ 0v2 %held ~]]
        [%landscape [~ 0v3 %live ~]]
    ==
  =/  susp=(set desk)  (suspended-from-pikes:tiles pikes)
  ;:  weld
    (expect-eq:test !>(%.y) !>((~(has in susp) %groups)))
    (expect-eq:test !>(%.y) !>((~(has in susp) %talk)))
    (expect-eq:test !>(%.n) !>((~(has in susp) %landscape)))
    (expect-eq:test !>(~) !>((suspended-from-pikes:tiles 'malformed')))
  ==
::  +test-docket-cache-codec: round-trip, TTL expiry, clock skew, bad @ta, malformed JSON
::
++  test-docket-cache-codec
  |.  ^-  tang
  =/  t0=@da  ~2026.12.19..12.00.00
  =/  t-fresh=@da  (add t0 ~m1)
  =/  t-expired=@da  (add t0 ~m2)
  =/  t-past=@da  (sub t0 ~s1)
  =/  e1=docket-entry:tiles
    [%groups 'Groups' 'Chat and spaces' '#111111' '/img.png' '/apps/groups/' 'app' %.n]
  =/  e2=docket-entry:tiles
    [%talk 'Talk' 'Old chat' '#222222' '' '/apps/talk/' 'utility' %.y]
  =/  encoded=json  (encode-docket-cache:tiles t0 ~[e1 e2])
  =/  encoded-empty=json  (encode-docket-cache:tiles t0 ~)
  =/  bad-entry=json
    %-  pairs:enjs:format
    :~  ['ts' s+(scot %da t0)]
        :-  'tiles'
        :-  %a
        :~  (docket-entry-to-json:tiles e1)
            (pairs:enjs:format ~[['name' s+'Bad Name!'] ['title' s+'Bad']])
            (pairs:enjs:format ~[['name' s+''] ['title' s+'Empty']])
            s+'not-an-object'
        ==
    ==
  =/  bad-tiles-field=json
    (pairs:enjs:format ~[['ts' s+(scot %da t0)] ['tiles' s+'not-an-array']])
  ;:  weld
    ::  valid hit within TTL preserves all fields including suspended flag
    (expect-eq:test !>(`(unit (list docket-entry:tiles))``~[e1 e2]) !>((parse-docket-cache:tiles encoded t-fresh ~m2)))
    ::  empty tile list is a valid cache hit
    (expect-eq:test !>(`(unit (list docket-entry:tiles))``~) !>((parse-docket-cache:tiles encoded-empty t-fresh ~m2)))
    ::  exact TTL boundary or older is a miss
    (expect-eq:test !>(`(unit (list docket-entry:tiles))`~) !>((parse-docket-cache:tiles encoded t-expired ~m2)))
    ::  future timestamp (clock skew) is a miss, no underflow
    (expect-eq:test !>(`(unit (list docket-entry:tiles))`~) !>((parse-docket-cache:tiles encoded t-past ~m2)))
    ::  invalid @ta names and non-object items are dropped while valid entries survive
    (expect-eq:test !>(`(unit (list docket-entry:tiles))``~[e1]) !>((parse-docket-cache:tiles bad-entry t-fresh ~m2)))
    ::  non-array tiles field or empty object is a miss
    (expect-eq:test !>(`(unit (list docket-entry:tiles))`~) !>((parse-docket-cache:tiles bad-tiles-field t-fresh ~m2)))
    (expect-eq:test !>(`(unit (list docket-entry:tiles))`~) !>((parse-docket-cache:tiles [%o ~] t-fresh ~m2)))
  ==
--
