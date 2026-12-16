const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { buildGiveaway, generateChristmasGiveaway } = require("./generate-christmas-giveaway");

function writeJson(dir, relativePath, value) {
  const file = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function writeSourceData(srcDir) {
  writeJson(srcDir, "christmas-giveaway.json", {
    version: 1,
    generatedAt: "2026-12-16T19:20:20Z",
    characters: [
      { name: "Sósa", realm: "Evermoon", class: 8, race: 10, gender: 0, guild: "Skill Issue", achievementPoints: 21035, honorableKills: 337930, rating2v2: 1999 },
      { name: "light", realm: "Tauri", class: 2, race: 10, gender: 1, guild: "", achievementPoints: 3345, honorableKills: 3238 },
      { name: "Ghost", realm: "Evermoon", notFound: true },
    ],
  });

  writeJson(srcDir, "mythic-plus-data/index.json", {
    version: 3,
    generatedAt: "2026-12-16T17:17:57Z",
    tables: "t",
    season: { id: "legion-s1", name: "Legion Season 1", raid: "Emerald Nightmare", startDate: "2026-09-16" },
    dungeons: [],
    affixes: [],
    specs: [],
    players: [
      ["Sósa", "Evermoon", "Skill Issue", 8, 10, 0],
      ["Light", "Evermoon", "", 2, 10, 1],
      ["Ghost", "Evermoon", "", 8, 10, 0],
    ],
    guilds: [],
    scores: [[1700.5, 34041294, 0, 0], [1500, 1000, 0, 0], []],
  });

  writeJson(srcDir, "raid-log-data/index.json", {
    version: 4,
    generatedAt: "2026-12-16T21:00:00Z",
    raid: { id: 1520, slug: "emerald-nightmare", name: "The Emerald Nightmare" },
    difficulties: [
      { id: 15, slug: "heroic", name: "Heroic", shortName: "HC", kills: 0 },
      { id: 16, slug: "mythic", name: "Mythic", shortName: "M", kills: 1 },
    ],
    bosses: [{ id: 1853, slug: "nythendra", name: "Nythendra" }],
    specs: [{ id: 63, class: 8, name: "Fire", role: "dps" }, { id: 65, class: 2, name: "Holy", role: "healer" }],
    guilds: [["Skill Issue", "Evermoon", 1, 764]],
    logs: [
      ["Evermoon", 1, 0, 16, 1795483125, 100000, 0, 1, 2, 0, 20],
      ["Tauri", 2, 0, 16, 1795483200, 90000, -1, 0, 0, 0, 20],
    ],
    clears: [],
    top: [],
    items: [],
    invalidLogs: [["Tauri", 2, "Invalid log, bug abusing"]],
  });
  writeJson(srcDir, "raid-log-data/nythendra-mythic.json", {
    version: 4,
    boss: "nythendra",
    difficulty: "mythic",
    guilds: [["Skill Issue", "Evermoon", 1, 764]],
    players: [
      ["Sósa", "Evermoon", 8, 10, 0, "Skill Issue"],
      ["Light", "Tauri", 2, 10, 1, ""],
      ["Ghost", "Evermoon", 8, 10, 0, ""],
    ],
    trinkets: [],
    logs: [
      ["Evermoon", 1, 1795483125, 100000, 0, 1, 0, 0, 0,
        [[0, 63, 880, 5000000, 0, 0, 0, 0, 0, 0, "", []], [1, 65, 880, 0, 4000000, 0, 0, 0, 0, 0, "", []]], [], 1],
      ["Tauri", 2, 1795483200, 100000, -1, 0, 0, 0, 0, [[2, 63, 880, 9000000, 0, 0, 0, 0, 0, 0, "", []]], [], 2],
    ],
  });
}

function sourceDir() {
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), "christmas-giveaway-"));
  writeSourceData(srcDir);
  return srcDir;
}

test("buildGiveaway adds each character's Mythic+ score and their Mythic raid score in the role they play", async () => {
  const giveaway = await buildGiveaway(sourceDir());

  assert.deepEqual(giveaway, {
    version: 1,
    generatedAt: "2026-12-16T21:00:00Z",
    raid: { name: "The Emerald Nightmare", difficulty: "Mythic" },
    characters: [
      {
        name: "Sósa", realm: "Evermoon", classId: 8, guild: "Skill Issue",
        achievementPoints: 21035, honorableKills: 337930, mythicPlusScore: 1700.5, raidScore: 6969, raidRole: "dps", rating2v2: 1999,
      },
      {
        name: "light", realm: "Tauri", classId: 2, guild: "",
        achievementPoints: 3345, honorableKills: 3238, raidScore: 6969, raidRole: "healer",
      },
      { name: "Ghost", realm: "Evermoon", notFound: true },
    ],
  });
});

test("buildGiveaway leaves the raid out while the raid has no Mythic difficulty", async () => {
  const srcDir = sourceDir();
  const index = JSON.parse(fs.readFileSync(path.join(srcDir, "raid-log-data/index.json"), "utf8"));
  writeJson(srcDir, "raid-log-data/index.json", { ...index, difficulties: index.difficulties.slice(0, 1) });

  const giveaway = await buildGiveaway(srcDir);

  assert.equal(giveaway.raid, undefined);
  assert.deepEqual(giveaway.characters.map((character) => [character.name, character.raidScore]), [
    ["Sósa", undefined],
    ["light", undefined],
    ["Ghost", undefined],
  ]);
});

test("buildGiveaway lists nobody before the first export", async () => {
  const srcDir = sourceDir();
  fs.rmSync(path.join(srcDir, "christmas-giveaway.json"));

  const giveaway = await buildGiveaway(srcDir);

  assert.deepEqual(giveaway.characters, []);
  assert.equal(giveaway.generatedAt, "2026-12-16T21:00:00Z");
});

test("generateChristmasGiveaway writes the snapshot", async () => {
  const srcDir = sourceDir();
  const outputPath = path.join(srcDir, "assets", "data", "christmas-giveaway.snapshot.json");

  await generateChristmasGiveaway({ srcDir, outputPath });

  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")), await buildGiveaway(srcDir));
});
