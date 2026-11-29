import { EmbedBuilder } from '#nori/structures/utils/compat.js';
import { createCommand } from '#base';
import config from '#nori/config/default.config.js';
import { Category, setDescription } from '#nori/lib/category.js';
import {
  OverwriteType,
  PermissionFlags,
  hasPermission,
  readOverwrites,
} from 'wumbly';
import {
  canManageChannels,
  describeRestError,
  fetchGuild,
  fetchMember,
  refreshOverwrites,
} from '#nori/structures/utils/channel-access.js';

const BOT_PERMISSIONS = ['ManageChannels'] as const;
const USER_PERMISSIONS = ['ManageChannels'] as const;
const LOCK_PERMISSION = PermissionFlags.SendMessages;
const TEXT_CHANNEL_TYPES = new Set([0, 1, 5, 10, 11, 12]);

createCommand({
  name: 'unlock',
  category: Category.Moderation,
  ...setDescription.Moderation({
    'en-US': 'Unlocks the channel so @everyone can send messages again',
    'pt-BR': 'Destranca o canal para o @everyone poder enviar mensagens de novo',
    'es-ES': 'Desbloquea el canal para que @everyone pueda enviar mensajes de nuevo',
  }),
  aliases: ['unlockdown', 'destrancar', 'abrir'],
  async run(ctx) {
    const m = ctx.t.commands.moderation.unlock;
    const permissions = ctx.t.general.permissions;

    const reply = (description: string) =>
      ctx.reply({ embeds: [new EmbedBuilder().setColor(config.color).setDescription(description)] });

    const translate = (missing: readonly string[]) =>
      [...new Set(missing)]
        .map((name) => permissions.names[name as keyof typeof permissions.names] ?? name)
        .join(', ');

    const channel: any =
      ctx.client.channels.get(ctx.channelId) ??
      (await (ctx.client.channels as any).fetch?.(ctx.channelId).catch(() => null));

    const isText =
      typeof channel?.isTextBased === 'function'
        ? Boolean(channel.isTextBased())
        : TEXT_CHANNEL_TYPES.has(Number(channel?.type));

    if (!channel || !isText) {
      await reply(m.notTextChannel);
      return;
    }

    const guild: any =
      (await fetchGuild(ctx.client, ctx.guildId)) ??
      ctx.client.guilds.get(ctx.guildId) ??
      (await (ctx.client.guilds as any).fetch?.(ctx.guildId).catch(() => null));

    if (!guild) {
      await reply(ctx.t.general.guildOnly);
      return;
    }

    const overwrites = await refreshOverwrites(ctx.client, channel).catch(() => readOverwrites(channel));
    const member = await fetchMember(ctx.client, ctx.guildId, ctx.user.id);

    if (!canManageChannels(guild, ctx.user.id, member, overwrites)) {
      await ctx.reply({ content: permissions.userMissing(translate(USER_PERMISSIONS)) });
      return;
    }

    const everyone = overwrites.find(
      (item) => String(item.id) === String(ctx.guildId) && item.type === OverwriteType.Role,
    );

    if (!everyone || !hasPermission(everyone.deny, LOCK_PERMISSION)) {
      await reply(m.notLocked(`<#${channel.id}>`));
      return;
    }

    const allow = everyone.allow;
    const deny = everyone.deny & ~LOCK_PERMISSION;

    try {
      if (deny === 0n && allow === 0n) {
        if (typeof channel.permissionOverwrites?.delete === 'function') {
          await channel.permissionOverwrites.delete(ctx.guildId);
        } else {
          await ctx.client.rest.delete(`/channels/${channel.id}/permissions/${ctx.guildId}`);
        }
      } else if (typeof channel.permissionOverwrites?.edit === 'function') {
        await channel.permissionOverwrites.edit(ctx.guildId, {
          type: OverwriteType.Role,
          allow,
          deny,
        });
      } else {
        await ctx.client.rest.put(`/channels/${channel.id}/permissions/${ctx.guildId}`, {
          type: OverwriteType.Role,
          allow: allow.toString(),
          deny: deny.toString(),
        });
      }
    } catch (error) {
      if (describeRestError(error) === 'forbidden') {
        await ctx.reply({ content: permissions.missing(translate(BOT_PERMISSIONS)) });
        return;
      }
      await reply(m.failed);
      return;
    }

    await reply(m.unlocked(`<#${channel.id}>`));
  },
});
