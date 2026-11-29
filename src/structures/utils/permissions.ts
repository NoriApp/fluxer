/**
 * Small permission/overwrite helpers for Wumbly.
 *
 * Wumbly exposes channels as plain objects and does not ship the Fluxer
 * permission helpers, so Nori computes and edits raw permission overwrites
 * through the REST client.
 */

export const PermissionFlags = {
  Administrator: 1n << 3n,
  ManageChannels: 1n << 4n,
  ManageRoles: 1n << 28n,
  ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n,
  EmbedLinks: 1n << 14n,
  AttachFiles: 1n << 15n,
  Connect: 1n << 20n,
  Speak: 1n << 21n,
} as const;

export const OverwriteType = {
  Role: 0,
  Member: 1,
} as const;

export const TEXT_CHANNEL_TYPES: ReadonlySet<number> = new Set([0, 1, 5, 10, 11, 12]);
export const VOICE_CHANNEL_TYPES: ReadonlySet<number> = new Set([2, 13]);

export type Overwrite = {
  id: string;
  type: number;
  allow: bigint;
  deny: bigint;
};

const toBigInt = (value: unknown): bigint => {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(Math.trunc(value));
  if (typeof value === 'string' && value.trim() !== '') {
    try {
      return BigInt(value);
    } catch {
      return 0n;
    }
  }
  return 0n;
};

export const hasPermission = (bitfield: bigint, flag: bigint): boolean =>
  (bitfield & flag) === flag;

export const isTextChannel = (channel: any): boolean => {
  if (!channel) return false;
  if (typeof channel.isTextBased === 'function') return Boolean(channel.isTextBased());
  return TEXT_CHANNEL_TYPES.has(Number(channel.type));
};

export const isVoiceChannel = (channel: any): boolean => {
  if (!channel) return false;
  if (typeof channel.isVoice === 'function') return Boolean(channel.isVoice());
  return VOICE_CHANNEL_TYPES.has(Number(channel.type));
};

export const mapOverwrites = (raw: any): Overwrite[] => {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.permission_overwrites) ? raw.permission_overwrites : [];
  return list.map((item: any) => ({
    id: String(item.id),
    type: Number(item.type ?? 0),
    allow: toBigInt(item.allow),
    deny: toBigInt(item.deny),
  }));
};

/** Read the current overwrites for a channel. Always refreshes through REST. */
export const fetchOverwrites = async (client: any, channel: any): Promise<Overwrite[]> => {
  try {
    const raw = await client.rest.get(`/channels/${channel.id}`);
    return mapOverwrites(raw);
  } catch {
    if (Array.isArray(channel?.permission_overwrites)) return mapOverwrites(channel.permission_overwrites);
    if (Array.isArray(channel?.permissionOverwrites)) return mapOverwrites(channel.permissionOverwrites);
    throw new Error(`Could not read permission overwrites for channel ${channel?.id}`);
  }
};

const overwriteBody = (type: number, allow: bigint, deny: bigint) => ({
  type,
  allow: allow.toString(),
  deny: deny.toString(),
});

/** Create or replace a permission overwrite. */
export const editOverwrite = async (
  client: any,
  channelId: string,
  overwriteId: string,
  overwrite: { type: number; allow?: bigint; deny?: bigint },
): Promise<void> => {
  await client.rest.put(
    `/channels/${channelId}/permissions/${overwriteId}`,
    overwriteBody(overwrite.type, overwrite.allow ?? 0n, overwrite.deny ?? 0n),
  );
};

/** Remove a permission overwrite. */
export const deleteOverwrite = async (
  client: any,
  channelId: string,
  overwriteId: string,
): Promise<void> => {
  await client.rest.delete(`/channels/${channelId}/permissions/${overwriteId}`);
};

/** Best-effort translation of a REST failure into a user-facing reason. */
export const describeRestError = (error: unknown): 'forbidden' | 'unknown' => {
  const status = Number((error as any)?.status ?? 0);
  if (status === 403 || status === 401) return 'forbidden';
  return 'unknown';
};

const roleList = (guild: any): any[] => {
  const roles = guild?.roles;
  if (Array.isArray(roles)) return roles;
  if (roles instanceof Map) return [...roles.values()];
  if (roles?.cache instanceof Map) return [...roles.cache.values()];
  return [];
};

const memberList = (guild: any): any[] => {
  const members = guild?.members;
  if (Array.isArray(members)) return members;
  if (members?.cache instanceof Map) return [...members.cache.values()];
  if (members instanceof Map) return [...members.values()];
  return [];
};

const roleIdsOf = (member: any): string[] => {
  if (!member) return [];
  if (Array.isArray(member.roles)) {
    return member.roles.map((role: any) => String(typeof role === 'object' ? role?.id : role)).filter(Boolean);
  }
  return [];
};

const permissionBitsOf = (role: any): bigint => toBigInt(role?.permissions ?? role?.permission_bitfield);

/**
 * Best-effort guild permission calculation. Returns `null` when the guild
 * payload does not contain enough information to decide safely.
 */
export const memberPermissions = (
  guild: any,
  memberId: string,
  overwrites: Overwrite[] = [],
  providedMember: any = null,
): bigint | null => {
  const roles = roleList(guild);
  if (roles.length === 0) return null;

  if (String(guild?.ownerId ?? guild?.owner_id ?? '') === memberId) return ~0n;

  const member =
    providedMember ??
    memberList(guild).find((item) => String(item?.user?.id ?? item?.id) === memberId) ??
    null;

  // Without the member payload we only know @everyone permissions, which is
  // not enough to decide safely.
  if (!member) return null;

  const everyone = roles.find((role) => String(role.id) === String(guild.id));
  let permissions = everyone ? permissionBitsOf(everyone) : 0n;

  const memberRoles = new Set(roleIdsOf(member));

  for (const role of roles) {
    if (memberRoles.has(String(role.id))) permissions |= permissionBitsOf(role);
  }

  if (hasPermission(permissions, PermissionFlags.Administrator)) return ~0n;

  const everyoneOverwrite = overwrites.find(
    (item) => String(item.id) === String(guild.id) && item.type === OverwriteType.Role,
  );

  if (everyoneOverwrite) {
    permissions &= ~everyoneOverwrite.deny;
    permissions |= everyoneOverwrite.allow;
  }

  for (const overwrite of overwrites) {
    if (overwrite.type !== OverwriteType.Role) continue;
    if (!memberRoles.has(String(overwrite.id))) continue;
    permissions &= ~overwrite.deny;
    permissions |= overwrite.allow;
  }

  const memberOverwrite = overwrites.find(
    (item) => String(item.id) === memberId && item.type === OverwriteType.Member,
  );

  if (memberOverwrite) {
    permissions &= ~memberOverwrite.deny;
    permissions |= memberOverwrite.allow;
  }

  return permissions;
};

export const missingPermissions = (permissions: bigint, required: readonly (keyof typeof PermissionFlags)[]): string[] =>
  required.filter((name) => !hasPermission(permissions, PermissionFlags[name]));

/** Fetch a guild member payload (roles, etc.) through REST. */
export const fetchMember = async (
  client: any,
  guildId: string,
  userId: string,
): Promise<any | null> => {
  try {
    return await client.rest.get(`/guilds/${guildId}/members/${userId}`);
  } catch {
    return null;
  }
};

/** Fetch a full guild payload (roles included) through REST. */
export const fetchGuild = async (client: any, guildId: string): Promise<any | null> => {
  try {
    return await client.rest.get(`/guilds/${guildId}`);
  } catch {
    return null;
  }
};

/** Whether `userId` owns the guild. */
export const isGuildOwner = (guild: any, userId: string): boolean =>
  String(guild?.ownerId ?? guild?.owner_id ?? '') === String(userId);

/**
 * Owners and administrators can always manage channels; moderators with
 * ManageChannels can too. Unknown permissions deny by default.
 */
export const canManageChannels = (
  guild: any,
  userId: string,
  permissions: bigint | null,
): boolean => {
  if (isGuildOwner(guild, userId)) return true;
  if (permissions === null) return false;
  return (
    hasPermission(permissions, PermissionFlags.Administrator) ||
    hasPermission(permissions, PermissionFlags.ManageChannels)
  );
};
