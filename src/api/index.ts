import type { Client } from 'wumbly';
import http from 'node:http';
import { publishStats, readSnapshots } from '#nori/structures/utils/stats.js';
import config from '#nori/config/default.config.js';

let botClient: Client | null = null;

const snapshots = async () => {
  const stored = readSnapshots();
  if (stored.length > 0 || !botClient) return stored;
  return [await publishStats(botClient)];
};

export const startApi = async (client: Client) => {
  botClient = client;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (url.pathname === '/') {
        const shards = await snapshots();
        const pings = shards.map((i) => i.ping).filter((p): p is number => p !== null);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'ok', latency: { gateway: pings.length ? Math.round(pings.reduce((a,b)=>a+b,0)/pings.length) : null, shards: shards.map((i)=>({id:i.id,name:i.name,ping:i.ping})) } }));
        return;
      }
      if (url.pathname === '/bot/guilds') {
        const guilds = (await snapshots()).flatMap((i) => i.guilds).sort((a,b)=>a.name.localeCompare(b.name));
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ total: guilds.length, guilds }));
        return;
      }
      res.statusCode = 404;
      res.end('Not found');
    } catch (e) {
      res.statusCode = 500;
      res.end(String(e));
    }
  });
  await new Promise<void>((resolve) => server.listen(config.api.port, resolve));
  logger.success('[Nori] API is now online.');
};
