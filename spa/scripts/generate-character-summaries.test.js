const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  bucketOf,
  buildCharacterSummaries,
  generateCharacterSummaries,
} = require("./generate-character-summaries");
const { fnv1a } = require("./generate-arena-characters");
const { arenaPlayer, sourceDir, tempDir, writeJson } = require("./source-data.fixture");

function arenaField(count) {
  return Array.from({ length: count }, (_, index) => ({ ...arenaPlayer(`Field${index}`, 1500 + index), guid: 10 + index }));
}

const LADDER = [
  { name: "Sósa", realm: "Evermoon", race: 10, gender: 0, playerClass: 8, guild: "Skill Issue", achievementPoints: 20000, honorableKills: 5 },
  { name: "Nobody", realm: "Tauri", race: 1, gender: 0, playerClass: 1, guild: "", achievementPoints: 30000, honorableKills: 5 },
];

function find(characters, realm, name) {
  return characters.find((character) => character.realm === realm && character.name === name);
}

test("bucketOf spreads characters over 256 files by the arena files' hash of the realm and the lowercased name", () => {
  assert.equal(bucketOf("Evermoon", "Xyhop"), (fnv1a("Evermoon/xyhop") & 0xff).toString(16).padStart(2, "0"));
  assert.equal(bucketOf("Evermoon", "XYHOP"), bucketOf("Evermoon", "xyhop"));
  assert.match(bucketOf("Tauri", "Sósa"), /^[0-9a-f]{2}$/);
});

test("buildCharacterSummaries sums up each character's raid, Mythic+ and arena standing, with the ladder's identity first", async () => {
  const { meta, characters } = await buildCharacterSummaries(sourceDir(), LADDER);

  assert.deepEqual(meta, {
    generatedAt: "2026-12-10T22:17:05Z",
    raid: { name: "The Emerald Nightmare", bosses: 1, difficulties: [{ slug: "mythic", name: "Mythic", shortName: "M" }] },
    season: { name: "Season 1 - Patch 7.0.3" },
    dungeons: { hov: "Halls of Valor" },
  });

  assert.deepEqual(find(characters, "Evermoon", "Sósa"), {
    name: "Sósa", realm: "Evermoon", classId: 8, race: 10, gender: 0, guild: "Skill Issue",
    ladder: { points: 20000, rank: 2, ranked: 2 },
    raid: { kills: { mythic: 1 }, difficulty: "mythic", role: "dps", score: 6969, rank: 1, ranked: 1 },
  });
  assert.deepEqual(find(characters, "Tauri", "Light"), {
    name: "Light", realm: "Tauri", classId: 2, race: 10, gender: 1, guild: "",
    raid: { kills: { mythic: 1 }, difficulty: "mythic", role: "healer", score: 6969, rank: 1, ranked: 1 },
  });
  assert.deepEqual(find(characters, "Evermoon", "Pashao"), {
    name: "Pashao", realm: "Evermoon", classId: 12, race: 4, gender: 0, guild: "Skill Issue",
    mythicPlus: { score: 100, rank: 1, ranked: 2, realmRank: 1, realmRanked: 1, key: { level: 20, dungeon: "hov", timed: true } },
  });
  assert.deepEqual(find(characters, "Evermoon", "Glad"), {
    name: "Glad", realm: "Evermoon", classId: 1, race: 1, gender: 0, guild: "",
    arena: { "2v2": { rating: 2800, rank: 1, ranked: 10, wins: 60, games: 70 } },
  });
  assert.deepEqual(find(characters, "Evermoon", "Field0").arena, {
    "2v2": { rating: 1500, rank: 10, ranked: 10, wins: 60, games: 70 },
    "3v3": { rating: 1500, rank: 10, ranked: 10, wins: 60, games: 70 },
  });
});

test("buildCharacterSummaries shares a ladder rank on the same points and an arena rank on the same rating", async () => {
  const srcDir = sourceDir();
  writeJson(srcDir, "arena-ladder-2v2.json", {
    version: 2, bracket: "2v2", seasonStart: "2026-09-16", generatedAt: "2026-12-10T22:17:05Z",
    players: [arenaPlayer("Glad", 2800), { ...arenaPlayer("Twin", 2800), guid: 2 }, ...arenaField(8)],
  });
  const ladder = [LADDER[0], { ...LADDER[1], achievementPoints: 20000, honorableKills: 50 }];

  const { characters } = await buildCharacterSummaries(srcDir, ladder);

  assert.deepEqual(find(characters, "Evermoon", "Sósa").ladder, { points: 20000, rank: 1, ranked: 2 });
  assert.equal(find(characters, "Evermoon", "Glad").arena["2v2"].rank, 1);
  assert.equal(find(characters, "Evermoon", "Twin").arena["2v2"].rank, 1);
  assert.equal(find(characters, "Evermoon", "Field7").arena["2v2"].rank, 3);
});

test("buildCharacterSummaries leaves out invalid kills and runs, and characters with nothing but a ladder row", async () => {
  const { characters } = await buildCharacterSummaries(sourceDir(), LADDER);

  assert.equal(find(characters, "Tauri", "Cheat"), undefined);
  assert.equal(find(characters, "Evermoon", "Cheat"), undefined);
  assert.equal(find(characters, "Tauri", "Nobody"), undefined);
});

test("generateCharacterSummaries writes each character into its bucket with the shared tables", async () => {
  const outputDir = path.join(tempDir(), "characters");
  await generateCharacterSummaries(LADDER, { srcDir: sourceDir(), outputDir });

  const bucket = JSON.parse(fs.readFileSync(path.join(outputDir, `${bucketOf("Evermoon", "Sósa")}.json`), "utf8"));
  assert.equal(bucket.v, 1);
  assert.equal(bucket.raid.name, "The Emerald Nightmare");
  assert.equal(find(bucket.characters, "Evermoon", "Sósa").raid.score, 6969);
  assert.ok(fs.readdirSync(outputDir).every((file) => /^[0-9a-f]{2}\.json$/.test(file)));
});

test("buildCharacterSummaries hands over the leaderboards' colour stops, per raid difficulty and role", async () => {
  const srcDir = sourceDir();
  const indexFile = path.join(srcDir, "mythic-plus-data", "index.json");
  const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  const scores = Array.from({ length: 20 }, (_, position) => [(position + 1) * 100, 1]);
  writeJson(srcDir, "mythic-plus-data/index.json", { ...index, scores });

  const { scoreTiers } = await buildCharacterSummaries(srcDir, LADDER);

  assert.deepEqual(scoreTiers.mythicPlus, [100, 900, 1600, 1900, 2000, 2000]);
  assert.deepEqual(Object.keys(scoreTiers.raid), ["mythic"]);
  assert.deepEqual(Object.keys(scoreTiers.raid.mythic).sort(), ["dps", "healer"]);
});
