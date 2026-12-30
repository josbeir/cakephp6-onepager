import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setupCakeScroll } from './cake-scroll';

gsap.registerPlugin(ScrollTrigger);
const media = gsap.matchMedia();
media.add('(prefers-reduced-motion: no-preference)', () => {
  const hero = document.querySelector<HTMLElement>('.hero')!;
  if (scrollY < 24) {
    gsap.from('.intro > *', { y: 12, stagger: .045, duration: .5, ease: 'power3.out' });
  }
  gsap.from('.flow > div:not(.actions)', { scrollTrigger: { trigger: '.flow', start: 'top 88%' }, opacity: 0, x: -20, stagger: .2 });
  gsap.from('.plugin-links li', { scrollTrigger: { trigger: '.plugin-links', start: 'top 95%' }, y: 16, stagger: .05, duration: .5 });
  return setupCakeScroll(hero);
});
