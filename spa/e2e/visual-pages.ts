export type ViewportName = 'phone' | 'desktop';

export interface VisualPage {
  readonly name: string;
  readonly path: string;
  readonly clicks?: readonly string[];
  readonly fill?: { readonly selector: string; readonly value: string };
  readonly only?: ViewportName;
  readonly fail?: readonly string[];
  readonly hold?: readonly string[];
  readonly wide?: boolean | readonly number[];
  readonly date?: string;
}

const DESKTOP_WIDTHS: readonly number[] = [1280, 1366, 1440, 1600, 1920];

const CHRISTMAS_EVE = '2026-12-24T12:00:00Z';

const RATED_BG_TEAMS = '/rated-bg-picker?t=1T433'
  + '4obOzBAMfEkzBABQGTzBA9z8GzBAmIaNzBAqMIQzBAQXo6zCAMjNr7BAPR_3zCAsMVkzCAzfsK1BAdhlH1BA_Pv_1BA-6361BAYg1h1BA0frJ1'
  + 'BANidq1CA4qsVNob3F1CAxEnT1CA5ytonCBvpx_nCBafCInCBzzSYnCBdXzinCBV5QwnCB825inCBFomfnCBMS61nCBYD0YnCCgHgtnCBBHUOn'
  + 'CCNCBlvBBgxbWnCCbApwnCBAet4nCBKJmnnCCXH0JnCCw414nCB4-CZnCBkqLUnCBzxXVnCB2gtdnCB_g6MnDDaRSYBb-HXBcSjlBHQOAB';

export const VISUAL_PAGES: readonly VisualPage[] = [
  { name: 'ladder', path: '/', wide: DESKTOP_WIDTHS },
  { name: 'ladder-filtered', path: '/?sort=honorableKills&realm=Evermoon&faction=Horde&class=8', wide: DESKTOP_WIDTHS },
  { name: 'top-gainers', path: '/top-gainers' },
  { name: 'played-since-legion', path: '/played-since-legion', wide: true },
  { name: 'played-since-legion-filtered', path: '/played-since-legion?realm=tauri&class=8&q=a', wide: true },
  { name: 'compare', path: '/compare' },
  { name: 'guilds', path: '/guilds' },
  { name: 'rare-achievements', path: '/rare-achievements' },
  { name: 'new-rare-characters', path: '/new-rare-characters' },
  { name: 'ap-chest-looters', path: '/ap-chest-looters' },
  { name: 'arena', path: '/arena', wide: true },
  { name: 'arena-3v3', path: '/arena?bracket=3v3', wide: true },
  { name: 'arena-stats', path: '/arena/stats' },
  { name: 'arena-stats-3v3', path: '/arena/stats?bracket=3v3' },
  { name: 'character-overview', path: '/xyhop-evermoon', wide: true },
  { name: 'character-overview-unknown', path: '/nobodyhere-evermoon' },
  { name: 'arena-character', path: '/diaara-evermoon/pvp', wide: true },
  { name: 'arena-character-3v3', path: '/diaara-evermoon/pvp?bracket=3v3', wide: true },
  { name: 'arena-character-unknown', path: '/nobodyhere-evermoon/pvp' },
  { name: 'battleground', path: '/battleground', wide: DESKTOP_WIDTHS },
  { name: 'rated-battleground', path: '/rated-battleground', wide: DESKTOP_WIDTHS },
  { name: 'rated-battleground-matches', path: '/rated-battleground?view=matches' },
  { name: 'rated-battleground-match', path: '/rated-battleground?view=matches&match=142259', wide: DESKTOP_WIDTHS },
  { name: 'rated-bg-picker', path: '/rated-bg-picker', wide: true },
  { name: 'rated-bg-picker-ignore-role-counts', path: '/rated-bg-picker?t=2P433', wide: true },
  { name: 'rated-bg-picker-teams', path: RATED_BG_TEAMS, wide: true },
  { name: 'rated-bg-picker-info', path: '/rated-bg-picker/info', wide: true },
  { name: 'rated-bg-picker-statistics', path: '/rated-bg-picker/statistics', wide: true },
  { name: 'rated-bg-picker-statistics-session', path: '/rated-bg-picker/statistics?session=session-1', wide: true },
  { name: 'raid-logs', path: '/raid-logs', wide: DESKTOP_WIDTHS },
  { name: 'raid-logs-heroic', path: '/raid-logs?difficulty=heroic' },
  { name: 'raid-logs-guilds', path: '/raid-logs/guilds' },
  { name: 'raid-logs-clears', path: '/raid-logs/clears' },
  { name: 'raid-logs-stats', path: '/raid-logs/stats' },
  { name: 'raid-logs-tier-list', path: '/raid-logs/tier-list' },
  { name: 'raid-logs-tier-list-normal', path: '/raid-logs/tier-list?difficulty=normal' },
  { name: 'raid-logs-damage-healing', path: '/raid-logs/damage-healing', wide: true },
  { name: 'raid-logs-damage-healing-normal', path: '/raid-logs/damage-healing?difficulty=normal' },
  { name: 'raid-logs-talents', path: '/raid-logs/talents' },
  { name: 'raid-logs-talents-spec', path: '/raid-logs/talents?difficulty=mythic&spec=71' },
  { name: 'raid-logs-trinkets', path: '/raid-logs/trinkets' },
  { name: 'raid-logs-trinkets-spec', path: '/raid-logs/trinkets?difficulty=mythic&spec=63' },
  { name: 'raid-logs-traits', path: '/raid-logs/traits', wide: true },
  { name: 'raid-logs-loot', path: '/raid-logs/loot', wide: true },
  { name: 'raid-logs-loot-boss', path: '/raid-logs/loot?boss=ilgynoth', wide: true },
  { name: 'raid-logs-leaderboard', path: '/raid-logs/leaderboard', wide: true },
  { name: 'raid-logs-leaderboard-tank', path: '/raid-logs/leaderboard?role=tank&difficulty=mythic' },
  { name: 'raid-logs-leaderboard-healer', path: '/raid-logs/leaderboard?role=healer&difficulty=heroic' },
  { name: 'raid-logs-boss', path: '/raid-logs/boss/xavius?difficulty=mythic', wide: true },
  { name: 'raid-logs-boss-fastest', path: '/raid-logs/boss/ursoc?difficulty=heroic&tab=fastest', wide: true },
  { name: 'raid-log', path: '/raid-logs/log/tauri/1684762', wide: true },
  { name: 'raid-full-run', path: '/raid-logs/run/tauri/1753931', wide: true },
  { name: 'raid-logs-guild', path: '/raid-logs/guild/evermoon/Miracle?difficulty=mythic' },
  { name: 'raid-logs-character', path: '/gankuh-evermoon/raids?difficulty=mythic&metric=dps' },
  { name: 'raid-logs-invalid', path: '/raid-logs/invalid' },
  { name: 'emerald-nightmare', path: '/emerald-nightmare' },
  { name: 'trial-of-valor', path: '/trial-of-valor' },
  { name: 'raid-history', path: '/raid-history' },
  { name: 'mythic-plus', path: '/mythic-plus' },
  { name: 'mythic-plus-players', path: '/mythic-plus?view=players' },
  { name: 'mythic-plus-guilds', path: '/mythic-plus?view=guilds', wide: true },
  { name: 'mythic-plus-guilds-dungeon', path: '/mythic-plus?view=guilds&dungeon=nl&sort=key' },
  { name: 'mythic-plus-filtered', path: '/mythic-plus?dungeon=arc&class=8&period=week' },
  { name: 'mythic-plus-tyrannical', path: '/mythic-plus?dungeon=arc&affix=tyrannical&sort=latest', wide: true },
  { name: 'mythic-plus-season-2', path: '/mythic-plus?season=legion-s2', wide: true },
  { name: 'mythic-plus-scoring', path: '/mythic-plus/scoring' },
  { name: 'mythic-plus-stats', path: '/mythic-plus/stats', wide: true },
  { name: 'mythic-plus-stats-week', path: '/mythic-plus/stats?period=week', wide: true },
  { name: 'mythic-plus-stats-season-2', path: '/mythic-plus/stats?season=legion-s2' },
  { name: 'mythic-plus-tier-list', path: '/mythic-plus/tier-list', wide: true },
  { name: 'mythic-plus-tier-list-plus-15', path: '/mythic-plus/tier-list?level=15' },
  { name: 'mythic-plus-tier-list-season-2', path: '/mythic-plus/tier-list?season=legion-s2' },
  { name: 'mythic-plus-records', path: '/mythic-plus/records' },
  { name: 'mythic-plus-fastest', path: '/mythic-plus/fastest', wide: true },
  { name: 'mythic-plus-fastest-level', path: '/mythic-plus/fastest?level=17', wide: true },
  { name: 'mythic-plus-slowest', path: '/mythic-plus/slowest', wide: true },
  { name: 'mythic-plus-slowest-level', path: '/mythic-plus/slowest?level=10', wide: true },
  { name: 'mythic-plus-invalid', path: '/mythic-plus/invalid', wide: true },
  { name: 'mythic-plus-character', path: '/pashao-evermoon/mythic-plus', wide: true },
  {
    name: 'mythic-plus-guild',
    path: '/mythic-plus/guild/evermoon/%D0%A5%D1%80%D0%B0%D0%BD%D0%B8%D1%82%D0%B5%D0%BB%D0%B8%20%D0%92%D0%B5%D1%87%D0%BD%D0%BE%D1%81%D1%82%D0%B8'
  },
  { name: 'addon', path: '/legion-key-history-addon' },
  { name: 'stats', path: '/stats' },
  { name: 'hall-of-fame', path: '/hall-of-fame', wide: true },
  { name: 'state-hall-of-fame-season-menu', path: '/hall-of-fame', clicks: ['#hallOfFameSeasonTrigger'] },
  { name: 'support', path: '/support' },
  { name: 'rare-items', path: '/k7m2q9v4x8p3n6z' },
  { name: 'rare-item-findings', path: '/k7m2q9v4x8p3n6z/new-findings', wide: true },
  { name: 'rare-mounts', path: '/a1e0d70a-aab3-42da-8aac-d2c3a755d459', wide: true },
  { name: 'guild-competence-optional', path: '/competence-optional-8bd3132c-72d6-432c-a160-e009a1e50155' },
  {
    name: 'state-guild-search',
    path: '/competence-optional-8bd3132c-72d6-432c-a160-e009a1e50155',
    fill: { selector: '.member-search', value: 'a' }
  },
  {
    name: 'state-guild-search-none',
    path: '/competence-optional-8bd3132c-72d6-432c-a160-e009a1e50155',
    fill: { selector: '.member-search', value: 'zzqx' }
  },
  {
    name: 'state-guild-breakdown',
    path: '/competence-optional-8bd3132c-72d6-432c-a160-e009a1e50155',
    clicks: ['.summary-panel .mobile-filter-toggle'],
    only: 'phone'
  },
  { name: 'guild-miracle', path: '/miracle-aee35fc2-cca6-47c7-aa26-6bf331a7bc95' },
  { name: 'guild-miracle-role', path: '/miracle-aee35fc2-cca6-47c7-aa26-6bf331a7bc95?role=melee' },
  { name: 'guild-outlaws', path: '/outlaws-1c92f10c-2108-4fe9-b506-080f9661f551' },
  { name: 'guild-endless', path: '/endless-9f4c446e-5fef-4265-b4c6-2fc5d61e5e59' },
  { name: 'guild-impaired', path: '/impaired-581a1b07-e519-4e36-8b01-187af33367df' },
  { name: 'guild-deeznuts', path: '/deeznuts-7bed7be7-549a-448f-a9c4-aa43f5afd060' },
  { name: 'guild-nfa', path: '/nfa-91f07e78-ec10-4161-99f9-3b5d01673524' },
  { name: 'guild-vistustan', path: '/vistustan-8ecce8ca-c670-4d06-ab01-06861c3d3ec2' },
  { name: 'guild-skill-issue', path: '/skill-issue-3f7fe216-b578-47c4-b22b-ddf7c9e4e834', wide: DESKTOP_WIDTHS },
  { name: 'guild-highly-regarded', path: '/highly-regarded-cedd1db9-e352-4c11-8f6f-e85937723121', wide: DESKTOP_WIDTHS },
  { name: 'guild-insidious', path: '/insidious-9ef2392c-af98-45b4-94b2-e40495d1c489' },
  { name: 'guild-final-state', path: '/final-state-5adbc9d2-ae4c-463f-b7fd-2cbd53f313b4' },
  { name: 'redirect-old-arena', path: '/50-games-played-arenas' },
  { name: 'redirect-old-raid-history', path: '/guild-realm-firsts' },
  { name: 'redirect-old-mythic-plus-compare', path: '/mythic-plus/compare?players=Pashao-Evermoon,Exkeito-Evermoon' },
  { name: 'state-menu-drawer', path: '/', clicks: ['.site-menu-toggle'], only: 'phone' },
  { name: 'state-christmas-ladder', path: '/', date: CHRISTMAS_EVE },
  { name: 'state-christmas-arena', path: '/arena', date: CHRISTMAS_EVE, wide: true },
  { name: 'state-christmas-menu-drawer', path: '/', date: CHRISTMAS_EVE, clicks: ['.site-menu-toggle'], only: 'phone' },
  { name: 'state-menu-section', path: '/', clicks: ['.site-nav-trigger:has-text("Mythic+")'], only: 'desktop' },
  { name: 'state-ladder-row-details', path: '/', clicks: ['.row-toggle >> nth=0'], only: 'phone' },
  { name: 'state-ladder-search', path: '/?search=Lara' },
  { name: 'state-ladder-sort-mounts', path: '/?sort=mountCount', wide: DESKTOP_WIDTHS },
  { name: 'state-ladder-sort-played-time', path: '/?sort=playedTime', wide: DESKTOP_WIDTHS },
  { name: 'state-compare-two', path: '/compare?a=Tauri:Larahh&b=Tauri:Darkpaladino' },
  { name: 'state-mythic-plus-dropdown', path: '/mythic-plus?view=players', clicks: ['#mythicPlusRealmTrigger'], only: 'desktop' },
  { name: 'state-mythic-plus-role-menu', path: '/mythic-plus?view=players&role=melee', clicks: ['#mythicPlusRoleTrigger'], only: 'desktop' },
  {
    name: 'state-mythic-plus-role-menu-phone',
    path: '/mythic-plus?view=players&role=tank&class=11',
    clicks: ['.mobile-filter-toggle', '#mythicPlusRoleTrigger'],
    only: 'phone'
  },
  { name: 'state-mythic-plus-chart-role', path: '/mythic-plus?chartRole=ranged', only: 'desktop' },
  { name: 'state-mythic-plus-chart-performance', path: '/mythic-plus', clicks: ['.view-filter button:has-text("Performance")'], only: 'desktop' },
  {
    name: 'state-mythic-plus-chart-performance-phone',
    path: '/mythic-plus',
    clicks: ['.chart-toggle', '.view-filter button:has-text("Performance")'],
    only: 'phone'
  },
  { name: 'state-mythic-plus-filters-open', path: '/mythic-plus?view=players', clicks: ['.mobile-filter-toggle'], only: 'phone' },
  { name: 'state-mythic-plus-guilds-realm-menu', path: '/mythic-plus?view=guilds&realm=tauri', clicks: ['#mythicPlusRealmTrigger'] },
  { name: 'state-mythic-plus-guild-week', path: '/mythic-plus/guild/evermoon/Miracle?period=week&role=healer' },
  { name: 'state-mythic-plus-guild-season-2', path: '/mythic-plus/guild/evermoon/Miracle?season=legion-s2' },
  { name: 'state-mythic-plus-season-menu', path: '/mythic-plus?period=week', clicks: ['#mythicPlusSeasonTrigger'] },
  { name: 'state-mythic-plus-guild-role-menu', path: '/mythic-plus/guild/evermoon/Miracle?role=ranged', clicks: ['#guildLadderRoleTrigger'] },
  { name: 'state-mythic-plus-records-dungeon', path: '/mythic-plus/records?dungeon=brh' },
  { name: 'state-mythic-plus-fastest-level-menu', path: '/mythic-plus/fastest', clicks: ['#keyTimesLevelTrigger'] },
  { name: 'state-mythic-plus-invalid-details', path: '/mythic-plus/invalid', clicks: ['.run-card-summary, .run-row >> nth=0'] },
  { name: 'state-mythic-plus-character-dungeon', path: '/pashao-evermoon/mythic-plus?dungeon=mos', wide: true },
  { name: 'state-mythic-plus-character-dungeon-menu', path: '/pashao-evermoon/mythic-plus', clicks: ['#profileRunsDungeonTrigger'] },
  { name: 'state-mythic-plus-character-affixes', path: '/pashao-evermoon/mythic-plus?affixes=bolstering,overflowing', wide: true },
  { name: 'state-mythic-plus-character-affix-menu', path: '/pashao-evermoon/mythic-plus', clicks: ['#profileRunsFirstAffixTrigger'], wide: true },
  { name: 'state-mythic-plus-character-second-affix-menu', path: '/pashao-evermoon/mythic-plus?affixes=fortified', clicks: ['#profileRunsSecondAffixTrigger'], wide: true },
  { name: 'state-mythic-plus-character-sort-menu', path: '/pashao-evermoon/mythic-plus', clicks: ['#profileRunsSortTrigger'], only: 'phone' },
  { name: 'state-mythic-plus-character-sort-level', path: '/pashao-evermoon/mythic-plus', clicks: ['.runs-table th button >> nth=1'], only: 'desktop' },
  { name: 'state-mythic-plus-character-invalid', path: '/pretz-evermoon/mythic-plus', wide: true },
  {
    name: 'state-mythic-plus-character-search',
    path: '/pashao-evermoon/mythic-plus',
    fill: { selector: 'app-mythic-plus-character-search input', value: 'm' }
  },
  {
    name: 'state-mythic-plus-character-search-none',
    path: '/pashao-evermoon/mythic-plus',
    fill: { selector: 'app-mythic-plus-character-search input', value: 'zzqx' }
  },
  {
    name: 'state-raid-logs-guilds-search',
    path: '/raid-logs/guilds',
    fill: { selector: '.guild-search input', value: 'm' }
  },
  {
    name: 'state-raid-logs-guilds-search-none',
    path: '/raid-logs/guilds',
    fill: { selector: '.guild-search input', value: 'zzqx' }
  },
  { name: 'state-battleground-starts', path: '/battleground', clicks: ['.bg-count-row >> nth=0'] },
  { name: 'state-rated-battleground-history', path: '/rated-battleground', clicks: ['.player-history-trigger >> nth=0'] },
  { name: 'state-arena-min-games', path: '/arena?bracket=3v3&games=30', wide: true },
  { name: 'state-arena-min-games-menu', path: '/arena', clicks: ['#arenaInfoToggle', '#arenaMinGamesTrigger'] },
  { name: 'state-arena-info', path: '/arena?bracket=3v3', clicks: ['#arenaInfoToggle'], wide: true },
  { name: 'state-arena-filters', path: '/arena?class=6&spec=Unholy', wide: true },
  { name: 'state-arena-stats-filtered', path: '/arena/stats?rating=2000&role=healer' },
  { name: 'state-arena-stats-empty', path: '/arena/stats?bracket=3v3&rating=2500' },
  { name: 'state-arena-stats-role-menu', path: '/arena/stats?rating=1500', clicks: ['#arenaStatsRoleTrigger'] },
  { name: 'state-rare-achievements-filtered', path: '/rare-achievements?realm=Tauri&class=2' },
  { name: 'state-rare-items-class-season', path: '/k7m2q9v4x8p3n6z?class=6&season=malevolent' },
  { name: 'state-rare-items-other', path: '/k7m2q9v4x8p3n6z?item=22691&realm=tauri' },
  { name: 'state-rare-items-weapons', path: '/k7m2q9v4x8p3n6z?weapons=warmongering' },
  { name: 'state-rare-items-other-menu', path: '/k7m2q9v4x8p3n6z', clicks: ['#rareItemsOtherTrigger'] },
  {
    name: 'state-rare-mounts-open',
    path: '/a1e0d70a-aab3-42da-8aac-d2c3a755d459',
    clicks: ['.mount-toggle:has-text("Ancient Frostsaber")'],
    wide: true
  },
  { name: 'state-raid-log-pickup', path: '/raid-logs/log/tauri/1329435' },
  { name: 'state-raid-logs-guilds-week', path: '/raid-logs/guilds?period=week', wide: true },
  { name: 'state-raid-logs-guilds-week-all', path: '/raid-logs/guilds?difficulty=mythic&period=week&groups=all', wide: true },
  { name: 'state-raid-logs-clears-all', path: '/raid-logs/clears?difficulty=normal&groups=all' },
  { name: 'state-raid-log-clear', path: '/raid-logs/log/tauri/1753931' },
  { name: 'state-raid-log-long-guild', path: '/raid-logs/log/wod/295450', wide: true },
  { name: 'state-raid-log-healing', path: '/raid-logs/log/wod/295450', clicks: ['[role="tab"]:text-is("Healing")'], wide: true },
  { name: 'state-raid-log-interrupts', path: '/raid-logs/log/tauri/1705316' },
  { name: 'state-raid-logs-character-class', path: '/gankuh-evermoon/raids?difficulty=mythic&metric=dps&compare=class' },
  { name: 'state-raid-logs-character-tank', path: '/bobabrew-evermoon/raids?difficulty=mythic&metric=dps&compare=tank' },
  { name: 'state-raid-logs-character-predict', path: '/gankuh-evermoon/raids?difficulty=mythic&metric=dps&predict=1', clicks: ['button.detail-toggle >> nth=0'] },
  { name: 'state-raid-logs-stats-performance', path: '/raid-logs/stats?view=performance&role=healer' },
  { name: 'state-raid-logs-stats-role-menu', path: '/raid-logs/stats?role=ranged', clicks: ['#raidSpecChartRoleTrigger'] },
  { name: 'state-raid-logs-boss-hps-class', path: '/raid-logs/boss/xavius?difficulty=mythic&tab=hps&class=5' },
  { name: 'state-raid-logs-boss-ranged', path: '/raid-logs/boss/xavius?difficulty=mythic&tab=ranged' },
  { name: 'state-raid-logs-boss-melee-class', path: '/raid-logs/boss/nythendra?difficulty=heroic&tab=melee&class=7' },
  { name: 'state-raid-logs-boss-tank', path: '/raid-logs/boss/xavius?difficulty=mythic&role=tank' },
  { name: 'state-raid-logs-boss-role-menu', path: '/raid-logs/boss/xavius?difficulty=mythic', clicks: ['#raidBossRoleTrigger'] },
  { name: 'state-raid-logs-guilds-filtered', path: '/raid-logs/guilds?difficulty=heroic&realm=evermoon&faction=horde' },
  { name: 'state-raid-logs-guilds-all-groups', path: '/raid-logs/guilds?difficulty=heroic&groups=all&page=2' },
  { name: 'state-raid-logs-guild-history-page', path: '/raid-logs/guild/evermoon/Competence%20Optional?difficulty=mythic&page=2' },
  { name: 'state-raid-logs-talents-role', path: '/raid-logs/talents?difficulty=heroic&role=healer' },
  { name: 'state-raid-logs-talents-role-menu', path: '/raid-logs/talents?difficulty=mythic&role=melee', clicks: ['#talentRoleTrigger'] },
  { name: 'state-raid-logs-trinkets-class-boss', path: '/raid-logs/trinkets?difficulty=heroic&boss=ursoc&class=5' },
  { name: 'state-raid-logs-trinkets-spec-boss', path: '/raid-logs/trinkets?difficulty=heroic&boss=xavius&spec=105' },
  { name: 'state-raid-logs-trinkets-spec-menu', path: '/raid-logs/trinkets?difficulty=mythic&class=8', clicks: ['#trinketSpecTrigger'] },
  { name: 'state-raid-logs-trinkets-boss-menu', path: '/raid-logs/trinkets?difficulty=mythic&spec=63', clicks: ['#trinketBossTrigger'] },
  { name: 'state-raid-logs-traits-healers-heroic', path: '/raid-logs/traits?difficulty=heroic&role=healer' },
  { name: 'state-raid-logs-traits-spec', path: '/raid-logs/traits?spec=103' },
  { name: 'state-raid-logs-traits-spec-menu', path: '/raid-logs/traits', clicks: ['#traitSpecTrigger'] },
  { name: 'state-raid-logs-loot-boss-mythic', path: '/raid-logs/loot?difficulty=mythic&boss=xavius' },
  { name: 'state-raid-logs-loot-trinkets', path: '/raid-logs/loot?difficulty=mythic&type=trinket' },
  { name: 'state-raid-logs-loot-all', path: '/raid-logs/loot', clicks: ['.gear .show-more', '.other .show-more'] },
  { name: 'state-raid-logs-loot-type-menu', path: '/raid-logs/loot?type=relic', clicks: ['#lootTypeTrigger'] },
  { name: 'state-raid-logs-boss-latest-invalid', path: '/raid-logs/boss/cenarius?difficulty=mythic&tab=latest' },
  { name: 'state-raid-logs-character-invalid', path: '/misiekwariat-evermoon/raids?difficulty=mythic&metric=dps' },
  { name: 'state-stats-realm-level', path: '/stats?realm=tauri&level=all' },

  { name: 'state-loading-mythic-plus', path: '/mythic-plus', hold: ['mythic-plus-data/index\\.json'] },
  { name: 'state-loading-mythic-plus-runs', path: '/mythic-plus', hold: ['mythic-plus-data/(?!index)'] },
  { name: 'state-loading-mythic-plus-tier-list', path: '/mythic-plus/tier-list', hold: ['mythic-plus-data/'] },
  { name: 'state-error-mythic-plus-stats', path: '/mythic-plus/stats', fail: ['mythic-plus-data/'] },
  { name: 'state-error-mythic-plus-profile', path: '/pashao-evermoon/mythic-plus', fail: ['mythic-plus-data/'] },
  { name: 'state-loading-raid-logs', path: '/raid-logs', hold: ['raid-log-data/index\\.json'] },
  { name: 'state-error-rare-item-findings', path: '/k7m2q9v4x8p3n6z/new-findings', fail: ['RareItemFindings\\.json'] },
  { name: 'state-loading-rare-mounts', path: '/a1e0d70a-aab3-42da-8aac-d2c3a755d459', hold: ['RareMounts\\.json'] },
  { name: 'state-error-rare-mounts', path: '/a1e0d70a-aab3-42da-8aac-d2c3a755d459', fail: ['RareMounts\\.json'] },
  { name: 'state-error-raid-logs-leaderboard', path: '/raid-logs/leaderboard', fail: ['raid-log-data/'] },
  { name: 'state-error-raid-logs-character', path: '/gankuh-evermoon/raids?difficulty=mythic', fail: ['-mythic\\.json'] },
  { name: 'state-loading-raid-logs-talents-rosters', path: '/raid-logs/talents', hold: ['-mythic\\.json'] },
  { name: 'state-loading-raid-logs-trinkets-rosters', path: '/raid-logs/trinkets', hold: ['-mythic\\.json'] },
  { name: 'state-loading-raid-logs-traits', path: '/raid-logs/traits', hold: ['raid-traits\\.snapshot\\.json'] },
  { name: 'state-error-raid-logs-traits', path: '/raid-logs/traits', fail: ['raid-traits\\.snapshot\\.json'] },
  { name: 'state-loading-raid-logs-loot', path: '/raid-logs/loot', hold: ['raid-loot\\.snapshot\\.json'] },
  { name: 'state-error-raid-logs-loot', path: '/raid-logs/loot', fail: ['raid-loot\\.snapshot\\.json'] },
  { name: 'state-loading-raid-logs-guilds-all-groups', path: '/raid-logs/guilds?groups=all', hold: ['-mythic\\.json'] },
  { name: 'state-loading-ladder', path: '/', hold: ['players\\.(head\\.)?snapshot\\.json'] },
  { name: 'state-loading-top-gainers', path: '/top-gainers', hold: ['players\\.history\\.snapshot\\.json'] },
  { name: 'state-loading-rated-battleground', path: '/rated-battleground', hold: ['rated-battlegrounds\\.json'] },
  { name: 'state-loading-mythic-plus-profile', path: '/pashao-evermoon/mythic-plus', hold: ['mythic-plus-data/'] },
  { name: 'state-loading-raid-logs-boss', path: '/raid-logs/boss/xavius?difficulty=mythic', hold: ['raid-log-data/'] },
  { name: 'state-loading-raid-logs-stats', path: '/raid-logs/stats', hold: ['raid-log-data/'] },
  { name: 'state-loading-raid-logs-damage-healing', path: '/raid-logs/damage-healing', hold: ['raid-log-data/'] },
  { name: 'state-error-raid-log', path: '/raid-logs/log/tauri/1684762', fail: ['raid-log-data/'] },
  { name: 'state-error-arena', path: '/arena', fail: ['arena-ladder-2v2\\.json'] },
  { name: 'state-loading-arena-stats', path: '/arena/stats', hold: ['arena-ladder-2v2\\.json'] },
  { name: 'state-error-arena-stats', path: '/arena/stats', fail: ['arena-ladder-2v2\\.json'] },
  { name: 'state-loading-arena-character', path: '/diaara-evermoon/pvp', hold: ['arena-characters/'] },
  { name: 'state-error-arena-character', path: '/diaara-evermoon/pvp', fail: ['arena-characters/'] },
  { name: 'state-loading-stats', path: '/stats', hold: ['stats\\.snapshot\\.json'] },
  { name: 'state-error-stats', path: '/stats', fail: ['stats\\.snapshot\\.json'] },
  { name: 'state-loading-hall-of-fame', path: '/hall-of-fame', hold: ['hall-of-fame\\.snapshot\\.json'] },
  { name: 'state-error-hall-of-fame', path: '/hall-of-fame', fail: ['hall-of-fame\\.snapshot\\.json'] },
  { name: 'state-error-ladder', path: '/', fail: ['players\\.(head\\.)?snapshot\\.json'] }
];

export const VISUAL_VIEWPORTS: ReadonlyArray<{ readonly name: ViewportName; readonly width: number; readonly height: number }> = [
  { name: 'phone', width: 360, height: 780 },
  { name: 'desktop', width: 1280, height: 900 }
];

export const PHONE_WIDTHS: readonly number[] = [320, 360, 390, 412];

const WIDE_WIDTHS: readonly number[] = [641, 768, 1280];

export const widePageWidths = ({ wide }: VisualPage): readonly number[] => (typeof wide === 'object' ? wide : wide ? WIDE_WIDTHS : []);

export const LEFT_COLUMNS: readonly string[] = [
  'Character', 'Name', 'Player', 'Guild', 'Guild or group', 'Realm', 'Race / class', 'Spec',
  'Boss', 'Dungeon', 'Battleground', 'Mount', 'Trinket', 'Pair', 'Build', 'Rare finds',
  'Item', 'Type', 'Drop chance', 'Of all gear', 'Last dropped',
  'Date', 'Reached', 'First kill', 'Completed', 'Runs played',
  'Talents', 'Trinkets', 'Affixes', 'Legendaries'
];

export const CENTRED_COLUMNS: readonly string[] = [
  '#', 'Item level', 'Ilvl', 'Avg ilvl', 'Median ilvl', 'Traits', 'Avg traits', 'Median traits', 'AK',
  'Kill', 'Kills', 'Wipes', 'Deaths', 'Players', 'Characters', 'Time', 'Fastest', 'Clear time', 'Per second', 'HPS', 'Overhealing',
  'Score', 'M+ score', 'Mythic raid score', 'Points', 'Overall', 'Level', 'Runs', 'Timed', 'Top 10%', 'Beats', 'Of best',
  'Games', 'Wins', 'Losses', 'Win rate', 'Rating', 'Matches', 'Share', 'Average', 'Range', 'MMR', 'Honor',
  'Dropped', 'Odds', 'Items',
  'Played', 'Per day', 'Pieces', 'Found', 'Owners', 'Mounts', 'Appearances', 'Honorable kills', 'Time played'
];

export const SIDEWAYS_BY_DESIGN: ReadonlyArray<{ readonly selector: string; readonly reason: string; readonly phonesOnly?: boolean }> = [
  { selector: 'app-rated-battleground-page .match-tabs', reason: 'a swipe strip of match cards; the next card peeks in' },
  { selector: 'app-rated-battleground-page .activity-chart', reason: 'a day-by-day season chart that opens on the latest day' },
  { selector: 'app-mythic-plus-stats-page .chart-scroll', reason: 'a day-by-day runs chart that opens on the latest day; from 641 px it fits its card', phonesOnly: true },
  { selector: 'app-raid-race-page .timeline-scroll', reason: 'a raid race timeline, 18:00 to 22:00, scrolled by hand or played back' }
];
