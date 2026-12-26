const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildPlayedSinceLegion } = require("./generate-played-since-legion");
const { toEpochDay } = require("./player-data-utils");

const HOUR = 3600;
const LAUNCH_SCAN = "2026-07-14T17:18:23.000Z";
const CURRENT_SCAN = "2026-11-13T04:17:25.000Z";

function launchRow(name, playedHours, extra = {}) {
  return {
    name,
    realm: "Evermoon",
    race: 1,
    gender: 0,
    playerClass: 1,
    guild: "",
    faction: "Alliance",
    playedTime: playedHours * HOUR,
    hasPlayedTime: true,
    level10Day: 0,
    hasLevel10Date: false,
    ...extra,
  };
}

function currentRow(name, playedHours, extra = {}) {
  return {
    ...launchRow(name, playedHours),
    level10Day: toEpochDay("2015-01-01"),
    hasLevel10Date: true,
    ...extra,
  };
}

function build(currentPlayers, launchPlayers, limit, scansSinceLaunch = []) {
  return buildPlayedSinceLegion(
    {
      currentPlayers,
      currentTimestamp: CURRENT_SCAN,
      launchPlayers,
      launchScanTimestamp: LAUNCH_SCAN,
      readScansSinceLaunch: () => scansSinceLaunch,
    },
    limit
  );
}

function scan(timestamp, ...players) {
  return { timestamp, players };
}

test("ranks the played time each character gained since the launch scan, most first", () => {
  const launch = [launchRow("Steady", 1000), launchRow("Grinder", 50)];
  const current = [currentRow("Steady", 1100), currentRow("Grinder", 950)];

  const { players } = build(current, launch);

  assert.deepEqual(players.map((player) => [player.name, player.played]), [
    ["Grinder", 900 * HOUR],
    ["Steady", 100 * HOUR],
  ]);
});

test("writes the launch, the launch scan and the current scan beside each character's row", () => {
  const launch = [launchRow("Vemos", 10)];
  const current = [currentRow("Vemos", 30, { realm: "Tauri", race: 6, gender: 1, playerClass: 3, guild: "Outlaws", faction: "Horde" })];
  launch[0].realm = "Tauri";
  launch[0].playerClass = 3;

  const snapshot = build(current, launch);

  assert.deepEqual(snapshot, {
    v: 1,
    launch: "2026-07-15T07:00:00.000Z",
    launchScan: LAUNCH_SCAN,
    generatedAt: CURRENT_SCAN,
    players: [
      { name: "Vemos", realm: "Tauri", faction: "Horde", race: 6, gender: 1, class: 3, guild: "Outlaws", played: 20 * HOUR },
    ],
  });
});

test("counts a character the launch scan lacks in full only when it reached level 10 on or after that scan's day", () => {
  const current = [
    currentRow("MadeOnLaunchEve", 300, { level10Day: toEpochDay("2026-07-14") }),
    currentRow("MadeAfterLaunch", 200, { level10Day: toEpochDay("2026-08-01") }),
    currentRow("FoundLater", 5000, { level10Day: toEpochDay("2026-07-13") }),
    currentRow("NoLevel10Date", 40, { level10Day: 0 }),
  ];

  const { players } = build(current, [launchRow("Someone", 1)]);

  assert.deepEqual(players.map((player) => [player.name, player.played]), [
    ["MadeOnLaunchEve", 300 * HOUR],
    ["MadeAfterLaunch", 200 * HOUR],
  ]);
});

test("treats a name now on another class as a different character", () => {
  const launch = [launchRow("Reused", 4000, { playerClass: 8 })];
  const current = [
    currentRow("Reused", 120, { playerClass: 1, level10Day: toEpochDay("2026-09-01") }),
  ];

  const { players } = build(current, launch);

  assert.deepEqual(players.map((player) => [player.name, player.class, player.played]), [["Reused", 1, 120 * HOUR]]);
});

test("leaves out characters whose played time fell, stood still or grew more than the time between the scans", () => {
  const scanGapHours = (Date.parse(CURRENT_SCAN) - Date.parse(LAUNCH_SCAN)) / 1000 / HOUR;
  const launch = [
    launchRow("Fell", 500),
    launchRow("Idle", 500),
    launchRow("Impossible", 10),
    launchRow("AtTheLimit", 10),
  ];
  const current = [
    currentRow("Fell", 400),
    currentRow("Idle", 500),
    currentRow("Impossible", 10 + scanGapHours + 1),
    currentRow("AtTheLimit", 10 + Math.floor(scanGapHours)),
  ];

  const { players } = build(current, launch);

  assert.deepEqual(players.map((player) => player.name), ["AtTheLimit"]);
});

test("breaks a tie by realm and name and keeps only the top of the list", () => {
  const launch = [
    launchRow("Bravo", 0),
    launchRow("Alpha", 0),
    launchRow("Alpha", 0, { realm: "Tauri" }),
    launchRow("Charlie", 0),
  ];
  const current = [
    currentRow("Bravo", 10),
    currentRow("Alpha", 10),
    currentRow("Alpha", 10, { realm: "Tauri" }),
    currentRow("Charlie", 5),
  ];

  const { players } = build(current, launch, 3);

  assert.deepEqual(players.map((player) => `${player.realm}::${player.name}`), [
    "Evermoon::Alpha",
    "Evermoon::Bravo",
    "Tauri::Alpha",
  ]);
});

test("leaves out a character whose played time grew faster than the clock between two scans", () => {
  const launch = [launchRow("Swapped", 34), launchRow("Steady", 34)];
  const current = [currentRow("Swapped", 2900), currentRow("Steady", 1000)];
  const scans = [
    scan("2026-08-01T00:00:00Z", launchRow("Swapped", 60), launchRow("Steady", 300)),
    scan("2026-08-08T00:00:00Z", launchRow("Swapped", 2850), launchRow("Steady", 460)),
  ];

  const { players } = build(current, launch, undefined, scans);

  assert.deepEqual(players.map((player) => player.name), ["Steady"]);
});

test("catches a jump between the last checked scan and the current one", () => {
  const launch = [launchRow("Swapped", 34)];
  const scans = [scan("2026-11-08T00:00:00Z", launchRow("Swapped", 60))];

  assert.deepEqual(build([currentRow("Swapped", 2000)], launch, undefined, scans).players, []);
});

test("allows two days more than the time between two commits, because a scan is read before its commit", () => {
  const launch = [launchRow("JustInside", 0), launchRow("JustOutside", 0)];
  const scans = [
    scan("2026-08-01T00:00:00Z", launchRow("JustInside", 100), launchRow("JustOutside", 100)),
    scan("2026-08-08T00:00:00Z", launchRow("JustInside", 100 + 168 + 48), launchRow("JustOutside", 100 + 168 + 49)),
  ];

  const { players } = build([currentRow("JustInside", 400), currentRow("JustOutside", 400)], launch, undefined, scans);

  assert.deepEqual(players.map((player) => player.name), ["JustInside"]);
});

test("leaves out a character whose level 10 date changed by more than a day since launch", () => {
  const level10On = (date) => ({ level10Day: toEpochDay(date), hasLevel10Date: true });
  const names = ["Swapped", "ShiftedADay", "DateUnknown"];
  const launch = names.map((name) => launchRow(name, 100));
  const current = names.map((name) => currentRow(name, 500, level10On("2018-12-28")));
  const scans = [
    scan(
      "2026-10-10T00:00:00Z",
      launchRow("Swapped", 200, level10On("2024-03-10")),
      launchRow("ShiftedADay", 200, level10On("2018-12-27")),
      launchRow("DateUnknown", 200, level10On(""))
    ),
  ];

  const { players } = build(current, launch, undefined, scans);

  assert.deepEqual(players.map((player) => player.name), ["DateUnknown", "ShiftedADay"]);
});

test("keeps a character whose name someone else held for a while", () => {
  const launch = [launchRow("OtherClass", 6000), launchRow("SameClass", 6000)];
  const current = [currentRow("OtherClass", 6500), currentRow("SameClass", 6400)];
  const scans = [
    scan("2026-08-21T00:00:00Z", launchRow("OtherClass", 1, { playerClass: 12 }), launchRow("SameClass", 1)),
    scan("2026-08-28T00:00:00Z", launchRow("OtherClass", 6200), launchRow("SameClass", 6200)),
  ];

  const { players } = build(current, launch, undefined, scans);

  assert.deepEqual(players.map((player) => player.name), ["OtherClass", "SameClass"]);
});

test("counts a character made after launch in full, whoever held the name before", () => {
  const current = [currentRow("Newcomer", 900, { level10Day: toEpochDay("2026-08-18") })];
  const scans = [scan("2026-08-01T00:00:00Z", launchRow("Newcomer", 2))];

  const { players } = build(current, [launchRow("Someone", 1)], undefined, scans);

  assert.deepEqual(players.map((player) => player.name), ["Newcomer"]);
});

test("fills the places of the characters it leaves out", () => {
  const launch = ["Swapped", "First", "Second"].map((name) => launchRow(name, 0));
  const current = [currentRow("Swapped", 2800), currentRow("First", 100), currentRow("Second", 50)];
  const scans = [scan("2026-11-08T00:00:00Z", ...launch)];

  const { players } = build(current, launch, 2, scans);

  assert.deepEqual(players.map((player) => player.name), ["First", "Second"]);
});

test("lists nobody when the launch scan has no played time", () => {
  const launch = [launchRow("Old", 0, { hasPlayedTime: false })];
  const current = [currentRow("Old", 900, { level10Day: toEpochDay("2026-08-01") })];

  assert.deepEqual(build(current, launch).players, []);
  assert.deepEqual(build(current, []).players, []);
});
