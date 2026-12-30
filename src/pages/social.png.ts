import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { APIRoute } from 'astro';
import { GET as ribbon } from './ribbon.svg';
import { release } from '../data/features';

export const GET: APIRoute = async context => {
  const wave = Buffer.from(await (await ribbon(context)).text());
  const logo = await readFile('public/cakephp-logo-dark.svg');
  const label = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <g font-family="sans-serif">
      <text x="90" y="255" font-size="34" fill="#b6b6b6">Announcing</text>
      <text x="85" y="385" font-weight="bold" font-size="128" letter-spacing="-7" fill="white">CakePHP <tspan fill="#ed454d">${release.version}</tspan></text>
    </g>
  </svg>`);
  const png = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#080808' } })
    .composite([
      { input: await sharp(wave).resize(1200,630,{fit:'fill'}).png().toBuffer() },
      { input: await sharp(logo).resize(220).png().toBuffer(), top: 78, left: 90 },
      { input: label },
    ]).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
