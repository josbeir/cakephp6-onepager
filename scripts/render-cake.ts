import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Capture the live scene so the poster matches both the camera and the icing.
// Run against the dev server after baking the texture maps.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1800 }, deviceScaleFactor: 1.5, reducedMotion: 'no-preference',
  });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: WebGLContextAttributes) {
      return getContext.call(this, type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options);
    } as typeof getContext;
  });
  await page.goto(process.env.TEST_URL ?? 'http://localhost:4321/');
  const canvas = page.locator('.stage.webgl canvas');
  await canvas.waitFor();
  const data = await canvas.evaluate((source: HTMLCanvasElement) => {
    const output = document.createElement('canvas');
    const stage = source.closest<HTMLElement>('.stage')!;
    output.width = 1200;
    output.height = Math.round(output.width / 1.21);
    const rect = stage.getBoundingClientRect();
    const sx = source.width / source.offsetWidth;
    const sy = source.height / source.offsetHeight;
    output.getContext('2d')!.drawImage(source, rect.left * sx, rect.top * sy, rect.width * sx, rect.height * sy, 0, 0, output.width, output.height);
    return output.toDataURL('image/webp', .94);
  });
  await writeFile('public/cake.webp', Buffer.from(data.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
