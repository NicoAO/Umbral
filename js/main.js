/* ==========================================================================
   Umbral · main.js
   Smooth scroll, scroll-driven scenes, line reveals, presentation
   mode and the inquiry form.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- settings you may want to change ---------- */

  // Inquiries open the visitor's mail app addressed to this inbox...
  const CONTACT_EMAIL = 'introductions@umbral.example';
  // ...unless a Formspree endpoint is set, e.g. 'https://formspree.io/f/abcdwxyz'
  const FORMSPREE_ENDPOINT = '';
  // Drop a file at video/hero.mp4 and set this to 'video/hero.mp4' to replace
  // the arrival photo with a looping, muted video.
  const HERO_VIDEO = null;

  /* ---------- setup ---------- */

  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPhone = () => window.innerWidth < 761;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lineEase = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

  let lenis = null;
  if (!reduced) {
    lenis = new Lenis({ duration: 1.3, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrollY = () => (lenis ? lenis.scroll : window.scrollY);

  /* ==========================================================================
     Line splitting + masked reveals
     ========================================================================== */

  // Splits [data-lines] into masked lines. Inline <em> survives: each word is
  // wrapped in a clone of its parent inline element.
  function split(el) {
    if (!el._html) el._html = el.innerHTML;
    el.innerHTML = el._html;
    // words: [{ nodes: [token, ...] }]; a "word" may be several tokens glued
    // together without a space (e.g. <em>anfitrión</em> + ",")
    const words = [];
    let open = false;           // previous token ended without whitespace
    const walk = (node, wrapper) => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const text = n.textContent;
          const parts = text.split(/\s+/);
          parts.forEach((w, i) => {
            if (!w) return;
            const tok = wrapper ? wrapper.cloneNode(false) : document.createElement('span');
            tok.textContent = w;
            if (i === 0 && open && words.length) words[words.length - 1].nodes.push(tok);
            else words.push({ nodes: [tok] });
          });
          if (text.length) open = !/\s$/.test(text);
        } else if (n.nodeType === 1) {
          walk(n, n.cloneNode(false));
        }
      });
    };
    walk(el, null);
    el.innerHTML = '';
    words.forEach((w, i) => { w.nodes.forEach(t => el.appendChild(t)); if (i < words.length - 1) el.appendChild(document.createTextNode(' ')); });

    // group into lines: a word starts a new line when its middle sits below
    // the bottom of the current line (robust to mixed font sizes)
    const lines = [];
    let bottom = -Infinity;
    words.forEach(w => {
      const r = w.nodes[0].getBoundingClientRect();
      const mid = (r.top + r.bottom) / 2;
      if (!lines.length || mid > bottom) { lines.push([]); bottom = r.bottom; }
      else bottom = Math.max(bottom, r.bottom);
      lines[lines.length - 1].push(w);
    });
    el.innerHTML = '';
    lines.forEach(ws => {
      const line = document.createElement('span'); line.className = 'line';
      const inner = document.createElement('span'); inner.className = 'line__inner';
      ws.forEach((w, i) => { w.nodes.forEach(t => inner.appendChild(t)); if (i < ws.length - 1) inner.appendChild(document.createTextNode(' ')); });
      line.appendChild(inner);
      el.appendChild(line);
    });
    el.classList.add('is-split');
    setLines(el, el._t == null ? (reduced ? 1 : 0) : el._t);
  }

  // t: 0 hidden (below its mask) → 1 shown; lines follow one another
  function setLines(el, t, stagger = 0.16) {
    el._t = t;
    const inners = el.querySelectorAll('.line__inner');
    const n = inners.length;
    inners.forEach((inner, i) => {
      const local = clamp(t * (1 + stagger * (n - 1)) - i * stagger);
      const y = 150 * (1 - lineEase(local));
      inner.style.transform = y > 0.05 ? `translateY(${y}%)` : '';
    });
  }

  // a tween that drives setLines (works inside scrubbed timelines too)
  function linesTween(el, vars = {}) {
    const proxy = { t: el._t || 0 };
    return gsap.to(proxy, Object.assign({
      t: 1, duration: 1.5, ease: 'none',
      onUpdate: () => setLines(el, proxy.t),
    }, vars));
  }

  const splitEls = $$('[data-lines]');

  /* ==========================================================================
     Scenes
     ========================================================================== */

  const intro = UmbralGlobe.initIntro($('#intro'), { reduced });
  const ret = UmbralGlobe.initReturn($('#return'), { reduced });
  const reel = UmbralReel.initReel($('#reel'), {
    reduced,
    onFinish(skipped) { if (skipped) nav.next(true); },
  });
  const Arch = window.UmbralArch;

  const st = {};

  function buildScenes() {
    /* I. globe and flight */
    st.intro = ScrollTrigger.create({
      trigger: '#intro',
      start: 'top top',
      end: () => '+=' + window.innerHeight * (reduced ? 0 : isPhone() ? 1.6 : 3),
      pin: !reduced,
      onUpdate: self => intro.setProgress(self.progress),
    });

    /* II. arrival: the arch opens from the centre */
    const arrival = $('#arrival');
    const media = $('.arrival__media', arrival);
    const img = $('img', media);
    const shade = $('.arrival__shade', arrival);
    const wordmark = $('.wordmark', arrival);
    const aLine = $('.arrival__line', arrival);
    const aDef = $('.arrival__def', arrival);
    const stage = $('.arrival__stage', arrival);
    if (reduced) {
      media.style.clipPath = 'none';
      shade.style.opacity = 1;
    } else {
      const door = { k: 0.035 };
      const paint = () => Arch.clip(media, Arch.reveal(stage.clientWidth, stage.clientHeight, door.k));
      paint();
      gsap.set(aDef, { clipPath: 'inset(0 0 100% 0)' });
      const tl = gsap.timeline({ defaults: { ease: 'none' } })
        .to(door, { k: 1, duration: 1, ease: 'power2.inOut', onUpdate: paint }, 0)
        .fromTo(img, { scale: 1.22 }, { scale: 1, duration: 1.15, ease: 'power2.out' }, 0)
        .to(shade, { opacity: 1, duration: .3 }, .75)
        .add(linesTween(wordmark, { duration: .45 }), .9)
        .to(aDef, { clipPath: 'inset(0 0 0% 0)', duration: .3, ease: 'power2.out' }, 1.05)
        .add(linesTween(aLine, { duration: .4 }), 1.1)
        .to({}, { duration: .25 });
      st.arrival = ScrollTrigger.create({
        trigger: arrival, start: 'top top', end: () => '+=' + window.innerHeight * 1.5,
        pin: true, scrub: true, animation: tl,
        onRefresh: paint,
      });
      window.addEventListener('resize', paint);
    }

    /* III. the reel: pinned while it plays, paused when out of view */
    const reelEl = $('#reel');
    st.reel = ScrollTrigger.create({
      trigger: reelEl, start: 'top top', end: () => '+=' + window.innerHeight, pin: true,
    });
    st.reelActive = ScrollTrigger.create({
      trigger: reelEl.parentElement.classList.contains('pin-spacer') ? reelEl.parentElement : reelEl,
      start: 'top 12%', end: 'bottom 55%',
      onEnter: () => reel.setActive(true, true),
      onEnterBack: () => reel.setActive(true, false),
      onLeave: () => reel.setActive(false),
      onLeaveBack: () => reel.setActive(false),
    });

    /* IV. the sixth star */
    const sixth = $('#sixth');
    $$('[data-lines]', sixth).forEach(el => {
      if (reduced) return;
      ScrollTrigger.create({
        trigger: el, start: 'top 88%', once: true,
        onEnter: () => linesTween(el, { duration: 1.6 + 0.12 * el.querySelectorAll('.line').length }),
      });
    });
    const rows = $$('.sixth__figures > div', sixth);
    if (!reduced) {
      gsap.set(rows, { clipPath: 'inset(0 0 100% 0)' });
      ScrollTrigger.create({
        trigger: '.sixth__figures', start: 'top 85%', once: true,
        onEnter: () => gsap.to(rows, { clipPath: 'inset(0 0 0% 0)', duration: 1.4, ease: 'expo.out', stagger: .14 }),
      });
    }

    /* V. the return */
    const retEl = $('#return');
    if (!reduced) {
      const tl = gsap.timeline({ defaults: { ease: 'none' } });
      $$('[data-lines]', retEl).forEach((el, i) => tl.add(linesTween(el, { duration: .3 }), .12 + i * .08));
      tl.to({}, { duration: .5 }, .5);
      st.ret = ScrollTrigger.create({
        trigger: retEl, start: 'top top', end: () => '+=' + window.innerHeight * 1.2,
        pin: true, scrub: true, animation: tl,
        onUpdate: self => ret.setProgress(self.progress),
      });
    }

    /* VI. inquire: the arch closes to near-black */
    const inq = $('#inquire');
    const inqStage = $('.inquire__stage', inq);
    const doorEl = $('.inquire__door', inq);
    const cta = $('.inquire__cta', inq);
    if (reduced) {
      doorEl.hidden = true;
    } else {
      const door = { k: 1 };
      const paint = () => Arch.clip(doorEl, Arch.reveal(inqStage.clientWidth, inqStage.clientHeight, door.k));
      paint();
      cta.style.setProperty('--u', 0);
      const u = { v: 0 };
      const tl = gsap.timeline({ defaults: { ease: 'none' } })
        .to(door, { k: 0, duration: .55, ease: 'power3.inOut', onUpdate: paint }, 0)
        .to($('p', doorEl), { opacity: 0, duration: .12 }, .1)
        .add(linesTween($('.inquire__kicker', inq), { duration: .2 }), .5)
        .add(linesTween($('.inquire__title', inq), { duration: .3 }), .55)
        .add(linesTween(cta, { duration: .2 }), .78)
        .to(u, { v: 1, duration: .2, ease: 'power2.out', onUpdate: () => cta.style.setProperty('--u', u.v) }, .86)
        .to({}, { duration: .1 });
      st.inquire = ScrollTrigger.create({
        trigger: inqStage, start: 'top top', end: () => '+=' + window.innerHeight,
        pin: true, scrub: true, animation: tl,
        onRefresh: paint,
      });
      window.addEventListener('resize', paint);
    }
  }

  /* ==========================================================================
     Presentation mode: → / space = next scene, ← = previous
     ========================================================================== */

  const nav = (() => {
    let target = null;

    function stops() {
      const vh = window.innerHeight;
      const top = el => el.getBoundingClientRect().top + scrollY();
      const s = [0];
      if (st.intro && st.intro.end > st.intro.start) s.push(st.intro.start + (st.intro.end - st.intro.start) * 0.66);
      s.push(st.arrival ? st.arrival.end : top($('#arrival')));
      s.push(st.reel.start);
      const sixth = $('#sixth');
      const sTop = top(sixth);
      s.push(sTop);
      if (sixth.offsetHeight > vh * 1.15) s.push(sTop + sixth.offsetHeight - vh);
      s.push(st.ret ? st.ret.end : top($('#return')));
      s.push(st.inquire ? st.inquire.end : top($('#inquire')));
      const form = $('#inquire-form');
      if (!form.hidden) s.push(top(form));
      const max = document.documentElement.scrollHeight - vh;
      return s.map(v => Math.round(Math.min(v, max))).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
    }

    function to(y) {
      const from = scrollY();
      target = y;
      if (!lenis) { window.scrollTo(0, y); target = null; return; }
      const dist = Math.abs(y - from) / window.innerHeight;
      lenis.scrollTo(y, {
        duration: clamp(dist * 1.3, 1.1, 5),
        easing: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
        lock: true, force: true,
        onComplete: () => { target = null; },
      });
    }

    const here = () => (target != null ? target : scrollY());
    return {
      next() { const y = here(); const n = stops().find(v => v > y + 4); if (n != null) to(n); },
      prev() { const y = here(); const p = stops().filter(v => v < y - 4).pop(); if (p != null) to(p); },
      to,
      stops,
    };
  })();

  function inReel() {
    const y = scrollY();
    return st.reel && y >= st.reel.start - 4 && y <= st.reel.end + 4;
  }

  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key;
    const space = k === ' ' || k === 'Spacebar';
    if (!space && k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 's' && k !== 'S') return;
    if (space && t && t.tagName === 'BUTTON') t.blur();

    if (inReel()) {
      e.preventDefault();
      if (k === 's' || k === 'S') { reel.skip(); nav.next(); return; }
      if (k === 'ArrowRight') { if (reel.done) nav.next(); else reel.next(); return; }
      if (k === 'ArrowLeft') { if (!reel.prev()) nav.prev(); return; }
      if (space) { if (e.shiftKey) nav.prev(); else nav.next(); }
      return;
    }
    if (k === 's' || k === 'S') return;
    e.preventDefault();
    if (k === 'ArrowLeft' || (space && e.shiftKey)) nav.prev();
    else nav.next();
  });

  /* ==========================================================================
     Inquire: reveal the form, submit by mailto (or Formspree)
     ========================================================================== */

  const cta = $('.inquire__cta');
  const formWrap = $('#inquire-form');
  const form = $('.form', formWrap);
  const status = $('.form__status', form);

  cta.addEventListener('click', () => {
    cta.blur();
    if (!formWrap.hidden) { nav.to(formWrap.getBoundingClientRect().top + scrollY()); return; }
    formWrap.hidden = false;
    cta.setAttribute('aria-expanded', 'true');
    const done = () => {
      ScrollTrigger.refresh();
      nav.to(formWrap.getBoundingClientRect().top + scrollY());
      setTimeout(() => $('input[name="name"]', form).focus({ preventScroll: true }), reduced ? 0 : 900);
    };
    if (reduced) return done();
    gsap.fromTo(formWrap, { height: 0 }, { height: 'auto', duration: 1.1, ease: 'expo.inOut', onComplete: () => { gsap.set(formWrap, { clearProps: 'height' }); done(); } });
    gsap.fromTo($$('.form > *', form), { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.2, ease: 'expo.out', stagger: .06, delay: .4, clearProps: 'clipPath' });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = (fd.get('name') || '').trim();
    const email = (fd.get('email') || '').trim();
    const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    $('input[name="name"]', form).classList.toggle('is-invalid', !name);
    $('input[name="email"]', form).classList.toggle('is-invalid', !okEmail);
    if (!name || !okEmail) { status.textContent = 'A name and a valid email, please.'; return; }

    const interests = fd.getAll('interests');
    const data = {
      name, email,
      dates: (fd.get('dates') || '').trim(),
      party: (fd.get('party') || '').trim(),
      interests: interests.join(', '),
    };

    if (FORMSPREE_ENDPOINT) {
      status.textContent = 'Sending…';
      try {
        const res = await fetch(FORMSPREE_ENDPOINT, {
          method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        status.textContent = 'Thank you. We will write to you personally.';
      } catch (err) {
        status.textContent = `That did not go through. Please write to ${CONTACT_EMAIL}.`;
      }
      return;
    }

    const body = [
      `Name: ${data.name}`,
      `Email: ${data.email}`,
      `Travel dates: ${data.dates || '-'}`,
      `Party size: ${data.party || '-'}`,
      `Interests: ${data.interests || '-'}`,
    ].join('\n');
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Introduction request: ' + data.name)}&body=${encodeURIComponent(body)}`;
    status.textContent = `Your mail app should open with the request ready to send. If not, write to ${CONTACT_EMAIL}.`;
  });

  /* ---------- small things ---------- */

  $('.chip--tl').addEventListener('click', e => { e.preventDefault(); nav.to(0); });

  if (HERO_VIDEO) {
    const media = $('.arrival__media');
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'metadata', poster: $('img', media).src });
    v.className = 'photo';
    v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'width:100%;height:100%;object-fit:cover';
    v.src = HERO_VIDEO;
    v.addEventListener('canplay', () => { $('img', media).replaceWith(v); v.play().catch(() => {}); }, { once: true });
  }

  /* ==========================================================================
     Boot: wait for fonts so lines are measured with the real faces
     ========================================================================== */

  let lastW = window.innerWidth;
  function onResize() {
    intro.resize();
    ret.resize();
    if (Math.abs(window.innerWidth - lastW) > 1) {
      lastW = window.innerWidth;
      splitEls.forEach(split);
    }
  }

  const fontsReady = Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 2500))]);
  fontsReady.then(() => {
    splitEls.forEach(split);
    buildScenes();
    ScrollTrigger.refresh();

    // hero copy enters line by line
    const kick = $('.intro__copy .kicker'), title = $('.intro__title');
    if (!reduced) {
      linesTween(kick, { duration: 1.4, delay: .3 });
      linesTween(title, { duration: 2, delay: .45 });
      gsap.from('.chip, .scroll-cue', { opacity: 0, duration: 1.6, delay: 1.1, ease: 'power2.out', stagger: .12 });
    }

    let rz;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(onResize, 150); });

    // test / debug hook
    window.__umbral = { lenis, st, reel, nav, intro, ret };
  });
})();
