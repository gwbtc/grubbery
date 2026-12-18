::  grub-req: a grub's question about itself, for /sys/grub
::
::    Every poke to a /sys service is validated against its mark before
::    it is dispatched, so a service without one is never reached: the
::    poke fails validation and the asker waits for an answer that never
::    comes. The shape is $grub-req in /lib/nexus.hoon, written out here
::    as its siblings are -- a mark states a shape, it does not import
::    one.
::
|_  req=$%([%here ~] [%kept ~])
++  grab
  |%
  ++  noun  ,$%([%here ~] [%kept ~])
  --
++  grow
  |%
  ++  noun  req
  --
--
