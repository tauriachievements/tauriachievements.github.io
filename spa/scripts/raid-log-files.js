const fs = require("node:fs");
const path = require("node:path");

function readJson(dir, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(dir, relativePath), "utf8"));
}

function readBossKills(srcDir, raidLogs, index, boss, difficulty) {
  const bossFile = raidLogs.bossFilePath(boss, difficulty);
  return fs.existsSync(path.join(srcDir, bossFile))
    ? raidLogs.decodeBossFile(readJson(srcDir, bossFile), boss, difficulty, index.specs, index.invalidLogs)
    : [];
}

function readCountedBossKills(srcDir, raidLogs, difficultySlug) {
  const file = readJson(srcDir, `${raidLogs.RAID_LOGS_DATA_DIR}/index.json`);
  const index = raidLogs.decodeIndex(file);
  const difficulty = index.difficulties.find((entry) => entry.slug === difficultySlug);
  if (!difficulty) {
    return { file, index };
  }

  const bossKills = index.bosses.map((boss) =>
    readBossKills(srcDir, raidLogs, index, boss, difficulty).filter((kill) => kill.invalid === undefined),
  );
  return { file, index, difficulty, bossKills };
}

function readAllKills(srcDir, raidLogs) {
  const indexPath = `${raidLogs.RAID_LOGS_DATA_DIR}/index.json`;
  if (!fs.existsSync(path.join(srcDir, indexPath))) {
    return { kills: [] };
  }

  const file = readJson(srcDir, indexPath);
  const index = raidLogs.decodeIndex(file);
  const kills = index.difficulties.flatMap((difficulty) =>
    index.bosses.flatMap((boss) => readBossKills(srcDir, raidLogs, index, boss, difficulty)),
  );
  return { generatedAt: file.generatedAt, kills };
}

module.exports = { readAllKills, readCountedBossKills };
