::  tests/shell-notifications: pure helper tests for inbox notifications.
::
/<  test           /lib/test.hoon
/<  nib            /lib/inbox.hoon
/<  notifications  /lib/shell/notifications.hoon
%-  run-tests:test
!>
|%
::  +test-gs-handles-strings-and-non-strings: non-string values return empty
::
++  test-gs-handles-strings-and-non-strings
  |.  ^-  tang
  =/  jon=json
    %-  pairs:enjs:format
    :~  ['action' s+'notify']
        ['push' b+%.y]
        ['count' (numb:enjs:format 3)]
    ==
  ;:  weld
    (expect-eq:test !>(`@t`'notify') !>((gs:notifications jon 'action')))
    (expect-eq:test !>(`@t`'') !>((gs:notifications jon 'push')))
    (expect-eq:test !>(`@t`'') !>((gs:notifications jon 'count')))
    (expect-eq:test !>(`@t`'') !>((gs:notifications jon 'missing')))
    (expect-eq:test !>(`@t`'') !>((gs:notifications ~ 'action')))
  ==
::  +test-gb-handles-bool-and-string: push flag accepts boolean or 'true'
::
++  test-gb-handles-bool-and-string
  |.  ^-  tang
  =/  j-bool=json   (pairs:enjs:format ~[['push' b+%.y]])
  =/  j-str=json    (pairs:enjs:format ~[['push' s+'true']])
  =/  j-false=json  (pairs:enjs:format ~[['push' b+%.n]])
  =/  j-other=json  (pairs:enjs:format ~[['push' s+'false']])
  ;:  weld
    (expect-eq:test !>(`?`%.y) !>((gb:notifications j-bool 'push')))
    (expect-eq:test !>(`?`%.y) !>((gb:notifications j-str 'push')))
    (expect-eq:test !>(`?`%.n) !>((gb:notifications j-false 'push')))
    (expect-eq:test !>(`?`%.n) !>((gb:notifications j-other 'push')))
    (expect-eq:test !>(`?`%.n) !>((gb:notifications j-bool 'missing')))
  ==
::  +test-lookup-app-longest-prefix: deepest registered subtree wins
::
++  test-lookup-app-longest-prefix
  |.  ^-  tang
  =/  reg=(map @t json)
    %-  ~(gas by *(map @t json))
    :~  ['/apps/shell' s+'permissions']
        ['/apps/shell/desks/talk.desk/desk/data/talk' s+'talk']
    ==
  =/  talk-pax=path
    ~[%apps %shell %desks %'talk.desk' %desk %data %talk]
  ;:  weld
    %+  expect-eq:test
      !>(`(unit @t)`[~ 'talk'])
    !>((lookup-app:notifications reg talk-pax))
    %+  expect-eq:test
      !>(`(unit @t)`[~ 'permissions'])
    !>((lookup-app:notifications reg /apps/shell/permit))
    %+  expect-eq:test
      !>(`(unit @t)`~)
    !>((lookup-app:notifications reg /apps/other))
  ==
::  +test-find-note: locates notification by id across inbox mop
::
++  test-find-note
  |.  ^-  tang
  =/  n1=notification:nib
    [0v1 'talk' [/apps/talk %'main.sig'] ~2026.1.1 %.y ~ ~]
  =/  n2=notification:nib
    [0v2 'permissions' [/apps/shell %'main.sig'] ~2026.1.2 %.n ~ ~]
  =/  ib=inbox:nib
    (put:on-inbox:nib (put:on-inbox:nib *inbox:nib ~2026.1.1 n1) ~2026.1.2 n2)
  ;:  weld
    %+  expect-eq:test
      !>(`(unit [key=@da n=notification:nib])`[~ [~2026.1.1 n1]])
    !>((find-note:notifications ib 0v1))
    %+  expect-eq:test
      !>(`(unit [key=@da n=notification:nib])`[~ [~2026.1.2 n2]])
    !>((find-note:notifications ib 0v2))
    %+  expect-eq:test
      !>(`(unit [key=@da n=notification:nib])`~)
    !>((find-note:notifications ib 0v99))
  ==
::  +test-reserved-names-and-shell-sender: blocks desk apps from reserved names
::
++  test-reserved-names-and-shell-sender
  |.  ^-  tang
  =/  desk-app=path
    ~[%apps %shell %desks %'evil.desk' %desk %data %evil]
  ;:  weld
    (expect-eq:test !>(`?`%.y) !>((is-reserved-name:notifications 'permissions')))
    (expect-eq:test !>(`?`%.y) !>((is-reserved-name:notifications 'Permissions')))
    (expect-eq:test !>(`?`%.y) !>((is-reserved-name:notifications 'system')))
    (expect-eq:test !>(`?`%.n) !>((is-reserved-name:notifications 'talk')))
    (expect-eq:test !>(`?`%.y) !>((is-shell-sender:notifications /apps/shell /apps/shell/sync)))
    (expect-eq:test !>(`?`%.y) !>((is-shell-sender:notifications /apps/shell /apps/shell)))
    (expect-eq:test !>(`?`%.n) !>((is-shell-sender:notifications /apps/shell desk-app)))
    (expect-eq:test !>(`?`%.n) !>((is-shell-sender:notifications /apps/shell /apps/other)))
    (expect-eq:test !>(`@t`'/apps/talk/dm/~zod') !>((safe-push-url:notifications '/apps/talk/dm/~zod')))
    (expect-eq:test !>(`@t`'/apps/grubbery') !>((safe-push-url:notifications '//evil.example/x')))
    (expect-eq:test !>(`@t`'/apps/grubbery') !>((safe-push-url:notifications '/\\evil.example/x')))
    (expect-eq:test !>(`@t`'/apps/grubbery') !>((safe-push-url:notifications 'https://evil.example/x')))
    (expect-eq:test !>(`@t`'/apps/grubbery') !>((safe-push-url:notifications '')))
  ==
--
