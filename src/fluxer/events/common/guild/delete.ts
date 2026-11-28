import { Events, type Guild } from 'wumbly';
import { EmbedBuilder } from '#nori/structures/utils/compat.js';
import { client, createEvent } from '#base';
import config from '#nori/config/default.config.js';

createEvent({
  name: 'Guild Delete',
  event: (Events as any).GuildDelete ?? "guildDelete",
  run: async (guild: Guild) => {
    try {
      const info = guild as unknown as { name?: string; memberCount?: number; ownerId?: string };

      const embed = new EmbedBuilder()
        .setColor(config.color)
        .setTitle('Left a server')
        .addFields(
          { name: 'Server', value: info.name ?? 'Unknown', inline: true },
          { name: 'Server ID', value: `\`${guild.id}\``, inline: true },
          { name: 'Members', value: String(info.memberCount ?? 'Unknown'), inline: true },
          { name: 'Owner ID', value: info.ownerId ? `\`${info.ownerId}\`` : 'Unknown', inline: true },
        )
        .setTimestamp();

      const icon = ((guild as any).iconURL as any)?.() ?? null;
      if (icon) embed.setThumbnail(icon as any);

      await (client.channels as any).get?.bind(client.channels); const __send = async (id:string,p:any)=> (client.channels.get(id) as any)?.send?.(p) ?? client.rest.post(`/channels/${id}/messages`, typeof p==='string'?{content:p}:p); __send(config.channels.guildsId, { embeds: [embed] });
    } catch (error) {
      logger.error(`[Nori] Guild Delete handler failed for ${guild.id}:`, error, { guildId: guild.id });
    }
  },
});
