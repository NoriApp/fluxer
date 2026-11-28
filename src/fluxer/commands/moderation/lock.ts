import { EmbedBuilder } from '#nori/structures/utils/compat.js';
import { createCommand } from '#base';
import config from '#nori/config/default.config.js';
import { Category, setDescription } from '#nori/lib/category.js';
import {
  OverwriteType,
  PermissionFlags,
  describeRestError,
  editOverwrite,
  fetchGuild,
  fetchMember,
  fetchOverwrites,
  hasPermission,
  isTextChannel,
  memberPermissions,
  missingPermissions,
} from '#nori/structures/utils/permissions.js';

const BOT_PERMISSIONS = ['ManageChannels'] as const;
const USER_PERMISSIONS = ['ManageChannels'] as const;
const LOCK_PERMISSION = PermissionFlags.SendMessages;

createCommand({
  name: 'lock',
  category: Category.Moderation,
  ...setDescription.Moderation({
    'en-US': 'Locks the channel so @everyone can no longer send messages',
    'pt-BR': 'Tranca o canal para o @everyone não poder mais enviar mensagens',
    'es-ES': 'Bloquea el canal para que @everyone no pueda enviar mensajes',
  }),
  aliases: ['lockdown', 'trancar', 'fechar'],
  async run(ctx) {
    const m = ctx.t.commands.moderation.lock;
    const permissions = ctx.t.general.permissions;

    const reply = (description: string) =>
      ctx.reply({ embeds: [new EmbedBuilder().setColor(config.color).setDescription(description)] });

    const translate = (missing: readonly string[]) =>
      [...new Set(missing)]
        .map((name) => permissions.names[name as keyof typeof permissions.names] ?? name)
        .join(', ');

    const channel =
      ctx.client.channels.get(ctx.channelId) ??
      (await (ctx.client.channels as any).fetch?.(ctx.channelId).catch(() => null));

    if (!channel || !isTextChannel(channel)) {
      await reply(m.notTextChannel);
      return;
    }

    let guild =
      ctx.client.guilds.get(ctx.guildId) ??
      (await (ctx.client.guilds as any).fetch?.(ctx.guildId).catch(() => null));

    if (!guild || !Array.isArray((guild as any).roles)) {
      guild = (await fetchGuild(ctx.client, ctx.guildId)) ?? guild;
    }

    if (!guild) {
      await reply(ctx.t.general.guildOnly);
      return;
    }

    const overwrites = await fetchOverwrites(ctx.client, channel).catch(() => []);

    const member = await fetchMember(ctx.client, ctx.guildId, ctx.user.id);
    const userPermissions = memberPermissions(guild, ctx.user.id, overwrites, member);

    if (userPermissions !== null) {
      const missing = missingPermissions(userPermissions, USER_PERMISSIONS);

      if (missing.length > 0) {
        await ctx.reply({ content: permissions.userMissing(translate(missing)) });
        return;
      }
    }

    const everyone = overwrites.find(
      (item) => String(item.id) === String(ctx.guildId) && item.type === OverwriteType.Role,
    );

    if (everyone && hasPermission(everyone.deny, LOCK_PERMISSION)) {
      await reply(m.alreadyLocked(`<#${channel.id}>`));
      return;
    }

    const allow = everyone?.allow ?? 0n;
    const deny = (everyone?.deny ?? 0n) | LOCK_PERMISSION;

    try {
      await editOverwrite(ctx.client as any, channel.id, ctx.guildId, {
        type: OverwriteType.Role,
        allow,
        deny,
      });
    } catch (error) {
      if (describeRestError(error) === 'forbidden') {
        await ctx.reply({ content: permissions.missing(translate(BOT_PERMISSIONS)) });
        return;
      }

      await reply(m.failed);
      return;
    }

    await reply(m.locked(`<#${channel.id}>`));
  },
});
