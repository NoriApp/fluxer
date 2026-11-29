import type { CommandContext } from '#base';

export type MiddlewareNext = () => Promise<void>;

export type CommandMiddleware = {
  name?: string;
  run: (ctx: CommandContext, next: MiddlewareNext) => Promise<void> | void;
};

export const createMiddleware = (options: CommandMiddleware): CommandMiddleware => options;
