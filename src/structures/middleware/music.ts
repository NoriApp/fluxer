import { getNodeStatus } from '#nori/structures/manager/lavalink/node.js';
import { createMiddleware } from '#nori/structures/middleware/api.js';

// Commands that need a live node to talk to Lavalink. Local queue commands
// (queue, clear, loop) and stop/leave keep working when the node is down.
const REQUIRES_NODE = new Set(['play', 'pause', 'resume', 'skip', 'shuffle', 'volume']);

const CACHE_MS = 10_000;

let cached: { at: number; online: boolean } | null = null;

const isNodeOnline = async (): Promise<boolean> => {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.online;

  const status = await getNodeStatus().catch(() => null);
  const online = Boolean(status?.online);

  cached = { at: Date.now(), online };
  return online;
};

export const musicMiddleware = createMiddleware({
  name: 'music-node',
  async run(ctx, next) {
    if (!ctx.name || !REQUIRES_NODE.has(ctx.name)) {
      await next();
      return;
    }

    if (!(await isNodeOnline())) {
      await ctx.reply({ content: ctx.t.commands.music.nodeOffline }).catch(() => null);
      return;
    }

    await next();
  },
});
