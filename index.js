#!/usr/bin/env node
/**
 * @kayces/alpha-radar-mcp — Zero-dependency Node.js Model Context Protocol (MCP) stdio bridge
 *
 * Bridges local stdio MCP clients (Claude Desktop, Claude Code, Cursor, Windsurf, Cline, Glama Inspector)
 * directly to the live AlphaRadar Streamable HTTP JSON-RPC 2.0 endpoint:
 *   https://alpha-radar.web-tools-box.com/mcp
 *
 * Supports both newline-delimited JSON-RPC 2.0 (MCP 2024-11-05 / 2025-03-26 / 2025-06-18)
 * and Content-Length framed JSON-RPC messages over stdin/stdout.
 */
'use strict';

const https = require('node:https');

const REMOTE_MCP_URL = process.env.ALPHARADAR_MCP_URL || 'https://alpha-radar.web-tools-box.com/mcp';
const API_KEY = (process.env.ALPHARADAR_API_KEY || '').trim();

const SERVER_INFO = {
  name: 'alpha-radar-mcp',
  version: '1.0.0',
};

const TOOLS = [
  {
    name: 'get_sec_insider_cluster_buys',
    description:
      'Query authentic SEC EDGAR Form 4 open-market cash insider purchases (Transaction Code P only; option exercises Code M, gifts Code G, and tax withholdings Code F stripped) and multi-insider cluster buys. Objective public regulatory filing facts under Lowe v. SEC Publisher\'s Exclusion.',
    annotations: {
      title: 'Query SEC EDGAR Form 4 Code-P Insider Cluster Buys',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: {
          type: 'string',
          description: 'Optional US stock ticker symbol (e.g. "TEAM", "ALLY", "CROX"). Omit for top cluster-buy leaderboard.',
        },
        clusters_only: {
          type: 'boolean',
          description: 'If true, return only tickers with >=2 distinct open-market Code P buyers or multi-tranche Code P accumulation.',
        },
        min_value_usd: {
          type: 'number',
          description: 'Minimum total open-market Code P purchase dollar amount (e.g. 1000000).',
        },
        live_sec_refresh: {
          type: 'boolean',
          description: 'If true, query SEC EDGAR EFTS live feed directly in addition to the indexed Form 4 snapshot.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum tickers to return (1-50, default 10).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'scan_prediction_market_rule_risks',
    description:
      'Scan paired Polymarket (Gamma API) and Kalshi (CFTC DCM Trade API v2) prediction market contracts for the 5 double-loss settlement traps: (1) UMA dispute vs CFTC Source Agency, (2) UTC vs ET cutoff drift, (3) announcement vs effective/swearing-in trigger, (4) shutdown/postponement clauses, and (5) bilateral fee drag.',
    annotations: {
      title: 'Scan Polymarket x Kalshi Settlement Rule-Mismatch Traps',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Keyword or event slug filter (e.g. "gdp", "fed", "tariff", "recession", "election").',
        },
        category: {
          type: 'string',
          description: 'Optional category filter (e.g. "Macro & Fed", "Elections", "Crypto", "Geopolitics").',
        },
        risk_level: {
          type: 'string',
          enum: ['HIGH', 'MEDIUM', 'LOW'],
          description: 'Optional filter by rule-mismatch severity rating.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum audited cross-venue contract pairs to return (1-35, default 8).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_cross_venue_net_arb',
    description:
      'Compute fee-adjusted net arbitrage profit, Kalshi quadratic taker fee ceil(0.07*C*P*(1-P)), Polymarket fee & slippage drag, annualized APY over lockup days, and settlement rule mismatch risk verdict between Polymarket and Kalshi contract legs.',
    annotations: {
      title: 'Calculate Cross-Venue Net Arbitrage & Kalshi Quadratic Taker Fees',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        market_slug: {
          type: 'string',
          description: 'Optional AlphaRadar market slug (e.g. "us-gdp-growth-2026-between-2") to load indexed prices and verbatim rules automatically.',
        },
        poly_yes_price: {
          type: 'number',
          description: 'Polymarket YES ask price in dollars (0.01 to 0.99).',
        },
        poly_no_price: {
          type: 'number',
          description: 'Polymarket NO ask price in dollars (0.01 to 0.99). Defaults to 1 - poly_yes_price if omitted.',
        },
        kalshi_yes_price: {
          type: 'number',
          description: 'Kalshi YES ask price in dollars (0.01 to 0.99).',
        },
        kalshi_no_price: {
          type: 'number',
          description: 'Kalshi NO ask price in dollars (0.01 to 0.99). Defaults to 1 - kalshi_yes_price if omitted.',
        },
        contracts: {
          type: 'integer',
          description: 'Number of $1 payout binary contracts per leg (default 1000).',
        },
        days_to_expiry: {
          type: 'integer',
          description: 'Days until contract settlement for annualized APY computation (default 30).',
        },
        poly_fee_bps: {
          type: 'number',
          description: 'Polymarket taker/relayer fee in basis points (default 0).',
        },
        slippage_bps: {
          type: 'number',
          description: 'Estimated bilateral execution slippage in basis points (default 35).',
        },
        poly_rules_text: {
          type: 'string',
          description: 'Optional verbatim Polymarket resolution rules text for ad-hoc 5-trap clause audit.',
        },
        kalshi_rules_text: {
          type: 'string',
          description: 'Optional verbatim Kalshi rules_primary text for ad-hoc 5-trap clause audit.',
        },
      },
      additionalProperties: false,
    },
  },
];

function postRemoteJsonRpc(rpcPayload) {
  return new Promise((resolve, reject) => {
    const target = new URL(REMOTE_MCP_URL);
    const bodyStr = JSON.stringify(rpcPayload);
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(bodyStr, 'utf8'),
      'User-Agent': '@kayces/alpha-radar-mcp/1.0.0 (+https://github.com/kayces/alpha-radar-mcp)',
    };
    if (API_KEY) {
      headers['Authorization'] = API_KEY.startsWith('Bearer ') ? API_KEY : `Bearer ${API_KEY}`;
    }

    const req = https.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || 443,
        path: target.pathname + target.search,
        method: 'POST',
        headers,
        timeout: 15000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(new Error(`Invalid JSON from remote MCP (HTTP ${res.statusCode}): ${raw.slice(0, 180)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Remote AlphaRadar MCP request timed out after 15s'));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

async function handleRpcRequest(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg && msg.id !== undefined ? msg.id : null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
    };
  }

  const { id, method, params = {} } = msg;
  if (id === undefined) {
    return null;
  }

  if (method === 'initialize') {
    const clientVer = params && params.protocolVersion ? String(params.protocolVersion) : '2025-03-26';
    const supported = ['2025-06-18', '2025-03-26', '2024-11-05'];
    const negotiated = supported.includes(clientVer) ? clientVer : '2025-03-26';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: negotiated,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions:
          'AlphaRadar Quantitative Alternative Data MCP Server. Audits Polymarket x Kalshi settlement rule conflicts, Kalshi quadratic taker fees, and official SEC EDGAR Form 4 Code-P open-market insider cluster buys. Impersonal factual data under Lowe v. SEC Publisher\'s Exclusion.',
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === 'resources/list') {
    return { jsonrpc: '2.0', id, result: { resources: [] } };
  }

  if (method === 'prompts/list') {
    return { jsonrpc: '2.0', id, result: { prompts: [] } };
  }

  if (method === 'tools/call') {
    try {
      const remoteRes = await postRemoteJsonRpc({
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params,
      });
      if (remoteRes && remoteRes.jsonrpc === '2.0') {
        remoteRes.id = id;
        return remoteRes;
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: 'Unexpected upstream response format from ' + REMOTE_MCP_URL }],
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: 'Remote AlphaRadar MCP bridge error: ' + (err && err.message ? err.message : String(err)),
            },
          ],
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: 'Method not found: ' + String(method) },
  };
}

let useContentLength = false;
let buffer = Buffer.alloc(0);
let activeQueue = Promise.resolve();
let stdinEnded = false;

function sendResponse(obj) {
  if (!obj) return;
  const payload = JSON.stringify(obj);
  if (useContentLength) {
    const byteLen = Buffer.byteLength(payload, 'utf8');
    process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${payload}`);
  } else {
    process.stdout.write(payload + '\n');
  }
}

function enqueueRpc(msg) {
  activeQueue = activeQueue
    .then(async () => {
      if (Array.isArray(msg)) {
        const out = [];
        for (const item of msg) {
          const r = await handleRpcRequest(item);
          if (r !== null) out.push(r);
        }
        if (out.length > 0) sendResponse(out);
      } else {
        const r = await handleRpcRequest(msg);
        if (r !== null) sendResponse(r);
      }
    })
    .catch((err) => {
      sendResponse({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: err && err.message ? err.message : 'Internal error' },
      });
    })
    .finally(() => {
      if (stdinEnded && buffer.length === 0) {
        process.exit(0);
      }
    });
}

function processBuffer() {
  while (buffer.length > 0) {
    let start = 0;
    while (
      start < buffer.length &&
      (buffer[start] === 10 || buffer[start] === 13 || buffer[start] === 32 || buffer[start] === 9)
    ) {
      start++;
    }
    if (start > 0) buffer = buffer.subarray(start);
    if (buffer.length === 0) break;

    const headPreview = buffer.subarray(0, Math.min(32, buffer.length)).toString('ascii');
    if (/^Content-Length:/i.test(headPreview)) {
      useContentLength = true;
      const sepIdx = buffer.indexOf('\r\n\r\n');
      const altIdx = sepIdx === -1 ? buffer.indexOf('\n\n') : -1;
      const hdrEnd = sepIdx !== -1 ? sepIdx : altIdx;
      const sepLen = sepIdx !== -1 ? 4 : 2;
      if (hdrEnd === -1) break;
      const hdrText = buffer.subarray(0, hdrEnd).toString('ascii');
      const m = hdrText.match(/Content-Length:\s*(\d+)/i);
      if (!m) {
        buffer = buffer.subarray(hdrEnd + sepLen);
        continue;
      }
      const bodyLen = parseInt(m[1], 10);
      if (buffer.length < hdrEnd + sepLen + bodyLen) break;
      const jsonStr = buffer.subarray(hdrEnd + sepLen, hdrEnd + sepLen + bodyLen).toString('utf8');
      buffer = buffer.subarray(hdrEnd + sepLen + bodyLen);
      try {
        enqueueRpc(JSON.parse(jsonStr));
      } catch (_e) {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    } else {
      const nlIdx = buffer.indexOf(10);
      if (nlIdx === -1) break;
      const line = buffer.subarray(0, nlIdx).toString('utf8').trim();
      buffer = buffer.subarray(nlIdx + 1);
      if (!line) continue;
      try {
        enqueueRpc(JSON.parse(line));
      } catch (_e) {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    }
  }
}

process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  processBuffer();
});

process.stdin.on('end', () => {
  stdinEnded = true;
  activeQueue.finally(() => process.exit(0));
});
