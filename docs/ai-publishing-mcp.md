# OmpathStudy AI publishing connector

OmpathStudy exposes an authenticated remote Model Context Protocol (MCP) endpoint:

`https://www.ompathstudy.com/api/mcp`

Transport: Streamable HTTP  
Authentication: `Authorization: Bearer <connector-token>`  
Protocol version: `2025-11-25`

## Enable the connector

1. Sign in to OmpathStudy as an administrator.
2. Open Admin → Full Papers → AI publishing connector.
3. Generate a connector token and copy it immediately. The raw token is shown once; OmpathStudy stores only its SHA-256 hash.
4. Add the endpoint and bearer token to an MCP-compatible client.
5. Rotate the token if it is exposed. Revoke it from the same admin panel to disable access.

## Claude Code

Use the Claude Code CLI (replace the placeholder with the token generated in Admin):

```sh
claude mcp add --transport http ompathstudy https://www.ompathstudy.com/api/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

Check the connection with `claude mcp list`, then ask Claude Code to inspect the OmpathStudy publishing drafts or create a draft from a supplied examination paper.

## ChatGPT

ChatGPT custom MCP access is plan- and workspace-gated. Current OpenAI documentation limits full write-capable MCP access to Business / Enterprise / Edu; Pro connections are read/fetch only, and Free accounts may not expose custom MCP connections. This connector needs write access to create drafts, so use Claude Code or another MCP client if your ChatGPT account cannot run write tools.

## Other clients

Configure a remote Streamable HTTP MCP server with the endpoint URL and send the token in the HTTP Authorization header:

`Authorization: Bearer YOUR_TOKEN`

Clients that support only local stdio MCP servers need a local bridge or tunnel; they cannot connect directly to this remote endpoint.

## Available tools

| Tool | Purpose |
| --- | --- |
| `publishing_status` | Counts full papers and MCQ banks and reports the review policy |
| `list_recent_drafts` | Lists unpublished full-paper and MCQ drafts |
| `create_full_paper_draft` | Creates an unpublished full examination paper |
| `create_mcq_draft` | Creates an unpublished standalone MCQ bank |
| `get_draft` | Retrieves one unpublished draft by ID and kind |

## Draft-only safety policy

The MCP server intentionally does not expose a publish tool. AI-created full papers and MCQ banks are saved with `published = false`; MCQ banks are also marked as requiring review and answer-key verification. An administrator must inspect question wording, options, answer keys, categorisation, and publication destinations in OmpathStudy before publishing.

AI clients must preserve the supplied source text and must not reconstruct missing medical content as if it were original. Use source notes to report OCR uncertainty, missing answer keys, or incomplete questions.

## Example workflow

1. Ask the connected AI to read the pasted examination paper.
2. Have it separate MCQs, essays, SAQs and LAQs, and extract the metadata.
3. Ask it to call `create_full_paper_draft` (or `create_mcq_draft` for a standalone bank).
4. Open Admin → Full Papers or Admin → MCQs, find the new draft, verify it and choose its publication destinations.
5. Publish through the normal OmpathStudy admin workflow.

## Revocation

Rotating the token invalidates the old token immediately. Revoking connector access clears the stored token hash; requests using the previous token then receive HTTP 401.
