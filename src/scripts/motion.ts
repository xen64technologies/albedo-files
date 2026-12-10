import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

export const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarse = window.matchMedia('(pointer: coarse)').matches;
/** Small screen or low-power hint: use lighter VFX. */
export const lite =
  coarse ||
  window.innerWidth < 768 ||
  ((navigator as any).hardwareConcurrency ?? 8) <= 4 ||
  (navigator as any).connection?.saveData === true;

let lenis: Lenis | null = null;

export function initScroll() {
  if (lenis || reduced) return lenis;
  lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis!.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // in-page anchor links go through Lenis
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href')!;
    if (id.length < 2) return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    lenis!.scrollTo(el as HTMLElement, { offset: -20, duration: 1.6 });
    (el as HTMLElement).focus?.({ preventScroll: true });
  });
  return lenis;
}

export const getLenis = () => lenis;

export function lockScroll(on: boolean) {
  if (lenis) on ? lenis.stop() : lenis.start();
  document.documentElement.style.overflow = on ? 'hidden' : '';
}

export { gsap, ScrollTrigger, SplitText };
