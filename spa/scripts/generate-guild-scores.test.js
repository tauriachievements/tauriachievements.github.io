const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildCharacterSummaries } = require("./generate-character-summaries");
const { buildGuildScores, generateGuildScores } = require("./generate-guild-scores");
const { sourceDir, tempDir, writeJson } = require("./source-data.fixture");

function summaries(characters, scoreTiers = { raid: {} }) {
  return { characters, scoreTiers };
}

function roster(realm, ...names) {
  return { guild: { name: "Skill Issue", realm, faction: "Horde" }, players: names.map((name) => ({ name })) };
}

test("buildGuildScores gives each member the Mythic+ and raid scores of their character overview", () => {
  const characters = [
    { name: "Arokh", realm: "Evermoon", mythicPlus: { score: 1304.4, rank: 484 }, raid: { kills: { mythic: 7 }, difficulty: "mythic", role: "dps", score: 4914, rank: 30 } },
    { name: "Keys", realm: "Evermoon", mythicPlus: { score: 900, rank: 2000 } },
    { name: "Raider", realm: "Evermoon", raid: { kills: { mythic: 1 }, difficulty: "mythic", role: "tank", score: 2000, rank: 90 } },
  ];

  assert.deepEqual(buildGuildScores(roster("Evermoon", "Arokh", "Keys", "Raider"), summaries(characters)).players, {
    Arokh: { mythicPlus: 1304.4, raid: { score: 4914, role: "dps" } },
    Keys: { mythicPlus: 900 },
    Raider: { raid: { score: 2000, role: "tank" } },
  });
});

test("buildGuildScores leaves out a raid score from an easier difficulty than Mythic", () => {
  const characters = [
    { name: "Heroic", realm: "Evermoon", mythicPlus: { score: 900 }, raid: { kills: { heroic: 7 }, difficulty: "heroic", role: "dps", score: 6000 } },
    { name: "Normal", realm: "Evermoon", raid: { kills: { normal: 7 }, difficulty: "normal", role: "dps", score: 6000 } },
  ];

  assert.deepEqual(buildGuildScores(roster("Evermoon", "Heroic", "Normal"), summaries(characters)).players, { Heroic: { mythicPlus: 900 } });
});

test("buildGuildScores matches the guild's realm and any case, and leaves out members without a score", () => {
  const characters = [
    { name: "Sósa", realm: "Evermoon", mythicPlus: { score: 100 } },
    { name: "Twin", realm: "Tauri", mythicPlus: { score: 200 } },
    { name: "Unscored", realm: "Evermoon", raid: { kills: { mythic: 1 } } },
    { name: "Gladiator", realm: "Evermoon", arena: { "2v2": { rating: 2800 } } },
  ];

  assert.deepEqual(
    buildGuildScores(roster("Evermoon", "SÓSA", "Twin", "Unscored", "Gladiator", "Nobody"), summaries(characters)).players,
    { "SÓSA": { mythicPlus: 100 } },
  );
});

test("buildGuildScores carries the leaderboards' colour stops, the Mythic raid's per role", () => {
  const scoreTiers = { mythicPlus: [1, 2, 3], raid: { mythic: { dps: [4, 5, 6] }, heroic: { dps: [7, 8, 9] } } };
  const scores = buildGuildScores(roster("Evermoon"), summaries([], scoreTiers));

  assert.deepEqual(scores.mythicPlusTiers, [1, 2, 3]);
  assert.deepEqual(scores.raidTiers, { dps: [4, 5, 6] });
});

test("generateGuildScores writes one file per guild page, named like its roster, and drops old ones", async () => {
  const srcDir = sourceDir();
  const outputDir = path.join(tempDir(), "guild-scores");
  writeJson(outputDir, "gone.json", {});
  writeJson(srcDir, "guild-analysis/skill-issue.json", roster("Evermoon", "Pashao", "Sósa"));
  writeJson(srcDir, "guild-analysis/outlaws.json", roster("Tauri", "Light"));

  generateGuildScores(await buildCharacterSummaries(srcDir, []), { srcDir, outputDir });

  const read = (file) => JSON.parse(fs.readFileSync(path.join(outputDir, file), "utf8"));
  assert.deepEqual(fs.readdirSync(outputDir).sort(), ["outlaws.json", "skill-issue.json"]);
  assert.deepEqual(read("skill-issue.json"), {
    v: 1,
    raidTiers: {},
    players: { Pashao: { mythicPlus: 100 }, "Sósa": { raid: { score: 6969, role: "dps" } } },
  });
  assert.deepEqual(read("outlaws.json").players, { Light: { raid: { score: 6969, role: "healer" } } });
});
