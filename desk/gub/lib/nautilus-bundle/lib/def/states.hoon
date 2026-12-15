::  states: whams whose condition you set, until their rule comes round
::
::  A wham is something you want to know the condition of -- a server, a
::  plant, a backup, a chore. You put it in one of three places, and it
::  stays there. Reading one is reading it: nothing is recomputed, and no
::  answer depends on when the question was asked.
::
::  What moves a wham is a timer. A wham may carry a recurrence rule,
::  and then the tick ahead of it is armed: when that rings the wham goes
::  back to not-known and the tick after it is armed. So the state is
::  known until the next timer, which is the whole of the idea.
::
::  A wham need not carry one. With no rule there is no timer and nothing
::  moves it: what you said stands until you say otherwise. That is the
::  plainest kind of wham there is, and a new one starts that way.
::
::  The rule ticks at indices, not at offsets from an answer: the bins go
::  out sunday at nine, and saying so on saturday covers this sunday and
::  not next. A tick is index n of the rule, and a wham keeps the index
::  of the tick it is waiting for.
::
/<  rules  /lib/def/rules.hoon
|%
::  $health: where a wham stands -- good, bad, or not known.
::
::  A loobean under a unit says that and nothing else: ~ is the absence
::  of a verdict, `%& and `%| are the two verdicts. All three can be set
::  and all three are read back, so there is one type here and not two.
::
+$  health  (unit ?)
::  $recur: a recurrence a wham can be tracked on.
::
::  Named as /lib/calendar names it, and not "rule", because a wham's
::  field is called rule: `rule=(unit rule)` puts the face in front of
::  the type and the mark booms trying to read it.
::
::  kind names one of /lib/rules' kinds. It is a name and not a rail
::  because the kinds are imported where they are used, at compile time,
::  so nothing resolves one out of the namespace.
::
::  args is the kind's own json, which only the kind file understands.
::  start anchors index 0.
::
::  zone is a pytz name. A kind answers in naive local time, so nine on
::  sunday is not yet a moment: the zone is what makes it one. ~ means
::  UTC, which is a real answer and the wrong one for anybody who lives
::  somewhere.
::
+$  recur
  $:  kind=@tas
      args=(map @t json)
      start=@da
      zone=(unit @t)
  ==
::  $wham: one tracked condition.
::
::  There is no fourth state: health is where it stands and at is when it
::  got there. idx is the tick it is waiting for and until is when that
::  tick falls -- both written when the timer is armed, so a reader never
::  runs a rule.
::
::  rule is ~ for a wham nothing moves. until is ~ either way when there
::  is no tick ahead: no rule at all, or a rule that has run out.
::
::  room names the room it is kept in, over in nautilus, or '' for one
::  that is kept nowhere. It is a name and not a road: nothing here
::  reads it, and nothing here needs nautilus to exist. What it is for
::  is a reader that holds both -- a plan that can colour a room by the
::  whams standing in it.
::
+$  wham
  $:  name=@t
      room=@ta
      rule=(unit recur)
      =health
      at=@da
      until=(unit @da)
      idx=@ud
  ==
::  +moment: when a rule's tick idx falls, as a real instant.
::
::  The kind answers in naive local time and the zone turns that into an
::  instant. A wall-clock moment is two instants in a DST overlap, where
::  the earlier is the one taken, and none at all in a spring-forward
::  gap -- a tick that does not happen, same as a dead index.
::
::  A kind that crashes on its own args is treated the same way: the
::  wham goes quiet rather than taking its caller down.
::
++  moment
  |=  [k=kind:rules =recur idx=@ud]
  ^-  (unit @da)
  =/  res  (mule |.((k args.recur start.recur idx)))
  ?:  ?=(%| -.res)  ~
  ?~  p.res  ~
  =/  real=(list @da)  (realize:rules zone.recur u.p.res)
  ?~(real ~ `i.real)
::  +arm: a wham with its next timer written down.
::
::  idx is the tick being waited for, so arming is finding the first tick
::  of the rule still ahead of now. Used when a wham is made, when its
::  rule changes, and when its timer rings -- the only three times a rule
::  is run at all.
::
::  A wham with no rule has no timer, which is not a failure to find one:
::  nothing is meant to move it.
::
::  A rule is anchored at the moment it is set, so a fresh one finds its
::  tick in a step or two. The bound is for a rule handed an anchor far in
::  the past, which would otherwise be walked from there.
::
++  arm
  |=  [k=(unit kind:rules) =wham now=@da]
  ^-  ^wham
  ?~  rule.wham  wham(until ~)
  ?~  k           wham(until ~)
  =/  idx=@ud    idx.wham
  =/  tries=@ud  1.000
  |-
  =/  m=(unit @da)  (moment u.k u.rule.wham idx)
  ?:  ?&(?=(^ m) (gth u.m now))
    wham(until m, idx idx)
  ?:  =(0 tries)  wham(until ~, idx idx)
  $(idx +(idx), tries (dec tries))
--
