import { realmSlug } from '../game/wow';

export type GuildBadge = 'nuts' | 'skull' | 'outlaw' | 'endless' | 'miracle';

const GUILD_BADGES: ReadonlyMap<string, GuildBadge> = new Map([
  ['evermoon/deeznuts', 'nuts'],
  ['evermoon/punishers', 'skull'],
  ['tauri/outlaws', 'outlaw'],
  ['evermoon/endless', 'endless'],
  ['evermoon/miracle', 'miracle']
]);

export function guildBadge(guild: { name: string; realm: string }): GuildBadge | null {
  return GUILD_BADGES.get(`${realmSlug(guild.realm)}/${guild.name.toLocaleLowerCase()}`) ?? null;
}
