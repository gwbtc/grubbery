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
::  +test-infra-desks-route-to-utilities: foundational desks always land in utility
::
++  test-infra-desks-route-to-utilities
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %trunk 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %gevolut 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %nebula 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %nebulot 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %gabulote 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %gw-btc 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles %forge 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles 'gw-suite/trunk.json' '')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles 'gw-suite/gevolut.json' 'app')))
    (expect-eq:test !>('utility') !>((normalize-kind:tiles 'gw-suite/gabulote.json' 'app')))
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
