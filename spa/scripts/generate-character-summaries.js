const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const { fnv1a } = require("./generate-arena-characters");
const { newest } = require("./generate-hall-of-fame");
const { rankPlaces, sortByAchievementPoints } = require("./player-ranking");
const { readCountedBossKills } = require("./raid-log-files");

const SRC_DIR = path.join(__dirname, "..", "src");
const OUTPUT_DIR = path.join(SRC_DIR, "assets", "data", "characters");
const FILE_VERSION = 1;
const ARENA_BRACKETS = ["2v2", "3v3"];

function readJson(dir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dir, relativePath), "utf8"));
}

function nameKey(realm, name) {
  return `${realm}/${name.toLowerCase()}`;
}

function bucketOf(realm, name) {
  return (fnv1a(nameKey(realm, name)) & 0xff).toString(16).padStart(2, "0");
}

function loadModules() {
  return Promise.all([
    importAppModule("features/mythic-plus/mythic-plus.ts"),
    importAppModule("features/mythic-plus/mythic-plus-activity.ts"),
    importAppModule("features/mythic-plus/mythic-plus-seasons.ts"),
    importAppModule("features/raids/raid-logs.ts"),
    importAppModule("features/raids/raid-scores.ts"),
    importAppModule("features/pvp/arena-games.ts"),
    importAppModule("shared/score-quality.ts"),
  ]).then(([mythicPlus, activity, seasons, raidLogs, raidScores, arena, scoreQuality]) => ({
    mythicPlus,
    activity,
    seasons,
    raidLogs,
    raidScores,
    arena,
    scoreQuality,
  }));
}

class Characters {
  constructor() {
    this.byKey = new Map();
  }

  entry(identity) {
    const key = nameKey(identity.realm, identity.name);
    let entry = this.byKey.get(key);
    if (!entry) {
      entry = { ...identity };
      this.byKey.set(key, entry);
    }
    return entry;
  }

  get(realm, name) {
    return this.byKey.get(nameKey(realm, name));
  }

  values() {
    return [...this.byKey.values()];
  }
}

function addRaid(characters, srcDir, { raidLogs, raidScores, scoreQuality }) {
  const file = readJson(srcDir, `${raidLogs.RAID_LOGS_DATA_DIR}/index.json`);
  const index = raidLogs.decodeIndex(file);
  const easiestFirst = index.difficulties.filter((difficulty) => difficulty.kills > 0);
  const scoreTiers = {};

  for (const difficulty of easiestFirst) {
    const { bossKills } = readCountedBossKills(srcDir, raidLogs, difficulty.slug);
    const killed = new Map();
    bossKills.forEach((kills, boss) => {
      for (const member of kills.flatMap((kill) => kill.members)) {
        if (member.character.former) {
          continue;
        }
        const key = raidLogs.characterKey(member.character);
        const entry = killed.get(key) ?? { character: member.character, bosses: new Set() };
        entry.bosses.add(boss);
        killed.set(key, entry);
      }
    });

    const played = raidScores.scoresInPlayedRole(index.bosses, bossKills);
    const ranked = new Map();
    const standingIn = (role, key) => {
      if (!ranked.has(role)) {
        const list = raidScores.rankScores(raidScores.scoreCharacters(index.bosses, bossKills, role));
        ranked.set(role, { size: list.length, byKey: new Map(list.map((entry) => [raidLogs.characterKey(entry.character), entry])) });
      }
      const { size, byKey } = ranked.get(role);
      const entry = byKey.get(key);
      return entry && { score: entry.score, rank: entry.rank, ranked: size };
    };

    for (const [key, { character, bosses }] of killed) {
      const entry = characters.entry(identityOf(character));
      entry.raid = entry.raid ?? { kills: {} };
      entry.raid.kills[difficulty.slug] = bosses.size;
      const role = played.get(key)?.role;
      const standing = role && standingIn(role, key);
      if (standing) {
        Object.assign(entry.raid, { difficulty: difficulty.slug, role, ...standing });
      }
    }

    scoreTiers[difficulty.slug] = Object.fromEntries([...ranked].map(([role, { byKey }]) =>
      [role, scoreQuality.scoreTiers([...byKey.values()].map((entry) => entry.score))]));
  }

  return {
    generatedAt: file.generatedAt,
    raid: {
      name: index.raid.name,
      bosses: index.bosses.length,
      difficulties: [...easiestFirst].reverse().map(({ slug, name, shortName }) => ({ slug, name, shortName })),
    },
    scoreTiers,
  };
}

function identityOf(character) {
  return {
    name: character.name,
    realm: character.realm,
    classId: character.classId,
    race: character.race,
    gender: character.gender,
    guild: character.guild ?? "",
  };
}

function addMythicPlus(characters, srcDir, { mythicPlus, activity, seasons }) {
  const index = readJson(srcDir, `${mythicPlus.MYTHIC_PLUS_DATA_DIR}/index.json`);
  const decode = mythicPlus.createRunDecoder(index);
  const runs = mythicPlus.splitInvalidRuns(index.dungeons
    .filter((dungeon) => fs.existsSync(path.join(srcDir, mythicPlus.MYTHIC_PLUS_DATA_DIR, `${dungeon.id}.json`)))
    .flatMap((dungeon) => decode(readJson(srcDir, `${mythicPlus.MYTHIC_PLUS_DATA_DIR}/${dungeon.id}.json`)))).runs;

  const timers = activity.dungeonTimers(index.dungeons);
  const bestKeys = new Map();
  for (const run of runs) {
    const timed = activity.isTimed(run, timers);
    for (const member of run.roster) {
      const key = nameKey(member.realm, member.name);
      const best = bestKeys.get(key);
      if (!best || timed > best.timed || (timed === best.timed && run.keyLevel > best.level)) {
        bestKeys.set(key, { level: run.keyLevel, dungeon: run.dungeon, timed });
      }
    }
  }

  const ranking = mythicPlus.rankPlayers(runs);
  const realmStandings = new Map();
  for (const realm of new Set(ranking.map((player) => player.member.realm))) {
    const players = ranking.filter((player) => player.member.realm === realm);
    const ranks = mythicPlus.playerRanks(players);
    players.forEach((player, position) => realmStandings.set(player.key, { rank: ranks[position], total: players.length }));
  }
  const overallRanks = mythicPlus.playerRanks(ranking);

  ranking.forEach((player, position) => {
    const { member } = player;
    const overall = { rank: overallRanks[position], total: ranking.length };
    const realm = realmStandings.get(player.key);
    const entry = characters.entry({
      name: member.name,
      realm: member.realm,
      classId: member.class,
      race: member.race,
      gender: member.gender,
      guild: member.guild ?? "",
    });
    entry.mythicPlus = {
      score: player.score,
      rank: overall.rank,
      ranked: overall.total,
      realmRank: realm.rank,
      realmRanked: realm.total,
      key: bestKeys.get(nameKey(member.realm, member.name)),
    };
  });

  return {
    generatedAt: index.generatedAt,
    season: { name: seasons.seasonName(index.season) },
    dungeons: Object.fromEntries(index.dungeons.map((dungeon) => [dungeon.id, dungeon.name])),
    scoreTiers: mythicPlus.seasonScoreColors(index).tiers,
  };
}

function addArena(characters, srcDir, { arena }) {
  return ARENA_BRACKETS.map((bracket) => {
    const ladder = readJson(srcDir, arena.getArenaLadderFile(bracket));
    const rows = arena.sortArenaRows(arena.toArenaRows(ladder.players, arena.DEFAULT_MIN_GAMES), "rating", "desc");
    const ranks = arena.arenaRanks(rows, "rating");
    rows.forEach((row, position) => {
      const entry = characters.entry({
        name: row.name,
        realm: row.realm,
        classId: row.class,
        race: row.race,
        gender: row.gender,
        guild: row.guild ?? "",
      });
      entry.arena = entry.arena ?? {};
      entry.arena[bracket] = { rating: row.rating, rank: ranks[position], ranked: rows.length, wins: row.wins, games: row.games };
    });
    return ladder.generatedAt;
  });
}

function addLadder(characters, ladderPlayers) {
  const ranked = sortByAchievementPoints(ladderPlayers);
  const ranks = rankPlaces(ranked, "achievementPoints");
  ranked.forEach((player, position) => {
    const entry = characters.get(player.realm, player.name);
    if (!entry) {
      return;
    }
    Object.assign(entry, {
      name: player.name,
      classId: player.playerClass,
      race: player.race,
      gender: player.gender,
      guild: player.guild ?? "",
      ladder: { points: player.achievementPoints, rank: ranks[position], ranked: ranked.length },
    });
  });
}

async function buildCharacterSummaries(srcDir = SRC_DIR, ladderPlayers = []) {
  const modules = await loadModules();
  const characters = new Characters();
  const raid = addRaid(characters, srcDir, modules);
  const mythicPlus = addMythicPlus(characters, srcDir, modules);
  const arena = addArena(characters, srcDir, modules);
  addLadder(characters, ladderPlayers);

  return {
    meta: {
      generatedAt: newest([raid.generatedAt, mythicPlus.generatedAt, ...arena]),
      raid: raid.raid,
      season: mythicPlus.season,
      dungeons: mythicPlus.dungeons,
    },
    characters: characters.values(),
    scoreTiers: { mythicPlus: mythicPlus.scoreTiers, raid: raid.scoreTiers },
  };
}

async function generateCharacterSummaries(ladderPlayers, { srcDir = SRC_DIR, outputDir = OUTPUT_DIR } = {}) {
  const summaries = await buildCharacterSummaries(srcDir, ladderPlayers);
  const { meta, characters } = summaries;
  const buckets = new Map();
  for (const character of characters) {
    const bucket = bucketOf(character.realm, character.name);
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), character]);
  }

  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  let totalBytes = 0;
  let largestBytes = 0;
  for (const [bucket, entries] of buckets) {
    const content = JSON.stringify({ v: FILE_VERSION, ...meta, characters: entries });
    fs.writeFileSync(path.join(outputDir, `${bucket}.json`), content);
    totalBytes += Buffer.byteLength(content);
    largestBytes = Math.max(largestBytes, Buffer.byteLength(content));
  }

  console.log(`Generated ${path.relative(process.cwd(), outputDir)} (${characters.length} characters in ${buckets.size} files, ${(totalBytes / 1024).toFixed(0)} kB, largest ${(largestBytes / 1024).toFixed(1)} kB)`);
  return summaries;
}

module.exports = { bucketOf, buildCharacterSummaries, generateCharacterSummaries, nameKey };
