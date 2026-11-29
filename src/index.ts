import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client, Events, type Message } from 'wumbly';
import { logger } from '#nori/structures/utils/logger.js';
import { env as loadedEnv } from '#nori/env.js';
import loadedConfig from '#nori/config/default.config.js';
import '#nori/db/index.js';
import '#nori/structures/functions/client/constants.js';
import { getLanguage, type Language } from '#nori/i18n/index.js';
import { handleTermsReply, initTerms } from '#nori/structures/functions/client/initTerms.js';
import { Category } from '#nori/lib/category.js';
import type { Descriptions, Locale } from '#nori/lib/category.js';
import { createMiddleware } from '#nori/structures/middleware/api.js';
import type { CommandMiddleware } from '#nori/structures/middleware/api.js';
import { musicMiddleware } from '#nori/structures/middleware/music.js';

export { createMiddleware };
export type { CommandMiddleware, MiddlewareNext } from '#nori/structures/middleware/api.js';

Object.assign(globalThis, { env: loadedEnv, config: loadedConfig });

export const PREFIX = loadedConfig.prefix;

const FLUXER_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fluxer');

export const client = new Client({
  client: { token: loadedEnv.TOKEN },
  prefix: loadedConfig.prefix,
});
logger.setClient(client as any);

export const shard = null;
export const voiceManager = client.voice;
export const commands = new Map<string, RegisteredCommand>();

const events: EventDefinition[] = [];

export type CommandContext = {
  client: Client;
  message: Message;
  user: Message['author'];
  guildId: string;
  channelId: string;
  args: string[];
  prefix: string;
  commands: Map<string, RegisteredCommand>;
  voiceManager: typeof client.voice;
  reply: Message['reply'];
  t: Language;
  /** Canonical command name, filled by `createCommand`. */
  name?: string;
};

export type Command = {
  name: string;
  nameLocalizations?: Partial<Record<Locale, string>>;
  category?: Category;
  description?: string;
  descriptionLocalizations?: Descriptions;
  aliases?: string[];
  initTerms?: boolean;
  hidden?: boolean;
  middlewares?: CommandMiddleware[];
  run: (ctx: CommandContext) => Promise<void> | void;
};

export type RegisteredCommand = Omit<Command, 'run'> & {
  run: (ctx: Omit<CommandContext, 't'>) => Promise<void> | void;
};

export type EventDefinition = {
  name: string;
  event: string;
  once?: boolean;
  run: (...args: any[]) => Promise<void> | void;
};

type Emitter = {
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  once: (event: string, listener: (...args: unknown[]) => void) => unknown;
};

export function createCommand(command: Command) {
  const middlewares =
    command.middlewares ??
    (command.category === Category.Music ? [musicMiddleware] : []);

  const registered: RegisteredCommand = {
    ...command,
    run: async (ctx) => {
      if (command.initTerms !== false && !(await initTerms(ctx.message as any))) return;
      const t = await getLanguage(ctx.user.id);
      const full: CommandContext = { ...ctx, t, name: command.name };

      let index = -1;
      const next = async (): Promise<void> => {
        index += 1;
        const middleware = middlewares[index];
        if (middleware) {
          await middleware.run(full, next);
          return;
        }
        await command.run(full);
      };

      await next();
    },
  };

  commands.set(command.name.toLowerCase(), registered);
  const names = [...(command.aliases ?? []), ...Object.values(command.nameLocalizations ?? {})];
  for (const name of names) {
    if (name) commands.set(name.toLowerCase(), registered);
  }
  return command;
}

export function createEvent(definition: EventDefinition) {
  events.push(definition);
  return definition;
}

const walk = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(fullPath);
      if (/\.(ts|js)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) return [fullPath];
      return [];
    }),
  );
  return files.flat();
};

const importAll = async (dir: string) => {
  let files: string[] = [];
  try {
    files = await walk(dir);
  } catch (error) {
    logger.error(`[Nori] Failed to read ${path.basename(dir)} directory:`, error);
    return;
  }
  for (const file of files) {
    try {
      await import(pathToFileURL(file).href);
    } catch (error) {
      logger.error(`[Nori] Failed to load ${path.basename(file)}:`, error);
    }
  }
};

const bindEvents = () => {
  const emitter = client as unknown as Emitter;
  for (const definition of events) {
    const listener = async (...args: unknown[]) => {
      try {
        if (definition.event === Events.MessageCreate && handleTermsReply(args[0] as any)) return;
        await definition.run(...(args.length ? args : [client]));
      } catch (error) {
        logger.error(`[Nori] Event ${definition.name} failed:`, error);
      }
    };
    if (definition.once) emitter.once(definition.event, listener);
    else emitter.on(definition.event, listener);
  }
};

const bootstrap = async () => {
  await importAll(path.join(FLUXER_DIR, 'commands'));
  await importAll(path.join(FLUXER_DIR, 'events'));

  bindEvents();

  await client.start(loadedEnv.TOKEN).catch((error) => {
    logger.error('[Nori] Client failed to start:', error);
    process.exit(1);
  });
};

bootstrap().catch((error) => {
  logger.error('[Nori] Failed to bootstrap:', error);
  process.exit(1);
});
