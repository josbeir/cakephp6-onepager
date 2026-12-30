import type { APIRoute } from 'astro';
import sharp from 'sharp';

// Bake compact maps at build time, using the same artwork as the desktop scene.
export function getStaticPaths() {
  return ['glaze', 'sponge'].map(texture => ({ params: { texture } }));
}

export const GET: APIRoute = async ({ params }) => {
  const data = await sharp(`public/${params.texture}.webp`)
    .resize(512)
    .webp({ quality: params.texture === 'glaze' ? 72 : 76 })
    .toBuffer();
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } });
};
