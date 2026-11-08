const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { buildDataManifest, folderVersions } = require("./generate-data-manifest");

test("gives each generated folder one version that changes with any file in it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "manifest-"));
  try {
    fs.mkdirSync(path.join(dir, "arena-characters"));
    fs.writeFileSync(path.join(dir, "arena-characters", "0a1b2c3d.json"), "{\"a\":1}");
    fs.writeFileSync(path.join(dir, "arena-characters", "ffffffff.json"), "{\"b\":2}");
    fs.writeFileSync(path.join(dir, "top-level.json"), "{}");

    const first = folderVersions(dir);
    assert.deepEqual(Object.keys(first), ["assets/data/arena-characters/"]);
    assert.match(first["assets/data/arena-characters/"], /^[0-9a-f]{12}$/);

    fs.writeFileSync(path.join(dir, "arena-characters", "ffffffff.json"), "{\"b\":3}");
    const changed = folderVersions(dir);
    assert.notEqual(changed["assets/data/arena-characters/"], first["assets/data/arena-characters/"]);

    fs.renameSync(path.join(dir, "arena-characters", "ffffffff.json"), path.join(dir, "arena-characters", "eeeeeeee.json"));
    assert.notEqual(folderVersions(dir)["assets/data/arena-characters/"], changed["assets/data/arena-characters/"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("has no folder versions without a generated data folder", () => {
  assert.deepEqual(folderVersions(path.join(os.tmpdir(), "no-such-folder-for-the-manifest")), {});
});

test("lists the served data files with a short content hash", () => {
  const { files } = buildDataManifest();

  assert.match(files["lastUpdated.txt"], /^[0-9a-f]{12}$/);
  assert.match(files["RareAchievements.json"], /^[0-9a-f]{12}$/);
});

test("lists the data files inside asset folders", () => {
  const { files } = buildDataManifest();

  assert.match(files["guild-analysis/endless.json"], /^[0-9a-f]{12}$/);
});

test("never lists itself", () => {
  assert.equal(buildDataManifest().files["assets/data/data-manifest.json"], undefined);
});
