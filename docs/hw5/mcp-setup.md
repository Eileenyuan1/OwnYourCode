# Playwright MCP setup

The Playwright MCP server lets Claude Code drive a real browser: open local pages, read the accessibility snapshot, click and type, and read the console and network requests. It is configured per project in `.mcp.json`.

## Requirements

- Node.js 20 or later, and `npx` on the PATH
- Claude Code (`claude --version`)
- This repo cloned, with `npm ci` run once

## Install

From the repo root:

```bash
claude mcp add --scope project playwright -- npx -y @playwright/mcp@0.0.86
```

```bash
claude mcp list
```

`claude mcp list` should show `playwright: npx ... - ✓ Connected`.

`claude mcp add` writes `"args": ["-y", "@playwright/mcp@0.0.86"]`. The committed `.mcp.json` has no `-y`:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@0.0.86"]
    }
  }
}
```

Keep the committed version and do not commit the rewritten file:

```bash
git checkout -- .mcp.json
```

The first time a session uses the server, Claude Code asks you to approve the project MCP server. The first run also downloads the package, which takes a minute.

## Use

Start the app in one terminal:

```bash
npm run dev
```

Start `claude` in another terminal and ask for a browser task, for example:

```
Use the Playwright MCP. The dev server is http://localhost:3000.
Open /import while signed out, follow the redirect, and tell me the final URL
and whether the import form is on the page. Do not sign in.
```

The transcript shows `called playwright` for each browser tool call. The server writes snapshots and console logs to `.playwright-mcp/`, which is gitignored.

## What it is for

- Asking ad hoc questions about what a running page shows, without writing a test.
- Checking redirects, page text, and console errors after a change.

`npm run test:e2e` runs the committed Playwright tests against a production build. That is the regression suite, not the MCP.

## Demos

- `docs/session-logs/20-playwright-mcp.txt`: home page contents.
- `docs/session-logs/22-playwright-mcp-peixin.txt`: signed-out `/import` redirect.
