// Orbits use JPL's approximate elements for J2000 (https://ssd.jpl.nasa.gov/planets/approx_pos.html):
// e = eccentricity, incl = inclination, node = ascending node, peri = longitude of perihelion, L0 = mean longitude (degrees),
// period = sidereal year (days), day = sidereal rotation (days), km = equatorial radius.
// a = semi-major axis (AU), m = mass (Suns). These only set the start: from then on gravity moves everything (physics.js).
// `r` is the on-screen radius, drawn far larger than life. In `atmo`, h is the real scale height (how fast air thins out)
// as a share of the radius, drawn nine times thicker on every planet; beta is how strongly red, green and blue scatter.
// `map` is a file in public/maps (`type` is painted instead), `hi` lists maps that also exist in 8K,
// `flow` = how much cloud turbulence to add, `aurora` = [strength, r, g, b], `spots` = landmarks by latitude and longitude.
// PLANETS is in scroll order after the Sun, with the Moon slotted in behind Earth.
export const SUN = { id: 'sun', name: 'Sun', r: 10, km: 695700 };

export const PLANETS = [
  { id: 'mercury', name: 'Mercury', km: 2440.5, r: 0.95, a: 0.38709927, m: 1 / 6023600, e: 0.20564, incl: 7.005, node: 48.331, peri: 77.458, L0: 252.25, period: 87.969, day: 58.646, tilt: 0.03,
    kind: 'dust', map: 'mercury', greet: true, face: -90, hi: ['mercury'], bump: 0.45, tint: [1, 1, 1], view: { phase: 66, elev: 8, dist: 4.1 },
    spots: [
      { name: 'Caloris Basin', lat: 30.5, lon: 160.2, text: 'An impact scar about 1,550 km wide, one of the largest in the solar system.' },
      { name: 'Kuiper crater', lat: -11.3, lon: -31.3, text: 'A young crater. Its bright rays have not yet darkened in the sunlight.' },
      { name: 'Hokusai crater', lat: 57.8, lon: 16.8, text: 'Its rays of thrown-out rock stretch for thousands of kilometres.' }] },
  { id: 'venus', name: 'Venus', km: 6051.8, r: 1.6, a: 0.72333566, m: 1 / 408523.71, e: 0.00678, incl: 3.395, node: 76.68, peri: 131.602, L0: 181.98, period: 224.701, day: -243.02, tilt: 2.6,
    kind: 'gas', map: 'venus', flow: 0.3, tint: [0.62, 0.62, 0.62], limb: [0.95, 0.82, 0.6],
    atmo: { beta: [2.79, 2.13, 1.12], top: 1.118, h: 0.0236, gain: 0.42 }, view: { phase: 70, elev: 6, dist: 4.1 } },
  { id: 'earth', name: 'Earth', km: 6378.1, r: 1.7, a: 1.00000261, m: 1 / 328900.56, e: 0.01671, incl: 0, node: 0, peri: 102.938, L0: 100.46, period: 365.256, day: 0.99727, tilt: 23.44,
    kind: 'earth', map: 'earth', hi: ['earth', 'night', 'clouds', 'moon'], bump: 0.55, aurora: [1, 0.12, 1, 0.42],
    atmo: { beta: [2.1, 4.7, 8.6], top: 1.055, h: 0.012, gain: 0.55 }, view: { phase: 68, elev: 14, dist: 4.0 },
    spots: [
      { name: 'Himalaya', lat: 28, lon: 86.9, text: 'Everest stands 8,849 m above the sea and still grows a few millimetres a year.' },
      { name: 'Sahara', lat: 23, lon: 13, text: 'The largest hot desert, at about 9 million square kilometres.' },
      { name: 'Amazon', lat: -4, lon: -62, text: 'The largest rainforest on Earth.' },
      { name: 'Great Barrier Reef', lat: -18, lon: 147.7, text: 'A chain of coral reefs about 2,300 km long.' }] },
  { id: 'mars', name: 'Mars', km: 3396.2, r: 1.25, a: 1.52371034, m: 1 / 3098708, e: 0.09339, incl: 1.85, node: 49.56, peri: 336.056, L0: 355.447, period: 686.98, day: 1.02596, tilt: 25.19,
    kind: 'rock', map: 'mars', hi: ['mars'], bump: 0.7, tint: [1.05, 1.05, 1.05],
    atmo: { beta: [0.95, 0.70, 0.51], top: 1.146, h: 0.0292, gain: 0.42 }, view: { phase: 60, elev: 8, dist: 4.0 },
    spots: [
      { name: 'Olympus Mons', lat: 18.65, lon: -133.8, text: 'The tallest volcano we know of, about 22 km high and 600 km wide.' },
      { name: 'Valles Marineris', lat: -14, lon: -59, text: 'A canyon system over 4,000 km long and up to 7 km deep.' },
      { name: 'Jezero crater', lat: 18.4, lon: 77.6, text: 'A dried-up river delta where the Perseverance rover landed in 2021.' },
      { name: 'Hellas basin', lat: -42.4, lon: 70.5, text: 'An impact basin about 2,300 km wide and more than 7 km deep.' }] },
  { id: 'ceres', name: 'Ceres', dwarf: true, km: 473, r: 0.62, a: 2.7675, m: 1 / 2.12e9, e: 0.0785, incl: 10.6, node: 80.3, peri: 153.9, L0: 160, period: 1680, day: 0.378, tilt: 4,
    kind: 'dust', type: 12, bump: 2.2, tint: [0.62, 0.6, 0.58], view: { phase: 58, elev: 9, dist: 5.6 } },
  { id: 'jupiter', name: 'Jupiter', km: 71492, r: 5.2, a: 5.202887, m: 1 / 1047.3486, e: 0.04839, incl: 1.304, node: 100.474, peri: 14.728, L0: 34.396, period: 4332.59, day: 0.41354, tilt: 3.13,
    kind: 'gas', map: 'jupiter', flow: 1, bump: 0.1, tint: [0.7, 0.7, 0.7], limb: [0.62, 0.5, 0.42], aurora: [0.9, 0.35, 0.45, 1],
    atmo: { beta: [2.18, 2.02, 1.87], top: 1.022, h: 0.0045, gain: 0.26 }, view: { phase: 42, elev: 7, dist: 4.0 },
    spots: [{ name: 'Great Red Spot', lat: -20, lon: -47, text: 'A storm wider than Earth, watched since at least the 1830s.' }] },
  { id: 'saturn', name: 'Saturn', km: 60268, r: 4.3, a: 9.53667594, m: 1 / 3497.898, e: 0.05386, incl: 2.486, node: 113.662, peri: 92.599, L0: 49.954, period: 10759.22, day: 0.44401, tilt: 26.73,
    kind: 'gas', map: 'saturn', flow: 0.35, tint: [0.86, 0.86, 0.86], limb: [0.72, 0.56, 0.36], rings: [1.172, 2.333], aurora: [0.6, 0.6, 0.3, 1],
    atmo: { beta: [1.18, 1.02, 0.75], top: 1.044, h: 0.0089, gain: 0.22 }, view: { phase: 62, elev: 15, dist: 5.4 } },
  { id: 'uranus', name: 'Uranus', km: 25559, r: 2.8, a: 19.18916464, m: 1 / 22902.98, e: 0.04726, incl: 0.773, node: 74.017, peri: 170.954, L0: 313.238, period: 30688.5, day: -0.71833, tilt: 97.77,
    kind: 'gas', map: 'uranus', flow: 0.12, tint: [0.62, 0.66, 0.68], limb: [0.45, 0.62, 0.78], rings: [1.64, 2.02], faint: true, aurora: [0.35, 0.5, 0.9, 1],
    atmo: { beta: [0.92, 2.15, 2.67], top: 1.049, h: 0.0098, gain: 0.45 }, view: { phase: 55, elev: 8, dist: 4.4 } },
  { id: 'neptune', name: 'Neptune', km: 24764, r: 2.7, a: 30.06992276, m: 1 / 19412.24, e: 0.00859, incl: 1.77, node: 131.784, peri: 44.965, L0: 304.88, period: 60182, day: 0.6713, tilt: 28.32,
    kind: 'gas', map: 'neptune', flow: 0.5, tint: [1.15, 1.15, 1.1], limb: [0.45, 0.62, 0.85],
    atmo: { beta: [1.54, 3.07, 7.99], top: 1.036, h: 0.0072, gain: 0.6 }, view: { phase: 64, elev: 6, dist: 4.1 },
    spots: [{ name: 'Great Dark Spot', lat: -18, lon: 14, text: 'An Earth-sized storm that Voyager 2 saw in 1989. It has since vanished.' }] },
  { id: 'pluto', name: 'Pluto', dwarf: true, km: 1188.3, r: 0.8, a: 39.48211675, m: 1 / 1.36e8, e: 0.24883, incl: 17.14, node: 110.304, peri: 224.069, L0: 238.929, period: 90560, day: -6.387, tilt: 24,
    kind: 'dust', map: 'pluto', bump: 1.1, tint: [0.6, 0.585, 0.57], greet: true,
    atmo: { beta: [0.42, 0.7, 1.35], top: 1.16, h: 0.034, gain: 0.34 }, view: { phase: 56, elev: 8, dist: 4.4 },
    spots: [
      { name: 'Sputnik Planitia', lat: 18, lon: 1, text: 'The heart: a plain of nitrogen ice about 1,000 km across, slowly churning.' },
      { name: 'Belton Regio', lat: -5, lon: -50, text: 'A dark plain stained red-brown by tholins, a tar that sunlight makes from methane.' }] }
];
// The Moon is Earth's satellite, but it gets its own stop, right after Earth.
export const MOON = { id: 'moon', name: 'Moon', day: 27.32, hi: ['moon'], view: { phase: 58, elev: 7, dist: 4.2 },
  spots: [
    { name: 'Apollo 11', lat: 0.67, lon: 23.47, text: 'The Sea of Tranquility, where people first stood on another world on 20 July 1969.' },
    { name: 'Tycho', lat: -43.3, lon: -11.4, text: 'A crater 85 km wide. Its bright rays cross much of the near side.' },
    { name: 'Copernicus', lat: 9.6, lon: -20.1, text: 'A 93 km crater with terraced walls, easy to spot through binoculars.' },
    { name: 'Sea of Rains', lat: 33, lon: -16, text: 'Mare Imbrium: a huge impact basin that later filled with lava.' }] };

export const STOP = { last: PLANETS.length + 2, all: PLANETS.length + 3, hole: PLANETS.length + 4 };
export const J2000 = Date.UTC(2000, 0, 1, 12);
export const DAY_MS = 86400000;
export const daysNow = () => (Date.now() - J2000) / DAY_MS;

/** Orbital elements with the mean anomaly for a given day, ready for the gravity engine. */
export const currentElements = (b, days) => ({ ...b, M: b.M ?? (((b.L0 - b.peri + (360 * days) / b.period) % 360) * Math.PI) / 180 });
