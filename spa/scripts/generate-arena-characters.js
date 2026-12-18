const fs = require("fs");
const path = require("path");

const FILE_VERSION = 2;

const srcDir = path.join(__dirname, "..", "src");
const archivePath = path.join(srcDir, "arena-matches.json");
const collectorStatePath = path.join(srcDir, "battleground-collector-state.json");
const outputDir = path.join(srcDir, "assets", "data", "arena-characters");

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function arenaCharacterKey(realm, name) {
  return fnv1a(`${realm}/${name.toLowerCase()}`).toString(16).padStart(8, "0");
}

function nameKey(player) {
  return `${player[1]}/${player[2].toLowerCase()}`;
}

function won(member, winningSide) {
  return winningSide >= 0 ? member[1] === winningSide : member[4] > 0;
}

function perspectives(archive) {
  const byPlayer = new Map();
  for (const [matchId, teamSize, startUnix, lengthMs, mapId, winningSide, members] of archive.matches) {
    for (const self of members) {
      const slot = (other) => [other[0], other[2], other[5], other[7], other[8], other[11]];
      const line = [
        matchId, teamSize, startUnix, Math.round(lengthMs / 1000), mapId, won(self, winningSide) ? 1 : 0,
        self[2], self[3], self[4], self[5], self[6], self[7], self[8], self[9], self[11], self[12],
        members.filter((other) => other !== self && other[1] === self[1]).map(slot),
        members.filter((other) => other[1] !== self[1]).map(slot),
      ];
      if (!byPlayer.has(self[0])) {
        byPlayer.set(self[0], []);
      }
      byPlayer.get(self[0]).push(line);
    }
  }
  for (const lines of byPlayer.values()) {
    lines.sort((left, right) => left[2] - right[2] || left[0] - right[0]);
  }
  return byPlayer;
}

function nameOwners(players, byPlayer) {
  const owners = new Map();
  const lastPlayed = (index) => {
    const lines = byPlayer.get(index);
    const last = lines[lines.length - 1];
    return [last[2], last[0]];
  };
  for (const index of byPlayer.keys()) {
    if (!players[index][2]) {
      continue;
    }
    const key = nameKey(players[index]);
    const current = owners.get(key);
    if (current === undefined) {
      owners.set(key, index);
      continue;
    }
    const [start, matchId] = lastPlayed(index);
    const [currentStart, currentMatchId] = lastPlayed(current);
    if (start > currentStart || (start === currentStart && matchId > currentMatchId)) {
      owners.set(key, index);
    }
  }
  return owners;
}

function buildArenaCharacterFiles(archive, { scannedAt = null } = {}) {
  const players = archive.players;
  const mapNames = new Map(archive.maps);
  const byPlayer = perspectives(archive);
  const files = new Map();

  for (const index of nameOwners(players, byPlayer).values()) {
    const key = arenaCharacterKey(players[index][1], players[index][2]);
    if (!files.has(key)) {
      files.set(key, { tables: new Map(), players: [], maps: {}, characters: [] });
    }
    const file = files.get(key);
    const localIndex = (player) => {
      if (!file.tables.has(player)) {
        const [, realm, name, classId, race, gender, faction, guild] = players[player];
        file.tables.set(player, file.players.length);
        file.players.push([name, realm, classId, race, gender, faction, guild]);
      }
      return file.tables.get(player);
    };

    const self = localIndex(index);
    const games = byPlayer.get(index).map((line) => {
      file.maps[line[4]] = mapNames.get(line[4]) ?? "";
      return [
        ...line.slice(0, 16),
        ...line.slice(16).map((side) => side.map(([other, ...numbers]) => [localIndex(other), ...numbers])),
      ];
    });
    file.characters.push([self, games]);
  }

  return new Map([...files].map(([key, { players: table, maps, characters }]) => [key, {
    v: FILE_VERSION,
    seasonStart: archive.seasonStart,
    scannedAt,
    maps,
    players: table,
    characters,
  }]));
}

function readJson(filePath) {
  return fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : undefined;
}

function readScannedAt() {
  const scannedAt = readJson(collectorStatePath)?.lastScanUtc;
  return scannedAt ? new Date(scannedAt).toISOString() : null;
}

function generateArenaCharacters() {
  const archive = readJson(archivePath) ?? { seasonStart: null, maps: [], players: [], matches: [] };
  const files = buildArenaCharacterFiles(archive, { scannedAt: readScannedAt() });

  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  let totalBytes = 0;
  let largestBytes = 0;
  for (const [key, file] of files) {
    const content = JSON.stringify(file);
    fs.writeFileSync(path.join(outputDir, `${key}.json`), content);
    totalBytes += Buffer.byteLength(content);
    largestBytes = Math.max(largestBytes, Buffer.byteLength(content));
  }

  const characters = [...files.values()].reduce((sum, file) => sum + file.characters.length, 0);
  console.log(`Generated ${path.relative(process.cwd(), outputDir)} (${characters} characters in ${files.size} files, ${archive.matches.length} matches, ${(totalBytes / 1024).toFixed(0)} kB, largest ${(largestBytes / 1024).toFixed(1)} kB)`);
}

module.exports = { arenaCharacterKey, buildArenaCharacterFiles, fnv1a, generateArenaCharacters };
