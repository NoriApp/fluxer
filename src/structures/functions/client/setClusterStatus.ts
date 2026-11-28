import type { Client } from 'wumbly';
import { publishShardStats } from '#nori/structures/functions/client/info/shard.js';

let textIndex = 0;

export const setClusterStatus = (client: Client) => {
  publishShardStats(client);

  const { status, texts } = config.presence;

  const text = texts[textIndex % texts.length];
  textIndex++;

  try { (client as any).user?.setPresence?.({ status, ...(text ? { customStatus: { text } } : {}) }); } catch {}
};

export const startClusterStatusRotation = (client: Client) => {
  setClusterStatus(client);
  setInterval(() => setClusterStatus(client), 30_000);
};
