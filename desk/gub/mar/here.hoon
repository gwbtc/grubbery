::  here: where a grub stands, poked back by /sys/grub.
::
::    The pant is the walk from the grub up to the root, each step its
::    directory name and the neck of the nexus there, if any. It stops
::    at the first ancestor the asker may not peek, and `root` says
::    whether it reached the top. $here in /lib/nexus.hoon; written out
::    here because a mark states a shape rather than importing one.
::
|_  loc=[pant=(list [dir=@ta neck=(unit [path=path name=@ta])]) name=@ta root=?]
++  grab
  |%
  ++  noun  ,[(list [@ta (unit [path @ta])]) @ta ?]
  --
++  grow
  |%
  ++  noun  loc
  --
--
