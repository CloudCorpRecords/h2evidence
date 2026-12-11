# h2evidence

Molecular hydrogen research: studies, condition evidence profiles, comparisons and stats. h2evidence is a local forwarding client for the hosted MCP service at hydrogenstudies.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`search_studies`** — Find molecular hydrogen studies by keywords and/or filters.
- **`get_study`** — Full record for one study: citation, design, population, H2 protocol (delivery, concentration, dosage), outcome, our plain-language summary and key finding, limitations, quality score with red flags, conditions/mechanisms, and links. Required: `study`.
- **`get_condition_evidence`** — Evidence profile for a health condition hub: how many studies, human vs animal vs in-vitro, number of human RCTs and participants, outcome mix, delivery methods, publication years, data coverage, and the strongest studies. Required: `condition`.
- **`compare_evidence`** — Side-by-side evidence profiles for 2–4 groups of studies, e.g. Required: `groups`.
- **`aggregate_studies`** — Count matching studies grouped by year, subject, design, delivery_method, outcome, country, condition or species — for trends and 'how many' questions. Required: `group_by`.
- **`find_related_studies`** — Studies a given study cites, studies that cite it, and the most similar studies by shared health conditions. Required: `study`.
- **`list_conditions`** — Every health condition hub with its study count, evidence grade (where reviewed) and page URL.
- **`get_database_stats`** — Size and makeup of the database: total studies, breakdown by subject and design, year range, and field coverage.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/h2evidence mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "h2evidence": {
      "command": "npx",
      "args": ["-y", "@reneturcios/h2evidence", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/h2evidence
docker run --rm ghcr.io/cloudcorprecords/h2evidence search_studies '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
h2evidence search_studies '{}'
h2evidence get_study '{"study":"test study"}'
h2evidence --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `UPSTREAM_BASE_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://hydrogenstudies.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so h2evidence sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `h2evidence error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 8 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
