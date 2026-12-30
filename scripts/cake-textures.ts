import sharp from 'sharp';

// Bake the fine detail once instead of generating noise in the render loop.
const size = 1024;
let seed = 60;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const noise = (n: number) => {
  const values = Float32Array.from({ length: n * n }, random);
  const at = (x: number, y: number) => values[(y % n) * n + x % n];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const u = x * n / size, v = y * n / size;
    const i = Math.floor(u), j = Math.floor(v);
    return mix(mix(at(i, j), at(i+1, j), u-i), mix(at(i, j+1), at(i+1, j+1), u-i), v-j);
  };
};
const broad = noise(10), ripple = noise(44), fine = noise(210), pore = noise(330);
const glaze = Buffer.alloc(size * size);
const palette = [
  [255, 46, 55], [255, 134, 20], [255, 215, 30],
  [18, 209, 137], [22, 160, 255], [164, 78, 223],
];
const inside = Buffer.alloc(size * size * 3);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const grain = random();
    const air = Math.max(0, pore(x, y) - .79);
    const variation = fine(x, y);
    const swirl = Math.sin(Math.hypot(x - 512, y - 512) * .33 + broad(x, y) * 2.4);
    const h = 104 + (broad(x,y)-.5)*55 + ripple(x,y)*28 + 9*swirl
      + (variation-.5)*60 + (grain-.5)*25 - air*370;
    glaze[y * size + x] = Math.max(0, Math.min(255, h));
    const line = y / size * 6 + .038 * (broad(x,y)-.5) + .022 * (ripple(x,y)-.5) + .026 * (variation-.5);
    const cream = Math.abs(line - Math.round(line)) < .085 || x > 994 + 9 * broad(x,y) + 6 * variation;
    const crumb = .6 + .73 * variation + .36 * (grain - .5) - 2.45 * air + .22 * (ripple(x,y)-.5);
    const color = cream ? [255,236,206] : palette[Math.floor(line)];
    for (let c = 0; c < 3; c++) {
      const value = color[c] * (cream ? .91 + .1*variation : crumb);
      inside[(y * size + x) * 3 + c] = Math.max(0, Math.min(255, value));
    }
  }
}
await sharp(glaze, {raw: {width: size, height: size, channels: 1}})
  .webp({quality: 62}).toFile('public/glaze.webp');
await sharp(inside, {raw: {width: size, height: size, channels: 3}})
  .resize(768).webp({quality: 84}).toFile('public/sponge.webp');
