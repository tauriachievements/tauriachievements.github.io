# Motion and rendering

The Mythic+, Raids, Support and Addon pages animate, and in the Christmas season so does every
page ([frontend.md](frontend.md#the-christmas-theme)). The browser behaviour below has broken
that animation silently before, with the build and tests still green. Read this before
touching motion or layering.

## The pieces

- **Tokens** in `src/scss/_motion.scss`: `--ease-out`, `--ease-in-out`, `--ease-spring`,
  `--dur-fast`, `--dur`, `--dur-slow`. `--ease-spring` must stay in step with `SPRING` in
  `src/app/shared/motion/motion.ts`, which the directives use for Web Animations.
- **Transitions** name the properties that change, never `all`: `all` also animates whatever a
  later rule happens to touch. The duration is `--dur-fast` for feedback (hover, focus, press),
  `--dur` for something that opens or moves, and `--dur-slow` for bars that grow. Movement
  (`transform`, `translate`, `scale`, a size or a position) takes its easing from the tokens too; a
  colour, shadow or opacity fade uses `ease`. `scripts/style-tokens.test.js` checks all of this.
- **Loops.** What runs forever: the header's Support button (its pulse and glint stay by the
  owner's decision), the giveaway badge, the guild badges, the Christmas theme, loading states, the
  raid race replay hint, the hourglass of a season that hasn't started, and the dot beside "Season
  in progress" on Hall of Fame. Don't add another without asking. The seal on the Mythic+ records
  page stands still.
- **Keyframes:** every one the M+ and Support motion uses is global in `_motion.scss`, with an
  `mp-` prefix (see the first gotcha).
- **Skeletons:** `mp-skeleton-sweep` moves one light band across every skeleton bone and every
  image still downloading. The bones' gradient is `background-attachment: fixed`, so they all
  show the same band at once ([frontend.md](frontend.md#loading-skeletons)). The boot skeleton
  in `index.html` runs before any stylesheet loads, so it has its own inline copy, `boot-sweep`.
- **Page changes:** `withViewTransitions()`, skipped on the first navigation. `_motion.scss` styles `::view-transition-old/new`
  and gives `.update-bar` its own `view-transition-name`, so the header stays put while the
  page changes. The old page fades out quickly and the new one rises in, with
  `mix-blend-mode: normal`: the browser's default `plus-lighter` brightens the moment the two
  pages overlap. `characterTransitionName()` (`motion.ts`) names a character's crest and name
  so they glide between pages. It hashes the key, because keys can hold `#` and Cyrillic.
- **Directives:**

  | Directive | Does |
  |---|---|
  | `appGlide` | slides one highlight to a switch's `.active` option (`glide-pill` / `glide-frame` mixins) |
  | `appReveal` | plays an entrance once, when the host scrolls into view (`data-reveal` pending → in → removed) |
  | `appCountUp` | counts a number up to its value |
  | `appFlip` | animates a re-ordered, re-sized chart into its new shape |
  | `appSpotlight` | follows the mouse in `--spot-x` / `--spot-y` to light a card's border |
  | `appDecode` | scrambles text into place over an `aria-hidden` overlay; the real text stays for layout and screen readers |
  | `appScrollRise` | marks only the elements that start below the fold for a scroll-driven rise |

- **Directive details:**
  - `appCountUp` replaces its host's content, so leave the host empty. A first value counts up
    from zero; a later one counts on from the number shown, so switching Season / This week
    rolls the numbers. Text without a number is written as it is, and so is a rank (`#3`):
    counting up from `#0` would read as passing through better ranks. It writes the DOM from
    `requestAnimationFrame`, so counting runs no change detection.
  - `appDecode` never touches the host's text: while it decodes the text isn't painted
    (`-webkit-text-fill-color`, so icons and borders that use `currentColor` stay) and an overlay
    draws the characters. Elements marked `aria-hidden` are left alone. Don't nest one decoding
    host inside another.
  - `appReveal` sets `data-reveal="pending"` before the first paint, `in` once the host's top is
    on screen, and removes it when the entrance is over, so a later re-render doesn't replay it.
    The component's stylesheet holds the animation under those two attribute values.
  - `appFlip` takes something that changes with the content as its value, and runs after each
    render in which it changed; the first render only records positions.
- **Expand and collapse** use Angular's built-in `animate.leave`, on the element inside the
  `@if`. The `details-reveal` mixin (`_mythic-plus-shared.scss`) opens and closes a panel by
  height: the element inside the `@if` carries `animate.leave="details-leaving"` and is (or, for
  a table row, holds) a `.details-reveal` whose one child `.details-clip` holds the content. A
  table row can't shrink, so it fades for as long as the panel inside takes to close.
- **Chart tooltips** grow out of what they point at: `tooltip-pop` on the tooltip,
  `tooltip-shown` in each rule that opens it. The scan-change tooltips (rank and score arrows)
  open at once, with no transition or delay.
- **Chart lines** draw in by uncovering them with a clip, not with `stroke-dashoffset`: the
  stroke doesn't scale with the chart, so a dash draw comes out uneven. The Score / Gap switch
  morphs a line through the CSS `d` property, which can transition; browsers without it keep
  the `d` attribute and jump.
- **Addon page screenshots** rotate on their own. The fill in the active tab
  (`.showcase-progress`) is the clock: its `animationend` shows the next screenshot, every
  `SCREENSHOT_ROTATE_MS` (7 s). It pauses while the shown screenshot is still downloading, a
  mouse is over the showcase or less than half of it is on screen, and stops for good once the
  reader picks or focuses a tab. Under reduced
  motion it never starts. The fill grows by `width`, not a transform, so the tab label keeps
  LCD text (see the layer gotcha below).
- **The header's Support button pulses**, starting 2 s after it appears: its border and a gold
  halo breathe in and out every 2.5 s (`mp-support-pulse`), and every fourth pulse a warm sheen
  sweeps across it at the pulse's peak (`mp-support-glint` on its `::after`, 10 s, started
  750 ms later to stay in step). Both animate only `background-position`, `box-shadow` and
  `border-color`, so the button never gets a layer of its own and the label keeps LCD text.
  Hovering stops the pulse, plays one sheen and holds a steady halo; keyboard focus stops it so
  the focus ring shows; on /support it doesn't run.
- **The giveaway badge** ([frontend.md](frontend.md#the-giveaway-badge)) uses the same language:
  its "Giveaway!" label pulses and glints with `mp-support-pulse` and `mp-support-glint`, on the
  Support button's timings, and hovering or focusing it stops them the same way. The mount floats
  3 px up and down every 3.2 s (`mp-giveaway-float`, the `translate` property only), and grows to
  `scale: 1.06` under a mouse. The badge has its own `view-transition-name`, `giveaway-badge`, so
  it stays put while the page changes beneath it. Under reduced motion it stands still.
- **The Mythic+ waiting room's hourglass** (`app-mythic-plus-season-waiting`) turns over every
  3 s: `mp-hourglass-turn` makes two half-turns in its 6 s loop, so it ends where it started and
  loops without a jump. The sand doesn't move.
- **Guild badges** (`app-guild-badge`, `shared/`) are a few guilds' own animated badges.
  `GUILD_BADGES` (`shared/guild-badge.ts`) names each guild by realm and name and picks its
  badge. A badge sits after the realm in the guild's rows on Raid Logs Guilds, Fastest
  Clears and a boss's Fastest and Latest kills, and on the Mythic+ Guilds view (table and phone
  cards); beside the guild name in the raid leaderboard's centred Guild column, for each of its
  players, positioned off the name's right edge and centred on it vertically, so the name stays
  centred like every other guild (that column, and so the badge, are hidden on phones); and
  after the name in the headings of its guild page, its kill logs and its full runs
  (`size="heading"`). Only the SVG groups inside move, so nothing gets a layer of its own and
  the table text keeps LCD rendering. Negative vertical margins keep rows and headings at their
  height. Under reduced motion every badge stands still.
- **deeznuts' hanging nuts** are two walnuts hanging on cords from a "DEEZ" tag, 32 × 28 px
  (40 × 35 beside a heading). Each nut swings ±6° from
  where its cord meets the tag (`mp-nut-swing`, 2.8 s; the right one 0.3 s ahead, so they
  jostle). Hovering the nuts, or hovering or focusing a link around them, plays `mp-nut-jiggle`
  once, the right nut 90 ms behind (the `rotate` property).
- **Punishers' skull** is a distressed white skull with long teeth and bullet holes, 22 × 24 px
  (29 × 32 beside a heading). Every 4.2 s its eye sockets flicker red (`mp-skull-glare`, the
  glare paths' `opacity`). Hovering the skull, or hovering or focusing a link around it, plays
  `mp-skull-recoil` once: the skull jolts as if hit, tipping and swelling from the base of its
  teeth (`rotate` and `scale`), while `mp-skull-flare` holds the eyes lit.
- **Outlaws' hooded rogue** is an elf in a gold-trimmed blue hood and lion bandana, with an
  Alliance flag on a pole behind him, 28 × 28 px (36 × 36 beside a heading). The flag waves from
  its pole (`mp-outlaw-flag-wave`, 3.2 s, `transform: skewY() scaleX()` on the cloth) while a
  fold runs across it to the fly end (`mp-outlaw-flag-ripple`, 1.6 s, `translate` and
  `opacity`), and every 4.6 s his eyes glow brighter (`mp-outlaw-eye-glow`, the glow ellipses'
  `opacity`). Hovering him, or hovering or focusing a link around him, plays `mp-outlaw-lean`
  once: he leans in and grows a little from his shoulders (`rotate` and `scale`), winks his
  right eye (`mp-outlaw-wink`, `scale` on the eye) and his eyes stay lit (`mp-outlaw-eye-flare`).
- **Endless' infinity logo** is the guild's own silver logo, not a drawing:
  `assets/guild-badges/endless.webp` (the logo cropped to its edges, 120 × 110), an SVG `<image>`
  shown at 28 × 26 px (36 × 33 beside a heading). Every 4.8 s a glint sweeps across it in 0.7 s
  (`mp-endless-glint`): a brightened copy of the logo (`endless-glint.webp`) shows through a
  narrow slanted window, a nested `<svg>`, which clips without an id. The window slides across
  while the copy inside it slides back by the same amount (`mp-endless-glint-hold`), so the copy
  stays on the logo and the glint never draws outside it. The badge references no ids
  (`url(#…)`), so nothing depends on how a browser resolves a fragment against
  `<base href="/">`. Hovering it, or hovering or focusing a link around it, plays
  `mp-endless-turn` once: it turns and swells from its centre (`rotate` and `scale`), while
  `mp-endless-sweep` and `mp-endless-sweep-hold` run the glint across straight away.
- **Miracle's demon head** is the guild's own green logo, `assets/guild-badges/miracle.webp`
  (cropped to its edges, 114 × 120), shown at 26 × 27 px (34 × 36 beside a heading). It never
  moves. Its eyes are holes in the logo, so `miracle-eyes.webp` (the eyes filled with pale fel
  light, with a green halo around them) sits behind it and keeps them lit, and a second copy of
  it in front flares every 4.4 s (`mp-miracle-eyes-flare`, `opacity`), spilling the glow onto the
  face. Hovering it, or hovering or focusing a link around it, lights it up instead of moving it,
  and only a little: `miracle-lit.webp`, the head a touch brighter with a faint green rim, fades
  in over the logo (an `opacity` transition, 280 ms). The eyes turn dark red at once:
  `miracle-red-eyes.webp` (the eyes filled dark red with a hot red centre, and a wide dark red
  glow over the face around them) covers the green eyes, the green flare stops, and the red eyes
  burn brighter and dimmer while the hover lasts (`mp-miracle-red-eyes-burn`, 1.6 s). The rim
  reaches 14 units past the logo on every side, so that image sits at `x="-14" y="-14"` and
  draws outside the badge's box. The lit look is drawn into an image rather than made with a
  CSS `filter` on the badge, because Chrome runs a `filter` transition on the compositor and
  gives the badge a layer of its own while it runs. Under reduced motion the eyes stay lit
  without flaring, and a hover shows the lit-up head and the red eyes at once.
- **The Echoes' E** is the guild's own white brush-stroke logo, `assets/guild-badges/echoes.png`
  (64 × 60, the original file), shown at 26 × 24 px (34 × 32 beside a heading). The E itself never
  moves or changes. Three hidden copies of it sit behind it, and an echo is one of them growing
  out of the E's stem while it fades (`scale` and `opacity`). Every 4.6 s two faint echoes leave
  it, 260 ms apart (`mp-echoes-pulse`). Hovering it, or hovering or focusing a link around it,
  plays `mp-echoes-burst` once: three stronger, wider echoes, 150 ms apart. The echoes draw
  outside the badge's box. Under reduced motion there are none.
- **Christmas snow** (`app-snowfall`) moves each flake with two animations and nothing else:
  `mp-snow-fall` slides the `translate` property from just above the screen to just below it, at
  the flake's own speed, and `mp-snow-sway` swings its `transform` from side to side by the flake's
  `--drift`. Each flake starts part-way through its fall (a negative delay), so the first screen
  already has snow on it. Both run on the compositor: with nothing else moving, a page with snow
  does no style recalculation at all. On a page where something else restyles every frame (the
  Support pulse, the ladder), the flakes add about 0.3 ms to each of those frames. The layer has
  its own `view-transition-name`, `snowfall`: its old snapshot is hidden and its new one isn't
  animated, so the snow keeps falling while the page changes beneath it.
- **Christmas lights** under the header twinkle by colour: each of the four colours is one layer,
  and `mp-lights-twinkle` dims it to 40% and back every 3.2 s, each colour 0.8 s after the last.
  Only `opacity` moves.
- Under reduced motion the snow isn't shown at all (still flakes would read as specks of dust),
  and the lights glow without twinkling.
- **Reduced motion:** wrap animation in the `motion-safe` mixin
  (`@media (prefers-reduced-motion: no-preference)`). The directives check
  `prefersReducedMotion()` and do nothing when it's on. View transitions are switched off
  under `reduce`.

## Gotchas

**Component keyframes referenced inside `@media` don't run.** Angular's emulated encapsulation
renames a component's own `@keyframes`, but it only rewrites `animation:` references in
top-level rules. Inside `@media (prefers-reduced-motion: no-preference) { … }` the reference
keeps the plain name and matches nothing. That's why every animation used inside `motion-safe`
gets a global `mp-*` keyframe in `_motion.scss`. To check a build:
`grep -o "animation:[^;}]*" dist/**/*.js`. Every name must be `mp-*` or end in
`_ngcontent-*`.

**`backdrop-filter` inside the header blurs nothing.** The `view-transition-name` on
`.update-bar` makes the header a backdrop root. Use opaque backgrounds there.

**Layer promotion turns off LCD text on Windows** (text renders grey and soft). Each of these
keeps an element, or the whole page, on its own compositing layer:

- any `mix-blend-mode` on a page element, even at `opacity: 0`;
- `animation-fill-mode: both` on an entrance, which leaves `filter: blur(0)` or
  `translate: 0px` behind. Entrances that end on the static value use `backwards`;
- scroll-driven animations (`animation-timeline: view()`), which keep their element layered
  for good. That's why `appScrollRise` marks only the elements that start below the fold.

Check with pixel or colour samples against a reduced-motion run, not by eye.

**A glow behind an element jumps in front of it** once that element becomes a stacking
context. A `::before` glow with `z-index: -1` sits behind the element's background only while
the element is not one; a `view-transition-name`, a transform, `scale` / `translate`, or
`opacity < 1` makes it one. Put names and motion on the image inside, not on the element with
the glow.

**Text effects:**

- Chrome doesn't kern across element boundaries, so splitting text into per-letter spans
  shifts it by fractions of a pixel. `appDecode` draws an overlay at each grapheme's `Range`
  rect instead.
- An absolutely positioned `::after` inside a line is a line-break opportunity.
- Setting `element.style` and then removing the `style` attribute can leave `style=""` behind.

**`background-size` keyframes** need one value per background layer, or the browser can't
interpolate and jumps at 50%.

**A hover animation that reuses the looping animation's keyframes plays nothing.** When a rule
changes only the duration, delay or iteration count of a running CSS animation, the animation
keeps its elapsed time instead of restarting. A one-shot hover rule with the same keyframe name
therefore finishes the moment it applies, since the loop has been running since the page
loaded. Give the hover its own keyframes, as every guild badge does.

## Product rules

- No entrance animation on leaderboard table rows. The owner removed it; don't suggest it
  again. Expanding and collapsing row details is fine.
- Charts keep WoW class colours.
- Motion should look premium and minimal: short, eased, never in the way of reading numbers.
