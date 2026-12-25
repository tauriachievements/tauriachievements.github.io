const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = path.join(__dirname, "..", "src");
const TOKENS = "app/shared/_tokens.scss";
const ARTWORK = [
  "app/core/back-to-top-button.christmas.scss",
  "app/core/snowfall.component.scss",
  "app/core/update-bar.christmas.scss",
  "app/shared/guild-badge.component.scss",
];
const SURFACES = ["surface-page", "surface-card", "surface-raised", "surface-hover"];
const TEXT_COLORS = ["text-primary", "text-secondary", "text-muted", "gold", "good", "bad"];
const MIN_TEXT_CONTRAST = 4.5;
const MAX_NUDGE_PX = 2;

const read = (file) => fs.readFileSync(path.join(src, file), "utf8");

function token(name) {
  const match = read(TOKENS).match(new RegExp(`^\\$${name}:\\s*([^;]+);`, "m"));
  assert.ok(match, `$${name} is defined in _tokens.scss`);
  return match[1];
}

function luminance(hex) {
  const [red, green, blue] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first, second) {
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

function sharedStylesheets() {
  return ["app/core", "app/shared"].flatMap((folder) =>
    fs
      .readdirSync(path.join(src, folder), { recursive: true })
      .filter((file) => file.endsWith(".scss"))
      .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
      .filter((file) => file !== TOKENS && !ARTWORK.includes(file))
  );
}

function offences(property, isAllowed) {
  return sharedStylesheets().flatMap((file) =>
    [...read(file).matchAll(new RegExp(`(?:^|[\\s;{])(${property}):\\s*([^;}]+)`, "gm"))]
      .filter(([, , value]) => !isAllowed(value.trim()))
      .map(([, name, value]) => `${file}: ${name}: ${value.trim()}`)
  );
}

const pixels = (value) => [...value.matchAll(/(?<![\w.])(-?[\d.]+)(px|rem)\b/g)]
  .map(([, amount, unit]) => Math.abs(Number(amount)) * (unit === "rem" ? 16 : 1));

test("every text colour keeps 4.5:1 contrast on every surface", () => {
  for (const text of TEXT_COLORS) {
    for (const surface of SURFACES) {
      const ratio = contrast(token(text), token(surface));
      assert.ok(ratio >= MIN_TEXT_CONTRAST, `$${text} on $${surface} is ${ratio.toFixed(2)}:1`);
    }
  }
  assert.ok(contrast(token("gold"), token("gold-surface")) >= MIN_TEXT_CONTRAST);
});

test("the shared stylesheets take text sizes and weights from the tokens", () => {
  const isRelative = (value) => /^[\d.]+em$/.test(value) || value === "inherit";
  assert.deepEqual(offences("font-size", (value) => value.startsWith("$size-") || isRelative(value)), []);
  assert.deepEqual(offences("font-weight", (value) => value.startsWith("$weight-") || value === "inherit"), []);
});

test("the shared stylesheets take corner radii from the tokens, apart from pills, circles and hairline corners", () => {
  const isAllowed = (value) => pixels(value).every((amount) => amount <= MAX_NUDGE_PX || amount === 999);
  assert.deepEqual(offences("border-radius", isAllowed), []);
});

test("the shared stylesheets take spacing from the tokens, apart from nudges of up to 2px", () => {
  const isAllowed = (value) => pixels(value).every((amount) => amount <= MAX_NUDGE_PX);
  assert.deepEqual(offences("(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?", isAllowed), []);
});

test("a colour in the shared stylesheets is a token or has a name", () => {
  const unnamed = sharedStylesheets().flatMap((file) =>
    read(file)
      .split(/\r?\n/)
      .filter((line) => !/^\$[\w-]+:/.test(line) && !line.includes("url("))
      .filter((line) => /#(?!000\b)[0-9a-f]{3,8}\b/i.test(line) || /rgba\(247,\s*181,\s*0/.test(line))
      .map((line) => `${file}: ${line.trim()}`)
  );
  assert.deepEqual(unnamed, []);
});
