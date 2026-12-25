// Four effects adapted from the Motion Index library (https://motion.kaone.in), rebuilt on GSAP so they
// follow the scroll: Focus Shift, Rolling Digits, Dock Magnification and Magnetic Button.
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);
const fine = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Letters pull into focus one after another, like a lens settling. */
export function focusShift(tl, title) {
  const { chars } = new SplitText(title, { type: 'words,chars' });
  tl.fromTo(chars, { yPercent: 14, autoAlpha: 0, filter: 'blur(14px)' }, { yPercent: 0, autoAlpha: 1, filter: 'blur(0px)', duration: 1, stagger: { amount: 0.32 }, ease: 'expo.out' }, 0);
}

/** Every digit rolls up from zero to its value. Screen readers get the plain text. */
export function rollingDigits(tl, cells) {
  const reels = [];
  for (const el of cells) {
    const text = el.textContent, plain = document.createElement('span'), show = document.createElement('span');
    plain.className = 'sr'; plain.textContent = text; show.ariaHidden = 'true';
    for (const ch of text) {
      if (!/\d/.test(ch)) { show.append(ch); continue; }
      const box = document.createElement('span'), reel = document.createElement('span');
      box.className = 'roll'; reel.textContent = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9'; reel.dataset.n = ch;
      box.append(reel); show.append(box); reels.push(reel);
    }
    el.replaceChildren(plain, show);
  }
  if (reels.length) tl.fromTo(reels, { yPercent: 0 }, { yPercent: (_, r) => -10 * r.dataset.n, duration: 1.3, stagger: { amount: 0.35 }, ease: 'expo.out' }, 0.3);
}

/** Planet names swell as the pointer nears them. */
export function magnifyDock(links) {
  if (!fine()) return;
  const bar = links[0].parentElement, ease = { duration: 0.35, ease: 'power3.out' };
  const grow = links.map(a => ['scaleX', 'scaleY'].map(k => gsap.quickTo(a, k, ease)));
  const set = (i, v) => grow[i].forEach(f => f(v));
  bar.addEventListener('pointermove', e => links.forEach((a, i) => {
    const r = a.getBoundingClientRect();
    set(i, 1 + 0.3 * Math.exp(-(((e.clientY - r.top - r.height / 2) / 42) ** 2)));
  }));
  bar.addEventListener('pointerleave', () => links.forEach((_, i) => set(i, 1)));
}

/** Buttons drift toward the pointer and spring back when it leaves. */
export function magnetic(buttons) {
  if (!fine()) return;
  for (const b of buttons) {
    const x = gsap.quickTo(b, 'x', { duration: 0.4, ease: 'power3.out' }), y = gsap.quickTo(b, 'y', { duration: 0.4, ease: 'power3.out' });
    let box = null;
    b.addEventListener('pointerenter', () => { box = b.getBoundingClientRect(); });
    b.addEventListener('pointermove', e => { if (box) { x((e.clientX - box.left - box.width / 2) * 0.22); y((e.clientY - box.top - box.height / 2) * 0.3); } });
    b.addEventListener('pointerleave', () => { box = null; x(0); y(0); });
  }
}
