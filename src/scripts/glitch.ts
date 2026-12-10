/**
 * Rare, one-shot text glitches on elements marked [data-glitch].
 * At most one glitch every 9–22 s, each lasting ~320 ms (well under
 * the 3-flashes-per-second limit). Disabled for reduced motion.
 */
import { reduced } from './motion';

export function initRareGlitches() {
  if (reduced) return;
  const pick = () => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-glitch]')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && !el.dataset.noRandomGlitch;
    });
    if (els.length && !document.hidden) glitchOnce(els[Math.floor(Math.random() * els.length)]);
    setTimeout(pick, 9000 + Math.random() * 13000);
  };
  setTimeout(pick, 7000);
}

export function glitchOnce(el: HTMLElement) {
  if (reduced || el.classList.contains('is-glitching')) return;
  if (!el.dataset.glitch) el.dataset.glitch = el.textContent?.trim() ?? '';
  el.classList.add('is-glitching');
  setTimeout(() => el.classList.remove('is-glitching'), 340);
}
