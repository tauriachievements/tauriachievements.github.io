const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const {
  buildLiveSeason,
  combineSeasons,
  generateHallOfFame,
  sealHallOfFameSeason,
} = require("./generate-hall-of-fame");
const { sourceDir, tempDir: makeTempDir, writeJson } = require("./source-data.fixture");

async function tierListOrderOf(firstDps, firstHealer) {
  const { LEGION_SPECS } = await importAppModule("game/wow-specs.ts");
  const role = (name, first) => [first, ...LEGION_SPECS.filter((spec) => spec.role === name && spec.id !== first).map((spec) => spec.id)];
  return [...role("dps", firstDps), ...role("healer", firstHealer), ...LEGION_SPECS.filter((spec) => spec.role === "tank").map((spec) => spec.id)];
}

function tempDir() {
  return makeTempDir("hall-of-fame-");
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
