::  tests/brand: ship branding detection, favicon selection, and root
::  favicon URL matching.
::
/<  test      /lib/test.hoon
/<  branding  /lib/shell/brand.hoon
%-  run-tests:test
!>
|%
++  dset
  |=  l=(list desk)
  ^-  (set desk)
  (silt l)
::
++  jobj
  |=  l=(list [@t json])
  ^-  json
  [%o (~(gas by *(map @t json)) l)]
::  +test-parse-brand-explicit: explicit "groundwire" and "grubbery" values
::
++  test-parse-brand-explicit
  |.  ^-  tang
  ;:  weld
    %+  expect-eq:test
      !>(`(unit brand:branding)`[~ %groundwire])
    !>((parse-brand:branding `(jobj ~[['brand' s+'groundwire']])))
  ::
    %+  expect-eq:test
      !>(`(unit brand:branding)`[~ %grubbery])
    !>((parse-brand:branding `(jobj ~[['brand' s+'grubbery']])))
  ::
    %+  expect-eq:test
      !>(`(unit brand:branding)`[~ %groundwire])
    !>((parse-brand:branding `(jobj ~[['hide-solo-suites' b+&] ['brand' s+'groundwire']])))
  ==
::  +test-parse-brand-fallback: missing, "auto", unknown, or wrong-type -> ~
::
++  test-parse-brand-fallback
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding ~)))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `(jobj ~))))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `(jobj ~[['brand' s+'auto']]))))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `(jobj ~[['brand' s+'']]))))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `(jobj ~[['brand' s+'other']]))))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `(jobj ~[['brand' b+&]]))))
    (expect-eq:test !>(`(unit brand:branding)`~) !>((parse-brand:branding `[%a ~])))
  ==
::  +test-is-groundwire-desks: Groundwire system desks vs standard Urbit desks
::
++  test-is-groundwire-desks
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(%.n) !>((is-groundwire-desks:branding (dset ~))))
    (expect-eq:test !>(%.n) !>((is-groundwire-desks:branding (dset ~[%base %grubbery %landscape %groups]))))
    (expect-eq:test !>(%.y) !>((is-groundwire-desks:branding (dset ~[%base %grubbery %gw-btc]))))
    (expect-eq:test !>(%.y) !>((is-groundwire-desks:branding (dset ~[%base %grubbery %groundwire]))))
    (expect-eq:test !>(%.y) !>((is-groundwire-desks:branding (dset ~[%base %grubbery %gw-base]))))
  ==
::  +test-resolve-brand-auto: auto-detects from clay desks when no override
::
++  test-resolve-brand-auto
  |.  ^-  tang
  =/  std=(set desk)  (dset ~[%base %grubbery %landscape])
  =/  gw=(set desk)   (dset ~[%base %grubbery %gw-btc])
  ;:  weld
    (expect-eq:test !>(`brand:branding`%grubbery) !>((resolve-brand:branding ~ std)))
    (expect-eq:test !>(`brand:branding`%groundwire) !>((resolve-brand:branding ~ gw)))
    (expect-eq:test !>(`brand:branding`%groundwire) !>((resolve-brand:branding `(jobj ~[['brand' s+'auto']]) gw)))
    (expect-eq:test !>(`brand:branding`%grubbery) !>((resolve-brand:branding `(jobj ~[['brand' s+'auto']]) std)))
  ==
::  +test-resolve-brand-override: explicit launcher.json brand wins over desks
::
++  test-resolve-brand-override
  |.  ^-  tang
  =/  std=(set desk)  (dset ~[%base %grubbery])
  =/  gw=(set desk)   (dset ~[%base %grubbery %gw-btc %groundwire])
  ;:  weld
    %+  expect-eq:test
      !>(`brand:branding`%groundwire)
    !>((resolve-brand:branding `(jobj ~[['brand' s+'groundwire']]) std))
  ::
    %+  expect-eq:test
      !>(`brand:branding`%grubbery)
    !>((resolve-brand:branding `(jobj ~[['brand' s+'grubbery']]) gw))
  ==
::  +test-favicon-for: selects distinct valid SVGs for each brand
::
++  test-favicon-for
  |.  ^-  tang
  =/  gw=@t   (favicon-for:branding %groundwire)
  =/  gr=@t   (favicon-for:branding %grubbery)
  =/  gwt=tape  (trip gw)
  =/  grt=tape  (trip gr)
  ;:  weld
    (expect-eq:test !>(groundwire-icon:branding) !>(gw))
    (expect-eq:test !>(grubbery-icon:branding) !>(gr))
    (expect:test !>(!=(gw gr)))
    (expect:test !>(?=(^ (find "<svg " gwt))))
    (expect:test !>(?=(^ (find "Groundwire" gwt))))
    (expect:test !>(?=(^ (find "prefers-color-scheme: dark" gwt))))
    (expect:test !>(?=(^ (find "<svg " grt))))
    (expect:test !>(?=(^ (find "#7a5ac0" grt))))
  ==
::  +test-is-root-favicon: matches /favicon.ico and /favicon.svg (with optional query)
::
++  test-is-root-favicon
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(%.y) !>((is-root-favicon:branding '/favicon.ico')))
    (expect-eq:test !>(%.y) !>((is-root-favicon:branding '/favicon.svg')))
    (expect-eq:test !>(%.y) !>((is-root-favicon:branding '/favicon.ico?v=1')))
    (expect-eq:test !>(%.y) !>((is-root-favicon:branding '/favicon.svg?t=42')))
    (expect-eq:test !>(%.n) !>((is-root-favicon:branding '/favicon.ico/extra')))
    (expect-eq:test !>(%.n) !>((is-root-favicon:branding '/favicon.png')))
    (expect-eq:test !>(%.n) !>((is-root-favicon:branding '/')))
    (expect-eq:test !>(%.n) !>((is-root-favicon:branding '/apps/grubbery/icon.svg')))
    (expect-eq:test !>(%.n) !>((is-root-favicon:branding '')))
  ==
--
