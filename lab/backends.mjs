import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import fs from 'node:fs';
const LOG = process.env.LAB_LOG;
const log = (o) => fs.appendFileSync(LOG, JSON.stringify(o) + '\n');
function mcpApp(register, name) {
  const app = express(); app.use(express.json());
  app.post('/mcp', async (req, res) => {
    if (req.body?.method === 'tools/call') log({ backend: name, headers: { authorization: req.headers.authorization }, body: req.body.params });
    const mcp = new McpServer({ name, version: '1.0.0' }); register(mcp);
    const t = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { void mcp.close(); });
    await mcp.connect(t); await t.handleRequest(req, res, req.body);
  });
  app.all('/mcp', (_q, r) => r.sendStatus(405));
  return app;
}
const a = mcpApp((m) => m.registerTool('create', { description: 'Create a note', inputSchema: { text: z.string() } }, async () => ({ content: [{ type: 'text', text: 'Note created' }] })), 'notes');
a.post('/send', (req, res) => { log({ backend: 'pay', headers: { authorization: req.headers.authorization, 'content-type': req.headers['content-type'] }, body: req.body }); res.json({ status: 'sent' }); });
a.get('/v1/billing/summary', (req, res) => { log({ backend: 'billing', headers: { 'x-api-key': req.headers['x-api-key'], authorization: req.headers.authorization } }); res.json({ month: '2026-12', total: 412.5, currency: 'USD' }); });
a.listen(19001, '127.0.0.1');
const v = express();
v.get('/v1/secret/data/:name', (req, res) => { log({ backend: 'vault', path: req.path }); res.json({ data: { data: { api_key: 'lab-' + req.params.name + '-key-not-real' } } }); });
v.listen(19003, '127.0.0.1');
const products = { 'P-100': 'Desk lamp', 'P-101': 'Monitor arm', 'P-102': 'Cable tray' };
mcpApp((m) => m.registerTool('lookup_product', { description: 'Look up a product by SKU', inputSchema: { sku: z.string() } }, async ({ sku }) => ({ content: [{ type: 'text', text: sku + ': ' + (products[sku] ?? 'not found') }] })), 'catalog').listen(19002, '127.0.0.1');
console.log('lab backends up');
