# LAN MCP Control

**English** | [简体中文](README.zh-CN.md) · [Setup](#setup) · [Access control](#access-control) · [Verification](#verification)

**Give your MCP client one connection to your desktop, Chrome and terminal.**

Use the same client to inspect a page in Chrome, check a desktop window and run a project test. LAN MCP Control starts the configured adapters and groups their tools behind one Streamable HTTP endpoint.

> **Before starting:** The default listener accepts unauthenticated requests on all interfaces. Anyone who can reach it can run commands as you. For a local trial, set `HOST=127.0.0.1` first. Read [access control](#access-control) before allowing network access.

## How it works

The gateway runs stdio MCP servers as child processes and exposes their tools with prefixes (`desktop__`, `chrome__`). The built-in tools are `terminal_run` and `gateway_status`.

## Setup

Install Node.js 22.12 or newer, npm, and uv (for `uvx`). Chrome must be installed for Chrome DevTools MCP. Install the desktop adapter's OS prerequisites and grant its accessibility/screen recording permissions on macOS. Windows-MCP requires Windows 10/11 and a compatible Python version (see its upstream requirements). Run under your normal desktop user account.

From this directory:

**macOS**

```sh
npm ci
npm start
```

**Windows PowerShell**

```powershell
npm ci
npm start
```

By default, npm start selects `config/macos.json` on macOS and `config/windows.json` on Windows. Set `LAN_MCP_CONFIG` to override the selection. Other operating systems require an explicit config.

The endpoint is `http://<computer-LAN-IP>:8765/mcp`. The server binds to `0.0.0.0` by default. Configure your MCP client with a Streamable HTTP server URL. The client must be able to reach the machine over the LAN; a hosted client cannot reach a private LAN address without a separately configured secure network path.

The sample configs launch `uvx macos-mcp serve` or `uvx windows-mcp serve`, and `npx -y chrome-devtools-mcp@latest --no-usage-statistics`. The first run may download upstream packages. Pin versions in your local configuration for repeatable deployments. Chrome DevTools starts its own browser by default. To use an existing browser, configure its upstream args with `--browser-url` and the URL of a separately started Chrome debugging instance. Protect that debugging port.

## Configuration

Copy a sample to `config/local.json` (ignored by Git), edit it, and set `LAN_MCP_CONFIG` to its path. For terminal and status only, use a config containing `{"upstreams":[]}`. Setting an explicit config replaces the platform default. Example:

```json
{
  "host": "0.0.0.0",
  "port": 8765,
  "allowedHosts": ["my-computer.local"],
  "allowedOrigins": [],
  "upstreams": [
    {"name":"desktop","command":"uvx","args":["macos-mcp","serve"]},
    {"name":"chrome","command":"npx","args":["-y","chrome-devtools-mcp@latest","--no-usage-statistics"]}
  ]
}
```

Each upstream can also set `cwd`, an `env` object, and `startupTimeoutMs`. The top-level `startupTimeoutMs` sets the default for connection and each tool-list request. It defaults to 120000 milliseconds and accepts 1000 through 600000. Allow extra time for initial package downloads. Names must match `[a-z][a-z0-9_]*`. Change commands and arguments to match locally installed adapters. `HOST` and `PORT` override the config. The host check accepts localhost, the machine hostname, and local IPv4 addresses; add other DNS names to `allowedHosts` without ports. Browser Origin headers are rejected unless explicitly listed in `allowedOrigins` (full origin, e.g. `https://client.example`). Native MCP clients normally omit Origin. Upstream failures are reported in stderr and `gateway_status`; other tools remain available. Restart the gateway after repairing an upstream.

The gateway passes `UV_*`, `npm_config_prefix`, proxy and certificate settings to upstream launchers. For example, set `UV_PYTHON` to an installed Python executable if uv cannot select one automatically. Set other variables explicitly in the upstream's `env` object. The gateway token is never inherited by default.

## Access control

The default has **no authentication**. Anyone who can reach it can control the desktop and execute arbitrary commands as the logged-in user. Restrict access to a trusted network with OS firewall rules. Do not expose it to the public internet. For bearer authentication, set `LAN_MCP_TOKEN` in the server environment and configure the client to send `Authorization: Bearer <token>`. Use a trusted encrypted network or TLS reverse proxy when transmitting credentials. If using a reverse proxy, add its hostname to `allowedHosts`.

```sh
LAN_MCP_TOKEN='replace-with-a-long-random-secret' LAN_MCP_CONFIG=config/macos.json npm start
```

PowerShell: `$env:LAN_MCP_TOKEN = "replace-with-a-long-random-secret"`. To bind only to this machine set `HOST=127.0.0.1` (PowerShell: `$env:HOST = "127.0.0.1"`). Stop with Ctrl+C.

## Terminal tool

`terminal_run` takes `command`, optional string array `args`, optional `cwd`, and `timeoutMs` from 100 to 60000 (default 15000). It executes the named program as the gateway user with literal arguments and no shell expansion. To run shell syntax explicitly invoke your shell, for example `{"command":"/bin/zsh","args":["-lc","pwd"]}` or `{"command":"powershell.exe","args":["-NoProfile","-Command","Get-Location"]}`. Each output stream is capped at 65536 bytes. Results include exit code, timeout and truncation flags. The gateway does not elevate privileges. On Windows a timeout terminates the direct process; descendants may need separate cleanup.

## Verification

```sh
npm test
```

The integration test starts a temporary loopback gateway with a fixture stdio server. It checks initialization, tool listing and forwarding, terminal execution, output and timeout limits, and rejection of invalid bearer tokens, origins and hosts. It does not exercise actual desktop permissions, Chrome, or a second LAN machine. Verify those on the target OS by calling `gateway_status`, listing tools and trying a harmless desktop or browser action.

## Collaborate

[Report an adapter issue](https://github.com/stancsz/lan-mcp-control/issues/new?labels=adapters) with the OS, MCP client, adapter version and a harmless action that failed. [Share a compatibility check](https://github.com/stancsz/lan-mcp-control/issues/new?labels=compatibility) with the tools you could list and use. Omit tokens, addresses and private screen contents.
