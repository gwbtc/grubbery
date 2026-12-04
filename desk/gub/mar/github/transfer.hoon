::  mar/github/transfer: one git transport request and how far it has got.
::
::  grow:json is a SUMMARY, not the data. A finished transfer holds a
::  packfile — binary, and megabytes of it on a cold clone — which nothing
::  useful renders. The json answers what you actually ask of a transfer:
::  which operation, against which repo, how it ended, how much came back.
::  The bytes stay a noun.
::
::  There is no grab:json for the same reason: a transfer cannot be rebuilt
::  from its summary, and accepting one would let a hand-written file claim
::  bytes that were never fetched.
::
/<  gh  /lib/sur/github.hoon
=,  gh
|_  =transfer
++  grab
  |%
  ++  noun  ^transfer
  --
++  grow
  |%
  ++  noun  transfer
  ++  json
    ^-  ^json
    %-  pairs:enjs:format
    ?-    -.transfer
        %pending
      :~  ['status' s+'pending']
          ['op' s+(op-of req.transfer)]
          ['repo' s+(repo-of req.transfer)]
      ==
        %done
      :~  ['status' s+'done']
          ['bytes' (numb:enjs:format p.octs.transfer)]
      ==
        %fail
      :~  ['status' s+'fail']
          :-  'error'
          :-  %s
          %-  crip
          %-  of-wall:format
          (turn tang.transfer |=(t=tank (of-wall:format (wash [0 80] t))))
      ==
    ==
  ++  mime  [/application/json (as-octs:mimes:html -:txt)]
  ++  txt   [(en:json:html json)]~
  --
--
