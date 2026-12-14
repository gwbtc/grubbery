::  /lib/shell/uninstall: target resolution and built-in root guards
::  for POST /uninstall.
::
|%
::  +protected-roots: built-in roots that must never be uninstalled
::
++  protected-roots
  ^-  (set path)
  (silt `(list path)`~[/apps/shell])
::  +uninstall-target: resolve an uninstall root to the path to cull, or ~
::
::    Three spellings are accepted: a desk-nested app resolves to its
::    enclosing desk root (uninstall removes the whole desk), a desk
::    root resolves to itself, and a bare /apps/<app> resolves to itself
::    unless it is in +protected-roots. Anything else is refused.
::
++  uninstall-target
  |=  rt=(unit path)
  ^-  (unit path)
  ?~  rt  ~
  =/  target=(unit path)
    ?:  ?=([%apps %shell %desks @ %desk %data @ ~] u.rt)
      `/apps/shell/desks/[i.t.t.t.u.rt]
    ?:  ?=([%apps %shell %desks @ ~] u.rt)
      `u.rt
    ?:  ?=([%apps @ ~] u.rt)
      `u.rt
    ~
  ?~  target  ~
  ?:  (~(has in protected-roots) u.target)  ~
  target
--
