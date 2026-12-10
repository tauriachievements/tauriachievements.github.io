const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");

const SRC_DIR = path.join(__dirname, "..", "src");
const SEALED_DIR = path.join(SRC_DIR, "hall-of-fame-seasons");
const OUTPUT_PATH = path.join(SRC_DIR, "assets", "data", "hall-of-fame.snapshot.json");
const FILE_VERSION = 1;
const ARENA_BRACKETS = ["2v2", "3v3"];
const RAID_DIFFICULTY = "mythic";

function readJson(dir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dir, relativePath), "utf8"));
}

function loadModules() {
  return Promise.all([
    importAppModule("features/mythic-plus/mythic-plus.ts"),
    importAppModule("features/mythic-plus/mythic-plus-seasons.ts"),
    importAppModule("features/raids/raid-logs.ts"),
    importAppModule("features/raids/raid-scores.ts"),
    importAppModule("features/raids/raid-tier-list.ts"),
    importAppModule("features/raids/raid-clears.ts"),
    importAppModule("features/pvp/arena-games.ts"),
  ]).then(([mythicPlus, seasons, raidLogs, raidScores, tierList, raidClears, arena]) => ({
    mythicPlus,
    seasons,
    raidLogs,
    raidScores,
    tierList,
    raidClears,
    arena,
  }));
}

function mythicPlusChampions(srcDir, { mythicPlus }) {
  const index = readJson(srcDir, `${mythicPlus.MYTHIC_PLUS_DATA_DIR}/index.json`);
  const decode = mythicPlus.createRunDecoder(index);
  const runs = index.dungeons
    .filter((dungeon) => fs.existsSync(path.join(srcDir, mythicPlus.MYTHIC_PLUS_DATA_DIR, `${dungeon.id}.json`)))
    .flatMap((dungeon) => decode(readJson(srcDir, `${mythicPlus.MYTHIC_PLUS_DATA_DIR}/${dungeon.id}.json`)));
  const champions = mythicPlus.specChampions(mythicPlus.splitInvalidRuns(runs).runs).map(({ spec, champions: players }) => ({
    spec: spec.id,
    champions: players.map(({ member, score }) => ({
      name: member.name,
      realm: member.realm,
      guild: member.guild ?? "",
      classId: member.class,
      score,
    })),
  }));
  return { index, champions };
}

function guildEntry(guild) {
  return { name: guild.name, realm: guild.realm, faction: guild.faction };
}

function logEntry(kill) {
  return { realm: kill.realm, logId: kill.logId };
}

function speedRecords(index, difficulty, { raidClears }) {
  const { clear, bosses } = raidClears.guildSpeedRecords(index, difficulty);
  return {
    ...(clear
      ? {
          fastestClear: {
            guild: guildEntry(clear.guild),
            clearMs: clear.clearMs,
            wipes: clear.wipes,
            endedAt: new Date(clear.endedAt).toISOString(),
            log: logEntry(clear.last),
          },
        }
      : {}),
    bosses: bosses.map(({ boss, kill }) => ({
      name: boss.name,
      portrait: boss.portrait,
      ...(kill
        ? {
            fastest: {
              guild: guildEntry(kill.guild),
              fightMs: kill.fightMs,
              killedAt: new Date(kill.killedAt).toISOString(),
              log: logEntry(kill),
            },
          }
        : {}),
    })),
  };
}

function raidChampions(srcDir, modules) {
  const { raidLogs, raidScores, tierList } = modules;
  const file = readJson(srcDir, `${raidLogs.RAID_LOGS_DATA_DIR}/index.json`);
  const index = raidLogs.decodeIndex(file);
  const difficulty = index.difficulties.find((entry) => entry.slug === RAID_DIFFICULTY);
  if (!difficulty) {
    return { generatedAt: file.generatedAt };
  }

  const bossKills = index.bosses.map((boss) => {
    const bossFile = raidLogs.bossFilePath(boss, difficulty);
    return fs.existsSync(path.join(srcDir, bossFile))
      ? raidLogs
          .decodeBossFile(readJson(srcDir, bossFile), boss, difficulty, index.specs, index.invalidLogs)
          .filter((kill) => kill.invalid === undefined)
      : [];
  });
  const scores = raidScores.scoresBySpec(index.bosses, bossKills);
  const champions = raidScores.specChampions(scores).map(({ spec, champions: scores }) => ({
    spec: spec.id,
    champions: scores.map(({ character, score }) => ({
      name: character.name,
      realm: character.realm,
      guild: character.guild,
      classId: character.classId,
      score,
    })),
  }));
  const specOrder = tierList.TIER_LIST_ROLES.flatMap(({ role }) => tierList.tierListOrder(scores, role));
  return {
    generatedAt: file.generatedAt,
    raid: {
      name: index.raid.name,
      difficulty: difficulty.name,
      difficultySlug: difficulty.slug,
      ...speedRecords(index, difficulty, modules),
      specOrder,
      champions,
    },
  };
}

function arenaTitles(srcDir, { arena }) {
  return ARENA_BRACKETS.map((bracket) => {
    const ladder = readJson(srcDir, arena.getArenaLadderFile(bracket));
    const { title, holders } = arena.topTitleHolders(ladder.players, bracket);
    return {
      generatedAt: ladder.generatedAt,
      entry: {
        bracket,
        title: title.name,
        holders: holders.map((row) => ({
          name: row.name,
          realm: row.realm,
          guild: row.guild,
          classId: row.class,
          spec: row.spec,
          rating: row.rating,
          wins: row.wins,
          games: row.games,
        })),
      },
    };
  });
}

function newest(timestamps) {
  return timestamps
    .filter((timestamp) => timestamp && !Number.isNaN(Date.parse(timestamp)))
    .reduce((latest, timestamp) => (latest === undefined || Date.parse(timestamp) > Date.parse(latest) ? timestamp : latest), undefined);
}

async function buildLiveSeason(srcDir = SRC_DIR) {
  const modules = await loadModules();
  const mythicPlus = mythicPlusChampions(srcDir, modules);
  const raid = raidChampions(srcDir, modules);
  const arena = arenaTitles(srcDir, modules);
  const { season } = mythicPlus.index;

  return {
    id: season.id,
    name: modules.seasons.seasonName(season),
    startDate: season.startDate,
    generatedAt: newest([mythicPlus.index.generatedAt, raid.generatedAt, ...arena.map((entry) => entry.generatedAt)]),
    mythicPlus: mythicPlus.champions,
    ...(raid.raid ? { raid: raid.raid } : {}),
    arena: arena.map((entry) => entry.entry),
  };
}

function combineSeasons(live, sealed) {
  const seasons = sealed.some((season) => season.id === live.id) ? [...sealed] : [live, ...sealed];
  return seasons.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

function readSealedSeasons(sealedDir) {
  if (!fs.existsSync(sealedDir)) {
    return [];
  }
  return fs
    .readdirSync(sealedDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => readJson(sealedDir, name));
}

async function generateHallOfFame({ srcDir = SRC_DIR, sealedDir = SEALED_DIR, outputPath = OUTPUT_PATH } = {}) {
  const seasons = combineSeasons(await buildLiveSeason(srcDir), readSealedSeasons(sealedDir));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const content = JSON.stringify({ version: FILE_VERSION, seasons });
  fs.writeFileSync(outputPath, content);
  const sizeKb = (Buffer.byteLength(content) / 1024).toFixed(1);
  console.log(`Generated ${path.relative(process.cwd(), outputPath)} (${sizeKb} kB, ${seasons.length} season${seasons.length === 1 ? "" : "s"})`);
}

async function sealHallOfFameSeason({ srcDir = SRC_DIR, sealedDir = SEALED_DIR, now = new Date() } = {}) {
  const live = await buildLiveSeason(srcDir);
  const file = path.join(sealedDir, `${live.id}.json`);
  if (fs.existsSync(file)) {
    throw new Error(`${live.name} (${live.id}) is already sealed in ${file}`);
  }

  fs.mkdirSync(sealedDir, { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ ...live, sealedAt: now.toISOString() }, null, 2)}\n`);
  return file;
}

if (require.main === module) {
  const run = process.argv.includes("--seal")
    ? sealHallOfFameSeason().then((file) => console.log(`Sealed the season into ${file}`))
    : generateHallOfFame();
  run.catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { buildLiveSeason, combineSeasons, generateHallOfFame, sealHallOfFameSeason };
