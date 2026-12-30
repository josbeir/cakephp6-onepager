import type { APIRoute } from 'astro';
import { asset } from '../asset';

export const GET: APIRoute = ({ site, url }) => {
  const canonical = new URL(asset(''), site ?? url).href;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${canonical}</loc></url>
</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
