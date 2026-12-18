::  kept: the lanes a grub follows, poked back by /sys/grub.
::
::    Each is a bend -- steps up, then the lane below that ancestor --
::    so the set reads in the asker's own terms. $kept in
::    /lib/nexus.hoon, written out as a mark states a shape.
::
|_  subs=(set [p=@ud q=(each [path=path name=@ta] path)])
++  grab
  |%
  ++  noun  ,(set [@ud (each [path @ta] path)])
  --
++  grow
  |%
  ++  noun  subs
  --
--
