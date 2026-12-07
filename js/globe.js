/* ==========================================================================
   Umbral · globe.js
   A hand-drawn globe: D3 orthographic projection on canvas, world-atlas land,
   no labels, no texture. Drives scene I (flight) and scene V (return).
   ========================================================================== */
(function () {
  'use strict';

  const NYC = [-74.00, 40.71];
  const SVQ = [-5.98, 37.39];
  const EARTH_KM = 6371;
  const FLIGHT_MIN = 8 * 60 + 10;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const map = (v, a, b) => clamp((v - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    inOut: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: t => 1 - Math.pow(1 - t, 3),
    sine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  };
  const lerpAngle = (a, b, t) => {
    const d = ((((b - a) % 360) + 540) % 360) - 180;
    return a + d * t;
  };

  /* ---------- land data (vendored world-atlas) ---------- */

  const land = { low: null, high: null };
  let landPromise = null;
  function loadLand() {
    if (!landPromise) {
      landPromise = fetch('data/land-110m.json')
        .then(r => r.json())
        .then(t => { land.low = topojson.feature(t, t.objects.land); })
        .then(() => fetch('data/land-50m.json'))
        .then(r => r.json())
        .then(t => { land.high = topojson.feature(t, t.objects.land); })
        .catch(err => console.warn('[umbral] land data', err));
    }
    return landPromise;
  }

  /* ---------- renderer ---------- */

  class Globe {
    constructor(canvas, palette) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.p = Object.assign({
        sphere: '#1E1915',
        land: '#F2ECE1',
        grat: 'rgba(185,138,69,.16)',
        outline: 'rgba(185,138,69,.55)',
        arc: '#B98A45',
        arcWidth: 1.5,
        dash: [4, 6],
        dot: '#B98A45',
      }, palette);
      this.proj = d3.geoOrthographic().clipAngle(90).precision(0.35);
      this.path = d3.geoPath(this.proj, this.ctx);
      this.grat = d3.geoGraticule10();
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(1, r.width);
      this.h = Math.max(1, r.height);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
    }

    /* s: { rotate, scale, cx, cy, landAlpha, arc: {from, to, t}, dots: [lonlat] } */
    draw(s) {
      const { ctx, path, proj, p, w, h } = this;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      proj.rotate(s.rotate).scale(s.scale).translate([s.cx, s.cy]);
      proj.clipExtent(s.scale > Math.max(w, h) ? [[-4, -4], [w + 4, h + 4]] : null);

      ctx.beginPath(); path({ type: 'Sphere' });
      ctx.fillStyle = p.sphere; ctx.fill();

      if (s.scale < Math.max(w, h) * 6) {
        ctx.beginPath(); path(this.grat);
        ctx.strokeStyle = p.grat; ctx.lineWidth = .6; ctx.stroke();
      }

      const geo = (s.scale > Math.min(w, h) * 1.6 && land.high) ? land.high : land.low;
      if (geo) {
        ctx.beginPath(); path(geo);
        ctx.globalAlpha = s.landAlpha == null ? 1 : s.landAlpha;
        ctx.fillStyle = p.land; ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.beginPath(); path({ type: 'Sphere' });
      ctx.strokeStyle = p.outline; ctx.lineWidth = 1; ctx.stroke();

      if (s.arc && s.arc.t > 0) {
        const end = d3.geoInterpolate(s.arc.from, s.arc.to)(s.arc.t);
        ctx.beginPath(); path({ type: 'LineString', coordinates: [s.arc.from, end] });
        ctx.setLineDash(p.dash);
        ctx.strokeStyle = p.arc; ctx.lineWidth = p.arcWidth; ctx.stroke();
        ctx.setLineDash([]);
      }

      (s.dots || []).forEach(pt => {
        const xy = this.point(pt);
        if (!xy) return;
        ctx.beginPath(); ctx.arc(xy[0], xy[1], 3.2, 0, Math.PI * 2);
        ctx.fillStyle = p.dot; ctx.fill();
        ctx.beginPath(); ctx.arc(xy[0], xy[1], 8, 0, Math.PI * 2);
        ctx.strokeStyle = p.dot; ctx.globalAlpha = .45; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
      });
    }

    /* screen position of a lon/lat, or null when it is on the far side */
    point(lonlat) {
      const r = this.proj.rotate();
      if (d3.geoDistance(lonlat, [-r[0], -r[1]]) > Math.PI / 2 - 0.01) return null;
      return this.proj(lonlat);
    }
  }

  /* ---------- scene I: spin, flight, zoom ---------- */

  function initIntro(section, { reduced }) {
    const stage = section.querySelector('.intro__stage');
    const canvas = section.querySelector('.intro__globe');
    const jet = section.querySelector('.intro__jet');
    const flood = section.querySelector('.intro__flood');
    const shade = section.querySelector('.intro__shade');
    const cue = section.querySelector('.scroll-cue');
    const chips = section.querySelectorAll('.chip');
    const readouts = section.querySelectorAll('.readout');
    const r = {
      pos: section.querySelector('[data-r="pos"]'),
      dist: section.querySelector('[data-r="dist"]'),
      time: section.querySelector('[data-r="time"]'),
      total: section.querySelector('[data-r="total"]'),
    };

    const globe = new Globe(canvas);
    const route = d3.geoInterpolate(NYC, SVQ);
    const totalKm = d3.geoDistance(NYC, SVQ) * EARTH_KM;
    r.total.textContent = Math.round(totalKm).toLocaleString('en-US');
    const mid = route(0.5);
    const ROT_ROUTE = [-mid[0], -mid[1] * 0.8, 0];
    const ROT_SVQ = [-SVQ[0], -SVQ[1], 0];

    let p = 0;
    let idle = 40;                 // spin longitude while at rest
    let dirty = true;
    let visible = true;
    let copyOut = 0;
    let domP = 0;

    const fmtLat = v => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? 'N' : 'S'}`;
    const fmtLon = v => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? 'E' : 'W'}`;

    function layout() {
      const w = globe.w, h = globe.h, mobile = w < 761;
      return {
        s0: mobile ? Math.min(w * 0.46, h * 0.3) : Math.min(w, h) * 0.4,
        cx0: mobile ? w * 0.5 : w * 0.72,
        cy0: mobile ? h * 0.33 : h * 0.44,
        cx1: w * 0.5,
        cy1: mobile ? h * 0.42 : h * 0.5,
        mobile,
      };
    }

    function render() {
      const L = layout();
      const a = ease.inOut(map(p, 0, 0.15));          // rotate to the Atlantic
      const b = ease.sine(map(p, 0.15, 0.65));        // flight
      const c = map(p, 0.67, 1);                       // zoom to Seville
      const ce = ease.inOut(map(p, 0.66, 0.84));       // turn first...
      const cs = map(p, 0.7, 1);                       // ...then fall in

      let rot = [
        lerpAngle(idle, ROT_ROUTE[0], a),
        lerp(-22, ROT_ROUTE[1], a),
        0,
      ];
      if (c > 0) rot = [lerp(rot[0], ROT_SVQ[0], ce), lerp(rot[1], ROT_SVQ[1], ce), 0];

      const s1 = L.s0 * (L.mobile ? 1.2 : 1.1);
      let scale = lerp(L.s0, s1, a);
      if (cs > 0) scale = s1 * Math.pow(260, Math.pow(cs, 1.5));
      const cx = lerp(L.cx0, L.cx1, a), cy = lerp(L.cy0, L.cy1, a);

      globe.draw({
        rotate: rot, scale, cx, cy,
        landAlpha: lerp(.9, 1, c),
        arc: { from: NYC, to: SVQ, t: b },
        dots: c < .35 ? [NYC, SVQ] : [],
      });

      /* jet rides the arc, nose along the tangent */
      const jetOpacity = b > 0 ? (1 - map(p, 0.66, 0.74)) * map(p, 0.15, 0.17) : 0;
      if (jetOpacity > 0) {
        const here = globe.point(route(b)), ahead = globe.point(route(Math.min(1, b + 0.01))), behind = globe.point(route(Math.max(0, b - 0.01)));
        if (here) {
          const from = b > 0.99 ? behind : here, to = b > 0.99 ? here : ahead;
          const ang = from && to ? Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI : 0;
          jet.style.transform = `translate(${here[0]}px, ${here[1]}px) rotate(${ang}deg)`;
        }
      }
      jet.style.opacity = jetOpacity;

      if (p === domP) return;            // idle spin: only the canvas changes
      domP = p;

      /* readouts */
      const ro = map(p, 0.07, 0.15) * (1 - map(p, 0.72, 0.8));
      readouts.forEach(el => { el.style.opacity = ro; });
      const pos = route(b);
      r.pos.textContent = `${fmtLat(pos[1])} ${fmtLon(pos[0])}`;
      r.dist.textContent = Math.round(totalKm * b).toLocaleString('en-US');
      const mins = Math.round(FLIGHT_MIN * b);
      r.time.textContent = `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;

      /* hero copy leaves line by line through its mask */
      const copyLines = section.querySelectorAll('.intro__copy .line__inner');   // re-queried: lines are rebuilt on resize
      const out = map(p, 0, 0.09);
      if (!reduced && copyLines.length && (out > 0 || copyOut > 0)) {
        copyOut = out;
        copyLines.forEach((el, i) => {
          const t = ease.inOut(clamp(out * 1.5 - i * 0.12));
          el.style.transform = t > 0 ? `translateY(${-150 * t}%)` : '';
        });
      }
      cue.style.opacity = 1 - map(p, 0, 0.04);
      chips.forEach(el => { el.style.opacity = 1 - map(p, 0.8, 0.9); });
      flood.style.opacity = ease.inOut(map(p, 0.86, 1));
      shade.style.opacity = 1 - map(p, 0.02, 0.12);
    }

    function renderReduced() {
      const L = layout();
      globe.draw({
        rotate: ROT_ROUTE, scale: L.s0 * 1.05, cx: L.cx0, cy: L.cy0,
        landAlpha: .9, arc: { from: NYC, to: SVQ, t: 1 }, dots: [NYC, SVQ],
      });
      const here = globe.point(route(0.62)), ahead = globe.point(route(0.63));
      if (here && ahead) {
        const ang = Math.atan2(ahead[1] - here[1], ahead[0] - here[0]) * 180 / Math.PI;
        jet.style.transform = `translate(${here[0]}px, ${here[1]}px) rotate(${ang}deg)`;
        jet.style.opacity = 1;
      }
      r.pos.textContent = `${fmtLat(SVQ[1])} ${fmtLon(SVQ[0])}`;
      r.dist.textContent = Math.round(totalKm).toLocaleString('en-US');
      r.time.textContent = '8h 10m';
      readouts.forEach(el => { el.style.opacity = 1; });
      cue.style.display = 'none';
    }

    function tick(time, dt) {
      if (!visible) return;
      if (!reduced && p <= 0.0005) { idle -= dt * 0.005; dirty = true; }
      if (dirty) { dirty = false; reduced ? renderReduced() : render(); }
    }

    if (!reduced) gsap.ticker.add(tick);
    loadLand().then(() => { dirty = true; if (reduced) renderReduced(); });
    // land-110m arrives first; redraw as soon as it does
    const poll = setInterval(() => { if (land.low) { clearInterval(poll); dirty = true; if (reduced) renderReduced(); } }, 60);

    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) dirty = true; }).observe(stage);

    return {
      setProgress(v) { if (v !== p) { p = v; dirty = true; } },
      resize() { globe.resize(); dirty = true; if (reduced) renderReduced(); },
      readouts,
    };
  }

  /* ---------- scene V: the return flight ---------- */

  function initReturn(section, { reduced }) {
    const canvas = section.querySelector('.return__globe');
    const jet = section.querySelector('.return__jet');
    const trail = section.querySelector('.return__trail line');
    const globe = new Globe(canvas, {
      sphere: '#E8DFD0',
      land: '#15110E',
      grat: 'rgba(21,17,14,.12)',
      outline: 'rgba(21,17,14,.45)',
      arc: '#5E1B20',
      dot: '#5E1B20',
      arcWidth: 1.4,
      dash: [3, 5],
    });
    const mid = d3.geoInterpolate(SVQ, NYC)(0.5);
    let p = reduced ? 0.6 : 0;
    let dirty = true;

    function render() {
      const w = globe.w;
      const spin = lerp(18, -6, p);
      globe.draw({
        rotate: [-mid[0] + spin, -mid[1] * 0.75, 0],
        scale: w * 0.47, cx: w / 2, cy: w / 2,
        landAlpha: .88,
        arc: { from: SVQ, to: NYC, t: reduced ? 1 : ease.sine(map(p, 0.2, 0.85)) },
        dots: [SVQ, NYC],
      });

      const sw = section.clientWidth, sh = section.querySelector('.return__stage').clientHeight;
      const mobile = sw < 761;
      const t = reduced ? 0.55 : ease.inOut(map(p, 0.02, 0.8));
      const x0 = sw + 90, x1 = -140;
      const y0 = sh * (mobile ? 0.66 : 0.2), y1 = sh * (mobile ? 0.52 : 0.38);
      const x = lerp(x0, x1, t), y = lerp(y0, y1, t);
      const ang = 180 + Math.atan2(y0 - y1, x0 - x1) * 180 / Math.PI;
      jet.style.transform = `translate(${x}px, ${y}px) rotate(${ang}deg) scale(${mobile ? 0.62 : 1})`;
      trail.setAttribute('x1', x0); trail.setAttribute('y1', y0);
      trail.setAttribute('x2', x + Math.cos(ang * Math.PI / 180) * -46);
      trail.setAttribute('y2', y + Math.sin(ang * Math.PI / 180) * -46);
    }

    gsap.ticker.add(() => { if (dirty) { dirty = false; render(); } });
    loadLand().then(() => { dirty = true; });
    const poll = setInterval(() => { if (land.low) { clearInterval(poll); dirty = true; } }, 80);

    return {
      setProgress(v) { if (!reduced && v !== p) { p = v; dirty = true; } },
      resize() { globe.resize(); dirty = true; },
    };
  }

  window.UmbralGlobe = { initIntro, initReturn, loadLand };
})();
