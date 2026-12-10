const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const {
  buildLiveSeason,
  combineSeasons,
  generateHallOfFame,
  sealHallOfFameSeason,
} = require("./generate-hall-of-fame");

const FORTIFIED = [8, 3, 10];

function writeJson(dir, relativePath, value) {
  const file = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function arenaPlayer(name, rating, wins = 60, games = 70) {
  return {
    guid: 1, realm: "Evermoon", name, class: 1, race: 1, gender: 0, faction: 0, guild: "", spec: 71,
    games, wins, weekGames: 0, weekWins: 0, rating, peakRating: rating, weekPeakRating: 0,
  };
}

function arenaField(count) {
  return Array.from({ length: count }, (_, index) => arenaPlayer(`Field${index}`, 1500 + index));
}

function writeSourceData(srcDir) {
  writeJson(srcDir, "mythic-plus-data/index.json", {
    version: 3,
    generatedAt: "2026-12-10T22:16:56Z",
    tables: "t",
    season: { id: "legion-s1", name: "Legion Season 1", raid: "Emerald Nightmare", startDate: "2026-09-16" },
    dungeons: [{ id: "hov", challengeId: 200, shortName: "HOV", name: "Halls of Valor", timerSeconds: 2700, icon: "", runCount: 2, bestScore: 200 }],
    affixes: [],
    specs: [{ class: 12, name: "Havoc", role: "dps" }, { class: 12, name: "Vengeance", role: "tank" }],
    players: [
      ["Pashao", "Evermoon", "Skill Issue", 12, 4, 0],
      ["Bea", "Tauri", "", 12, 4, 1],
      ["Cheat", "Evermoon", "", 12, 4, 0],
    ],
    guilds: [],
    scores: [],
  });
  writeJson(srcDir, "mythic-plus-data/hov.json", {
    version: 3,
    dungeon: "hov",
    tables: "t",
    runs: [
      [25, 2000000, 1795483200, 250, FORTIFIED, [[2, 0]], null, "+17 or higher with a Brewmaster Monk, before the 9 November fixes"],
      [20, 2000000, 1795483125, 200, FORTIFIED, [[0, 1], [1, 0]]],
      [18, 2000000, 1795483000, 180, FORTIFIED, [[1, 1]]],
    ],
  });

  writeJson(srcDir, "raid-log-data/index.json", {
    version: 4,
    generatedAt: "2026-12-10T22:17:02Z",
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
    clears: [["Evermoon", 16, "Evermoon", [1]]],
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
      ["Cheat", "Tauri", 8, 10, 0, ""],
    ],
    trinkets: [],
    logs: [
      ["Evermoon", 1, 1795483125, 100000, 0, 1, 0, 0, 0,
        [[0, 63, 880, 5000000, 0, 0, 0, 0, 0, 0, "", []], [1, 65, 880, 0, 4000000, 0, 0, 0, 0, 0, "", []]], [], 1],
      ["Tauri", 2, 1795483200, 100000, -1, 0, 0, 0, 0, [[2, 63, 880, 9000000, 0, 0, 0, 0, 0, 0, "", []]], [], 2],
    ],
  });

  writeJson(srcDir, "arena-ladder-2v2.json", {
    version: 2, bracket: "2v2", seasonStart: "2026-09-16", generatedAt: "2026-12-10T22:17:05Z",
    players: [arenaPlayer("Glad", 2800), ...arenaField(9)],
  });
  writeJson(srcDir, "arena-ladder-3v3.json", {
    version: 2, bracket: "3v3", seasonStart: "2026-09-16", generatedAt: "2026-12-10T22:17:04Z",
    players: [arenaPlayer("Short", 2300, 40), ...arenaField(9)],
  });
}

async function tierListOrderOf(firstDps, firstHealer) {
  const { LEGION_SPECS } = await importAppModule("game/wow-specs.ts");
  const role = (name, first) => [first, ...LEGION_SPECS.filter((spec) => spec.role === name && spec.id !== first).map((spec) => spec.id)];
  return [...role("dps", firstDps), ...role("healer", firstHealer), ...LEGION_SPECS.filter((spec) => spec.role === "tank").map((spec) => spec.id)];
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "hall-of-fame-"));
}

function sourceDir() {
  const srcDir = tempDir();
  writeSourceData(srcDir);
  return srcDir;
}

test("buildLiveSeason names each spec's first place in Mythic+ and on Mythic, and each bracket's best title holders", async () => {
  const season = await buildLiveSeason(sourceDir());

  assert.deepEqual(season, {
    id: "legion-s1",
    name: "Season 1 - Patch 7.0.3",
    startDate: "2026-09-16",
    generatedAt: "2026-12-10T22:17:05Z",
    mythicPlus: [
      { spec: 577, champions: [{ name: "Bea", realm: "Tauri", guild: "", classId: 12, score: 100 }] },
      { spec: 581, champions: [{ name: "Pashao", realm: "Evermoon", guild: "Skill Issue", classId: 12, score: 100 }] },
    ],
    raid: {
      name: "The Emerald Nightmare",
      difficulty: "Mythic",
      difficultySlug: "mythic",
      fastestClear: {
        guild: { name: "Skill Issue", realm: "Evermoon", faction: 1 },
        clearMs: 100000,
        wipes: 2,
        endedAt: new Date(1795483125000).toISOString(),
        log: { realm: "Evermoon", logId: 1 },
      },
      bosses: [
        {
          name: "Nythendra",
          portrait: "assets/emerald-nightmare/01-nythendra.png",
          fastest: {
            guild: { name: "Skill Issue", realm: "Evermoon", faction: 1 },
            fightMs: 100000,
            killedAt: new Date(1795483125000).toISOString(),
            log: { realm: "Evermoon", logId: 1 },
          },
        },
      ],
      specOrder: await tierListOrderOf(63, 65),
      champions: [
        { spec: 65, champions: [{ name: "Light", realm: "Tauri", guild: "", classId: 2, score: 6969 }] },
        { spec: 63, champions: [{ name: "Sósa", realm: "Evermoon", guild: "Skill Issue", classId: 8, score: 6969 }] },
      ],
    },
    arena: [
      {
        bracket: "2v2",
        title: "Gladiator",
        holders: [{ name: "Glad", realm: "Evermoon", guild: "", classId: 1, spec: 71, rating: 2800, wins: 60, games: 70 }],
      },
      { bracket: "3v3", title: "Season Gladiator", holders: [] },
    ],
  });
});

test("buildLiveSeason leaves the raid out when the raid has no Mythic difficulty", async () => {
  const srcDir = sourceDir();
  const indexPath = path.join(srcDir, "raid-log-data/index.json");
  const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  writeJson(srcDir, "raid-log-data/index.json", { ...index, difficulties: index.difficulties.filter((entry) => entry.slug !== "mythic") });

  assert.equal((await buildLiveSeason(srcDir)).raid, undefined);
});

test("combineSeasons lists the newest season first, and a sealed season replaces the live one with its id", () => {
  const sealedFirst = { id: "legion-s1", startDate: "2026-09-16", sealedAt: "2027-01-17T20:00:00Z" };
  const liveFirst = { id: "legion-s1", startDate: "2026-09-16" };
  const liveSecond = { id: "legion-s2", startDate: "2027-01-18" };

  assert.deepEqual(combineSeasons(liveSecond, [sealedFirst]), [liveSecond, sealedFirst]);
  assert.deepEqual(combineSeasons(liveFirst, [sealedFirst]), [sealedFirst]);
  assert.deepEqual(combineSeasons(liveFirst, []), [liveFirst]);
});

test("sealHallOfFameSeason keeps the live season for good, once", async () => {
  const srcDir = sourceDir();
  const sealedDir = tempDir();
  const now = new Date("2027-01-17T20:00:00Z");

  const file = await sealHallOfFameSeason({ srcDir, sealedDir, now });
  const sealed = JSON.parse(fs.readFileSync(path.join(sealedDir, "legion-s1.json"), "utf8"));

  assert.equal(file, path.join(sealedDir, "legion-s1.json"));
  assert.deepEqual(sealed, { ...(await buildLiveSeason(srcDir)), sealedAt: "2027-01-17T20:00:00.000Z" });
  await assert.rejects(sealHallOfFameSeason({ srcDir, sealedDir, now }), /already sealed/);
});

test("generateHallOfFame writes the sealed seasons and the live one into one file", async () => {
  const srcDir = sourceDir();
  const sealedDir = tempDir();
  const outputPath = path.join(tempDir(), "data", "hall-of-fame.snapshot.json");
  const older = { id: "legion-s0", name: "Season 0", startDate: "2026-07-15", generatedAt: "2026-09-15T00:00:00Z", sealedAt: "2026-09-15T00:00:00Z", mythicPlus: [], arena: [] };
  writeJson(sealedDir, "legion-s0.json", older);

  await generateHallOfFame({ srcDir, sealedDir, outputPath });
  const written = JSON.parse(fs.readFileSync(outputPath, "utf8"));

  assert.equal(written.version, 1);
  assert.deepEqual(written.seasons.map((season) => season.id), ["legion-s1", "legion-s0"]);
  assert.deepEqual(written.seasons[1], older);
});

test("generateHallOfFame reads no sealed season when the folder doesn't exist yet", async () => {
  const outputPath = path.join(tempDir(), "hall-of-fame.snapshot.json");

  await generateHallOfFame({ srcDir: sourceDir(), sealedDir: path.join(tempDir(), "missing"), outputPath });

  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")).seasons.map((season) => season.id), ["legion-s1"]);
});
