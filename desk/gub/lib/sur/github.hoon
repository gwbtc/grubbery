::  sur/github: the shapes GitHub traffic takes on this ship.
::
::  A transport request and its outcome. Both the nexus that performs it and
::  the nexus that asks for it reason about these, and the /github/transfer
::  mark validates them on the way into the namespace, so the shape is
::  declared once here rather than restated by each reader.
::
|%
::  +$  transfer-request: one git transport operation.
::
::  Transport is git's own wire protocol tunnelled over HTTP ("smart HTTP"),
::  which is what clone and push use — not the REST api. The four ops are its
::  four steps: discovery asks a repo which refs it has, pack sends the wants
::  and receives a packfile, and the push pair is those two for writing.
::
::  repo is 'owner/name'. account names which connected GitHub login to go
::  as, and '' means any.
::
+$  transfer-request
  $%  [%discovery account=@t repo=@t]
      [%pack account=@t repo=@t body=octs]
      [%push-discovery account=@t repo=@t]
      [%push account=@t repo=@t body=octs]
  ==
::  +$  transfer-ask: what a consumer pokes to open a transfer.
::
::  The id is the consumer's own: it keeps xfer/<id> before poking, so the
::  answer cannot land before it is listening. Nothing here says "transfer"
::  twice — the mark on the poke is what distinguishes it from a REST call,
::  so the shape carries no tag of its own.
::
+$  transfer-ask  [id=@t req=transfer-request]
::  +$  transfer: one transport request and how far it has got.
::
::  This is the whole content of the grub the asking nexus keeps and reads
::  its answer out of, so these three states are what it sees. %done carries
::  the packfile verbatim, which is why this is a mark of its own rather than
::  json: the bytes are binary and can run to megabytes.
::
+$  transfer
  $%  [%pending req=transfer-request]  ::  asked for, not sent yet
      [%done =octs]                    ::  the packfile came back
      [%fail =tang]                    ::  it did not
  ==
::  +repo-of: which repo a request is against.
::
::  Every op carries a repo, but at a different axis — the two with a body
::  are four-tuples and the two without are three — so it cannot be read off
::  the union and has to be switched for.
::
++  repo-of
  |=  req=transfer-request
  ^-  @t
  ?-  -.req
    %discovery       repo.req
    %pack            repo.req
    %push-discovery  repo.req
    %push            repo.req
  ==
::  +op-of: which operation a request is, as a name.
::
++  op-of
  |=  req=transfer-request
  ^-  @t
  (scot %tas -.req)
--
