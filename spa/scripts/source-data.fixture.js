const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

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

function tempDir(prefix = "source-data-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function sourceDir() {
  const srcDir = tempDir();
  writeSourceData(srcDir);
  return srcDir;
}

module.exports = { arenaPlayer, sourceDir, tempDir, writeJson };
