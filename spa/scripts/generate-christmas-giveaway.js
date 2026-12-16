const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const { readCountedBossKills } = require("./raid-log-files");

const SRC_DIR = path.join(__dirname, "..", "src");
const GIVEAWAY_FILE = "christmas-giveaway.json";
const OUTPUT_PATH = path.join(SRC_DIR, "assets", "data", "christmas-giveaway.snapshot.json");
const FILE_VERSION = 1;
const RAID_DIFFICULTY = "mythic";

function readJson(dir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dir, relativePath), "utf8"));
}

function characterLookupKey(name, realm) {
  return `${realm}/${name}`.toLocaleLowerCase("en");
}

function readGiveawayExport(srcDir) {
  return fs.existsSync(path.join(srcDir, GIVEAWAY_FILE))
    ? readJson(srcDir, GIVEAWAY_FILE)
    : { characters: [] };
}

function mythicPlusScores(srcDir, mythicPlus) {
  const index = readJson(srcDir, `${mythicPlus.MYTHIC_PLUS_DATA_DIR}/index.json`);
  const scores = new Map();
  index.players.forEach(([name, realm], position) => {
    const entry = index.scores?.[position];
    if (entry?.length) {
      scores.set(characterLookupKey(name, realm), entry[0]);
    }
  });
  return { generatedAt: index.generatedAt, scores };
}

function raidScores(srcDir, raidLogs, raidScoring) {
  const { file, index, difficulty, bossKills } = readCountedBossKills(srcDir, raidLogs, RAID_DIFFICULTY);
  if (!difficulty) {
    return { generatedAt: file.generatedAt, scores: new Map() };
  }

  const scores = new Map(
    [...raidScoring.scoresInPlayedRole(index.bosses, bossKills).values()].map((entry) => [
      characterLookupKey(entry.character.name, entry.character.realm),
      entry,
    ]),
  );
  return { generatedAt: file.generatedAt, raid: { name: index.raid.name, difficulty: difficulty.name }, scores };
}

function giveawayRow(character, mythicPlus, raid) {
  if (character.notFound) {
    return { name: character.name, realm: character.realm, notFound: true };
  }

  const key = characterLookupKey(character.name, character.realm);
  const mythicPlusScore = mythicPlus.scores.get(key);
  const raidScore = raid.scores.get(key);
  return {
    name: character.name,
    realm: character.realm,
    classId: character.class,
    guild: character.guild,
    achievementPoints: character.achievementPoints,
    honorableKills: character.honorableKills,
    ...(mythicPlusScore !== undefined ? { mythicPlusScore } : {}),
    ...(raidScore ? { raidScore: raidScore.score, raidRole: raidScore.role } : {}),
    ...(character.rating2v2 !== undefined ? { rating2v2: character.rating2v2 } : {}),
  };
}

function newest(timestamps) {
  return timestamps
    .filter((timestamp) => timestamp && !Number.isNaN(Date.parse(timestamp)))
    .reduce((latest, timestamp) => (latest === undefined || Date.parse(timestamp) > Date.parse(latest) ? timestamp : latest), undefined);
}

async function buildGiveaway(srcDir = SRC_DIR) {
  const [mythicPlusModule, raidLogs, raidScoring] = await Promise.all([
    importAppModule("features/mythic-plus/mythic-plus.ts"),
    importAppModule("features/raids/raid-logs.ts"),
    importAppModule("features/raids/raid-scores.ts"),
  ]);
  const giveaway = readGiveawayExport(srcDir);
  const mythicPlus = mythicPlusScores(srcDir, mythicPlusModule);
  const raid = raidScores(srcDir, raidLogs, raidScoring);

  return {
    version: FILE_VERSION,
    generatedAt: newest([giveaway.generatedAt, mythicPlus.generatedAt, raid.generatedAt]),
    ...(raid.raid ? { raid: raid.raid } : {}),
    characters: giveaway.characters.map((character) => giveawayRow(character, mythicPlus, raid)),
  };
}

async function generateChristmasGiveaway({ srcDir = SRC_DIR, outputPath = OUTPUT_PATH } = {}) {
  const giveaway = await buildGiveaway(srcDir);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const content = JSON.stringify(giveaway);
  fs.writeFileSync(outputPath, content);
  const count = giveaway.characters.length;
  console.log(`Generated ${path.relative(process.cwd(), outputPath)} (${count} character${count === 1 ? "" : "s"})`);
}

if (require.main === module) {
  generateChristmasGiveaway().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { buildGiveaway, generateChristmasGiveaway };
