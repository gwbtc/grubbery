::  eyre-pages: the urls grubbery has cached in eyre, by owning grub
::
|_  pages=eyre-pages:nexus
++  grow
  |%
  ++  noun  pages
  ++  json
    ^-  ^json
    %-  pairs:enjs:format
    %+  turn  ~(tap by pages)
    |=  [url=@t owner=rail:tarball hash=@uv]
    :-  url
    %-  pairs:enjs:format
    :~  ['owner' s+(spat (snoc path.owner name.owner))]
        ['hash' s+(scot %uv hash)]
    ==
  ++  mime  [/application/json (as-octs:mimes:html (en:json:html json))]
  --
++  grab
  |%
  ++  noun  eyre-pages:nexus
  --
--
