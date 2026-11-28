export { Events, GatewayOpcodes } from 'wumbly';
export type { Message, ClientEventMap, User, Channel, Guild } from 'wumbly';

export class EmbedBuilder {
  data: any = {};
  setTitle(title: string) { this.data.title = title; return this; }
  setDescription(description: string) { this.data.description = description; return this; }
  setColor(color: number) { this.data.color = color; return this; }
  setTimestamp(date?: Date | string) { this.data.timestamp = (date ? new Date(date) : new Date()).toISOString(); return this; }
  setThumbnail(url: string | null | undefined) { if (url) this.data.thumbnail = { url }; return this; }
  setImage(url: string | null | undefined) { if (url) this.data.image = { url }; return this; }
  setFooter(footer: { text: string; iconURL?: string }) { this.data.footer = footer; return this; }
  setAuthor(author: { name: string; iconURL?: string; url?: string }) { this.data.author = author; return this; }
  addFields(...fields: any[]) { this.data.fields = [...(this.data.fields ?? []), ...fields.flat()]; return this; }
  setFields(...fields: any[]) { this.data.fields = fields.flat(); return this; }
  toJSON() { return this.data; }
}

export class GuildChannel {
  id: string = '';
  static isInstance(ch: any): boolean { return !!ch && typeof ch === 'object'; }
}

export const OverwriteType = { Role: 0, Member: 1 } as const;
export const PermissionFlags = { SendMessages: 1n << 11n, ViewChannel: 1n << 10n, Administrator: 1n << 3n } as const;
export class VoiceChannel { id=''; guildId=''; guild:any=null; }
export class ShardingManager {
  constructor(..._args: any[]) {}
  on(_e: string, _cb: any) {}
  async spawn() {}
}

export function Routes() { return null as any; }
(Routes as any).channel = (id: string) => `/channels/${id}`;

