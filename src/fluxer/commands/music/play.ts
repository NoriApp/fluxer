import { EmbedBuilder } from '#nori/structures/utils/compat.js';
import axios from 'axios';
import { createCommand } from '#base';
import config from '#nori/config/default.config.js';
import { Category, setDescription } from '#nori/lib/category.js';
import {
  fetchGuild,
  fetchMember,
  fetchOverwrites,
  memberPermissions,
  missingPermissions,
} from '#nori/structures/utils/permissions.js';
import {
  enqueue,
  isLavalinkReady,
  searchTrack,
  toQueueTrack,
} from '#nori/structures/manager/lavalink.js';

const VOICE_PERMISSIONS = ['ViewChannel', 'Connect', 'Speak'] as const;
const TEXT_PERMISSIONS = ['ViewChannel', 'SendMessages', 'EmbedLinks', 'AttachFiles'] as const;

const SPOTIFY_URL = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album)\/[A-Za-z0-9]+/i;

async function fetchSpotifyCover(url: string): Promise<string | null> {
  const oembed = await axios
    .get<{ thumbnail_url?: string }>('https://open.spotify.com/oembed', {
      params: { url },
      timeout: 5000,
    })
    .then((res) => res.data)
    .catch(() => null);

  if (oembed?.thumbnail_url) return oembed.thumbnail_url;

  const html = await axios
    .get<string>(url.split('?')[0], {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      responseType: 'text',
      timeout: 5000,
    })
    .then((res) => res.data)
    .catch(() => '');

  return /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? null;
}

createCommand({
  name: 'play',
  nameLocalizations: {
    'pt-BR': 'tocar',
    'es-ES': 'reproducir',
  },
  category: Category.Music,
  ...setDescription.Music({
    'en-US': 'Play a song or playlist, or add it to the queue',
    'pt-BR': 'Toca uma música ou playlist, ou adiciona à fila',
    'es-ES': 'Reproduce una canción o playlist, o la agrega a la cola',
  }),
  aliases: ['p'],
  async run(ctx) {
    const m = ctx.t.commands.music.play;
    const permissions = ctx.t.general.permissions;

    const respond = (embed: EmbedBuilder) => ctx.reply({ embeds: [embed] });

    const simple = (description: string) =>
      new EmbedBuilder().setColor(config.color).setDescription(description);

    const query = ctx.args.join(' ').trim();

    if (!query) {
      await respond(simple(m.usage(ctx.prefix)));
      return;
    }

    const voiceChannelId = ctx.voiceManager.getVoiceChannelId(ctx.guildId, ctx.user.id);

    if (!voiceChannelId) {
      await respond(simple(m.notInVoice));
      return;
    }

    if (!isLavalinkReady()) {
      await respond(simple(m.playerStarting));
      return;
    }

    // The gateway guild payload may omit owner/role metadata, so fetch the
    // authoritative guild before checking permissions.
    const guild =
      (await fetchGuild(ctx.client, ctx.guildId)) ??
      ctx.client.guilds.get(ctx.guildId) ??
      (await (ctx.client.guilds as any).fetch?.(ctx.guildId).catch(() => null));
    const meId = String((ctx.client.user as any)?.id ?? '');

    if (guild && meId) {
      const meMember = await fetchMember(ctx.client, ctx.guildId, meId);
      const voiceChannel = ctx.client.channels.get(voiceChannelId);
      const textChannel = ctx.client.channels.get(ctx.channelId);

      const voiceOverwrites = voiceChannel
        ? await fetchOverwrites(ctx.client, voiceChannel).catch(() => [])
        : [];
      const textOverwrites = textChannel
        ? await fetchOverwrites(ctx.client, textChannel).catch(() => [])
        : [];

      const voicePermissions = voiceChannel ? memberPermissions(guild, meId, voiceOverwrites, meMember) : null;
      const textPermissions = textChannel ? memberPermissions(guild, meId, textOverwrites, meMember) : null;

      const missing = [
        ...(voicePermissions !== null ? missingPermissions(voicePermissions, VOICE_PERMISSIONS) : []),
        ...(textPermissions !== null ? missingPermissions(textPermissions, TEXT_PERMISSIONS) : []),
      ];

      if (missing.length > 0) {
        const names = [...new Set(missing)].map(
          (name) => permissions.names[name as keyof typeof permissions.names] ?? name,
        );

        await ctx.reply({ content: permissions.missing(names.join(', ')) }).catch(() => null);
        return;
      }
    }

    const requester = { id: ctx.user.id, username: ((ctx.user as any).username ?? 'unknown') };

    const result = await searchTrack({
      guildId: ctx.guildId as string,
      voiceChannelId,
      textChannelId: ctx.channelId,
      query,
      requester,
    }).catch(() => null);

    if (!result || result.tracks.length === 0) {
      await respond(simple(m.notFound));
      return;
    }

    const tracks = result.tracks.map((track) => toQueueTrack(track, requester));

    enqueue({
      guildId: ctx.guildId as string,
      voiceChannelId,
      textChannelId: ctx.channelId,
      tracks,
    });

    if (result.playlist) {
      const embed = simple(m.queuedPlaylist(result.playlist, tracks.length));

      let artwork: string | null = null;

      if (SPOTIFY_URL.test(query)) {
        artwork = await fetchSpotifyCover(query);
      }

      artwork ??= result.artworkUrl ?? tracks[0].artworkUrl ?? null;
      if (artwork) embed.setThumbnail(artwork);

      await respond(embed);
      return;
    }

    const track = tracks[0];
    const title = track.uri ? `[${track.title}](${track.uri})` : track.title;
    const embed = simple(m.queued(title));

    if (track.artworkUrl) embed.setThumbnail(track.artworkUrl);

    await respond(embed);
  },
});
