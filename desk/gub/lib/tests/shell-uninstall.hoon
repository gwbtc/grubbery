::  tests/shell-uninstall: target resolution and protected-root guards
::  for POST /uninstall.
::
/<  test       /lib/test.hoon
/<  uninstall  /lib/shell/uninstall.hoon
%-  run-tests:test
!>
|%
::  +test-refuses-shell: /apps/shell is built-in and never uninstallable
::
++  test-refuses-shell
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall `/apps/shell)))
    (expect:test !>((~(has in protected-roots:uninstall) /apps/shell)))
  ==
::  +test-resolves-desk-app: a desk-nested app resolves to its desk root
::
++  test-resolves-desk-app
  |.  ^-  tang
  %+  expect-eq:test
    !>(`(unit path)`[~ ~[%apps %shell %desks %'lattice.desk']])
  !>((uninstall-target:uninstall [~ ~[%apps %shell %desks %'lattice.desk' %desk %data %'lattice.lattice']]))
::  +test-resolves-desk-root: a desk root resolves to itself
::
++  test-resolves-desk-root
  |.  ^-  tang
  %+  expect-eq:test
    !>(`(unit path)`[~ ~[%apps %shell %desks %'lattice.desk']])
  !>((uninstall-target:uninstall [~ ~[%apps %shell %desks %'lattice.desk']]))
::  +test-resolves-bare-app: non-protected /apps/<app> resolves to itself
::
++  test-resolves-bare-app
  |.  ^-  tang
  %+  expect-eq:test
    !>(`(unit path)`[~ /apps/custom])
  !>((uninstall-target:uninstall `/apps/custom))
::  +test-refuses-invalid-roots: missing, system, and nested paths fail
::
++  test-refuses-invalid-roots
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall ~)))
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall [~ /])))
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall `/apps)))
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall `/apps/shell/explorer)))
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall `/apps/shell/desks)))
    (expect-eq:test !>(`(unit path)`~) !>((uninstall-target:uninstall `/sys/eyre)))
  ==
--
