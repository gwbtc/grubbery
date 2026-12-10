|%
:: grab the head of a list if it exists
::
++  glow
  |*  =(list)
  ^-  (unit _?>(?=(^ list) i.list))
  ?~(list ~ `i.list)
++  jo
  |_  jon=json
  ++  get
    |=  =path :: insane path
    ^-  (unit json)
    ?~  path
      [~ jon]
    ?@  jon  ~
    ?+    -.jon  ~
        %o
      ?~  get=(~(get by p.jon) i.path)
        ~
      $(path t.path, jon u.get)
      ::
        %a
      ?~  rus=(rush i.path dem:ag)
        ~
      ?~  wag=(swag [u.rus 1] p.jon)
        ~
      $(path t.path, jon i.wag)
    ==
  ::
  ++  got                                               ::  need value by key
    |=  =path
    (need (get path))
  ::
  ++  gut                                               ::  fall value by key
    |=  [=path jon=json]
    (fall (get path) jon)
  ::
  ++  has                                               ::  key existence check
    |*  =path
    !=(~ (get path))
  :: de-json after get
  ::
  ++  deg
    |*  [=path [de=$-(json *)]]
    (bind (get path) de)
  ::
  ++  dog
    |*  [=path [de=$-(json *)]]
    (de (got path))
  ::
  ++  dug
    |*  [=path [de=$-(json *)] fel=*]
    (fall (deg path de) fel)
  ::
  ++  del
    |=  =path
    ^-  json
    ?>  ?=(^ path)
    ?:  ?=([i=@ta t=~] path)
      ?@  jon  jon
      ?+    -.jon  jon
          %o
        [%o p=(~(del by p.jon) i.path)]
        ::
          %a
        ?~  rus=(rush i.path dem:ag)
          jon
        [%a p=(oust [u.rus 1] p.jon)]
      ==
    ?@  jon  jon
    ?+    -.jon  jon
        %o
      ?~  get=(~(get by p.jon) i.path)
        jon
      [%o p=(~(put by p.jon) i.path $(path t.path, jon u.get))]
      ::
        %a
      ?~  rus=(rush i.path dem:ag)
        jon
      ?~  wag=(swag [u.rus 1] p.jon)
        jon
      [%a p=(into (oust [u.rus 1] p.jon) u.rus $(path t.path, jon i.wag))]
    ==
  ::
  ++  put
    |=  [=path val=json]
    ^-  json
    =-  (fall - jon)
    %-  mole  |.
    |-
    ^-  json
    ?>  ?=(^ path)
    ?:  ?=([i=@ta t=~] path)
      ?@  jon  jon
      ?+    -.jon  jon
        %a  [%a p=(into p.jon (rash i.path dem:ag) val)]
          %o
        :: remove leading ! to allow escaping array creation
        ::
        =?  i.path  ?=(%'!' (end 3 i.path))  (rsh [3 1] i.path)
        [%o p=(~(put by p.jon) i.path val)]
      ==
    ?@  jon  jon
    ?+    -.jon  jon
        %o
      :: remove leading ! to allow escaping array creation
      ::
      =?  i.path  ?=(%'!' (end 3 i.path))  (rsh [3 1] i.path)
      ?^  get=(~(get by p.jon) i.path)
        [%o p=(~(put by p.jon) i.path $(path t.path, jon u.get))]
      ?^  (biff (glow t.path) (curr rush dem:ag))
        [%o p=(~(put by p.jon) i.path $(path t.path, jon a+~))]
      [%o p=(~(put by p.jon) i.path $(path t.path, jon o+~))]
      ::
        %a
      =/  idx=@ud  (rash i.path dem:ag)
      ?^  wag=(swag [idx 1] p.jon)
        [%a p=(into (oust [idx 1] p.jon) idx $(path t.path, jon i.wag))]
      ?^  (biff (glow t.path) (curr rush dem:ag))
        [%a p=(into p.jon idx $(path t.path, jon a+~))]
      [%a p=(into p.jon idx $(path t.path, jon o+~))]
    ==
  ::
  ++  mar
    |=  [=path val=(unit json)]
    ?~  val
      (del path)
    (put path u.val)
  ::
  ++  gas
    |=  vals=(list [=path val=json])
    ^-  json
    ?~  vals
      jon
    $(vals t.vals, jon (put path.i.vals val.i.vals))
  :: named single-key access over the path engine above. the json is the
  :: door's sample, so a getter takes only the key (or nothing) -- reach
  :: for the type you want, a string or a number or an array, not a raw
  :: path. a nested read still taps the path arms (+get, +dug) directly.
  ::
  ++  get-field
    |=  k=@t
    ^-  (unit json)
    (get ~[k])
  ::
  ++  get-string
    |=  k=@t
    ^-  (unit @t)
    =/  v  (get ~[k])
    ?.(?=([~ %s *] v) ~ `p.u.v)
  ::  +get-number: the aura says which number to read it as. json spells
  ::  one number type and a reader wants a particular one. %n carries the
  ::  digits as text, so the aura's own parser reads them.
  ::
  ++  get-number
    |*  [k=@t aura=?(%ud %rs)]
    =/  v  (get ~[k])
    ?.  ?=([~ ?(%n %s) *] v)  ~
    ?-  aura
      %ud  (rush p.u.v dim:ag)
      %rs  (rush p.u.v royl-rs:so)
    ==
  ::
  ++  get-bool
    |=  k=@t
    ^-  (unit ?)
    =/  v  (get ~[k])
    ?.(?=([~ %b *] v) ~ `p.u.v)
  ::
  ++  get-object
    |=  k=@t
    ^-  (unit json)
    =/  v  (get ~[k])
    ?.(?=([~ %o *] v) ~ v)
  ::
  ++  get-array
    |=  k=@t
    ^-  (unit (list json))
    =/  v  (get ~[k])
    ?.(?=([~ %a *] v) ~ `p.u.v)
  ::
  ++  get-strings
    |=  k=@t
    ^-  (unit (list @t))
    =/  v  (get-array k)
    ?~  v  ~
    `(murn u.v |=(x=json ?:(?=([%s *] x) `p.x ~)))
  ::
  ++  get-values
    ^-  (unit (list json))
    ?.  ?=([%o *] jon)  ~
    `(turn ~(tap by p.jon) |=([* v=json] v))
  ::  the same reads with a value to fall back on, for a caller that has
  ::  an answer for an absent or unreadable field and does not need to
  ::  tell the two apart. +get-* is the one that says which it was.
  ::
  ++  gut-field
    |=  [k=@t d=json]
    ^-  json
    (fall (get-field k) d)
  ::
  ++  gut-string
    |=  [k=@t d=@t]
    ^-  @t
    (fall (get-string k) d)
  ::
  ++  gut-number
    |*  [k=@t aura=?(%ud %rs) d=*]
    (fall (get-number k aura) d)
  ::
  ++  gut-bool
    |=  [k=@t d=?]
    ^-  ?
    (fall (get-bool k) d)
  ::
  ++  gut-object
    |=  [k=@t d=json]
    ^-  json
    (fall (get-object k) d)
  ::
  ++  gut-array
    |=  [k=@t d=(list json)]
    ^-  (list json)
    (fall (get-array k) d)
  ::
  ++  gut-strings
    |=  [k=@t d=(list @t)]
    ^-  (list @t)
    (fall (get-strings k) d)
  ::
  ++  gut-values
    |=  d=(list json)
    ^-  (list json)
    (fall get-values d)
  --
:: element access into a (list json) by index. the list is the door's
:: sample, so a getter takes only the index.
::
++  ja
  |_  l=(list json)
  ++  get-field-at
    |=  i=@ud
    ^-  (unit json)
    ?:((gte i (lent l)) ~ `(snag i l))
  ::
  ++  get-string-at
    |=  i=@ud
    ^-  (unit @t)
    =/  v  (get-field-at i)
    ?.(?=([~ %s *] v) ~ `p.u.v)
  ::
  ++  get-number-at
    |*  [i=@ud aura=?(%ud %rs)]
    =/  v  (get-field-at i)
    ?.  ?=([~ ?(%n %s) *] v)  ~
    ?-  aura
      %ud  (rush p.u.v dim:ag)
      %rs  (rush p.u.v royl-rs:so)
    ==
  ::
  ++  get-bool-at
    |=  i=@ud
    ^-  (unit ?)
    =/  v  (get-field-at i)
    ?.(?=([~ %b *] v) ~ `p.u.v)
  ::
  ++  gut-field-at
    |=  [i=@ud d=json]
    ^-  json
    (fall (get-field-at i) d)
  ::
  ++  gut-string-at
    |=  [i=@ud d=@t]
    ^-  @t
    (fall (get-string-at i) d)
  ::
  ++  gut-number-at
    |*  [i=@ud aura=?(%ud %rs) d=*]
    (fall (get-number-at i aura) d)
  ::
  ++  gut-bool-at
    |=  [i=@ud d=?]
    ^-  ?
    (fall (get-bool-at i) d)
  --
--
