// Star Border, Spotlight Card and Click Spark from React Bits (https://reactbits.dev, by David Haz, MIT + Commons Clause),
// rewritten without React for this site. The matching styles are under "React Bits" in style.css.

/** A light that follows the pointer across a surface and picks out its edge as you come near. */
export function spotlight(elements) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const list = elements.map(e => { e.classList.add('spotlit'); return { e, x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0 }; });
  let raf = 0;
  const tick = () => {
    let busy = false;
    for (const s of list) {
      s.x += (s.tx - s.x) * 0.22; s.y += (s.ty - s.y) * 0.22; s.a += (s.ta - s.a) * 0.14;
      if (Math.abs(s.ta - s.a) > 0.003 || Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.3) busy = true;
      s.e.style.setProperty('--lx', `${s.x.toFixed(1)}px`); s.e.style.setProperty('--ly', `${s.y.toFixed(1)}px`); s.e.style.setProperty('--la', s.a.toFixed(3));
    }
    raf = busy ? requestAnimationFrame(tick) : 0;
  };
  addEventListener('pointermove', e => {
    for (const s of list) {
      const r = s.e.getBoundingClientRect(); if (!r.width) continue;
      const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), near = Math.max(0, 1 - Math.hypot(dx, dy) / 90);
      if (s.a < 0.01) { s.x = e.clientX - r.left; s.y = e.clientY - r.top; }
      s.tx = e.clientX - r.left; s.ty = e.clientY - r.top; s.ta = near;
    }
    if (!raf && list.some(s => s.ta || s.a > 0.003)) raf = requestAnimationFrame(tick);
  }, { passive: true });
}

/** A light that laps the edge of a button. */
export function starBorder(buttons) { for (const b of buttons) { b.classList.add('star'); const s = document.createElement('span'); s.className = 'star-light'; s.ariaHidden = 'true'; b.append(s); } }

/** A small burst of sparks wherever something in space is clicked. */
export function clickSpark(colour) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.id = 'sparks'; canvas.ariaHidden = 'true'; document.body.append(canvas);
  let bursts = [], raf = 0;
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); canvas.width = innerWidth * d; canvas.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  const draw = now => {
    ctx.clearRect(0, 0, innerWidth, innerHeight); bursts = bursts.filter(b => now - b.at < 520); ctx.strokeStyle = colour; ctx.lineCap = 'round';
    for (const b of bursts) {
      const t = (now - b.at) / 520, e = 1 - (1 - t) ** 3; ctx.lineWidth = 2 * (1 - t); ctx.globalAlpha = 1 - t * t;
      for (let k = 0; k < 10; k++) { const a = b.turn + (k / 10) * Math.PI * 2, r = 9 + e * 30, l = 13 * (1 - e); ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); ctx.lineTo(b.x + Math.cos(a) * (r + l), b.y + Math.sin(a) * (r + l)); ctx.stroke(); }
    }
    raf = bursts.length ? requestAnimationFrame(draw) : 0;
  };
  return (x, y) => { bursts.push({ x, y, at: performance.now(), turn: Math.random() }); if (!raf) raf = requestAnimationFrame(draw); };
}
