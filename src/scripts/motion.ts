import { setupCakeScroll } from './cake-scroll';

export function setupMotion() {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let stopScene: (() => void) | undefined;
  const animations = new Set<Animation>();

  function reveal(selector: string, from: Keyframe, stagger: number) {
    document.querySelectorAll(selector).forEach((el, i) => {
      const animation = el.animate([from, { transform: 'none', opacity: 1 }], {
        duration: 500, delay: i * stagger, easing: 'ease-out', fill: 'backwards',
      });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    });
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (entry.target.matches('.flow')) {
        reveal('.flow > div:not(.actions)', { transform: 'translateX(-20px)', opacity: 0 }, 200);
      } else {
        reveal('.plugin-links li', { transform: 'translateY(16px)' }, 50);
      }
    }
  });

  function update() {
    if (motion.matches) {
      stopScene = setupCakeScroll(document.querySelector<HTMLElement>('.hero')!);
      if (scrollY < 24) reveal('.intro > *', { transform: 'translateY(12px)' }, 45);
      document.querySelectorAll('.flow, .plugin-links').forEach(el => observer.observe(el));
    } else {
      stopScene?.();
      observer.disconnect();
      animations.forEach(animation => animation.cancel());
      animations.clear();
    }
  }
  motion.addEventListener('change', update);
  update();
}
