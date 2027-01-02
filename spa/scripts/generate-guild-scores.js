const fs = require("node:fs");
const path = require("node:path");
const { nameKey } = require("./generate-character-summaries");

const SRC_DIR = path.join(__dirname, "..", "src");
const OUTPUT_DIR = path.join(SRC_DIR, "assets", "data", "guild-scores");
const FILE_VERSION = 1;

function memberScores(character) {
  const { mythicPlus, raid } = character ?? {};
  return {
    ...(mythicPlus && { mythicPlus: mythicPlus.score }),
    ...(raid?.score !== undefined && { raid: { score: raid.score, difficulty: raid.difficulty, role: raid.role } }),
  };
}

function buildGuildScores({ guild, players }, { meta, characters, scoreTiers }) {
  const byKey = new Map(characters.map((character) => [nameKey(character.realm, character.name), character]));
  return {
    v: FILE_VERSION,
    mythicPlusTiers: scoreTiers.mythicPlus,
    difficulties: meta.raid.difficulties.map((difficulty) => ({ ...difficulty, tiers: scoreTiers.raid[difficulty.slug] ?? {} })),
    players: Object.fromEntries(players
      .map(({ name }) => [name, memberScores(byKey.get(nameKey(guild.realm, name)))])
      .filter(([, scores]) => Object.keys(scores).length > 0)),
  };
}

function generateGuildScores(summaries, { srcDir = SRC_DIR, outputDir = OUTPUT_DIR } = {}) {
  const rosterDir = path.join(srcDir, "guild-analysis");
  const files = fs.readdirSync(rosterDir).filter((file) => file.endsWith(".json"));

  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  let totalBytes = 0;
  for (const file of files) {
    const roster = JSON.parse(fs.readFileSync(path.join(rosterDir, file), "utf8"));
    const content = JSON.stringify(buildGuildScores(roster, summaries));
    fs.writeFileSync(path.join(outputDir, file), content);
    totalBytes += Buffer.byteLength(content);
  }

  console.log(`Generated ${path.relative(process.cwd(), outputDir)} (${files.length} guilds, ${(totalBytes / 1024).toFixed(0)} kB)`);
}

module.exports = { buildGuildScores, generateGuildScores };
