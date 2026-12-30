import type { APIRoute } from 'astro';

// Two bundles of cubic curves fold over each other behind the cake.
export const GET: APIRoute = () => {
  const paths = Array.from({ length: 76 }, (_, i) => {
    const t = i / 75;
    const curve = (start: number, change: number) => Math.round(start + t * change);
    return `<path opacity="${(0.28 + 0.6 * (1 - t) ** 3).toFixed(2)}" d="M-20 ${curve(535,215)}
      C225 ${curve(710,-190)} 440 ${curve(570,267)} 720 ${curve(622,32)}
      S1050 ${curve(510,-245)} 1270 ${curve(442,-137)}
      S1440 ${curve(176,243)} 1530 ${curve(85,-152)}"/>`;
  }).join('');
  let seed = 60;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sparks = Array.from({ length: 380 }, () => {
    const x = Math.round(random() * 1500);
    const y = Math.round(639 - Math.max(0, x - 840) * 0.6 + (random() - 0.5) * 430);
    return `<circle cx="${x}" cy="${y}" r="${(random() ** 3 * 1.65 + 0.35).toFixed(1)}" opacity="${(random() * 0.8).toFixed(1)}"/>`;
  }).join('');
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="800" viewBox="0 0 1500 800" preserveAspectRatio="none">
    <linearGradient id="red">
      <stop stop-color="#f32936"/><stop offset=".23" stop-color="#82212b"/>
      <stop offset=".55" stop-color="#ff394b"/><stop offset=".8" stop-color="#d11a36"/>
      <stop offset="1" stop-color="#ff4a4b"/>
    </linearGradient>
    <g fill="none" stroke="url(#red)" stroke-width=".92">${paths}</g>
    <g fill="#ff5358">${sparks}</g></svg>`, { headers: { 'Content-Type': 'image/svg+xml' } });
};
