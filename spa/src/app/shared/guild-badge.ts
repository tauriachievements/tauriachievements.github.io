import { realmSlug } from '../game/wow';

export type GuildBadge = 'nuts' | 'skull' | 'outlaw';

const GUILD_BADGES: ReadonlyMap<string, GuildBadge> = new Map([
  ['evermoon/deeznuts', 'nuts'],
  ['evermoon/punishers', 'skull'],
  ['tauri/outlaws', 'outlaw']
]);

export function guildBadge(guild: { name: string; realm: string }): GuildBadge | null {
  return GUILD_BADGES.get(`${realmSlug(guild.realm)}/${guild.name.toLocaleLowerCase()}`) ?? null;
}
