::  lib/nex/mcp: MCP (Model Context Protocol) JSON-RPC 2.0 adapter
::
::  Thin protocol layer that converts tool definitions from lib/nex/tools
::  to MCP JSON-RPC format and routes MCP requests to tool handlers.
::
/<  tools  /lib/tools.hoon
|%
::  JSON-RPC 2.0 error codes
::
++  rpc-parse-error       ~.-32700
++  rpc-invalid-request   ~.-32600
++  rpc-method-not-found  ~.-32601
++  rpc-invalid-params    ~.-32602
++  rpc-internal-error    ~.-32603
::
++  rpc-error
  |=  [code=@ta message=@t id=(unit json)]
  %-  pairs:enjs:format
  %+  welp
    ?~(id ~ ['id' u.id]~)
  :~  ['jsonrpc' s+'2.0']
      :-  'error'
      %-  pairs:enjs:format
      :~  ['code' n+code]
          ['message' s+message]
      ==
  ==
::
++  rpc-result
  |=  [result=json id=(unit json)]
  %-  pairs:enjs:format
  %+  welp
    ?~(id ~ ['id' u.id]~)
  :~  ['jsonrpc' s+'2.0']
      ['result' result]
  ==
::
++  mcp-text-result
  |=  [text=@t id=(unit json)]
  %-  pairs:enjs:format
  %+  welp
    ?~(id ~ ['id' u.id]~)
  :~  ['jsonrpc' s+'2.0']
      :-  'result'
      %-  pairs:enjs:format
      :~  :-  'content'
          :-  %a
          :~  %-  pairs:enjs:format
              :~  ['type' s+'text']
                  ['text' s+text]
              ==
          ==
      ==
  ==
::
++  mcp-initialize
  |=  [server-name=@t version=@t id=(unit json)]
  %-  pairs:enjs:format
  %+  welp
    ?~(id ~ ['id' u.id]~)
  :~  ['jsonrpc' s+'2.0']
      :-  'result'
      %-  pairs:enjs:format
      :~  ['protocolVersion' s+'2024-11-05']
          :-  'capabilities'
          %-  pairs:enjs:format
          ::  TODO: nothing sends notifications/tools/list_changed yet.
          ::  the server has no channel to a client: a GET for the
          ::  event stream gets 405 (see +serve-request in
          ::  /lib/shell/mcp.hoon)
          ::
          :~  :-  'tools'
              (pairs:enjs:format ~[['listChanged' b+%.y]])
          ==
          :-  'serverInfo'
          %-  pairs:enjs:format
          :~  ['name' s+server-name]
              ['version' s+version]
          ==
      ==
  ==
::
++  param-type-to-json
  |=  type=parameter-type:tools
  ^-  @t
  ?-  type
    %string   'string'
    %number   'number'
    %boolean  'boolean'
    %array    'array'
    %object   'object'
  ==
::
::  +tool-def-to-mcp: one tool as a tools/list entry, under .name, the
::  name a client calls it by, which need not be the tool's own
::
++  tool-def-to-mcp
  |=  [name=@t =tool:tools]
  ^-  json
  =/  properties=(map @t json)
    %-  ~(run by parameters:tool)
    |=  param=parameter-def:tools
    %-  pairs:enjs:format
    :~  ['type' s+(param-type-to-json type.param)]
        ['description' s+description.param]
    ==
  =/  required-array=(list json)
    (turn required:tool |=(f=@t s+f))
  %-  pairs:enjs:format
  :~  ['name' s+name]
      ['description' s+description:tool]
      :-  'inputSchema'
      %-  pairs:enjs:format
      :~  ['type' s+'object']
          ['properties' [%o properties]]
          ['required' [%a required-array]]
      ==
  ==
::
++  tool-definitions
  |=  dynamic=(map @t tool:tools)
  ^-  (list json)
  (turn ~(tap by dynamic) tool-def-to-mcp)
::
++  mcp-tools-list
  |=  [dynamic=(map @t tool:tools) id=(unit json)]
  %-  pairs:enjs:format
  %+  welp
    ?~(id ~ ['id' u.id]~)
  :~  ['jsonrpc' s+'2.0']
      :-  'result'
      %-  pairs:enjs:format
      :~  ['tools' [%a (tool-definitions dynamic)]]
      ==
  ==
::  +handle-request: answer one MCP protocol request. tools/list shows
::  every tool when .all is set, and otherwise only the three that
::  lead to the rest (list_tools, call_tool, echo).
::
++  handle-request
  |=  [jon=json dynamic=(map @t tool:tools) all=?]
  =/  m  (fiber:fiber:nexus ,(unit json))
  ^-  form:m
  =/  method=(unit json)  (~(get jo:json-utils jon) /method)
  =/  id=(unit json)      (~(get jo:json-utils jon) /id)
  ?+    method
    (pure:m `(rpc-error rpc-method-not-found 'Method not found' id))
  ::
      [~ [%s %'initialize']]
    (pure:m `(mcp-initialize 'urbit-grubbery' '1.0.0' id))
  ::
      [~ [%s %'notifications/initialized']]
    (pure:m ~)
  ::
      [~ [%s %'tools/list']]
    ?:  all  (pure:m `(mcp-tools-list dynamic id))
    =/  advertised=(map @t tool:tools)
      %-  ~(gas by *(map @t tool:tools))
      %+  skim  ~(tap by dynamic)
      |=  [name=@t *]
      ?|  =(name 'list_tools')
          =(name 'call_tool')
          =(name 'echo')
      ==
    (pure:m `(mcp-tools-list advertised id))
  ==
--
