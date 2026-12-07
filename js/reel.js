/* ==========================================================================
   Umbral · reel.js
   Horseshoe-arch geometry + the cinematic photo reel (scene III).
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- arco de herradura ----------
     A circle of radius R centred at (cx, cy) that continues ~21° below the
     springing line, then two straight jambs of length L. */
  const PHI = 0.36;
  const Arch = {
    path(cx, cy, R, L) {
      const dx = R * Math.cos(PHI), yI = cy + R * Math.sin(PHI), yB = yI + L;
      const f = n => n.toFixed(2);
      return `M${f(cx - dx)},${f(yB)}L${f(cx - dx)},${f(yI)}A${f(R)},${f(R)} 0 1 1 ${f(cx + dx)},${f(yI)}L${f(cx + dx)},${f(yB)}Z`;
    },
    /* arch filling a W×H box whose top-left is (x, y); W is the circle's diameter */
    box(x, y, W, H) {
      const R = W / 2;
      return Arch.path(x + R, y + R, R, Math.max(0, H - R - R * Math.sin(PHI)));
    },
    /* k: 0 → nothing, 1 → covers the whole w×h viewport */
    reveal(w, h, k) {
      const cover = Math.hypot(w / 2, h / 2) * 1.16;
      const R = Math.max(0.01, cover * k);
      return Arch.path(w / 2, h / 2 - 0.176 * R, R, R);
    },
    clip(el, d) { el.style.clipPath = `path("${d}")`; el.style.webkitClipPath = `path("${d}")`; },
  };
  window.UmbralArch = Arch;

  /* ---------- the reel ---------- */

  // pos: desktop object-position, posM: phone object-position (portrait crop)
  const CHAPTERS = [
    { name: 'La casa', season: 'Year-round', line: 'Your home in Andalusia, with a private host', photos: [
      { src: 'estate1', w: 640, h: 480, fig: 'a palacio and its gardens', pos: '50% 50%', posM: '42% 50%' },
      { src: 'estate2', w: 665, h: 443, fig: 'a cortijo above the sierra', pos: '50% 60%', posM: '45% 50%' },
      { src: 'estate3', w: 225, h: 225, fig: 'a patio seen from the tower', pos: '50% 50%', posM: '50% 50%' },
      { src: 'estate4', w: 640, h: 640, fig: 'a villa above the sea', pos: '50% 50%', posM: '44% 50%' },
      { src: 'estate5', w: 528, h: 309, fig: 'the garden of a hacienda', pos: '50% 50%', posM: '50% 50%' },
      { src: 'estate6', w: 400, h: 300, fig: 'a farmhouse in the olive hills', pos: '50% 50%', posM: '36% 50%' },
    ] },
    { name: 'Semana Santa', season: 'March / April', line: 'A private balcony over the processions', photos: [
      { src: 'semana-santa-balcony', w: 375, h: 818, fig: 'a paso in a narrow street', pos: '50% 50%', posM: '50% 50%' },
      { src: 'semana-santa-balcony2', w: 328, h: 434, fig: 'under the balconies, at night', pos: '50% 60%', posM: '42% 50%' },
      { src: 'semana-santa-balcony3', w: 548, h: 364, fig: 'from the balcony, over the nazarenos', pos: '50% 50%', posM: '55% 50%' },
    ] },
    { name: 'La Feria', season: 'April / May', line: 'A family caseta, by invitation', photos: [
      { src: 'feriadesevilla', w: 2016, h: 1512, fig: 'riders on the Real, Feria de Abril', pos: '50% 45%', posM: '56% 50%' },
      { src: 'casetas-sevilla', w: 1024, h: 536, fig: 'the streets of casetas', pos: '50% 50%', posM: '40% 50%' },
      { src: 'casetas-privadas-feriadesevilla', w: 1024, h: 683, fig: 'lunch inside a family caseta', pos: '50% 50%', posM: '48% 50%' },
    ] },
    { name: 'El caballo', season: 'May', line: 'Carriages at the Real Maestranza, doma vaquera on the estate', photos: [
      { src: 'horses', w: 1000, h: 666, fig: 'a vaquero working cattle on horseback', pos: '50% 60%', posM: '40% 50%' },
      { src: 'horse-show', w: 616, h: 480, fig: 'a courbette in the arena', pos: '50% 40%', posM: '55% 50%' },
      { src: 'doma-vaquera', w: 1376, h: 768, fig: 'doma vaquera on the estate', pos: '50% 50%', posM: '52% 50%' },
    ] },
    { name: 'La plaza', season: 'Spring / Autumn', line: 'A box at the Maestranza, a tentadero at a family ganadería', photos: [
      { src: 'bullring', w: 1264, h: 848, fig: 'a box at the Real Maestranza', pos: '50% 40%', posM: '62% 50%' },
    ] },
    { name: 'El campo', season: 'October to February', line: 'The olive harvest at a family hacienda', photos: [
      { src: 'private-olive-harvest-experience', w: 1365, h: 2048, fig: 'the first olives of the season', pos: '50% 38%', posM: '50% 40%' },
    ] },
    { name: 'El río', season: 'Year-round', line: 'A private dusk cruise on the Guadalquivir', photos: [
      { src: 'guadalquivir-boat-ride', w: 1376, h: 768, fig: 'the Torre del Oro from the water', pos: '50% 50%', posM: '63% 50%' },
    ] },
    { name: 'La noche', season: 'Year-round, after ten', line: 'Dinner in a palace patio', photos: [
      { src: 'fancy-dinner', w: 1376, h: 768, fig: 'dinner in a palace patio', pos: '50% 55%', posM: '47% 50%' },
    ] },
  ];

  const FULL_BLEED_MIN = 1200;       // narrower photos are framed in an arch
  const MAX_UPSCALE = 1.5;           // framed photos never enlarged beyond this
  // Ken Burns drift per photo: [xPercent, yPercent, transform-origin]
  const KB = [
    [-2, -1.2, '30% 40%'], [2, -1.5, '70% 35%'], [-1.6, 1.4, '40% 70%'],
    [1.8, 1.2, '65% 65%'], [0, -2, '50% 30%'], [-2.2, 0.4, '20% 50%'], [1.4, -0.6, '80% 50%'],
  ];

  const pad = n => String(n).padStart(2, '0');

  function initReel(section, { reduced, onFinish }) {
    const stage = section.querySelector('.reel__stage');
    const holder = section.querySelector('.reel__slides');
    const bar = section.querySelector('.reel__bar');
    const elSeason = section.querySelector('.reel__season');
    const elChapter = section.querySelector('.reel__chapter');
    const elLine = section.querySelector('.reel__line');
    const elFig = section.querySelector('.reel__fig');
    const elNow = section.querySelector('.reel__now');
    const elTotal = section.querySelector('.reel__total');
    const elHint = section.querySelector('.reel__hint');
    const skipBtn = section.querySelector('.reel__skip');

    const HOLD = reduced ? 6 : 4;
    const XF = reduced ? 1 : 1.2;
    const ARCH_XF = 1.6;

    /* flatten */
    const items = [];
    CHAPTERS.forEach((ch, ci) => ch.photos.forEach((ph, pi) => items.push(Object.assign({}, ph, { ci, first: pi === 0, n: items.length }))));
    elTotal.textContent = pad(items.length);

    /* progress segments */
    const segs = items.map(it => {
      const s = document.createElement('span');
      s.className = 'seg' + (it.first ? ' is-chapter' : '');
      s.appendChild(document.createElement('i'));
      bar.appendChild(s);
      return s.firstChild;
    });

    /* info text with masks */
    const wrap = el => { el.innerHTML = '<span class="line"><span class="line__inner"></span></span>'; return el.querySelector('.line__inner'); };
    const tSeason = wrap(elSeason), tChapter = wrap(elChapter), tLine = wrap(elLine), tNow = wrap(elNow);

    const slides = [];
    let index = -1;
    let active = false;       // in view
    let hover = false;        // pointer resting over stage
    let started = false;
    let finished = false;
    let segTween = null, kbTween = null, xfTl = null;

    const vw = () => stage.clientWidth;
    const vh = () => stage.clientHeight;
    const mobile = () => vw() < 761;

    function isBleed(it, img) {
      const w = img && img.naturalWidth ? img.naturalWidth : it.w;
      return w >= FULL_BLEED_MIN;
    }

    function frameBox(it, img) {
      const nw = (img && img.naturalWidth) || it.w, nh = (img && img.naturalHeight) || it.h;
      const W0 = vw(), H0 = vh(), m = mobile();
      const aspect = Math.min(1, Math.max(0.62, nw / nh));
      let H = m ? H0 * 0.5 : H0 * 0.64;
      let W = H * aspect;
      if (W > W0 * (m ? 0.8 : 0.5)) { W = W0 * (m ? 0.8 : 0.5); H = W / aspect; }
      const need = Math.max(W / nw, H / nh) * (reduced ? 1 : 1.06);
      if (need > MAX_UPSCALE) { const f = MAX_UPSCALE / need; W *= f; H *= f; }
      const cx = m ? W0 * 0.5 : W0 * 0.665, cy = m ? H0 * 0.42 : H0 * 0.47;
      return { x: cx - W / 2, y: cy - H / 2, W, H };
    }

    function layoutSlide(s) {
      const { it, img } = s;
      const bleed = isBleed(it, img);
      s.el.className = 'slide ' + (bleed ? 'slide--bleed' : 'slide--framed') + (s.el.classList.contains('is-on') ? ' is-on' : '');
      img.style.objectPosition = mobile() ? it.posM : it.pos;
      if (bleed) {
        s.arch.removeAttribute('style');
        s.rule.style.display = 'none';
        return;
      }
      const b = frameBox(it, img);
      Object.assign(s.arch.style, { left: b.x + 'px', top: b.y + 'px', width: b.W + 'px', height: b.H + 'px' });
      Arch.clip(s.arch, Arch.box(0, 0, b.W, b.H));
      const o = 12;
      Object.assign(s.rule.style, { display: 'block', left: b.x - o + 'px', top: b.y - o + 'px', width: b.W + 2 * o + 'px', height: b.H + 2 * o + 'px' });
      s.rule.firstChild.setAttribute('d', Arch.box(0.5, 0.5, b.W + 2 * o - 1, b.H + 2 * o - 0.5));
    }

    function ensure(i) {
      if (i < 0 || i >= items.length) return null;
      if (slides[i]) return slides[i];
      const it = items[i];
      const el = document.createElement('div');
      el.className = 'slide';
      const arch = document.createElement('div');
      arch.className = 'slide__arch';
      const img = new Image();
      img.className = 'slide__img photo';
      img.decoding = 'async';
      img.alt = `${CHAPTERS[it.ci].name}: ${it.fig}`;
      img.draggable = false;
      img.src = `img/webp/${it.src}.webp`;
      arch.appendChild(img);
      const rule = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      rule.setAttribute('class', 'slide__rule');
      rule.setAttribute('aria-hidden', 'true');
      rule.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      el.append(arch, rule);
      holder.appendChild(el);
      const kb = KB[i % KB.length];
      img.style.transformOrigin = kb[2];
      const s = { it, el, arch, img, rule, kb };
      slides[i] = s;
      layoutSlide(s);
      img.addEventListener('load', () => layoutSlide(s), { once: true });
      return s;
    }

    function ready(s) {
      if (s.img.complete && s.img.naturalWidth) return Promise.resolve();
      return Promise.race([
        (s.img.decode ? s.img.decode() : Promise.resolve()).catch(() => {}),
        new Promise(r => setTimeout(r, 1500)),
      ]);
    }

    function setInfo(it, animate) {
      const ch = CHAPTERS[it.ci];
      const chapterChanged = tChapter.textContent !== ch.name;
      elFig.textContent = it.fig.charAt(0).toUpperCase() + it.fig.slice(1);
      const swap = (els, apply) => {
        if (!animate || reduced) { apply(); return; }
        gsap.to(els, {
          yPercent: -110, duration: .45, ease: 'power3.in', stagger: .04, overwrite: true,
          onComplete() { apply(); gsap.fromTo(els, { yPercent: 110 }, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: .08 }); },
        });
      };
      swap([tNow], () => { tNow.textContent = pad(it.n + 1); });
      if (chapterChanged) {
        swap([tSeason, tChapter, tLine], () => {
          tSeason.textContent = ch.season; tChapter.textContent = ch.name; tLine.textContent = ch.line;
        });
      }
    }

    function paintSegments(i) {
      segs.forEach((s, k) => { if (k !== i) gsap.set(s, { scaleX: k < i ? 1 : 0 }); });
    }

    function startClock(i) {
      if (segTween) segTween.kill();
      segTween = gsap.fromTo(segs[i], { scaleX: 0 }, {
        scaleX: 1, duration: HOLD, ease: 'none',
        onComplete() {
          if (i < items.length - 1) go(i + 1, 1);
          else finish();
        },
      });
    }

    function startKenBurns(s) {
      if (kbTween) kbTween.kill();
      if (reduced) return;
      const framed = !isBleed(s.it, s.img);
      const amt = framed ? 0.5 : 1;
      kbTween = gsap.fromTo(s.img, { scale: 1, xPercent: 0, yPercent: 0 }, {
        scale: framed ? 1.06 : 1.12, xPercent: s.kb[0] * amt, yPercent: s.kb[1] * amt,
        duration: HOLD + ARCH_XF + 1.5, ease: 'none',
      });
    }

    function cleanup(keep) {
      slides.forEach((s, k) => {
        if (!s || k === keep) return;
        s.el.classList.remove('is-on');
        gsap.set(s.el, { opacity: 1, zIndex: 0, clearProps: 'clipPath,webkitClipPath' });
      });
    }

    /* show slide i; dir 1 = forward, -1 = back; opts.instant for first paint */
    function go(i, dir, opts = {}) {
      i = Math.max(0, Math.min(items.length - 1, i));
      if (i === index && !opts.force) return;
      const prev = index;
      index = i;
      if (xfTl) { xfTl.progress(1); xfTl = null; }

      const s = ensure(i);
      ensure(i + 1); ensure(i + 2);
      const chapterChange = prev >= 0 && items[prev].ci !== items[i].ci;
      const useArch = !reduced && !opts.instant && dir > 0 && chapterChange;

      setInfo(items[i], !opts.instant);
      paintSegments(i);
      section.classList.toggle('is-done', false);

      ready(s).then(() => {
        if (index !== i) return;              // superseded by a faster click
        layoutSlide(s);
        s.el.classList.add('is-on');
        gsap.set(s.el, { zIndex: 2, opacity: 1, clearProps: 'clipPath,webkitClipPath' });
        slides.forEach((o, k) => { if (o && k !== i && o.el.classList.contains('is-on')) gsap.set(o.el, { zIndex: 1 }); });
        startKenBurns(s);

        if (opts.instant || prev < 0) {
          cleanup(i);
        } else if (useArch) {
          const st = { k: 0 };
          xfTl = gsap.timeline({ onComplete: () => { cleanup(i); gsap.set(s.el, { clearProps: 'clipPath,webkitClipPath' }); xfTl = null; } })
            .to(st, {
              k: 1, duration: ARCH_XF, ease: 'power3.inOut',
              onUpdate: () => Arch.clip(s.el, Arch.reveal(vw(), vh(), st.k)),
            });
          Arch.clip(s.el, Arch.reveal(vw(), vh(), 0));
        } else {
          xfTl = gsap.timeline({ onComplete: () => { cleanup(i); xfTl = null; } })
            .fromTo(s.el, { opacity: 0 }, { opacity: 1, duration: dir > 0 ? XF : 0.7, ease: 'power2.inOut' });
        }

        if (started && !finished) startClock(i);
        else if (finished) gsap.set(segs[i], { scaleX: 1 });
        sync();
      });
    }

    function finish() {
      finished = true;
      section.classList.add('is-done');
      flashHint(mobile() ? 'End of the reel. Scroll on.' : 'End of the reel. Space or → to continue.', 6);
      sync();
      if (onFinish) onFinish();
    }

    function flashHint(text, hold = 2.4) {
      elHint.textContent = text;
      gsap.killTweensOf(elHint);
      gsap.timeline()
        .to(elHint, { opacity: 1, duration: .5, ease: 'power2.out' })
        .to(elHint, { opacity: 0, duration: .8, ease: 'power2.in' }, `+=${hold}`);
    }

    function sync() {
      const run = active && !hover;
      [segTween, kbTween, xfTl].forEach(t => { if (t) (run ? t.resume() : t.pause()); });
      section.classList.toggle('is-paused', active && hover && !finished);
    }

    /* ---------- controls ---------- */

    function next() {
      if (index >= items.length - 1) { if (!finished) { if (segTween) segTween.kill(); finish(); } return false; }
      finished = false;
      go(index + 1, 1);
      return true;
    }
    function prev() {
      if (index <= 0) return false;
      finished = false;
      go(index - 1, -1);
      return true;
    }
    function skip() {
      if (segTween) segTween.kill();
      finished = true;
      segs.forEach(s => gsap.set(s, { scaleX: 1 }));
      section.classList.add('is-done');
      sync();
    }

    stage.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      hover = false;
      next();
    });
    skipBtn.addEventListener('click', e => {
      e.stopPropagation();
      skipBtn.blur();
      skip();
      if (onFinish) onFinish(true);
    });

    // hover pauses only after a real pointer movement over the stage
    // (a parked mouse should not freeze the reel during a presentation)
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      stage.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || (!e.movementX && !e.movementY)) return;
        if (e.target.closest('button')) { if (hover) { hover = false; sync(); } return; }
        if (!hover) { hover = true; sync(); }
      });
      stage.addEventListener('pointerleave', () => { if (hover) { hover = false; sync(); } });
    }

    let rz;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => slides.forEach(s => s && layoutSlide(s)), 120);
    });

    /* first frame, paused, so the reel is never an empty black box */
    go(0, 1, { instant: true });

    return {
      setActive(on, fromAbove) {
        if (on === active) return;
        active = on;
        if (on) {
          hover = false;
          if (!started || (fromAbove && finished)) {
            started = true;
            finished = false;
            go(0, 1, { instant: true, force: true });
          }
        }
        sync();
      },
      next() { hover = false; const moved = next(); sync(); return moved; },
      prev() { hover = false; const moved = prev(); sync(); return moved; },
      skip,
      hint: flashHint,
      get done() { return finished; },
      get index() { return index; },
      go: i => go(i, 1, { force: true }),
      items,
    };
  }

  window.UmbralReel = { initReel, CHAPTERS };
})();
