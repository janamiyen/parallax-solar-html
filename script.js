// ============================================================
// Solar Parallax Hero — vanilla port of the React/Vite version
// ============================================================

gsap.registerPlugin(ScrollTrigger);

// ---------- Chroma Key ----------
// Runtime knock-out of the baked-in white background on the house PNGs.
// Two-pass: (1) matting + unmix, (2) erode to kill the silhouette halo.
const DAY_CHROMA = {
  threshold: 232,
  falloff: 1,
  saturationTolerance: 14,
  unmixBackground: false,
  erodePasses: 1,
  erodeStrength: 0.4,
  erodeNeighborThreshold: 30,
};

const NIGHT_CHROMA = {
  threshold: 215,
  falloff: 85,
  saturationTolerance: 12,
  unmixBackground: true,
  erodePasses: 4,
  erodeStrength: 0.14,
  erodeNeighborThreshold: 140,
};

const chromaCache = new Map();

function chromaKey(src, opts = {}) {
  if (chromaCache.has(src)) return chromaCache.get(src);

  const {
    threshold = 215,
    falloff = 85,
    saturationTolerance = 12,
    unmixBackground = true,
    erode = true,
    erodeStrength = 0.14,
    erodePasses = 4,
    erodeNeighborThreshold = 140,
  } = opts;

  const promise = (async () => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;

    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = imageData.data;
    const w = canvas.width;
    const h = canvas.height;

    const softLow = threshold - falloff;

    // Pass 1: matting + unmix
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const spread = max - min;

      if (spread > saturationTolerance) continue;
      if (max <= softLow) continue;

      if (max >= threshold) {
        px[i + 3] = 0;
        continue;
      }

      const t = (max - softLow) / falloff;
      const alpha = Math.round(255 * (1 - t));

      if (alpha === 0) {
        px[i + 3] = 0;
        continue;
      }

      px[i + 3] = alpha;

      if (unmixBackground) {
        const a = alpha / 255;
        const bgContribution = (1 - a) * 255;
        px[i] = Math.max(0, Math.min(255, Math.round((r - bgContribution) / a)));
        px[i + 1] = Math.max(0, Math.min(255, Math.round((g - bgContribution) / a)));
        px[i + 2] = Math.max(0, Math.min(255, Math.round((b - bgContribution) / a)));
      }
    }

    // Pass 2: erode
    if (erode) {
      for (let pass = 0; pass < erodePasses; pass++) {
        const original = new Uint8ClampedArray(px);
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = (y * w + x) * 4 + 3;
            const aHere = original[idx];
            if (aHere === 0 || aHere >= 250) continue;

            const aN = original[((y - 1) * w + x) * 4 + 3];
            const aS = original[((y + 1) * w + x) * 4 + 3];
            const aE = original[(y * w + x + 1) * 4 + 3];
            const aW = original[(y * w + x - 1) * 4 + 3];

            if (
              aN <= erodeNeighborThreshold ||
              aS <= erodeNeighborThreshold ||
              aE <= erodeNeighborThreshold ||
              aW <= erodeNeighborThreshold
            ) {
              px[idx] = Math.round(aHere * erodeStrength);
            }
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  })().catch(() => src);

  chromaCache.set(src, promise);
  return promise;
}

// Apply chroma key to both house images and swap their src in place.
async function applyChromaToHouses() {
  const dayImg = document.querySelector('[data-chroma="day"]');
  const nightImg = document.querySelector('[data-chroma="night"]');
  const tasks = [];
  if (dayImg) tasks.push(chromaKey(dayImg.src, DAY_CHROMA).then((url) => (dayImg.src = url)));
  if (nightImg) tasks.push(chromaKey(nightImg.src, NIGHT_CHROMA).then((url) => (nightImg.src = url)));
  await Promise.all(tasks);
}

// ---------- Element refs ----------
const section = document.getElementById('solar-hero');
const bgWrap = section.querySelector('.bg-wrap');
const houseWrap = section.querySelector('.house-wrap');
const uiWrap = section.querySelector('.ui-wrap');
const bgDay = section.querySelector('[data-bg="day"]');
const bgNight = section.querySelector('[data-bg="night"]');
const houseDay = section.querySelector('[data-house="day"]');
const houseNight = section.querySelector('[data-house="night"]');
const tint = section.querySelector('.tint');

const brand = section.querySelector('[data-anim="brand"]');
const cta = section.querySelector('[data-anim="cta"]');
const headline = section.querySelector('[data-anim="headline"]');
const toggleWrap = section.querySelector('[data-anim="toggle"]');
const subcopy = section.querySelector('[data-anim="subcopy"]');

const toggle = section.querySelector('.solar-toggle');
const pill = toggle.querySelector('.pill');
const toggleBtns = toggle.querySelectorAll('.toggle-btn');

// ---------- Initial states ----------
gsap.set(houseDay, { yPercent: 0, opacity: 1, scale: 1 });
gsap.set(houseNight, { yPercent: 70, opacity: 0, scale: 1.06 });
gsap.set(bgDay, { yPercent: 0, opacity: 1 });
gsap.set(bgNight, { yPercent: 10, opacity: 0 });

// ---------- Mode (day / night) ----------
let mode = 'day';

function setMode(next) {
  if (next === mode) return;
  mode = next;
  section.dataset.mode = mode;
  toggleBtns.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  positionPill(true);
  animateModeChange();
}

function animateModeChange() {
  const isNight = mode === 'night';
  const incoming = isNight ? houseNight : houseDay;
  const outgoing = isNight ? houseDay : houseNight;
  const incomingBg = isNight ? bgNight : bgDay;
  const outgoingBg = isNight ? bgDay : bgNight;

  const tl = gsap.timeline();

  tl.to(
    outgoing,
    {
      yPercent: 60,
      opacity: 0,
      scale: 0.97,
      duration: 1.1,
      ease: 'power2.inOut',
    },
    0,
  );

  tl.fromTo(
    incoming,
    { yPercent: 70, opacity: 0, scale: 1.05 },
    {
      yPercent: 0,
      opacity: 1,
      scale: 1,
      duration: 1.25,
      ease: 'expo.out',
    },
    0,
  );

  tl.to(
    outgoingBg,
    { yPercent: 10, opacity: 0, duration: 1.1, ease: 'power2.inOut' },
    0,
  );

  tl.fromTo(
    incomingBg,
    { yPercent: 10, opacity: 0 },
    { yPercent: 0, opacity: 1, duration: 1.25, ease: 'expo.out' },
    0,
  );

  tl.to(
    tint,
    { opacity: isNight ? 0.55 : 0, duration: 1.1, ease: 'power2.inOut' },
    0,
  );
}

// ---------- Toggle pill ----------
function positionPill(animate) {
  const target = toggle.querySelector('.toggle-btn.active');
  if (!target) return;
  const targetRect = target.getBoundingClientRect();
  const parentRect = toggle.getBoundingClientRect();
  const x = targetRect.left - parentRect.left;
  const w = targetRect.width;
  if (animate) {
    gsap.to(pill, { x, width: w, duration: 0.55, ease: 'power3.out' });
  } else {
    gsap.set(pill, { x, width: w });
  }
}

toggleBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

window.addEventListener('resize', () => positionPill(false));

// ---------- Intro animation ----------
gsap.set([brand, cta, headline, toggleWrap, subcopy], { autoAlpha: 0, y: 18 });

const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
intro
  .to(brand, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.05)
  .to(cta, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.1)
  .to(headline, { autoAlpha: 1, y: 0, duration: 0.95 }, 0.3)
  .to(toggleWrap, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.65)
  .to(subcopy, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.75);

// Position pill once initial layout settles + when fonts arrive.
requestAnimationFrame(() => positionPill(false));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => positionPill(false));
}

// ---------- Mouse parallax ----------
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduceMotion && window.innerWidth >= 768) {
  const layers = [
    { el: bgWrap, ix: 16, iy: 8 },
    { el: houseWrap, ix: 7, iy: 4 },
    { el: uiWrap, ix: -5, iy: -3 },
  ].map((layer) => ({
    ...layer,
    tweenX: gsap.quickTo(layer.el, 'x', { duration: 0.9, ease: 'power3.out' }),
    tweenY: gsap.quickTo(layer.el, 'y', { duration: 0.9, ease: 'power3.out' }),
  }));

  window.addEventListener(
    'mousemove',
    (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      layers.forEach((layer) => {
        layer.tweenX(nx * layer.ix);
        layer.tweenY(ny * layer.iy);
      });
    },
    { passive: true },
  );
}

// ---------- Scroll parallax (desktop only) ----------
const mm = gsap.matchMedia();
mm.add(
  '(min-width: 768px) and (prefers-reduced-motion: no-preference)',
  () => {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: '+=60%',
        scrub: true,
        pin: true,
        pinSpacing: true,
        invalidateOnRefresh: true,
      },
      defaults: { ease: 'none' },
    });

    // Parallax layers move from the start of the pin.
    tl.to(bgWrap,    { yPercent: -6  }, 0)
      .to(houseWrap, { yPercent: -16 }, 0)
      // Headline & copy only fade/move in the last ~40% of the pin,
      // so the user actually has time to read them.
      .to(headline,   { yPercent: -90, autoAlpha: 0.55, duration: 0.6 }, 0.4)
      .to(toggleWrap, { yPercent: -60, duration: 0.6 }, 0.4)
      .to(subcopy,    { yPercent: -75, autoAlpha: 0.55, duration: 0.6 }, 0.4);
  },
);

// ---------- Kick off chroma key after first paint ----------
// Defer to idle time so it doesn't block scroll/wheel events on first paint.
window.addEventListener('load', () => {
  const start = () =>
    applyChromaToHouses().then(() => ScrollTrigger.refresh());
  if ('requestIdleCallback' in window) {
    requestIdleCallback(start, { timeout: 1500 });
  } else {
    setTimeout(start, 150);
  }
});

// ---------- Scroll reveal for sections below the hero ----------
const revealEls = document.querySelectorAll('[data-reveal]');

if (revealEls.length) {
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry, i) => {
          if (entry.isIntersecting) {
            // small stagger when several siblings enter together
            const delay = Math.min(i * 60, 240);
            setTimeout(() => entry.target.classList.add('is-visible'), delay);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );

    revealEls.forEach((el) => io.observe(el));
  }
}
