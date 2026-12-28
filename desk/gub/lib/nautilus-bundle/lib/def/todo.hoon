::  def/todo: a room's list of things to do.
::
::    The first of the defaults every room can reach. It is deliberately
::    small: a list of lines, each done or not, in the order you wrote
::    them. No priorities, no projects. Something that wants those is a
::    different thing and should be built as one.
::
::    It does keep time. When a line was written and when it was struck
::    or unstruck is the record of what you actually did, which is the
::    part worth having after the list itself stops mattering.
::
::    Pure. It takes a list and gives a list back, so a nexus serving it
::    can be tested without a ship, and a room that keeps its todo
::    somewhere unusual can use the same arms.
::
|%
::  $item: one line. Done is not a deletion: a list you have finished is
::  a record of what you did, and striking a line through it says more
::  than its absence would.
::
::    born is a unit because a line written before any of this was
::    recorded has no creation time and never will: ~ is "not known",
::    which is the truth, where a made-up date would not be.
::
+$  item  [said=@t done=? born=(unit @da) past=(list change)]
+$  list-of  (list item)
::  $change: a moment done flipped, and what it flipped TO.
::
::    The state is stored next to the time rather than inferred from the
::    position: counting flips to work out whether the third one left it
::    struck is the kind of derivation that is wrong once and then wrong
::    forever. done on the item says where it stands now, and the last
::    change says the same thing -- deliberately, so a history that
::    disagrees with the item is visibly broken rather than quietly so.
::
+$  change  [when=@da done=?]
::  +add: a new line at the end. The order is the order you wrote them,
::  which is the only order a list this small needs.
::
::    An empty history, not one entry saying it started unstruck: born
::    is when it began and done says it is not struck, so a change would
::    record nothing that is not already said.
::
++  add
  |=  [l=list-of said=@t now=@da]
  ^-  list-of
  ?:  =('' (trim-ends said))  l
  (snoc l [(trim-ends said) %.n `now ~])
::  +strike: done or not done at an index, out of range is no change
::
::    The flip is appended as it happens, so the history is in the order
::    it occurred and the last entry is always the current state.
::
++  strike
  |=  [l=list-of i=@ud now=@da]
  ^-  list-of
  ?:  (gte i (lent l))  l
  %+  turn  (spin-index l)
  |=  [n=@ud =item]
  ?.  =(n i)  item
  =/  now-done=?  !done.item
  item(done now-done, past (snoc past.item [now now-done]))
::  +drop-at: remove a line, out of range is no change
::
++  drop-at
  |=  [l=list-of i=@ud]
  ^-  list-of
  ?:  (gte i (lent l))  l
  %+  murn  (spin-index l)
  |=([n=@ud =item] ?:(=(n i) ~ `item))
::  +clear-done: every struck line goes. The one destructive arm, so it
::  is the one a page should ask about before calling.
::
++  clear-done
  |=  l=list-of
  ^-  list-of
  (skip l |=(=item done.item))
::  +left: how many are not done, which is the number a room shows
::
++  left
  |=  l=list-of
  ^-  @ud
  (lent (skip l |=(=item done.item)))
::  +spin-index: each item with its position
::
++  spin-index
  |=  l=list-of
  ^-  (list [@ud item])
  =/  n=@ud  0
  |-  ^-  (list [@ud item])
  ?~  l  ~
  [[n i.l] $(l t.l, n +(n))]
::  +trim-ends: a line without leading or trailing spaces. A todo is
::  typed, and a typed line picks up both.
::
++  trim-ends
  |=  t=@t
  ^-  @t
  =/  tap=tape  (trip t)
  =.  tap  (fall (find-start tap) ~)
  (crip (flop (fall (find-start (flop tap)) ~)))
::  +find-start: the tape from its first non-space
::
++  find-start
  |=  tap=tape
  ^-  (unit tape)
  |-  ^-  (unit tape)
  ?~  tap  `~
  ?:(=(' ' i.tap) $(tap t.tap) `tap)
--
