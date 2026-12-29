const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateRaidLoot } = require("./generate-raid-loot");

function writeJson(dir, relativePath, value) {
  const file = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function writeSourceData(srcDir) {
  writeJson(srcDir, "raid-log-data/index.json", {
    version: 4,
    generatedAt: "2026-12-29T11:00:00Z",
    raid: { id: 1520, slug: "emerald-nightmare", name: "The Emerald Nightmare" },
    difficulties: [
      { id: 15, slug: "heroic", name: "Heroic", shortName: "HC", kills: 2 },
      { id: 16, slug: "mythic", name: "Mythic", shortName: "M", kills: 0 },
    ],
    bosses: [{ id: 1853, slug: "nythendra", name: "Nythendra" }],
    specs: [{ id: 63, class: 8, name: "Fire", role: "dps" }],
    guilds: [],
    logs: [
      ["Tauri", 1, 0, 15, 1767000000, 100000, -1, 0, 0, 0, 1],
      ["Tauri", 2, 0, 15, 1767000100, 100000, -1, 0, 0, 0, 1],
    ],
    top: [],
    items: [[139236, "Grubby Silver Ring", 4, "inv_70_raid_ring1b"]],
    invalidLogs: [["Tauri", 2, "Invalid log, bug abusing"]],
  });
  const member = [0, 63, 870, 1, 0, 0, 0, 0, 0, 0, "", []];
  writeJson(srcDir, "raid-log-data/nythendra-heroic.json", {
    version: 4,
    boss: "nythendra",
    difficulty: "heroic",
    guilds: [],
    players: [["A", "Tauri", 8, 1, 0, ""]],
    trinkets: [],
    logs: [
      ["Tauri", 1, 1767000000, 100000, -1, 0, 0, 0, 0, [member], [139236, 139236], 1],
      ["Tauri", 2, 1767000100, 100000, -1, 0, 0, 0, 0, [member], [139236], 2],
    ],
  });
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "raid-loot-"));
}

test("generateRaidLoot writes each boss's drop counts, invalid logs left out", async () => {
  const srcDir = tempDir();
  writeSourceData(srcDir);
  const outputPath = path.join(tempDir(), "raid-loot.snapshot.json");

  await generateRaidLoot({ srcDir, outputPath });

  assert.ok(fs.existsSync(outputPath), "the snapshot was written");
  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")), {
    version: 1,
    generatedAt: "2026-12-29T11:00:00Z",
    bosses: ["nythendra"],
    difficulties: ["heroic"],
    encounters: [[0, 0, 1, 1, 2, "Tauri", 1]],
    drops: [[0, 139236, 2, 1, 2, "Tauri", 1, "Tauri", 1, 1767000000]],
  });
});

test("generateRaidLoot writes an empty snapshot when there are no raid logs", async () => {
  const outputPath = path.join(tempDir(), "raid-loot.snapshot.json");

  await generateRaidLoot({ srcDir: tempDir(), outputPath });

  assert.ok(fs.existsSync(outputPath), "the snapshot was written");
  assert.deepEqual(JSON.parse(fs.readFileSync(outputPath, "utf8")), {
    version: 1,
    bosses: [],
    difficulties: [],
    encounters: [],
    drops: [],
  });
});
