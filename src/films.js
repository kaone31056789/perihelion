import gsap from 'gsap';
import * as THREE from 'three';

const $ = s => document.querySelector(s), V3 = THREE.Vector3;

/** Short films: the page steps back, the camera follows a list of shots, and captions tell the story.
 *  A film is one timeline, so it can be paused, sped up, scrubbed and stepped through like any video. */
export function createFilms(world, state, user, calm) {
  const box = $('#film'), head = $('#film-title'), text = $('#film-text'), bar = $('#film-dots'), photo = $('#film-photo'), note = $('#film-note'), play = $('#film-play'), speeds = [...document.querySelectorAll('[data-speed]')], DRIFT = 0.12;
  let running = null, line = null, beat = -1, said = false, shown = null, speed = 1, paused = false, back = null, length = 0;
  const caption = b => {
    head.textContent = b.title; text.textContent = b.text;
    if (!calm) gsap.fromTo([head, text], { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1, stagger: 0.12, ease: 'expo.out', overwrite: true });
    else gsap.set([head, text], { autoAlpha: 1, y: 0 });
  };
  const leave = () => { if (!calm) gsap.to([head, text], { autoAlpha: 0, duration: 0.45, overwrite: true }); };
  /** A real photograph develops beside the scene. With two, the second wipes over the first. */
  function picture(p) {
    const frame = photo.firstElementChild; shown = p;
    if (!p) { gsap.to(photo, { autoAlpha: 0, y: -14, duration: calm ? 0 : 0.6, ease: 'power2.in', overwrite: true }); return; }
    const pics = p.src.map((src, k) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}photos/${src}.webp`; i.alt = k ? '' : p.alt; return i; });
    frame.style.aspectRatio = p.ratio || 1; frame.replaceChildren(...pics); note.textContent = p.note;
    gsap.fromTo(photo, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: calm ? 0 : 1.1, ease: 'expo.out', overwrite: true });
    if (calm) return;
    gsap.fromTo(pics[0], { filter: 'brightness(2.6) saturate(0)', scale: 1.09 }, { filter: 'brightness(1) saturate(1)', scale: 1, duration: 2.6, ease: 'power2.out' });
    if (pics[1]) gsap.fromTo(pics[1], { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 2.4, ease: 'power2.inOut', delay: 3 });
  }
  const land = seconds => gsap.to(world.trip, { u: 1, duration: calm ? 0 : seconds, ease: 'sine.inOut', overwrite: true, onComplete() { world.trip.on = false; } });
  const look = world.film.look, face = () => { gsap.killTweensOf(look); look.yaw = look.pitch = 0; };

  /** Captions and photographs follow the clock, so they are right after any jump. */
  function sync() {
    const f = running; if (!f) return;
    const t = line.time(); let i = f.beats.length - 1; while (i && t < f.beats[i].at) i--;
    const b = f.beats[i], into = t - b.at, talk = into < b.last - 0.45 || i === f.beats.length - 1;
    if (i !== beat) { beat = i; said = false; b.on?.(); }
    if (talk !== said) { said = talk; if (talk) caption(b); else leave(); }
    const p = b.photo && into > (i && !calm ? b.move ?? 4.5 : 0) * 0.72 && into < b.last - 0.7 ? b.photo : null; if (p !== shown) picture(p);
    f.sync?.(t); bar.setAttribute('aria-valuenow', Math.round(t)); bar.setAttribute('aria-valuetext', `${b.title}, ${Math.round(t)} of ${Math.round(length)} seconds`);
  }
  const pace = () => { if (line) line.timeScale(speed).paused(paused); };
  function pause(on) { paused = on; play.classList.toggle('paused', on); play.setAttribute('aria-label', on ? 'Play film' : 'Pause film'); pace(); if (!on && running) gsap.to(look, { yaw: 0, pitch: 0, duration: calm ? 0 : 1.6, ease: 'power2.inOut', overwrite: true }); }
  function setSpeed(v) { speed = v; for (const b of speeds) b.setAttribute('aria-pressed', String(+b.dataset.speed === v)); pace(); }
  function seek(t) { if (!running) return; line.time(gsap.utils.clamp(0, length - 0.05, t)); sync(); }
  /** Back goes to the start of this scene, or to the one before if it has only just begun. */
  const step = by => { if (!running) return; const b = running.beats, i = by < 0 && line.time() - b[beat].at > 2.5 ? beat : beat + by; if (i >= b.length) stop(); else { seek(b[Math.max(0, i)].at + 0.01); if (paused) pause(false); } };

  function stop() {
    if (!running) return;
    const f = running; pause(false); running = null; line.kill(); line = null; f.end?.();
    if (!f.voyage) { world.depart(); world.film.shot = null; world.film.sun = world.film.clear = world.film.probe = false; land(2.8); }
    state.hold = false; document.body.classList.remove('cine'); box.classList.remove('on'); if (shown) picture(null); leave(); face(); setTimeout(() => { if (!running) box.hidden = true; }, 1000);
    if (box.contains(document.activeElement)) back?.focus({ preventScroll: true });
  }
  function start(film) {
    stop(); running = film; beat = -1; said = false; shown = null; back = document.activeElement; face();
    gsap.killTweensOf(user); state.hold = film.pace ?? true; box.hidden = false; document.body.classList.add('cine'); requestAnimationFrame(() => box.classList.add('on')); play.focus({ preventScroll: true });
    bar.replaceChildren(...film.beats.map(b => { const s = document.createElement('span'); s.style.flexGrow = b.last; s.title = b.title; s.append(document.createElement('i')); return s; }));
    if (!film.voyage) { film.start?.(); world.depart(); land(film.arrive ?? 2.8); world.film.shot = film.shot; world.film.k = 0; }
    line = gsap.timeline({ delay: calm || film.voyage ? 0 : 1.2, onUpdate: sync, onComplete: stop }); let t = 0;
    film.beats.forEach((b, i) => {
      const move = i && !calm ? b.move ?? 4.5 : 0, last = i === film.beats.length - 1; b.at = t;
      // travel to the shot, then keep drifting through it, so the picture is never quite still
      if (!film.voyage) {
        if (move) line.to(world.film, { k: last ? i : i - DRIFT, duration: move, ease: 'sine.inOut' }, t); else line.set(world.film, { k: i }, t);
        if (!calm && !last) line.to(world.film, { k: i + DRIFT, duration: b.last - move, ease: 'none' }, t + move);
      }
      b.act?.(line, t); line.fromTo(bar.children[i].firstChild, { scaleX: 0 }, { scaleX: 1, duration: b.last, ease: 'none', immediateRender: false }, t); t += b.last;
    });
    film.act?.(line); length = t; bar.setAttribute('aria-valuemax', Math.round(t)); setSpeed(1); pause(false); sync();
  }
  /** Between the black hole and home, by way of the whole Milky Way. `go` moves the page once the galaxy fills the view. */
  function voyage(inward, go) {
    const w = world.warp, total = inward ? 17 : 9, turn = inward ? total - 2.6 : total * 0.5; let past = false, moved = false;
    const arrive = () => { if (!moved) { moved = true; go(); } if (inward) { world.arrive(); land(4.6); } else world.trip.on = false; };
    start({
      voyage: true, end() { if (!past) arrive(); w.on = false; }, sync(t) { const now = t >= turn; if (now && !past) arrive(); past = now; },
      act(tl) { w.on = true; w.u = inward ? 1 : 0; tl.to(w, { u: inward ? 0 : 1, duration: total, ease: inward ? 'sine.inOut' : 'power1.inOut' }, 0); },
      beats: inward
        ? [{ title: 'The Milky Way', text: 'Our galaxy: at least 100 billion stars in a disc about 100,000 light-years across.', last: 6 }, { title: 'The Orion Arm', text: 'Clouds of gas and dust glow pink where new stars are being born. Home lies in a small arm, 26,000 light-years from the centre.', last: 6.6 }, { title: 'The Sun', text: 'One star among all of them, and everyone who has ever lived.', last: 4.4 }]
        : [{ title: 'Leaving home', text: 'Out past the nearest stars, and up above the arms of the Milky Way.', last: 4.6 }, { title: 'Into the dark', text: 'Our whole galaxy, from outside. No one has ever seen it like this.', last: 4.4 }]
    });
  }

  // the controls, and dragging anywhere else to look around
  $('#film-skip').onclick = stop; play.onclick = () => pause(!paused); $('#film-back').onclick = () => step(-1); $('#film-next').onclick = () => step(1);
  for (const b of speeds) b.onclick = () => setSpeed(+b.dataset.speed);
  const find = e => { const r = bar.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * length); }; let drag = null;
  bar.addEventListener('pointerdown', e => { e.stopPropagation(); bar.setPointerCapture(e.pointerId); drag = 'bar'; find(e); });
  bar.addEventListener('pointermove', e => { if (drag === 'bar') find(e); });
  bar.addEventListener('keydown', e => { const by = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); seek(line.time() + by); } });
  box.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button,#film-dots')) return; drag = e; box.setPointerCapture(e.pointerId); gsap.killTweensOf(look); box.classList.add('held'); });
  box.addEventListener('pointermove', e => { if (!drag || drag === 'bar') return; look.yaw -= (e.clientX - drag.clientX) * 0.0045; look.pitch = gsap.utils.clamp(-0.9, 0.9, look.pitch + (e.clientY - drag.clientY) * 0.0035); drag = e; });
  const drop = () => { if (drag && drag !== 'bar') { box.classList.remove('held'); if (!paused) gsap.to(look, { yaw: 0, pitch: 0, delay: 1.4, duration: calm ? 0 : 2.2, ease: 'power2.inOut', overwrite: true }); } drag = null; };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  addEventListener('keydown', e => {
    if (!running) return;
    if (e.key === 'Escape') stop(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); pause(!paused); }
  });
  return { play: start, stop, voyage, seek, pause, step, setSpeed, get time() { return line?.time() ?? 0; }, get length() { return length; }, get running() { return !!running; }, get rate() { return running ? (paused ? 0 : speed) : 1; } };
}

/** How the field holds off a solar storm, from the flare on the Sun to the aurora over the pole. */
export function stormFilm(world) {
  const earth = world.bodies.find(b => b.id === 'earth'), f = world.fields, s = new V3(), side = new V3(), up = new V3(0, 1, 0), r = earth.r, far = () => earth.pos.length();
  // each shot: where the camera is and where it looks, as [towards the Sun, sideways, up] in Earth radii; the first two are measured from the Sun
  const SHOTS = [
    { sun: true, from: () => [-15, 40, 9], look: () => [-9, 0, 0] }, { sun: true, from: () => [-far() * 0.42, 34, 12], look: () => [-far() * 0.68, 0, 0] },
    { from: () => [5.6, 13.5, 4.2], look: () => [3.4, 0, 0] }, { from: () => [2.6, 12.6, 3.4], look: () => [0.7, 0, 0] }, { from: () => [-6.4, 9.6, 3.4], look: () => [-2.9, 0, 0] }, { from: () => [-1.7, 0.9, 2.75], look: () => [-0.25, 0, 0.72] }, { from: () => [0.8, 11.5, 4.2], look: () => [0.2, 0, 0] }
  ];
  const point = (shot, k, out) => { const u = shot.sun ? 1 : r, v = shot[k](); out.set(0, 0, 0).addScaledVector(s, v[0] * u).addScaledVector(side, v[1] * u).addScaledVector(up, v[2] * u); return shot.sun ? out : out.add(earth.pos); };
  const a = new V3(), b = new V3(), c = new V3(), d = new V3();
  const spot = () => earth.pos.clone().normalize().addScaledVector(side, 0.16).addScaledVector(up, 0.1).normalize().multiplyScalar(10);
  return {
    arrive: 3.6,
    shot(k, out) {
      s.copy(earth.pos).normalize().negate(); side.crossVectors(up, s).normalize();
      const i = Math.min(SHOTS.length - 2, Math.floor(k)), t = THREE.MathUtils.smootherstep(k - i, 0, 1), now = world.shared.uTime.value;
      out.pos.lerpVectors(point(SHOTS[i], 'from', a), point(SHOTS[i + 1], 'from', b), t); out.target.lerpVectors(point(SHOTS[i], 'look', c), point(SHOTS[i + 1], 'look', d), t);
      const hit = Math.max(0, f.squeeze - 0.55) * f.jolt; out.pos.addScaledVector(up, Math.sin(now * 0.21) * 0.12 + Math.sin(now * 47) * 0.05 * hit).addScaledVector(side, Math.sin(now * 0.17) * 0.18 + Math.sin(now * 39) * 0.05 * hit); out.shift = 0; out.lift = 0; return out;
    },
    start() { world.film.sun = world.film.clear = true; f.field = earth; gsap.killTweensOf(f); Object.assign(f, { front: 19.5, squeeze: 0, snap: 0, storm: 0, cloud: 0, jolt: 0, fieldAmt: 0, airAmt: 0 }); },
    end() { gsap.killTweensOf(f); gsap.to(f, { fieldAmt: 0, squeeze: 0, snap: 0, storm: 0, cloud: 0, jolt: 0, duration: 1.4 }); },
    beats: [
      { title: 'It starts with a flare', text: 'Twisted magnetism snaps on the Sun. The blast throws out a cloud of about a billion tonnes of hot gas.', last: 9,
        on() { world.film.sun = true; world.flare(spot()); gsap.delayedCall(0.4, () => { if (world.film.clear) world.erupt(spot()); }); }, act(tl, t) { tl.fromTo(f, { cloud: 0 }, { cloud: 1, duration: 4, ease: 'power2.inOut', immediateRender: false }, t + 3).fromTo(f, { front: 19.5 }, { front: 13, duration: 7.3, ease: 'power1.in', immediateRender: false }, t + 1.7); } },
      { title: 'We are in its path', text: 'It swells as it flies. The cloud crosses 150 million kilometres in one to three days.', move: 5, last: 8, on() { world.film.sun = true; }, act(tl, t) { tl.to(f, { front: 7, duration: 8, ease: 'none' }, t).to(f, { fieldAmt: 1, duration: 3 }, t + 3); } },
      { title: 'The shield', text: 'Earth’s magnetic field reaches about ten Earth radii towards the Sun, and it takes the blow first.', move: 4.5, last: 7.5, on() { world.film.sun = false; }, act(tl, t) { tl.to(f, { front: 3.6, duration: 7.5, ease: 'none' }, t); } },
      { title: 'Impact', text: 'The shield is crushed to little more than half its depth, but it holds. Almost all of the storm slides around us.', move: 3.5, last: 9, on() { world.film.sun = false; },
        act(tl, t) { tl.to(f, { front: -10, duration: 9, ease: 'none' }, t).to(f, { cloud: 0.8, duration: 1.5 }, t).to(f, { squeeze: 1, duration: 1.7, ease: 'elastic.out(1, 0.45)' }, t + 0.5).fromTo(f, { jolt: 1 }, { jolt: 0, duration: 2.4, ease: 'power2.out', immediateRender: false }, t + 0.5); } },
      { title: 'The tail snaps', text: 'Behind Earth, stretched field lines break, rejoin and spring back. They hurl particles down towards the poles.', move: 4.5, last: 9, on() { world.film.sun = false; },
        act(tl, t) { tl.to(f, { front: -19, duration: 9, ease: 'none' }, t).to(f, { cloud: 0.35, duration: 6 }, t + 1); for (let k = 0; k < 5; k++) tl.fromTo(f, { snap: 0 }, { snap: 1, duration: 1.15, ease: 'power3.in', immediateRender: false }, t + 1.8 + k * 1.3); tl.set(f, { snap: 0 }, t + 8.4).to(f, { storm: 0.6, duration: 5, ease: 'power2.in' }, t + 2); } },
      { title: 'The sky lights up', text: 'They strike the air about 100 km up and make it glow. In a big storm the aurora spreads far towards the equator.', move: 4.5, last: 9, on() { world.film.sun = false; }, act(tl, t) { tl.to(f, { storm: 1, duration: 3 }, t).to(f, { cloud: 0, duration: 3 }, t); } },
      { title: 'Calm again', text: 'Mars lost its shield about four billion years ago, and the solar wind stripped away most of its air. Ours still stands.', move: 5, last: 9, on() { world.film.sun = false; }, act(tl, t) { tl.to(f, { squeeze: 0, duration: 4, ease: 'power2.inOut' }, t).to(f, { storm: 0.15, duration: 7 }, t); } }
    ]
  };
}

/** One Voyager's flight, from 1977 to the space between the stars. The date runs with the story, so every planet is where it really was. */
export function voyagerFilm(world, state, which = 'v1') {
  const { shot, amount, follow } = world.voyager, NASA = 'Photo: NASA/JPL', stop = id => world.bodies.findIndex(b => b.id === id) + 1, at = i => () => { world.film.near = i; }, here = at(null), day = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const now = state.days, to = (y, m, d) => (tl, t) => tl.to(state, { days: day(y, m, d), duration: 6, ease: 'sine.inOut' }, t), pic = (src, alt, note) => ({ src, alt, note: `${note}. ${NASA}` }), home = (tl, t) => tl.to(state, { days: now, duration: 6, ease: 'sine.inOut' }, t);
  const map = (y, m, d) => (tl, t) => tl.to(state, { days: day(y, m, d), duration: 9, ease: 'sine.inOut' }, t + 2).to(amount, { value: 1, duration: 2.5 }, t + 1.5).to(amount, { value: 0, duration: 2 }, t + 13);
  const gold = { title: 'A message in gold', text: 'Each carries a gold-plated record: greetings in 55 languages, music, laughter, and a map to find us, for anyone who might play it.', move: 5, last: 11.5, on: here };
  const beats = {
    v1: [
      { title: 'Voyager 1', text: 'It leaves Earth on 5 September 1977, sixteen days after its twin. But it takes the faster road, and soon pulls ahead.', last: 10, on: here }, gold,
      { title: 'Jupiter, 1979', text: 'Storms inside storms. In the Great Red Spot, a hurricane wider than Earth, winds have been blowing for at least 190 years.', move: 7, last: 15, on: at(stop('jupiter')), act: to(1979, 3, 5), photo: pic(['v-redspot', 'v-swirls'], 'Voyager 1 photographs of Jupiter’s Great Red Spot', 'The Great Red Spot, February 1979, then with its colours strengthened') },
      { title: 'Saturn, 1980', text: 'It swings close to the hazy moon Titan. That choice throws it up and out, away from all the other planets.', move: 7, last: 15, on: at(stop('saturn')), act: to(1980, 11, 12), photo: pic(['v-crescent', 'v-titan'], 'Voyager 1 photographs of a crescent Saturn and of the haze over Titan', 'Saturn, looking back, then haze over Titan in false colour') },
      { title: 'Two roads', text: 'Each planet bent the twins’ paths and flung them on, faster than before. Voyager 1 climbs. Voyager 2 stays low, with two more worlds ahead.', move: 6, last: 13, on: here, act: map(1989, 8, 25) },
      { title: 'Pale blue dot', text: 'On 14 February 1990, six billion kilometres from home, it looks back one last time. In a ray of scattered sunlight, less than a pixel wide, is Earth.', move: 7, last: 15, on: here, act: to(1990, 2, 14), photo: pic(['v-dot'], 'Earth as a tiny bright dot in a beam of scattered sunlight', 'Earth, 14 February 1990. The dot is in the brightest ray') },
      { title: 'Between the stars', text: 'In August 2012 Voyager 1 leaves the Sun’s wind behind. It is the first thing we ever made to enter interstellar space.', move: 6, last: 11, on: here, act: to(2012, 8, 25) },
      { title: 'Still calling', text: 'It is now so far away that its radio signal, moving at the speed of light, takes a full day to reach us.', move: 6, last: 12, on: here, act: home }
    ],
    v2: [
      { title: 'Voyager 2', text: 'It leaves first, on 20 August 1977. The outer planets are lined up as they are only once in about 175 years, and it will visit all four.', last: 10, on: here }, gold,
      { title: 'Jupiter, 1979', text: 'Four months after its twin, it finds the volcanoes of the moon Io still erupting: the first ever seen beyond Earth.', move: 7, last: 13.5, on: at(stop('jupiter')), act: to(1979, 7, 9), photo: pic(['v-io'], 'Voyager 2 photograph of Io with volcanic plumes on its edge', 'Volcanic plumes on the edge of Io') },
      { title: 'Saturn, 1981', text: 'It threads past the rings and uses the planet’s pull as a sling, aimed at a world no one has ever seen up close.', move: 7, last: 13.5, on: at(stop('saturn')), act: to(1981, 8, 26), photo: pic(['v-saturn'], 'Voyager 2 photograph of Saturn', 'Saturn with four of its moons') },
      { title: 'Uranus, 1986', text: 'It is still the only visitor. It finds ten new moons, and on little Miranda, cliffs many times deeper than the Grand Canyon.', move: 7, last: 15, on: at(stop('uranus')), act: to(1986, 1, 24), photo: pic(['v-uranus', 'v-miranda'], 'Voyager 2 photographs of Uranus and its moon Miranda', 'Uranus, then Miranda, January 1986') },
      { title: 'Neptune, 1989', text: 'It skims about 5,000 km above the clouds, past a dark storm the size of Earth, and finds geysers on the frozen moon Triton.', move: 7, last: 15, on: at(stop('neptune')), act: to(1989, 8, 25), photo: pic(['v-neptune', 'v-triton'], 'Voyager 2 photographs of Neptune and its moon Triton', 'Neptune, then Triton, 1989') },
      { title: 'The grand tour', text: 'Four planets in twelve years, each one handing it on to the next. Neptune bends its path one last time, down and out of the solar system.', move: 6.5, last: 13, on: here, act: map(2005, 1, 1) },
      { title: 'Between the stars', text: 'In November 2018 Voyager 2 crosses into interstellar space too, six years after its twin.', move: 6, last: 11, on: here, act: to(2018, 11, 5) },
      { title: 'Still calling', text: 'Its signal takes about 20 hours to reach us. Both probes will drift among the stars long after they fall silent.', move: 6, last: 12, on: here, act: home }
    ]
  }[which];
  return {
    arrive: 3.6, shot, beats,
    start() { follow(which); state.jump = true; state.days = day(1977, 9, 12); world.film.probe = true; amount.value = 0; },
    end() { state.jump = false; state.days = now; world.film.near = null; gsap.to(amount, { value: 0, duration: 0.8 }); }
  };
}

/** The life of the Hubble Space Telescope, and a tour of what it has seen. The photographs are Hubble's own. */
export function hubbleFilm(world) {
  const { craft, sky, shot, stage: act, begin } = world.hubble, NASA = 'Photo: NASA, ESA', at = i => () => { world.film.near = i; }, here = at(null);
  const stop = id => world.bodies.findIndex(b => b.id === id) + 1;
  return {
    arrive: 3.4, shot,
    start() { world.hubble.photographs(); begin(); craft.open.value = 0; craft.door.value = 0; sky.uShow.value = 0; sky.uMix.value = 0; world.film.craft = true; },
    end() { world.film.craft = false; world.film.near = null; gsap.to(sky.uShow, { value: 0, duration: 0.8 }); },
    beats: [
      { title: '24 April 1990', text: 'Hubble has no engine of its own. Space shuttle Discovery lifts it above the air that blurs every telescope on the ground.', last: 14, on: here,
        act(tl, t) { tl.to(act, { thrust: 1, duration: 1.4, ease: 'power2.in' }, t).to(act, { rise: 1, duration: 9, ease: 'sine.inOut' }, t + 0.7).to(act, { doors: 1, duration: 2.4, ease: 'power2.inOut' }, t + 9.2).to(act, { lift: 1, duration: 4.4, ease: 'sine.inOut' }, t + 10.6); } },
      { title: 'Let go', text: 'A day later the shuttle’s arm releases it and Discovery backs away. The solar wings unfold.', move: 5, last: 10.5, on: here,
        act(tl, t) { tl.to(act, { gone: 1, duration: 10, ease: 'power1.in' }, t + 0.5).to(craft.open, { value: 1, duration: 5.5, ease: 'power2.inOut' }, t + 2.6); } },
      { title: 'The eye opens', text: 'A lid swings back to uncover a mirror 2.4 metres wide. But its shape is wrong, by a fiftieth of the width of a hair, and its first pictures come out blurred.', move: 5, last: 10.5, on: here, act(tl, t) { tl.to(craft.door, { value: -1.9, duration: 4, ease: 'power2.inOut' }, t + 1); } },
      { title: '1993', text: 'Astronauts fit new optics, like a pair of glasses. This is the same galaxy, before and after.', move: 4.5, last: 11.5, on: here, photo: { src: ['m100-before', 'm100-after'], alt: 'Spiral galaxy Messier 100, blurred before the repair and sharp after it', note: `Messier 100, 1993 and early 1994. ${NASA}` } },
      { title: 'What if it could fly?', text: 'In truth Hubble has never left Earth’s orbit. But its eye has crossed the solar system, so let us bolt on a rocket and send it there.', move: 4.5, last: 10, on: here, act(tl, t) { tl.to(act, { stage: 1, duration: 5.4, ease: 'power3.out' }, t + 2.6); } },
      { title: 'Mars', text: 'Photographed close to opposition, when Earth passes between Mars and the Sun: an ancient volcano, a huge impact basin and a small ice cap.', move: 7, last: 13, on: at(stop('mars')), photo: { src: ['mars'], alt: 'Hubble photograph of Mars', note: `Mars, May 2016. ${NASA}, Hubble Heritage Team, J. Bell, M. Wolff` } },
      { title: 'Jupiter', text: 'The Great Red Spot, seen from 644 million kilometres away.', move: 7, last: 12.5, on: at(stop('jupiter')), photo: { src: ['jupiter'], alt: 'Hubble photograph of Jupiter', note: `Jupiter, 27 June 2019. ${NASA}, A. Simon, M.H. Wong` } },
      { title: 'Saturn', text: 'From 1.36 billion kilometres, near its closest to Earth that year.', move: 7, last: 12.5, on: at(stop('saturn')), photo: { src: ['saturn'], ratio: 1.56, alt: 'Hubble photograph of Saturn', note: `Saturn, 20 June 2019. ${NASA}, A. Simon, M.H. Wong` } },
      { title: 'Uranus', text: 'It is spring in the north, and the haze over the pole has turned bright. No one is sure why.', move: 7, last: 12, on: at(stop('uranus')), photo: { src: ['uranus'], alt: 'Hubble photograph of Uranus', note: `Uranus, 25 October 2021. ${NASA}, A. Simon, M.H. Wong, OPAL team` } },
      { title: 'Neptune', text: 'Its dark storm was drifting towards the equator. Hubble watched it turn round.', move: 7, last: 12, on: at(stop('neptune')), photo: { src: ['neptune'], alt: 'Hubble photograph of Neptune', note: `Neptune, 7 September 2021. ${NASA}, A. Simon, M.H. Wong, OPAL team` } },
      { title: 'The Pillars of Creation', text: 'Columns of gas and dust in the Eagle Nebula, carved by the light of young stars. The sky ahead is Hubble’s own photograph.', move: 6, last: 11.5, on: here, act(tl, t) { tl.to(sky.uShow, { value: 1, duration: 3 }, t + 2.5); } },
      { title: 'Ten thousand galaxies', text: 'For 11.3 days Hubble stared at one tiny, dark patch of sky. Every speck here is a galaxy, and some shone when the universe was only 800 million years old.', move: 7.5, last: 15, on: here, act(tl, t) { tl.to(sky.uMix, { value: 1, duration: 3.5, ease: 'power1.inOut' }, t); } },
      { title: 'Still looking', text: 'Back in its real orbit, after five visits by astronauts, Hubble is still at work more than 35 years on.', move: 7, last: 13, on: here, act(tl, t) { tl.to(sky.uShow, { value: 0, duration: 2.2 }, t).to(act, { stage: 0, duration: 5, ease: 'power2.in' }, t + 6.6); } }
    ]
  };
}
