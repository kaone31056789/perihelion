# Perihelion

An interactive 3D solar system in the browser.

**Live site: [perihelion.kaone.in](https://perihelion.kaone.in)**

![The whole solar system, seen from the start of the site](docs/screenshots/overview.webp)

| | |
|---|---|
| ![The Sun with a solar flare](docs/screenshots/sun.webp) | ![Earth with the Moon and Jupiter behind](docs/screenshots/earth.webp) |
| ![Saturn and its rings](docs/screenshots/saturn.webp) | ![The black hole bending light around itself](docs/screenshots/black-hole.webp) |

![A star falling into the black hole](docs/screenshots/star.webp)

## What you can do

- Scroll from the Sun out to Pluto, visit moons, and click anything to see it up close.
- Run the planets forwards or backwards in time under simulated gravity, including the correction from relativity.
- Switch the ray-traced lighting on or off, or compare the two side by side.
- Watch films: the two Voyagers, Hubble's journey and a solar storm hitting Earth's magnetic field.
- See comets by year, satellites around Earth, and Einstein's "blanket" picture of gravity.
- Fly to a black hole that bends light, feed it a star, and travel back through the Milky Way.

The site needs a browser with WebGL 2. Distances are squeezed and some sizes exaggerated so everything fits on screen. The ray tracing is done in the site's own shaders; it is not NVIDIA RTX or DLSS.

## Run it

Needs a current version of Node.js.

```bash
npm ci
npm run dev     # local development server
npm test        # physics tests
npm run build   # production build in dist/
```

Built with [three.js](https://threejs.org), [GSAP](https://gsap.com), [Lenis](https://lenis.dev) and [Vite](https://vite.dev).

Every push to `main` is built and published automatically by AWS Amplify.

## Credits

- Planet maps: [Solar System Scope](https://www.solarsystemscope.com/textures/), from NASA data, colour-adjusted, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Orbits: NASA JPL and CelesTrak.
- Moon maps: NASA/JPL-Caltech. Ground no spacecraft has seen is filled in.
- Pluto: NASA/JHUAPL/SwRI.
- Mercury's colours: NASA/JHUAPL/Carnegie Institution of Washington ([PIA19419](https://photojournal.jpl.nasa.gov/catalog/PIA19419)). They are stretched to show different rocks; by eye Mercury is grey.
- Titan: NASA/JPL/University of Arizona ([PIA20016](https://photojournal.jpl.nasa.gov/catalog/PIA20016), [PIA21923](https://photojournal.jpl.nasa.gov/catalog/PIA21923)), in infrared, joined and recoloured.
- Sky: ESO/S. Brunier, with nebulae photographed by ESA/Hubble and enlarged.
- Voyager paths and photos: NASA/JPL.
- The Milky Way seen from outside is an artist's impression, as are Ceres and the smallest moons.

Made by Parikshit.
