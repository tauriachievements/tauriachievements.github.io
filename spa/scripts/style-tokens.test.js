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
const OWN_LOOK = [
  "app/features/hall-of-fame/ap-chest-looters-page",
  "app/features/raids/raid-race-page",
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

const pageFiles = (extension) =>
  filesUnder("app/features", extension).filter((file) => !OWN_LOOK.some((look) => file.startsWith(look)));
const pageStylesheets = () => pageFiles(".scss");
const tokenStylesheets = () => [...sharedStylesheets(), ...pageStylesheets()];

function offences(property, isAllowed, files = tokenStylesheets()) {
  return files.flatMap((file) =>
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

test("the shared and page stylesheets take text sizes and weights from the tokens", () => {
  const isRelative = (value) => /^[\d.]+em$/.test(value) || value === "inherit";
  const isToken = (value) => /^\$size-[\w]+$/.test(value) || /^clamp\(\$size-[^;]+, \$size-\w+\)$/.test(value);
  assert.deepEqual(offences("font-size", (value) => isToken(value) || isRelative(value)), []);
  assert.deepEqual(offences("font-weight", (value) => /^(?:\$weight-(?:regular|bold)|inherit)$/.test(value)), []);
});

const HEAVIEST_WEIGHT = 700;

test("no text is heavier than bold, which Windows draws in Arial Black", () => {
  assert.ok(Number(token("weight-bold")) <= HEAVIEST_WEIGHT);
  const isTooHeavy = (value) => /\bbolder\b/.test(value)
    || [...value.matchAll(/(?<![\w.#$-])(\d{3,4})(?![\w.%])/g)].some(([, weight]) => Number(weight) > HEAVIEST_WEIGHT);
  const files = [...filesUnder("scss", ".scss"), ...tokenStylesheets()];
  assert.deepEqual(offences("(?:font|font-weight|\\$[\\w-]*weight[\\w-]*)", (value) => !isTooHeavy(value), files), []);
});

test("bold text inside bold text stays bold, where the browser would make it black", () => {
  const rule = rules(read("scss/styles.scss")).find(({ selector }) => selector === "b, strong");
  assert.match(rule?.own ?? "", /font-weight: \$weight-bold;/);
});

test("the shared and page stylesheets take corner radii from the tokens, apart from pills, circles and hairline corners", () => {
  const isAllowed = (value) => pixels(value).every((amount) => amount <= MAX_NUDGE_PX || amount === 999);
  assert.deepEqual(offences("border-radius", isAllowed), []);
});

test("the shared stylesheets take spacing from the tokens, apart from nudges of up to 2px", () => {
  const isAllowed = (value) => pixels(value).every((amount) => amount <= MAX_NUDGE_PX);
  assert.deepEqual(offences("(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?", isAllowed, sharedStylesheets()), []);
});

test("a colour in the shared and page stylesheets is a token or has a name", () => {
  const unnamed = tokenStylesheets().flatMap((file) =>
    read(file)
      .split(/\r?\n/)
      .filter((line) => !/^\$[\w-]+:/.test(line) && !line.includes("url("))
      .filter((line) => /#(?!000\b)[0-9a-f]{3,8}\b/i.test(line) || /rgba\(247,\s*181,\s*0/.test(line))
      .map((line) => `${file}: ${line.trim()}`)
  );
  assert.deepEqual(unnamed, []);
});

const GREY_SPREAD = 16;
const MATCHES_AN_IMAGE_OR_BRAND = ["$screenshot-backdrop", "$discord-text"];

function isNearGrey(hex) {
  const digits = hex.length < 6 ? [...hex.slice(0, 3)].map((digit) => digit + digit) : hex.slice(0, 6).match(/../g);
  const channels = digits.map((digit) => parseInt(digit, 16));
  return Math.max(...channels) - Math.min(...channels) <= GREY_SPREAD;
}

test("a page has no grey of its own, not even a named one", () => {
  const greys = pageStylesheets().flatMap((file) =>
    read(file)
      .split(/\r?\n/)
      .filter((line) => !MATCHES_AN_IMAGE_OR_BRAND.some((name) => line.startsWith(name)))
      .filter((line) =>
        /rgba\(255,\s*255,\s*255/.test(line)
        || [...line.matchAll(/#(?!000\b)([0-9a-f]{3,8})\b/gi)].some(([, hex]) => isNearGrey(hex)))
      .map((line) => `${file}: ${line.trim()}`)
  );
  assert.deepEqual(greys, []);
});

const BACKDROP_WORDS = ["app/features/hall-of-fame/ap-chest-looters-page.component.scss: .dungeon-name"];

function isDarkGreyText(value, scss) {
  const [, name] = value.match(/^\$([\w-]+)$/) ?? [];
  const color = (name && scss.match(new RegExp(`^\\$${name}:\\s*([^;]+);`, "m"))?.[1]) ?? value;
  if (color.startsWith("rgba(")) {
    return true;
  }
  const [, hex] = color.match(/^#([0-9a-f]{3,8})$/i) ?? [];
  if (!hex || !isNearGrey(hex)) {
    return false;
  }
  const full = hex.length < 6 ? [...hex.slice(0, 3)].map((digit) => digit + digit).join("") : hex.slice(0, 6);
  return luminance(`#${full}`) < luminance(token("text-muted"));
}

test("no page has grey text darker than the muted text colour", () => {
  const tooDark = filesUnder("app/features", ".scss").flatMap((file) => {
    const scss = read(file);
    return rules(scss).flatMap(({ selector, own }) =>
      [...own.matchAll(/(?:^|[\s;])color:\s*([^;]+)/g)]
        .map(([, value]) => value.trim())
        .filter((value) => isDarkGreyText(value, scss) && !BACKDROP_WORDS.includes(`${file}: ${selector}`))
        .map((value) => `${file}: ${selector}: ${value}`)
    );
  });
  assert.deepEqual(tooDark, []);
});

const OWN_TITLE_LOOK = [
  "app/features/hall-of-fame/ap-chest-looters-page.component.html",
  "app/features/hall-of-fame/hall-of-fame-page.component.html",
  "app/features/mythic-plus/legion-key-history-page.component.html",
  "app/features/support/support-page.component.html",
];

function filesUnder(folder, extension) {
  return fs
    .readdirSync(path.join(src, folder), { recursive: true })
    .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith(extension));
}

function withoutNestedRules(body) {
  const outer = body.replace(/#\{[^{}]*\}/g, "").replace(/\{[^{}]*\}/g, ";");
  return outer === body ? body : withoutNestedRules(outer);
}

function rules(scss) {
  const found = [];
  const open = [];
  let start = 0;
  for (let index = 0; index < scss.length; index++) {
    if (scss.startsWith("#{", index)) {
      index = scss.indexOf("}", index);
    } else if (scss[index] === ";") {
      start = index + 1;
    } else if (scss[index] === "{") {
      open.push({ selector: scss.slice(start, index).trim().replace(/\s+/g, " "), bodyStart: index + 1 });
      start = index + 1;
    } else if (scss[index] === "}") {
      const { selector, bodyStart } = open.pop();
      const body = scss.slice(bodyStart, index);
      found.push({ selector, body, own: withoutNestedRules(body) });
      start = index + 1;
    }
  }
  return found;
}

test("every page heading is a visible title or a hidden page name", () => {
  const plain = filesUnder("app/features", ".html")
    .filter((file) => !OWN_TITLE_LOOK.includes(file))
    .flatMap((file) =>
      [...read(file).matchAll(/<h1\b[^>]*>/g)]
        .filter(([tag]) => !/class="page-(title|name)"/.test(tag))
        .map(([tag]) => `${file}: ${tag}`)
    );
  assert.deepEqual(plain, []);
});

test("a visible title names a character, guild, boss or log, never the page", () => {
  const pageNames = filesUnder("app/features", ".html")
    .filter((file) => !OWN_TITLE_LOOK.includes(file))
    .flatMap((file) =>
      [...read(file).matchAll(/<h1\b[^>]*class="page-title[^>]*>([\s\S]*?)<\/h1>/g)]
        .filter(([, text]) => !/^\s*(\{\{|<|No Mythic\+ runs|Which )/.test(text))
        .map(([, text]) => `${file}: ${text.trim()}`)
    );
  assert.deepEqual(pageNames, []);
});

const PROMO_PAGE = "app/features/mythic-plus/legion-key-history-page.component";

test("one shared rule draws every section heading", () => {
  const rule = rules(read("scss/styles.scss")).find(({ selector }) => selector === ".section-title");
  assert.match(rule?.own ?? "", /font-size: \$size-lg;/);

  const ownLook = [...filesUnder("app/shared", ".html"), ...pageFiles(".html")]
    .filter((file) => file !== `${PROMO_PAGE}.html`)
    .flatMap((file) =>
      [...read(file).matchAll(/<h2\b[^>]*>/g)]
        .filter(([tag]) => !/class="(section-title|page-title|page-name|visually-hidden)"/.test(tag))
        .map(([tag]) => `${file}: ${tag}`)
    );
  assert.deepEqual(ownLook, []);

  const restyled = tokenStylesheets()
    .filter((file) => file !== `${PROMO_PAGE}.scss`)
    .flatMap((file) =>
      rules(read(file))
        .filter(({ selector, own }) => /(^|[\s,])h2$/.test(selector) && /(?:^|[\s;])(?:color|font(?:-\w+)?|line-height):/.test(own))
        .map(({ selector }) => `${file}: ${selector}`)
    );
  assert.deepEqual(restyled, []);
});

test("table headers are in sentence case", () => {
  const uppercase = filesUnder("app", ".scss")
    .flatMap((file) =>
      rules(read(file))
        .filter(({ selector, own }) => /(^|[\s,>])(th|thead|\.table-head)\b/.test(selector) && /text-transform:\s*uppercase/.test(own))
        .map(({ selector }) => `${file}: ${selector}`)
    );
  assert.deepEqual(uppercase, []);
});

test("no page restyles the Reset button, the segmented switches or the dropdown", () => {
  const restyled = filesUnder("app/features", ".scss").flatMap((file) =>
    rules(read(file))
      .filter(({ selector, own }) =>
        /(reset-button|filter-reset|reset-filters|filter-select|segmented|view-switch|bracket-switch|content-switcher)(\s+button)?$/.test(selector)
        && /(?:^|[\s;])(?:background|border|border-radius|font-size|font-weight|height):/.test(own))
      .map(({ selector }) => `${file}: ${selector}`)
  );
  assert.deepEqual(restyled, []);
  const compact = filesUnder("app", ".html").filter((file) => /<app-filter-dropdown\b[^>]*\[compact\]/.test(read(file)));
  assert.deepEqual(compact, []);
});

const PLAIN_PAGES = [
  "app/features/hall-of-fame/hall-of-fame-page.component.scss",
  "app/features/ladder/compare-page.component.scss",
  "app/features/mythic-plus/legion-key-history-page.component.scss",
  "app/features/support/support-page.component.scss",
  "app/features/support/support-page.motion.scss",
];
const DECORATION = /(?:gradient\(|background-clip:\s*text|text-shadow:|box-shadow:(?! 0 \d+px \d+px rgba\(0, 0, 0)|drop-shadow\(|text-transform:\s*uppercase|letter-spacing:|monospace)/;

test("Hall of Fame, Compare, Support and the addon page have no gradients, glows or capitals", () => {
  const decorated = PLAIN_PAGES.flatMap((file) =>
    read(file)
      .split(/\r?\n/)
      .filter((line) => DECORATION.test(line) && !line.includes("::first-letter"))
      .map((line) => `${file}: ${line.trim()}`)
  );
  assert.deepEqual(decorated, []);
});

test("a row shows its faction with the shared edge, not with a tint of its own", () => {
  const tinted = filesUnder("app/features", ".scss").flatMap((file) =>
    rules(read(file))
      .filter(({ selector, own }) => /tr\.(Alliance|Horde|Mixed)\b/.test(selector) && /background/.test(own))
      .map(({ selector }) => `${file}: ${selector}`)
  );
  assert.deepEqual(tinted, []);
});

test("one shared rule draws the glow of every name on the ladder and Rare Achievements", () => {
  const glows = (file) => (read(file).match(/text-shadow:/g) ?? []).length;
  assert.equal(glows("app/shared/_tables.scss"), 1);
  assert.equal(glows("app/features/ladder/leaderboard-table.component.scss"), 0);
  assert.equal(glows("app/features/achievements/rare-achievements-page.component.scss"), 0);
});

const FLAT_ELEMENTS = [".difficulty-dot", ".legendary-item"];

test("difficulty dots and legendary icons have no glow", () => {
  const appRules = filesUnder("app", ".scss").flatMap((file) => rules(read(file)).map((rule) => ({ file, ...rule })));
  const glows = FLAT_ELEMENTS.flatMap((element) => {
    const drawn = appRules.filter(({ selector }) => selector.includes(element));
    assert.notEqual(drawn.length, 0, `${element} has a rule`);
    return drawn.flatMap(({ file, selector, body }) =>
      [...body.matchAll(/(?:box-shadow:|drop-shadow\()[^;]*/g)].map(([glow]) => `${file}: ${selector}: ${glow}`)
    );
  });
  assert.deepEqual(glows, []);
});

test("no template holds an emoji", () => {
  const emoji = filesUnder("app", ".html").flatMap((file) =>
    [...read(file).matchAll(/\p{Emoji_Presentation}/gu)].map(([symbol]) => `${file}: ${symbol}`)
  );
  assert.deepEqual(emoji, []);
});

const JOKE_LOOK = ["app/features/hall-of-fame/ap-chest-looters-page.component.scss"];

const MOVEMENT = /^(?:transform|translate|scale|rotate|width|height|left|top)\b/;

function transitions() {
  return ["app", "scss"]
    .flatMap((folder) => filesUnder(folder, ".scss"))
    .filter((file) => !ARTWORK.includes(file))
    .flatMap((file) =>
      [...read(file).matchAll(/(?:^|[\s;{])transition:\s*([^;}]+)/gm)]
        .flatMap(([, value]) => value.split(","))
        .map((value) => ({ file, value: value.trim().replace(/\s+/g, " ") }))
    )
    .filter(({ value }) => value !== "none");
}

const described = ({ file, value }) => `${file}: ${value}`;

test("a transition names the property it animates", () => {
  assert.deepEqual(transitions().filter(({ value }) => /^(?:all\b|[\d.]|var\()/.test(value)).map(described), []);
});

test("a transition takes its duration from the motion tokens, and movement its easing too", () => {
  const ownDuration = transitions().filter(({ value }) => !/ (?:var\(--dur(?:-fast|-slow)?\)|0s)(?: |$)/.test(value));
  assert.deepEqual(ownDuration.map(described), []);
  const ownEasing = transitions().filter(({ value }) => MOVEMENT.test(value) && !value.includes("var(--ease-"));
  assert.deepEqual(ownEasing.map(described), []);
});

test("every number is formatted for one locale, not the visitor's", () => {
  const visitorLocale = filesUnder("app", ".ts").flatMap((file) =>
    [...read(file).matchAll(/toLocaleString\((?:\)|undefined)|NumberFormat\((?:\)|undefined)/g)].map(([call]) => `${file}: ${call}`)
  );
  assert.deepEqual(visitorLocale, []);
});

const DATE_FORMAT = "app/shared/date-format.ts";
const READS_THE_CLOCK = [
  "app/core/time-zone-label.ts",
  "app/features/pvp/arena-character-stats.ts",
  "app/features/raids/raid-logs.ts",
];

test("every date is written by the shared date format", () => {
  const inCode = filesUnder("app", ".ts")
    .filter((file) => !file.endsWith(".spec.ts") && file !== DATE_FORMAT)
    .flatMap((file) =>
      [...read(file).matchAll(/toLocale(?:Date|Time)String\(|DateTimeFormat\(|\bDatePipe\b|\bformatDate\b/g)]
        .filter(([call]) => call !== "DateTimeFormat(" || !READS_THE_CLOCK.includes(file))
        .map(([call]) => `${file}: ${call}`)
    );
  assert.deepEqual(inCode, []);
  const inTemplates = filesUnder("app", ".html").flatMap((file) =>
    [...read(file).matchAll(/\|\s*date\b(?:\s*:\s*'[^']*')?/g)].map(([pipe]) => `${file}: ${pipe}`)
  );
  assert.deepEqual(inTemplates, []);
});

test("labels are in sentence case, apart from initials and the joke page", () => {
  const capitals = filesUnder("app", ".scss")
    .filter((file) => !JOKE_LOOK.includes(file))
    .flatMap((file) =>
      rules(read(file))
        .filter(({ selector, own }) => /text-transform:\s*uppercase/.test(own) && !/(\.crest|::first-letter)$/.test(selector))
        .map(({ selector }) => `${file}: ${selector}`)
    );
  assert.deepEqual(capitals, []);
});

const OWN_CARD_LOOK = [
  "app/features/hall-of-fame/",
  "app/features/raids/raid-race-page",
];
const DRAWN_WITH_A_GRADIENT = [
  "app/features/achievements/new-rare-characters-page.component.scss: &::after",
  "app/features/mythic-plus/mythic-plus-records-page.component.scss: .record-level .level-value",
  "app/features/mythic-plus/mythic-plus-records-page.component.scss: &::before",
  "app/features/mythic-plus/mythic-plus-run-details.component.scss: .timer-fill",
  "app/features/mythic-plus/mythic-plus-run-details.component.scss: .timer-fill.over",
  "app/features/pvp/arena-rating-chart.component.scss: .plot",
  "app/features/pvp/rated-bg-picker-page.component.scss: &::after",
  "app/features/raids/raid-spec-output-chart.component.scss: .bar, .light-text .bar",
  "app/features/realm-stats/class-race-matrix.component.scss: i",
  "app/shared/_mythic-plus-shared.scss: &::after",
  "app/shared/_mythic-plus-shared.scss: &::before",
  "app/shared/_skeleton.scss: @media (prefers-reduced-motion: no-preference)",
];
const CARD = /(?:^|[\s.-])(?:card|tile|panel|header|hero|banner|feedback|results|strip|bounty|rival|room|not-found|empty-note|empty-cards)$/;
const CARD_FILL = /^(?:\$(?:surface-card|surface-raised|gold-surface)|none|transparent)$/;
const ROUNDEST_LITERAL_PX = 9;

function pageRules() {
  return ["app/features", "app/shared"]
    .flatMap((folder) => filesUnder(folder, ".scss"))
    .filter((file) => !ARTWORK.includes(file) && !OWN_CARD_LOOK.some((path) => file.startsWith(path)))
    .flatMap((file) => rules(read(file)).map((rule) => ({ file, ...rule })));
}

test("no page draws a card, header, filter bar or backdrop with a gradient", () => {
  const gradients = pageRules()
    .filter(({ own }) => /(?:^|[\s;])background(?:-image)?:[^;]*gradient\(/.test(own))
    .map(({ file, selector }) => `${file}: ${selector}`)
    .filter((rule) => !DRAWN_WITH_A_GRADIENT.includes(rule));
  assert.deepEqual(gradients, []);
});

test("a card takes its fill from the tokens", () => {
  const ownFill = pageRules().flatMap(({ file, selector, own }) =>
    selector.split(",").some((part) => CARD.test(part.trim()))
      ? [...own.matchAll(/(?:^|[\s;])background(?:-color)?:\s*([^;]+)/g)]
        .filter(([, value]) => !CARD_FILL.test(value.trim()))
        .map(([, value]) => `${file}: ${selector}: ${value.trim().replace(/\s+/g, " ")}`)
      : []
  );
  assert.deepEqual(ownFill, []);
});

test("no page rounds a corner more than the shared card, apart from pills and circles", () => {
  const rounder = pageRules().flatMap(({ file, selector, own }) =>
    [...own.matchAll(/(?:^|[\s;])border-radius:\s*([^;]+)/g)]
      .filter(([, value]) => pixels(value).some((amount) => amount > ROUNDEST_LITERAL_PX && amount !== 999))
      .map(([, value]) => `${file}: ${selector}: ${value.trim()}`)
  );
  assert.deepEqual(rounder, []);
});

const SMALLEST_LABEL_PX = 12;
const SYMBOL = /(?:\.star|-star|-arrow|-mark|-sigil|-link-icon)$/;

function smallestPixels(value) {
  const relative = value.match(/^([\d.]+)em$/);
  return relative ? Number(relative[1]) * 16 : Math.min(...pixels(value.replace(/^clamp\(([^,]+),[\s\S]*$/, "$1")));
}

test("no page label is smaller than 12px, apart from symbols", () => {
  const small = pageRules().flatMap(({ file, selector, own }) =>
    [...own.matchAll(/(?:^|[\s;])font(?:-size)?:\s*([^;]+)/g)]
      .filter(([, value]) => !SYMBOL.test(selector) && smallestPixels(value.trim()) < SMALLEST_LABEL_PX)
      .map(([, value]) => `${file}: ${selector}: ${value.trim()}`)
  );
  assert.deepEqual(small, []);
});

test("no template sets a text size of its own", () => {
  const sized = filesUnder("app", ".html").flatMap((file) =>
    [...read(file).matchAll(/\[style\.font-?size[^\]]*\]|style="[^"]*font-size/gi)].map(([binding]) => `${file}: ${binding}`)
  );
  assert.deepEqual(sized, []);
});

const NO_VALUE_FILE = "app/shared/missing-value.ts";
const SIGN_PAIR = /(["'`])-\1\s*:\s*(["'`])\+\2|(["'`])\+\3\s*:\s*(["'`])-\4/g;
const QUOTED_DASH = /(?:\?\?|\|\||[?:=]|\breturn)\s*(["'`])[-–]\1/g;
const DASH_IN_A_BLOCK = /(?<!\{)\{\s*[-–]\s*\}/g;
const DASH_IN_A_TAG = /<[\w-]+((?:\s+[^\s"'=<>/]+(?:="[^"]*")?)*)\s*>\s*([-–])\s*</g;

function appMarkup() {
  return [...filesUnder("app", ".html"), ...filesUnder("app", ".ts")]
    .filter((file) => !file.endsWith(".spec.ts") && file !== NO_VALUE_FILE)
    .map((file) => ({ file, text: read(file).replace(SIGN_PAIR, "") }));
}

test("a missing value is an en dash: NO_VALUE in code, a no-value element in a template", () => {
  assert.match(read(NO_VALUE_FILE), /NO_VALUE = '–';/);
  const own = appMarkup().flatMap(({ file, text }) => [
    ...[...text.matchAll(/—|&[mn]dash;/g), ...text.matchAll(QUOTED_DASH), ...text.matchAll(DASH_IN_A_BLOCK)]
      .map(([sign]) => `${file}: ${sign.replace(/\s+/g, " ")}`),
    ...[...text.matchAll(DASH_IN_A_TAG)]
      .filter(([, attributes, sign]) => sign !== "–" || !/\sclass="[^"]*\bno-value\b/.test(attributes))
      .map(([tag]) => `${file}: ${tag}`),
  ]);
  assert.deepEqual(own, []);
});

test("raid history leaves a missing winner empty, so the page draws the sign", () => {
  const { achievements } = JSON.parse(read("RealmFirstAchievements.json"));
  const typed = achievements.flatMap(({ name, results }) =>
    Object.entries(results)
      .filter(([, result]) => /^\s*[-–—]*\s*$/.test(result?.guild ?? "a guild"))
      .map(([realm]) => `${name}: ${realm}`)
  );
  assert.deepEqual(typed, []);
});

test("one shared rule draws every missing value in the muted text colour", () => {
  const rule = rules(read("scss/styles.scss")).find(({ selector }) => selector === ".no-value");
  assert.match(rule?.own ?? "", /color: \$text-muted;/);
  const restyled = filesUnder("app", ".scss").flatMap((file) =>
    rules(read(file))
      .filter(({ selector }) => /\.no-value\b/.test(selector))
      .map(({ selector }) => `${file}: ${selector}`)
  );
  assert.deepEqual(restyled, []);
});

const PAGE_WIDTHS = ["page-narrow", "page-standard", "page-wide"];
const PAGE_WIDTH = /^min\(\$(page-(?:narrow|standard|wide)), 100%\)$/;
const SIDE_PADDING = /(?:^|[\s;])padding: (?:\([^)]*\)|\S+) (?:16px|\$space-16)(?: |;)/;
const WIDEST_PART_PX = 800;
const DIALOGS = ["app/features/pvp/rated-battleground-player-history.component.scss: .player-history-modal"];
const tokenRules = () => tokenStylesheets().flatMap((file) => rules(read(file)).map((rule) => ({ file, ...rule })));

test("a page takes its maximum width from the tokens", () => {
  const widths = PAGE_WIDTHS.map((name) => pixels(token(name))[0]);
  assert.deepEqual(widths, [...widths].sort((first, second) => first - second));
  const ownWidth = tokenRules()
    .filter(({ file, selector }) => !DIALOGS.includes(`${file}: ${selector}`))
    .flatMap(({ file, selector, own }) =>
      [...own.matchAll(/(?:^|[\s;])((?:max-|min-|--[\w-]*)?width):\s*([^;]+)/g)]
        .filter(([, , value]) => pixels(value).some((amount) => amount > WIDEST_PART_PX))
        .map(([, name, value]) => `${file}: ${selector}: ${name}: ${value.trim()}`)
    );
  assert.deepEqual(ownWidth, []);
});

test("pages of one width start at the same left edge", () => {
  const pages = tokenRules().flatMap(({ file, selector, own }) => {
    const [, value] = own.match(/(?:^|[\s;])(?:max-)?width:\s*([^;]*\$page-[^;]*)/) ?? [];
    return value ? [{ rule: `${file}: ${selector}`, value: value.trim(), own }] : [];
  });
  assert.notEqual(pages.length, 0);
  const offEdge = pages
    .filter(({ value, own }) => !PAGE_WIDTH.test(value) || !(SIDE_PADDING.test(own) || own.includes("@include raid-page;")))
    .map(({ rule, value }) => `${rule}: ${value}`);
  assert.deepEqual(offEdge, []);
});

test("a page fills the screen before its own width applies, so it never shrinks to its table", () => {
  const shrinking = pageFiles("page.component.ts")
    .filter((file) => {
      const [, styleUrls] = read(file).match(/styleUrls?: (\[[^\]]*\]|'[^']*')/) ?? [, ""];
      const stylesheets = [...styleUrls.matchAll(/'([^']+\.scss)'/g)].map(([, url]) => path.posix.join(path.posix.dirname(file), url));
      return !stylesheets.flatMap((stylesheet) => rules(read(stylesheet)))
        .some(({ selector, own }) => /(?:^|;\s*):host$/.test(selector) && /(?:^|[\s;])width: 100%;/.test(own));
    });
  assert.deepEqual(shrinking, []);
});
