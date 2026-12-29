const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const { readAllKills } = require("./raid-log-files");

const SRC_DIR = path.join(__dirname, "..", "src");
const OUTPUT_PATH = path.join(SRC_DIR, "assets", "data", "raid-loot.snapshot.json");

async function generateRaidLoot({ srcDir = SRC_DIR, outputPath = OUTPUT_PATH } = {}) {
  const [raidLogs, raidLoot] = await Promise.all([
    importAppModule("features/raids/raid-logs.ts"),
    importAppModule("features/raids/raid-loot.ts"),
  ]);
  const { generatedAt, kills } = readAllKills(srcDir, raidLogs);
  const snapshot = raidLoot.buildLootSnapshot(kills, generatedAt);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const content = JSON.stringify(snapshot);
  fs.writeFileSync(outputPath, content);
  const sizeKb = (Buffer.byteLength(content) / 1024).toFixed(1);
  console.log(`Generated ${path.relative(process.cwd(), outputPath)} (${sizeKb} kB, ${snapshot.drops.length} drops)`);
}

if (require.main === module) {
  generateRaidLoot().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { generateRaidLoot };
