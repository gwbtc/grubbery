::  github: the ship's one door to GitHub.
::
::  Nothing else on the ship holds a GitHub token or reaches github.com.
::  Everything that wants something from GitHub asks this nexus, so a
::  consumer's weir needs only this nexus and not the whole internet, and
::  the client etiquette — auth headers, redirects, which Accept — is
::  written here once instead of in every caller.
::
::  Two kinds of traffic go through it:
::
::    calls/  the REST api at api.github.com: json in, json out
::    xfer/   the transfer of packfiles -- git's own wire protocol
::            tunnelled over HTTP ("smart HTTP"), which is what clone and
::            push use. /lib/git/transport.hoon speaks that protocol and
::            reads what comes back; this nexus only carries it
::
::  Both are asked for the same way, because a consumer cannot simply be
::  answered: a poke back would need a road from here to every consumer,
::  and this nexus holds none. The answer is a grub the consumer reads
::  instead, and permission only ever flows inward:
::
::    the consumer picks an id and keeps calls/<id>.json (or xfer/<id>)
::    before it exists, then pokes main.sig with that id and its request.
::    main.sig makes the grub, pending, and the grub's own fiber runs the
::    request and overwrites it with the outcome. That write wakes the
::    consumer's keep; it reads the answer and culls the grub.
::
::  So one grub is the request, the mailbox and the record at once. Its
::  states are the /github/transfer mark for a transfer, and the same three
::  json -- {status, request, code, body} -- for a call.
::
::  The credential lives in config.json: the api base, the OAuth client
::  id, and a token per connected account. auth.json is the device flow
::  that obtains those tokens, and is the only way one gets here.
::
/<  gh  /lib/sur/github.hoon  ::  a transport request and its outcome, shared with the askers
::  the status page and the manual - their assets
::
/<  ui-html  github/index.html        ::  the page
/<  ui-js    github/app.js            ::  what it does
/<  ui-css   github/style.css         ::  how it looks
/<  ui-icon  github/icon.svg          ::  its tile icon
/&  man      ../man/github/readme.md  ::  the manual, served at /README.md
::  the json this nexus ships - the credential it starts blank, the state the
::  device flow fills in, and the log it starts empty. Each is the file
::  beside it.
::
/&  config-mime    github/config.json    ::  the credential and the api base
/&  auth-mime      github/auth.json      ::  the device-flow state, idle
/&  activity-mime  github/activity.json  ::  the call log it starts empty
=,  gh
=<  ^-  nexus:nexus
    |%
    ++  on-load
      |=  =ball:tarball
      ^-  bole:tarball
      %+  spin:loader  ball
      :~  (manifest:loader 0)
          ::  the call machine: a poke opens a lifecycle grub, a fiber per
          ::  grub runs the call and writes its outcome back in place
          ::
          [%fall %& [/ %'main.sig'] [[/ %sig] ~]]                   ::  dispatch: takes the pokes that open a call
          [%fall %| /calls empty-dir:loader]                        ::  one grub per REST call, json, read by the consumer
          [%fall %| /xfer empty-dir:loader]                         ::  one grub per git transport request, noun
          ::  who it asks, and as whom
          ::
          [%fall %& [/ %'config.json'] [[/ %json] (as-json:loader config-mime)]]  ::  the ONE GitHub credential, and the api base
          [%fall %& [/ %'auth.json'] [[/ %json] (as-json:loader auth-mime)]]      ::  the device flow that fills it in
          ::  the status page: its assets, the manual, its http serving
          ::
          [%over %& [/ %'index.html'] [[/ %mime] ui-html]]          ::  the page
          [%over %& [/ %'app.js'] [[/ %mime] ui-js]]                ::  what it does
          [%over %& [/ %'style.css'] [[/ %mime] ui-css]]            ::  how it looks
          [%over %& [/ %'icon.svg'] [[/ %mime] ui-icon]]            ::  the tile icon
          [%over %& [/ %'README.md'] [[/ %mime] man]]               ::  the manual
          [%fall %& [/ %'web.sig'] [[/ %sig] ~]]                    ::  the page's http binding
          [%fall %| /requests empty-dir:loader]                     ::  one fiber per inbound http request
          ::  observability: a feed of finished calls, written by the fibers
          ::  and read by the page -- load-bearing for neither
          ::
          [%fall %& [/ %'activity.json'] [[/ %json] (as-json:loader activity-mime)]]  ::  newest first
      ==
    ::
    ++  on-file
      |=  [=rail:tarball =blot:tarball]
      ^-  spool:fiber:nexus
      |=  =prod:fiber:nexus
      =/  m  (fiber:fiber:nexus ,~)
      ^-  process:fiber:nexus
      =/  fc  ~(. fc [rail blot])   ::  the on-file core
      ?+    rail  stay:m
        ::  main.sig - the dispatcher
        ::
        ::    data: none. A sig holds no content; the pokes it takes are its
        ::    only input
        ::
        ::    process: a poke names an id and a request. Makes the
        ::    lifecycle grub for it, pending, and loops for the next. Runs
        ::    nothing -- the new file's own process does that
        ::
          [~ %'main.sig']
        |-
        ;<  [=from:fiber:nexus =sage:tarball]  bind:m  take-poke-from:io
        =/  res  (mule |.((parse-action sage)))
        ?:  ?=(%| -.res)
          ~&  >>>  [%github-bad-poke from=from mark=p.sage]
          ((slog p.res) $)
        :: make and gain the road with the desired content
        ::
        ;<  ~  bind:m  (make:io p.res)
        ;<  ~  bind:m  (gain:io road.p.res %.y)
        $
        ::  web.sig - the page's http binding
        ::
        ::    data: none, as main.sig
        ::
        ::    process: binds /grubbery/github once, then puts every request
        ::    that arrives into its own file under requests/
        ::
          [~ %'web.sig']
        ;<  ~  bind:m  (bind-http-self:io [~ /grubbery/github])
        http-dispatch:io
        ::  requests/<eyre-id> - one inbound http request
        ::
        ::    data: a %http-request grub -- who sent it, and the request
        ::    eyre parsed
        ::
        ::    process: refuses anything not from us, then routes on the
        ::    path: an /api endpoint, or one of this nexus's own files
        ::
          [[%requests ~] @]
        ?>  ?=([~ %http-request] blot)
        ;<  [src=@p req=inbound-request:eyre]  bind:m
          (get-state-as:io ,[src=@p inbound-request:eyre])
        ;<  our=@p  bind:m  get-our:io
        ?.  =(src our)
          (reply name.rail 403 'Forbidden')
        =/  [site=path args=quay:eyre]  (parse-url:http-utils url.request.req)
        =/  suffix=path  (slag (lent `path`/grubbery/github) site)
        ?+    suffix  (serve-file:fc name.rail ?~(suffix 'index.html' i.suffix))
            [%api %status ~]      (status:fc name.rail)
            [%api %activity ~]    (activity:fc name.rail)
            [%api %call ~]        (call:fc name.rail args)
            [%api %config ~]      (config:fc name.rail req)
            [%api %set-token ~]   (set-token:fc name.rail req)
            [%api %token ~]       (token:fc name.rail args)
            [%api %disconnect ~]  (disconnect:fc name.rail req)
            [%api %auth-start ~]  (auth-start:fc name.rail)
            [%api %auth ~]        (auth:fc name.rail)
            [%api %call-new ~]    (call-new:fc name.rail req)
            [%api %sweep ~]       (sweep:fc name.rail)
        ==
        ::  auth.json - the OAuth device flow, and the only way a token
        ::  gets onto this ship
        ::
        ::    data: a %json grub whose `status` names the phase --
        ::
        ::      - idle:      as shipped. Nothing is running
        ::      - starting:  written by /api/auth-start. The signal to begin,
        ::                   and the only field is the status itself
        ::      - code:      the flow is live and waiting on the person:
        ::        - user_code:         what they type
        ::        - verification_uri:  where they type it
        ::        - device_code:       what redeems the token afterwards.
        ::                             Secret -- /api/auth strips it
        ::        - interval:          seconds between polls, raised when
        ::                             GitHub says slow_down
        ::        - deadline:          when the code expires and we give up
        ::      - done:      `login`, the account whose token was stored
        ::      - fail:      `error`, why it stopped
        ::
        ::    process: runs the phase the file names and writes the next one
        ::    The token goes to config.json and never here.
        ::    /api/auth strips the device code before serving this.
        ::
          [~ %'auth.json']
        ?>  ?=([~ %json] blot)
        ;<  auth=json  bind:m  (get-state-as:io ,json)
        :: retrieve the client id from the config of the "grubbery app" that
        :: (from GitHub's perspective) you are giving access to
        ::
        ;<  cid=@t  bind:m  read-client-id
        ?+    (~(gut-string jo:json-utils auth) 'status' '')  stay:m
          ::  starting: ask GitHub for a code, show it, then wait for the
          ::  person to approve it
          ::
            %starting
          ::  ask GitHub to open a flow. It answers with a pair: one code
          ::  for the person, one for us
          ::
          ;<  code=(unit device-code)  bind:m  (request-device-code cid)
          ::  no code means no flow to run, and the page has to be told
          ::  rather than left reading 'starting' for ever
          ::
          ?~  code
            ;<  ~  bind:m  (replace:io (auth-fail 'no device code from github'))
            stay:m
          ::  publish the half the person needs before waiting on them:
          ::  until this write lands the page has nothing to show
          ::
          ;<  ~  bind:m  (replace:io (device-prompt u.code))
          (poll-auth cid u.code)
          ::  code: a reboot landed mid-flow. The grub kept the device
          ::  code and the deadline, so polling resumes where it stopped
          ::
            %code
          ::  the flow was already open, so everything needed to resume is
          ::  in the file: the device code to redeem, and when to give up
          ::  without the device code there is nothing to redeem.
          ::
          ?^  code=(resume-code auth)
            (poll-auth cid u.code)
          ;<  ~  bind:m  (replace:io (auth-fail 'device code lost, start again'))
          stay:m
        ==
        ::
        ::  calls/<id>.json - one REST call
        ::
        ::    data: a %json grub -- {status, request} going in, and
        ::    {status, request, code, body} once answered. The request is a
        ::    method and a path on api.github.com, and may name a body, a
        ::    login to go as, and an Accept
        ::
        ::    process: sends that request as that login and overwrites the
        ::    file with the answer, which stands as the record of the call
        ::    until the consumer culls it
        ::
          [[%calls ~] @]
        ?>  ?=([~ %json] blot)
        ;<  held=json  bind:m  (get-state-as:io ,json)   ::  the request, and how far it got
        =/  call  (parse-call held)   ::  the method, path, body and login asked for
        ::  ~ means this grub is asking for nothing: a reboot re-ran this
        ::  fiber over an outcome already written
        ::
        ?~  call
          stay:m
        ::  as whom. accounts holds one token per connected GitHub login, and
        ::  the request names which login to go as -- '' means any, and takes
        ::  the first by name. api is the base url this call's path hangs off
        ::
        ;<  cfg=[api=@t accounts=(map @t @t)]  bind:m  read-config
        ::  a path that does not begin with '/' could name a different origin,
        ::  and the request would carry the token there. Refuse it as this
        ::  grub's outcome, the only place the consumer is listening
        ::
        ?.  =('/' (end 3 pax.u.call))
          ;<  ~  bind:m
            %-  replace:io
            (call-outcome req.u.call 400 s+'path must start with /')
          stay:m
        =/  token=@t  (pick-token accounts.cfg account.u.call)
        ::  the api url, the token in the REST 'token' scheme, and whichever
        ::  Accept this call asked for
        ::
        =/  hreq=request:http  (call-request u.call api.cfg token)
        ;<  res=[code=@ud =octs]  bind:m  (fetch hreq)   ::  the status code, and the body
        ::  the feed the status page reads, which nothing depends on, before
        ::  the answer the consumer does: the write to our own grub is what
        ::  wakes the keep it took out, so that goes last
        ::
        ;<  now=@da  bind:m  get-time:io
        ;<  ~  bind:m  (append-activity (call-entry u.call code.res now))
        ;<  ~  bind:m
          %-  replace:io
          (call-outcome req.u.call code.res (call-body octs.res))
        ::  one call, one grub, so there is nothing to loop for. Park, and a
        ::  reboot lands on the check above
        ::
        stay:m
        ::  xfer/<id> - one git transport request
        ::
        ::    data: a /github/transfer grub --
        ::      - %pending with the request
        ::      - %done with the bytes
        ::      - %fail with a tang
        ::
        ::    "xfer" is the transfer of packfiles, git's own wire protocol
        ::    tunnelled over HTTP to github.com, for e.g. clone and push
        ::
        ::    process: sends it as the login the request names, logs it, and
        ::    overwrites the file with the answer -- the raw bytes the
        ::    consumer feeds to git
        ::
          [[%xfer ~] @]
        :: if it doesn't have a /github/transfer mark, it evaporates
        ::
        ?.  ?=([[%github ~] %transfer] blot)
          (pure:m ~)
        ::
        ;<  =transfer  bind:m  (get-state-as:io ,transfer)
        ?.  ?=(%pending -.transfer)  stay:m
        ::  extract the credentials.
        ::  accounts holds one token per connected
        ::  GitHub login and the request names which to go as
        ::  ('' means any, and takes the first by name)
        ::
        ;<  [* accounts=(map @t @t)]  bind:m  read-config
        =/  token=@t  (pick-token accounts account.req.transfer)
        :: make request and fetch response
        ::
        ;<  res=[code=@ud =octs]  bind:m
          (fetch (xfer-request req.transfer token))
        :: store the response
        ::
        ;<  ~  bind:m  (replace:io (xfer-outcome res))
        ::  log the activity, for posterity
        ::
        ;<  now=@da  bind:m  get-time:io
        ;<  ~  bind:m  (append-activity (xfer-entry req.transfer code.res now))
        stay:m
      ==
    --
|%
::  +$  action: the grub a poke on main.sig asks for — where it goes and
::  the content it starts as.
::
+$  action  [=road:tarball =make:nexus]
::  +parse-action: what a poke opens, by its mark. A json poke {id, req}
::  opens a REST call under calls/; a /github/transfer-ask poke opens
::  a transport request under xfer/. The id is the caller's: it keeps the
::  response road it already took out, so it names the grub.
::
::  Crashes on anything it cannot read, naming what it wanted.
::
++  parse-action
  |=  =sage:tarball
  ^-  action
  ::  the mark says which kind of request this is: where it goes, and the
  ::  content it starts as. Both kinds start at the status their fiber
  ::  waits for, so the grub carries the whole job
  ::
  =;  [path=@t =bask:tarball]
    :_(|+[bask ~] (cord-to-road:tarball path))
  ?+    p.sage  ~|(%github-unrecognized-poke-mark !!)
    ::  a json poke is a REST call
    ::
      [~ %json]
    ~|  %github-json-poke-is-not-id-and-req
    =/  jon=json  !<(json q.sage)
    =/  id=@t  (~(dog jo:json-utils jon) /id so:dejs:format)
    ?>  !=('' id)
    :-  (crip "./calls/{(trip id)}.json")
    :-  [/ %json]
    %-  pairs:enjs:format
    :~  ['status' s+'pending']
        ['request' (~(got jo:json-utils jon) /req)]
    ==
    ::  a transfer-ask opens a git transport request. The kernel validated
    ::  it against the mark before we were handed it, so the vase is typed
    ::  and this is an extraction rather than a clam
    ::
      [[%github ~] %transfer-ask]
    ~|  %github-ask-is-not-a-transfer-ask
    =/  ask  !<(transfer-ask q.sage)
    :-  (crip "./xfer/{(trip id.ask)}")
    [[/github %transfer] `transfer`[%pending req.ask]]
  ==
::  +$  creq: one REST call as the consumer asked for it. req is the
::  request verbatim, echoed back in the outcome so neither the consumer
::  nor the page is left with a result it cannot attribute.
::
::  accept is an Accept the consumer wants instead of the REST default: a
::  PR's diff, say, is the same path as its JSON with a different Accept.
::
+$  creq
  $:  req=json
      method=@t
      pax=@t
      account=@t
      accept=@t
      body=(unit json)
  ==
::  +parse-call: the call a pending grub is asking for, or ~ for a grub
::  that is not asking for one — already answered, or never a request.
::
++  parse-call
  |=  held=json
  ^-  (unit creq)
  ?.  =('pending' (~(dug jo:json-utils held) /status so:dejs:format ''))  ~
  =/  req=json  (~(gut jo:json-utils held) /request *json)
  ?.  ?=(%o -.req)  ~
  :-  ~
  :*  req
      (~(dug jo:json-utils req) /method so:dejs:format 'GET')
      (~(dug jo:json-utils req) /path so:dejs:format '')
      (~(dug jo:json-utils req) /account so:dejs:format '')
      (~(dug jo:json-utils req) /accept so:dejs:format '')
      (~(get jo:json-utils req) /body)
  ==
::  +call-request: the HTTP request one REST call makes, against the api
::  base and as the account whose token is passed in
::
++  call-request
  |=  [=creq api=@t token=@t]
  ^-  request:http
  :^    (parse-method method.creq)
      (cat 3 api pax.creq)
    (gh-headers token accept.creq)
  ?~  body.creq  ~
  `(as-octs:mimes:html (en:json:html u.body.creq))
::  +call-outcome: what the grub becomes once the answer is in — the
::  request it was, and what came back
::
++  call-outcome
  |=  [req=json code=@ud body=json]
  ^-  json
  %-  pairs:enjs:format
  :~  ['status' s+'done']
      ['request' req]
      ['code' (numb:enjs:format code)]
      ['body' body]
  ==
::  +call-body: a response body as json where it is json, and as a string
::  where it is not — a diff and an error page both arrive here
::
++  call-body
  |=  =octs
  ^-  json
  (fall (de:json:html q.octs) s+q.octs)
::  +call-entry: one REST call as a line for the activity feed
::
++  call-entry
  |=  [=creq code=@ud now=@da]
  ^-  json
  %-  pairs:enjs:format
  :~  ['kind' s+'call']
      ['method' s+method.creq]
      ['path' s+pax.creq]
      ['account' s+account.creq]
      ['code' (numb:enjs:format code)]
      ['status' s+'done']
      ['time' (sect:enjs:format now)]
  ==
::  +xfer-request: the HTTP request one transport operation makes — the four
::  git smart-HTTP endpoints as a table: which method, which url, and the
::  content type the endpoint demands when there is a body. Auth rides along
::  when a token is set, which is what makes private-repo clone possible.
::
++  xfer-request
  |=  [req=transfer-request token=@t]
  ^-  request:http
  =;  [method=method:http url=@t ct=(unit @t) body=(unit octs)]
    :^    method
        url
      ;:  weld
        (basic-auth token)
        ~[['User-Agent' 'grubbery']]
        ?~(ct ~ ~[['Content-Type' u.ct]])
      ==
    body
  ?-    -.req
      %discovery
    [%'GET' (xfer-url repo.req '.git/info/refs?service=git-upload-pack') ~ ~]
      %pack
    :*  %'POST'  (xfer-url repo.req '.git/git-upload-pack')
        `'application/x-git-upload-pack-request'  `body.req
    ==
      %push-discovery
    [%'GET' (xfer-url repo.req '.git/info/refs?service=git-receive-pack') ~ ~]
      %push
    :*  %'POST'  (xfer-url repo.req '.git/git-receive-pack')
        `'application/x-git-receive-pack-request'  `body.req
    ==
  ==
::  +xfer-url: a repo's smart-HTTP endpoint — 'owner/name' and the suffix
::  git uses for that operation
::
++  xfer-url
  |=  [repo=@t suffix=@t]
  ^-  @t
  (rap 3 ~['https://github.com/' repo suffix])
::  +basic-auth: the Authorization header for a transport request, empty
::  when no token is set.
::
::  These endpoints only accept HTTP Basic — the REST 'token' scheme 401s
::  here. x-access-token is the conventional username; only the password
::  half matters.
::
++  basic-auth
  |=  token=@t
  ^-  (list [@t @t])
  ?:  =('' token)  ~
  =/  cred=octs  (as-octs:mimes:html (cat 3 'x-access-token:' token))
  ~[['Authorization' (cat 3 'Basic ' (~(en base64:mimes:html & |) cred))]]
::  +xfer-outcome: what the grub becomes once the answer is in. Anything
::  but a 200 keeps what the server said: a 4xx from a git endpoint carries
::  the reason as text, and the caller's log is the only place it shows.
::
++  xfer-outcome
  |=  res=[code=@ud =octs]
  ^-  transfer
  ?:  =(200 code.res)  [%done octs.res]
  =/  said=tape  (trip (end [3 (min 300 p.octs.res)] q.octs.res))
  [%fail ~[leaf+"github xfer: HTTP {(a-co:co code.res)} {said}"]]
::  +xfer-entry: one transport request as a line for the activity feed
::
++  xfer-entry
  |=  [req=transfer-request code=@ud now=@da]
  ^-  json
  %-  pairs:enjs:format
  :~  ['kind' s+'xfer']
      ['method' s+(op-of req)]
      ['path' s+(repo-of req)]
      ['code' (numb:enjs:format code)]
      ['status' s+?:(=(200 code) 'done' 'fail')]
      ['time' (sect:enjs:format now)]
  ==
::  +fetch: one HTTP round trip via iris, following one redirect hop
::  (github serves 301s for renamed repos and pack endpoints)
::
++  fetch
  |=  =request:http
  =/  m  (fiber:fiber:nexus ,[code=@ud =octs])
  ^-  form:m
  ;<  ~  bind:m  (send-request:io request)
  ;<  =client-response:iris  bind:m  take-client-response:io
  ?.  ?=(%finished -.client-response)
    ~|  "%github: request did not finish"  !!
  =/  code=@ud  status-code.response-header.client-response
  ?:  |(=(301 code) =(302 code) =(307 code))
    =/  location=(unit @t)
      (~(get by (malt headers.response-header.client-response)) 'location')
    ?~  location  ~|  "%github: redirect without location"  !!
    ::  the token is for the host it was sent to: a redirect to another
    ::  host, or down to plain http, goes on without it
    =/  keep=?
      ?&  =((url-host url.request) (url-host u.location))
          !=("http://" (scag 7 (trip u.location)))
      ==
    =/  hop=request:http
      ?:  keep  request(url u.location)
      %=  request
        url  u.location
        header-list  (skip header-list.request |=([k=@t *] =("authorization" (cass (trip k)))))
      ==
    ;<  ~  bind:m  (send-request:io hop)
    ;<  =res=client-response:iris  bind:m  take-client-response:io
    ?.  ?=(%finished -.res-client-response)
      ~|  "%github: redirect did not finish"  !!
    %-  pure:m
    :-  status-code.response-header.res-client-response
    ?~  full-file.res-client-response  *octs
    data.u.full-file.res-client-response
  %-  pure:m
  :-  code
  ?~  full-file.client-response  *octs
  data.u.full-file.client-response
::  +url-host: the host of an absolute url, without scheme or path
::
++  url-host
  |=  url=@t
  ^-  @t
  =/  t=tape  (trip url)
  =/  rest=tape
    ?:  =("https://" (scag 8 t))  (slag 8 t)
    ?:  =("http://" (scag 7 t))  (slag 7 t)
    t
  (crip (scag (fall (find "/" rest) (lent rest)) rest))
::  +$  device-code: what GitHub hands back when a device flow starts, and
::  what auth.json keeps for the duration.
::
::  device is the secret half -- it is what redeems the token, so it never
::  leaves this ship. user and uri are the half the person needs: a code to
::  type at a page to visit.
::
+$  device-code
  $:  device=@t
      user=@t
      uri=@t
      interval=@ud
      deadline=@da
  ==
::  +request-device-code: start a device flow. ~ when GitHub answers without
::  a code, which is the only failure this can tell apart.
::
++  request-device-code
  |=  cid=@t
  =/  m  (fiber:fiber:nexus ,(unit device-code))
  ^-  form:m
  ;<  res=json  bind:m
    %+  www-post  'https://github.com/login/device/code'
    (pairs:enjs:format ~[['client_id' s+cid] ['scope' s+'repo']])
  =/  device=@t  (~(gut-string jo:json-utils res) 'device_code' '')
  ?:  =('' device)  (pure:m ~)
  ;<  now=@da  bind:m  get-time:io
  =/  expires=@ud  (~(gut-number jo:json-utils res) 'expires_in' %ud 900)
  %-  pure:m
  :-  ~
  :*  device
      (~(gut-string jo:json-utils res) 'user_code' '')
      (~(gut-string jo:json-utils res) 'verification_uri' '')
      (~(gut-number jo:json-utils res) 'interval' %ud 5)
      (add now (mul expires ~s1))
  ==
::  +device-prompt: the grub while the person is approving. The page reads
::  user_code and verification_uri from here; /api/auth strips the device
::  code before echoing it, so the secret is never served.
::
++  device-prompt
  |=  =device-code
  ^-  json
  %-  pairs:enjs:format
  :~  ['status' s+'code']
      ['user_code' s+user.device-code]
      ['verification_uri' s+uri.device-code]
      ['device_code' s+device.device-code]
      ['interval' (numb:enjs:format interval.device-code)]
      ['deadline' s+(scot %da deadline.device-code)]
  ==
::  +resume-code: the flow a %code grub was in the middle of, read back
::  after a reboot. ~ if the device code is gone, which leaves nothing to
::  poll with.
::
++  resume-code
  |=  held=json
  ^-  (unit device-code)
  =/  device=@t  (~(gut-string jo:json-utils held) 'device_code' '')
  ?:  =('' device)  ~
  :-  ~
  :*  device
      (~(gut-string jo:json-utils held) 'user_code' '')
      (~(gut-string jo:json-utils held) 'verification_uri' '')
      (~(gut-number jo:json-utils held) 'interval' %ud 5)
      (fall (slaw %da (~(gut-string jo:json-utils held) 'deadline' '')) *@da)
  ==
::  +poll-auth: ask GitHub for the token until the person approves, the
::  deadline passes, or it refuses. Called from both phases, which is why it
::  is an arm rather than inline.
::
++  poll-auth
  |=  [cid=@t =device-code]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  |-
  ::  GitHub sets the interval and raises it when we ask too fast
  ::
  ;<  ~  bind:m  (sleep:io (mul interval.device-code ~s1))
  ;<  now=@da  bind:m  get-time:io
  ?:  (gth now deadline.device-code)
    ;<  ~  bind:m  (replace:io (auth-fail 'device code expired'))
    stay:m
  ::  redeem the device code for a token
  ::
  ;<  res=json  bind:m
    %+  www-post  'https://github.com/login/oauth/access_token'
    %-  pairs:enjs:format
    :~  ['client_id' s+cid]
        ['device_code' s+device.device-code]
        ['grant_type' s+'urn:ietf:params:oauth:grant-type:device_code']
    ==
  =/  err=@t  (~(gut-string jo:json-utils res) 'error' '')
  ?:  =('authorization_pending' err)  $
  ?:  =('slow_down' err)
    $(device-code device-code(interval (add interval.device-code 5)))
  =/  token=@t  (~(gut-string jo:json-utils res) 'access_token' '')
  ?:  =('' token)
    ;<  ~  bind:m  (replace:io (auth-fail ?:(=('' err) 'no token in response' err)))
    stay:m
  ::  whose token is it. Tokens are stored per login, so a token we cannot
  ::  attribute is not one we can keep
  ::
  ;<  login=@t  bind:m  (account-login token)
  ?:  =('' login)
    ;<  ~  bind:m  (replace:io (auth-fail 'token granted but could not read login'))
    stay:m
  ::  the credential, then the flow's own grub: the page watches this one
  ::
  ;<  ~  bind:m
    (store-token (cord-to-road:tarball './config.json') login token)
  ;<  ~  bind:m
    (replace:io (pairs:enjs:format ~[['status' s+'done'] ['login' s+login]]))
  stay:m
::  +account-login: which GitHub login a token belongs to, '' if the api
::  will not say
::
++  account-login
  |=  token=@t
  =/  m  (fiber:fiber:nexus ,@t)
  ^-  form:m
  ;<  cfg=[api=@t accounts=(map @t @t)]  bind:m  read-config
  ;<  res=[code=@ud =octs]  bind:m
    (fetch [%'GET' (cat 3 api.cfg '/user') (gh-headers token '') ~])
  ?.  =(200 code.res)  (pure:m '')
  %-  pure:m
  (~(gut-string jo:json-utils (fall (de:json:html q.octs.res) *json)) 'login' '')
::  +store-token: keep a token under its login, merging into whatever the
::  credential already holds so other accounts survive.
::
::  The credential's road is passed in rather than built here. It used to
::  be './config.json', which is relative to whichever fiber is running:
::  right for the auth.json fiber at the nexus root, and wrong for anything
::  deeper, which wrote a second credential beside the caller instead. A
::  request fiber doing that lands a %json grub in /requests, where every
::  grub is asserted to be an %http-request, and bangs the directory.
::
++  store-token
  |=  [road=road:tarball login=@t token=@t]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  cur=(unit json)  bind:m  (peek-as:io road ,json)
  =/  om=(map @t json)
    ?~  cur  ~
    ?.(?=(%o -.u.cur) ~ p.u.cur)
  =/  amap=(map @t json)
    =/  a  (~(get by om) 'accounts')
    ?.(?=([~ %o *] a) ~ p.u.a)
  =.  amap  (~(put by amap) login s+token)
  =.  om  (~(put by om) 'accounts' [%o amap])
  =.  om  (~(del by om) 'token')       ::  legacy single-token slot retired
  (over:io road [[/ %json] `json`[%o om]])
++  auth-fail
  |=  err=@t
  (pairs:enjs:format ~[['status' s+'fail'] ['error' s+err]])
::  +read-client-id: which OAuth App the device flow authenticates against.
::  The user's own, if they set one in config.json; the shipped one if not.
::
++  read-client-id
  =/  m  (fiber:fiber:nexus ,@t)
  ^-  form:m
  ;<  ucfg=(unit json)  bind:m
    (peek-as:io (cord-to-road:tarball './config.json') ,json)
  =/  cid=@t
    (~(dug jo:json-utils (fall ucfg *json)) /'client_id' so:dejs:format '')
  (pure:m ?:(=('' cid) shipped-client-id cid))
::  +shipped-client-id: the client id as shipped, named because /api/status
::  reports whether the one in use is still it
::
++  shipped-client-id
  ^-  @t
  =/  config=json  (as-json:loader config-mime)
  %+  ~(dog jo:json-utils config)
    /'client_id'
  so:dejs:format
::  +www-post: JSON round trip against github.com (not the REST api) —
::  the OAuth endpoints live on the www host and answer JSON when asked
::
++  www-post
  |=  [url=@t bod=json]
  =/  m  (fiber:fiber:nexus ,json)
  ^-  form:m
  =/  =request:http
    :^    %'POST'
        url
      :~  ['User-Agent' 'grubbery']
          ['Accept' 'application/json']
          ['Content-Type' 'application/json']
      ==
    `(as-octs:mimes:html (en:json:html bod))
  ;<  res=[code=@ud =octs]  bind:m  (fetch request)
  (pure:m (fall (de:json:html q.octs.res) *json))
::
++  read-config
  =/  m  (fiber:fiber:nexus ,[api=@t accounts=(map @t @t)])
  ^-  form:m
  ;<  ucfg=(unit json)  bind:m  (peek-as:io [%| 1 %& / %'config.json'] ,json)
  =/  cfg=json  (fall ucfg *json)
  ?.  ?=([%o *] cfg)  (pure:m ['https://api.github.com' ~])
  =/  api=@t  (~(gut-string jo:json-utils cfg) 'api' '')
  =.  api  ?:(=('' api) 'https://api.github.com' api)
  =/  accounts=(map @t @t)
    =/  a  (~(get by p.cfg) 'accounts')
    ?.  ?=([~ %o *] a)  ~
    %-  malt
    %+  murn  ~(tap by p.u.a)
    |=  [k=@t v=json]
    ^-  (unit [@t @t])
    ?.(?=([%s *] v) ~ `[k p.v])
  =/  legacy=@t  (~(gut-string jo:json-utils cfg) 'token' '')
  =?  accounts  &(=(~ accounts) !=('' legacy))  (malt ~[['' legacy]])
  (pure:m [api accounts])
::  +pick-token: a named account's token, or the FIRST account's
::  (alphabetically) when the caller doesn't care (account '')
::
++  pick-token
  |=  [accounts=(map @t @t) account=@t]
  ^-  @t
  ?.  =('' account)  (fall (~(get by accounts) account) '')
  =/  l  (sort ~(tap by accounts) |=([a=[@t @t] b=[@t @t]] (aor -.a -.b)))
  ?~(l '' q.i.l)
::
++  gh-headers
  |=  [token=@t accept=@t]
  ^-  (list [@t @t])
  %+  weld
    ?:  =('' token)  ~
    ~[['Authorization' (cat 3 'token ' token)]]
  :~  ['User-Agent' 'grubbery']
      ['Accept' ?:(=('' accept) 'application/vnd.github.v3+json' accept)]
      ['Content-Type' 'application/json']
  ==
::  +reply: a status code and a short text as the http response
::
++  reply
  |=  [eyre-id=@ta code=@ud msg=@t]
  (send-simple:http-res:io eyre-id [[code ~] `(as-octs:mimes:html msg)])
::  +send-json: a json body as a 200 response
::
++  send-json
  |=  [eyre-id=@ta jon=json]
  =/  bod=octs  (as-octs:mimes:html (en:json:html jon))
  (send-simple:http-res:io eyre-id [[200 ['content-type' 'application/json'] ~] `bod])
::  +post-json: a request's body as json, or ~ when it is not json
::
++  post-json
  |=  req=inbound-request:eyre
  ^-  (unit json)
  ?.  =(%'POST' method.request.req)  ~
  ?~  body.request.req  ~
  (de:json:html q.u.body.request.req)
::  +call-status: the status a call grub is in. '' for content that is not a
::  call, which the sweep treats as done.
::
++  call-status
  |=  =sang:tarball
  ^-  @t
  =/  j=(unit json)  (mole |.(;;(json (sang-noun:tarball sang))))
  ?~  j  ''
  ?.  ?=(%o -.u.j)  ''
  (~(gut-string jo:json-utils u.j) 'status' '')
::  +fc: the fibers that serve one http request.
::
::  Sampled on the request grub's own rail, so +walk builds every road from
::  where this fiber actually sits rather than from a depth written by hand.
::  A request grub lives at requests/<eyre-id>, one level down, but nothing
::  here says so.
::
++  fc
  |_  [here=rail:tarball =blot:tarball]
  ::  +walk: a road to one of this nexus's own grubs
  ::
  ++  walk  |=(=lane:tarball `road:tarball`[%| (lent path.here) lane])
  ::  +serve-file: one of our own mime grubs as the response, or a 404
  ::
  ++  serve-file
    |=  [eyre-id=@ta filename=@ta]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  v=view:nexus  bind:m  (peek:io (walk [%& / filename]) `[/ %mime])
    ?.  ?=([%file *] v)  (reply eyre-id 404 'Not found')
    =/  =mime  !<(mime (need-vase:tarball sang.v))
    (send-simple:http-res:io eyre-id (mime-response:http-utils mime))
  ::  +status: GET /api/status -- which accounts are connected, which api
  ::  and client id are in use, and how many lifecycle grubs are open
  ::
  ++  status
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  cfg=[api=@t accounts=(map @t @t)]  bind:m  read-config
    ;<  cid=@t  bind:m  read-client-id
    ;<  calls=view:nexus  bind:m  (peek:io (walk [%| /calls]) ~)
    ;<  xfers=view:nexus  bind:m  (peek:io (walk [%| /xfer]) ~)
    %+  send-json  eyre-id
    %-  pairs:enjs:format
    :~  :-  'accounts'
        :-  %a
        (turn (sort ~(tap in ~(key by accounts.cfg)) aor) |=(l=@t `json`s+l))
        ['api' s+api.cfg]
        ['clientId' s+cid]
        ['clientIdIsDefault' b+=(cid shipped-client-id)]
        ['calls' (numb:enjs:format (count-files:io calls))]
        ['xfers' (numb:enjs:format (count-files:io xfers))]
    ==
  ::  +activity: GET /api/activity -- the feed, verbatim
  ::
  ++  activity
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  act=(unit json)  bind:m  (peek-as:io (walk [%& / %'activity.json']) ,json)
    (send-json eyre-id (fall act (as-json:loader activity-mime)))
  ::  +call: GET /api/call?id= -- one call grub, verbatim
  ::
  ++  call
    |=  [eyre-id=@ta args=quay:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  id=(unit @t)  (~(get by (malt args)) 'id')
    ?~  id  (reply eyre-id 400 'id required')
    ;<  res=(unit json)  bind:m
      (peek-as:io (walk [%& /calls (crip "{(trip u.id)}.json")]) ,json)
    ?~  res  (reply eyre-id 404 'no such call')
    (send-json eyre-id u.res)
  ::  +config: POST /api/config -- merge token, api and client_id into the
  ::  credential. An empty client_id resets it to the shipped default.
  ::
  ++  config
    |=  [eyre-id=@ta req=inbound-request:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  jon=(unit json)  (post-json req)
    ?~  jon  (reply eyre-id 400 'json body required')
    ?.  ?=(%o -.u.jon)  (reply eyre-id 400 'object required')
    ;<  cur=(unit json)  bind:m  (peek-as:io (walk [%& / %'config.json']) ,json)
    =/  om=(map @t json)
      ?~  cur  ~
      ?.(?=(%o -.u.cur) ~ p.u.cur)
    =/  tok=(unit json)  (~(get by p.u.jon) 'token')
    =/  api=(unit json)  (~(get by p.u.jon) 'api')
    =/  cid=(unit json)  (~(get by p.u.jon) 'client_id')
    =?  om  &(?=(^ tok) ?=([%s *] u.tok) !=('' p.u.tok))  (~(put by om) 'token' u.tok)
    =?  om  &(?=(^ api) ?=([%s *] u.api) !=('' p.u.api))  (~(put by om) 'api' u.api)
    =?  om  &(?=(^ cid) ?=([%s *] u.cid) !=('' p.u.cid))  (~(put by om) 'client_id' u.cid)
    =?  om  &(?=(^ cid) ?=([%s *] u.cid) =('' p.u.cid))   (~(del by om) 'client_id')
    ;<  ~  bind:m
      (over:io (walk [%& / %'config.json']) [[/ %json] `json`[%o om]])
    (reply eyre-id 200 'ok')
  ::  +set-token: POST /api/set-token {token} -- file a token obtained
  ::  elsewhere, without running the device flow. For a token already in
  ::  hand: one minted on github.com, or one this ship had before a flow
  ::  somewhere else replaced it.
  ::
  ::  The token is put to GitHub before it is kept. Two reasons. It names
  ::  its own account, and tokens are filed per login, so a token that
  ::  cannot say whose it is cannot be stored at all. And a token that
  ::  does not work must not be written: a stored dead token is exactly
  ::  the state the status page already reports as connected, and adding
  ::  a second way to reach it would be the bug twice.
  ::
  ++  set-token
    |=  [eyre-id=@ta req=inbound-request:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  jon=(unit json)  (post-json req)
    ?~  jon  (reply eyre-id 400 'json body required')
    ?.  ?=([%o *] u.jon)  (reply eyre-id 400 'object required')
    =/  token=@t  (~(dug jo:json-utils u.jon) /token so:dejs:format '')
    ?:  =('' token)  (reply eyre-id 400 'token required')
    ;<  login=@t  bind:m  (account-login token)
    ?:  =('' login)
      (reply eyre-id 400 'github would not name an account for that token')
    ;<  ~  bind:m
      (store-token (walk [%& / %'config.json']) login token)
    ::  the flow's own grub says who is connected, and the page reads it
    ::  there. A token filed by hand leaves it saying the same thing.
    ;<  ~  bind:m
      %+  over:io  (walk [%& / %'auth.json'])
      [[/ %json] (pairs:enjs:format ~[['status' s+'done'] ['login' s+login]])]
    (send-json eyre-id (pairs:enjs:format ~[['login' s+login]]))
  ::  +token: GET /api/token?account= -- the token the page shows for an
  ::  account. Own-ship only, like every route here.
  ::
  ++  token
    |=  [eyre-id=@ta args=quay:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  cfg=[api=@t accounts=(map @t @t)]  bind:m  read-config
    =/  acct=@t  (fall (~(get by (malt args)) 'account') '')
    %+  send-json  eyre-id
    (pairs:enjs:format ~[['token' s+(pick-token accounts.cfg acct)]])
  ::  +disconnect: POST /api/disconnect -- forget one account's token
  ::
  ++  disconnect
    |=  [eyre-id=@ta req=inbound-request:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  jon=(unit json)  (post-json req)
    ?~  jon  (reply eyre-id 400 'json body required')
    ?.  ?=([%o *] u.jon)  (reply eyre-id 400 'object required')
    =/  login=@t  (~(dug jo:json-utils u.jon) /login so:dejs:format '')
    ?:  =('' login)  (reply eyre-id 400 'login required')
    ;<  cur=(unit json)  bind:m  (peek-as:io (walk [%& / %'config.json']) ,json)
    =/  om=(map @t json)
      ?~  cur  ~
      ?.(?=(%o -.u.cur) ~ p.u.cur)
    =/  amap=(map @t json)
      =/  a  (~(get by om) 'accounts')
      ?.(?=([~ %o *] a) ~ p.u.a)
    =.  amap  (~(del by amap) login)
    =.  om  (~(put by om) 'accounts' [%o amap])
    ;<  ~  bind:m
      (over:io (walk [%& / %'config.json']) [[/ %json] `json`[%o om]])
    (reply eyre-id 200 'ok')
  ::  +auth-start: POST /api/auth-start -- begin the device flow.
  ::
  ::  auth.json is loader-owned so it always exists; overwriting it restarts
  ::  its fiber, which picks the flow up from %starting.
  ::
  ++  auth-start
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  ~  bind:m
      %+  over:io  (walk [%& / %'auth.json'])
      [[/ %json] (pairs:enjs:format ~[['status' s+'starting']])]
    (reply eyre-id 200 'ok')
  ::  +auth: GET /api/auth -- the device flow's state, less the device code,
  ::  which is the one field the page must never show
  ::
  ++  auth
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  res=(unit json)  bind:m  (peek-as:io (walk [%& / %'auth.json']) ,json)
    ?~  res  (send-json eyre-id (as-json:loader auth-mime))
    =/  jon=json  u.res
    =?  jon  ?=(%o -.jon)  [%o (~(del by p.jon) 'device_code')]
    (send-json eyre-id jon)
  ::  +call-new: POST /api/call -- open a REST call from the page, the way a
  ::  consumer's poke does, and hand back the id to read it at
  ::
  ++  call-new
    |=  [eyre-id=@ta req=inbound-request:eyre]
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    =/  jon=(unit json)  (post-json req)
    ?~  jon  (reply eyre-id 400 'json body required')
    ?.  ?=(%o -.u.jon)  (reply eyre-id 400 'object required')
    ;<  eny=@uvJ  bind:m  get-entropy:io
    =/  id=@t  (crip ((x-co:co 16) (end 6 eny)))
    =/  content=json
      (pairs:enjs:format ~[['status' s+'pending'] ['request' u.jon]])
    =/  call-road=road:tarball  (walk [%& /calls (crip "{(trip id)}.json")])
    ;<  err=(unit tang)  bind:m
      (make-soft:io call-road |+[[[/ %json] content] ~])
    ?^  err  (reply eyre-id 500 'could not create call')
    ;<  ~  bind:m  (gain:io call-road %.y)
    (send-json eyre-id (pairs:enjs:format ~[['id' s+id]]))
  ::  +sweep: POST /api/sweep -- cull every answered lifecycle grub. The
  ::  consumer culls its own, so what is left here is what nobody read.
  ::
  ++  sweep
    |=  eyre-id=@ta
    =/  m  (fiber:fiber:nexus ,~)
    ^-  form:m
    ;<  calls=view:nexus  bind:m  (peek:io (walk [%| /calls]) ~)
    ;<  xfers=view:nexus  bind:m  (peek:io (walk [%| /xfer]) ~)
    =/  done-calls=(list @ta)
      %+  murn  (file-entries:io calls)
      |=  [nam=@ta =sang:tarball]
      ?:(=('pending' (call-status sang)) ~ `nam)
    =/  done-xfers=(list @ta)
      %+  murn  (file-entries:io xfers)
      |=  [nam=@ta =sang:tarball]
      ?:(=(%pending (xfer-status sang)) ~ `nam)
    =/  culls=(list road:tarball)
      %+  weld
        (turn done-calls |=(n=@ta (walk [%& /calls n])))
      (turn done-xfers |=(n=@ta (walk [%& /xfer n])))
    =/  n=@ud  (lent culls)
    |-
    ?~  culls
      (send-json eyre-id (pairs:enjs:format ~[['swept' (numb:enjs:format n)]]))
    ;<  *  bind:m  (cull-soft:io i.culls)
    $(culls t.culls)
  --
::
++  append-activity
  |=  entry=json
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  road=road:tarball  (cord-to-road:tarball '../activity.json')
  ;<  cur=(unit json)  bind:m  (peek-as:io road ,json)
  =/  old=(list json)
    ?~  cur  ~
    ?.  ?=(%o -.u.cur)  ~
    =/  e  (~(get by p.u.cur) 'entries')
    ?.(?=([~ %a *] e) ~ p.u.e)
  =/  new=json
    (pairs:enjs:format ~[['entries' [%a (scag 200 `(list json)`[entry old])]]])
  (over:io road [[/ %json] new])
::  +xfer-status: which state a transfer grub is in, for the sweep. %$ for
::  content that is not a transfer at all, which the sweep treats as done.
::
++  xfer-status
  |=  =sang:tarball
  ^-  @tas
  =/  t=(unit transfer)  (mole |.(;;(transfer (sang-noun:tarball sang))))
  ?~(t %$ -.u.t)
::
++  call-summaries
  |=  =view:nexus
  ^-  (list json)
  %+  turn  (file-entries:io view)
  |=  [nam=@ta =sang:tarball]
  =/  jon=(unit json)  (mole |.(;;(json (sang-noun:tarball sang))))
  =/  gets
    |=  pth=(list @t)
    ^-  @t
    ?~  jon  ''
    =/  cur=json  u.jon
    |-
    ?~  pth  ?:(?=([%s *] cur) p.cur '')
    ?.  ?=(%o -.cur)  ''
    =/  nxt  (~(get by p.cur) i.pth)
    ?~  nxt  ''
    $(cur u.nxt, pth t.pth)
  =/  code=@t
    ?~  jon  ''
    ?.  ?=(%o -.u.jon)  ''
    =/  c  (~(get by p.u.jon) 'code')
    ?:(?=([~ %n *] c) p.u.c '')
  %-  pairs:enjs:format
  :~  ['id' s+nam]
      ['status' s+(gets ~['status'])]
      ['method' s+(gets ~['request' 'method'])]
      ['path' s+(gets ~['request' 'path'])]
      ['code' s+code]
  ==
::
++  xfer-summaries
  |=  =view:nexus
  ^-  (list json)
  %+  turn  (file-entries:io view)
  |=  [nam=@ta =sang:tarball]
  %-  pairs:enjs:format
  :~  ['id' s+nam]
      ['status' s+(xfer-status sang)]
  ==
::
++  parse-method
  |=  m=@t
  ^-  method:http
  ?+  m  %'GET'
    %'GET'     %'GET'
    %'POST'    %'POST'
    %'PATCH'   %'PATCH'
    %'PUT'     %'PUT'
    %'DELETE'  %'DELETE'
  ==
--
