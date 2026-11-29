import {
  PermissionFlags,
  computePermissions,
  readOverwrites,
  type Guild,
  type GuildMember,
  type PermissionOverwrite,
} from 'wumbly';

/** Authoritative guild payload, including owner id and roles. */
export const fetchGuild = async (client: any, guildId: string): Promise<Guild | null> =>
  client.rest.get(`/guilds/${guildId}`).catch(() => null);

/** Authoritative guild member payload, including roles. */
export const fetchMember = async (
  client: any,
  guildId: string,
  userId: string,
): Promise<GuildMember | null> =>
  client.rest.get(`/guilds/${guildId}/members/${userId}`).catch(() => null);

/** Fresh overwrites from REST, falling back to the channel cache. */
export const refreshOverwrites = async (
  client: any,
  channel: any,
): Promise<PermissionOverwrite[]> => {
  const raw = await client.rest.get(`/channels/${channel.id}`).catch(() => null);
  return readOverwrites(
    raw ? { permission_overwrites: raw.permission_overwrites ?? [] } : channel,
  );
};

/**
 * Guild owner, administrator or Manage Channels can lock/unlock.
 * Missing member data denies instead of skipping the check.
 */
export const canManageChannels = (
  guild: Guild | null,
  userId: string,
  member: GuildMember | null,
  overwrites: PermissionOverwrite[],
): boolean => {
  if (!guild) return false;

  const ownerId = String(guild.ownerId ?? (guild as any).owner_id ?? '');
  if (ownerId && ownerId === String(userId)) return true;
  if (!member) return false;

  return computePermissions(guild, member, { permission_overwrites: overwrites }).any(
    PermissionFlags.Administrator,
    PermissionFlags.ManageChannels,
  );
};

/** Best-effort translation of a REST failure into a user-facing reason. */
export const describeRestError = (error: unknown): 'forbidden' | 'unknown' => {
  const status = Number((error as any)?.status ?? 0);
  return status === 403 || status === 401 ? 'forbidden' : 'unknown';
};
