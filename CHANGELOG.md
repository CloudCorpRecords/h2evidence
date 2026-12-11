# Changelog

## 0.1.0 (2026-12-10)

- First release: a forwarding client for the hosted com.hydrogenstudies/research MCP server (v1.1.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `search_studies`, `get_study`, `get_condition_evidence`, `compare_evidence`, `aggregate_studies`, `find_related_studies`, `list_conditions`, `get_database_stats` — the kept captured surface, 8 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `h2evidence error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
