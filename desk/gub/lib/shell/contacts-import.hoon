::  lib/shell/contacts-import: pure validation, normalization, duplicate
::  detection, and merge planning for contact imports.
::
::    Import-free so the offline suite can verify every rule with no ship.
::    Imported contacts split cleanly into two targets:
::      - ship contacts (carrying a valid @p) land in /contacts/overlays/
::      - non-ship contacts land in /contacts/book/ under safe @ta IDs
::
|%
::  +$  dup-mode: strategy when an incoming contact matches an existing one
::
+$  dup-mode  ?(%skip %merge %overwrite)
::  +$  match-kind: how an incoming non-ship contact matched a book entry
::
+$  match-kind  ?(%id %email %phone %name)
::  +$  clean-contact: validated, normalized incoming contact record
::
+$  clean-contact
  $:  ship=(unit @p)
      id=(unit @ta)
      fields=(map @t json)
  ==
::  +$  book-index: lookup tables for fast duplicate matching across book/
::
+$  book-index
  $:  by-email=(map @t @ta)
      by-phone=(map @t @ta)
      by-name=(map @t (list @ta))
  ==
::  +$  import-plan: deterministic writes and per-row outcome counts
::
+$  import-plan
  $:  overlays=(list [who=@p doc=json])
      book=(list [id=@ta doc=json])
      created=@ud
      updated=@ud
      skipped=@ud
      invalid=@ud
      total=@ud
  ==
::  +$  dup-step: outcome of applying a duplicate strategy to one contact
::
+$  dup-step
  $%  [%skip ~]
      [%write doc=(map @t json)]
  ==
::  bounds on batch size, fields, labels, and string lengths
::
++  max-batch     1.000
++  max-fields    32
++  max-labels    50
++  max-key-len   64
++  max-val-len   512
++  max-note-len  4.096
++  max-id-len    64
::  +priority-keys: standard contact fields processed before arbitrary keys
::
++  priority-keys
  ^-  (list @t)
  :~  'nickname'  'name'  'email'  'phone'  'other_emails'  'other_phones'
      'org'  'title'  'url'  'address'  'notes'  'note'  'labels'  'source'
  ==
::  +parse-mode: decode duplicate strategy string, defaulting to %skip
::
++  parse-mode
  |=  raw=@t
  ^-  (unit dup-mode)
  =/  low=@t  (crip (cass (trip (trim-ws raw))))
  ?:  |(=('' low) =('skip' low))  `%skip
  ?:  =('merge' low)              `%merge
  ?:  =('overwrite' low)          `%overwrite
  ~
::  +valid-book-id: check that a book entry id is safe as a @ta filename
::
::    Only lowercase ASCII letters, digits, and hyphens are allowed, with
::    no leading or trailing hyphen and length 1..64. This prevents path
::    traversal and satisfies Clay filename rules.
::
++  valid-book-id
  |=  id=@t
  ^-  ?
  =/  tap=tape  (trip id)
  =/  len=@ud  (lent tap)
  ?:  |(=(0 len) (gth len max-id-len))  %.n
  ?:  |(=('-' (snag 0 tap)) =('-' (snag (dec len) tap)))  %.n
  %+  levy  tap
  |=  c=@tD
  |(&((gte c 'a') (lte c 'z')) &((gte c '0') (lte c '9')) =('-' c))
::  +slugify: turn arbitrary text into a lowercase [a-z0-9-] slug
::
++  slugify
  |=  raw=@t
  ^-  @ta
  =/  tap=tape  (cass (trip raw))
  =/  rev=tape
    %+  roll  tap
    |=  [c=@tD acc=tape]
    ?:  (gte (lent acc) 48)  acc
    ?:  |(&((gte c 'a') (lte c 'z')) &((gte c '0') (lte c '9')))
      [c acc]
    ?~  acc  acc
    ?:  =('-' i.acc)  acc
    ['-' acc]
  =/  trimmed=tape
    |-  ^-  tape
    ?~  rev  ~
    ?.  =('-' i.rev)  rev
    $(rev t.rev)
  ?~  trimmed  %contact
  `@ta`(crip (flop trimmed))
::  +next-book-id: pick a unique @ta book id not already present in used
::
++  next-book-id
  |=  [fields=(map @t json) hint=(unit @ta) used=(set @ta)]
  ^-  @ta
  ?:  ?&(?=(^ hint) (valid-book-id u.hint) !(~(has in used) u.hint))
    u.hint
  =/  seed=@t
    =/  nick=@t  (map-gs fields 'nickname')
    ?.  =('' nick)  nick
    =/  mail=@t  (map-gs fields 'email')
    ?.  =('' mail)
      =/  mt=tape  (trip mail)
      =/  at=(unit @ud)  (find "@" mt)
      ?~(at mail (crip (scag u.at mt)))
    =/  tel=@t  (map-gs fields 'phone')
    ?.  =('' tel)  tel
    'contact'
  =/  base=@ta  (slugify seed)
  ?.  (~(has in used) base)  base
  =/  n=@ud  2
  |-
  =/  cand=@ta  `@ta`(rap 3 base '-' (crip (a-co:co n)) ~)
  ?.  (~(has in used) cand)  cand
  $(n +(n))
::  +parse-ship: parse an urbit @p with or without leading sig
::
++  parse-ship
  |=  raw=@t
  ^-  (unit @p)
  =/  clean=tape  (cass (trip (trim-ws raw)))
  ?~  clean  ~
  =/  with-sig=tape  ?:(=('~' i.clean) clean ['~' clean])
  (slaw %p (crip with-sig))
::  +norm-email: lowercase trimmed email, or empty if not plausibly an email
::
++  norm-email
  |=  raw=@t
  ^-  @t
  =/  clean=tape  (cass (trip (trim-ws raw)))
  ?:  (lth (lent clean) 3)  ''
  ?~  (find "@" clean)  ''
  (crip clean)
::  +norm-phone: keep ascii digits only; require at least 7 digits to match
::
++  norm-phone
  |=  raw=@t
  ^-  @t
  =/  digits=tape
    %+  skim  (trip raw)
    |=(c=@tD &((gte c '0') (lte c '9')))
  ?:  (lth (lent digits) 7)  ''
  (crip digits)
::  +norm-name: lowercase trimmed name with collapsed ascii whitespace
::
++  norm-name
  |=  raw=@t
  ^-  @t
  =/  tap=tape  (cass (trip (trim-ws raw)))
  =/  rev=tape
    %+  roll  tap
    |=  [c=@tD acc=tape]
    ?:  (is-ws c)
      ?~  acc  acc
      ?:  =(' ' i.acc)  acc
      [' ' acc]
    [c acc]
  (crip (flop rev))
::  +all-emails: collect normalized primary and secondary emails from a contact
::
++  all-emails
  |=  doc=(map @t json)
  ^-  (list @t)
  =/  raw=(list @t)
    :-  (map-gs doc 'email')
    (split-comma (map-gs doc 'other_emails'))
  =/  seen=(set @t)  ~
  =/  out=(list @t)  ~
  |-
  ?~  raw  (flop out)
  =/  em=@t  (norm-email i.raw)
  ?:  |(=('' em) (~(has in seen) em))  $(raw t.raw)
  $(raw t.raw, seen (~(put in seen) em), out [em out])
::  +all-phones: collect normalized primary and secondary phones from a contact
::
++  all-phones
  |=  doc=(map @t json)
  ^-  (list @t)
  =/  raw=(list @t)
    :-  (map-gs doc 'phone')
    (split-comma (map-gs doc 'other_phones'))
  =/  seen=(set @t)  ~
  =/  out=(list @t)  ~
  |-
  ?~  raw  (flop out)
  =/  tel=@t  (norm-phone i.raw)
  ?:  |(=('' tel) (~(has in seen) tel))  $(raw t.raw)
  $(raw t.raw, seen (~(put in seen) tel), out [tel out])
::  +sanitize-fields: normalize object fields with priority keys processed first
::
::    Processes known contact keys ahead of arbitrary keys so an object with
::    more than max-fields extra entries cannot crowd out identifying fields.
::
++  sanitize-fields
  |=  raw=(map @t json)
  ^-  (map @t json)
  =/  prio=(list [@t json])
    %+  murn  priority-keys
    |=  k=@t
    =/  v=(unit json)  (~(get by raw) k)
    ?~(v ~ `[k u.v])
  =/  prio-set=(set @t)  (silt priority-keys)
  =/  rest=(list [@t json])
    %+  sort
      %+  skim  ~(tap by raw)
      |=([k=@t *] !(~(has in prio-set) k))
    |=([[a=@t *] [b=@t *]] (aor a b))
  =/  ordered=(list [@t json])  (weld prio rest)
  %+  roll  ordered
  |=  [[k=@t v=json] acc=(map @t json)]
  ?:  (gte ~(wyt by acc) max-fields)  acc
  =/  ck=@t  (trim-ws k)
  ?.  (safe-key ck)  acc
  ?:  |(=('ship' ck) =('id' ck))  acc
  ?:  =('labels' ck)
    =/  labs=(list @t)  (parse-labels v)
    ?~  labs  acc
    (~(put by acc) 'labels' [%a (turn labs |=(l=@t s+l))])
  ?.  ?=([%s *] v)  acc
  =/  cap=@ud  ?:(|(=('notes' ck) =('note' ck)) max-note-len max-val-len)
  =/  cv=@t  (trim-utf8 (trim-ws p.v) cap)
  ?:  =('' cv)  acc
  (~(put by acc) ck s+cv)
::  +sanitize-contact: validate and normalize one incoming json contact
::
::    Returns ~ when the JSON is not an object, carries a non-string or
::    unparseable ship field, or lacks any identifying field (ship, nickname,
::    email, or phone).
::
++  sanitize-contact
  |=  jon=json
  ^-  (unit clean-contact)
  ?.  ?=([%o *] jon)  ~
  =/  ship-val=(unit json)  (~(get by p.jon) 'ship')
  =/  ship-check=(each (unit @p) ~)
    ?~  ship-val  [%& ~]
    ?~  u.ship-val  [%& ~]
    ?.  ?=([%s *] u.ship-val)  [%| ~]
    =/  raw-ship=@t  (trim-ws p.u.ship-val)
    ?:  =('' raw-ship)  [%& ~]
    =/  who=(unit @p)  (parse-ship raw-ship)
    ?~  who  [%| ~]
    [%& who]
  ?:  ?=(%| -.ship-check)  ~
  =/  who=(unit @p)  p.ship-check
  =/  raw-id=@t  (trim-ws (map-gs p.jon 'id'))
  =/  hid=(unit @ta)
    ?:  (valid-book-id raw-id)  ``@ta`raw-id
    ~
  =/  fields=(map @t json)  (sanitize-fields p.jon)
  ::  promote 'name' to 'nickname' when nickname is absent (wallet convention)
  =/  fields=(map @t json)
    =/  nick=@t  (map-gs fields 'nickname')
    =/  nam=@t   (map-gs fields 'name')
    ?.  &(=('' nick) !=('' nam))  fields
    (~(del by (~(put by fields) 'nickname' s+nam)) 'name')
  ::  non-ship contacts must have at least one identifying field
  =/  has-ident=?
    ?|  ?=(^ who)
        !=('' (map-gs fields 'nickname'))
        !=('' (map-gs fields 'email'))
        !=('' (map-gs fields 'phone'))
    ==
  ?.  has-ident  ~
  =/  fields=(map @t json)
    ?:  (~(has by fields) 'source')  fields
    (~(put by fields) 'source' s+'import')
  `[who hid fields]
::  +sanitize-book-entry: validate a single book contact edit (set-book)
::
++  sanitize-book-entry
  |=  jon=json
  ^-  (unit (map @t json))
  ?.  ?=([%o *] jon)  ~
  `(sanitize-fields p.jon)
::  +merge-fields: fill empty fields from incoming and union labels
::
::    Preserves existing non-empty values so user edits are not clobbered.
::    Reports whether the resulting map actually changed.
::
++  merge-fields
  |=  [old=(map @t json) inc=(map @t json)]
  ^-  [merged=(map @t json) changed=?]
  =/  items=(list [@t json])
    (sort ~(tap by inc) |=([[a=@t *] [b=@t *]] (aor a b)))
  =/  acc=(map @t json)  old
  =/  chg=?  %.n
  |-
  ?~  items  [acc chg]
  =/  [k=@t v=json]  i.items
  ?:  =('labels' k)
    =/  old-l=(list @t)  (parse-labels (fall (~(get by acc) 'labels') ~))
    =/  inc-l=(list @t)  (parse-labels v)
    =/  uni=(list @t)  (union-labels old-l inc-l)
    ?:  =(old-l uni)  $(items t.items)
    $(items t.items, acc (~(put by acc) 'labels' [%a (turn uni |=(l=@t s+l))]), chg %.y)
  ?:  =('source' k)
    ?:  (~(has by acc) 'source')  $(items t.items)
    $(items t.items, acc (~(put by acc) 'source' v), chg %.y)
  =/  cur=(unit json)  (~(get by acc) k)
  =/  has-name=?
    =/  nm=(unit json)  (~(get by acc) 'name')
    &(?=([~ %s *] nm) !=('' p.u.nm))
  =/  empty=?
    ?:  &(=('nickname' k) has-name)  %.n
    ?~  cur  %.y
    ?:  ?=([%s *] u.cur)  =('' p.u.cur)
    ?=(~ u.cur)
  ?.  empty  $(items t.items)
  $(items t.items, acc (~(put by acc) k v), chg %.y)
::  +overwrite-fields: let incoming fields win while keeping unimported keys
::
::    Preserves keys the importer cannot supply (such as overlay groups or
::    custom user fields) instead of wiping them on overwrite.
::
++  overwrite-fields
  |=  [old=(map @t json) inc=(map @t json)]
  ^-  (map @t json)
  (~(uni by old) inc)
::  +apply-dup: resolve a duplicate match under the selected strategy
::
::    A weak name-only match never drives destructive overwrite; it is
::    downgraded to merge so two people sharing a name cannot clobber each
::    other.
::
++  apply-dup
  |=  [mode=dup-mode weak=? old=(map @t json) inc=(map @t json)]
  ^-  dup-step
  =/  eff=dup-mode  ?:(&(=(%overwrite mode) weak) %merge mode)
  ?-    eff
      %skip
    [%skip ~]
  ::
      %merge
    =/  [merged=(map @t json) chg=?]  (merge-fields old inc)
    ?.  chg  [%skip ~]
    [%write merged]
  ::
      %overwrite
    [%write (overwrite-fields old inc)]
  ==
::  +index-book: build lookup tables over existing book entries in sorted order
::
++  index-book
  |=  book=(map @ta (map @t json))
  ^-  book-index
  =/  rows=(list [@ta (map @t json)])
    (sort ~(tap by book) |=([[a=@ta *] [b=@ta *]] (aor a b)))
  %+  roll  rows
  |=  [[id=@ta doc=(map @t json)] idx=book-index]
  (index-put idx id doc)
::  +index-remove: remove an id's stale email and phone pointers before update
::
++  index-remove
  |=  [idx=book-index id=@ta old=(map @t json)]
  ^-  book-index
  =/  em=(map @t @ta)
    %+  roll  (all-emails old)
    |=  [e=@t acc=_by-email.idx]
    ?.  =(`id (~(get by acc) e))  acc
    (~(del by acc) e)
  =/  ph=(map @t @ta)
    %+  roll  (all-phones old)
    |=  [p=@t acc=_by-phone.idx]
    ?.  =(`id (~(get by acc) p))  acc
    (~(del by acc) p)
  [em ph by-name.idx]
::  +index-put: add one contact's emails, phones, and name to the lookup index
::
::    Existing email/phone mappings keep their deterministic earlier id.
::    Name buckets stay sorted by aor and deduplicated.
::
++  index-put
  |=  [idx=book-index id=@ta doc=(map @t json)]
  ^-  book-index
  =/  em=(map @t @ta)
    %+  roll  (all-emails doc)
    |=  [e=@t acc=_by-email.idx]
    ?:  (~(has by acc) e)  acc
    (~(put by acc) e id)
  =/  ph=(map @t @ta)
    %+  roll  (all-phones doc)
    |=  [p=@t acc=_by-phone.idx]
    ?:  (~(has by acc) p)  acc
    (~(put by acc) p id)
  =/  nm=@t  (norm-name (map-gs doc 'nickname'))
  =/  by-nm=(map @t (list @ta))
    ?:  =('' nm)  by-name.idx
    =/  cur=(list @ta)  (~(gut by by-name.idx) nm ~)
    ?:  ?=(^ (find ~[id] cur))  by-name.idx
    (~(put by by-name.idx) nm (sort [id cur] aor))
  [em ph by-nm]
::  +match-book-indexed: find an existing book entry matching incoming fields
::
::    Checks explicit id, any normalized email (primary or secondary), any
::    normalized phone (7+ digits, primary or secondary), and finally
::    normalized nickname only when there are no email/phone conflicts and
::    at least one side has neither email nor phone.
::
++  match-book-indexed
  |=  $:  inc=(map @t json)
          hint=(unit @ta)
          book=(map @ta (map @t json))
          idx=book-index
      ==
  ^-  (unit [id=@ta by=match-kind])
  ?:  ?&(?=(^ hint) (~(has by book) u.hint))  `[u.hint %id]
  =/  inc-mails=(list @t)  (all-emails inc)
  =/  em-hit=(unit @ta)
    (first-indexed inc-mails by-email.idx)
  ?^  em-hit  `[u.em-hit %email]
  =/  inc-tels=(list @t)  (all-phones inc)
  =/  ph-hit=(unit @ta)
    (first-indexed inc-tels by-phone.idx)
  ?^  ph-hit  `[u.ph-hit %phone]
  =/  inc-name=@t  (norm-name (map-gs inc 'nickname'))
  ?:  =('' inc-name)  ~
  =/  cands=(list @ta)  (~(gut by by-name.idx) inc-name ~)
  =/  inc-has-contact=?  |(?=(^ inc-mails) ?=(^ inc-tels))
  |-
  ?~  cands  ~
  =/  doc=(unit (map @t json))  (~(get by book) i.cands)
  ?~  doc  $(cands t.cands)
  ::  re-check current nickname in case an earlier overwrite changed it
  ?.  =(inc-name (norm-name (map-gs u.doc 'nickname')))
    $(cands t.cands)
  =/  doc-mails=(list @t)  (all-emails u.doc)
  =/  doc-tels=(list @t)   (all-phones u.doc)
  =/  doc-has-contact=?  |(?=(^ doc-mails) ?=(^ doc-tels))
  ::  if both sides carry email or phone and neither matched above, they differ
  ?:  &(inc-has-contact doc-has-contact)  $(cands t.cands)
  `[i.cands %name]
::  +match-book: convenience wrapper around indexed matching for direct callers
::
++  match-book
  |=  [inc=(map @t json) hint=(unit @ta) book=(map @ta (map @t json))]
  ^-  (unit @ta)
  =/  hit=(unit [id=@ta by=match-kind])
    (match-book-indexed inc hint book (index-book book))
  ?~(hit ~ `id.u.hit)
::  +plan-import: compute deterministic writes and counts for an import batch
::
::    Folds incoming entries in order against existing overlays and book
::    entries, handling duplicates both against stored contacts and within
::    the same batch. Never creates an overlay for our own ship.
::
++  plan-import
  |=  $:  our=@p
          mode=dup-mode
          cur-overlays=(map @p (map @t json))
          cur-book=(map @ta (map @t json))
          incoming=(list json)
      ==
  ^-  import-plan
  =/  ov=_cur-overlays  cur-overlays
  =/  bk=_cur-book      cur-book
  =/  idx=book-index    (index-book cur-book)
  =/  used=(set @ta)    ~(key by cur-book)
  =/  w-ov=(map @p json)   ~
  =/  w-bk=(map @ta json)  ~
  =/  created=@ud  0
  =/  updated=@ud  0
  =/  skipped=@ud  0
  =/  invalid=@ud  0
  =/  total=@ud    (lent incoming)
  |-
  ?~  incoming
    :*  (sort ~(tap by w-ov) |=([[a=@p *] [b=@p *]] (lth a b)))
        (sort ~(tap by w-bk) |=([[a=@ta *] [b=@ta *]] (aor a b)))
        created
        updated
        skipped
        invalid
        total
    ==
  =/  clean=(unit clean-contact)  (sanitize-contact i.incoming)
  ?~  clean
    $(incoming t.incoming, invalid +(invalid))
  ?^  ship.u.clean
    =/  who=@p  u.ship.u.clean
    ?:  =(who our)
      $(incoming t.incoming, skipped +(skipped))
    =/  ex=(unit (map @t json))  (~(get by ov) who)
    ?~  ex
      %=  $
        incoming  t.incoming
        ov        (~(put by ov) who fields.u.clean)
        w-ov      (~(put by w-ov) who [%o fields.u.clean])
        created   +(created)
      ==
    =/  step=dup-step  (apply-dup mode %.n u.ex fields.u.clean)
    ?:  ?=(%skip -.step)
      $(incoming t.incoming, skipped +(skipped))
    %=  $
      incoming  t.incoming
      ov        (~(put by ov) who doc.step)
      w-ov      (~(put by w-ov) who [%o doc.step])
      updated   +(updated)
    ==
  ::  non-ship contact -> /contacts/book/
  =/  hit=(unit [id=@ta by=match-kind])
    (match-book-indexed fields.u.clean id.u.clean bk idx)
  ?~  hit
    =/  nid=@ta  (next-book-id fields.u.clean id.u.clean used)
    %=  $
      incoming  t.incoming
      bk        (~(put by bk) nid fields.u.clean)
      idx       (index-put idx nid fields.u.clean)
      used      (~(put in used) nid)
      w-bk      (~(put by w-bk) nid [%o fields.u.clean])
      created   +(created)
    ==
  =/  ex=(map @t json)  (~(got by bk) id.u.hit)
  =/  step=dup-step  (apply-dup mode =(%name by.u.hit) ex fields.u.clean)
  ?:  ?=(%skip -.step)
    $(incoming t.incoming, skipped +(skipped))
  %=  $
    incoming  t.incoming
    bk        (~(put by bk) id.u.hit doc.step)
    idx       (index-put (index-remove idx id.u.hit ex) id.u.hit doc.step)
    w-bk      (~(put by w-bk) id.u.hit [%o doc.step])
    updated   +(updated)
  ==
::  +parse-import-request: validate an import request json object
::
++  parse-import-request
  |=  jon=json
  ^-  (each [mode=dup-mode contacts=(list json)] @t)
  ?.  ?=([%o *] jon)
    [%| 'Request body must be a JSON object.']
  =/  mraw=@t  (map-gs p.jon 'mode')
  =/  mode=(unit dup-mode)  (parse-mode mraw)
  ?~  mode
    [%| 'Invalid duplicate mode. Use skip, merge, or overwrite.']
  =/  cval=(unit json)  (~(get by p.jon) 'contacts')
  ?.  ?=([~ %a *] cval)
    [%| 'Field "contacts" must be a JSON array.']
  ?:  (gth (lent p.u.cval) max-batch)
    [%| 'Import is limited to 1000 contacts at a time.']
  [%& u.mode p.u.cval]
::  +encode-summary: json response body for a completed import plan
::
++  encode-summary
  |=  plan=import-plan
  ^-  json
  %-  pairs:enjs:format
  :~  ['created' (numb:enjs:format created.plan)]
      ['updated' (numb:enjs:format updated.plan)]
      ['skipped' (numb:enjs:format skipped.plan)]
      ['invalid' (numb:enjs:format invalid.plan)]
      ['total' (numb:enjs:format total.plan)]
  ==
::  +json-map: extract object map from json, empty map otherwise
::
++  json-map
  |=  j=json
  ^-  (map @t json)
  ?.  ?=([%o *] j)  ~
  p.j
::  +safe-key: reject empty, overly long, control, or js-unsafe property names
::
::    Blocks __proto__, constructor, and prototype to protect JS clients
::    that materialize contact objects from JSON.
::
++  safe-key
  |=  k=@t
  ^-  ?
  =/  tap=tape  (trip k)
  =/  len=@ud  (lent tap)
  ?:  |(=(0 len) (gth len max-key-len))  %.n
  ?:  |(=('__proto__' k) =('constructor' k) =('prototype' k))  %.n
  (levy tap |=(c=@tD &((gte c 0x20) !=(0x7f c))))
::  +parse-labels: normalize a labels array or comma-separated string
::
++  parse-labels
  |=  v=json
  ^-  (list @t)
  =/  raw=(list @t)
    ?:  ?=([%a *] v)
      %+  murn  p.v
      |=(j=json ?.(?=([%s *] j) ~ `p.j))
    ?:  ?=([%s *] v)
      (split-comma p.v)
    ~
  (union-labels ~ raw)
::  +union-labels: merge two label lists with case-insensitive deduplication
::
++  union-labels
  |=  [a=(list @t) b=(list @t)]
  ^-  (list @t)
  =/  all=(list @t)  (weld a b)
  =/  seen=(set @t)  ~
  =/  out=(list @t)  ~
  |-
  ?~  all  (flop out)
  ?:  (gte (lent out) max-labels)  (flop out)
  =/  clean=@t  (trim-utf8 (trim-ws i.all) 64)
  ?:  =('' clean)  $(all t.all)
  =/  low=@t  (crip (cass (trip clean)))
  ?:  (~(has in seen) low)  $(all t.all)
  $(all t.all, seen (~(put in seen) low), out [clean out])
::  +split-comma: split a cord on commas
::
++  split-comma
  |=  raw=@t
  ^-  (list @t)
  =/  tap=tape  (trip raw)
  =/  cur=tape  ~
  =/  out=(list @t)  ~
  |-
  ?~  tap
    =/  last=@t  (trim-ws (crip (flop cur)))
    (flop ?:(=(last '') out [last out]))
  ?:  =(',' i.tap)
    =/  part=@t  (trim-ws (crip (flop cur)))
    $(tap t.tap, cur ~, out ?:(=(part '') out [part out]))
  $(tap t.tap, cur [i.tap cur])
::  +first-indexed: look up the first key in keys present in idx-map
::
++  first-indexed
  |=  [keys=(list @t) idx-map=(map @t @ta)]
  ^-  (unit @ta)
  |-
  ?~  keys  ~
  =/  hit=(unit @ta)  (~(get by idx-map) i.keys)
  ?^  hit  hit
  $(keys t.keys)
::  +map-gs: read a string field from a json map, empty if absent or non-string
::
++  map-gs
  |=  [m=(map @t json) k=@t]
  ^-  @t
  =/  v=(unit json)  (~(get by m) k)
  ?.  ?=([~ %s *] v)  ''
  p.u.v
::  +is-ws: ascii whitespace check
::
++  is-ws
  |=  c=@tD
  ^-  ?
  |(=(0x20 c) =(0x9 c) =(0xa c) =(0xd c))
::  +trim-ws: strip leading and trailing ascii whitespace
::
++  trim-ws
  |=  raw=@t
  ^-  @t
  =/  tap=tape  (trip raw)
  =/  left=tape
    |-  ^-  tape
    ?~  tap  ~
    ?.  (is-ws i.tap)  tap
    $(tap t.tap)
  =/  rev=tape  (flop left)
  =/  right=tape
    |-  ^-  tape
    ?~  rev  ~
    ?.  (is-ws i.rev)  rev
    $(rev t.rev)
  (crip (flop right))
::  +trim-utf8: truncate cord to at most max unicode codepoints safely
::
::    Drops malformed non-UTF-8 cords to empty rather than splitting a
::    multi-byte sequence.
::
++  trim-utf8
  |=  [t=@t max=@ud]
  ^-  @t
  =/  cps=(unit (list @c))  (mole |.((tuba (trip t))))
  ?~  cps  ''
  ?:  (lte (lent u.cps) max)  t
  (crip (tufa (scag max u.cps)))
--
