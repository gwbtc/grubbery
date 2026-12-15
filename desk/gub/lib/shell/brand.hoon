::  lib/shell/brand: ship branding and favicon selection.
::
::  A ship serves the Groundwire favicon on Groundwire-branded ships and
::  the default Grubbery launcher-grid favicon everywhere else.
::
::  Resolution order:
::    1. Explicit `brand` in /apps/shell/launcher.json:
::       "groundwire" -> %groundwire, "grubbery" -> %grubbery.
::    2. Automatic detection from installed clay desks: any of the
::       Groundwire system desks (%gw-btc, %groundwire, %gw-base) ->
::       %groundwire; otherwise %grubbery.
::
|%
+$  brand  ?(%grubbery %groundwire)
::  +groundwire-desks: clay desk names that identify a Groundwire ship
::
++  groundwire-desks
  ^-  (set desk)
  (silt `(list desk)`~[%gw-btc %groundwire %gw-base])
::  +parse-brand: read an explicit brand override from launcher.json.
::  Anything absent, "auto", or unrecognized returns ~ so auto-detection
::  decides.
::
++  parse-brand
  |=  jon=(unit json)
  ^-  (unit brand)
  ?.  ?=([~ %o *] jon)  ~
  =/  v=(unit json)  (~(get by p.u.jon) 'brand')
  ?.  ?=([~ %s *] v)  ~
  ?:  =('groundwire' p.u.v)  `%groundwire
  ?:  =('grubbery' p.u.v)    `%grubbery
  ~
::  +is-groundwire-desks: whether the ship's installed clay desks include
::  a Groundwire system desk
::
++  is-groundwire-desks
  |=  desks=(set desk)
  ^-  ?
  !=(~ (~(int in desks) groundwire-desks))
::  +resolve-brand: determine the ship's brand from launcher.json (if
::  explicitly set) and the ship's clay desks
::
++  resolve-brand
  |=  [launcher=(unit json) desks=(set desk)]
  ^-  brand
  =/  explicit=(unit brand)  (parse-brand launcher)
  ?^  explicit  u.explicit
  ?:((is-groundwire-desks desks) %groundwire %grubbery)
::  +is-root-favicon: whether a root-routed URL (through %bind-root) asks
::  for /favicon.ico or /favicon.svg (with optional query string)
::
++  is-root-favicon
  |=  url=@t
  ^-  ?
  =/  u=tape  (trip url)
  =/  q=(unit @ud)  (find "?" u)
  =/  p=tape  ?~(q u (scag u.q u))
  |(=(p "/favicon.ico") =(p "/favicon.svg"))
::  +grubbery-icon: default Grubbery home favicon (the launcher grid)
::
++  grubbery-icon
  ^-  @t
  '''
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="14" fill="#7a5ac0"/>
    <rect x="12" y="12" width="17" height="17" rx="5" fill="#fff"/>
    <rect x="35" y="12" width="17" height="17" rx="5" fill="#fff"/>
    <rect x="12" y="35" width="17" height="17" rx="5" fill="#fff"/>
    <rect x="35" y="35" width="17" height="17" rx="5" fill="#ede7fa" opacity="0.75"/>
  </svg>
  '''
::  +groundwire-icon: Groundwire logo favicon (adapts to light/dark tab
::  chrome via prefers-color-scheme)
::
++  groundwire-icon
  ^-  @t
  '''
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 4000" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:1.5;">
    <title>Groundwire</title>
    <style>
      path { fill: none; stroke: #000; stroke-width: 166.67px; }
      @media (prefers-color-scheme: dark) {
        path { stroke: #fff; }
      }
    </style>
    <g>
      <path d="M2000.22,542.651l4.145,1655.15"/>
      <path d="M333.333,2214.3l3333.33,0"/>
      <path d="M961.143,2835.82l2071.97,0"/>
      <path d="M1589.24,3457.35l830.532,0"/>
    </g>
  </svg>
  '''
::  +favicon-for: select the SVG favicon for a resolved brand
::
++  favicon-for
  |=  =brand
  ^-  @t
  ?-  brand
    %grubbery    grubbery-icon
    %groundwire  groundwire-icon
  ==
--
