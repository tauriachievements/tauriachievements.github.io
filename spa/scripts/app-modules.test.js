const { test } = require("node:test");
const assert = require("node:assert/strict");
const { importAppModule } = require("./app-modules");

test("importAppModule runs an app TypeScript file and the files it imports without their extensions", async () => {
  const specs = await importAppModule("game/wow-specs.ts");

  assert.equal(specs.specById(71).spec, "Arms");
  assert.equal(specs.specFilterOptions(8)[1].label, "Arcane");
});

test("importAppModule drops an import that the file uses only as a type", async () => {
  const search = await importAppModule("shared/search-suggestions.ts");

  assert.equal(search.foldName("Sósa"), "sosa");
});
