const fs = require("node:fs");
const path = require("node:path");
const { importAppModule } = require("./app-modules");
const { readAllKills } = require("./raid-log-files");

const SRC_DIR = path.join(__dirname, "..", "src");
const OUTPUT_PATH = path.join(SRC_DIR, "assets", "data", "raid-traits.snapshot.json");

async function generateRaidTraits({ srcDir = SRC_DIR, outputPath = OUTPUT_PATH } = {}) {
  const [raidLogs, raidTraits] = await Promise.all([
    importAppModule("features/raids/raid-logs.ts"),
    importAppModule("features/raids/raid-traits.ts"),
  ]);
  const { generatedAt, kills } = readAllKills(srcDir, raidLogs);
  const snapshot = raidTraits.buildTraitSnapshot(kills, generatedAt);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const content = JSON.stringify(snapshot);
  fs.writeFileSync(outputPath, content);
  const sizeKb = (Buffer.byteLength(content) / 1024).toFixed(1);
  console.log(`Generated ${path.relative(process.cwd(), outputPath)} (${sizeKb} kB, ${snapshot.rows.length} rows)`);
}

if (require.main === module) {
  generateRaidTraits().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { generateRaidTraits };
