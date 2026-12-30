import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const [width, height] of [[1440,900],[1024,768],[768,1024],[390,844],[320,640]]) {
  test('layout at ' + width, async ({ page }) => {
    await page.setViewportSize({width,height});
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/ready/);
    await expect(page.locator('h1')).toHaveCSS('text-align','center');
    await expect(page.locator('.stage')).toHaveCSS('aspect-ratio', '1.21 / 1');
    expect(await page.locator('.stage').evaluate(stage => {
      const area = stage.getBoundingClientRect();
      const actions = document.querySelector('.intro .actions')!.getBoundingClientRect();
      return area.top > actions.bottom && Math.abs(area.left + area.width / 2 - innerWidth / 2) < 1;
    })).toBe(true);
    await expect(page.locator('h1')).toBeInViewport();
    await expect(page.locator('.hero .primary')).toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    const wordmark = await page.locator('h1').boundingBox();
    expect(wordmark!.x + wordmark!.width / 2).toBeCloseTo(width / 2, 0);
    await expect(page.locator('h1')).toHaveAccessibleName('CakePHP 6.0');
    await expect(page.locator('h1 .sr-only')).toHaveCSS('clip-path', 'inset(50%)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await page.locator('h1, h2.headline span').evaluateAll(lines => lines.every(line => {
      const rect = line.getBoundingClientRect();
      return rect.x >= 0 && rect.right <= innerWidth;
    }))).toBe(true);
    if (width < 741) {
      await page.locator('#menu').click();
      await page.locator('#nav a[href="#upgrade"]').click();
      await expect(page.locator('#nav')).toBeHidden();
      await expect(page.locator('.checklist')).toBeInViewport();
    }
  });
}

test('anchor navigation respects the motion preference and sticky header', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
  await page.locator('.hero .primary').click();
  await expect(page).toHaveURL(/#routing$/);
  await expect(page.locator('#routing')).toBeInViewport();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
  await page.locator('#nav a[href="#upgrade"]').click();
  await expect(page.locator('#upgrade h2')).toBeInViewport();
  expect(await page.locator('#upgrade').evaluate(el => el.getBoundingClientRect().top))
    .toBeGreaterThanOrEqual(await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom));
});

test('mobile section links stick in one row and follow the current example', async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/ready/);
  const header = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
  for (const id of ['routing', 'commands', 'validation', 'hooks', 'nodiscard']) {
    await page.locator('#' + id).evaluate(el => {
      el.scrollIntoView();
      scrollBy(0, 150);
    });
    const link = page.locator(`.rail a[href="#${id}"]`);
    await expect(link).toHaveAttribute('aria-current', 'step');
    await expect(link).toBeInViewport({ratio: 1});
    const row = await link.evaluate(el => {
      const rect = el.closest('nav')!.getBoundingClientRect();
      return { top: rect.top, height: rect.height };
    });
    expect(row.top).toBe(header);
    expect(row.height).toBeLessThanOrEqual(48);
  }
  await page.locator('.rail a[href="#nodiscard"]').click();
  await expect.poll(() => page.locator('#nodiscard').evaluate(el => el.getBoundingClientRect().top))
    .toBeCloseTo(header + 46, 0);
});

test('scrolling updates the editor, preserves comparisons and handles reverse navigation', async ({page}) => {
  await page.goto('/#routing');
  const routing = page.locator('[data-for="routing"]');
  await routing.getByText('5.x',{exact:true}).click();
  await expect(routing.locator('.selected code')).toContainText('$routes->get');
  await page.locator('.rail a[href="#events"]').click();
  await expect(page.locator('[data-for="events"]')).toBeInViewport();
  await expect(routing).toBeHidden();
  await page.locator('.rail a[href="#routing"]').click();
  await expect(routing.locator('.selected code')).toContainText('$routes->get');
  await routing.getByText('6.0',{exact:true}).click();
  await expect(routing.locator('.selected code')).toContainText('#[Get');
});

test('all seven attribute chapters use 6.0 examples and link to the Book', async ({page}) => {
  await page.goto('/');
  const chapters = page.locator('#attributes');
  await expect(chapters.locator('.rail a')).toHaveCount(7);
  await expect(chapters.locator('.story a[href^="https://book.cakephp.org/6.x/"]')).toHaveCount(7);
  await expect(chapters.locator('[data-version="6"]')).toHaveText(Array(7).fill('6.0'));
  await chapters.locator('.rail a[href="#commands"]').click();
  await expect(chapters.locator('[data-for="commands"] .selected code')).toContainText('#[AsCommand');
});

test('entity inspectors validate, patch and serialize', async ({page}) => {
  await page.goto('/');
  for (const id of ['validation','assignment','output']) {
    await page.locator('.rail a[href="#'+id+'"]').click();
    const inspector = page.locator('[data-for="'+id+'"] .inspector');
    await expect(inspector).toBeInViewport();
    if (id === 'validation') {
      await inspector.locator('input').fill('bad');
      await expect(inspector.locator('output')).toContainText('Enter a valid');
      await inspector.locator('input').fill('ada@example.org');
      await expect(inspector.locator('output')).toContainText('Valid email');
    } else {
      await inspector.locator('button').click();
      await expect(inspector.locator('output')).toContainText(id === 'output' ? 'display_name' : 'admin rejected');
    }
  }
});

test('queries, examples and checklist work with reduced motion', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#queries');
  await expect(page.locator('.dock')).toHaveCount(0);
  await expect(page.locator('#splat-toggle')).toBeHidden();
  await expect(page.locator('.cake')).toHaveCSS('background-image', /cake\.webp/);
  await expect(page.locator('canvas')).toHaveCount(0);
  const operator = page.getByLabel('Find articles with');
  await expect(page.locator('#value')).toHaveAccessibleName('Views');
  await operator.selectOption('between');
  await page.getByLabel('And', {exact: true}).fill('3000');
  await expect(page.locator('#new-query')).toContainText('between(1000, 3000)');
  await expect(page.locator('#sql')).toContainText('BETWEEN :v0 AND :v1');
  await operator.selectOption('in');
  await expect(page.locator('#upper')).toHaveAccessibleName('Or');
  await expect(page.locator('#new-query')).toContainText('in([1000, 3000])');
  await operator.selectOption('like');
  await expect(page.locator('#upper')).toBeHidden();
  await page.getByLabel('Text', {exact: true}).fill("author's");
  await expect(page.locator('#new-query')).toContainText("author\\'s");
  await operator.selectOption('lessThan');
  await expect(page.locator('#value')).toHaveAccessibleName('Views');
  await page.locator('#resolve').click();
  await expect(page.locator('#resolution')).toContainText('Ready');
  for (const card of await page.locator('.example').all()) {
    const output = card.locator('output');
    const before = await output.innerText();
    await card.locator('button').click();
    await expect(output).not.toHaveText(before);
  }
  await page.getByRole('checkbox').first().check();
  await page.reload();
  await expect(page.locator('#progress')).toHaveText('1 / 5');
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await expect(page.locator('#progress')).toHaveText('5 / 5 · Nicely done. 🍰');
  await page.reload();
  await expect(page.locator('#progress')).toHaveText('5 / 5 · Nicely done. 🍰');
  await page.getByRole('checkbox').last().uncheck();
  await expect(page.locator('#progress')).toHaveText('4 / 5');
});

test('static HTML provides both versions without JavaScript', async ({browser, baseURL}) => {
  const page = await browser.newPage({ javaScriptEnabled:false, baseURL });
  await page.goto('/');
  await expect(page.locator('.cake')).toHaveCSS('background-image', /cake\.webp/);
  await expect(page.locator('[data-for="routing"] .snippet:visible')).toHaveCount(2);
  await expect(page.locator('.enhanced-only:visible')).toHaveCount(0);
  await page.close();
});

test('critical and serious accessibility issues', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const results = await new AxeBuilder({page}).analyze();
  expect(results.violations.filter(v => ['serious','critical'].includes(v.impact ?? ''))).toEqual([]);
});

test('keyboard navigation and disclosure controls', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const menu = page.locator('#menu');
  await menu.press('Enter');
  await expect(page.locator('#nav')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(page.locator('#nav')).toBeHidden();
  await page.locator('summary').first().press('Enter');
  await expect(page.locator('details p').first()).toBeVisible();
});

test('project symbols stay in the ecosystem and link to their repositories', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.announcement')).toHaveText('Announcing');
  await expect(page.getByRole('heading', {level:1})).toHaveAccessibleName('CakePHP 6.0');
  await expect(page.locator('.plugin-links a')).toHaveCount(8);
  await expect(page.locator('.hero img[src^="/plugins/"]')).toHaveCount(0);
  const icons = await page.locator('.plugin-links img').evaluateAll(elements => elements.map(el => el.getAttribute('src')));
  expect(new Set(icons).size).toBe(8);
  expect(icons).toHaveLength(8);
  const repos = ['bake','debug_kit','migrations','queue','authentication','authorization','chronos','elastic-search'];
  for (const repo of repos) {
    await expect(page.locator('.plugin-links a[href="https://github.com/cakephp/' + repo + '"]')).toHaveCount(1);
  }
});

// Read the rendered pixels, including transparent areas, without changing production rendering.
function preserveScene() {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: WebGLContextAttributes) {
    return get.call(this, type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options);
  } as typeof get;
}

test('mobile loads only the compact maps while the scene module is pending', async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const images: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.webp')) images.push(path);
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/cake(?:\.[^/]+)?\.(?:js|ts)(?:\?.*)?$/, async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => images.slice().sort()).toEqual(['/mobile/glaze.webp', '/mobile/sponge.webp']);
    await expect(page.locator('.cake-loader')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator('.stage:not([aria-busy])')).toHaveCount(1);
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
  await expect(page.locator('.webgl canvas')).toBeVisible();
  expect(images).toHaveLength(2);
});

test('the pie loader waits for the textures and falls back when one fails', async ({ page }) => {
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/glaze.webp', async route => {
    await delayed;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
  const loader = page.locator('.cake-loader');
  await expect(loader).toBeVisible();
  await expect(page.locator('.cake')).toHaveCSS('background-image', 'none');
  await expect(page.locator('.hero .primary')).toBeVisible();
  release();
  await expect(page.locator('.webgl canvas')).toBeVisible();
  await expect(page.locator('.webgl canvas')).toHaveCSS('animation-name', 'scene-in');
  await expect(page.locator('.webgl canvas')).toHaveCSS('opacity', '1');
  await expect(loader).toBeHidden();

  await page.route('**/sponge.webp', route => route.abort());
  await page.reload();
  await expect(page.locator('.stage.unavailable .cake')).toHaveCSS('background-image', /cake\.webp/);
  await expect(loader).toBeHidden();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('moving across the hero lifts the nearest ribbon curl independently', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(preserveScene);
  await page.goto('/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
  const canvas = page.locator('.stage.webgl canvas');
  await expect(canvas).toBeVisible();
  // Measure the solid fabric, excluding the translucent shadow on each side.
  const heights = () => canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!;
    const data = new Uint8Array(el.height * 4);
    return [4, el.width - 5].map(x => {
      gl.readPixels(x, 0, 1, el.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let total = 0, count = 0;
      for (let i = 0; i < el.height; i++) {
        if (data[i * 4 + 3] > 220) { total += i; count++; }
      }
      return total / count;
    });
  });
  await page.mouse.move(600, 380);
  const [left, right] = await heights();
  await page.mouse.move(55, 400);
  await expect.poll(async () => (await heights())[0]).toBeGreaterThan(left + 18);
  const [raisedLeft, restingRight] = await heights();
  await page.mouse.move(1160, 340);
  await expect.poll(async () => {
    const [loweredLeft, raisedRight] = await heights();
    return loweredLeft < raisedLeft - 12 && raisedRight > Math.max(right, restingRight) + 18;
  }).toBe(true);
});

test.describe('hero cake interactions', () => {
  test.use({ hasTouch: true, viewport: {width: 390, height: 844} });

  test('hover previews the tier separation and scrolling opens it reversibly', async ({page}) => {
    await page.addInitScript(preserveScene);
    await page.goto('/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const canvas = page.locator('.webgl canvas');
    await expect(canvas).toBeVisible();
    // Sample the opaque cake left of the numerals, clear of the ribbons.
    const height = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2')!;
      const column = new Uint8Array(el.height * 4);
      gl.readPixels(Math.floor(el.width * .24), 0, 1, el.height, gl.RGBA, gl.UNSIGNED_BYTE, column);
      let pixels = 0;
      for (let i = 3; i < column.length; i += 4) if (column[i] > 210) pixels++;
      return pixels * el.clientHeight / el.height;
    });
    const resting = await height();
    expect(resting).toBeGreaterThan(200);
    await page.mouse.move(160, 480);
    await expect.poll(height).toBeGreaterThan(resting + 10);
    await page.mouse.move(5, 30);
    await expect.poll(async () => Math.abs(await height() - resting)).toBeLessThan(2);
    await page.evaluate(() => scrollTo({top: 390, behavior: 'instant'}));
    await expect.poll(height).toBeGreaterThan(resting + 12);
    await page.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
    await expect.poll(async () => Math.abs(await height() - resting)).toBeLessThan(2);
  });

  test('browser bars can retract without moving the cake or stretching the canvas', async ({page}) => {
    await page.goto('/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const canvas = page.locator('.webgl canvas');
    await expect(canvas).toBeVisible();
    // Headless Chromium has no toolbar. Keep the hero's svh and lvh dimensions
    // fixed while changing just the visible height by 100 CSS pixels.
    const sizes = await page.addStyleTag({ content: `
      .scene-viewport { height: 744px }
      .stage canvas { height: 844px }
      .ready .cake-track { height: calc(744px * 1.74) }
      .hero-grid { padding-top: calc(744px * .05); gap: 46px }
    ` });
    await page.setViewportSize({width: 390, height: 744});
    await page.evaluate(() => scrollTo({top: 260, behavior: 'instant'}));
    const stage = page.locator('.stage');
    const center = () => stage.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    await expect.poll(center).toBeCloseTo(744 * .54, 0);
    const pinned = await center();
    const aspect = () => canvas.evaluate((el: HTMLCanvasElement) => el.width / el.height);
    await expect.poll(aspect).toBeCloseTo(390 / 844, 2);
    await page.setViewportSize({width: 390, height: 844});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await center()).toBe(pinned);
    expect(await aspect()).toBeCloseTo(390 / 844, 2);
    await sizes.evaluate(el => el.parentNode!.removeChild(el));
    await page.setViewportSize({width: 844, height: 390});
    await expect.poll(aspect).toBeCloseTo(844 / 390, 2);
  });

  test('flipping the six shows a nine and resets without taking a bite', async ({page}) => {
    await page.addInitScript(preserveScene);
    await page.clock.install();
    await page.goto('/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const flip = page.getByRole('button', {name: 'Flip the 6 on the cake'});
    const canvas = page.locator('.webgl canvas');
    await expect(flip).toBeVisible();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
    const rect = (await flip.boundingBox())!;
    // The light-coloured stem is on the lower left of a 6 and upper right of a 9.
    const stem = () => canvas.evaluate((el: HTMLCanvasElement, box) => {
      const gl = el.getContext('webgl2')!;
      function creamAt(x: number, y: number) {
        const px = Math.floor((box.x + box.width * x) * el.width / el.clientWidth);
        const py = el.height - 1 - Math.floor((box.y + box.height * y) * el.height / el.clientHeight);
        const pixel = new Uint8Array(4);
        gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return pixel[1] > 125;
      }
      return {lowerLeft: creamAt(.15, .7), upperRight: creamAt(.86, .3)};
    }, rect);
    const six = {lowerLeft: true, upperRight: false};
    const nine = {lowerLeft: false, upperRight: true};
    expect(await stem()).toEqual(six);
    await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.clock.fastForward(600);
    expect(await stem()).toEqual(nine);
    await page.clock.fastForward(1300);
    expect(await stem()).toEqual(six);
    await flip.press('Enter');
    await page.clock.fastForward(600);
    expect(await stem()).toEqual(nine);
    await expect(page.locator('#cake-message')).toHaveText('We saved you a slice.');
    await page.locator('#whats-new').evaluate(el => el.scrollIntoView({behavior: 'instant'}));
    await page.clock.runFor(64);
    await expect(flip).toBeHidden();
    await page.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
    await page.clock.runFor(64);
    expect(await stem()).toEqual(six);
  });

  test('a hold grows a bite under the six and a drag cancels the preview', async ({page}) => {
    await page.clock.install();
    await page.goto('/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const flip = page.getByRole('button', {name: 'Flip the 6 on the cake'});
    await expect(flip).toBeVisible();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
    const box = (await flip.boundingBox())!;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height + 5);
    await page.clock.runFor(450);
    const top = async () => (await flip.boundingBox())!.y;
    const rest = await top();
    const y = rest + box.height + 4;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.clock.fastForward(140);
    const small = await top();
    await page.clock.fastForward(1100);
    await page.clock.runFor(320);
    expect(await top()).toBeGreaterThan(small + 8);
    await page.mouse.move(x - 35, y);
    await page.mouse.up();
    await page.clock.runFor(48);
    expect(await top()).toBeCloseTo(rest, 0);
    await expect(page.locator('#cake-message')).toHaveText('We saved you a slice.');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.clock.fastForward(1300);
    await page.mouse.up();
    await page.clock.runFor(320);
    expect(await top()).toBeGreaterThan(rest + 10);
    await expect(page.locator('#cake-message')).toHaveText('We see you’ve already helped yourself.');
  });

  test('a tap leaves a bite until the cake explodes', async ({page}) => {
    await page.addInitScript(preserveScene);
    await page.goto('/');
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const cake = page.getByRole('button', {name: 'Take a bite of the cake'});
    await expect(cake).toBeVisible();
    const target = await cake.evaluate(el => {
      const area = el.getBoundingClientRect();
      // Aim for the exposed red glaze in front of the 6.
      return { x: Math.round(area.left + area.width * .395), y: Math.round(area.top + area.height * .34) };
    });
    // The sponge under the glaze is darker even at the brightest point of the lighting cycle.
    const red = () => page.locator('.stage canvas').evaluate((el: HTMLCanvasElement, {x,y}) => {
      const gl = el.getContext('webgl2')!;
      const data = new Uint8Array(5 * 5 * 4);
      const px = Math.floor(x * el.width / innerWidth);
      const py = el.height - 1 - Math.floor(y * el.height / innerHeight);
      gl.readPixels(px - 2, py - 2, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data.filter((_, i) => i % 4 === 0).reduce((a,b) => a + b) / 25;
    }, target);
    await expect.poll(red).toBeGreaterThan(205);
    const message = page.locator('#cake-message');
    await expect(message).toHaveText('We saved you a slice.');
    await page.touchscreen.tap(target.x, target.y);
    await expect(message).toHaveText('We see you’ve already helped yourself.');
    await expect.poll(red).toBeLessThan(195);
    await cake.press('Enter');
    await expect(message).toHaveText('We see you’ve already helped yourself.');
    await expect.poll(red).toBeLessThan(195);
    // Fill the remaining 22 slots on the lower tier. The very first cut stays.
    for (let i = 0; i < 22; i++) {
      await page.touchscreen.tap(70 + (i % 6) * 40, 621 + Math.floor(i / 6) * 3);
    }
    await expect.poll(red).toBeLessThan(195);
    await page.locator('#whats-new').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
    await expect(cake).toBeHidden();
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect(cake).toBeVisible();
    await expect.poll(red).toBeGreaterThan(205);
    await cake.press('Enter');
    await expect(message).toHaveText('Good thing we baked two layers.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(cake).toBeHidden();
  });
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test('one fixed Three.js scene follows scroll and reverses at ' + width, async ({page}) => {
    await page.setViewportSize({width, height});
    await page.addInitScript(preserveScene);
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
    const canvas = page.locator('.stage.webgl canvas');
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveCSS('position', 'fixed');
    await expect(canvas).toHaveCSS('pointer-events', 'none');
    const title = await page.locator('#whats-new h2').evaluate(el => el.getBoundingClientRect().top + scrollY);
    const go = (offset: number) => page.evaluate(top => scrollTo({top, behavior: 'instant'}), title - height * offset);
    const pixels = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2')!;
      const data = new Uint8Array(el.width * el.height * 4);
      gl.readPixels(0, 0, el.width, el.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 190) count++; // Ignore translucent background sparkles.
      return count;
    });
    await expect.poll(pixels).toBeGreaterThan(10000);
    // Sample just the outer edge, well clear of the cake and its lighting.
    const ribbon = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2')!;
      const strip = new Uint8Array(el.height * 4);
      gl.readPixels(4, 0, 1, el.height, gl.RGBA, gl.UNSIGNED_BYTE, strip);
      return strip.filter((_, i) => i % 4 === 3).join(',');
    });
    const initial = await ribbon();
    await expect.poll(ribbon).not.toBe(initial);
    await expect(page.locator('.ribbon')).toHaveCount(0);
    await go(.60);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, width, height });
    const toggle = page.getByRole('button', {name:'Splatters'});
    const withSplats = await pixels();
    await toggle.click();
    await expect.poll(pixels).toBeLessThan(withSplats);
    expect(await pixels()).toBeGreaterThan(1000);
    await toggle.click();
    await expect.poll(pixels).toBe(withSplats);
    await go(.03);
    await expect.poll(pixels).toBe(0);
    await go(.60);
    await expect.poll(pixels).toBeGreaterThan(1000);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect(page.locator('.closing-cake')).toBeInViewport();
    await expect.poll(pixels).toBeGreaterThan(10000);
    await expect(page.locator('canvas')).toHaveCount(1);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(pixels).toBeGreaterThan(50000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('the splatter toggle persists and respects reduced motion', async ({page}) => {
  await page.goto('/');
  test.skip(!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Requires WebGL 2');
  const toggle = page.getByRole('button', {name:'Splatters'});
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#attributes').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  await expect(toggle).toBeInViewport();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(toggle).toBeHidden();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('search metadata and the primary example link work without JavaScript', async ({browser, baseURL}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto('./');
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBeTruthy();
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical!);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new URL('social.png', canonical!).href);
    const schema = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(schema!).url).toBe(canonical);
    const sitemap = await page.locator('link[rel="sitemap"]').getAttribute('href');
    expect(await (await page.request.get(sitemap!)).text()).toContain(`<loc>${canonical}</loc>`);
    await expect(page.locator('#cake-message')).toHaveText('We saved you a slice.');
    await page.getByRole('link', {name:'Explore what’s new'}).click();
    await expect(page.locator('#routing')).toBeInViewport();
    await expect(page.locator('#routing .snippet:visible')).toHaveCount(2);
  } finally {
    await page.close();
  }
});
