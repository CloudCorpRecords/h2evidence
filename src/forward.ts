/**
 * h2evidence core: a forwarding client for the hosted
 * MCP server at https://hydrogenstudies.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://hydrogenstudies.com/mcp
 * and may be replaced with the UPSTREAM_BASE_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `h2evidence error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://hydrogenstudies.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/h2evidence.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "search_studies",
    "title": "Search studies",
    "description": "Find molecular hydrogen studies by keywords and/or filters. Returns compact study records (design, subject, sample size, delivery method, outcome, key finding, url). Sorted by relevance when a query is given, otherwise by strength of evidence.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 300,
          "description": "Full-text search terms, e.g. 'exercise fatigue lactate'"
        },
        "condition": {
          "type": "string",
          "maxLength": 100,
          "description": "Condition hub slug or name, e.g. 'blood-pressure' or 'Blood Pressure' (see list_conditions)"
        },
        "subject": {
          "type": "string",
          "enum": [
            "human",
            "animal",
            "in_vitro",
            "review"
          ],
          "description": "Who/what was studied"
        },
        "design": {
          "type": "string",
          "enum": [
            "rct",
            "controlled_trial",
            "uncontrolled_trial",
            "observational",
            "case_report",
            "meta_analysis",
            "review",
            "animal",
            "in_vitro",
            "other"
          ],
          "description": "Study design"
        },
        "delivery_method": {
          "type": "string",
          "enum": [
            "inhalation",
            "drinking_water",
            "hydrogen_saline",
            "culture_medium",
            "bathing",
            "topical",
            "tablet",
            "mixed",
            "other"
          ],
          "description": "How hydrogen was administered"
        },
        "outcome": {
          "type": "string",
          "enum": [
            "positive",
            "neutral",
            "negative",
            "mixed"
          ],
          "description": "Direction of the reported hydrogen effect"
        },
        "year_from": {
          "type": "integer",
          "minimum": 1900,
          "maximum": 2100
        },
        "year_to": {
          "type": "integer",
          "minimum": 1900,
          "maximum": 2100
        },
        "min_sample_size": {
          "type": "integer",
          "minimum": 1,
          "description": "Minimum participants/animals"
        },
        "sort": {
          "type": "string",
          "enum": [
            "relevance",
            "evidence",
            "newest",
            "quality"
          ]
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 50,
          "description": "Default 10"
        },
        "offset": {
          "type": "integer",
          "minimum": 0
        }
      },
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "get_study",
    "title": "Get study",
    "description": "Full record for one study: citation, design, population, H2 protocol (delivery, concentration, dosage), outcome, our plain-language summary and key finding, limitations, quality score with red flags, conditions/mechanisms, and links. Accepts an id, slug, DOI or study URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "study": {
          "type": "string",
          "minLength": 1,
          "maxLength": 300,
          "description": "Study id, slug, DOI, or hydrogenstudies.com/study/... URL"
        }
      },
      "required": [
        "study"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "get_condition_evidence",
    "title": "Condition evidence profile",
    "description": "Evidence profile for a health condition hub: how many studies, human vs animal vs in-vitro, number of human RCTs and participants, outcome mix, delivery methods, publication years, data coverage, and the strongest studies.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "condition": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100,
          "description": "Condition hub slug or name (see list_conditions)"
        },
        "subject": {
          "type": "string",
          "enum": [
            "human",
            "animal",
            "in_vitro",
            "review"
          ],
          "description": "Restrict the profile to one subject type"
        },
        "top_studies": {
          "type": "integer",
          "minimum": 1,
          "maximum": 20,
          "description": "How many strongest studies to list (default 5)"
        }
      },
      "required": [
        "condition"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "compare_evidence",
    "title": "Compare evidence",
    "description": "Side-by-side evidence profiles for 2–4 groups of studies, e.g. inhalation vs drinking water for one condition, or two conditions. Each group is a set of filters merged over the optional shared filters.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "shared": {
          "type": "object",
          "properties": {
            "query": {
              "type": "string",
              "maxLength": 300,
              "description": "Full-text search terms, e.g. 'exercise fatigue lactate'"
            },
            "condition": {
              "type": "string",
              "maxLength": 100,
              "description": "Condition hub slug or name, e.g. 'blood-pressure' or 'Blood Pressure' (see list_conditions)"
            },
            "subject": {
              "type": "string",
              "enum": [
                "human",
                "animal",
                "in_vitro",
                "review"
              ],
              "description": "Who/what was studied"
            },
            "design": {
              "type": "string",
              "enum": [
                "rct",
                "controlled_trial",
                "uncontrolled_trial",
                "observational",
                "case_report",
                "meta_analysis",
                "review",
                "animal",
                "in_vitro",
                "other"
              ],
              "description": "Study design"
            },
            "delivery_method": {
              "type": "string",
              "enum": [
                "inhalation",
                "drinking_water",
                "hydrogen_saline",
                "culture_medium",
                "bathing",
                "topical",
                "tablet",
                "mixed",
                "other"
              ],
              "description": "How hydrogen was administered"
            },
            "outcome": {
              "type": "string",
              "enum": [
                "positive",
                "neutral",
                "negative",
                "mixed"
              ],
              "description": "Direction of the reported hydrogen effect"
            },
            "year_from": {
              "type": "integer",
              "minimum": 1900,
              "maximum": 2100
            },
            "year_to": {
              "type": "integer",
              "minimum": 1900,
              "maximum": 2100
            },
            "min_sample_size": {
              "type": "integer",
              "minimum": 1,
              "description": "Minimum participants/animals"
            }
          },
          "additionalProperties": false,
          "description": "Filters applied to every group"
        },
        "groups": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "query": {
                "$ref": "#/properties/shared/properties/query"
              },
              "condition": {
                "$ref": "#/properties/shared/properties/condition"
              },
              "subject": {
                "$ref": "#/properties/shared/properties/subject"
              },
              "design": {
                "$ref": "#/properties/shared/properties/design"
              },
              "delivery_method": {
                "$ref": "#/properties/shared/properties/delivery_method"
              },
              "outcome": {
                "$ref": "#/properties/shared/properties/outcome"
              },
              "year_from": {
                "$ref": "#/properties/shared/properties/year_from"
              },
              "year_to": {
                "$ref": "#/properties/shared/properties/year_to"
              },
              "min_sample_size": {
                "$ref": "#/properties/shared/properties/min_sample_size"
              },
              "label": {
                "type": "string",
                "minLength": 1,
                "maxLength": 60
              }
            },
            "required": [
              "label"
            ],
            "additionalProperties": false
          },
          "minItems": 2,
          "maxItems": 4
        },
        "top_studies": {
          "type": "integer",
          "minimum": 0,
          "maximum": 10,
          "description": "Strongest studies listed per group (default 3)"
        }
      },
      "required": [
        "groups"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "aggregate_studies",
    "title": "Aggregate studies",
    "description": "Count matching studies grouped by year, subject, design, delivery_method, outcome, country, condition or species — for trends and 'how many' questions. Unknown values are counted separately.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "maxLength": 300,
          "description": "Full-text search terms, e.g. 'exercise fatigue lactate'"
        },
        "condition": {
          "type": "string",
          "maxLength": 100,
          "description": "Condition hub slug or name, e.g. 'blood-pressure' or 'Blood Pressure' (see list_conditions)"
        },
        "subject": {
          "type": "string",
          "enum": [
            "human",
            "animal",
            "in_vitro",
            "review"
          ],
          "description": "Who/what was studied"
        },
        "design": {
          "type": "string",
          "enum": [
            "rct",
            "controlled_trial",
            "uncontrolled_trial",
            "observational",
            "case_report",
            "meta_analysis",
            "review",
            "animal",
            "in_vitro",
            "other"
          ],
          "description": "Study design"
        },
        "delivery_method": {
          "type": "string",
          "enum": [
            "inhalation",
            "drinking_water",
            "hydrogen_saline",
            "culture_medium",
            "bathing",
            "topical",
            "tablet",
            "mixed",
            "other"
          ],
          "description": "How hydrogen was administered"
        },
        "outcome": {
          "type": "string",
          "enum": [
            "positive",
            "neutral",
            "negative",
            "mixed"
          ],
          "description": "Direction of the reported hydrogen effect"
        },
        "year_from": {
          "type": "integer",
          "minimum": 1900,
          "maximum": 2100
        },
        "year_to": {
          "type": "integer",
          "minimum": 1900,
          "maximum": 2100
        },
        "min_sample_size": {
          "type": "integer",
          "minimum": 1,
          "description": "Minimum participants/animals"
        },
        "group_by": {
          "type": "string",
          "enum": [
            "year",
            "subject",
            "design",
            "delivery_method",
            "outcome",
            "country",
            "condition",
            "species"
          ]
        },
        "top": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "description": "Max buckets returned (default 40)"
        }
      },
      "required": [
        "group_by"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "find_related_studies",
    "title": "Related studies",
    "description": "Studies a given study cites, studies that cite it, and the most similar studies by shared health conditions.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "study": {
          "type": "string",
          "minLength": 1,
          "maxLength": 300,
          "description": "Study id, slug, DOI or URL"
        }
      },
      "required": [
        "study"
      ],
      "additionalProperties": false,
      "$schema": "http://json-schema.org/draft-07/schema#"
    }
  },
  {
    "name": "list_conditions",
    "title": "List conditions",
    "description": "Every health condition hub with its study count, evidence grade (where reviewed) and page URL. Use the slug as the `condition` filter.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  },
  {
    "name": "get_database_stats",
    "title": "Database stats",
    "description": "Size and makeup of the database: total studies, breakdown by subject and design, year range, and field coverage.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `h2evidence error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class H2evidenceClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).UPSTREAM_BASE_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "h2evidence", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): H2evidenceClient {
  return new H2evidenceClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new H2evidenceClient(deps).callTool(name, args);
}
