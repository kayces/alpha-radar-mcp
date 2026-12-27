# @kayces/alpha-radar-mcp

[![AlphaRadar MCP server](https://glama.ai/mcp/servers/@kayces/alpha-radar-mcp/badges/score.svg)](https://glama.ai/mcp/servers/@kayces/alpha-radar-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f172a.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-1d4ed8.svg)](package.json)

Zero-dependency Model Context Protocol (MCP) server for **Polymarket x Kalshi Settlement-Rule Mismatch Audits**, **Kalshi Quadratic Taker Fee Net Arbitrage Math**, and **SEC EDGAR Form 4 Open-Market Insider Cluster Buys (Transaction Code P Only)**.

Bridges local stdio MCP clients directly to the live AlphaRadar Streamable HTTP endpoint (`https://alpha-radar.web-tools-box.com/mcp`) with zero Python or heavy SDK dependencies.

- **Web Terminal & Verbatim Clause Diffs**: [https://alpha-radar.web-tools-box.com](https://alpha-radar.web-tools-box.com)
- **Polymarket x Kalshi Rule-Mismatch Guard**: [https://alpha-radar.web-tools-box.com/markets/](https://alpha-radar.web-tools-box.com/markets/)
- **Free Discord & Telegram Webhook Alert Bot**: [https://alpha-radar.web-tools-box.com/webhooks/](https://alpha-radar.web-tools-box.com/webhooks/)
- **Remote Streamable HTTP MCP Endpoint**: `https://alpha-radar.web-tools-box.com/mcp`

---

## Quickstart

### Option A — Direct Remote Streamable HTTP (Zero Install)

**Claude Code CLI:**

```bash
claude mcp add --transport http alpha-radar https://alpha-radar.web-tools-box.com/mcp
```

**Cursor / Claude Desktop (`mcp.json`):**

```json
{
  "mcpServers": {
    "alpha-radar": {
      "url": "https://alpha-radar.web-tools-box.com/mcp"
    }
  }
}
```

### Option B — Local `npx` Stdio Bridge (Claude Desktop / Windsurf / Cline)

```json
{
  "mcpServers": {
    "alpha-radar": {
      "command": "npx",
      "args": ["-y", "github:kayces/alpha-radar-mcp"],
      "env": {
        "ALPHARADAR_API_KEY": ""
      }
    }
  }
}
```

> **Free Tier vs. Pro Key**: Includes **25 free daily MCP calls** out of the box with no key required. For unlimited daily queries and real-time webhook alerts, obtain an instant HMAC-signed `AR-LIVE-...` key at [https://alpha-radar.web-tools-box.com/pricing/](https://alpha-radar.web-tools-box.com/pricing/) and pass it in `ALPHARADAR_API_KEY` or `Authorization: Bearer AR-LIVE-...`.

---

## Exposed MCP Tools

### 1. `scan_prediction_market_rule_risks`
Audits paired **Polymarket (Gamma API / UMA Optimistic Oracle)** and **Kalshi (CFTC DCM Trade API v2)** event contracts across 5 double-loss settlement traps:
1. **Oracle & Dispute Divergence** (UMA bond tokenholder vote vs. single CFTC Source Agency)
2. **Timezone & Cutoff Drift** (ISO UTC vs. Eastern Time close window hours)
3. **Announcement vs. Effective Date** (press release vs. formal swearing-in / statutory enactment)
4. **Shutdown & Postponement Clauses** (government shutdown release delays vs. contract voiding)
5. **Bilateral Fee & Slippage Drag** (`ceil(0.07 * C * P * (1 - P))` quadratic Kalshi fee deduction)

**Parameters:**
- `query` (`string`, optional): Keyword or slug filter (e.g. `"gdp"`, `"fed"`, `"tariff"`, `"election"`).
- `category` (`string`, optional): Category filter (e.g. `"Macro & Fed"`, `"Elections"`).
- `risk_level` (`"HIGH" | "MEDIUM" | "LOW"`, optional): Filter by double-loss rule risk severity.
- `limit` (`integer`, optional): Max pairs to return (`1-35`, default `8`).

### 2. `calculate_cross_venue_net_arb`
Computes exact fee-adjusted net arbitrage profit, Kalshi quadratic taker fees, annualized APY over lockup horizon, and ad-hoc 5-trap rule mismatch scores for any paired binary contract prices or verbatim rule texts.

**Parameters:**
- `market_slug` (`string`, optional): Load live indexed prices and verbatim rules by AlphaRadar slug (e.g. `"us-gdp-growth-2026-between-2"`).
- `poly_yes_price`, `poly_no_price`, `kalshi_yes_price`, `kalshi_no_price` (`number`, optional): Ask prices in USD (`0.01` to `0.99`).
- `contracts` (`integer`, optional): Contract position size per leg (default `1000`).
- `days_to_expiry` (`integer`, optional): Days until resolution (default `30`).
- `slippage_bps` (`number`, optional): Bilateral execution slippage in basis points (default `35`).
- `poly_rules_text`, `kalshi_rules_text` (`string`, optional): Ad-hoc contract settlement clauses to compare.

### 3. `get_sec_insider_cluster_buys`
Queries verified **SEC EDGAR Form 4 Open-Market Purchases (Transaction Code P Only)** where officers, directors, or 10% owners deploy personal cash. Automatically strips compensation option exercises (`Code M`), tax withholdings (`Code F`), gifts (`Code G`), and board grants (`Code A`).

**Parameters:**
- `ticker` (`string`, optional): US equity ticker (e.g. `"TEAM"`, `"ALLY"`). Omit for full cluster leaderboard.
- `clusters_only` (`boolean`, optional): Filter for multi-insider or multi-tranche Code-P accumulation.
- `min_value_usd` (`number`, optional): Minimum open-market cash volume in USD (e.g. `1000000`).
- `live_sec_refresh` (`boolean`, optional): Query SEC EDGAR EFTS live XML feed (`<5 req/s`).
- `limit` (`integer`, optional): Max issuers to return (`1-50`, default `10`).

---

## Regulatory & Compliance Notice

AlphaRadar operates strictly as an impersonal financial and contract-text data publisher within the U.S. Supreme Court's Publisher's Exclusion (*Lowe v. SEC*, 472 U.S. 181 (1985)). All outputs consist solely of factual public SEC EDGAR Form 4 filings and verbatim public prediction market contract rules plus deterministic fee arithmetic. Nothing provided by this MCP server constitutes personalized investment, legal, or trading advice.

## License

MIT
