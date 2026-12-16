const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateRaidTraits } = require("./generate-raid-traits");

function writeJson(dir, relativePath, value) {
  const file = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function fireMember(player, dps, itemLevel, traits) {
  const member = [player, 63, itemLevel, dps * 100, 0, 0, 0, 0, 0, 0, "", []];
  return traits === undefined ? member : [...member, traits];
}

function writeSourceData(srcDir) {
  writeJson(srcDir, "raid-log-data/index.json", {
    version: 4,
    generatedAt: "2026-12-16T08:00:00Z",
    raid: { id: 1520, slug: "emerald-nightmare", name: "The Emerald Nightmare" },
    difficulties: [
      { id: 15, slug: "heroic", name: "Heroic", shortName: "HC", kills: 2 },
      { id: 16, slug: "mythic", name: "Mythic", shortName: "M", kills: 0 },
    ],
    bosses: [
      { id: 1853, slug: "nythendra", name: "Nythendra" },
      { id: 1841, slug: "ursoc", name: "Ursoc" },
    ],
    specs: [{ id: 63, class: 8, name: "Fire", role: "dps" }],
    guilds: [],
    logs: [
      ["Tauri", 1, 0, 15, 1765900000, 100000, -1, 0, 0, 0, 6],
      ["Tauri", 2, 0, 15, 1765900100, 100000, -1, 0, 0, 0, 1],
    ],
    top: [],
    items: [],
    invalidLogs: [["Tauri", 2, "Invalid log, bug abusing"]],
  });
  writeJson(srcDir, "raid-log-data/nythendra-heroic.json", {
    version: 4,
    boss: "nythendra",
    difficulty: "heroic",
    guilds: [],
    players: ["A", "B", "C", "D", "E", "F"].map((name) => [name, "Tauri", 8, 1, 0, ""]),
    trinkets: [],
    logs: [
      ["Tauri", 1, 1765900000, 100000, -1, 0, 0, 0, 0, [
        fireMember(0, 100000, 860),
        fireMember(1, 200000, 865),
        fireMember(2, 300000, 870),
        fireMember(3, 400000, 875),
        fireMember(4, 500000, 880, 42),
      ], [], 1],
      ["Tauri", 2, 1765900100, 100000, -1, 0, 0, 0, 0, [fireMember(5, 900000, 880, 50)], [], 2],
    ],
  });
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "raid-traits-"));
}

test("generateRaidTraits writes each traited character's best kill with the spec's median, invalid logs left out", async () => {
  const srcDir = tempDir();
  writeSourceData(srcDir);
  const outputPath = path.join(tempDir(), "raid-traits.snapshot.json");

  await generateRaidTraits({ srcDir, outputPath });

  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")), {
    version: 1,
    generatedAt: "2026-12-16T08:00:00Z",
    bosses: ["nythendra"],
    difficulties: ["heroic"],
    players: [["E", "Tauri", 8]],
    rows: [[0, 63, 0, 0, 880, 42, 500000, 300000, "Tauri", 1, 1765900000]],
  });
});

test("generateRaidTraits writes an empty snapshot when there are no raid logs", async () => {
  const outputPath = path.join(tempDir(), "raid-traits.snapshot.json");

  await generateRaidTraits({ srcDir: tempDir(), outputPath });

  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")), {
    version: 1,
    bosses: [],
    difficulties: [],
    players: [],
    rows: [],
  });
});
