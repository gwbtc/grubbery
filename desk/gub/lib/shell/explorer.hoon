::  lib/shell/explorer: the namespace explorer, a service of the shell.
::
::  The explorer is the tree browser and editor: directory listings and
::  file contents over HTTP at /grubbery/ball, the pane workspace page at
::  /grubbery/explorer, its stream (sse, follow), the gmux sessions the
::  ship keeps, snaps, the terminal panes, and the tarball export. The
::  shell binds the routes and hands each request here (+serve-request);
::  the page and its assets are served from the shell's own tree.
::
::    <shell>/ui/explorer/*         the page (browse.html, browse.js, view.html)
::                                  and the kit it loads (kit.js, cm.js, ...)
::    <shell>/explorer/sessions/    gmux workspaces, one json grub each
::                                  (+session-loop runs under each)
::    <shell>/explorer/snaps/       pictures of a session for tools
::    <shell>/ui/requests/{id}      one request, served by +serve-request
::
::  Every road is relative to the request grub or climbs to the shell by
::  its neck, so the service reads and writes the shell's own tree
::  wherever the shell lives; the namespace it browses is absolute.
::
/<  nw  /lib/nexus-web.hoon
/<  feather  /lib/feather.hoon
/<  iso-8601  /lib/iso-8601.hoon
/<  cs        /lib/code-src.hoon
/&  icon  /nex/shell/ui/explorer/icon.svg
/&  gram     /nex/shell/ui/explorer/hoon-grammar.json
/&  fp-js    /lib/ui/file-preview.js
/&  fv-js    /lib/ui/file-view.js
/&  ve-js    /lib/ui/vim-editor.js
/&  ve-cfg   /lib/ui/vim-editor-config.json
/&  ex-cfg   /nex/shell/ui/explorer/explorer-config.json
/&  md-js    /lib/ui/modal-dialog.js
/&  dm2-js   /lib/ui/drop-menu.js
/&  ft-js    /lib/ui/file-table.js
/&  fg-js    /lib/ui/file-grid.js
/&  sv-js    /lib/ui/split-view.js
/&  tg-js    /lib/ui/tab-group.js
/&  tv-js    /lib/ui/tree-view.js
/&  tvr-js   /lib/ui/tree-viewer.js
/&  ba-js    /lib/ui/badges.js
/&  gmux-js     /lib/ui/gmux.js
/&  nk-js       /lib/ui/nav-keys.js
/&  panes-html  /nex/shell/ui/explorer/panes.html
/&  browse-html  /nex/shell/ui/explorer/browse.html
/&  pane-html    /nex/shell/ui/explorer/pane.html
::  browse.js is the one client: it chooses tiled or phone from PS_MOBILE
::  and publishes that choice, with the host helpers, as window.Ps*. The
::  flag is decided at MODULE scope, above +setup, because a host reads it
::  before it mounts anything -- inside +setup it is set only once the
::  explorer is already up, which is too late to have chosen.
::
::  The page is the import below, so a change to it only reaches the
::  namespace when THIS file rebuilds: the %over writes what was imported,
::  not what clay holds now.
/&  browse-js    /nex/shell/ui/explorer/browse.js
/&  view-html    /nex/shell/ui/explorer/view.html
/&  marked-js  /lib/ui/marked.min.js
::  snaps: the page renders a pane to a PNG on request (see +rows)
/&  h2c-js     /nex/shell/ui/explorer/html2canvas.min.js
::  graph bundle: cytoscape + its dagre layout adapter + dagre itself,
::  welded into one served file (graph.js). Layout and rendering are
::  prior art here: ranking, crossing minimisation and edge routing are
::  not things to hand-roll once a graph stops being a straight line.
/&  cy-js      /lib/graph/cytoscape.min.js
/&  cy-dagre   /lib/graph/cytoscape-dagre.js
/&  dagre-js   /lib/graph/dagre.min.js
/&  cm-js      /lib/cm/codemirror.min.js
/&  cm-css     /lib/cm/codemirror.min.css
::  the dialog addon: vim's own "/" search and ":" ex-command prompts call
::  cm.openDialog when it exists, falling back to a blocking window.prompt()
::  when it doesn't — this addon is what makes openDialog exist.
/&  cm-dialog-js   /lib/cm/dialog.js
/&  cm-dialog-css  /lib/cm/dialog.css
/&  cm-theme       /lib/cm/github-light.css
/&  cm-room        /lib/cm/room.css
::  the searchcursor addon: vim's "/" and "?" search commands call
::  cm.getSearchCursor to actually find matches — without it the search
::  resolves and runs but silently finds nothing.
/&  cm-search-js   /lib/cm/searchcursor.js
::  the matchbrackets addon: % jumps between a pair through
::  findMatchingBracket, and the bracket text objects (ci( ca[ ci{ …) walk
::  to their delimiters through scanForBracket. vim asks CodeMirror for
::  both and does nothing at all when they are absent.
/&  cm-match-js    /lib/cm/matchbrackets.js
::  the xml-fold addon: the tag text objects (cit, cat) find their tag
::  through findEnclosingTag, the same way.
/&  cm-fold-js     /lib/cm/xml-fold.js
::  the active-line and rulers addons: :set cursorline and :set
::  colorcolumn=80 are CodeMirror options these define. Its own stylesheet
::  already colors both.
/&  cm-active-js   /lib/cm/active-line.js
/&  cm-rulers-js   /lib/cm/rulers.js
/&  cm-vim     /lib/cm/vim.min.js
/&  cm-m-js    /lib/cm/javascript.min.js
/&  cm-m-css   /lib/cm/css.min.js
/&  cm-m-xml   /lib/cm/xml.min.js
/&  cm-m-md    /lib/cm/markdown.min.js
/&  cm-m-html  /lib/cm/htmlmixed.min.js
/&  cm-m-hoon  /lib/cm/hoon-mode.js
|%
::  +tile: the launcher tile for the explorer
::
++  tile
  ^-  json
  %-  pairs:enjs:format
  :~  title+s+'Explorer'
      info+s+'Browse the tarball'
      color+s+'#272b36'
      image+s+'/grubbery/ball/apps/shell/ui/explorer/icon.svg'
      href+s+'/grubbery/explorer'
      kind+s+'utility'
      own+b+&
  ==
::  +bundles: the served bundles, one request each: the graph kit, the
::  editor and its style, and the page kit
::
++  bundles
  ^-  [graph=mime cm=mime cm-css=mime kit=mime]
  =/  js  /application/javascript
  ::  the graph: dagre first, because the cytoscape adapter looks for it
  ::
  =/  graph-bundle=mime
    (~(shared bundle:nw js) ~[dagre-js cy-js cy-dagre])
  ::  the editor: codemirror, the addons it answers to, the vim keymap and
  ::  the language modes, which all reach for each other's globals
  ::
  =/  cm-bundle=mime
    %-  ~(shared bundle:nw js)
    :~  cm-js  cm-dialog-js  cm-search-js  cm-match-js  cm-fold-js
        cm-active-js  cm-rulers-js
        cm-vim  cm-m-js  cm-m-css  cm-m-xml  cm-m-md  cm-m-html  cm-m-hoon
    ==
  ::  its styling: codemirror's own, the dialog addon's for the "/" search
  ::  and ":" ex-command bars at the bottom of the editor, and the themes a
  ::  reader can name in vim-editor.json
  ::
  =/  cm-css-bundle=mime
    (~(shared bundle:nw /text/css) ~[cm-css cm-dialog-css cm-theme cm-room])
  ::  the page kit: every component the browse page uses, in one file. The
  ::  per-file grubs below stay — view.html and FileView's own on-demand
  ::  loads still ask for them one at a time.
  ::
  =/  kit-js=mime
    %-  ~(scoped bundle:nw js)
    :~  md-js  dm2-js  ft-js  fg-js  sv-js  nk-js  gmux-js
        tg-js  tv-js  ba-js  marked-js  fp-js  fv-js  ve-js
    ==
  [graph-bundle cm-bundle cm-css-bundle kit-js]
::  +rows: what the shell lays out for the explorer: its data under
::  /explorer and its page under /ui/explorer
::
++  rows
  ^-  (list row:loader)
  =/  b  bundles
  =/  vimrc-seed=wain
    :~  '" vim settings for the explorer, as the ex commands that set them.'
        '" A line it cannot parse is skipped, so a terminal vimrc can be pasted in.'
        ''
        '" set nowrap'
        '" set number'
        '" set relativenumber'
        '" set cursorline'
        '" set colorcolumn=80'
    ==
  :~  ::  /explorer/sessions: gmux workspaces as the ship's record, one json
      ::  grub each (see +session-loop and browse.js sessions)
      [%fall %| /explorer empty-dir:loader]
      [%fall %| /explorer/sessions empty-dir:loader]
      ::  /explorer/.vimrc: your settings, as the ex commands that set them.
      ::  Every editor sources it at mount. Seeded commented out: the file
      ::  shows what it can hold without deciding any of it, since a line
      ::  here overrides the setting underneath it. Anything vim cannot
      ::  parse is skipped, which is most of a vimrc written for a terminal.
      [%fall %& [/explorer %'.vimrc'] [[/ %txt] vimrc-seed]]
      ::  /explorer/snaps: pictures of a session for tools. A tool writes
      ::  <id>.json {session, moment}; the page attached to that session
      ::  (the only thing that can see it) renders the pane showing that
      ::  moment, uploads <id>.answer.json saying what it drew, then
      ::  <id>.png; the tool awaits the png, reads the answer and culls all
      ::  three. Calls protocol: the requester keeps the png road.
      [%fall %| /explorer/snaps empty-dir:loader]
      [%fall %| /ui/explorer empty-dir:loader]
      [%over %& [/ui/explorer %'icon.svg'] [[/ %mime] icon]]
      [%over %& [/ui/explorer %'html2canvas.min.js'] [[/ %mime] h2c-js]]
      [%over %& [/ui/explorer %'hoon-grammar.json'] [[/ %mime] gram]]
      [%over %& [/ui/explorer %'file-preview.js'] [[/ %mime] fp-js]]
      [%over %& [/ui/explorer %'file-view.js'] [[/ %mime] fv-js]]
      [%over %& [/ui/explorer %'vim-editor.js'] [[/ %mime] ve-js]]
      ::  settings, not assets: %fall seeds each once from what ships and
      ::  then leaves it alone, so an edit survives a reload. An %over row
      ::  here would hand the file back every load and the setting with it.
      ::  Absent keys fall through to the defaults in the page's own code,
      ::  so a sparse file is a complete one.
      [%fall %& [/ui/explorer %'vim-editor.json'] [[/ %mime] ve-cfg]]
      [%fall %& [/ui/explorer %'explorer.json'] [[/ %mime] ex-cfg]]
      [%over %& [/ui/explorer %'modal-dialog.js'] [[/ %mime] md-js]]
      [%over %& [/ui/explorer %'drop-menu.js'] [[/ %mime] dm2-js]]
      [%over %& [/ui/explorer %'file-table.js'] [[/ %mime] ft-js]]
      [%over %& [/ui/explorer %'file-grid.js'] [[/ %mime] fg-js]]
      [%over %& [/ui/explorer %'split-view.js'] [[/ %mime] sv-js]]
      [%over %& [/ui/explorer %'tab-group.js'] [[/ %mime] tg-js]]
      [%over %& [/ui/explorer %'tree-view.js'] [[/ %mime] tv-js]]
      [%over %& [/ui/explorer %'tree-viewer.js'] [[/ %mime] tvr-js]]
      [%over %& [/ui/explorer %'badges.js'] [[/ %mime] ba-js]]
      [%over %& [/ui/explorer %'kit.js'] [[/ %mime] kit.b]]
      [%over %& [/ui/explorer %'browse.html'] [[/ %mime] browse-html]]
      [%over %& [/ui/explorer %'pane.html'] [[/ %mime] pane-html]]
      [%over %& [/ui/explorer %'browse.js'] [[/ %mime] browse-js]]
      [%over %& [/ui/explorer %'view.html'] [[/ %mime] view-html]]
      [%over %& [/ui/explorer %'gmux.js'] [[/ %mime] gmux-js]]
      [%over %& [/ui/explorer %'nav-keys.js'] [[/ %mime] nk-js]]
      [%over %& [/ui/explorer %'panes.html'] [[/ %mime] panes-html]]
      [%over %& [/ui/explorer %'marked.min.js'] [[/ %mime] marked-js]]
      [%over %& [/ui/explorer %'graph.js'] [[/ %mime] graph.b]]
      [%over %& [/ui/explorer %'cm.js'] [[/ %mime] cm.b]]
      [%over %& [/ui/explorer %'cm.css'] [[/ %mime] cm-css.b]]
  ==
::  +serve-request: one request at /grubbery/ball or /grubbery/explorer,
::  from the shell's request grub
::
++  serve-request
  |=  =rail:tarball
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  eyre-id=@ta  name.rail
  ;<  [src=@p req=inbound-request:eyre]  bind:m  (get-state-as:io ,[src=@p inbound-request:eyre])
  ;<  our=@p  bind:m  get-our:io
  ?.  =(src our)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'Forbidden')])
    (pure:m ~)
  ~?  dbg  [%explorer-request eyre-id url.request.req]
  =/  [site=path args=quay:eyre]  (parse-url:http-utils url.request.req)
  ::  /grubbery/explorer/sse: one SSE connection per workspace page; it
  ::  follows whatever roads the page sends to /grubbery/explorer/follow
  ::  (see +serve-sse). The page's panes declare what they depend on and
  ::  the stream reports moves on exactly those roads.
  ?:  ?=([%grubbery %explorer %sse ~] site)
    (serve-sse eyre-id req)
  ?:  ?=([%grubbery %explorer %follow ~] site)
    (handle-follow eyre-id req)
  ::  /grubbery/explorer/term: a terminal pane's history read and its
  ::  keystrokes, session tasks (see +handle-term)
  ?:  ?=([%grubbery %explorer %term ~] site)
    (handle-term eyre-id req args)
  ::  /grubbery/explorer/session: the workspace sessions — list, create,
  ::  delete, and the attached client's attach / write-back / ops
  ::  (see +handle-session)
  ?:  ?=([%grubbery %explorer %session ~] site)
    (handle-session eyre-id req)
  ::  /grubbery/explorer/views: the declarations governing MANY
  ::  directories at once (see +handle-views)
  ?:  ?=([%grubbery %explorer %views ~] site)
    (handle-views eyre-id req)
  ::  /grubbery/explorer/far: one read of ANOTHER SHIP's tree
  ::  (see +handle-far)
  ?:  ?=([%grubbery %explorer %far ~] site)
    (handle-far eyre-id args)
  ::  /grubbery/explorer: the sessions page; /grubbery/explorer/s/<name>:
  ::  that session's panes. The same page serves both and reads the url;
  ::  it fetches its data from /grubbery/ball. No other spelling is a
  ::  workspace: a session is the ship's record of one.
  ?:  ?|  ?=([%grubbery %explorer ~] site)
          ?=([%grubbery %explorer %s @ ~] site)
      ==
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id (mime-response:http-utils browse-html))
    (pure:m ~)
  ::  /grubbery/explorer/p/<path>: ONE moment as a page. The same thing a
  ::  pane shows, openable in a tab and framable by a host. The path is
  ::  the whole of what distinguishes two of them: the view answering for
  ::  it is declared in the namespace, so the code is shared and only the
  ::  data differs. The page reads the path off the url itself.
  ?:  ?=([%grubbery %explorer %p *] site)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id (mime-response:http-utils pane-html))
    (pure:m ~)
  ?:  ?=([%grubbery %explorer *] site)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'no such workspace: sessions live at /grubbery/explorer/s/<name>')])
    (pure:m ~)
  ::  the url's spelling: a trailing slash names the FOLD (the parser
  ::  leaves an empty last segment); a last segment of $ is the EMPTY
  ::  name, the nameless grub in that directory. Neither reaches the
  ::  handlers as spelled: slashed is the flag, and $ becomes ''.
  =/  url-path=path
    ?.  ?=([%grubbery %ball *] site)  ~
    t.t.site
  =/  slashed=?  &(?=(^ url-path) =('' (rear url-path)))
  =/  raw-path=path
    ?:  slashed  (snip `path`url-path)
    ?:  &(?=(^ url-path) =('$' (rear url-path)))  (snoc (snip `path`url-path) '')
    url-path

  ~?  dbg  %explorer-dispatch-start
  =/  vers  (version-args args)
  ;<  dir-view=view:nexus  bind:m
    (peek-versioned raw-path cas.vers asof.vers)
  ~?  dbg  %explorer-peek-done
  ?.  ?=([%ball *] dir-view)
    ::  spelled as a fold and there is none: nothing to fall back to
    ?:  slashed
      ;<  ~  bind:m  (send-missing eyre-id raw-path args)
      (pure:m ~)
    ::  Not a directory — try parent for file view
    ?~  raw-path
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'Not found')])
      (pure:m ~)
    =/  parent=path  (snip `path`raw-path)
    ::  a ?case= on a FILE numbers the file, not its directory, so
    ::  the parent is read in the present. ?asof= is anchor-relative
    ::  and does apply to both.
    ;<  par-view=view:nexus  bind:m
      (peek-versioned parent ~ asof.vers)
    ?.  ?=([%ball *] par-view)
      ::  a POST at a path that is not here is how a path comes to be:
      ::  create-file / create-folder make their fold on the way. The
      ::  handler reads nothing from the root for those; any other action
      ::  fails on its own peek.
      ?:  =('POST' method.request.req)
        (handle-post eyre-id raw-path ~ *ball:tarball req)
      ;<  ~  bind:m  (send-missing eyre-id raw-path args)
      (pure:m ~)
    ?:  =('POST' method.request.req)
      (handle-post eyre-id raw-path ~ ball.par-view req)
    (handle-get eyre-id raw-path %.n ~ ball.par-view wave.par-view args)
  ;<  dir-weir=(unit weir:nexus)  bind:m
    (read-weir-from-parent raw-path)
  ?:  =('POST' method.request.req)
    (handle-post eyre-id raw-path dir-weir ball.dir-view req)
  ~?  dbg  %explorer-handle-get-start
  (handle-get eyre-id raw-path %.y dir-weir ball.dir-view wave.dir-view args)
::  +dbg: the routine traces print only when this is yes. It lives in this
::  helper core, where the nexus core above can see it.
::
++  dbg  ^-(? |)
::  +kid-info: what the listing learns about a subdirectory — its neck
::  (as a rail), the source file of that neck's nexus, its fiber bang
::
+$  kid-info  [neck=(unit rail:tarball) neck-url=(unit tape) bang=(unit tang)]
::  +parse-mite: a media type as the editor sends it, "image/svg+xml" or
::  "application/vnd.api+json", into a mite. NOT +sym per segment, which
::  is letters, digits and hyphen: a media type's token charset has + and
::  . in it too (RFC 6838), so every type carrying a + silently failed to
::  parse and fell back to the mite the grub already had. An svg saved
::  from the editor came back typeless, and the browser will not draw an
::  untyped blob — which is how two desk icons shipped invisible.
::
++  parse-mite
  |=  [txt=@t fallback=mite]
  ^-  mite
  =/  tok  (cook crip (plus ;~(pose low nud hep dot lus cab)))
  (fall (rush txt ;~(pfix (punt fas) (more fas tok))) fallback)
::  +view-file: the grub a directory carries to declare its views: how the
::  paths under it open in the explorer. {rules, title, icon}: `rules` is
::  an ordered table matched against the paths beneath it (see browse.js
::  viewerFor), `title` and `icon` the chrome of an explorer rooted at or
::  under it. Carrying the file is declaring; nothing registers — but only a
::  nexus may declare, so the file is read at a nexus root and nowhere else.
++  view-file  %'view.json'
::  +find-views: every declaration governing `dir`, outermost first. The
::  walk climbs from `dir` to `from` — the explorer's scope root, or the
::  namespace root — collecting each directory that carries one. Rules
::  concatenate in that order and the first match wins, so an outer
::  declaration takes the paths it names and stays silent about the rest.
++  find-views
  |=  [from=path dir=path]
  =/  m  (fiber:fiber:nexus ,(list [at=path decl=json]))
  =|  out=(list [at=path decl=json])
  |-  ^-  form:m
  ;<  v=view:nexus  bind:m  (peek:io [%& %& dir view-file] `[/ %json])
  =/  cand=(unit json)
    ?.  &(?=([%file *] v) !(is-boom:tarball sang.v))  ~
    =/  res  (mule |.(!<(json (need-vase:tarball sang.v))))
    ?.  &(?=(%& -.res) ?=([%o *] p.res))  ~
    `p.res
  ::  only a nexus declares. A view.json anywhere else is a file that happens
  ::  to be named that: a checked-out working tree holds every app's source,
  ::  its declarations included, and browsing the source is not browsing the
  ::  app. Asked only where one was found, so the walk stays one peek a level.
  ;<  nexus=?  bind:m
    =/  m  (fiber:fiber:nexus ,?)
    ^-  form:m
    ?~  cand  (pure:m %.n)
    ;<  nv=view:nexus  bind:m  (peek-shallow:io [%& %| dir] ~)
    %-  pure:m
    ?.  ?=([%ball *] nv)  %.n
    ?~(fil.ball.nv %.n ?=(^ neck.u.fil.ball.nv))
  =.  out  ?:(|(?=(~ cand) !nexus) out [[dir u.cand] out])
  ?:  |(=(dir from) ?=(~ dir))  (pure:m out)
  $(dir (snip `path`dir))
::  +views-json: the declarations as the explorer reads them. The rule
::  tables concatenate outermost-first, each rule stamped with the
::  directory that declared it so a './' inside it is relative to its own
::  declaration and not to whichever one happens to be nearest. `at`,
::  `title` and `icon` are the chrome, from the nearest that names them.
++  views-json
  |=  decls=(list [at=path decl=json])
  ^-  json
  ?~  decls  [%o ~]
  =/  rules=(list json)
    %-  zing
    %+  turn  `(list [at=path decl=json])`decls
    |=  [at=path decl=json]
    ^-  (list json)
    ?.  ?=([%o *] decl)  ~
    =/  rs=(unit json)  (~(get by p.decl) 'rules')
    ?.  ?=([~ %a *] rs)  ~
    %+  turn  p.u.rs
    |=  r=json
    ^-  json
    ?.  ?=([%o *] r)  r
    [%o (~(put by p.r) 'at' s+(crip (spud at)))]
  =/  chrome
    |=  key=@t
    ^-  json
    %+  roll  `(list [at=path decl=json])`decls
    |=  [[at=path decl=json] got=json]
    ^-  json
    =/  v=(unit json)  ?.(?=([%o *] decl) ~ (~(get by p.decl) key))
    ?:(&(?=([~ %s *] v) !=('' p.u.v)) u.v got)
  ::  the chrome's own directory: the innermost declaration, the last one
  ::  the walk collected
  =/  near=path
    %+  roll  `(list [at=path decl=json])`decls
    |=([[at=path decl=json] got=path] at)
  %-  pairs:enjs:format
  :~  ['at' s+(crip (spud near))]
      ['rules' a+rules]
      ['title' (chrome 'title')]
      ['icon' (chrome 'icon')]
  ==
::  +pant-of: the directories from `from` (exclusive) down to `dir`
::  (inclusive), each with its neck: the path as the kernel's pant:nexus
::  spells it, so a view rule can switch on the nexuses along the way,
::  not only on names. ~ when dir is not under from.
++  pant-of
  |=  [from=path dir=path]
  =/  m  (fiber:fiber:nexus ,(unit (list [dir=@ta neck=(unit rail:tarball)])))
  ^-  form:m
  ?.  =(from (scag (lent from) dir))  (pure:m ~)
  =/  rest=path  (slag (lent from) dir)
  =/  at=path  from
  =|  out=(list [dir=@ta neck=(unit rail:tarball)])
  |-  ^-  form:m
  ?~  rest  (pure:m `(flop out))
  =/  here=path  (snoc at i.rest)
  ;<  v=view:nexus  bind:m  (peek-shallow:io [%& %| here] ~)
  =/  neck=(unit rail:tarball)
    ?.  ?=([%ball *] v)  ~
    ?~  fil.ball.v  ~
    neck.u.fil.ball.v
  $(rest t.rest, at here, out [[i.rest neck] out])
++  pant-json
  |=  pant=(list [dir=@ta neck=(unit rail:tarball)])
  ^-  json
  :-  %a
  %+  turn  pant
  |=  [dir=@ta neck=(unit rail:tarball)]
  ^-  json
  :-  %a
  :~  s+`@t`dir
      ?~(neck ~ s+(crip (spud (rail-to-path:tarball u.neck))))
  ==
::  +weir-json: the roads explorer reaches. peek / is honest here — a
::  namespace browser reads arbitrary paths anywhere in the tree.
::
++  weir-json
  ^-  json
  =/  line  |=([r=@t w=@t] `json`(pairs:enjs:format ~[['road' s+r] ['why' s+w]]))
  %-  pairs:enjs:format
  :~  :-  'poke'
      :-  %a
      :~  (line '/sys/bowl.sig' 'read the current time and our ship — get-time / get-our')
          (line '/sys/eyre/' 'bind /grubbery/ball and send page responses')
          (line '/sys/dill/main.sig' 'type into a dill session, open and shut sessions, tell dill a terminal pane\'s size')
      ==
      :-  'peek'
      :-  %a
      :~  (line '/' 'browse the whole namespace — reading any path is what an explorer does')
      ==
      :-  'make'
      :-  %a
      :~  (line '/' 'create, upload, and delete files anywhere — the editor half of the explorer')
      ==
  ==
::  HTTP response door (road from <shell>/ui/requests/* to <shell>/ui/http.sig)
::
::  +send-json: a json body with the given status
::
++  send-json
  |=  [eyre-id=@ta status=@ud jon=json]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  bod=octs  (as-octs:mimes:html (en:json:html jon))
  (send-simple:http-res:io eyre-id [[status ~[['content-type' 'application/json']]] `bod])
::  +send-missing: 404 for a path with nothing at it. Browsers get the
::  static file shell (which asks ?info=1 and hears kind=missing); the
::  ?info=1 ask itself gets that json; tools and fetches get plain text.
::
++  send-missing
  |=  [eyre-id=@ta pax=path args=(list [key=@t value=@t])]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ?:  ?=(^ (get-key:kv:html-utils 'info' args))
    %^  send-json  eyre-id  404
    %-  pairs:enjs:format
    :~  ['kind' s+'missing']
        ['name' s+?~(pax '' (rear pax))]
        ['path' s+(crip ?~(pax "/" (trip (spat pax))))]
    ==
  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'Not found')])
::
::  The workspace stream. GET /grubbery/explorer/sse opens one SSE
::  connection for a page; its first event is `session <id>`. The page
::  then POSTs its whole interest set to /grubbery/explorer/follow as
::  {s: <id>, roads: [{road, body?}]} whenever its panes change, and the
::  stream converges to it: roads that left are dropped, roads that
::  arrived are kept (an `old <path>` per file they hold now), the rest
::  are untouched. A followed road that moves emits `new|upd|del <abs
::  path>`, with the file as json data only for roads followed with
::  body:true; otherwise the event is the notification alone and the
::  pane refetches what it renders. The POST reaches the stream as a
::  poke on its own request grub; a closed connection culls that grub
::  and its keeps with it, so there is no session state to sweep.
::
::  A follow is one of three shapes, chosen by the page per road:
::    file or dir, names   → new|upd|del <path> per file that moved
::    file or dir, body    → the same, with the file as json data
::    dir, fold            → one `upd <dir>` when the dir's OWN node moved
::                           (a direct child made, culled or rewritten);
::                           deeper moves stay silent. What a listing wants,
::                           at a cost that does not grow with the subtree.
+$  follow  [=road:tarball body=? fold=? prev=wave:nexus]
+$  sse-in
  $%  [%news =wire =wave:nexus]
      [%follow set=json]
      [%wake ~]
  ==
::
++  serve-sse
  |=  [eyre-id=@ta req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ?.  (is-sse-request:http-utils req)
    (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Requires Accept: text/event-stream')])
  ;<  ~  bind:m  (send-header:http-res:io eyre-id sse-header:http-utils)
  ;<  ~  bind:m  (sse-send eyre-id ~ 'session' ~[eyre-id])
  ;<  ~  bind:m  sse-alive-timer
  =|  seq=@ud
  =|  follows=(map @ud follow)
  =|  keys=(map @t @ud)
  |-  ^-  form:m
  ;<  in=sse-in  bind:m  take-sse-in
  ?-    -.in
      %wake
    ;<  ~  bind:m  (send-data:http-res:io eyre-id `sse-keep-alive:http-utils)
    ;<  ~  bind:m  sse-alive-timer
    $
  ::
      %follow
    =/  want=(map @t [body=? fold=?])  (parse-follow set.in)
    ;<  [df=(map @ud follow) dk=(map @t @ud)]  bind:m  (sse-drop follows keys want)
    ;<  [ns=@ud nf=(map @ud follow) nk=(map @t @ud)]  bind:m  (sse-add eyre-id seq df dk want)
    $(seq ns, follows nf, keys nk)
  ::
      %news
    ?.  ?=([%f @ ~] wire.in)  $
    =/  n=@ud  (slav %ud i.t.wire.in)
    =/  f=(unit follow)  (~(get by follows) n)
    ?~  f  $
    ;<  ~  bind:m
      ?:  fold.u.f  (sse-fold eyre-id road.u.f prev.u.f wave.in)
      (sse-wave eyre-id road.u.f body.u.f prev.u.f wave.in)
    $(follows (~(put by follows) n u.f(prev wave.in)))
  ==
::  +handle-follow: POST {s, roads} → poke the session's stream grub
::
++  handle-follow
  |=  [eyre-id=@ta req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  jon=(unit json)
    ?~  body.request.req  ~
    (de:json:html q.u.body.request.req)
  ?.  ?=([~ %o *] jon)
    (send-json eyre-id 400 (pairs:enjs:format ~[['error' s+'json object body required']]))
  =/  s=(unit json)  (~(get by p.u.jon) 's')
  ?.  ?=([~ %s *] s)
    (send-json eyre-id 400 (pairs:enjs:format ~[['error' s+'s (session id) required']]))
  ::  a stream whose fiber failed sits in its restart wait; a poke there
  ::  would re-run the request on a connection eyre already closed. Say so
  ::  instead: the page reconnects and gets a fresh session.
  ;<  reqs=road:tarball  bind:m  (ancestor-road:io [/ %shell] [%| /ui/requests])
  ;<  rv=view:nexus  bind:m  (peek-shallow:io reqs ~)
  =/  banged=?
    ?.  ?=([%ball *] rv)  |
    ?~  fil.ball.rv  |
    =/  c  (~(get by contents.u.fil.ball.rv) `@ta`p.u.s)
    &(?=(^ c) ?=(^ bang.u.c))
  ?:  banged
    (send-json eyre-id 410 (pairs:enjs:format ~[['error' s+'session failed; reconnect']]))
  ;<  =road:tarball  bind:m  (ancestor-road:io [/ %shell] [%& /ui/requests `@ta`p.u.s])
  ;<  err=(unit tang)  bind:m  (poke-soft:io road [[/ %json] u.jon])
  ?^  err
    =/  why=@t  (crip (zing (join " | " (turn u.err |=(t=tank ~(ram re t))))))
    %^  send-json  eyre-id  404
    (pairs:enjs:format ~[['error' s+'no such session'] ['why' s+why] ['road' s+(road-to-cord:tarball road)]])
  (send-json eyre-id 200 (pairs:enjs:format ~[['ok' b+%.y]]))
::  Workspace sessions. A gmux workspace is a SESSION: a json grub under
::  /sessions, {spec, ver, seq, client, ops, layout, updated}, the ship's
::  record of it. One client is attached at a time (attaching takes over);
::  it alone computes layout (gmux is JS), so it applies the ops anyone
::  sends — a tab's own, an agent's — and writes the resulting spec back
::  with the ids of the ops it applied. A write-back from a client that is
::  not the attached one is dropped here and reported as 409 by the http
::  layer, which is how a taken-over tab learns it is passive.
::
::  pokes (json): {attach: id} · {detach: id} · {op: {type, …}} ·
::  {client: id, spec, applied: [ids]}; `now` (ms) rides along from the
::  http layer so the step stays pure and lands in the same event as the
::  poke (the ack is the signal that the grub is current).
::
++  session-loop
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  |-  ^-  form:m
  ;<  =sage:tarball  bind:m  take-poke:io
  ?.  =([/ %json] p.sage)  $
  =/  in  (mule |.(!<(json q.sage)))
  ?:  ?=(%| -.in)  $
  ;<  st=json  bind:m  (get-state-as:io ,json)
  =/  new=(unit json)  (session-step st p.in)
  ?~  new  $
  ;<  ~  bind:m  (replace:io u.new)
  $
::  +session-step: the session after one poke, or ~ for a poke that
::  changes nothing (a write-back from a client that is not attached)
::
++  session-step
  |=  [st=json in=json]
  ^-  (unit json)
  ?.  ?=([%o *] in)  ~
  =/  spec=json         (fall (jget st 'spec') ~)
  =/  ver=@ud           (jnum st 'ver' 0)
  =/  seq=@ud           (jnum st 'seq' 0)
  =/  client=json       (fall (jget st 'client') ~)
  =/  ops=(list json)   (jarr st 'ops')
  =/  layout=json       (fall (jget st 'layout') ~)
  =/  now=json          (fall (jget in 'now') (fall (jget st 'updated') ~))
  =/  client-id=(unit @t)  (jstr client 'id')
  =/  build
    |=  [spec=json client=json ops=(list json) seq=@ud]
    ^-  json
    %-  pairs:enjs:format
    :~  ['spec' spec]
        ['ver' (numb:enjs:format +(ver))]
        ['seq' (numb:enjs:format seq)]
        ['client' client]
        ['ops' a+ops]
        ['layout' layout]
        ['updated' now]
    ==
  =/  attach=(unit @t)  (jstr in 'attach')
  ?^  attach
    `(build spec (pairs:enjs:format ~[['id' s+u.attach] ['since' now]]) ops seq)
  =/  detach=(unit @t)  (jstr in 'detach')
  ?^  detach
    ?.  =(detach client-id)  ~
    ::  a client leaving hands its last spec over with the detach: its
    ::  write-back is debounced and the page is going, so this is the
    ::  only chance the final move has to land. Absent, the stored one
    ::  stands.
    `(build (fall (jget in 'spec') spec) ~ ops seq)
  =/  op=(unit json)  (jget in 'op')
  ?^  op
    ?.  ?=([~ %o *] op)  ~
    =/  tagged=json  [%o (~(put by p.u.op) 'id' (numb:enjs:format +(seq)))]
    `(build spec client (snoc ops tagged) +(seq))
  =/  who=(unit @t)  (jstr in 'client')
  ?~  who  ~
  ?.  =(who client-id)  ~
  =/  new-spec=json  (fall (jget in 'spec') spec)
  =/  applied=(list @ud)
    %+  murn  (jarr in 'applied')
    |=(j=json ?.(?=([%n *] j) ~ (rush p.j dem)))
  =/  left=(list json)
    %+  skip  ops
    |=(o=json ?=(^ (find ~[(jnum o 'id' 0)] applied)))
  `(build new-spec client left seq)
::  +handle-session: GET lists the sessions ({sessions: [{name, client,
::  updated, ver, layout}]}); POST {name, create: true, spec?, layout?}
::  makes one, {name, delete: true} culls one, anything else is poked to
::  the session (attach, detach, op, write-back) and answered with the
::  session as it then is — 409 when the sender names a client that is
::  not the attached one.
::
++  handle-session
  |=  [eyre-id=@ta req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  bad  |=([code=@ud why=@t] (send-json eyre-id code (pairs:enjs:format ~[['error' s+why]])))
  ?.  =('POST' method.request.req)
    ;<  dir=road:tarball  bind:m  (ancestor-road:io [/ %shell] [%| /explorer/sessions])
    ;<  v=view:nexus  bind:m  (peek-shallow:io dir ~)
    =/  names=(list @ta)
      ?.  ?=([%ball *] v)  ~
      ?~  fil.ball.v  ~
      ~(tap in ~(key by contents.u.fil.ball.v))
    =|  acc=(list json)
    |-  ^-  form:m
    ?~  names
      (send-json eyre-id 200 (pairs:enjs:format ~[['sessions' a+(flop acc)]]))
    ;<  road=road:tarball  bind:m  (ancestor-road:io [/ %shell] [%& /explorer/sessions i.names])
    ;<  fv=view:nexus  bind:m  (peek:io road `[/ %json])
    =/  j=(unit json)
      ?.  ?=([%file *] fv)  ~
      =/  r  (mule |.(!<(json (need-vase:tarball sang.fv))))
      ?:(?=(%| -.r) ~ `p.r)
    ?~  j  $(names t.names)
    =/  nm=@t  (session-name i.names)
    =/  row=json
      %-  pairs:enjs:format
      :~  ['name' s+nm]
          ['client' (fall (jget u.j 'client') ~)]
          ['updated' (fall (jget u.j 'updated') ~)]
          ['ver' (fall (jget u.j 'ver') ~)]
          ['layout' (fall (jget u.j 'layout') ~)]
      ==
    $(names t.names, acc [row acc])
  =/  jon=(unit json)
    ?~  body.request.req  ~
    (de:json:html q.u.body.request.req)
  ?.  ?=([~ %o *] jon)  (bad 400 'json object body required')
  ::  A session belongs to a ROOM when one is named: nautilus is the session
  ::  manager, and a room is where its session lives. The record is the same
  ::  record and every branch below works on `road` alone -- only where it
  ::  sits differs. A bare `name` is still the standalone explorer's own
  ::  session, under /explorer/sessions.
  =/  room=(unit @t)  (jstr u.jon 'room')
  ::  one unit, so the test that it is there narrows the thing that is used.
  ::  Asking whether BOTH were empty told the compiler nothing about either
  ::  in the branches after it.
  =/  which=(unit @t)  ?^(room room (jstr u.jon 'name'))
  ?~  which  (bad 400 'name or room required')
  ?.  (valid-session-name u.which)
    (bad 400 'a session name is lowercase letters, digits and dashes')
  ::  a path element is a knot, and jstr hands back a cord
  =/  slot=lane:tarball
    ?^  room  [%& /nautilus/at/[`@ta`u.which] %'session.json']
    [%& /explorer/sessions `@ta`(cat 3 u.which '.json')]
  ;<  road=road:tarball  bind:m  (ancestor-road:io [/ %shell] slot)
  ;<  now=@da  bind:m  get-time:io
  =/  now-ms=json  (time:enjs:format now)
  ?^  (jget u.jon 'create')
    ;<  v=view:nexus  bind:m  (peek:io road ~)
    ?:  ?=([%file *] v)  (bad 409 'a session by that name exists')
    =/  init=json
      %-  pairs:enjs:format
      :~  ['spec' (fall (jget u.jon 'spec') ~)]
          ['ver' (numb:enjs:format 1)]
          ['seq' (numb:enjs:format 0)]
          ['client' ~]
          ['ops' a+~]
          ['layout' (fall (jget u.jon 'layout') ~)]
          ['updated' now-ms]
      ==
    ;<  ~  bind:m  (make:io road |+[[[/ %json] init] ~])
    (send-json eyre-id 200 init)
  ?^  (jget u.jon 'delete')
    ;<  ~  bind:m  (cull:io road)
    (send-json eyre-id 200 (pairs:enjs:format ~[['ok' b+&]]))
  ::  A ROOM always has a session: having the room is what makes one. The
  ::  record is written on first attach rather than by a separate create,
  ::  so no room can be stood in and found sessionless -- which is what a
  ::  name lookup got wrong, answering 404 for every room whose name did
  ::  not happen to match a session under /explorer/sessions.
  ;<  v0=view:nexus  bind:m  (peek:io road ~)
  ;<  ~  bind:m
    =/  m  (fiber:fiber:nexus ,~)
    ?:  ?=([%file *] v0)  (pure:m ~)
    ?~  room  (pure:m ~)
    =/  init=json
      %-  pairs:enjs:format
      :~  ['spec' ~]
          ['ver' (numb:enjs:format 1)]
          ['seq' (numb:enjs:format 0)]
          ['client' ~]
          ['ops' a+~]
          ['layout' ~]
          ['updated' now-ms]
      ==
    (make:io road |+[[[/ %json] init] ~])
  =/  stamped=json  [%o (~(put by p.u.jon) 'now' now-ms)]
  ;<  err=(unit tang)  bind:m  (poke-soft:io road [[/ %json] stamped])
  ?^  err  (bad 404 'no such session')
  ;<  v=view:nexus  bind:m  (peek:io road `[/ %json])
  ?.  ?=([%file *] v)  (bad 404 'no such session')
  =/  r  (mule |.(!<(json (need-vase:tarball sang.v))))
  ?:  ?=(%| -.r)  (bad 500 'session unreadable')
  =/  mine=(unit @t)  (jstr u.jon 'client')
  =/  held=(unit @t)  (jstr (fall (jget p.r 'client') ~) 'id')
  ?:  &(?=(^ mine) !=(mine held))  (send-json eyre-id 409 p.r)
  (send-json eyre-id 200 p.r)
::  +handle-views: the declarations governing many directories, answered
::  together.
::
::  +find-views answers for one directory, and a workspace opens dozens at
::  once — every pane, and every directory on the way down to what it
::  shows. Asked one at a time that is dozens of round trips for work the
::  ship does in a single event, and a browser holds only a handful of
::  connections open at once, so most of each request's life is spent
::  waiting for a free one rather than waiting for the ship.
::
::  POST {from, dirs:[path, ...]} -> {path: <the same json ?view=1 gives>}.
::  Keyed by the spelling asked for, so a caller matches answers to
::  questions without re-deriving anything.
::
::  +handle-far: one read of another ship's tree.
::
::  GET /grubbery/explorer/far?ship=~sampel-palnet&path=/apps/thing/
::      &name=<file>  (omit for a directory)
::      &case=<number>  (omit for the latest)
::
::  The kernel already addresses a peer's tree -- a remote grub lives at
::  /sys/ames/ships/<ship>/root/<path>, and +peek-remote builds that road
::  and suspends until the peek discharges. What is missing is a way in
::  from HTTP: the serve path reads the LOCAL namespace, so a GET at that
::  address 404s in half a second without ever reaching ames. This is the
::  way in, and it is a fiber because the peek is one.
::
::  A DEADLINE IS NOT OPTIONAL HERE. A peer that is off does not refuse,
::  it says nothing, and a pane that waits on it is a pane that hangs. So
::  the wait is bounded and running out is an ANSWER -- 504, saying which
::  ship did not speak -- rather than a spinner that never stops. The
::  other four answers are the kernel's own and are kept apart on the way
::  out: nothing there, no permission, and a snap that expired are three
::  different facts and a reader can act on each.
::
::  Reduced on purpose. A local listing carries marks, build state, necks
::  and weirs, all read from things only this ship holds; a peer's ball
::  carries none of it. Rather than invent those fields, this answers
::  with what is actually known -- the names, which are directories, and
::  the sizes -- under the field names a local listing uses, so a reader
::  that can draw one can draw this.
::
::  +small-noun: has this noun at most `cap` cells, counted the way a clam
::  walks it -- a shared subtree once for every time it is reached?
::
::  A peer's noun can share structure so that it is small on the wire and
::  vast to walk. +mole catches a crash; it does not stop a walk that does
::  not end, so a body is measured BEFORE anything reads it. The walk stops
::  at the cap, so it costs at most `cap` steps whatever the noun claims.
::
++  small-noun
  |=  [n=* cap=@ud]
  ^-  ?
  =/  todo=(list *)  ~[n]
  =|  seen=@ud
  |-  ^-  ?
  ?~  todo  &
  ?:  (gth seen cap)  |
  ?@  i.todo  $(todo t.todo)
  $(todo [-.i.todo +.i.todo t.todo], seen +(seen))
::
++  handle-far
  |=  [eyre-id=@ta args=quay:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  get  |=(k=@t `(unit @t)`(get-key:kv:html-utils k args))
  =/  ship-arg=(unit @t)  (get 'ship')
  =/  path-arg=(unit @t)  (get 'path')
  =/  name-arg=(unit @t)  (get 'name')
  =/  case-arg=(unit @t)  (get 'case')
  =/  oops
    |=  [status=@ud why=@t]
    ^-  form:m
    (send-json eyre-id status (pairs:enjs:format ~[['error' s+why]]))
  ?~  ship-arg  (oops 400 'which ship? ?ship=~sampel-palnet')
  ?~  path-arg  (oops 400 'which path? ?path=/apps/thing/')
  =/  who=(unit @p)  (slaw %p u.ship-arg)
  ?~  who  (oops 400 (cat 3 'not a ship: ' u.ship-arg))
  ;<  our=@p  bind:m  get-our:io
  ::  our own tree is not across the network, and saying so is kinder
  ::  than quietly answering from here under a remote-looking address
  ?:  =(u.who our)
    (oops 400 'that is this ship; read it at /grubbery/ball')
  ::  the trailing slash is carried by `name` here, not by the path: a
  ::  query string has no slash to mean it, and +stab on '/a/b/' leaves an
  ::  empty last segment that names nothing
  =/  pax=path
    =/  t=tape  (trip u.path-arg)
    ?~  t  (stab u.path-arg)
    ?.  =('/' (rear t))  (stab u.path-arg)
    (stab (crip (snip `tape`t)))
  =/  cas=(unit case:nexus)
    ?~  case-arg  ~
    =/  n=(unit @ud)  (rush u.case-arg dem)
    ?~(n ~ `[%ud u.n])
  ::  a name is a file and no name is a directory -- the same distinction
  ::  the trailing slash makes everywhere else, said as an argument here
  ::  because a query string has no slash to carry it
  =/  =road:tarball
    ?~  name-arg  [%& %| pax]
    [%& %& pax `@ta`u.name-arg]
  ::  30 seconds, twice over, is what a name lookup already waits before
  ::  calling a ship dead (see psLinkLanes in browse.js); one of those is
  ::  long enough to be a verdict rather than a complaint about traffic.
  ;<  got=(unit view:nexus)  bind:m
    %.  [/far ~s30 (peek-remote:io road u.who cas)]
    (with-timeout:io ,view:nexus)
  ?~  got
    (oops 504 (rap 3 ~[u.ship-arg ' did not answer']))
  ?-  -.u.got
      %none  (oops 404 'nothing at that path on that ship')
      %veto  (oops 403 'that ship does not let us read it')
      %miss  (oops 503 'the data expired in transit; ask again')
      %file
    ::  THE CONTENT, converted by its own mark.
    ::
    ::  The peer names its blot, and a blot is a path into a mark namespace
    ::  this ship has too -- so the grub is handed to +mime-near, the same
    ::  arm a local file goes through, and comes back as bytes with a type.
    ::  No mark for that blot here and it falls back to the jammed noun,
    ::  which is what +mime-near does for a local grub it cannot convert.
    ::
    ::  The value is measured first. +mime-near runs the tube under +mule,
    ::  which catches a crash but not a walk that does not end, and a peer's
    ::  noun can share structure so it is small on the wire and vast to walk
    ::  (see +small-noun). The TYPE is not measured: it is not the part a
    ::  stranger is handing us.
    ::  the reus says outright when a peer sent a grub it could not
    ::  validate, which is the only way this is not a sage
    ?:  ?=(%| -.q.sang.u.got)
      (oops 502 (rap 3 ~[u.ship-arg ' sent a grub it could not validate']))
    =/  =sage:tarball  (need-sage:tarball sang.u.got)
    ?.  (small-noun q.q.sage 1.000.000)
      (oops 502 (rap 3 ~[u.ship-arg ' sent a noun too big to walk']))
    ;<  =mime  bind:m  (mime-near / sage)
    =/  mite=tape  (trip (spat p.mime))
    %^  send-json  eyre-id  200
    %-  pairs:enjs:format
    :~  ['ship' s+u.ship-arg]
        ['path' s+u.path-arg]
        ['name' s+(fall name-arg '')]
        ['kind' s+'file']
        ['blot' s+(crip (spud (snoc path.p.sage name.p.sage)))]
        ['mime' s+(crip ?~(mite "" (tail mite)))]
        ['size' (numb:enjs:format p.q.mime)]
        ['text' ?.((texty-mite p.mime) ~ s+(crip (trip q.q.mime)))]
    ==
      %ball
    =/  b=ball:tarball  ball.u.got
    =/  dirs=(list json)
      %+  turn  ~(tap in ~(key by dir.b))
      |=  k=@ta
      (pairs:enjs:format ~[['name' s+k] ['kind' s+'dir']])
    =/  files=(list json)
      ?~  fil.b  ~
      %+  turn  ~(tap by contents.u.fil.b)
      |=  [k=@ta c=[=sang:tarball gain=? bang=(unit tang)]]
      %-  pairs:enjs:format
      :~  ['name' s+k]
          ['kind' s+'file']
      ==
    %^  send-json  eyre-id  200
    %-  pairs:enjs:format
    :~  ['ship' s+u.ship-arg]
        ['path' s+u.path-arg]
        ['root' b+?=(~ pax)]
        ['children' a+(weld dirs files)]
    ==
  ==
::
++  handle-views
  |=  [eyre-id=@ta req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  bad
    |=  [code=@ud why=@t]
    (send-json eyre-id code (pairs:enjs:format ~[['error' s+why]]))
  ?.  =('POST' method.request.req)
    (bad 405 'POST a {from, dirs} body')
  =/  jon=(unit json)
    ?~  body.request.req  ~
    (de:json:html q.u.body.request.req)
  ?.  ?=([~ %o *] jon)  (bad 400 'json object body required')
  ::  the scope root the climb stops at, as ?from= names it for one dir
  =/  from=path
    =/  f=(unit @t)  (jstr u.jon 'from')
    ?~(f / (fall (mole |.((stab u.f))) /))
  =/  dirs=(list @t)
    =/  d=(unit json)  (~(get by p.u.jon) 'dirs')
    ?.  ?=([~ %a *] d)  ~
    %+  murn  p.u.d
    |=(j=json ?.(?=([%s *] j) ~ `p.j))
  =|  acc=(list [@t json])
  |-  ^-  form:m
  ?~  dirs
    (send-json eyre-id 200 [%o (malt acc)])
  ::  a directory is spelled with its trailing slash and +stab does not
  ::  take one; the single-directory route never meets this because the
  ::  url parser has already split the slash off as `slashed`
  =/  pax=path
    =/  t=tape  (trip i.dirs)
    =/  n=@ud  (lent t)
    =/  bare=@t
      ?:  (lte n 1)  i.dirs
      ?.(=('/' (rear t)) i.dirs (crip (scag (dec n) t)))
    (fall (mole |.((stab bare))) /)
  ;<  decls=(list [at=path decl=json])  bind:m  (find-views from pax)
  $(dirs t.dirs, acc [[i.dirs (views-json decls)] acc])
++  valid-session-name
  |=  n=@t
  ^-  ?
  ?=(^ (rush n ;~(plug low (star ;~(pose low nud hep)))))
++  session-name
  |=  f=@ta
  ^-  @t
  =/  t=tape  (trip f)
  =/  len=@ud  (lent t)
  ?.  &((gth len 5) =(".json" (slag (sub len 5) t)))  f
  (crip (scag (sub len 5) t))
::  json field helpers
++  jget  |=([j=json k=@t] ^-((unit json) ?.(?=([%o *] j) ~ (~(get by p.j) k))))
++  jstr  |=([j=json k=@t] ^-((unit @t) =/(v (jget j k) ?.(?=([~ %s *] v) ~ `p.u.v))))
++  jarr  |=([j=json k=@t] ^-((list json) =/(v (jget j k) ?.(?=([~ %a *] v) ~ p.u.v))))
++  jnum  |=([j=json k=@t d=@ud] ^-(@ud =/(v (jget j k) ?.(?=([~ %n *] v) d (fall (rush p.u.v dem) d)))))
::  +handle-term: what a terminal pane needs of a dill session (see
::  browse.js psTerminal). GET ?session=&last=&from= answers the
::  session's blit history as json, {cur, versions: [{ud, da, blits}]}:
::  from `from` on, else the last `last` (default 200) — and, on that
::  first read, the slog entries from the same span of time ({logs:
::  [{ud, da, told}]}), so a pane opening on a session shows what
::  happened before it looked. POST {session, belt} types into the
::  session; {session, open: true} opens one on hood's dojo, as webterm
::  does; {session, shut: true} shuts it; {session, blew: {w, h}} tells
::  dill the pane's size. The default session is the empty name.
::
++  handle-term
  |=  [eyre-id=@ta req=inbound-request:eyre args=quay:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ?:  =('POST' method.request.req)
    (term-post eyre-id req)
  =/  ses=@ta  `@ta`(fall (get-key:kv:html-utils 'session' args) '')
  =/  from=(unit @ud)
    =/  f=(unit @t)  (get-key:kv:html-utils 'from' args)
    ?~(f ~ (rush u.f dem))
  =/  last=@ud
    =/  l=(unit @t)  (get-key:kv:html-utils 'last' args)
    ?~(l 200 (fall (rush u.l dem) 200))
  =/  ses-road=road:tarball  [%& %& /sys/dill/sessions ses]
  ;<  =view:nexus  bind:m  (peek:io ses-road ~)
  ?.  ?=([%file *] view)
    (send-json eyre-id 404 (pairs:enjs:format ~[['error' s+'no such session']]))
  =/  cur=@ud  ud.cass.view
  =/  lo=@ud  ?^(from u.from ?:((lth cur last) 1 +((sub cur last))))
  =/  num  numb:enjs:format
  ?:  (gth lo cur)
    (send-json eyre-id 200 (pairs:enjs:format ~[['cur' (num cur)] ['versions' a+~] ['logs' a+~]]))
  ;<  res=(each (list [=cass:clay =sage:tarball]) tang)  bind:m
    (peep:io ses-road [%numb `lo `cur])
  ?:  ?=(%| -.res)
    (send-json eyre-id 500 (pairs:enjs:format ~[['error' s+'history read failed']]))
  ;<  blit-tube=(unit tube:clay)  bind:m
    (get-tube:io [%& %| /code] [[/ %dill-blit] [/ %json]])
  ::  oldest first; the json of a version that fails to convert is null
  =/  versions=(list [=cass:clay =sage:tarball])
    (sort p.res |=([a=[=cass:clay *] b=[=cass:clay *]] (lth ud.cass.a ud.cass.b)))
  =/  vers-json=json
    :-  %a
    %+  turn  versions
    |=  [=cass:clay =sage:tarball]
    ^-  json
    =/  blits=json
      ?~  blit-tube  ~
      =/  r  (mule |.(!<(json (u.blit-tube q.sage))))
      ?:(?=(%| -.r) ~ p.r)
    (pairs:enjs:format ~[['ud' (num ud.cass)] ['da' (time:enjs:format da.cass)] ['blits' blits]])
  ::  the slog entries from the oldest version on (first read only)
  ;<  logs-json=json  bind:m
    =/  ml  (fiber:fiber:nexus ,json)
    ?:  |(?=(^ from) ?=(~ versions))  (pure:ml a+~)
    ;<  now=@da  bind:ml  get-time:io
    =/  lo-da=@da  da.cass.i.versions
    =/  logs-road=road:tarball  [%& %& /sys/dill %'logs.dill-told']
    ;<  lres=(each (list [=cass:clay =sage:tarball]) tang)  bind:ml
      (peep:io logs-road [%date `lo-da `now])
    ?:  ?=(%| -.lres)  (pure:ml a+~)
    ;<  told-tube=(unit tube:clay)  bind:ml
      (get-tube:io [%& %| /code] [[/ %dill-told] [/ %json]])
    ?~  told-tube  (pure:ml a+~)
    =/  logs=(list [=cass:clay =sage:tarball])
      (sort p.lres |=([a=[=cass:clay *] b=[=cass:clay *]] (lth ud.cass.a ud.cass.b)))
    %-  pure:ml
    :-  %a
    %+  murn  logs
    |=  [=cass:clay =sage:tarball]
    ^-  (unit json)
    =/  r  (mule |.(!<(json (u.told-tube q.sage))))
    ?:  ?=(%| -.r)  ~
    `(pairs:enjs:format ~[['ud' (num ud.cass)] ['da' (time:enjs:format da.cass)] ['told' p.r]])
  %^  send-json  eyre-id  200
  (pairs:enjs:format ~[['cur' (num cur)] ['versions' vers-json] ['logs' logs-json]])
::  +term-post: a keystroke or a session task from a terminal pane
::
++  term-post
  |=  [eyre-id=@ta req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  bad  |=(why=@t (send-json eyre-id 400 (pairs:enjs:format ~[['error' s+why]])))
  =/  ok  (send-json eyre-id 200 (pairs:enjs:format ~[['ok' b+%.y]]))
  =/  jon=(unit json)
    ?~  body.request.req  ~
    (de:json:html q.u.body.request.req)
  ?.  ?=([~ %o *] jon)  (bad 'json object body required')
  =/  ses=@ta
    =/  s=(unit json)  (~(get by p.u.jon) 'session')
    ?.(?=([~ %s *] s) '' `@ta`p.u.s)
  =/  belt=(unit json)  (~(get by p.u.jon) 'belt')
  ?^  belt
    =/  b=(unit belt:dill)  (json-to-belt u.belt)
    ?~  b  (bad 'not a belt')
    ;<  ~  bind:m  (send-belt:io ses u.b)
    ok
  ?^  (~(get by p.u.jon) 'open')
    ?:  =('' ses)  (bad 'the default session is already open')
    ;<  our=@p  bind:m  get-our:io
    ;<  ~  bind:m  (send-dill-task:io ses [%open %hood ~[[our %dojo]]])
    ok
  ?^  (~(get by p.u.jon) 'shut')
    ?:  =('' ses)  (bad 'the default session cannot be shut')
    ;<  ~  bind:m  (send-dill-task:io ses [%shut ~])
    ok
  =/  blew=(unit json)  (~(get by p.u.jon) 'blew')
  ?^  blew
    =/  r  (mule |.(((ot:dejs:format ~[w+ni:dejs:format h+ni:dejs:format]) u.blew)))
    ?:  ?=(%| -.r)  (bad 'blew wants {w, h}')
    ;<  ~  bind:m  (send-dill-task:io ses [%blew p.r])
    ok
  (bad 'belt, open, shut or blew')
::  +json-to-belt: a keystroke as the pane spells it (webterm's shapes):
::  a one-character string, "ret" "bac" "del", {txt: "…"}, {aro: "u"},
::  {hit: {x, y}}, {mod: {mod: "ctl"|"met"|"hyp", key: <a bolt>}}
::
++  json-to-belt
  |=  jon=json
  ^-  (unit belt:dill)
  ?.  ?=([%o *] jon)
    =/  b=(unit bolt:dill)  (json-to-bolt jon)
    ?~(b ~ `u.b)
  =/  txt=(unit json)  (~(get by p.jon) 'txt')
  ?^  txt
    ?.  ?=([~ %s *] txt)  ~
    `[%txt (tuba (trip p.u.txt))]
  =/  mod=(unit json)  (~(get by p.jon) 'mod')
  ?^  mod
    ?.  ?=([~ %o *] mod)  ~
    =/  which=(unit json)  (~(get by p.u.mod) 'mod')
    =/  key=(unit json)  (~(get by p.u.mod) 'key')
    ?.  &(?=([~ %s *] which) ?=(^ key))  ~
    ?.  ?=(?(%ctl %met %hyp) p.u.which)  ~
    =/  k=(unit bolt:dill)  (json-to-bolt u.key)
    ?~  k  ~
    `[%mod p.u.which u.k]
  =/  b=(unit bolt:dill)  (json-to-bolt jon)
  ?~(b ~ `u.b)
++  json-to-bolt
  |=  jon=json
  ^-  (unit bolt:dill)
  ?+    jon  ~
      [%s *]
    ?:  =('ret' p.jon)  `[%ret ~]
    ?:  =('bac' p.jon)  `[%bac ~]
    ?:  =('del' p.jon)  `[%del ~]
    =/  cs=(list @c)  (tuba (trip p.jon))
    ?.  ?=([@ ~] cs)  ~
    `i.cs
  ::
      [%o *]
    =/  aro=(unit json)  (~(get by p.jon) 'aro')
    ?^  aro
      ?.  ?=([~ %s *] aro)  ~
      ?.  ?=(?(%d %l %r %u) p.u.aro)  ~
      `[%aro p.u.aro]
    =/  hit=(unit json)  (~(get by p.jon) 'hit')
    ?~  hit  ~
    =/  r  (mule |.(((ot:dejs:format ~[x+ni:dejs:format y+ni:dejs:format]) u.hit)))
    ?:  ?=(%| -.r)  ~
    `[%hit p.r]
  ==
::  +take-sse-in: what the stream waits on — news on any wire, the
::  follow poke (a json bask), or the keep-alive timer
::
++  take-sse-in
  =/  m  (fiber:fiber:nexus ,sse-in)
  ^-  form:m
  |=  input:fiber:nexus
  :+  ~  q.state
  ?+  in  [%skip ~]
      ~  [%wait ~]
      [~ %news * *]
    [%done %news wire.u.in wave.u.in]
      [~ %poke * *]
    ?:  =([/ %timer-wake] p.sage.u.in)  [%done %wake ~]
    ?.  =([/ %json] p.sage.u.in)  [%skip ~]
    =/  res  (mule |.(!<(json q.sage.u.in)))
    ?.  ?=(%& -.res)  [%skip ~]
    [%done %follow p.res]
  ==
::
++  sse-alive-timer
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  now=@da  bind:m  get-time:io
  (send-wait:io (add now ~s30))
::
++  sse-send
  |=  [eyre-id=@ta id=(unit @t) name=@t data=wain]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  ev=sse-event:http-utils  [id `name data]
  (send-data:http-res:io eyre-id `(sse-encode:http-utils ~[ev]))
::  +parse-follow: the interest set as road cord → [wants body, fold only]
::
++  parse-follow
  |=  jon=json
  ^-  (map @t [body=? fold=?])
  ?.  ?=([%o *] jon)  ~
  =/  roads=(unit json)  (~(get by p.jon) 'roads')
  ?.  ?=([~ %a *] roads)  ~
  %-  ~(gas by *(map @t [body=? fold=?]))
  %+  murn  p.u.roads
  |=  j=json
  ^-  (unit [@t [? ?]])
  ?.  ?=([%o *] j)  ~
  =/  r=(unit json)  (~(get by p.j) 'road')
  ?.  ?=([~ %s *] r)  ~
  =/  b=(unit json)  (~(get by p.j) 'body')
  =/  f=(unit json)  (~(get by p.j) 'fold')
  `[p.u.r ?=([~ %b %.y] b) ?=([~ %b %.y] f)]
::  +sse-drop: drop the follows whose key is not in `want`
::
++  sse-drop
  |=  [follows=(map @ud follow) keys=(map @t @ud) want=(map @t [body=? fold=?])]
  =/  m  (fiber:fiber:nexus ,[(map @ud follow) (map @t @ud)])
  ^-  form:m
  =/  gone=(list [key=@t n=@ud])
    (skip ~(tap by keys) |=([key=@t n=@ud] (~(has by want) key)))
  |-  ^-  form:m
  ?~  gone  (pure:m [follows keys])
  =/  f=(unit follow)  (~(get by follows) n.i.gone)
  ;<  ~  bind:m
    ?~  f  (pure:(fiber:fiber:nexus ,~) ~)
    (drop:io /f/(scot %ud n.i.gone) road.u.f)
  %=  $
    gone     t.gone
    follows  (~(del by follows) n.i.gone)
    keys     (~(del by keys) key.i.gone)
  ==
::  +sse-add: keep the roads in `want` not yet followed; each new follow
::  replays `old` for what it holds now. A road that cannot be kept
::  within 5s is skipped, not fatal.
::
++  sse-add
  |=  [eyre-id=@ta seq=@ud follows=(map @ud follow) keys=(map @t @ud) want=(map @t [body=? fold=?])]
  =/  m  (fiber:fiber:nexus ,[@ud (map @ud follow) (map @t @ud)])
  ^-  form:m
  =/  new=(list [key=@t body=? fold=?])
    (skip ~(tap by want) |=([key=@t body=? fold=?] (~(has by keys) key)))
  |-  ^-  form:m
  ?~  new  (pure:m [seq follows keys])
  =/  n=@ud  seq
  =/  =road:tarball  (cord-to-road:tarball key.i.new)
  ;<  init=(unit wave:nexus)  bind:m  (keep-soft:io /f/(scot %ud n) road ~ ~s5)
  ?~  init  $(new t.new, seq +(seq))
  ::  no replay of what the road holds now: the pane fetched that itself
  ::  when it rendered, and a dir road can hold thousands of files
  %=  $
    new      t.new
    seq      +(seq)
    follows  (~(put by follows) n [road body.i.new fold.i.new u.init])
    keys     (~(put by keys) key.i.new n)
  ==
::  +sse-fold: a fold follow — one `upd <dir>` when the dir's LISTING
::  differs between the two waves: a direct file added, removed or
::  rewritten, or a subdirectory added or removed. Nothing when only
::  deeper things moved.
::
::  The dir's fold revision is deliberately not compared. It bumps for a
::  move anywhere beneath the dir, and a listing re-fetched on every
::  deep move is a loop for any dir that holds this explorer's own
::  requests/ (each re-fetch makes a request grub, which bumps the fold,
::  which re-fetches): following / or /apps used to spin the ship on
::  exactly that. A subdirectory's inner changes are its own pane's
::  business. What this costs: in a listing, a subdirectory's modified
::  time and its bang flag are as of the last fetch (a direct change, or
::  ↻, refreshes them); neither is worth a listing per deep event.
::
++  sse-fold
  |=  [eyre-id=@ta =road:tarball prev=wave:nexus new=wave:nexus]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  files-prev=(map @ta cass:clay)  ?~(fil.prev ~ file.u.fil.prev)
  =/  files-new=(map @ta cass:clay)   ?~(fil.new ~ file.u.fil.new)
  ?:  ?&  =(files-prev files-new)
          =(~(key by dir.prev) ~(key by dir.new))
      ==
    (pure:m ~)
  ::  a dir spells with its trailing slash, as the page followed it
  =/  dir=@t  (road-to-cord:tarball road)
  =?  dir  !=('/' dir)  (cat 3 dir '/')
  (sse-send eyre-id ~ (crip "upd {(trip dir)}") ~)
::  +sse-wave: emit the files that differ between two waves of a followed
::  road, as ONE chunk. new/upd/del come from the waves alone (a lane in
::  the new wave but not the old is new, in both upd, only in the old
::  del): nothing is peeked unless the follow wants bodies, and then only
::  files that still exist, sent as json when they convert.
::
++  sse-wave
  |=  [eyre-id=@ta =road:tarball body=? prev=wave:nexus new=wave:nexus]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ?>  ?=(%& -.road)
  =/  base=path  ?:(?=(%& -.p.road) path.p.p.road p.p.road)
  =/  has
    |=  [w=wave:nexus =rail:tarball]
    ^-  ?
    =/  node=(unit [fold=cass:clay file=(map @ta cass:clay)])  (~(get of w) path.rail)
    &(?=(^ node) (~(has by file.u.node) name.rail))
  =/  changes=(list [=lane:tarball =cass:clay])  ~(tap by (diff-wave:nexus prev new))
  =|  events=(list sse-event:http-utils)
  |-  ^-  form:m
  ?~  changes
    ?~  events  (pure:m ~)
    (send-data:http-res:io eyre-id `(sse-encode:http-utils (flop events)))
  ?:  ?=(%| -.lane.i.changes)  $(changes t.changes)
  =/  =rail:tarball  p.lane.i.changes
  =/  abs=path  (snoc (weld base path.rail) name.rail)
  =/  now=?  (has new rail)
  =/  kind=@t  ?.(now 'del' ?:((has prev rail) 'upd' 'new'))
  =/  name=@t  (crip "{(trip kind)} {(trip (spat abs))}")
  =/  id=(unit @t)  `(scot %ud ud.cass.i.changes)
  ?.  &(body now)
    $(changes t.changes, events [[id `name ~] events])
  ;<  data=wain  bind:m  (sse-body [%& %& (weld base path.rail) name.rail])
  $(changes t.changes, events [[id `name data] events])
::  +sse-body: a followed file as json lines, or ~ when it is not there,
::  boomed, or does not convert. The peek is raw and the conversion runs
::  under mule here: a peek that asks the kernel to convert crashes the
::  whole fiber when the tube does, and one bad grub must not kill the
::  stream every other pane rides on.
::
++  sse-body
  |=  =road:tarball
  =/  m  (fiber:fiber:nexus ,wain)
  ^-  form:m
  ;<  v=view:nexus  bind:m  (peek:io road ~)
  ?.  &(?=([%file *] v) !(is-boom:tarball sang.v))  (pure:m ~)
  =/  =sage:tarball  (need-sage:tarball sang.v)
  ;<  vaz=(unit vase)  bind:m
    ?:  =([/ %json] p.sage)  (pure:(fiber:fiber:nexus ,(unit vase)) `q.sage)
    ;<  tube=(unit tube:clay)  bind:(fiber:fiber:nexus ,(unit vase))  (get-tube:io [%& %| /code] [p.sage [/ %json]])
    ?~  tube  (pure:(fiber:fiber:nexus ,(unit vase)) ~)
    =/  res  (mule |.((u.tube q.sage)))
    (pure:(fiber:fiber:nexus ,(unit vase)) ?:(?=(%& -.res) `p.res ~))
  ?~  vaz  (pure:m ~)
  =/  res  (mule |.(!<(json u.vaz)))
  ?.  ?=(%& -.res)  (pure:m ~)
  (pure:m (to-wain:format (en:json:html p.res)))
::
::  +texty-mite: is this mime type sensibly shown/edited as text?
::
++  texty-mite
  |=  =mite
  ^-  ?
  ?~  mite  %.y
  ?:  =(%text i.mite)  %.y
  ?:  =(/application/json mite)  %.y
  ?:  =(/application/javascript mite)  %.y
  ?:  =(/application/xml mite)  %.y
  ?:  =(~[%image %'svg+xml'] mite)  %.y
  ?:  =(/inode/symlink mite)  %.y
  %.n
::  Weir lives in the parent's dir-map, not in the directory's own lump
::
++  read-weir-from-parent
  |=  pax=path
  =/  m  (fiber:fiber:nexus ,(unit weir:nexus))
  ^-  form:m
  ?~  pax  (pure:m ~)
  =/  parent=path  (snip `path`pax)
  =/  child-name=@ta  (rear pax)
  ;<  par-view=view:nexus  bind:m  (peek-shallow:io [%& %| parent] ~)
  ?.  ?=([%ball *] par-view)  (pure:m ~)
  =/  child=(unit ball:tarball)  (~(get by dir.ball.par-view) child-name)
  ?~  child  (pure:m ~)
  ?~  fil.u.child  (pure:m ~)
  (pure:m weir.u.fil.u.child)
++  split-fas
  |=  t=@t
  ^-  path
  =/  chars=tape  (trip t)
  =|  [seg=tape out=path]
  |-  ^-  path
  ?~  chars
    ?~  seg  (flop out)
    (flop [(crip seg) out])
  ?:  =(i.chars '/')
    ?~  seg  $(chars t.chars)
    $(chars t.chars, seg ~, out [(crip seg) out])
  $(chars t.chars, seg (snoc seg i.chars))
::  +safe-seg-char: the character set New Folder/New Nexus names may use.
::  Deliberately conservative — real dir/nexus/mark names in this codebase
::  are all within this set, and a 400 here is far better than passing an
::  unvalidated byte (a literal '/' especially) into Clay's path machinery.
::
++  safe-seg-char
  |=  c=@
  ^-  ?
  ?|  &((gte c 'a') (lte c 'z'))
      &((gte c '0') (lte c '9'))
      =(c '-')  =(c '.')  =(c '~')  =(c '_')
  ==
::  +resolve-rel-path: resolve a typed name like "sub/dir" or "../sibling"
::  against `base`, the directory it was typed into — same semantics as a
::  normal relative filesystem path: "." is a no-op, ".." pops one segment
::  off the accumulator (wherever it appears, not just leading), each real
::  segment is validated char-by-char before being appended. Never crashes
::  on bad input — returns [%| reason] instead.
::
++  resolve-rel-path
  |=  [base=path rel=@t]
  ^-  (each path @t)
  =/  segs=(list @t)  (split-fas rel)
  =/  acc=path  base
  |-  ^-  (each path @t)
  ?~  segs  [%& acc]
  ?:  =('.' i.segs)  $(segs t.segs)
  ?:  =('..' i.segs)
    ?~  acc  [%| 'cannot go above root']
    $(segs t.segs, acc (snip `path`acc))
  ?.  (levy (trip i.segs) safe-seg-char)
    [%| 'invalid characters in path segment (use a-z 0-9 . - _ ~)']
  $(segs t.segs, acc (snoc acc i.segs))
::  +ud-arg: a version number as a URL carries it.
::
::    slaw %ud and dem:ag both want hoon's dotted form (1.000), and a
::    url carries the plain number. Every version >= 1000 therefore
::    parsed as ~ -- and a ~ case means "now", so the request silently
::    served the PRESENT under a past label. dim:ag is the bare-digit
::    parser; dots are stripped first so both spellings work.
::
++  ud-arg
  |=  t=@t
  ^-  (unit @ud)
  (rush (crip (skip (trip t) |=(a=@tD =('.' a)))) dim:ag)
::  +version-args: the ?case= / ?asof= a request is reading at.
::
::    ?case=N    -- this path at its own version N
::    ?asof=P:N  -- this path as it stood inside version N of P
::
++  version-args
  |=  args=(list [key=@t value=@t])
  ^-  [cas=(unit @ud) asof=(unit [anchor=path cas=@ud])]
  =/  c=(unit @ud)
    =/  k  (get-key:kv:html-utils 'case' args)
    ?~(k ~ (ud-arg u.k))
  =/  a=(unit [anchor=path cas=@ud])
    =/  k  (get-key:kv:html-utils 'asof' args)
    ?~  k  ~
    =/  txt=tape  (trip u.k)
    =/  idx=(unit @ud)  (find ":" txt)
    ?~  idx  ~
    =/  n=(unit @ud)  (ud-arg (crip (slag +(u.idx) txt)))
    ?~  n  ~
    `[(stab (crip (scag u.idx txt))) u.n]
  [c a]
::  +act-road: the road a version/policy action targets.
::
::    A fold entry and a grub entry are different histories, and
::    handle-post is reached for both, so the caller says which.
::
++  act-road
  |=  [pax=path is-dir=?]
  ^-  road:tarball
  ?:  is-dir  [%& %| pax]
  ?~  pax  [%& %| pax]
  ::  snip loses the element type without the cast
  [%& %& (snip `path`pax) (rear pax)]
::  +tag-set: "draft release v2" -> {'draft' 'release' 'v2'}
::
++  tag-set
  |=  t=@t
  ^-  (set @t)
  %-  ~(gas in *(set @t))
  %+  murn  (split-fas-space t)
  |=(a=@t ?:(=('' a) ~ `a))
::
++  split-fas-space
  |=  t=@t
  ^-  (list @t)
  =/  parts=(list tape)  (scan-space (trip t))
  (turn parts crip)
::
++  scan-space
  |=  a=tape
  ^-  (list tape)
  =|  out=(list tape)
  =|  cur=tape
  |-
  ?~  a  (flop ?~(cur out [(flop cur) out]))
  ?:  =(' ' i.a)
    $(a t.a, cur ~, out ?~(cur out [(flop cur) out]))
  $(a t.a, cur [i.a cur])
::  +peek-versioned: the ball to render this path from.
::
::    A listing that ignores the version shows the PRESENT files under a
::    past heading, and every one of them is a link that does not resolve
::    at that version. So the listing is read at the version too.
::
::    ?asof= cannot be a shallow peek: the anchor's version names its
::    whole subtree, so the anchor is read deep and walked down to here.
::
++  peek-versioned
  |=  [pax=path cas=(unit @ud) asof=(unit [anchor=path cas=@ud])]
  =/  m  (fiber:fiber:nexus ,view:nexus)
  ^-  form:m
  ?^  asof
    ?.  =(anchor.u.asof (scag (lent anchor.u.asof) pax))
      (pure:m [%ball *wave:nexus *ball:tarball])
    ;<  av=view:nexus  bind:m
      (peek-at:io [%& %| anchor.u.asof] ~ [%ud cas.u.asof])
    ?.  ?=([%ball *] av)  (pure:m av)
    =/  rel=path  (slag (lent anchor.u.asof) pax)
    ::  rel may name a GRUB rather than a directory, and +dip answers an
    ::  empty ball for one -- a grub lives in its parent ball's fil, not
    ::  as a sub-axal. An empty ball is a SUCCESSFUL listing, so every
    ::  file opened from inside a version read as an empty directory.
    ::  Answering "not a ball" sends the caller to the parent, which is
    ::  how a file at a version is read everywhere else.
    =/  grub=?
      ?~  rel  %.n
      =/  par=ball:tarball  (~(dip of ball.av) (snip `path`rel))
      ?~(fil.par %.n (~(has by contents.u.fil.par) (rear rel)))
    ?:  grub  (pure:m [%none ~])
    (pure:m [%ball wave.av (~(dip of ball.av) rel)])
  ?^  cas  (peek-shallow-at:io [%& %| pax] ~ [%ud u.cas])
  (peek-shallow:io [%& %| pax] ~)
::  +parse-road-input: parse "../../foo/bar" into a proper road
::  Counts leading "../" as relative steps, remainder as the lane.
::
++  parse-road-input
  |=  road-path=@t
  ^-  road:tarball
  =/  raw=tape  (trip road-path)
  =/  is-dir=?  &(?=(^ raw) =('/' (rear raw)))
  =/  segs=path  (split-fas road-path)
  =/  ups=@ud  0
  |-
  ?:  &(?=(^ segs) =(%'..' i.segs))
    $(segs t.segs, ups +(ups))
  =/  =lane:tarball
    ?:  is-dir
      [%| segs]
    ?~  segs  [%| /]
    ?:  =('$' (rear segs))  [%& (snip `path`segs) '']
    [%& (snip `path`segs) (rear segs)]
  ?:(=(0 ups) &+lane |+[ups lane])
::  Handle GET requests
::
++  handle-get
  |=  [eyre-id=@ta tree-path=path is-dir=? dir-weir=(unit weir:nexus) ball=ball:tarball ball-wave=wave:nexus args=(list [key=@t value=@t])]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ~?  dbg  [%explorer-peek tree-path]
  =/  download-param=(unit @t)  (get-key:kv:html-utils 'download' args)
  ::  ?pant=1&from=<dir>: this path's directories from `from` down, each
  ::  with its neck (a view endpoint is asked with it, see +pant-of)
  ?:  =(`'1' (get-key:kv:html-utils 'pant' args))
    =/  from=path
      (fall (rush (fall (get-key:kv:html-utils 'from' args) '/') stap) /)
    =/  dir=path  ?:(is-dir tree-path (snip `path`tree-path))
    ;<  pant=(unit (list [dir=@ta neck=(unit rail:tarball)]))  bind:m  (pant-of from dir)
    ;<  ~  bind:m  (send-json eyre-id 200 (pairs:enjs:format ~[['pant' ?~(pant ~ (pant-json u.pant))]]))
    (pure:m ~)
  ?:  is-dir
    ::  ?view=1: the declarations governing this directory, outermost
    ::  first, climbing no higher than ?from= (the explorer's scope root)
    ?:  =(`'1' (get-key:kv:html-utils 'view' args))
      =/  from=path
        =/  f=(unit @t)  (get-key:kv:html-utils 'from' args)
        ?~(f / (fall (mole |.((stab u.f))) /))
      ;<  decls=(list [at=path decl=json])  bind:m  (find-views from tree-path)
      ;<  ~  bind:m  (send-json eyre-id 200 (views-json decls))
      (pure:m ~)
    ?:  ?&(?=(^ download-param) =(u.download-param 'tar'))
      (serve-tarball eyre-id tree-path ball)
    ::  ?tree=1: the WHOLE subtree under this dir as one nested JSON
    ::  document, names only — one deep peek, one response. The sidebar
    ::  tree is built from this, never from per-directory round trips.
    ?:  ?=(^ (get-key:kv:html-utils 'tree' args))
      ;<  deep=view:nexus  bind:m  (peek:io [%& %| tree-path] ~)
      ?.  ?=([%ball *] deep)
        ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'Not found')])
        (pure:m ~)
      ;<  ~  bind:m  (send-json eyre-id 200 (tree-json ball.deep))
      (pure:m ~)
    ~?  dbg  %explorer-get-time
    ;<  now=@da  bind:m  get-time:io
    ~?  dbg  %explorer-get-conversions
    ;<  conversions=(map bars:tarball tube:clay)  bind:m
      (conversions-near tree-path (collect-blots-shallow:io ball))
    ~?  dbg  %explorer-get-conversions-done
    ::  ?list=1: the listing as JSON — the static browse app's feed (and
    ::  anyone else's). Non-html non-list requests for a dir get it too.
    ::  child necks: the shallow peek of THIS dir returns subdirs as
    ::  names only, so each child is peeked for its own fil.neck (the
    ::  same per-root scan the shell's tile reader does)
    ::  the same peek also yields each child's own fiber bang, so
    ::  the row can flag a crashed sub-nexus like the old listing did
    ;<  necks=(map @ta kid-info)  bind:m
      =/  m  (fiber:fiber:nexus ,(map @ta kid-info))
      ^-  form:m
      =/  subs=(list @ta)  ~(tap in ~(key by dir.ball))
      =|  acc=(map @ta kid-info)
      |-
      ?~  subs  (pure:m acc)
      ;<  kv=view:nexus  bind:m
        (peek-shallow:io [%& %| (snoc tree-path i.subs)] ~)
      ?.  ?&(?=([%ball *] kv) ?=(^ fil.ball.kv))
        $(subs t.subs)
      =/  neck=(unit rail:tarball)  neck.u.fil.ball.kv
      ::  the child's nexus source, resolved from the child's own place
      ;<  src=(unit rail:tarball)  bind:m
        ?~  neck  (pure:(fiber:fiber:nexus ,(unit rail:tarball)) ~)
        ?:  =([/ %code] u.neck)  (pure:(fiber:fiber:nexus ,(unit rail:tarball)) ~)
        (resolve:cs (snoc tree-path i.subs) %nex u.neck)
      =/  neck-url=(unit tape)  ?~(src ~ `(url:cs u.src))
      %=  $
        subs  t.subs
        acc   (~(put by acc) i.subs [neck neck-url bang.u.fil.ball.kv])
      ==
    ::  source links: this dir's own nexus, and the marc of every
    ::  distinct blot among its files — resolved by the namespace walk,
    ::  so the link is the file that actually governs here, shadowing
    ::  included
    ;<  own-url=(unit tape)  bind:m
      =/  m  (fiber:fiber:nexus ,(unit tape))
      ?~  fil.ball  (pure:m ~)
      ?~  neck.u.fil.ball  (pure:m ~)
      ?:  =([/ %code] u.neck.u.fil.ball)  (pure:m ~)
      ;<  src=(unit rail:tarball)  bind:m  (resolve:cs tree-path %nex u.neck.u.fil.ball)
      (pure:m ?~(src ~ `(url:cs u.src)))
    ;<  blot-urls=(map rail:tarball (unit tape))  bind:m
      =/  m  (fiber:fiber:nexus ,(map rail:tarball (unit tape)))
      =/  blots=(list rail:tarball)
        ?~  fil.ball  ~
        =-  ~(tap in -)
        %-  ~(gas in *(set rail:tarball))
        (turn ~(val by contents.u.fil.ball) |=([=sang:tarball *] p.sang))
      ;<  got=(map rail:tarball (unit rail:tarball))  bind:m
        (resolve-many:cs tree-path %mar blots)
      (pure:m (~(run by got) |=(s=(unit rail:tarball) ?~(s ~ `(url:cs u.s)))))
    ::  per-file build status: the pass/fail mark for .hoon under a code
    ::  namespace (the file view carries the full tang; this is the summary)
    ;<  builds=(map @ta @tas)  bind:m
      =/  m  (fiber:fiber:nexus ,(map @ta @tas))
      ^-  form:m
      =/  names=(list @ta)  ?~(fil.ball ~ ~(tap in ~(key by contents.u.fil.ball)))
      =|  acc=(map @ta @tas)
      |-  ^-  form:m
      ?~  names  (pure:m acc)
      ;<  bs=(unit @tas)  bind:m  (built-status tree-path i.names)
      $(names t.names, acc ?~(bs acc (~(put by acc) i.names u.bs)))
    ::  per-directory build status: how many artifacts under each child
    ::  dir compiled and how many failed, so a failure anywhere below shows
    ::  at every level above it and can be drilled down to
    ;<  dir-builds=(map @ta [ok=@ud fail=@ud])  bind:m
      =/  m  (fiber:fiber:nexus ,(map @ta [ok=@ud fail=@ud]))
      ^-  form:m
      =/  subs=(list @ta)  ~(tap in ~(key by dir.ball))
      =|  acc=(map @ta [ok=@ud fail=@ud])
      |-  ^-  form:m
      ?~  subs  (pure:m acc)
      ;<  counts=(unit [ok=@ud fail=@ud])  bind:m  (built-counts (snoc tree-path i.subs))
      $(subs t.subs, acc ?~(counts acc (~(put by acc) i.subs u.counts)))
    =/  jon=json  (listing-json tree-path ball ball-wave now conversions own-url blot-urls dir-weir necks builds dir-builds)
    ;<  ~  bind:m  (send-json eyre-id 200 jon)
    (pure:m ~)
  ::  File view — ball is the parent directory
  ?~  tree-path
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'Not found')])
    (pure:m ~)
  =/  name=@ta  (rear tree-path)
  ::  ?case=N reads a PAST version of this grub. Without it, the parent
  ::  ball's current listing. +peek-at has carried a case all along; the
  ::  file view simply never asked for one, so history was listable and
  ::  not readable.
  =/  case-arg=(unit @ud)
    =/  c  (get-key:kv:html-utils 'case' args)
    ?~(c ~ (ud-arg u.c))
  ;<  past=(unit sang:tarball)  bind:m
    =/  m  (fiber:fiber:nexus ,(unit sang:tarball))
    ^-  form:m
    ?~  case-arg  (pure:m ~)
    ;<  rd=road:tarball  bind:m
      (ancestor-road:io [/explorer %main] [%& [(snip `path`tree-path) name]])
    ;<  v=view:nexus  bind:m  (peek-at:io rd ~ [%ud u.case-arg])
    ?.  ?=([%file *] v)  (pure:m ~)
    (pure:m `sang.v)
  =/  content-data=(unit [=sang:tarball gain=? bang=(unit tang)])
    ?^  past  `[u.past %.n ~]
    ?~  fil.ball  ~
    (find-grub name u.fil.ball)
  ?~  content-data
    ;<  ~  bind:m  (send-missing eyre-id tree-path args)
    (pure:m ~)
  =/  str  |=(t=tape `json`s+(crip t))
  =/  info-param=(unit @t)  (get-key:kv:html-utils 'info' args)
  =/  raw-param=(unit @t)  (get-key:kv:html-utils 'raw' args)
  =/  view-param=(unit @t)  (get-key:kv:html-utils 'view' args)
  =/  pretty-param=(unit @t)  (get-key:kv:html-utils 'pretty' args)
  ::  the static file shell (view.html + view.js): it asks ?info=1 for
  ::  what it is and ?raw=1 for the bytes. Asked for by name with
  ::  ?view=1; ?raw ?info ?pretty bypass it. A browser arriving here
  ::  with no view asked for gets the data, because the ball is data --
  ::  the pages that show it live at /grubbery/explorer and
  ::  /grubbery/nautilus.
  ?:  ?&  ?=(~ raw-param)  ?=(~ info-param)  ?=(~ pretty-param)
          ?=(^ view-param)
      ==
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id (mime-response:http-utils view-html))
    (pure:m ~)
  =/  blot-tape=tape
    (spud (snoc path.p.sang.u.content-data name.p.sang.u.content-data))
  ?:  (is-boom:tarball sang.u.content-data)
    ~&  >>  [%explorer-file-boomed (rear tree-path)]
    ::  no bytes to give: the shell hears kind=boom with the tang,
    ::  everyone else gets a plain 500
    ?~  info-param
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[500 ~] `(as-octs:mimes:html 'File is boomed')])
      (pure:m ~)
    =/  boom-tang=tang
      ?^  bang.u.content-data  u.bang.u.content-data
      ?:  ?=(%| -.q.sang.u.content-data)  tang.p.q.sang.u.content-data
      ~[leaf+"validation failed"]
    ;<  ~  bind:m
      %^  send-json  eyre-id  200
      %-  pairs:enjs:format
      :~  ['kind' s+'boom']
          ['name' s+name]
          ['blot' (str blot-tape)]
          ['boom' (str (render-tang boom-tang))]
      ==
    (pure:m ~)
  =/  =sage:tarball  (need-sage:tarball sang.u.content-data)
  ?^  pretty-param
    ::  ?pretty: render noun as text instead of binary download
    =/  bod=octs  (as-octs:mimes:html (crip (noah q.sage)))
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id (mime-response:http-utils [/text/plain bod]))
    (pure:m ~)
  ::  ?raw (and the default non-info, non-pretty byte serve): delegate to the
  ::  kernel ball-peek api (/grubbery/api/peek) so the serve-sandbox applies —
  ::  a grub that can't itself poke/make /sys/eyre gets runnable content served
  ::  inert (text/plain + nosniff) there. We only ever served the stored bytes
  ::  here, so a 307 is transparent to fetch()/img/download consumers.
  ?~  info-param
    =/  loc=@t
      %-  crip
      ;:  weld
        "/grubbery/api/peek"
        (spud `path`tree-path)
        ?~(case-arg "" (weld "?case=" (a-co:co u.case-arg)))
      ==
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[307 ~[['location' loc]]] ~])
    (pure:m ~)
  ::  the file's own directory, so its mark resolves from the namespace
  ::  governing it and not just the kernel's
  ;<  =mime  bind:m  (mime-near (snip `path`tree-path) sage)
  ::  ?info=1: the file as data. x-urb-jam is sage-to-mime's no-tube
  ::  fallback: the noun pretty-printed rides along as text, read-only.
  ::  Texty content the shell fetches itself via ?raw=1.
  =/  jammed=?  =(/application/x-urb-jam p.mime)
  =/  texty=?  &(!jammed (texty-mite p.mime))
  ::  code build status: does this file live under a /code nexus?
  =/  code-name=@ta
    =/  raw=@ta  (rear tree-path)
    =/  t=tape  (trip raw)
    =/  len=@ud  (lent t)
    ?.  &((gth len 5) =(".hoon" (slag (sub len 5) t)))
      raw
    (crip (scag (sub len 5) t))
  =/  file-road=road:tarball  [%& %& (snip `path`tree-path) code-name]
  ::  the Build tab is for files a code namespace compiles: .hoon files
  ::  inside one (owner = containment, from the namespace, no dart)
  ;<  own=(unit fold:tarball)  bind:m  (owner:cs [(snip `path`tree-path) name])
  =/  has-code=?  &(?=(^ own) !=(code-name name))
  ;<  $:  build-status=tape
          build-detail=tape
          suite=(unit (list [name=@tas ok=?]))
      ==
    bind:m
    ?.  has-code
      %-  pure:(fiber:fiber:nexus ,[tape tape (unit (list [@tas ?]))])
      ["" "" ~]
    ;<  =built:nexus
      bind:(fiber:fiber:nexus ,[tape tape (unit (list [@tas ?]))])
      (get-code-full:io file-road)
    %-  pure:(fiber:fiber:nexus ,[tape tape (unit (list [@tas ?]))])
    ?-  -.built
        %vase
      ::  the suite is an extra reading of the product, never a
      ::  replacement for it: the printed noun still ships, so the view
      ::  can offer the grid by default and the raw product on demand
      =/  printed=tape  ~(ram re (sell vase.built))
      :+  "vase"
        ?:  (lth (lent printed) 4.000)  printed
        (weld (scag 4.000 printed) "...")
      (test-suite vase.built)
        %tang
      :+  "tang"
        %-  zing
        %+  turn  (render-tang-to-wall:http-utils [160 tang.built])
        |=(t=tape (weld t "\0a"))
      ~
        %mime
      ["mime" "raw mime (no compilation)" ~]
    ==
  ;<  ~  bind:m
    %^  send-json  eyre-id  200
    %-  pairs:enjs:format
    :~  ['kind' s+'file']
        ['name' s+name]
        ['blot' (str blot-tape)]
        ['mite' (str (spud p.mime))]
        ['texty' b+texty]
        ['jammed' b+jammed]
        ['text' ?.(jammed ~ (str (noah q.sage)))]
        :-  'build'
        %-  pairs:enjs:format
        :~  ['status' (str build-status)]
            ['detail' (str build-detail)]
            ::  absent unless the product really is a test suite; the
            ::  view draws a grid when it's here and the detail when not
            :-  'tests'
            ?~  suite  ~
            :-  %a
            %+  turn  u.suite
            |=  [name=@tas ok=?]
            (pairs:enjs:format ~[['name' s+name] ['ok' b+ok]])
        ==
        ['bang' ?~(bang.u.content-data ~ (str (render-tang u.bang.u.content-data)))]
    ==
  (pure:m ~)
::  Handle POST requests (delete actions)
::
++  handle-post
  |=  [eyre-id=@ta tree-path=path dir-weir=(unit weir:nexus) root=ball:tarball req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ::  Check for multipart upload
  =/  content-type=(unit @t)
    (get-header:http 'content-type' header-list.request.req)
  ?:  ?&  ?=(^ content-type)
          =('multipart/form-data; boundary=' (end 3^30 u.content-type))
      ==
    (handle-upload eyre-id tree-path req)
  ::  Form-encoded POST
  =/  args=key-value-list:kv:html-utils  (parse-body:kv:html-utils body.request.req)
  =/  action=(unit @t)  (get-key:kv:html-utils 'action' args)
  =/  redirect-url=tape
    ?~(tree-path "/grubbery/ball" "/grubbery/ball{(trip (spat tree-path))}")
  ?~  action
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing action')])
    (pure:m ~)
  ?+    u.action
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Unknown action')])
      (pure:m ~)
  ::
      ::  keep-version: promote the CURRENT version to %firm with any
      ::  labels the caller sent, in one write. The dart has no case:
      ::  %firm always means "the one live now".
      ::
      %'keep-version'
    ;<  ~  bind:m
      %:  checkpoint:io
        (act-road tree-path =(`'dir' (get-key:kv:html-utils 'kind' args)))
        (tag-set (fall (get-key:kv:html-utils 'tags' args) ''))
      ==
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      ::  tag-version: set the labels on a version. The caller hands the
      ::  full desired set, so this both adds and removes. No ?case= means
      ::  the current one.
      ::
      %'tag-version'
    =/  cas=(unit @ud)
      =/  k  (get-key:kv:html-utils 'case' args)
      ?~(k ~ (ud-arg u.k))
    =/  tags=(set @t)  (tag-set (fall (get-key:kv:html-utils 'tags' args) ''))
    ;<  ~  bind:m
      %:  tag:io
        (act-road tree-path =(`'dir' (get-key:kv:html-utils 'kind' args)))
        ?~(cas ~ `[%ud u.cas])
        tags
      ==
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      ::  set-gain: the RETENTION POLICY of this path. gain on, every
      ::  write is %firm and the history accumulates; off, each write
      ::  deletes the version it replaces. Recursive on a directory.
      ::
      %'set-gain'
    =/  flag=?  =(`'1' (get-key:kv:html-utils 'flag' args))
    ;<  ~  bind:m  (gain:io (act-road tree-path =(`'dir' (get-key:kv:html-utils 'kind' args))) flag)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      ::  drop-version: delete ONE version of this path. %lose deletes the
      ::  entry and releases its object together -- the pair that must
      ::  always move as one. ?case= names the version; a directory drops
      ::  its fold entry, a file its own.
      ::
      %'drop-version'
    =/  cas=(unit @ud)
      =/  k  (get-key:kv:html-utils 'case' args)
      ?~(k ~ (ud-arg u.k))
    ?~  cas
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'no version')])
      (pure:m ~)
    =/  =road:tarball
      (act-road tree-path =(`'dir' (get-key:kv:html-utils 'kind' args)))
    ;<  ~  bind:m  (lose:io road [%numb `u.cas `u.cas])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'delete-grub'
    =/  filename=@t  (fall (get-key:kv:html-utils 'filename' args) '')
    ::  cull road: an absolute road to the file
    ;<  ~  bind:m  (cull:io [%& %& tree-path filename])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      ::  write-text: the file view's save. POSTed to the FILE url, so
      ::  tree-path here is the file's own path. The edited text goes in
      ::  as mime and the runtime tubes it through the grub's existing
      ::  blot — the marc's mime grab IS the validation. Mirrors forge's
      ::  do-src: %hoon takes text directly, %mime stays mime (keeping
      ::  its mite), everything else rides over-as-soft so a failed
      ::  parse comes back as a tang for the editor, not a crash.
      ::
      %'write-text'
    ?~  tree-path
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'no file')])
      (pure:m ~)
    =/  fdir=path  (snip `path`tree-path)
    =/  fnam=@ta  (rear tree-path)
    =/  content=@t  (fall (get-key:kv:html-utils 'content' args) '')
    ;<  cur=view:nexus  bind:m  (peek:io [%& %& fdir fnam] ~)
    ?.  ?=([%file *] cur)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[404 ~] `(as-octs:mimes:html 'not a file')])
      (pure:m ~)
    =/  ok=octs  (as-octs:mimes:html 'saved')
    ?:  =([/ %hoon] p.sang.cur)
      ;<  ~  bind:m  (over:io [%& %& fdir fnam] [[/ %hoon] content])
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[200 ~] `ok])
      (pure:m ~)
    ?:  =([/ %mime] p.sang.cur)
      =/  cur-mime=mime  !<(mime (need-vase:tarball sang.cur))
      =/  new-mite=mite
        =/  mt=(unit @t)  (get-key:kv:html-utils 'mite' args)
        ?~  mt  p.cur-mime
        ?:  =('' u.mt)  ~
        (parse-mite u.mt p.cur-mime)
      ;<  ~  bind:m
        (over:io [%& %& fdir fnam] [[/ %mime] `mime`[new-mite (as-octs:mimes:html content)]])
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[200 ~] `ok])
      (pure:m ~)
    ::  the mime the mark's grab sees carries the mite the editor sent,
    ::  else the one the grub serves as: a mark may read the mite
    ::  (an svg is not any xml), so it is not flattened to text/plain
    ;<  cur-mime=mime  bind:m  (mime-near fdir (need-sage:tarball sang.cur))
    =/  =mite
      =/  mt=(unit @t)  (get-key:kv:html-utils 'mite' args)
      ?~  mt  p.cur-mime
      (parse-mite u.mt p.cur-mime)
    ;<  err=(unit tang)  bind:m
      %^    over-as-soft:io
          [%& %& fdir fnam]
        [[/ %mime] `mime`[mite (as-octs:mimes:html content)]]
      p.sang.cur
    ?~  err
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[200 ~] `ok])
      (pure:m ~)
    =/  msg=tape
      (of-wall:format (render-tang-to-wall:http-utils 80 u.err))
    ;<  ~  bind:m
      (send-simple:http-res:io eyre-id [[422 ~] `(as-octs:mimes:html (crip msg))])
    (pure:m ~)
  ::
      %'delete-folder'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    =/  folder-path=path  (snoc tree-path foldername)
    ;<  ~  bind:m  (cull:io [%& %| folder-path])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'create-folder'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    ?:  =('' foldername)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing foldername')])
      (pure:m ~)
    =/  resolved=(each path @t)  (resolve-rel-path tree-path foldername)
    ?:  ?=(%| -.resolved)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html p.resolved)])
      (pure:m ~)
    =/  folder-path=path  p.resolved
    ?:  =(folder-path tree-path)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Nothing to create')])
      (pure:m ~)
    =/  new-ball=ball:tarball  [`[~ ~ %.n ~ ~] ~]
    ;<  ~  bind:m  (make:io [%& %| folder-path] &+(ball-to-bole:tarball new-ball))
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'create-nexus'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    ?:  =('' foldername)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing foldername')])
      (pure:m ~)
    =/  neck-str=@t  (fall (get-key:kv:html-utils 'neck' args) '')
    =/  dir-neck=(unit neck:tarball)
      ?:  =('' neck-str)  ~
      =/  pax=path  (stab neck-str)
      ?~  pax  ~
      `[(snip `(list @ta)`pax) (rear pax)]
    =/  resolved=(each path @t)  (resolve-rel-path tree-path foldername)
    ?:  ?=(%| -.resolved)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html p.resolved)])
      (pure:m ~)
    =/  folder-path=path  p.resolved
    ?:  =(folder-path tree-path)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Nothing to create')])
      (pure:m ~)
    =/  new-ball=ball:tarball  [`[dir-neck ~ %.n ~ ~] ~]
    ;<  ~  bind:m  (make:io [%& %| folder-path] &+(ball-to-bole:tarball new-ball))
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'create-file'
    =/  filename=@t  (fall (get-key:kv:html-utils 'filename' args) '')
    ?:  =('' filename)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing filename')])
      (pure:m ~)
    ::  $ spells the empty name in a path; it is not a name a grub may have
    ?:  =('$' filename)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html '$ is not a name')])
      (pure:m ~)
    =/  blot-str=@t  (fall (get-key:kv:html-utils 'blot' args) '')
    =/  blt=(unit blot:tarball)
      ?.  =('' blot-str)
        =/  pax=path  (stab blot-str)
        ?~  pax  ~
        `[(snip `(list @ta)`pax) (rear pax)]
      =/  ext=(unit @ta)  (parse-extension:tarball filename)
      ?~  ext  ~
      `[/ u.ext]
    ?~  blt
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Filename needs an extension or a mark path')])
      (pure:m ~)
    =/  =blot:tarball  u.blt
    ;<  marc=(unit marc:tarball)  bind:m  (get-marc:io [%& %| /code] blot)
    ?~  marc
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'No mark found for that extension')])
      (pure:m ~)
    =/  content=(each vase tang)  (mule |.(bunt.u.marc))
    ?.  ?=(%& -.content)
      %-  (slog p.content)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Mark bunt crashed')])
      (pure:m ~)
    =/  =bask:tarball  [blot q.p.content]
    ;<  ~  bind:m  (make:io [%& %& tree-path filename] |+[bask ~])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'create-symlink'
    =/  linkname=@t  (fall (get-key:kv:html-utils 'linkname' args) '')
    ?:  =('' linkname)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing linkname')])
      (pure:m ~)
    =/  target=@t  (fall (get-key:kv:html-utils 'target' args) '')
    ?:  =('' target)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing target')])
      (pure:m ~)
    =/  sym=(unit symlink:tarball)  (parse-symlink:tarball target)
    ?~  sym
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Invalid symlink target')])
      (pure:m ~)
    ;<  ~  bind:m  (make:io [%& %& tree-path linkname] |+[[[/ %symlink] u.sym] ~])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'add-weir-road'
    ::  load-bearing weirs: a weir on /apps (or on the shell itself) locks
    ::  the very tools that manage weirs — including THIS request fiber,
    ::  which then dies un-self-cleaned and replays its sand on every
    ::  restart (learned the hard way). Flatly refuse.
    ?:  |(=(/apps tree-path) =(/apps/shell tree-path))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'this weir is load-bearing: restricting it would make grubbery painfully difficult to interface with from the outside')])
      (pure:m ~)
    =/  category=@t  (fall (get-key:kv:html-utils 'category' args) '')
    =/  road-path=@t  (fall (get-key:kv:html-utils 'road-path' args) '')
    ?:  |(=('' category) =('' road-path))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing fields')])
      (pure:m ~)
    =/  new-road=road:tarball  (parse-road-input road-path)
    =/  cur=weir:nexus  (fall dir-weir [~ ~ ~])
    =/  new=weir:nexus
      ?+  category  cur
        %'write'  cur(make (~(put in make.cur) new-road))
        %'poke'   cur(poke (~(put in poke.cur) new-road))
        %'read'   cur(peek (~(put in peek.cur) new-road))
      ==
    ;<  ~  bind:m  (sand:io [%& %| tree-path] `new)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      ::  make-weir: create an EMPTY weir — a filter with no holes, i.e.
      ::  fully closed until roads are added (absent weir = unrestricted)
      ::
      %'make-weir'
    ::  load-bearing weirs: a weir on /apps (or on the shell itself) locks
    ::  the very tools that manage weirs — including THIS request fiber,
    ::  which then dies un-self-cleaned and replays its sand on every
    ::  restart (learned the hard way). Flatly refuse.
    ?:  |(=(/apps tree-path) =(/apps/shell tree-path))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'this weir is load-bearing: restricting it would make grubbery painfully difficult to interface with from the outside')])
      (pure:m ~)
    =/  new=weir:nexus  [~ ~ ~]
    ;<  ~  bind:m  (sand:io [%& %| tree-path] `new)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'del-weir-road'
    ::  load-bearing weirs: a weir on /apps (or on the shell itself) locks
    ::  the very tools that manage weirs — including THIS request fiber,
    ::  which then dies un-self-cleaned and replays its sand on every
    ::  restart (learned the hard way). Flatly refuse.
    ?:  |(=(/apps tree-path) =(/apps/shell tree-path))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'this weir is load-bearing: restricting it would make grubbery painfully difficult to interface with from the outside')])
      (pure:m ~)
    =/  category=@t  (fall (get-key:kv:html-utils 'category' args) '')
    =/  road-path=@t  (fall (get-key:kv:html-utils 'road-path' args) '')
    ?:  =('' category)
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing category')])
      (pure:m ~)
    =/  del-road=road:tarball  (parse-road-input road-path)
    =/  cur=weir:nexus  (fall dir-weir [~ ~ ~])
    =/  new=weir:nexus
      ?+  category  cur
        %'write'  cur(make (~(del in make.cur) del-road))
        %'poke'   cur(poke (~(del in poke.cur) del-road))
        %'read'   cur(peek (~(del in peek.cur) del-road))
      ==
    ;<  ~  bind:m  (sand:io [%& %| tree-path] `new)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'clear-weir'
    ::  load-bearing weirs: a weir on /apps (or on the shell itself) locks
    ::  the very tools that manage weirs — including THIS request fiber,
    ::  which then dies un-self-cleaned and replays its sand on every
    ::  restart (learned the hard way). Flatly refuse.
    ?:  |(=(/apps tree-path) =(/apps/shell tree-path))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[403 ~] `(as-octs:mimes:html 'this weir is load-bearing: restricting it would make grubbery painfully difficult to interface with from the outside')])
      (pure:m ~)
    ;<  ~  bind:m  (sand:io [%& %| tree-path] ~)
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'reload-nexus'
    ;<  ~  bind:m  (reload:io [%& %| tree-path])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'rename-grub'
    =/  filename=@t  (fall (get-key:kv:html-utils 'filename' args) '')
    =/  newname=@t  (fall (get-key:kv:html-utils 'newname' args) '')
    ?:  |(=('' filename) =('' newname))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing filename or newname')])
      (pure:m ~)
    ;<  ~  bind:m  (move-grub:io [%& %& tree-path filename] [%& %& tree-path newname])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'rename-folder'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    =/  newname=@t  (fall (get-key:kv:html-utils 'newname' args) '')
    ?:  |(=('' foldername) =('' newname))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing foldername or newname')])
      (pure:m ~)
    ;<  ~  bind:m  (move-fold:io [%& %| (snoc tree-path foldername)] [%& %| (snoc tree-path newname)])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'move-grub'
    =/  filename=@t  (fall (get-key:kv:html-utils 'filename' args) '')
    =/  dest=@t  (fall (get-key:kv:html-utils 'dest' args) '')
    ?:  |(=('' filename) =('' dest))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing filename or dest')])
      (pure:m ~)
    =/  dest-path=path  (stab dest)
    ?~  dest-path
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Invalid dest path')])
      (pure:m ~)
    =/  dst-dir=path  (snip `path`dest-path)
    =/  dst-name=@ta  (rear dest-path)
    ;<  ~  bind:m  (move-grub:io [%& %& tree-path filename] [%& %& dst-dir dst-name])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'move-folder'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    =/  dest=@t  (fall (get-key:kv:html-utils 'dest' args) '')
    ?:  |(=('' foldername) =('' dest))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing foldername or dest')])
      (pure:m ~)
    =/  dest-path=path  (stab dest)
    ;<  ~  bind:m  (move-fold:io [%& %| (snoc tree-path foldername)] [%& %| dest-path])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'copy-grub'
    =/  filename=@t  (fall (get-key:kv:html-utils 'filename' args) '')
    =/  dest=@t  (fall (get-key:kv:html-utils 'dest' args) '')
    ?:  |(=('' filename) =('' dest))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing filename or dest')])
      (pure:m ~)
    =/  dest-path=path  (stab dest)
    ?~  dest-path
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Invalid dest path')])
      (pure:m ~)
    =/  dst-dir=path  (snip `path`dest-path)
    =/  dst-name=@ta  (rear dest-path)
    ;<  ~  bind:m  (copy-grub:io [%& %& tree-path filename] [%& %& dst-dir dst-name])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ::
      %'copy-folder'
    =/  foldername=@t  (fall (get-key:kv:html-utils 'foldername' args) '')
    =/  dest=@t  (fall (get-key:kv:html-utils 'dest' args) '')
    ?:  |(=('' foldername) =('' dest))
      ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Missing foldername or dest')])
      (pure:m ~)
    =/  dest-path=path  (stab dest)
    ;<  ~  bind:m  (copy-fold:io [%& %| (snoc tree-path foldername)] [%& %| dest-path])
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
    (pure:m ~)
  ==
::  Handle multipart file upload
::
++  handle-upload
  |=  [eyre-id=@ta tree-path=path req=inbound-request:eyre]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  =/  parts=(unit (list [@t part:multipart]))
    (de-request:multipart header-list.request.req body.request.req)
  ?~  parts
    ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[400 ~] `(as-octs:mimes:html 'Invalid multipart data')])
    (pure:m ~)
  ::  Build mime→mark tubes for uploaded file extensions
  ;<  now=@da  bind:m  get-time:io
  =/  exts=(set @ta)
    %-  ~(gas in *(set @ta))
    %+  murn  u.parts
    |=  [field-name=@t =part:multipart]
    ?.  =('file' field-name)  ~
    ?~  file.part  ~
    (parse-extension:tarball u.file.part)
  ;<  conversions=(map bars:tarball tube:clay)  bind:m
    =/  m  (fiber:fiber:nexus ,(map bars:tarball tube:clay))
    =/  ext-list=(list @ta)  ~(tap in exts)
    =|  convs=(map bars:tarball tube:clay)
    |-  ^-  form:m
    ?~  ext-list  (pure:m convs)
    =/  =bars:tarball  [[/ %mime] [/ i.ext-list]]
    ;<  tube=(unit tube:clay)  bind:m
      (get-tube:io [%& %| /code] bars)
    =?  convs  ?=(^ tube)
      (~(put by convs) bars u.tube)
    $(ext-list t.ext-list)
  ::  Build ball from multipart using from-parts
  =/  new=ball:tarball
    (from-parts:tarball *ball:tarball ~ u.parts now conversions)
  ::  Make each top-level entry: files then directories
  =/  files=(list [@ta [=sang:tarball gain=? bang=(unit tang)]])
    ?~  fil.new  ~
    ~(tap by contents.u.fil.new)
  |-
  ?^  files
    =/  [name=@ta =sang:tarball gain=? bang=(unit tang)]  i.files
    ;<  ~  bind:m
      (make:io [%& %& tree-path name] |+[[p.sang (sang-noun:tarball sang)] ~])
    $(files t.files)
  =/  dirs=(list [@ta ball:tarball])  ~(tap by dir.new)
  |-
  ?^  dirs
    =/  [name=@ta sub=ball:tarball]  i.dirs
    ;<  ~  bind:m
      (make:io [%& %| (snoc tree-path name)] &+(ball-to-bole:tarball sub))
    $(dirs t.dirs)
  =/  redirect-url=tape
    ?~(tree-path "/grubbery/ball" "/grubbery/ball{(trip (spat tree-path))}")
  ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[303 ~[['location' (crip redirect-url)]]] ~])
  (pure:m ~)
::  Serve a directory as a tarball download
::
++  serve-tarball
  |=  [eyre-id=@ta tree-path=path b=ball:tarball]
  =/  m  (fiber:fiber:nexus ,~)
  ^-  form:m
  ;<  now=@da  bind:m  get-time:io
  ;<  conversions=(map bars:tarball tube:clay)  bind:m
    (conversions-near tree-path (collect-blots:io b))
  =/  tar=tarball:tarball
    (~(make-tarball gen:tarball [now conversions]) tree-path b)
  =/  tar-data=octs  (encode-tarball:tarball tar)
  =/  dir-name=tape
    ?~(tree-path "root" (trip (rear tree-path)))
  =/  headers=header-list:http
    :~  ['content-type' 'application/x-tar']
        ['content-disposition' (crip "attachment; filename=\"{dir-name}.tar\"")]
    ==
  ;<  ~  bind:m  (send-simple:http-res:io eyre-id [[200 headers] `tar-data])
  (pure:m ~)
::  Find a grub by exact name in a lump
::
++  find-grub
  |=  [seg=@ta =lump:tarball]
  ^-  (unit [=sang:tarball gain=? bang=(unit tang)])
  (~(get by contents.lump) seg)
++  road-to-form
  |=  =road:tarball
  ^-  tape
  ?-    -.road
      %&  (render-lane p.road)
      %|
    =/  prefix=tape  (zing (reap p.p.road "../"))
    =/  lane=tape  (render-lane q.p.road)
    =/  trimmed=tape  ?:(&(?=(^ lane) =(i.lane '/')) t.lane lane)
    "{prefix}{trimmed}"
  ==
::
++  render-lane
  |=  =lane:tarball
  ^-  tape
  ?-    -.lane
      %&
    ?~  path.p.lane
      "/{(trip name.p.lane)}"
    "{(trip (spat path.p.lane))}/{(trip name.p.lane)}"
      %|
    ?~(p.lane "/" "{(trip (spat p.lane))}/")
  ==
::
::  +tree-json: a whole subtree as nested JSON, names only —
::  {"dirs": {name: <subtree>}, "files": [name]}. Pure: walks the ball a
::  deep peek already returned, no further peeks. Nothing about a file but
::  its name (no blot/mime/size) — that's the listing's job, per directory.
::
++  tree-json
  |=  b=ball:tarball
  ^-  json
  ::  files carry their blot (the stored rail's path); dir nodes carry a weir
  ::  presence bool and their neck (the nexus source rail's path, ~ if none).
  ::  all read straight from this deep peek — no extra peeks — so the sidebar
  ::  can label a row without a per-directory round trip.
  =/  conts=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    ?~(fil.b ~ contents.u.fil.b)
  =/  files=(list json)
    %+  turn  (sort ~(tap by conts) |=([[a=@ta *] [c=@ta *]] (aor a c)))
    |=  [name=@ta =sang:tarball *]
    ^-  json
    =/  blot=path
      ?:  (is-boom:tarball sang)  (rail-to-path:tarball p.sang)
      (rail-to-path:tarball p:(need-sage:tarball sang))
    (pairs:enjs:format ~[name+s+name blot+s+(crip (spud blot))])
  =/  dirs=(map @t json)
    %-  ~(run by dir.b)
    |=  kid=ball:tarball
    ^-  json
    =/  has-weir=?  ?~(fil.kid %.n ?=(^ weir.u.fil.kid))
    =/  neck=json
      ?~  fil.kid  ~
      ?~  neck.u.fil.kid  ~
      s+(crip (spud (rail-to-path:tarball u.neck.u.fil.kid)))
    =/  sub=json  (tree-json kid)
    ?>  ?=([%o *] sub)
    o+(~(gas by p.sub) ~[weir+b+has-weir neck+neck])
  %-  pairs:enjs:format
  :~  ['dirs' o+dirs]
      ['files' a+files]
  ==
::
::  +listing-json: the dir listing as data — everything the browse app shows,
::  one child object per subdir and grub. Pure given its inputs (the mime
::  conversions ride the prefetched tube map, via gen:tarball).
::
++  built-status
  ::  the build kind (%vase/%tang/%mime) of a .hoon source file inside a
  ::  code namespace, or ~ when it is not a code-governed .hoon. The one-bit
  ::  summary the listing shows; the file view (?info) carries the detail.
  ::
  ::  (+test-suite below reads a build product as test results, for the
  ::  grid the file view draws instead of a wall of printed noun.)
  |=  [dir=path name=@ta]
  =/  m  (fiber:fiber:nexus ,(unit @tas))
  ^-  form:m
  =/  t=tape  (trip name)
  =/  len=@ud  (lent t)
  ?.  &((gth len 5) =(".hoon" (slag (sub len 5) t)))
    (pure:m ~)
  ;<  own=(unit fold:tarball)  bind:m  (owner:cs [dir name])
  ?~  own  (pure:m ~)
  ;<  =built:nexus  bind:m  (get-code-full:io [%& %& dir (crip (scag (sub len 5) t))])
  (pure:m `-.built)
::  +test-suite: a build product read as test results, or ~ when it isn't
::  any. Two gates, and neither is a guess about where the file lives:
::
::    the +mule'd !< nests against the real type, faces and all, so a
::    noun that merely looks like a list of pairs does not pass; and
::    every name must carry the test- prefix that +run-tests:test uses
::    to discover arms, so a genuine (list [name=@tas ok=?]) built for
::    some other purpose (feature flags, say) is not mistaken for a
::    suite. An empty list is not a suite either.
::
::  Path plays no part: a fixture or a helper core under lib/tests/ has
::  nothing to render, and a suite kept elsewhere still renders.
::
++  test-suite
  |=  v=vase
  ^-  (unit (list [name=@tas ok=?]))
  =/  got=(each (list [name=@tas ok=?]) tang)
    (mule |.(!<((list [name=@tas ok=?]) v)))
  ?:  ?=(%| -.got)  ~
  ?:  =(~ p.got)  ~
  ?.  (levy p.got |=([name=@tas ok=?] =('test-' (end 3^5 name))))  ~
  `p.got
::  +built-counts: the artifacts under a directory inside a code namespace,
::  counted: how many compiled (%vase) and how many failed (%tang). One
::  %code dart on the directory answers the whole subtree. ~ when the dir
::  is not code-governed, or holds no artifact yet (nothing built there is
::  nothing to say). Conversions (%mime) are neither.
++  built-counts
  |=  dir=path
  =/  m  (fiber:fiber:nexus ,(unit [ok=@ud fail=@ud]))
  ^-  form:m
  ;<  own=(unit fold:tarball)  bind:m  (owner:cs [dir %$])
  ?~  own  (pure:m ~)
  ::  under a deadline: a reply that never comes (a dart the kernel dropped
  ::  or crashed on) must not hang the listing, and with it every page that
  ::  waits on the explorer behind the browser's connection cap
  ;<  timed=(unit (unit (axal (map @ta built:nexus))))  bind:m
    %^  (with-timeout:io ,(unit (axal (map @ta built:nexus))))  /code-tree  ~s3
    (code-tree-soft dir)
  ?~  timed  (pure:m ~)
  =/  tree=(unit (axal (map @ta built:nexus)))  u.timed
  ?~  tree  (pure:m ~)
  =/  counts=[ok=@ud fail=@ud]
    =|  acc=[ok=@ud fail=@ud]
    =/  nodes=(list (map @ta built:nexus))  (count-nodes u.tree)
    |-  ^-  [ok=@ud fail=@ud]
    ?~  nodes  acc
    =.  acc
      %+  roll  ~(val by i.nodes)
      |=  [b=built:nexus a=_acc]
      ?-  -.b
        %vase  a(ok +(ok.a))
        %tang  a(fail +(fail.a))
        %mime  a
      ==
    $(nodes t.nodes)
  ?:  =(0 (add ok.counts fail.counts))  (pure:m ~)
  (pure:m `counts)
::  +code-tree-soft: the %code dart on a directory, answered ~ when the
::  kernel says no (no code nexus there) or a weir vetoes it, instead of
::  waiting on a reply that never comes (the io's get-code-tree skips a
::  %| answer).
++  code-tree-soft
  |=  dir=path
  =/  m  (fiber:fiber:nexus ,(unit (axal (map @ta built:nexus))))
  ^-  form:m
  ;<  =wire  bind:m  (nonce:io /code-tree)
  ;<  ~  bind:m  (tell:io wire [%& %| dir] %code ~)
  |=  input:fiber:nexus
  :+  ~  q.state
  ?+  in  [%skip ~]
      ~  [%wait ~]
      [~ %veto *]  [%done ~]
      [~ %code * *]
    ?.  =(wire wire.u.in)  [%skip ~]
    ?.  ?=(%& -.res.u.in)  [%done ~]
    [%done `p.res.u.in]
  ==
::  +count-nodes: every node's artifact map in an axal, flattened.
++  count-nodes
  |=  tree=(axal (map @ta built:nexus))
  ^-  (list (map @ta built:nexus))
  =/  todo=(list (axal (map @ta built:nexus)))  ~[tree]
  =|  out=(list (map @ta built:nexus))
  |-  ^-  (list (map @ta built:nexus))
  ?~  todo  out
  =/  t=(axal (map @ta built:nexus))  i.todo
  =/  kids=(list (axal (map @ta built:nexus)))  ~(val by dir.t)
  %=  $
    todo  (weld kids t.todo)
    out   ?~(fil.t out [u.fil.t out])
  ==
::
::  Mark resolution for the files being listed.
::
::  A sage is a mark identity and a value; it carries no record of where
::  it came from, so +sage-to-mime:io resolves against root /code -- the
::  right default for a caller with nothing better to go on. The explorer
::  HAS something better: it knows the path it is rendering. Resolving
::  from there is what the kernel does for a grub's own mark (+find-code-ns),
::  and without it a desk's grub shows as a jam of its vase -- type graph
::  and all, which is why an empty drafts map reads as megabytes.
::
++  tube-near
  |=  [pax=path =bars:tarball]
  =/  m  (fiber:fiber:nexus ,(unit tube:clay))
  ^-  form:m
  =/  cands=(list fold:tarball)  (code-candidates:tarball pax)
  |-  ^-  form:m
  ?~  cands  (pure:m ~)
  ;<  tube=(unit tube:clay)  bind:m  (get-tube:io [%& %| i.cands] bars)
  ?^  tube  (pure:m tube)
  $(cands t.cands)
::  +mime-near: a file's mime, its mark resolved from `pax`. Same
::  jam fallback as +sage-to-mime:io when there is no tube or it fails.
::
++  mime-near
  |=  [pax=path =sage:tarball]
  =/  m  (fiber:fiber:nexus ,mime)
  ^-  form:m
  =/  jammed=mime  [/application/x-urb-jam (as-octs:mimes:html (jam q.sage))]
  ?:  =([/ %mime] p.sage)  (pure:m !<(mime q.sage))
  ;<  tube=(unit tube:clay)  bind:m  (tube-near pax [p.sage [/ %mime]])
  ?~  tube  (pure:m jammed)
  =/  res=(each vase tang)  (mule |.((u.tube q.sage)))
  ?:  ?=(%| -.res)  (pure:m jammed)
  =/  out=(each mime tang)  (mule |.(!<(mime p.res)))
  ?:  ?=(%| -.out)  (pure:m jammed)
  (pure:m p.out)
::  +conversions-near: the blot->mime tubes for `blots`, resolved from
::  `pax`, in the shape +make-tarball and the listing want
::
++  conversions-near
  |=  [pax=path blots=(set blot:tarball)]
  =/  m  (fiber:fiber:nexus ,(map bars:tarball tube:clay))
  ^-  form:m
  =/  blot-list=(list blot:tarball)  ~(tap in blots)
  =/  conversions=(map bars:tarball tube:clay)  ~
  |-  ^-  form:m
  ?~  blot-list  (pure:m conversions)
  =/  =bars:tarball  [i.blot-list [/ %mime]]
  ;<  tube=(unit tube:clay)  bind:m  (tube-near pax bars)
  =?  conversions  ?=(^ tube)  (~(put by conversions) bars u.tube)
  $(blot-list t.blot-list)
++  listing-json
  |=  $:  pax=path
          b=ball:tarball
          b-wave=wave:nexus
          now=@da
          conversions=(map bars:tarball tube:clay)
          neck-url=(unit tape)
          blot-urls=(map rail:tarball (unit tape))
          dir-weir=(unit weir:nexus)
          necks=(map @ta kid-info)
          builds=(map @ta @tas)
          dir-builds=(map @ta [ok=@ud fail=@ud])
      ==
  ^-  json
  =/  str  |=(t=tape `json`s+(crip t))
  =/  weir-to-json
    |=  w=(unit weir:nexus)
    ^-  json
    ?~  w  ~
    =/  cat
      |=  roads=(set road:tarball)
      ^-  json
      a+(turn ~(tap in roads) |=(r=road:tarball `json`s+(crip (road-to-form r))))
    (pairs:enjs:format ~[['write' (cat make.u.w)] ['poke' (cat poke.u.w)] ['read' (cat peek.u.w)]])
  =/  neck-display=tape
    ?~  fil.b  "-"
    ?~  neck.u.fil.b  "-"
    (trip (spat (rail-to-path:tarball u.neck.u.fil.b)))
  =/  file-contents=(map @ta [=sang:tarball gain=? bang=(unit tang)])
    ?~  fil.b  ~
    contents.u.fil.b
  =/  mtime
    |=  name=@ta
    ^-  json
    ?~  fil.b-wave  ~
    =/  cas=(unit cass:clay)  (~(get by file.u.fil.b-wave) name)
    ?~  cas  ~
    (str (en:datetime-local:iso-8601 da.u.cas))
  =/  dirs=(list json)
    %+  turn
      (sort ~(tap by dir.b) |=([[a=@ta *] [b=@ta *]] (aor a b)))
    |=  [name=@ta kid=ball:tarball]
    ^-  json
    ::  a directory's weir lives in ITS PARENT's ject, so read it from this
    ::  (parent) ball's entry for the child, not the child's own peek.
    =/  kid-weir=json  ?~(fil.kid ~ (weir-to-json weir.u.fil.kid))
    =/  kid=(unit kid-info)  (~(get by necks) name)
    =/  neck-json=json
      ?~  kid  ~
      ?~  neck.u.kid  ~
      s+(crip (spud (rail-to-path:tarball u.neck.u.kid)))
    =/  neck-url-json=json
      ?~  kid  ~
      ?~  neck-url.u.kid  ~
      (str u.neck-url.u.kid)
    =/  kid-bang=json
      ?~  kid  ~
      ?~  bang.u.kid  ~
      (str (render-tang u.bang.u.kid))
    =/  dir-mod=json
      =/  kid-wave=(unit wave:nexus)  (~(get by dir.b-wave) name)
      ?~  kid-wave  ~
      ?~  fil.u.kid-wave  ~
      (str (en:datetime-local:iso-8601 da.fold.u.fil.u.kid-wave))
    ::  the subtree's build tally, {ok, fail}, when it holds artifacts
    =/  dir-built=json
      =/  c  (~(get by dir-builds) name)
      ?~  c  ~
      (pairs:enjs:format ~[['ok' (numb:enjs:format ok.u.c)] ['fail' (numb:enjs:format fail.u.c)]])
    (pairs:enjs:format ~[['name' s+`@t`name] ['kind' s+'dir'] ['neck' neck-json] ['neck-url' neck-url-json] ['bang' kid-bang] ['weir' kid-weir] ['built' dir-built] ['modified' dir-mod]])
  =/  files=(list json)
    %+  turn
      (sort ~(tap by file-contents) |=([[a=@ta *] [b=@ta *]] (aor a b)))
    |=  [name=@ta =sang:tarball gain=? bang=(unit tang)]
    ^-  json
    ?:  (is-boom:tarball sang)
      =/  boom-tang=tang  ?~(bang ~[leaf+"validation failed"] u.bang)
      %-  pairs:enjs:format
      :~  ['name' s+`@t`name]
          ['kind' s+'boom']
          ['blot' (str (spud (rail-to-path:tarball p.sang)))]
          ['boom' (str (render-tang boom-tang))]
          ['modified' (mtime name)]
      ==
    =/  sag=sage:tarball  (need-sage:tarball sang)
    =/  blot-json=json  (str (spud (rail-to-path:tarball p.sag)))
    =/  mark-url=json
      =/  u=(unit (unit tape))  (~(get by blot-urls) p.sag)
      ?~  u  ~
      ?~  u.u  ~
      (str u.u.u)
    ?:  =(%symlink name.p.sag)
      =/  sym  !<(symlink:tarball q.sag)
      %-  pairs:enjs:format
      :~  ['name' s+`@t`name]
          ['kind' s+'symlink']
          ['blot' blot-json]
          ['blot-url' mark-url]
          ['target' (str (trip (encode-symlink:tarball sym)))]
          ['resolved' (str (trip (spat (resolve-symlink:tarball sym pax))))]
          ['modified' (mtime name)]
      ==
    =/  =mime
      ?:  =(%mime name.p.sag)
        !<(mime q.sag)
      (~(sage-to-mime gen:tarball [now conversions]) sag)
    =/  mime-raw=tape  (trip (spat p.mime))
    =/  ext=(unit @ta)  (parse-extension:tarball name)
    =/  rail-ext=@ta
      %-  crip  %-  zing
      %+  join  "_"
      (turn (rail-to-path:tarball p.sag) trip)
    %-  pairs:enjs:format
    :~  ['name' s+`@t`name]
        ['kind' s+'file']
        ['blot' blot-json]
        ['blot-url' mark-url]
        ['mismatch' b+?~(ext %.y !=(u.ext rail-ext))]
        ['mime' (str ?~(mime-raw "" (tail mime-raw)))]
        ['size' (numb:enjs:format p.q.mime)]
        ['binary' b+=(p.mime /application/x-urb-jam)]
        ['bang' ?~(bang ~ (str (render-tang u.bang)))]
        ['built' =/(g (~(get by builds) name) ?~(g ~ s+u.g))]
        ['modified' (mtime name)]
    ==
  =/  weir-json=json  (weir-to-json dir-weir)
  =/  nexus-bang=json
    ?~  fil.b  ~
    ?~  bang.u.fil.b  ~
    (str (render-tang u.bang.u.fil.b))
  %-  pairs:enjs:format
  :~  ['path' (str ?~(pax "/" (trip (spat pax))))]
      ['root' b+?=(~ pax)]
      :-  'nexus'
      %-  pairs:enjs:format
      :~  ['display' (str neck-display)]
          ['url' ?~(neck-url ~ (str u.neck-url))]
      ==
      ['weir' weir-json]
      ['bang' nexus-bang]
      ['children' a+(weld dirs files)]
  ==
::
++  render-tang
  |=  =tang
  ^-  tape
  %-  zing
  %+  turn  (flop tang)
  |=(=tank (weld ~(ram re tank) "\0a"))
--
