::  tests/shell-contacts-import: validation, normalization, duplicate
::  matching, merge/skip/overwrite planning, caps, and book id safety.
::
/<  test  /lib/test.hoon
/<  cimp  /lib/shell/contacts-import.hoon
%-  run-tests:test
!>
|%
++  jobj
  |=  l=(list [@t json])
  ^-  json
  [%o (~(gas by *(map @t json)) l)]
::  +test-parse-mode: accepts valid duplicate strategies and rejects junk
::
++  test-parse-mode
  |.  ^-  tang
  ;:  weld
    (expect-eq:test !>(`(unit dup-mode:cimp)`[~ %skip]) !>((parse-mode:cimp '')))
    (expect-eq:test !>(`(unit dup-mode:cimp)`[~ %skip]) !>((parse-mode:cimp '  SKIP ')))
    (expect-eq:test !>(`(unit dup-mode:cimp)`[~ %merge]) !>((parse-mode:cimp 'merge')))
    (expect-eq:test !>(`(unit dup-mode:cimp)`[~ %overwrite]) !>((parse-mode:cimp 'Overwrite')))
    (expect-eq:test !>(`(unit dup-mode:cimp)`~) !>((parse-mode:cimp 'replace-all')))
  ==
::  +test-book-id-and-slugify: enforces clay-safe lowercase @ta slugs and hints
::
++  test-book-id-and-slugify
  |.  ^-  tang
  =/  used=(set @ta)  (sy ~[%alice-smith %alice-smith-2])
  =/  f1=(map @t json)  (~(gas by *(map @t json)) ~[['nickname' s+'Alice Smith']])
  =/  f2=(map @t json)  (~(gas by *(map @t json)) ~[['email' s+'bob.jones@example.com']])
  =/  id64=@t  (crip (reap 64 'a'))
  =/  id65=@t  (crip (reap 65 'a'))
  =/  slug48=@t  (crip (reap 48 'z'))
  =/  slug49=@t  (crip (reap 49 'z'))
  ;:  weld
    (expect-eq:test !>(%.y) !>((valid-book-id:cimp 'az-09')))
    (expect-eq:test !>(%.y) !>((valid-book-id:cimp id64)))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp id65)))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp 'a~b')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp 'a:b')))
    (expect-eq:test !>(%.y) !>((valid-book-id:cimp 'alice-smith-2')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp '')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp 'Alice')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp '../overlays/zod')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp '-leading')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp 'trailing-')))
    (expect-eq:test !>(%.n) !>((valid-book-id:cimp 'has space')))
    (expect-eq:test !>(%alice-smith) !>((slugify:cimp '  Alice, Smith! ')))
    (expect-eq:test !>(%az-09) !>((slugify:cimp 'az 09~:')))
    (expect-eq:test !>(`@ta`slug48) !>((slugify:cimp slug48)))
    (expect-eq:test !>(`@ta`slug48) !>((slugify:cimp slug49)))
    (expect-eq:test !>(%contact) !>((slugify:cimp '!!!')))
    (expect-eq:test !>(%alice-smith-3) !>((next-book-id:cimp f1 ~ used)))
    (expect-eq:test !>(%custom-hint) !>((next-book-id:cimp f1 `%custom-hint used)))
    (expect-eq:test !>(%alice-smith-3) !>((next-book-id:cimp f1 `%alice-smith used)))
    (expect-eq:test !>(%alice-smith-3) !>((next-book-id:cimp f1 `'-bad' used)))
    (expect-eq:test !>(%bob-jones) !>((next-book-id:cimp f2 ~ used)))
  ==
::  +test-sanitize-contact: normalizes fields, promotes name, blocks junk
::
++  test-sanitize-contact
  |.  ^-  tang
  =/  ship-raw=json
    %-  jobj
    :~  ['ship' s+'  SAMPEL-PALNET ']
        ['name' s+'  Sampel  ']
        ['labels' s+'Friends, work, friends, ']
        ['__proto__' s+'bad']
        ['constructor' s+'bad']
        ['empty' s+'   ']
    ==
  =/  ship-clean=(unit clean-contact:cimp)  (sanitize-contact:cimp ship-raw)
  =/  bad-ship=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['ship' s+'~abcdef'] ['nickname' s+'Fake']]))
  =/  non-str-ship=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['ship' n+'123'] ['nickname' s+'Numeric']]))
  =/  empty-book=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['notes' s+'no identity']]))
  =/  valid-book=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['email' s+'  Alice@Example.com '] ['labels' a+~[s+'VIP' s+'vip']]]))
  =/  phone-only=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['phone' s+'012-3459']]))
  =/  ship-only=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['ship' s+'~zod'] ['id' s+'ignored-id']]))
  =/  both-names=(unit clean-contact:cimp)
    (sanitize-contact:cimp (jobj ~[['nickname' s+'KeepNick'] ['name' s+'Full Name'] ['note' s+(crip (reap 600 'n'))] ['notes' s+(crip (reap 600 'm'))]]))
  ::  more than max-fields (32) extra keys must not crowd out priority nickname/email
  =/  extra-pairs=(list [@t json])
    %+  turn  (gulf 1 40)
    |=(n=@ud ^-([@t json] [(rap 3 'aa-' (crip (a-co:co n)) ~) s+'junk']))
  =/  wide-raw=json
    %-  jobj
    %+  weld  extra-pairs
    `(list [@t json])`~[['nickname' s+'Priority Person'] ['email' s+'prio@example.com']]
  =/  wide-clean=(unit clean-contact:cimp)  (sanitize-contact:cimp wide-raw)
  ;:  weld
    (expect:test !>(?=(^ ship-clean)))
    (expect-eq:test !>(`(unit @p)`[~ ~sampel-palnet]) !>(?~(ship-clean ~ ship.u.ship-clean)))
    (expect-eq:test !>('Sampel') !>(?~(ship-clean '' (map-gs:cimp fields.u.ship-clean 'nickname'))))
    (expect-eq:test !>(`json`~) !>(?~(ship-clean ~ (fall (~(get by fields.u.ship-clean) '__proto__') ~))))
    (expect-eq:test !>(`json`~) !>(?~(ship-clean ~ (fall (~(get by fields.u.ship-clean) 'constructor') ~))))
    (expect-eq:test !>(`json`~) !>(?~(ship-clean ~ (fall (~(get by fields.u.ship-clean) 'name') ~))))
    (expect-eq:test !>(`json`a+~[s+'Friends' s+'work']) !>(?~(ship-clean ~ (fall (~(get by fields.u.ship-clean) 'labels') ~))))
    (expect-eq:test !>('import') !>(?~(ship-clean '' (map-gs:cimp fields.u.ship-clean 'source'))))
    ::  non-phonemic and non-string ship fields are rejected
    (expect-eq:test !>(`(unit clean-contact:cimp)`~) !>(bad-ship))
    (expect-eq:test !>(`(unit clean-contact:cimp)`~) !>(non-str-ship))
    (expect-eq:test !>(`(unit @p)`~) !>((parse-ship:cimp '~abcdef')))
    ::  non-ship contact without nickname/email/phone is rejected
    (expect-eq:test !>(`(unit clean-contact:cimp)`~) !>(empty-book))
    ::  valid non-ship contact with email or phone passes; ship-only passes and strips ship/id from fields
    (expect:test !>(?=(^ valid-book)))
    (expect-eq:test !>('Alice@Example.com') !>(?~(valid-book '' (map-gs:cimp fields.u.valid-book 'email'))))
    (expect:test !>(?=(^ phone-only)))
    (expect:test !>(?=(^ ship-only)))
    (expect-eq:test !>(%.n) !>(?~(ship-only %.y (~(has by fields.u.ship-only) 'ship'))))
    (expect-eq:test !>(%.n) !>(?~(ship-only %.y (~(has by fields.u.ship-only) 'id'))))
    (expect:test !>(?=(^ both-names)))
    (expect-eq:test !>('KeepNick') !>(?~(both-names '' (map-gs:cimp fields.u.both-names 'nickname'))))
    (expect-eq:test !>(`@ud`600) !>(?~(both-names 0 (met 3 (map-gs:cimp fields.u.both-names 'note')))))
    (expect-eq:test !>(`@ud`600) !>(?~(both-names 0 (met 3 (map-gs:cimp fields.u.both-names 'notes')))))
    ::  wide objects preserve priority identifying keys and enforce max-fields cap
    (expect:test !>(?=(^ wide-clean)))
    (expect-eq:test !>('Priority Person') !>(?~(wide-clean '' (map-gs:cimp fields.u.wide-clean 'nickname'))))
    (expect-eq:test !>('prio@example.com') !>(?~(wide-clean '' (map-gs:cimp fields.u.wide-clean 'email'))))
    (expect-eq:test !>(%.y) !>(?~(wide-clean %.n (lte ~(wyt by fields.u.wide-clean) +(max-fields:cimp)))))
  ==
::  +test-utf8-and-helpers: multi-byte truncation, invalid utf-8, safe-key, split-comma
::
++  test-utf8-and-helpers
  |.  ^-  tang
  =/  em=@t   (crip (tufa ~[`@c`'a' `@c`0x2014 `@c`'b']))
  =/  two=@t  (crip (tufa ~[`@c`'a' `@c`0x2014]))
  ::  0xff is invalid utf-8; trim-utf8 drops it rather than byte-slicing
  =/  bad-utf8=@t  `@t`0xff
  =/  k64=@t  (crip (reap 64 'k'))
  =/  k65=@t  (crip (reap 65 'k'))
  =/  labs51=(list @t)
    (turn (gulf 1 51) |=(n=@ud (rap 3 'l' (crip (a-co:co n)) ~)))
  =/  dup-f=(map @t json)
    (~(gas by *(map @t json)) ~[['email' s+'a@b.co'] ['other_emails' s+'A@B.CO, c@d.co'] ['phone' s+'012-3459'] ['other_phones' s+'0123459, 987-6543']])
  ;:  weld
    (expect-eq:test !>(two) !>((trim-utf8:cimp em 2)))
    (expect-eq:test !>(em) !>((trim-utf8:cimp em 3)))
    (expect-eq:test !>('') !>((trim-utf8:cimp bad-utf8 4)))
    (expect-eq:test !>(%.n) !>((safe-key:cimp '')))
    (expect-eq:test !>(%.y) !>((safe-key:cimp k64)))
    (expect-eq:test !>(%.n) !>((safe-key:cimp k65)))
    (expect-eq:test !>(%.y) !>((safe-key:cimp 'a b')))
    (expect-eq:test !>(%.n) !>((safe-key:cimp (rap 3 'bad' `@t`0x7f ~))))
    (expect-eq:test !>(%.n) !>((safe-key:cimp 'constructor')))
    (expect-eq:test !>(%.n) !>((safe-key:cimp 'prototype')))
    (expect-eq:test !>(%.n) !>((safe-key:cimp (crip "bad\0akey"))))
    (expect-eq:test !>(%.y) !>((safe-key:cimp 'other_emails')))
    (expect-eq:test !>(~['a' 'b' 'c']) !>((split-comma:cimp ' a , , b , c ')))
    (expect-eq:test !>('hi') !>((trim-ws:cimp (crip "\09\0a\0dhi\0d\0a\09"))))
    (expect-eq:test !>('a@b') !>((norm-email:cimp 'A@B')))
    (expect-eq:test !>('') !>((norm-email:cimp 'a@')))
    (expect-eq:test !>('0123459') !>((norm-phone:cimp '012-3459:/')))
    (expect-eq:test !>('') !>((norm-phone:cimp '012345')))
    (expect-eq:test !>(~['a@b.co' 'c@d.co']) !>((all-emails:cimp dup-f)))
    (expect-eq:test !>(~['0123459' '9876543']) !>((all-phones:cimp dup-f)))
    (expect-eq:test !>(`@ud`50) !>((lent (union-labels:cimp ~ labs51))))
  ==
::  +test-merge-fields: fills missing values and unions labels without clobbering
::
++  test-merge-fields
  |.  ^-  tang
  =/  old=(map @t json)
    %-  ~(gas by *(map @t json))
    :~  ['nickname' s+'Bob']
        ['source' s+'ames']
        ['labels' a+~[s+'Urbit']]
    ==
  =/  inc=(map @t json)
    %-  ~(gas by *(map @t json))
    :~  ['nickname' s+'Robert']
        ['email' s+'bob@example.com']
        ['source' s+'import']
        ['labels' a+~[s+'urbit' s+'Work']]
    ==
  =/  [m1=(map @t json) c1=?]  (merge-fields:cimp old inc)
  =/  [m2=(map @t json) c2=?]  (merge-fields:cimp m1 inc)
  ;:  weld
    (expect-eq:test !>(%.y) !>(c1))
    (expect-eq:test !>('Bob') !>((map-gs:cimp m1 'nickname')))
    (expect-eq:test !>('ames') !>((map-gs:cimp m1 'source')))
    (expect-eq:test !>('bob@example.com') !>((map-gs:cimp m1 'email')))
    (expect-eq:test !>(`json`a+~[s+'Urbit' s+'Work']) !>((fall (~(get by m1) 'labels') ~)))
    (expect-eq:test !>(%.n) !>(c2))
  ==
::  +test-plan-import-ships: skip, merge, overwrite preserving groups, self-skip
::
++  test-plan-import-ships
  |.  ^-  tang
  =/  cur-ov=(map @p (map @t json))
    %-  ~(gas by *(map @p (map @t json)))
    :~  :-  ~zod
        %-  ~(gas by *(map @t json))
        :~  ['nickname' s+'Old Zod']
            ['source' s+'ames']
            ['groups' a+~[s+'/public' s+'/friends']]
            ['custom' s+'keep-me']
        ==
    ==
  =/  batch=(list json)
    :~  (jobj ~[['ship' s+'~zod'] ['nickname' s+'New Zod'] ['email' s+'zod@urbit.org'] ['labels' a+~[s+'Core']]])
        (jobj ~[['ship' s+'~bus'] ['nickname' s+'Bus One']])
        (jobj ~[['ship' s+'~bus'] ['phone' s+'+1 555-010-2020']])
        (jobj ~[['ship' s+'~mun'] ['nickname' s+'Myself']])
        (jobj ~[['ship' s+'~abcdef'] ['nickname' s+'Broken']])
    ==
  =/  p-skip=import-plan:cimp   (plan-import:cimp ~mun %skip cur-ov ~ batch)
  =/  p-merge=import-plan:cimp  (plan-import:cimp ~mun %merge cur-ov ~ batch)
  =/  p-over=import-plan:cimp   (plan-import:cimp ~mun %overwrite cur-ov ~ batch)
  =/  ov-merge=(map @p json)  (~(gas by *(map @p json)) overlays.p-merge)
  =/  ov-over=(map @p json)   (~(gas by *(map @p json)) overlays.p-over)
  =/  zod-over=(map @t json)  (json-map:cimp (~(got by ov-over) ~zod))
  ;:  weld
    ::  skip mode: ~bus created (1), ~zod + dup ~bus + self ~mun skipped (3), bad ship invalid (1)
    (expect-eq:test !>(`@ud`1) !>(created.p-skip))
    (expect-eq:test !>(`@ud`0) !>(updated.p-skip))
    (expect-eq:test !>(`@ud`3) !>(skipped.p-skip))
    (expect-eq:test !>(`@ud`1) !>(invalid.p-skip))
    (expect-eq:test !>(`@ud`5) !>(total.p-skip))
    (expect-eq:test !>(`@ud`1) !>((lent overlays.p-skip)))
    ::  merge mode: ~bus created (1), ~zod + dup ~bus updated (2), self skipped (1), bad invalid (1)
    (expect-eq:test !>(`@ud`1) !>(created.p-merge))
    (expect-eq:test !>(`@ud`2) !>(updated.p-merge))
    (expect-eq:test !>(`@ud`1) !>(skipped.p-merge))
    (expect-eq:test !>(`@ud`1) !>(invalid.p-merge))
    (expect-eq:test !>('Old Zod') !>((map-gs:cimp (json-map:cimp (~(got by ov-merge) ~zod)) 'nickname')))
    (expect-eq:test !>('zod@urbit.org') !>((map-gs:cimp (json-map:cimp (~(got by ov-merge) ~zod)) 'email')))
    (expect-eq:test !>('+1 555-010-2020') !>((map-gs:cimp (json-map:cimp (~(got by ov-merge) ~bus)) 'phone')))
    ::  overwrite mode updates matching keys while preserving groups and custom fields
    (expect-eq:test !>(`@ud`1) !>(created.p-over))
    (expect-eq:test !>(`@ud`2) !>(updated.p-over))
    (expect-eq:test !>('New Zod') !>((map-gs:cimp zod-over 'nickname')))
    (expect-eq:test !>(`json`a+~[s+'/public' s+'/friends']) !>((fall (~(get by zod-over) 'groups') ~)))
    (expect-eq:test !>('keep-me') !>((map-gs:cimp zod-over 'custom')))
  ==
::  +test-plan-import-book: email, phone, secondary addresses, id hint, name safety
::
++  test-plan-import-book
  |.  ^-  tang
  =/  cur-bk=(map @ta (map @t json))
    %-  ~(gas by *(map @ta (map @t json)))
    :~  :-  %alice-smith
        %-  ~(gas by *(map @t json))
        :~  ['nickname' s+'Alice Smith']
            ['email' s+'alice@example.com']
            ['other_emails' s+'alice@work.example']
        ==
        :-  %bob-jones
        %-  ~(gas by *(map @t json))
        :~  ['nickname' s+'Bob Jones']
            ['phone' s+'(555) 123-4567']
        ==
        :-  %john-smith
        %-  ~(gas by *(map @t json))
        :~  ['nickname' s+'John Smith']
            ['email' s+'john@a.example']
            ['phone' s+'555-111-1111']
        ==
    ==
  =/  batch=(list json)
    :~  ::  matches Alice via secondary email (other_emails) and adds phone
        (jobj ~[['nickname' s+'Alice S.'] ['email' s+'ALICE@work.example'] ['phone' s+'+1 555-999-0000']])
        ::  different email with same name "Alice Smith" -> distinct contact, gets alice-smith-2
        (jobj ~[['nickname' s+'Alice Smith'] ['email' s+'alice@other.org']])
        ::  matches Bob via normalized phone digits and adds email
        (jobj ~[['nickname' s+'Bobby'] ['phone' s+'555.123.4567'] ['email' s+'bob@example.com']])
        ::  same name "John Smith" with conflicting phone -> MUST NOT match john-smith
        (jobj ~[['nickname' s+'John Smith'] ['phone' s+'555-222-2222']])
        ::  new contact Carol, followed by name-only Carol gaining email
        (jobj ~[['nickname' s+'Carol Danvers']])
        (jobj ~[['nickname' s+'  carol   danvers '] ['email' s+'carol@example.com']])
    ==
  =/  p-merge=import-plan:cimp  (plan-import:cimp ~mun %merge ~ cur-bk batch)
  =/  bk-map=(map @ta json)  (~(gas by *(map @ta json)) book.p-merge)
  ::  name-only match in %overwrite mode downgrades to merge and never wipes existing fields
  =/  over-name=import-plan:cimp
    (plan-import:cimp ~mun %overwrite ~ cur-bk ~[(jobj ~[['nickname' s+'John Smith'] ['org' s+'New Co']])])
  =/  over-map=(map @ta json)  (~(gas by *(map @ta json)) book.over-name)
  ::  id-hint match in %overwrite mode replaces email cleanly; missing id-hint creates new contact
  =/  hint-over=import-plan:cimp
    (plan-import:cimp ~mun %overwrite ~ cur-bk ~[(jobj ~[['id' s+'bob-jones'] ['nickname' s+'Bob Updated'] ['email' s+'newbob@example.com']])])
  =/  hint-map=(map @ta json)  (~(gas by *(map @ta json)) book.hint-over)
  =/  ghost-hint=import-plan:cimp
    (plan-import:cimp ~mun %merge ~ cur-bk ~[(jobj ~[['id' s+'ghost-id'] ['nickname' s+'Ghost Person']])])
  ::  conflicting email against email-only doc blocks weak name match; conflicting phone against phone-only doc blocks weak name match
  =/  conflict-email=import-plan:cimp
    (plan-import:cimp ~mun %merge ~ cur-bk ~[(jobj ~[['nickname' s+'Alice Smith'] ['phone' s+'555-777-8888']])])
  =/  conflict-phone=import-plan:cimp
    (plan-import:cimp ~mun %merge ~ cur-bk ~[(jobj ~[['nickname' s+'Bob Jones'] ['email' s+'bob@other.example']])])
  ::  name-only match in %skip mode still skips (unlike %overwrite downgrade)
  =/  skip-name=import-plan:cimp
    (plan-import:cimp ~mun %skip ~ cur-bk ~[(jobj ~[['nickname' s+'John Smith'] ['org' s+'Skip Co']])])
  ;:  weld
    ::  alice@other, john-2, carol created (3); alice-work, bob, carol-2 updated (3)
    (expect-eq:test !>(`@ud`3) !>(created.p-merge))
    (expect-eq:test !>(`@ud`3) !>(updated.p-merge))
    (expect-eq:test !>(`@ud`0) !>(skipped.p-merge))
    (expect-eq:test !>(`@ud`0) !>(invalid.p-merge))
    ::  Alice matched via secondary email and gained phone
    (expect-eq:test !>('+1 555-999-0000') !>((map-gs:cimp (json-map:cimp (~(got by bk-map) %alice-smith)) 'phone')))
    ::  Second Alice with different email created separately
    (expect:test !>((~(has by bk-map) %alice-smith-2)))
    ::  Second John Smith with conflicting phone was NOT merged into john-smith
    (expect:test !>((~(has by bk-map) %john-smith-2)))
    (expect-eq:test !>('555-222-2222') !>((map-gs:cimp (json-map:cimp (~(got by bk-map) %john-smith-2)) 'phone')))
    ::  Name-only match in overwrite mode merged org without clobbering email or phone
    (expect-eq:test !>(`@ud`1) !>(updated.over-name))
    (expect-eq:test !>('john@a.example') !>((map-gs:cimp (json-map:cimp (~(got by over-map) %john-smith)) 'email')))
    (expect-eq:test !>('New Co') !>((map-gs:cimp (json-map:cimp (~(got by over-map) %john-smith)) 'org')))
    ::  ID hint matched bob-jones directly; missing id hint creates new entry
    (expect-eq:test !>(`@ud`1) !>(updated.hint-over))
    (expect-eq:test !>('Bob Updated') !>((map-gs:cimp (json-map:cimp (~(got by hint-map) %bob-jones)) 'nickname')))
    (expect-eq:test !>(`@ud`1) !>(created.ghost-hint))
    (expect-eq:test !>(`@ud`1) !>(created.conflict-email))
    (expect-eq:test !>(`@ud`1) !>(created.conflict-phone))
    (expect-eq:test !>(`@ud`1) !>(skipped.skip-name))
  ==
::  +test-parse-import-request: validates payload structure, batch cap, summary
::
++  test-parse-import-request
  |.  ^-  tang
  =/  ok-req=(each [mode=dup-mode:cimp contacts=(list json)] @t)
    (parse-import-request:cimp (jobj ~[['mode' s+'merge'] ['contacts' a+~[(jobj ~[['email' s+'a@b.co']])]]]))
  =/  bad-mode=(each [mode=dup-mode:cimp contacts=(list json)] @t)
    (parse-import-request:cimp (jobj ~[['mode' s+'nope'] ['contacts' a+~]]))
  =/  no-arr=(each [mode=dup-mode:cimp contacts=(list json)] @t)
    (parse-import-request:cimp (jobj ~[['mode' s+'skip'] ['contacts' s+'bad']]))
  =/  exact-cap=(list json)
    (reap 1.000 (jobj ~[['nickname' s+'X']]))
  =/  at-cap=(each [mode=dup-mode:cimp contacts=(list json)] @t)
    (parse-import-request:cimp (jobj ~[['mode' s+'skip'] ['contacts' a+exact-cap]]))
  =/  too-many=(list json)
    (reap 1.001 (jobj ~[['nickname' s+'X']]))
  =/  over-cap=(each [mode=dup-mode:cimp contacts=(list json)] @t)
    (parse-import-request:cimp (jobj ~[['mode' s+'skip'] ['contacts' a+too-many]]))
  =/  plan=import-plan:cimp  [~ ~ 2 1 3 0 6]
  =/  sum=json  (encode-summary:cimp plan)
  ;:  weld
    (expect:test !>(?=(%& -.ok-req)))
    (expect:test !>(?=(%& -.at-cap)))
    (expect:test !>(?=(%| -.bad-mode)))
    (expect:test !>(?=(%| -.no-arr)))
    (expect:test !>(?=(%| -.over-cap)))
    (expect-eq:test !>(`json`n+'2') !>((fall (~(get by (json-map:cimp sum)) 'created') ~)))
    (expect-eq:test !>(`json`n+'1') !>((fall (~(get by (json-map:cimp sum)) 'updated') ~)))
    (expect-eq:test !>(`json`n+'3') !>((fall (~(get by (json-map:cimp sum)) 'skipped') ~)))
    (expect-eq:test !>(`json`n+'6') !>((fall (~(get by (json-map:cimp sum)) 'total') ~)))
  ==
::  +test-merge-preserves-name-over-nickname: existing name blocks nickname fill
::
++  test-merge-preserves-name-over-nickname
  |.  ^-  tang
  =/  old=(map @t json)  (~(gas by *(map @t json)) ~[['name' s+'My Custom Name']])
  =/  old-empty=(map @t json)  (~(gas by *(map @t json)) ~[['name' s+'']])
  =/  inc=(map @t json)  (~(gas by *(map @t json)) ~[['nickname' s+'Imported Nick'] ['email' s+'a@b.co']])
  =/  res=[merged=(map @t json) changed=?]  (merge-fields:cimp old inc)
  =/  res-empty=[merged=(map @t json) changed=?]  (merge-fields:cimp old-empty inc)
  ;:  weld
    (expect:test !>(changed.res))
    (expect:test !>(!(~(has by merged.res) 'nickname')))
    (expect-eq:test !>('My Custom Name') !>((map-gs:cimp merged.res 'name')))
    (expect-eq:test !>('a@b.co') !>((map-gs:cimp merged.res 'email')))
    (expect-eq:test !>('Imported Nick') !>((map-gs:cimp merged.res-empty 'nickname')))
  ==
--
