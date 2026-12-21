# Panes as frames

A design note, not a plan. Nothing here is built.

## What a pane is now

A rule names a script on this ship and a view inside it:

    {view: 'repo', script: './panes/repo.js'}

`+viewerFor` (browse.js) loads that script, looks up `held[view]`, and calls
`v.mount(root, opts)`. The pane renders into a div in the host's own page.
Alongside the mount the rule may carry:

- `follow` — the roads this rendering depends on. The host keeps ONE SSE
  stream for every pane and tells each one when its roads move.
- `chrome` — the pane says it can draw itself without the host's chrome.
- `args` — passed through to the mount.

There is already a stock `frame` view that is an ordinary iframe, guarded to
same-ship paths. So both shapes exist; scripts are the common one.

## What is wrong with it

A pane script runs **inside the host's page**. browse.js is 6,736 lines and
it loads other people's code into itself: shared globals, shared CSS, and a
pane that throws takes the host with it.

The contract has its own error class. A script that loads but exports the
wrong name produces "that script has no 'repo' pane". A script the kernel
served inert produces a third thing. None of that exists for a URL.

Every host needs the bundle. Nautilus pulls **408KB of browse.js** into
every room load because the panes inside a room are scripts that need the
host's loader. On a phone that is most of what a room costs.

## What a frame would buy

- A pane is a page. No mount contract, no loader, no export-name errors.
- Separate JS and CSS scope. A pane cannot reach the host's globals or
  bleed styles into it by accident.
- A host does not need the pane bundle to show a pane.

## What it would not buy

**Not isolation.** Frame code runs as the user, with the user's cookie, and
can read whatever the user can read. The weir governs a grub's darts, which
is a server-side question about an app's own reach; it has nothing to say
about what a browser does. And every pane URL is same-ship by rule, so the
frame is same-origin and can reach `parent.document` anyway. This is
hygiene, not a boundary.

## The one real cost

`follow`. The host holds a single stream and pushes road changes into every
pane. A frame cannot be handed that directly, so either each frame opens
its own connection — which loses the property worth keeping — or the host
stays the stream owner and forwards over `postMessage`.

The forwarding is the smaller job than it looks: `follow` is 64 references
of host machinery serving **two** pane files, forge's `repo.js` and
`docs.js`. `tools` and `peers` do not use it.

`chrome` and the pane's label move into the same handshake, which is
honester than today's "load the script and inspect what it exported".

### Why not a stream per frame

Because the ship speaks HTTP/1.1 — locally and through nginx both — and a
browser holds about six connections to an origin. An SSE is open for as
long as the pane lives, so four frames with their own streams take four of
the six for good, and the fetches, assets and the explorer's own stream
contend for what is left. The page does not fail outright; it stalls under
load, which is the worst way to learn this.

HTTP/2 would multiplex them and make the question live again. nginx can
serve it and does not today. That still leaves the ship side: one
subscription per pane per room rather than one per host, on a ship where a
trivial peek can take 0.4s.

The cost of the host owning the stream is that a pane is no longer quite
"just a page" — opened on its own in a tab it renders once and never
updates, because nothing is feeding it. That is the property per-frame SSE
would have bought, and it is the thing to weigh if this is revisited.

## Open

- A room with four panes becomes four documents. On a phone that is real
  memory; measure before committing.
- The theme has to cross the boundary.
- Does a frame pane keep the host's keyboard handling, or does each frame
  take its own keys? gmux's answer for the phone was `seat` — one pane
  filling the window — which may make this moot where it matters.
- Nothing here needs doing at once. The stock `frame` view already works;
  a new pane can be written as a page today and the script path can stay
  until it has no users.
