import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createScene } from './scene.js';
import { focusShift, rollingDigits, magnifyDock, magnetic } from './motion.js';
import { clickSpark, spotlight, starBorder } from './bits.js';
import { createCard, createLabels, fillMoons, rayTracing } from './ui.js';
import { createFilms } from './films.js';
import { STOP, daysNow, J2000, DAY_MS } from './bodies.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = $$('[data-stop]'), dock = $$('.dock a');
addEventListener('wheel', e => { if (document.body.classList.contains('cine')) { e.preventDefault(); e.stopImmediatePropagation(); } }, { passive: false, capture: true });
const lean = { x: 0, y: 0 }, user = { yaw: 0, pitch: 0, zoom: 1 }, state = { stop: 0, s: 0, days: daysNow(), spin: daysNow(), hold: false };

// Lenis smooths the scroll; GSAP's ticker is the single clock for scroll, tweens and rendering.
const lenis = new Lenis({ autoRaf: false, lerp: calm ? 1 : 0.075, smoothWheel: !calm, wheelMultiplier: 1, syncTouch: false });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(t => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

// Choosing a place flies straight there. The page jumps to it at once; the camera catches up along one smooth path.
let world = null, card = null, films = null, reveals = [];
const go = (i, then) => {
  i = Math.max(0, Math.min(sections.length - 1, i));
  if (!world || (i === state.stop && state.s === 0 && !world.trip.on)) return then?.();
  if (card?.open) card.hide();
  if (calm) return lenis.scrollTo(sections[i], { immediate: true, force: true });
  // to and from the black hole, the way leads through the whole galaxy
  if ((state.stop === STOP.hole) !== (i === STOP.hole)) { gsap.killTweensOf(user); Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 }); return films.voyage(i !== STOP.hole, () => { lenis.scrollTo(sections[i], { immediate: true, force: true }); reveals[i]?.timeScale(1).restart(); then?.(); }); }
  world.depart(); gsap.killTweensOf(user); Object.assign(user, { yaw: 0, pitch: 0, zoom: 1 });
  document.body.classList.add('flying'); lenis.scrollTo(sections[i], { immediate: true, force: true });
  const far = world.span(i);
  gsap.to(world.trip, { u: 1, duration: Math.min(4.4, 2.1 + Math.log10(1 + far) * 0.8), ease: 'sine.inOut', overwrite: true,
    onUpdate() { if (world.trip.u > 0.8 && document.body.classList.contains('flying')) { document.body.classList.remove('flying'); reveals[i]?.timeScale(1).restart(); } },
    onComplete() { world.trip.on = false; document.body.classList.remove('flying'); then?.(); } });
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const i = sections.findIndex(s => `#${s.id}` === a.getAttribute('href'));
  if (i >= 0) { e.preventDefault(); go(i); history.replaceState(null, '', a.getAttribute('href')); }
}));

// Each section holds the camera still while it is read, then hands over to the next stop.
const HOLD = 0.14;
let current = -1, quiet = 0, heading = 1, touching = false, gliding = false;
addEventListener('touchstart', () => { touching = true; }, { passive: true }); addEventListener('touchend', () => { touching = false; quiet = 0; }, { passive: true });
/** When the scroll comes to rest between two places, carry on gently to the next one instead of leaving the camera in empty space. */
function settle(dt) {
  if (calm || touching || films?.running || world?.trip.on || state.s === 0) { quiet = 0; if (state.s === 0) gliding = false; return; }
  const v = lenis.velocity; if (Math.abs(v) > 0.6) { if (!gliding) heading = Math.sign(v); quiet = 0; return; }
  if (gliding || (quiet += dt) < 0.14) return;
  const on = state.stop + (heading > 0 ? (state.s > 0.03 ? 1 : 0) : (state.s < 0.97 ? 0 : 1)); gliding = true;
  lenis.scrollTo(sections[on], { duration: (state.stop === STOP.all ? 4.5 : 1.5) + 1.2 * Math.abs(on - state.stop - state.s), easing: t => 1 - (1 - t) ** 3, onComplete() { gliding = false; } });
}
addEventListener('wheel', () => { gliding = false; quiet = 0; }, { passive: true });
function readScroll() {
  const y = lenis.scroll;
  let i = sections.findLastIndex(s => s.offsetTop <= y + 1); if (i < 0) i = 0;
  const el = sections[i], f = i === sections.length - 1 ? 0 : Math.min(1, (y - el.offsetTop) / el.offsetHeight), t = Math.max(0, (f - HOLD) / (1 - HOLD));
  state.stop = i; state.s = calm ? Math.round(t) : t * t * (3 - 2 * t);
  if (state.s >= 1) { state.stop = Math.min(i + 1, sections.length - 1); state.s = 0; }
  if (state.s > 0.02 && !films?.running && card?.open) card.hide();
  const near = state.s > 0.5 ? state.stop + 1 : state.stop;
  if (near === current) return;
  current = near;
  const id = sections[near].id, tab = dock.find(a => a.getAttribute('href') === `#${id}`), bar = dock[0].parentElement;
  if (tab) bar.scrollTo({ left: tab.offsetLeft - bar.clientWidth / 2 + tab.offsetWidth / 2, behavior: calm ? 'auto' : 'smooth' });
  dock.forEach(a => (a === tab ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  document.body.classList.toggle('wide', near === 0 || near === STOP.all);
  if (!world?.trip.on) gsap.to(user, { yaw: 0, pitch: 0, zoom: 1, duration: 1.4, ease: 'power3.inOut', overwrite: true });
}

function revealText() {
  if (calm) return;
  sections.forEach((s, i) => {
    const [title, ...bits] = $$('[data-in]', s), tl = gsap.timeline({ paused: true });
    focusShift(tl, title);
    tl.fromTo(bits, { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.07, ease: 'expo.out' }, 0.18);
    rollingDigits(tl, $$('.read > dl dd', s));
    reveals[i] = tl; if (i === 0) tl.play();
    ScrollTrigger.create({ trigger: s, start: 'top 45%', end: i === sections.length - 1 ? 'bottom top' : 'bottom 62%', onToggle: t => (t.isActive ? tl.timeScale(1).play() : tl.timeScale(2.2).reverse()) });
  });
}

// Time ------------------------------------------------------------------------
const rateEl = $('#rate'), dateEl = $('#date'), playEl = $('#play'), todayEl = $('#today');
todayEl.onclick = () => { if (card?.open) card.hide(); state.jump = true; gsap.to(state, { days: daysNow(), duration: calm ? 0 : 2.6, ease: 'power2.inOut', onComplete() { state.jump = false; } }); };
const RATES = { hour: 1 / 24, day: 1, month: 30.44 }, fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
let shown = '', playing = true;
playEl.onclick = () => { playing = !playing; playEl.setAttribute('aria-label', playing ? 'Pause time' : 'Play time'); playEl.classList.toggle('paused', !playing); };
function advance(dt) {
  const at = state.stop + state.s, wide = Math.max(0, 1 - at, 1 - Math.abs(at - STOP.all));
  let rate = !playing || state.jump ? 0 : rateEl.value === 'auto' ? (calm ? 0 : state.run || 1 / 36 + wide * 1.2) : RATES[rateEl.value];
  if (state.hold) rate = Math.min(rate, state.hold === true ? 0.0008 : state.hold);   // hold still while a moon or landmark is open
  state.days += rate * dt; state.spin += Math.min(rate, 0.35) * dt;       // spins are capped so fast-forward never strobes
  const d = fmt.format(J2000 + state.days * DAY_MS); if (d !== shown) { dateEl.textContent = shown = d; todayEl.hidden = Math.abs(state.days - daysNow()) < 45; }
}

// Drag to turn, click to visit, pinch or buttons to zoom ---------------------------
function controls(world, tags, rt, films, spark) {
  const pts = new Map(), v = { x: 0, y: 0 }, view = $('#view');
  let moved = 0, pinch = 0, hoverAt = 0, lit = null;
  const zoomTo = z => gsap.to(user, { zoom: gsap.utils.clamp(0.42, 2.2, z), duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
  const turn = (x, y) => { user.yaw -= x * 0.0052; user.pitch = gsap.utils.clamp(-1.2, 1.2, user.pitch + y * 0.0042); };
  const visit = (hit, e) => { if (hit && spark) spark(e.clientX, e.clientY); if (hit?.hole) card.feed(); else if (hit?.moon) card.moon(hit.moon, user); else if (hit?.comet) { if (card.open?.comet !== hit.comet) card.comet(hit.comet); } else if (hit?.body === 0 && state.stop === 1) world.flare(hit.point); else if (hit && hit.body + 1 !== state.stop) go(hit.body + 1); else if (card.open) card.hide(); };
  addEventListener('pointerdown', e => {
    if (films.running || e.button || e.target.closest('a,button,select,label,[role=slider],.panel,#card')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; v.x = v.y = 0; gsap.killTweensOf([user, v]); document.body.classList.add('dragging');
  });
  addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) {
      if (pts.size || e.pointerType === 'touch' || performance.now() - hoverAt < 60) return;
      hoverAt = performance.now();
      const hit = e.target.closest('main,#labels') ? world.pick(e.clientX, e.clientY) : null, b = hit && 'body' in hit ? world.bodies[hit.body] : null;
      view.classList.toggle('hit', !!hit); tags.hover = hit;
      if (lit !== b) { for (const [x, to] of [[lit, 0], [b, 1]]) if (x?.mat) gsap.to(x.mat.uniforms.uHover, { value: to, duration: 0.25 }); lit = b; }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) user.zoom = gsap.utils.clamp(0.42, 2.2, user.zoom * (pinch / d)); pinch = d; return; }
    v.x = dx; v.y = e.pointerType === 'touch' ? 0 : dy; turn(v.x, v.y);
  });
  const end = e => {
    if (!pts.delete(e.pointerId)) return;
    pinch = 0; document.body.classList.remove('dragging');
    if (e.type === 'pointerup' && moved < 6) return visit(world.pick(e.clientX, e.clientY, e.pointerType === 'touch' ? 20 : 9), e);
    if (!calm) gsap.to(v, { x: 0, y: 0, duration: 1.1, ease: 'power3.out', onUpdate: () => turn(v.x, v.y) });
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  $('#zoom-in').onclick = () => zoomTo(user.zoom * 0.76); $('#zoom-out').onclick = () => zoomTo(user.zoom * 1.32);
  addEventListener('keydown', e => {
    if (films.running) return;
    if (e.key === 'Escape') { if (card.open) card.hide(); else if (rt.mode === 'compare') rt.set('on'); return; }
    if (e.target.closest('select,[role=slider]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight') go(current + 1); else if (e.key === 'ArrowLeft') go(current - 1);
    else if (e.key === '+' || e.key === '=') zoomTo(user.zoom * 0.76); else if (e.key === '-') zoomTo(user.zoom * 1.32);
  });
  // the camera leans a little toward the pointer, so the scene has depth before anyone drags
  if (!calm && matchMedia('(hover: hover)').matches) {
    const lx = gsap.quickTo(lean, 'x', { duration: 1.2, ease: 'power3.out' }), ly = gsap.quickTo(lean, 'y', { duration: 1.2, ease: 'power3.out' });
    addEventListener('pointermove', e => { lx((e.clientX / innerWidth - 0.5) * -0.09); ly((e.clientY / innerHeight - 0.5) * 0.06); });
  }
}

async function start() {
  const fill = $('#load-fill'), note = $('#load-note');
  world = await createScene($('#space'), (p, name) => { fill.style.transform = `scaleX(${Math.min(1, p)})`; note.textContent = `Lighting ${name}`; });
  films = createFilms(world, state, user, calm); card = createCard(world, state, calm, films, user);
  $$('[data-comets]').forEach(b => (b.onclick = () => card.comets())); $$('[data-voyager]').forEach(b => (b.onclick = () => go(STOP.all, () => card.voyagers()))); const feed = $('#feed'); feed.onclick = () => card.feed(); $('#fall').onclick = () => card.fall(); $$('[data-view]').forEach(b => (b.onclick = () => go(STOP.all, () => card[b.dataset.view]()))); $('#slow').hidden = !world.gpu.software;
  const tags = createLabels(world, state, go, card), rt = rayTracing(world, calm), statEl = $('#stats');
  fillMoons(world, card, user, films, state); controls(world, tags, rt, films, calm ? null : clickSpark('#ffdb9e')); addEventListener('resize', world.resize);
  starBorder($$('.btn')); spotlight($$('.seg, .panel, .chip, #card'));
  if (!calm) { magnifyDock(dock); magnetic($$('.btn')); }
  let last = performance.now(), statAt = 0, still = 0, locked = false; const eased = { yaw: user.yaw, pitch: user.pitch, zoom: user.zoom }, { look, turn } = world.film;
  const frame = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), k = (1 - state.s) * (1 - world.focus.k * 0.6); last = now;
    readScroll(); settle(dt); advance(dt * films.rate); world.updateBodies(state.days, state.spin);
    // the camera follows the hand with a little weight, the same at any frame rate, and the page stays put during a film
    const give = calm ? 1 : 1 - Math.exp(-dt * 13); eased.yaw += (user.yaw + lean.x * k - eased.yaw) * give; eased.pitch += (user.pitch + lean.y * k - eased.pitch) * give; eased.zoom += (user.zoom - eased.zoom) * give; turn.yaw += (look.yaw - turn.yaw) * give; turn.pitch += (look.pitch - turn.pitch) * give;
    if (films.running !== locked) { locked = films.running; if (locked) lenis.stop(); else lenis.start(); }
    world.updateCamera(state.stop, state.s, eased); world.render(dt, films.rate); tags.draw();
    still = state.s === 0 ? still + dt : 0; if (still > 0.7) world.sharpen(world.film.near ?? state.stop);
    if (now - statAt > 1000) { statAt = now; const s = world.stats(); statEl.textContent = `Rendering ${s.w} × ${s.h} for a ${s.outW} × ${s.outH} view at ${s.fps} fps on ${world.gpu.name}.`; }
  };
  frame(); gsap.ticker.add(frame);
  document.body.classList.add('ready');
  gsap.to(world.fade, { value: 1, duration: calm ? 0 : 2.2, ease: 'power2.out' });
  gsap.from(user, { zoom: calm ? 1 : 1.55, yaw: calm ? 0 : 0.5, duration: 3.4, ease: 'expo.out' });
  revealText(); ScrollTrigger.refresh();
  const hash = sections.findIndex(s => `#${s.id}` === location.hash); if (hash > 0) lenis.scrollTo(sections[hash], { immediate: true });
  if (import.meta.env.DEV) window.__app = { films, world, state, user, lenis, go, frame, card, rt };
}
start().catch(err => {
  console.error(err);
  // say what really went wrong: only blame WebGL when it is missing
  if (document.createElement('canvas').getContext('webgl2')) $('#fail').textContent = 'The 3D view hit a problem while starting. Reload the page to try again. The facts below still work.';
  document.body.classList.add('ready', 'failed');
});
