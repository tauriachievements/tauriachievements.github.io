const { test } = require("node:test");
const assert = require("node:assert/strict");
const { arenaCharacterKey, buildArenaCharacterFiles, fnv1a } = require("./generate-arena-characters");

function archive(players, matches) {
  return {
    version: 1,
    seasonStart: "2026-09-16T00:00:00+02:00",
    lastMatchId: 999,
    maps: [[572, "Ruins of Lordaeron"], [1505, "Nagrand Arena"]],
    players,
    matches,
  };
}

function player(guid, name, realm = "Evermoon", classId = 9) {
  return [guid, realm, name, classId, 8, 1, 1, "Endless"];
}

function member(playerIndex, side, spec, rating, change, extra = {}) {
  return [
    playerIndex, side, spec, rating, change,
    extra.mmr ?? 1900, extra.mmrChange ?? 7,
    extra.damage ?? 1000, extra.healing ?? 2000, extra.damageTaken ?? 3000, extra.healingTaken ?? 4000,
    extra.killingBlows ?? 1, extra.deaths ?? 0,
  ];
}

function characterIn(files, realm, name) {
  const shard = files.get(arenaCharacterKey(realm, name));
  const entry = shard?.characters.find(([playerIndex]) => {
    const [playerName, playerRealm] = shard.players[playerIndex];
    return playerRealm === realm && playerName.toLowerCase() === name.toLowerCase();
  });
  return entry && { shard, playerIndex: entry[0], matches: entry[1] };
}

test("fnv1a matches the published FNV-1a 32-bit test vectors", () => {
  assert.equal(fnv1a(""), 0x811c9dc5);
  assert.equal(fnv1a("a"), 0xe40c292c);
  assert.equal(fnv1a("foobar"), 0xbf9cf968);
});

test("a character's file key is the hash of realm and name, whatever the case", () => {
  assert.equal(arenaCharacterKey("Evermoon", "Diaara"), fnv1a("Evermoon/diaara").toString(16).padStart(8, "0"));
  assert.equal(arenaCharacterKey("Evermoon", "DIAARA"), arenaCharacterKey("Evermoon", "diaara"));
  assert.notEqual(arenaCharacterKey("Evermoon", "Diaara"), arenaCharacterKey("Tauri", "Diaara"));
  for (const name of ["Bushkidô", "Ёжик", "a"]) {
    assert.match(arenaCharacterKey("Evermoon", name), /^[0-9a-f]{8}$/);
  }
});

test("each character gets their matches from their own side, oldest first", () => {
  const players = [player(1, "Diaara"), player(2, "Partner", "Evermoon", 2), player(3, "Foe", "Tauri", 1), player(4, "Other", "Evermoon", 5)];
  const files = buildArenaCharacterFiles(archive(players, [
    [101, 2, 2000, 151885, 572, 1, [
      member(0, 1, 267, 1886, 15, { mmr: 1969, mmrChange: 12, damage: 12246176, healing: 2506354, damageTaken: 12321844, killingBlows: 1, deaths: 0 }),
      member(1, 1, 65, 1032, 82, { mmr: 1702 }),
      member(2, 0, 71, 1500, -14, { mmr: 1491 }),
      member(3, 0, 256, 1600, -9, { mmr: 1679 }),
    ]],
    [100, 2, 1000, 60400, 1505, 0, [
      member(0, 1, 267, 1900, -14, { mmr: 1980 }),
      member(1, 1, 65, 1100, -10),
      member(2, 0, 71, 1480, 20, { mmr: 1450 }),
      member(3, 0, 256, 1590, 10, { mmr: 1650 }),
    ]],
  ]), { scannedAt: "2026-11-08T00:47:37Z" });

  assert.equal(files.size, 4);
  const diaara = characterIn(files, "Evermoon", "Diaara");
  const { players: table } = diaara.shard;
  const name = (index) => table[index][0];

  assert.deepEqual(table[diaara.playerIndex], ["Diaara", "Evermoon", 9, 8, 1, 1, "Endless"]);
  assert.deepEqual(diaara.matches.map((match) => match[0]), [100, 101]);
  const [loss, win] = diaara.matches;
  assert.deepEqual(win.slice(0, 16), [101, 2, 2000, 152, 572, 1, 267, 1886, 15, 1969, 12, 12246176, 2506354, 12321844, 1, 0]);
  assert.deepEqual(win[16].map(([index, spec, mmr]) => [name(index), spec, mmr]), [["Partner", 65, 1702]]);
  assert.deepEqual(win[17].map(([index, spec, mmr]) => [name(index), spec, mmr]), [["Foe", 71, 1491], ["Other", 256, 1679]]);
  assert.equal(loss[5], 0);
  assert.equal(diaara.shard.scannedAt, "2026-11-08T00:47:37Z");
  assert.deepEqual(diaara.shard.maps, { 572: "Ruins of Lordaeron", 1505: "Nagrand Arena" });
  assert.deepEqual(table.map(([playerName]) => playerName).sort(), ["Diaara", "Foe", "Other", "Partner"]);

  const foe = characterIn(files, "Tauri", "Foe");
  assert.deepEqual(foe.matches.map((match) => match[5]), [1, 0]);
});

test("a game with no recorded winner is a win for those whose rating went up", () => {
  const players = [player(1, "Up"), player(2, "Down")];
  const files = buildArenaCharacterFiles(archive(players, [
    [100, 2, 1000, 1000, 572, -1, [member(0, 0, 267, 1500, 12), member(1, 1, 71, 1500, -12)]],
  ]));

  assert.equal(characterIn(files, "Evermoon", "Up").matches[0][5], 1);
  assert.equal(characterIn(files, "Evermoon", "Down").matches[0][5], 0);
});

test("a nameless player gets no page, and a name belongs to the character who played it last", () => {
  const players = [player(1, "Reused"), player(2, ""), player(3, "Reused"), player(4, "Partner")];
  const files = buildArenaCharacterFiles(archive(players, [
    [100, 2, 1000, 1000, 572, 1, [member(0, 1, 267, 1500, 12), member(3, 1, 65, 1500, 12), member(1, 0, 71, 1500, -12)]],
    [200, 2, 5000, 1000, 572, 1, [member(2, 1, 71, 1600, 12), member(1, 0, 71, 1500, -12)]],
  ]));

  const reused = characterIn(files, "Evermoon", "reused");
  assert.deepEqual(reused.matches.map((match) => match[0]), [200]);
  assert.equal([...files.values()].flatMap((file) => file.characters).length, 2);
  assert.equal(characterIn(files, "Evermoon", ""), undefined);
  const partner = characterIn(files, "Evermoon", "Partner");
  assert.deepEqual(partner.matches[0][17].map(([index]) => partner.shard.players[index][0]), [""]);
});

test("a file holds only the maps its games were played on", () => {
  const files = buildArenaCharacterFiles(archive([player(1, "Solo"), player(2, "Rival")], [
    [100, 2, 1000, 1000, 1505, 1, [member(0, 1, 267, 1500, 12), member(1, 0, 71, 1500, -12)]],
  ]));

  assert.deepEqual(characterIn(files, "Evermoon", "Solo").shard.maps, { 1505: "Nagrand Arena" });
});

test("each teammate and opponent carries their spec, MMR, damage, healing and killing blows", () => {
  const players = [player(1, "Diaara"), player(2, "Partner", "Evermoon", 2), player(3, "Foe", "Tauri", 1)];
  const files = buildArenaCharacterFiles(archive(players, [
    [100, 2, 1000, 90000, 572, 1, [
      member(0, 1, 267, 1500, 12),
      member(1, 1, 65, 1500, 12, { mmr: 1700, damage: 111, healing: 222, killingBlows: 2 }),
      member(2, 0, 71, 1500, -12, { mmr: 1600, damage: 333, healing: 44, killingBlows: 0 }),
    ]],
  ]));

  const diaara = characterIn(files, "Evermoon", "Diaara");
  const [match] = diaara.matches;
  const named = (side) => side.map(([index, ...rest]) => [diaara.shard.players[index][0], ...rest]);
  assert.equal(diaara.shard.v, 2);
  assert.deepEqual(named(match[16]), [["Partner", 65, 1700, 111, 222, 2]]);
  assert.deepEqual(named(match[17]), [["Foe", 71, 1600, 333, 44, 0]]);
});
