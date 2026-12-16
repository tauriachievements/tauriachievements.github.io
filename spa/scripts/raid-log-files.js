const fs = require("node:fs");
const path = require("node:path");

function readJson(dir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dir, relativePath), "utf8"));
}

function readCountedBossKills(srcDir, raidLogs, difficultySlug) {
  const file = readJson(srcDir, `${raidLogs.RAID_LOGS_DATA_DIR}/index.json`);
  const index = raidLogs.decodeIndex(file);
  const difficulty = index.difficulties.find((entry) => entry.slug === difficultySlug);
  if (!difficulty) {
    return { file, index };
  }

  const bossKills = index.bosses.map((boss) => {
    const bossFile = raidLogs.bossFilePath(boss, difficulty);
    return fs.existsSync(path.join(srcDir, bossFile))
      ? raidLogs
          .decodeBossFile(readJson(srcDir, bossFile), boss, difficulty, index.specs, index.invalidLogs)
          .filter((kill) => kill.invalid === undefined)
      : [];
  });
  return { file, index, difficulty, bossKills };
}

module.exports = { readCountedBossKills };
