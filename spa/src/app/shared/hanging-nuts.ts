import { realmSlug } from '../game/wow';

const HANGING_NUTS_GUILDS: ReadonlySet<string> = new Set(['evermoon/deeznuts']);

export function hasHangingNuts(guild: { name: string; realm: string }): boolean {
  return HANGING_NUTS_GUILDS.has(`${realmSlug(guild.realm)}/${guild.name.toLocaleLowerCase()}`);
}
