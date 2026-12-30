# CakePHP 6.0 announcement

An Astro static site with TypeScript, build-time Shiki highlighting and native browser animations. The page scrolls over a single fixed Three.js canvas. Scroll position controls the buildup, explosion and splatters. The cake settles before its two tiers separate. The stage stays fixed while Three.js animates fifteen slices, frosting, sprinkles, crumbs and confetti. At the footer, twelve slices reassemble with three missing. Scrolling back to the top restores the original cake.

At the top of the page, the light changes gently over a 24-second cycle. Click or tap the intact cake, or focus it and press Enter or Space, to take a bite. The most recent four bites remain visible until the cake breaks apart.

Occasional splatters appear in the margins. Their locations are randomized once per visit and replay in reverse when scrolling up. The floating Splatters button clears them and saves the preference locally, leaving the 3D scene active.

The cake module and its two texture maps load in parallel. At up to 740 CSS pixels wide, the first load uses 512 px textures generated at build time, simpler geometry and shaded icing in place of a shadow map. Explosion fragments are prepared during idle time or when scrolling begins. The first splatter allocates the reusable splatter pool.

Only fallback views request the static artwork, including browsers without WebGL 2 or JavaScript. Reduced motion skips the 3D download and the burst. The browser demos use local examples and never submit form data or execute PHP. The upgrade checklist uses local storage.

Use Node 24 LTS or later and npm. Run `npm ci`, then `npm run dev` for the interactive preview.

## Content and builds

- `npm run build` creates the static site in `dist/`. The `build:preview` alias generates the same site.
- `npm run render:cake` regenerates the glaze and sponge textures and uses Playwright to capture the static WebP poster. Run it with the development server running on port 4321, or set `TEST_URL` to its origin.
- `npm run preview` serves the last build.
- For a local Pages build, run `SITE_URL=https://josbeir.github.io BASE_PATH=/cakephp6-onepager npm run build`. Omit both variables for local development at the site root.

## GitHub Pages

[Deploy to GitHub Pages](https://github.com/josbeir/cakephp6-onepager/actions/workflows/pages.yml) runs on pushes to `main` and supports manual runs. The workflow reads the origin and base path from the repository’s Pages settings, installs the locked dependencies with Node 24, checks the project and runs the unit tests before publishing `dist/`.

Edit the chapter records in `src/data/features.ts`. Each chapter includes a 5.x and 6.0 example and a related chapter in the [CakePHP Book](https://book.cakephp.org/6.x/).

## Checks

- `npm run check` checks Astro and TypeScript.
- `npm run test:unit` checks chapter data and inspector coverage.
- `npx playwright install chromium` installs the browser on a new machine.
- `npm test` runs the browser tests, including axe, against an isolated development server on port 4332.
- To test the release build, run `npm run build` and `npm run preview`, then run `TEST_URL=http://localhost:4321 npm test` with the actual preview URL.

Logo, symbol and [Cake Shop icons](https://cakephp.github.io/branding/cake-shop/) from the [CakePHP brand guide](https://cakephp.github.io/branding/). The original license is included in `public/brand-license.txt`.

The ecosystem links and icons are defined in `src/data/plugins.ts`. Inter is served locally under the license in `public/inter-license.txt`.
