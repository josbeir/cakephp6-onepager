import { asset } from '../asset';

async function loadTexture(path: string) {
  const image = new Image();
  image.src = asset(path);
  await image.decode();
  return image;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function setupCakeScroll(hero: HTMLElement) {
  const heading = document.querySelector<HTMLElement>('#whats-new .headline')!;
  const stage = hero.querySelector<HTMLElement>('.stage')!;
  const viewportBox = stage.querySelector<HTMLElement>('.scene-viewport')!;
  const closing = document.querySelector<HTMLElement>('.closing-cake')!;
  const toggle = document.querySelector<HTMLButtonElement>('#splat-toggle')!;
  const key = 'cakephp-6:splatters';
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch { /* Storage is optional. */ }
  let cake: ReturnType<typeof import('./cake').createCake>;
  const controller = new AbortController();
  let viewport = 0;
  let startCenter = 0;
  let burstAt = 0;
  let travel = 0;
  let frame = 0;
  let idleTimer = 0;
  let preparation = 0;
  let previousTime = 0;
  let position = 0;

  function measure() {
    position = Math.max(0, scrollY);
    viewport = viewportBox.clientHeight;
    const title = heading.getBoundingClientRect().top + scrollY;
    const track = stage.parentElement!.getBoundingClientRect();
    startCenter = track.top + scrollY + stage.offsetHeight / 2;
    const pinAt = Math.max(0, startCenter - viewport * .54);
    stage.style.setProperty('--pin-top', (track.top + scrollY - pinAt) + 'px');
    burstAt = Math.max(pinAt + 70, viewport * .3, title - viewport * 1.64);
    travel = Math.max(viewport * .4, title - burstAt - viewport * .24);
    cake?.resize(heading.getBoundingClientRect().left);
    requestDraw();
  }

  function requestDraw() {
    clearTimeout(idleTimer);
    if (!frame) {
      previousTime = performance.now() - 16;
      frame = requestAnimationFrame(draw);
    }
  }

  function draw(now: number) {
    frame = 0;
    const y = Math.max(0, scrollY);
    const delta = Math.min(50, Math.max(1, now - previousTime));
    previousTime = now;
    // Smooth wheel steps, but don't play through the page on an anchor jump.
    if (Math.abs(position - y) > viewport * 1.5) position = y;
    position += (y - position) * (1 - Math.exp(-delta / 82));
    if (Math.abs(position - y) < .35) position = y;
    const charge = clamp(position / burstAt);
    const progress = clamp((position - burstAt) / travel);
    let center = Math.max(startCenter - position, Math.min(startCenter, viewport * .54));
    let assembly = 0;
    let closingWidth = 0;
    // Measure the closing artwork live because expanded examples and
    // disclosures can change the document height after the initial layout.
    if (progress === 1) {
      const rect = closing.getBoundingClientRect();
      const top = rect.top + y - position;
      assembly = clamp((viewport - top + rect.height * .18) / rect.height);
      center = top + rect.height / 2;
      closingWidth = rect.width;
    }
    const distance = (position - burstAt - travel * .22) / viewport;
    const flying = cake?.draw({
      charge, progress, center, assembly, closingWidth,
      scrollDepth: position / viewport,
      distance: enabled ? distance : -1,
    }, delta);
    if (!cake) stage.style.setProperty('--scatter', String(clamp(progress * 1.55)));
    if (position !== y || flying) frame = requestAnimationFrame(draw);
    else if ((charge < 1 || assembly === 1) && cake && !document.hidden) {
      idleTimer = window.setTimeout(requestDraw, 66);
    }
  }

  function changePreference() {
    enabled = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* Use the session value. */ }
    requestDraw();
  }

  async function loadScene() {
    const { signal } = controller;
    stage.setAttribute('aria-busy', 'true');
    try {
      if (!window.WebGL2RenderingContext) return;
      const mobile = matchMedia('(max-width: 740px)').matches;
      const prefix = mobile ? 'mobile/' : '';
      const [{ createCake }, glaze, sponge] = await Promise.all([
        import('./cake'),
        loadTexture(prefix + 'glaze.webp'),
        loadTexture(prefix + 'sponge.webp'),
      ]);
      if (signal.aborted) return;
      cake = createCake(stage, viewportBox, requestDraw, { mobile, glaze, sponge });
      if (!cake) return;
      measure();
      // Reveal the canvas only after the first fully textured frame.
      cancelAnimationFrame(frame);
      draw(performance.now());
      stage.classList.add('webgl');
      // Let the browser paint the scene before building the offscreen slices.
      if ('requestIdleCallback' in window) {
        preparation = requestIdleCallback(() => cake?.prepareBurst());
      }
      toggle.setAttribute('aria-pressed', String(enabled));
      toggle.hidden = false;
      toggle.addEventListener('click', changePreference);
    } catch {
      cake?.dispose();
      cake = undefined;
      requestDraw();
    } finally {
      if (!signal.aborted) {
        stage.classList.toggle('unavailable', !cake);
        stage.removeAttribute('aria-busy');
      }
    }
  }
  void loadScene();
  const observer = new ResizeObserver(measure);
  observer.observe(hero);
  observer.observe(viewportBox);
  const pageSize = new ResizeObserver(requestDraw);
  pageSize.observe(document.body);
  document.addEventListener('visibilitychange', requestDraw);
  window.addEventListener('scroll', requestDraw, { passive: true });
  measure();
  return () => {
    controller.abort();
    if (preparation) cancelIdleCallback(preparation);
    stage.classList.remove('unavailable');
    stage.removeAttribute('aria-busy');
    clearTimeout(idleTimer);
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', requestDraw);
    window.removeEventListener('scroll', requestDraw);
    observer.disconnect();
    pageSize.disconnect();
    toggle.hidden = true;
    toggle.removeEventListener('click', changePreference);
    cake?.dispose();
    stage.style.removeProperty('--scatter');
    stage.style.removeProperty('--pin-top');
  };
}
