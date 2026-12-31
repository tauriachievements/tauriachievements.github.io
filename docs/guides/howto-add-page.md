# How to add a page

The Arena page (`features/pvp/arena-games-page.component.*` with `arena-games.ts`) is a
compact recent example to copy from.

## 0. Agree the shape first

A new route, its URL parameters and its place in the navigation are architectural decisions
(see [AGENTS.md](../../AGENTS.md)). Before writing code, agree with the owner:

- the path, and which nav section the page belongs to (label);
- the URL parameters and their defaults (defaults stay out of the URL);
- the data it reads. A new data file or format is a separate decision; see
  [howto-add-exporter.md](howto-add-exporter.md).

## 1. Files

In the folder of the page's menu section, `spa/src/app/features/<area>/`:

- `<name>-page.component.ts`, `.html`, `.scss`: the page.
- `<name>.spec.ts`, then `<name>.ts`: everything the page computes (filters, ranking, counts,
  formatting), as pure functions. Each function's spec comes first and is seen failing before
  the function is written ([testing.md](../testing.md)).

## 2. The component

```ts
@Component({
  selector: 'app-<name>-page',
  templateUrl: './<name>-page.component.html',
  styleUrls: ['./<name>-page.component.scss'],
  imports: [LoadStateComponent /* , DecimalPipe, … */],
  // Only when the page uses app-filter-dropdown:
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class <Name>PageComponent {
  private readonly dataFiles = inject(DataFileService);
  private readonly replaceUrl = injectReplaceUrl();
  // State in signals; derived values in computed().

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
  }
}
```

The shell renders the site header and the back-to-top button; the page only hands the header
its timestamp ([frontend.md](../frontend.md#the-app-shell-and-the-header-height-contract)).
The template starts with `<h1 class="page-name">`
([frontend.md](../frontend.md#titles-tables-and-controls)), and its loading and error states use
`<app-load-state>`. Give it a `[skeleton]` shaped like the part of the page the data fills
(`[skeleton]="['tiles:4', 'rows:10']"`), so the page never shows a spinner on an empty screen
([frontend.md](../frontend.md#loading-skeletons)).

- Load data only through `DataFileService`, or the area's data service when it has one.
- Write in-page state to the URL with `injectReplaceUrl()`, never `router.navigate`
  ([frontend.md](../frontend.md#url-state)).
- Reuse the shared building blocks and SCSS mixins ([frontend.md](../frontend.md#shared-building-blocks)).
- Give the page one of the three shared widths, `$page-standard` unless it holds only a short
  table ([frontend.md](../frontend.md#page-widths)).

## 3. The route

Add a lazy route to the feature's route file, `features/<area>/<area>.routes.ts`:

```ts
{
  path: '<path>',
  loadComponent: () => import('./<name>-page.component')
    .then(module => module.<Name>PageComponent)
},
```

Deep routes that belong to the page (a profile under its leaderboard) get their own entries.
Settings a page reads from the route's `data` go in a file with no logic in it (`raid-races.ts`):
the route files are in the startup bundle, and a module that both a route file and a lazy page
import is built into a chunk every page preloads.
A new feature folder gets its own `<area>.routes.ts`, spread into `app.routes.ts` in menu
order, before the guild pages and the final `'**'` redirect.
Never put a dot in a path or parameter: `404.html` won't redirect it.

## 4. The navigation

First raise the page count in both specs that pin it (34 today), and see them fail:

- `nav-sections.spec.ts`: `expect(paths).toHaveLength(…)`
- `update-bar.component.spec.ts`: `.site-drawer-page` count

A Raids page also goes into one of the section's groups (Logs & rankings, Analytics, Realm first race), so
add it to the group list in `nav-sections.spec.ts` ("splits Raids into…") and raise the Raids
drawer count in `update-bar.component.spec.ts` ("names the groups in the drawer").

Then add the page to its section in `core/nav-sections.ts` (`label`, optional short `tab`,
`path`; `includes` lists the deep routes that should highlight it), or to its group's `pages`
in a grouped section, and the specs pass. Nav labels are plain text in sentence case, with no emoji or icon;
`update-bar.component.spec.ts` fails on one.

Unlisted pages (guild pages, Rare Items) get a route but no nav entry.

## 5. Check it

- `npx ng test --watch=false` and `npm run test:scripts`.
- `npm run build`: no new budget warnings for the page's stylesheet or the initial bundle.
- In a real browser against the built `dist/` ([frontend.md](../frontend.md#checking-a-change-in-a-real-browser)):
  - open the page by deep link (with its parameters) as well as through the menu;
  - check 320, 360, 390 and 412 px for sideways scroll, plus 768 px and desktop;
  - turn on reduced motion if the page animates.
- In the PR, list the choices you made under "Choices to confirm".
