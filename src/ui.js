import gsap from 'gsap';
import { STOP, J2000, DAY_MS } from './bodies.js';
import { AIR, FIELD } from './fields.js';
import { GROUPS } from './satellites.js';
import { hubbleFilm, voyagerFilm, stormFilm } from './films.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const num = n => Math.round(n).toLocaleString('en-GB');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const filmButton = (name, run) => { const c = el('button', 'chip film-chip', name); c.type = 'button'; c.onclick = run; c.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z"/></svg>'); return c; };

/** Information card for a landmark, a moon or the comet, plus the camera move that goes with it. */
export function createCard(world, state, calm, films, me) {
  const card = $('#card'), name = $('#card-name'), text = $('#card-text'), facts = $('#card-facts'), extra = $('#card-extra'), close = $('#card-close');
  let open = null;
  function show(title, body, rows = [], more = []) {
    extra.replaceChildren(...more);
    name.textContent = title; text.textContent = body; text.hidden = !body;
    facts.replaceChildren(...rows.map(([k, v]) => { const d = el('div'); d.append(el('dd', '', v), el('dt', '', k)); return d; }));
    card.hidden = false; document.body.classList.add('carded');
    if (!calm) gsap.fromTo(card, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, ease: 'expo.out', overwrite: true });
  }
  function hide() {
    if (!open) return;
    if (open.comet) { gsap.killTweensOf(state, 'days'); state.run = 0; state.jump = false; world.depart(); world.film.shot = world.film.comet = null; gsap.to(world.trip, { u: 1, duration: calm ? 0 : 2.8, ease: 'sine.inOut', overwrite: true, onComplete() { world.trip.on = false; } }); }
    open.moon?.planet.system.highlight(null); if (open.moon?.view) gsap.to(me, { yaw: 0, pitch: 0, duration: calm ? 0 : 1.3, ease: 'power3.inOut', overwrite: 'auto' }); if (open.view) settle(); open = null; state.hold = false; card.hidden = true; document.body.classList.remove('carded', 'on-moon', 'viewing');
    gsap.to(world.focus, { k: 0, duration: calm ? 0 : 1.3, ease: 'power3.inOut', overwrite: true });
  }
  function moon(m, user) {
    open?.moon?.planet.system.highlight(null);
    const plain = !m.craft;
    const from = open?.moon ? 0.35 : world.focus.k; open = { moon: m }; world.focus.m = m; world.focus.k = Math.min(from, 1);
    if (plain) m.planet.system.highlight(m); state.hold = true; document.body.classList.add('on-moon');
    gsap.to(world.focus, { k: 1, duration: calm ? 0 : 1.8, ease: 'power3.inOut', overwrite: true });
    gsap.to(user, { zoom: 1, yaw: m.view?.yaw ?? 0, pitch: m.view?.pitch ?? 0, duration: calm ? 0 : 1.8, ease: 'power3.inOut', overwrite: 'auto' });
    if (m.text) return show(m.name, m.text, m.facts, m.film ? [filmButton('Watch its journey', () => { hide(); films.play(hubbleFilm(world)); })] : []);
    const size = m.km ? (m.km < 10 ? `${(m.km * 2).toFixed(1)} km` : `${num(m.km * 2)} km`) : 'Not measured', back = { Triton: 'It orbits backwards, so Neptune probably captured it.', Titan: 'Seen in infrared, as Cassini saw it. To your eyes, thick orange haze would hide all of this ground.' }[m.name];
    show(m.name, back || (m.name === 'Moon' ? 'The only other world people have walked on.' : `Moon of ${m.planet.name}`), [['Width', size], [`Distance from ${m.planet.name}`, `${num(m.a)} km`], ['One orbit', m.P < 2 ? `${(m.P * 24).toFixed(1)} hours` : `${m.P < 100 ? m.P.toFixed(1) : num(m.P)} days`], ...(m.year ? [['Discovered', String(m.year)]] : [])]);
  }
  const settle = () => { gsap.to(world.fields, { fieldAmt: 0, airAmt: 0, duration: calm ? 0 : 0.7, ease: 'power2.out', overwrite: true }); if (world.sats()) gsap.to(world.sats().amt, { value: 0, duration: 0.7, overwrite: true }); if (!world.film.probe) gsap.to(world.voyager.amount, { value: 0, duration: 0.8, overwrite: true }); gsap.to(world.sheet, { value: 0, duration: calm ? 0 : 1.2, ease: 'power2.inOut', overwrite: true }); if (open.zoomed) gsap.to(open.zoomed, { zoom: 1, ...(open.tilted ? { yaw: 0, pitch: 0 } : {}), duration: calm ? 0 : 1.4, ease: 'power3.inOut', overwrite: 'auto' }); };
  /** The gases as one bar with a key, and the layers from the ground up. */
  function air(b, user) {
    hide(); const a = AIR[b.id], bits = [];
    if (a.gases) {
      const bar = el('div', 'gases'), key = el('ul', 'key');
      a.gases.forEach(([n, p, c]) => { const s = el('span'); s.style.cssText = `flex-grow:${Math.max(p, 1.4)};background:${c}`; bar.append(s); const li = el('li', '', `${n} ${p}%`); li.style.setProperty('--c', c); key.append(li); });
      bits.push(bar, key);
    }
    if (a.layers) { const list = el('ol', 'layers'); [...a.layers].reverse().forEach(([n, h, c]) => { const li = el('li', '', n); li.style.setProperty('--c', c); li.append(el('span', '', h)); list.append(li); }); bits.push(list); }
    open = { view: 'air', zoomed: user }; world.fields.air = b;
    gsap.to(world.fields, { airAmt: 1, fieldAmt: 0, duration: calm ? 0 : 1.2, ease: 'power2.out', overwrite: true }); gsap.to(user, { zoom: 1.12, duration: calm ? 0 : 1.2, ease: 'power3.inOut', overwrite: 'auto' });
    show(b.id === 'earth' ? 'Earth’s air' : `Air on ${b.id === 'moon' ? 'the Moon' : b.name}`, a.text, a.facts, bits);
  }
  function field(b, user) {
    hide(); const f = FIELD[b.id]; open = { view: 'field', zoomed: user }; world.fields.field = b;
    gsap.to(world.fields, { fieldAmt: 1, airAmt: 0, duration: calm ? 0 : 2.4, ease: 'power2.out', overwrite: true }); gsap.to(user, { zoom: innerWidth > 820 ? 2.15 : 1.9, duration: calm ? 0 : 1.8, ease: 'power3.inOut', overwrite: 'auto' });
    const more = []; if (b.id === 'earth') { const c = filmButton('Watch it stop a solar storm', () => films.play(stormFilm(world))); more.push(c); }
    show(`${b.name}’s magnetic field`, f.text, f.facts, more);
  }
  function satellites(b, user) {
    hide(); const s = world.sats(); if (!s) return; open = { view: 'sats', zoomed: user }; state.hold = 0.0035;
    gsap.to(s.amt, { value: 1, duration: calm ? 0 : 2, ease: 'power2.out', overwrite: true }); gsap.to(user, { zoom: innerWidth > 820 ? 1.75 : 1.5, duration: calm ? 0 : 1.8, ease: 'power3.inOut', overwrite: 'auto' });
    const key = el('ol', 'layers'); GROUPS.forEach(([n, c], i) => { const li = el('li', '', n); li.style.setProperty('--c', c); li.append(el('span', '', num(s.tally[i]))); key.append(li); });
    show(`${num(s.total)} satellites`, 'Nearly every active satellite in the public catalogue, on its real orbit as of December 2026. The outer ring keeps pace with Earth’s spin, so each one there hangs over a single place.', [], [key]);
  }
  function spot(b, s) {
    hide(); open = { spot: s }; state.hold = true;
    gsap.to(state, { spin: state.spin + world.spinTo(b, s), duration: calm ? 0 : 1.5, ease: 'power3.inOut' });
    show(s.name, s.text);
  }
  /** Fly to a comet: time runs on to a few days before it rounds the Sun, and the camera settles in beside it. */
  function comet(c) {
    hide(); open = { comet: c }; const days = c.tp - 9, far = Math.abs(days - state.days), length = calm ? 0 : Math.min(6, 3 + Math.log10(1 + far) * 0.7);
    document.body.classList.add('on-moon'); gsap.killTweensOf(me); Object.assign(me, { yaw: 0, pitch: 0, zoom: 1 }); state.run = 0.35; state.jump = true;
    world.depart(); world.film.comet = c; world.film.shot = world.beside(c, me);
    gsap.to(world.trip, { u: 1, duration: length, ease: 'sine.inOut', overwrite: true, onComplete() { world.trip.on = false; } });
    gsap.to(state, { days, duration: length * 0.9, ease: 'power2.inOut', onComplete() { state.jump = false; } });
    const next = world.comets[(world.comets.indexOf(c) + 1) % world.comets.length], row = el('div', 'chips');
    for (const [name, run] of [['All comets', () => comets()], [`Next: ${next.name}`, () => comet(next)]]) { const b = el('button', 'chip', name); b.type = 'button'; b.onclick = run; row.append(b); }
    show(`Comet ${c.name}`, c.text, [['Closest to the Sun', day.format(J2000 + c.tp * DAY_MS)], ['Distance then', `${c.q.toFixed(2)} × Earth’s`], ['Speed then', `${num(29.785 * Math.sqrt((1 + c.e) / c.q))} km/s`], ['One orbit', c.years && c.years < 1000 ? `${c.years} years` : 'Many thousands of years']], [row]);
  }
  const other = (name, run) => { const b = el('button', 'chip', name); b.type = 'button'; b.onclick = run; b.style.justifySelf = 'start'; document.body.classList.add('viewing'); return b; };
  /** Watch a star fall in. The words follow the simulation. */
  function feed() {
    const near = open?.view === 'fall'; if (open?.view === 'feed') return; if (!near) hide();
    const say = [null,
      ['A star comes too close', 'It is still round and whole, held together by its own gravity. But the black hole pulls harder with every moment.'],
      ['Torn apart', 'The near side is now pulled harder than the far side, and the star cannot hold. It is drawn out into a long, thin stream. Astronomers call this spaghettification.'],
      ['The feast', 'The stream wraps round the hole, crashes into itself and spirals in. While it feeds, a black hole can outshine its whole galaxy, and some fire a jet from each pole.']];
    if (!near) { open = { view: 'feed', zoomed: me, tilted: true }; document.body.classList.add('viewing'); gsap.to(me, { zoom: 0.94, pitch: 0.2, yaw: 0, duration: calm ? 0 : 3, ease: 'power2.inOut', overwrite: true }); }
    const mine = open; world.feed(part => {
      if (open !== mine) return; if (part === 4) return near ? null : hide(); if (near) return;
      if (part === 1) show(...say[1], [['Followed by the simulation', matchMedia('(pointer: coarse)').matches ? '1,500 pieces' : '5,200 pieces'], ['Sizes', 'Not to scale']]);
      else if (calm) { name.textContent = say[part][0]; text.textContent = say[part][1]; }
      else gsap.timeline().to([name, text], { autoAlpha: 0, y: -8, duration: 0.3, ease: 'power2.in' }).add(() => { name.textContent = say[part][0]; text.textContent = say[part][1]; }).fromTo([name, text], { y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08, ease: 'expo.out' });
    });
  }
  /** Drift down over the black hole's disc, stay a while, and climb back out. */
  function fall() {
    hide(); open = { view: 'fall', zoomed: me, tilted: true }; gsap.to(me, { zoom: 0.27, yaw: 1.5, pitch: -0.03, duration: calm ? 0 : 11, ease: 'power2.inOut', overwrite: true, onComplete() { if (!calm && open?.view === 'fall') gsap.to(me, { yaw: 3.4, pitch: 0.10, duration: 34, ease: 'sine.inOut', yoyo: true, repeat: -1 }); } });
    const b = el('button', 'chip', 'Feed it a star'); b.type = 'button'; b.style.justifySelf = 'start'; b.onclick = () => feed(); document.body.classList.add('viewing');
    show('Falling towards it', 'Time itself runs slower down here. On the innermost safe orbit, 71 minutes would pass for you while 100 pass far away. Any closer, and nothing can circle for long.', [['Speed of gas there', 'Half the speed of light'], ['Closest light can circle', '1.5 × its radius']], [b]);
  }
  /** Looking straight down on the orbits. */
  function above() {
    hide(); open = { view: 'above', zoomed: me, tilted: true }; gsap.to(me, { yaw: 0, pitch: 0.71, zoom: innerWidth > 820 ? 0.94 : 1.1, duration: calm ? 0 : 2, ease: 'power3.inOut', overwrite: true });
    show('From above', 'Seen from over the Sun’s north pole, every planet circles the same way, anticlockwise. The closer to the Sun, the stronger its pull and the faster a planet must go.', [['Mercury', '47 km/s'], ['Earth', '30 km/s'], ['Jupiter', '13 km/s'], ['Neptune', '5 km/s']], [other('Einstein’s blanket', sheet)]);
  }
  /** Gravity as bent space and time. */
  function sheet() {
    hide(); open = { view: 'sheet', zoomed: me, tilted: true }; gsap.to(world.sheet, { value: 1, duration: calm ? 0 : 2.6, ease: 'power3.inOut', overwrite: true }); gsap.to(me, { yaw: 0.35, pitch: -0.46, zoom: 0.44, duration: calm ? 0 : 2.6, ease: 'power3.inOut', overwrite: true, onComplete() { if (!calm && open?.view === 'sheet') gsap.to(me, { yaw: 1.05, pitch: -0.54, duration: 26, ease: 'sine.inOut', yoyo: true, repeat: -1 }); } });
    show('Einstein’s blanket', 'In 1915 Albert Einstein showed that mass bends space and time, and that everything, even light, follows the bends. That is gravity. This sheet is only a picture: real space bends in every direction, and these dips are hugely exaggerated.', [['The Sun bends starlight by', '1.75 arcseconds'], ['Mercury’s orbit turns by', '43 arcseconds a century']], [other('From above', above)]);
  }
  /** The two Voyagers: their whole flight on the map, and how far away they are at this moment. */
  function voyagers() {
    hide(); open = { view: 'voyagers', zoomed: me, tilted: true }; const { au, amount, tint } = world.voyager, KM = 149597870.7, now = state.days, list = el('ol', 'layers');
    const far = id => Math.hypot(...au(id, now)), speed = id => { const a = au(id, now - 60), b = au(id, now + 60); return (Math.hypot(...a.map((v, k) => b[k] - v)) * KM) / (120 * 86400); };
    for (const [id, n] of [['v1', 'Voyager 1'], ['v2', 'Voyager 2']]) { const li = el('li', '', n); li.style.setProperty('--c', tint[id]); li.append(el('span', '', `${((far(id) * KM) / 1e9).toFixed(1)} billion km away`)); list.append(li); }
    gsap.to(amount, { value: 1, duration: calm ? 0 : 2, ease: 'power2.out', overwrite: true }); gsap.to(me, { yaw: 0.25, pitch: -0.3, zoom: innerWidth > 820 ? 1.75 : 2.1, duration: calm ? 0 : 2.6, ease: 'power3.inOut', overwrite: true }); document.body.classList.add('viewing');
    show('The Voyagers', 'The two most distant things people have ever made, on the paths they really flew. Both still send data home.', [['Voyager 1 speed', `${speed('v1').toFixed(1)} km/s`], ['Voyager 2 speed', `${speed('v2').toFixed(1)} km/s`]], [list, ...['v1', 'v2'].map((id, k) => filmButton(`Fly with Voyager ${k + 1}`, () => { hide(); films.play(voyagerFilm(world, state, id)); }))]);
  }
  /** Every coming comet, year by year. */
  function comets() {
    hide(); open = { list: true }; const list = el('div', 'years'); let year = 0, box = null;
    for (const c of world.comets) {
      const d = new Date(J2000 + c.tp * DAY_MS), y = d.getUTCFullYear(); if (y !== year) { year = y; box = el('div', 'year'); box.append(el('h4', '', String(y))); list.append(box); }
      const b = el('button', '', c.name); b.type = 'button'; b.append(el('span', '', d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }))); b.onclick = () => comet(c); box.append(b);
    }
    show('Comets on the way', 'Real comets and the days they round the Sun, from NASA’s JPL. Pick one to fly beside it.', [], [list]);
  }
  close.onclick = hide;
  return { hide, above, sheet, voyagers, fall, feed, moon, spot, comet, comets, air, field, satellites, get open() { return open; } };
}

/** Names that float beside planets and moons, and ring markers on landmarks. */
export function createLabels(world, state, go, card) {
  const box = $('#labels'), planets = world.bodies.map((b, i) => tag(b.id === 'ceres' ? 'Ceres, a dwarf planet' : b.name, 'tag', () => go(i + 1)));
  function tag(text, cls, click) { const e = el(click ? 'button' : 'span', cls, text); if (click) { e.type = 'button'; e.tabIndex = -1; e.onclick = click; } box.append(e); return e; }
  const comets = world.comets.map(c => ({ c, e: tag(c.name, 'tag', () => card.comet(c)) }));
  const moons = world.bodies.flatMap((b, i) => b.moons.filter(m => m.big || b.moons.length < 8).map(m => ({ b, m, i: i + 1, e: tag(m.name, 'tag moon') })));
  const spots = world.bodies.flatMap((b, i) => (b.spots || []).map(s => ({ b, s, i: i + 1, e: tag(s.name, 'spot', () => card.spot(b, s)) })));
  const tip = tag('', 'tag tip'), strata = [0, 1, 2, 3].map(() => tag('', 'tag stratum')), spotV = world.camera.position.clone();
  const put = (e, p, show, dx = 0, dy = -6) => { e.classList.toggle('on', !!(p && show)); if (p && show) e.style.transform = `translate3d(${(p.x + dx).toFixed(1)}px,${(p.y + dy).toFixed(1)}px,0)`; };
  const clearOfText = p => p && !(innerWidth > 820 && p.x < innerWidth * 0.42 && p.y > innerHeight * 0.38) && !(innerWidth <= 820 && p.y > innerHeight * 0.5);
  return {
    hover: null,
    draw() {
      const at = state.stop + state.s, far = at > STOP.last + 0.75 && at < STOP.all + 0.2, wide = at < 0.3 || far, taken = [];
      world.bodies.forEach((b, i) => {
        let p = (wide && !b.parent && (!b.dwarf || far)) || (b.id === 'ceres' && Math.abs(at - i - 1) < 0.12 && !card.open) ? world.project(b.pos, i && world.bodies[0]) : null;
        if (p && taken.some(q => Math.abs(q.x - p.x) < 74 && Math.abs(q.y - p.y) < 22)) p = null;
        if (p) taken.push(p);
        const over = p && b.id === 'ceres' && !far;                                          // above it here, clear of the menu
        put(planets[i], p, true, over ? -planets[i].offsetWidth / 2 : p ? p.k * (b.rings && !b.faint ? b.r * 2 : b.r) + 9 : 0, over ? -p.k * b.r - 26 : -6);
      });
      const plain = world.shared.uSplit.value > 0.9; let count = 0;
      for (const { c, e } of comets) { const p = (wide || world.film.comet) && card.open?.comet !== c && c.act > 0.3 && !(plain && count) ? world.project(c.pos, world.bodies[0]) : null; const free = p && !taken.some(q => Math.abs(q.x - p.x) < 90 && Math.abs(q.y - p.y) < 18) && (at > 0.3 || world.film.comet || p.y < innerHeight * 0.5); if (free) { count++; taken.push(p); } put(e, p, free, 14); }
      const free = world.focus.k < 0.05 && !world.film.shot && !card.open?.view, landed = Math.abs(at - Math.round(at)) < 0.06;
      moons.forEach(({ b, m, i, e }) => { const p = free && Math.abs(at - i) < 0.12 ? world.project(m.pos, b) : null; put(e, p, clearOfText(p), p ? p.k * m.r + 9 : 0); });
      spots.forEach(({ b, s, i, e }) => { const p = free && landed && Math.round(at) === i ? world.spotAt(b, s) : null; put(e, p, p && (innerWidth > 820 || p.y < innerHeight * 0.5), -11, -11); e.tabIndex = p ? 0 : -1; });
      const airy = world.fields.air, rows = airy && world.fields.airAmt > 0.6 && innerWidth > 820 ? AIR[airy.id].layers : null;
      strata.forEach((e, k) => { const l = rows?.[k], p = l && world.project(world.layerAt(k, world.camera, spotV)); if (l) e.textContent = l[0].split(':')[0]; put(e, p, !!p, -e.offsetWidth - 14); });
      const h = this.hover, m = h?.moon, p = m ? world.project(m.pos, m.planet) : null; if (m) tip.textContent = m.name;
      put(tip, p, m && !m.big && !(m.craft && world.focus.k > 0.1) && card.open?.moon !== m, p ? p.k * m.r + 10 : 0);
    }
  };
}

/** Fills in the moon count and buttons for every planet that has moons. */
export function fillMoons(world, card, user, films, state) {
  world.bodies.forEach(b => {
    const read = $(`#${b.id} .read`), looks = [AIR[b.id] && ['Atmosphere', 'air'], FIELD[b.id] && ['Magnetic field', 'field'], b.id === 'earth' && ['Satellites', 'satellites']].filter(Boolean);
    if (read && looks.length) {
      const row = el('div', 'looks'); row.dataset.in = ''; read.querySelector('dl').after(row);
      looks.forEach(([name, kind]) => { const c = el('button', `chip look ${kind}`, name); c.type = 'button'; c.onclick = () => card[kind](b, user); row.append(c); });
      if (b.id === 'earth') row.append(filmButton('Hubble’s journey', () => { card.hide(); films.play(hubbleFilm(world)); }), ...[['Voyager 1', 'v1'], ['Voyager 2', 'v2']].map(([n, id]) => filmButton(n, () => { card.hide(); films.play(voyagerFilm(world, state, id)); })), filmButton('Solar storm', () => { card.hide(); films.play(stormFilm(world)); }));
    }
    const host = $(`#${b.id === 'ceres' ? 'belt' : b.id} .moons`); if (!host || !b.moons.length) return;
    const named = [...b.moons].filter(m => m.km).sort((p, q) => q.km - p.km).slice(0, 6), rest = b.moons.filter(m => !named.includes(m));
    host.append(el('p', 'count', b.moons.length === 1 ? '1 known moon' : `${b.moons.length} known moons`));
    const row = el('div', 'chips'); host.append(row);
    named.forEach(m => { const c = el('button', 'chip', m.name === 'Moon' ? 'Visit the Moon' : m.name); c.type = 'button'; c.onclick = () => card.moon(m, user); row.append(c); });
    if (b.id === 'earth') for (const [name, m] of [['Visit the space station', world.station], ['Visit Hubble', world.hubble.m]]) { const c = el('button', 'chip more', name); c.type = 'button'; c.onclick = () => card.moon(m, user); row.append(c); }
    if (rest.length) { const c = el('button', 'chip more', 'Pick one at random'); c.type = 'button'; c.onclick = () => card.moon(rest[Math.floor(Math.random() * rest.length)], user); row.append(c); }
  });
}

/** Ray tracing: on, off, or a side-by-side slider. */
export function rayTracing(world, calm) {
  const btns = $$('[data-rt]'), bar = $('#wipe'), split = world.shared.uSplit, vw = () => document.documentElement.clientWidth;
  let mode = 'on';
  const paint = () => { bar.style.transform = `translate3d(${split.value * vw()}px,0,0)`; bar.setAttribute('aria-valuenow', Math.round(split.value * 100)); };
  function set(next) {
    mode = next; btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.rt === mode));
    bar.hidden = false; document.body.classList.toggle('comparing', mode === 'compare');
    gsap.to(split, { value: { on: 0, off: 1, compare: 0.5 }[mode], duration: calm ? 0 : 0.9, ease: 'power3.inOut', overwrite: true, onUpdate: paint, onComplete: () => { paint(); bar.hidden = mode !== 'compare'; } });
  }
  btns.forEach(b => (b.onclick = () => set(b.dataset.rt)));
  const drag = x => { gsap.killTweensOf(split); split.value = gsap.utils.clamp(0.02, 0.98, x); paint(); };
  bar.addEventListener('pointerdown', e => { e.preventDefault(); bar.focus({ focusVisible: false }); bar.setPointerCapture(e.pointerId); bar.onpointermove = m => drag(m.clientX / vw()); });
  for (const t of ['pointerup', 'pointercancel']) bar.addEventListener(t, () => (bar.onpointermove = null));
  bar.addEventListener('keydown', e => { const k = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (k) { e.preventDefault(); drag(split.value + k); } });
  addEventListener('resize', paint);
  return { set, get mode() { return mode; } };
}
