::  mar/github/transfer-ask: a request to open a git transport.
::
::  This is a poke's mark, not a grub's. It exists so the kernel validates
::  the shape before the dispatcher sees it: a poke arrives as a bask, is
::  checked against this type, and reaches the fiber as a vase typed by it —
::  so the dispatcher extracts with !< rather than clamming a bare noun, and
::  a malformed ask is refused by the kernel with the mark named.
::
::  grow:json is for reading the queue, not for poking: the body of a %pack
::  is a packfile, so the summary reports which operation and which repo.
::
/<  gh  /lib/sur/github.hoon
=,  gh
|_  =transfer-ask
++  grab
  |%
  ++  noun  ^transfer-ask
  --
++  grow
  |%
  ++  noun  transfer-ask
  ++  json
    ^-  ^json
    %-  pairs:enjs:format
    :~  ['id' s+id.transfer-ask]
        ['op' s+(op-of req.transfer-ask)]
        ['repo' s+(repo-of req.transfer-ask)]
    ==
  ++  mime  [/application/json (as-octs:mimes:html -:txt)]
  ++  txt   [(en:json:html json)]~
  --
--
