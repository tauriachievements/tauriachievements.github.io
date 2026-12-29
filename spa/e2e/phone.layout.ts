import { Page, expect, test } from '@playwright/test';
import { openPage, openPageBeforeImages } from './page-setup';
import { CENTRED_COLUMNS, LEFT_COLUMNS, PHONE_WIDTHS, SIDEWAYS_BY_DESIGN, VISUAL_PAGES, VISUAL_VIEWPORTS, VisualPage, widePageWidths } from './visual-pages';

interface Finding {
  readonly rule: 'scrolls-sideways' | 'cut-off' | 'text-cut' | 'covered-at-page-end';
  readonly where: string;
  readonly detail: string;
}

function findLayoutProblems(sidewaysByDesign: readonly string[]): Finding[] {
  const findings: Finding[] = [];
  const viewportWidth = document.documentElement.clientWidth;
  const isShown = (element: Element) => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return box.width > 1 && box.height > 1 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.01;
  };
  const describe = (element: Element) => {
    let host: Element | null = element;
    while (host && !host.tagName.startsWith('APP-')) {
      host = host.parentElement;
    }
    const classes = typeof element.className === 'string' && element.className.trim() ? `.${element.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${host ? `${host.tagName.toLowerCase()} ` : ''}${element.tagName.toLowerCase()}${classes}`;
  };
  const textOf = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const clips = (style: CSSStyleDeclaration) => /(hidden|clip)/.test(style.overflowX);
  const scrolls = (style: CSSStyleDeclaration) => /(auto|scroll)/.test(style.overflowX);
  const textRight = (node: Node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().right;
  };
  const extentOf = (element: Element, style: CSSStyleDeclaration) => {
    const box = element.getBoundingClientRect();
    if (element.children.length > 0 || clips(style) || !textOf(element)) {
      return box;
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    return { left: Math.min(box.left, text.left), right: Math.max(box.right, text.right) };
  };

  for (const element of Array.from(document.querySelectorAll('body *'))) {
    if (!isShown(element)) {
      continue;
    }
    const style = getComputedStyle(element);
    if (scrolls(style) && element.scrollWidth > element.clientWidth + 2 && !sidewaysByDesign.some(selector => element.matches(selector))) {
      findings.push({ rule: 'scrolls-sideways', where: describe(element), detail: `${element.scrollWidth} px in ${element.clientWidth} px: "${textOf(element)}"` });
    }

    if (element.children.length > 0 && clips(style) && !(style.textOverflow === 'ellipsis' && style.display.includes('block'))) {
      const edge = element.getBoundingClientRect().right;
      const cutText = Array.from(element.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() && textRight(node) > edge + 2);
      if (cutText) {
        findings.push({ rule: 'text-cut', where: describe(element), detail: `"${textOf(element)}"` });
      }
    }

    const isLeaf = element.children.length === 0 || /^(IMG|SVG|CANVAS|BUTTON|A|INPUT|SELECT)$/i.test(element.tagName);
    if (!isLeaf) {
      continue;
    }
    if (element.children.length === 0 && textOf(element) && clips(style) && element.scrollWidth > element.clientWidth + 2 && style.textOverflow !== 'ellipsis') {
      findings.push({ rule: 'text-cut', where: describe(element), detail: `"${textOf(element)}"` });
    }

    const box = extentOf(element, style);
    for (let ancestor = element.parentElement; ancestor && ancestor !== document.documentElement; ancestor = ancestor.parentElement) {
      const ancestorStyle = getComputedStyle(ancestor);
      if (scrolls(ancestorStyle)) {
        break;
      }
      if (!clips(ancestorStyle) && ancestor !== document.body) {
        continue;
      }
      const frame = ancestor === document.body ? { left: 0, right: viewportWidth, width: viewportWidth, height: 2 } : ancestor.getBoundingClientRect();
      const croppedOnBothSides = box.left < frame.left && box.right > frame.right;
      const outside = Math.max(box.right - frame.right, frame.left - box.left);
      if (frame.width > 2 && frame.height > 1 && !croppedOnBothSides && outside > 3 && ancestorStyle.textOverflow !== 'ellipsis') {
        findings.push({ rule: 'cut-off', where: describe(element), detail: `"${textOf(element)}" runs ${Math.round(outside)} px past ${describe(ancestor)}` });
      }
      break;
    }
  }
  return findings;
}

function findControlsCoveredAtPageEnd(): Finding[] {
  const findings: Finding[] = [];
  const bottomLayers = Array.from(document.querySelectorAll('body *')).filter(element => {
    const style = getComputedStyle(element);
    const anchoredToBottom = style.position === 'fixed' ? element.getBoundingClientRect().top > innerHeight / 2 : style.position === 'sticky' && style.top === 'auto' && style.bottom !== 'auto';
    return anchoredToBottom && element.tagName !== 'DIALOG';
  });
  for (const control of Array.from(document.querySelectorAll('a[href], button, select, input, [role=button], [role=tab]'))) {
    const box = control.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || box.bottom < 0 || box.top > innerHeight || bottomLayers.some(layer => layer.contains(control))) {
      continue;
    }
    const hit = document.elementFromPoint(box.left + box.width / 2, Math.min(box.top + box.height / 2, innerHeight - 1));
    const layer = hit ? bottomLayers.find(candidate => candidate.contains(hit)) : undefined;
    if (layer && !control.contains(hit)) {
      findings.push({ rule: 'covered-at-page-end', where: (control.textContent ?? control.getAttribute('aria-label') ?? '').trim().slice(0, 30), detail: `under ${layer.tagName.toLowerCase()}.${String(layer.className).split(' ')[0]}` });
    }
  }
  return findings;
}

async function expectNoLayoutProblems(page: Page, visualPage: VisualPage, width: number): Promise<void> {
  await openPage(page, visualPage);
  const sidewaysByDesign = SIDEWAYS_BY_DESIGN.filter(entry => !entry.phonesOnly || PHONE_WIDTHS.includes(width));
  const problems = await page.evaluate(findLayoutProblems, sidewaysByDesign.map(entry => entry.selector));
  if (!visualPage.clicks?.length) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    problems.push(...(await page.evaluate(findControlsCoveredAtPageEnd)));
  }
  const unique = [...new Map(problems.map(problem => [`${problem.rule} ${problem.where}`, problem])).values()];
  expect(unique.map(problem => `${problem.rule}: ${problem.where} | ${problem.detail}`), `${visualPage.path} at ${width} px`).toEqual([]);
}

for (const width of PHONE_WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 780 }, isMobile: true, hasTouch: true });

    for (const visualPage of VISUAL_PAGES.filter(entry => !entry.fail && entry.only !== 'desktop')) {
      test(visualPage.name, ({ page }) => expectNoLayoutProblems(page, visualPage, width));
    }
  });
}

function findCutMenuLabels(): string[] {
  return Array.from(document.querySelectorAll('.site-nav-panel .site-nav-page-label'))
    .filter(label => label.getBoundingClientRect().width > 0 && label.scrollWidth > label.clientWidth)
    .map(label => (label.textContent ?? '').trim());
}

test.describe('desktop menus', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('show every label whole', async ({ page }) => {
    await openPage(page, VISUAL_PAGES[0]);
    const cut = new Set<string>();
    const triggers = page.locator('button.site-nav-trigger');
    for (let index = 0; index < (await triggers.count()); index++) {
      await triggers.nth(index).click();
      await page.waitForTimeout(300);
      (await page.evaluate(findCutMenuLabels)).forEach(label => cut.add(label));
      const groups = page.locator('.site-nav-panel:not([hidden]) .site-nav-group');
      for (let groupIndex = 0; groupIndex < (await groups.count()); groupIndex++) {
        await groups.nth(groupIndex).click();
        await page.waitForTimeout(300);
        (await page.evaluate(findCutMenuLabels)).forEach(label => cut.add(label));
      }
      await page.keyboard.press('Escape');
    }
    expect([...cut]).toEqual([]);
  });
});

function findMisalignedColumns({ left, centred }: { left: readonly string[]; centred: readonly string[] }): string[] {
  const alignment = (cell: Element) => getComputedStyle(cell).textAlign.replace(/^-(webkit|internal)-/, '').replace('start', 'left');
  const problems = new Set<string>();
  for (const table of Array.from(document.querySelectorAll('table'))) {
    const headers = Array.from(table.querySelectorAll(':scope > thead > tr:last-child > *'));
    const rows = Array.from(table.querySelectorAll(':scope > tbody > tr')).filter(row => row.children.length === headers.length);
    headers.forEach((header, column) => {
      const label = (header as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
      if (!label || !rows.length || header.querySelector(':scope > .visually-hidden:only-child')) {
        return;
      }
      const expected = left.includes(label) ? 'left' : centred.includes(label) ? 'center' : alignment(header);
      const found = [...new Set([header, ...rows.map(row => row.children[column])].map(alignment))];
      if (found.length > 1 || found[0] !== expected) {
        problems.add(`${label}: ${found.join(' and ')}, not ${expected}`);
      }
    });
  }
  return [...problems];
}

test.describe('table columns', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  for (const visualPage of VISUAL_PAGES.filter(entry => !entry.fail && !entry.hold && !entry.fill && !entry.date && entry.only !== 'phone')) {
    test(visualPage.name, async ({ page }) => {
      await openPage(page, visualPage);
      expect(await page.evaluate(findMisalignedColumns, { left: LEFT_COLUMNS, centred: CENTRED_COLUMNS }), visualPage.path).toEqual([]);
    });
  }
});

function findHiddenPlaceholders({ minLift, frameEdge }: { minLift: number; frameEdge: number }): string[] {
  const channels = (color: string) => {
    const [red, green, blue, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
    const scale = color.startsWith('color(') ? 255 : 1;
    return { rgb: [red * scale, green * scale, blue * scale], alpha };
  };
  const brightness = (layers: Element[]) => {
    const painted = layers.reduceRight((under, element) => {
      const { rgb, alpha } = channels(getComputedStyle(element).backgroundColor);
      return under.map((value, index) => rgb[index] * alpha + value * (1 - alpha));
    }, [0, 0, 0]);
    return 0.2126 * painted[0] + 0.7152 * painted[1] + 0.0722 * painted[2];
  };
  const ancestorsOf = (element: Element) => {
    const ancestors: Element[] = [];
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      ancestors.push(ancestor);
    }
    return ancestors;
  };
  const nameOf = (element: Element) => [element.tagName.toLowerCase(), ...Array.from(element.classList)].join('.');
  const problems = new Set<string>();

  for (const image of Array.from(document.querySelectorAll('app-root img:not([data-loaded])'))) {
    const ancestors = ancestorsOf(image);
    const isWaiting = image.getAttribute('data-held') === 'waiting';
    const placeholder = isWaiting ? ancestors[0] : image;
    const layers = isWaiting ? ancestors : [image, ...ancestors];
    const opacity = layers.reduce((product, element) => product * Number(getComputedStyle(element).opacity), 1);
    if (!placeholder.checkVisibility() || opacity === 0) {
      continue;
    }
    const where = `${ancestors.find(element => element.tagName.startsWith('APP-'))?.tagName.toLowerCase()} ${nameOf(ancestors[0])} > ${nameOf(image)}`;
    const box = placeholder.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) {
      problems.add(`${where} has no size until it loads`);
      continue;
    }
    if (!isWaiting && parseFloat(getComputedStyle(image).objectPosition) > -box.width) {
      problems.add(`${where} shows its picture while it downloads`);
    }
    const surroundings = ancestors.findIndex(element => {
      const frame = element.getBoundingClientRect();
      return element === document.body || frame.width - box.width > frameEdge || frame.height - box.height > frameEdge;
    });
    const lift = (brightness(layers) - brightness(ancestors.slice(surroundings))) * opacity;
    if (lift < minLift) {
      problems.add(`${where} is ${Math.round(lift)} brighter than what surrounds it, not ${minLift}`);
    }
  }
  return [...problems];
}

for (const viewport of VISUAL_VIEWPORTS) {
  test.describe(`image placeholders on ${viewport.name}`, () => {
    const isPhone = viewport.name === 'phone';
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: isPhone, hasTouch: isPhone });

    for (const visualPage of VISUAL_PAGES.filter(entry => !entry.fail && !entry.hold && (!entry.only || entry.only === viewport.name))) {
      test(visualPage.name, async ({ page }) => {
        await openPageBeforeImages(page, visualPage);
        expect(await page.evaluate(findHiddenPlaceholders, { minLift: 8, frameEdge: 8 }), visualPage.path).toEqual([]);
      });
    }
  });
}

for (const width of [...new Set(VISUAL_PAGES.flatMap(widePageWidths))].sort((left, right) => left - right)) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const visualPage of VISUAL_PAGES.filter(entry => widePageWidths(entry).includes(width))) {
      test(visualPage.name, ({ page }) => expectNoLayoutProblems(page, visualPage, width));
    }
  });
}
