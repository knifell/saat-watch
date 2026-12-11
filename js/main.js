import { initUI, METALS } from "./ui.js?v=2";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* Состояние сцены. cx, cy — центр часов в долях экрана; f — высота часов в долях высоты экрана. */
const st = { cx: 0.72, cy: 0.5, f: 0.6, ry: -0.5, rx: 0.12, rz: 0.04, night: 0, spin: 0 };
let scene3d = null; // появится, если WebGL запустился
window.__saat = { st }; // для отладки в консоли
let dirty = true;
const mark = () => (dirty = true);

/* ---------- интерфейс (работает и без 3D) ---------- */
let pendingMetal = METALS[0], pendingText = "";
initUI({
  onMetal: (m) => { pendingMetal = m; scene3d && scene3d.setMetal(m); },
  onEngrave: (t) => { pendingText = t; scene3d && scene3d.setEngraving(t); },
});

/* ---------- кадрирование: где и какого размера часы в каждой главе ---------- */
const ROT = {
  hero:  { ry: -0.5, rx: 0.12, rz: 0.04 },
  time:  { ry: 0, rx: 0, rz: 0 },
  glass: { ry: 1.3, rx: -0.1, rz: 0.06 },
  back:  { ry: Math.PI, rx: 0.02, rz: 0 },
  metal: { ry: TAU - 0.5, rx: 0.16, rz: 0.03 },
  visit: { ry: TAU - 0.25, rx: 0.1, rz: 0 },
};
const ASPECT = { hero: 0.8, time: 0.76, glass: 0.42, back: 0.76, metal: 0.8, visit: 0.78 }; // ширина/высота силуэта
const NIGHT = { hero: 0, time: 0, glass: 0.45, back: 1, metal: 1, visit: 1 };

function frameFor(name) {
  const W = innerWidth, H = innerHeight, mobile = W < 760;
  const head = mobile ? 96 : 84, a = ASPECT[name];
  let cx, cy, f;
  if (mobile) {
    // часы — в верхней части, текст — снизу
    const top = head + 8, bottom = H * (name === "visit" ? 0.3 : name === "back" || name === "time" ? 0.56 : 0.5);
    f = Math.min((bottom - top) / H, (W * 0.84) / (a * H));
    cx = 0.5; cy = (top + bottom) / 2 / H;
  } else if (name === "time" || name === "back") {
    // кинокадр: часы по центру, текст под ними
    const textH = name === "back" ? 250 : 200, top = head + 10, bottom = H - textH - 30;
    f = Math.min((bottom - top) / H, 0.8);
    cx = 0.5; cy = (top + bottom) / 2 / H;
  } else {
    // текст слева, часы — в свободной правой части
    const copy = $(`.ch[data-ch="${name}"] .copy`);
    const left = (copy ? copy.getBoundingClientRect().right : W * 0.45) + 48, right = W - Math.max(24, W * 0.05);
    const want = { hero: 0.66, glass: 0.7, metal: 0.62, visit: 0.5 }[name];
    f = Math.min(want, ((right - left) * 0.94) / (a * H), (H - head - 50) / H);
    cx = (left + right) / 2 / W; cy = (head + H) / 2 / H;
  }
  return { cx, cy, f, ...ROT[name], night: NIGHT[name] };
}

/* ---------- прокрутка: одна шкала на всю историю ---------- */
let tl = null, lastW = 0, lastH = 0;
function buildTimeline() {
  if (!window.gsap) return;
  const story = $(".story"), secs = $$(".ch");
  const total = story.offsetHeight - innerHeight;
  const at = (px) => clamp(px / total);
  const progress = tl ? tl.scrollTrigger.progress : null;
  if (tl) { tl.scrollTrigger.kill(); tl.kill(); }
  lastW = innerWidth; lastH = innerHeight;
  const first = frameFor("hero");
  Object.assign(st, first);
  tl = gsap.timeline({ defaults: { ease: "power1.inOut" }, paused: true, onUpdate: mark });
  tl.set(st, { ...first, spin: 0 }, 0);
  secs.forEach((sec, i) => {
    if (i === 0) return;
    const name = sec.dataset.ch, top = sec.offsetTop - story.offsetTop;
    const s = at(top - innerHeight), e = at(top - innerHeight * 0.12);
    tl.to(st, { ...frameFor(name), duration: Math.max(0.001, e - s) }, s);
    if (name === "time") {
      // сначала время можно прочитать, потом проходит день (10 часов) и вечереет
      const a = at(top + innerHeight * 0.15), b = at(top + sec.offsetHeight - innerHeight); // кончается ровно там, где начинается следующая глава
      tl.to(st, { spin: 10, ease: "power1.in", duration: b - a }, a);
      tl.to(st, { night: 0.4, ease: "none", duration: b - a }, a);
    }
  });
  tl.to({}, { duration: Math.max(0, 1 - tl.duration()) }); // шкала = вся прокрутка
  if (reduce) {
    // без анимации: каждая глава сразу в своём виде
    secs.forEach((sec) => ScrollTrigger.create({ trigger: sec, start: "top 55%", end: "bottom 55%",
      onToggle: (self) => { if (self.isActive) { Object.assign(st, frameFor(sec.dataset.ch)); mark(); } } }));
    return;
  }
  ScrollTrigger.create({ trigger: story, start: "top top", end: "bottom bottom", scrub: 1, animation: tl });
  if (progress != null) tl.progress(progress);
}

function initScroll() {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  if (!reduce && window.Lenis) {
    const lenis = new Lenis({ anchors: true, lerp: 0.09 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  buildTimeline();
  // текст главы гаснет, когда сам подходит к шапке
  if (!reduce) $$(".ch:not(.ch-center) .copy").forEach((c) => gsap.to(c, { opacity: 0, ease: "none", scrollTrigger: { trigger: c, start: "top 22%", end: "top 2%", scrub: true } }));
  let t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      // адресная строка телефона меняет высоту чуть-чуть — это не повод всё пересчитывать
      if (innerWidth !== lastW || Math.abs(innerHeight - lastH) > 140) { buildTimeline(); ScrollTrigger.refresh(); }
      scene3d && scene3d.resize(); mark();
    }, 150);
  });
  document.fonts && document.fonts.ready.then(() => { buildTimeline(); ScrollTrigger.refresh(); });
}
if (window.gsap && window.ScrollTrigger) initScroll();
else addEventListener("DOMContentLoaded", initScroll);

/* ---------- 3D (если не получится — сайт работает без него) ---------- */
import("./watch3d.js?v=2")
  .then((m) => m.createWatch($("#watch"), { reduce, onProgress: (p) => $("#loadArc").style.strokeDashoffset = 100 - p * 100 }))
  .then((w) => {
    scene3d = w;
    w.setMetal(pendingMetal); w.setEngraving(pendingText);
    $("#watch").classList.add("ready");
    $("#loading").classList.add("done");
    mark();
  })
  .catch((e) => {
    console.warn("3D недоступно:", e);
    $("#loading").classList.add("done");
    document.body.classList.add("no-3d");
  });

/* ---------- кадр: рисуем только когда что-то изменилось ---------- */
const sky = $("#sky"), shadow = $("#shadow"), nowEl = $("#nowTime");
let lastStep = -1, lastMin = -1, nightShown = -1;
function loop() {
  requestAnimationFrame(loop);
  const d = new Date();
  const step = Math.floor((d.getSeconds() * 1000 + d.getMilliseconds()) / 166); // секундная стрелка: 6 шагов в секунду
  if (step !== lastStep) { lastStep = step; dirty = true; }
  if (d.getMinutes() !== lastMin) { lastMin = d.getMinutes(); nowEl.textContent = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); }
  if (scene3d && scene3d.dirty) dirty = true;
  if (!dirty) return;
  dirty = false;
  const n = Math.round(st.night * 100) / 100;
  if (n !== nightShown) {
    nightShown = n;
    sky.style.setProperty("--night-k", n);
    document.body.classList.toggle("is-night", n > 0.55);
  }
  sky.style.setProperty("--gx", (st.cx * 100).toFixed(1) + "%");
  sky.style.setProperty("--gy", (st.cy * 100).toFixed(1) + "%");
  // мягкая тень под часами днём
  const H = innerHeight, W = innerWidth, hpx = st.f * H;
  shadow.style.transform = `translate(${(st.cx * W - hpx * 0.32).toFixed(1)}px, ${(st.cy * H + hpx * 0.5).toFixed(1)}px)`;
  shadow.style.width = (hpx * 0.64).toFixed(1) + "px";
  shadow.style.opacity = ((1 - st.night) * 0.55 * (scene3d ? 1 : 0)).toFixed(2);
  if (scene3d) scene3d.render(st, d);
}
requestAnimationFrame(loop);
