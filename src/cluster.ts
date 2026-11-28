import { logger } from '#nori/structures/utils/logger.js';
import { env } from '#nori/env.js';
import defaultConfig from '#nori/config/default.config.js';

Object.assign(globalThis, { env, config: defaultConfig });

// Wumbly migration: sharding manager not wired yet; run single process.
await import('./index.js').catch((error) => {
  logger.error('[Nori] Failed to start:', error);
  process.exit(1);
});
