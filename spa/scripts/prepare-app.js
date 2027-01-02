const { generateArenaCharacters } = require("./generate-arena-characters");
const { generateCharacterSummaries } = require("./generate-character-summaries");
const { generateBattlegroundSnapshots } = require("./generate-battleground-snapshot");
const { generateDataManifest } = require("./generate-data-manifest");
const { generateGuildRankingsSnapshot } = require("./generate-guild-rankings");
const { generateGuildScores } = require("./generate-guild-scores");
const { generateHallOfFame } = require("./generate-hall-of-fame");
const { generatePlayedSinceLegionSnapshot } = require("./generate-played-since-legion");
const { generatePlayerHistorySnapshot } = require("./generate-player-history");
const { generatePlayerSnapshot } = require("./generate-player-snapshot");
const { generateRaidGenders } = require("./generate-raid-genders");
const { generateRaidLoot } = require("./generate-raid-loot");
const { generateRaidTraits } = require("./generate-raid-traits");
const { generateServerStatsSnapshot } = require("./generate-server-stats");
const { loadPlayerSnapshots } = require("./load-player-snapshots");

const snapshots = loadPlayerSnapshots();

generatePlayerSnapshot(snapshots);
generatePlayerHistorySnapshot(snapshots);
generatePlayedSinceLegionSnapshot(snapshots);
generateServerStatsSnapshot(snapshots.currentPlayers);
generateGuildRankingsSnapshot(snapshots.currentPlayers);
generateBattlegroundSnapshots();
generateRaidGenders(snapshots.currentPlayers);
generateArenaCharacters();

Promise.all([
  generateHallOfFame(),
  generateRaidTraits(),
  generateRaidLoot(),
  generateCharacterSummaries(snapshots.currentPlayers).then((summaries) => generateGuildScores(summaries)),
])
  .then(() => generateDataManifest())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
