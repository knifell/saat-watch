import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;

/* ---------------- 3D ---------------- */
const canvas = $("#watch");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
canvas.setAttribute("role", "img");
canvas.setAttribute("aria-label", "Золотые карманные часы крупным планом");

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
camera.position.set(0, 0, 8);
const key = new THREE.DirectionalLight(0xfff4e2, 0.9);
key.position.set(-3, 4, 5);
scene.add(key);

const pivot = new THREE.Group(); // вращаем это
scene.add(pivot);

// состояние сцены, которое двигает прокрутка
const st = { ry: -0.5, rx: 0.12, rz: 0.04, x: 0.42, y: 0, z: 0, spin: 0, night: 0 };
const intro = { k: reduce ? 1 : 0 };
let hands = {}, metalMat = null, glassMat = null, ready = false, mobile = false;
const metal = { mix: 0, tint: new THREE.Color(1, 1, 1) };

function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  mobile = w < 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = mobile ? 34 : 28;
  camera.updateProjectionMatrix();
  if (glassMat) tuneGlass();
}
size();

function tuneGlass() { // чистое стекло: только отражения студии, без мутного преломления
  glassMat.transmission = 0;
  glassMat.transparent = true;
  glassMat.opacity = 0.14;
  glassMat.roughness = 0.03;
  glassMat.metalness = 0;
  glassMat.envMapIntensity = 1.6;
  glassMat.depthWrite = false;
  glassMat.needsUpdate = true;
}

const pmrem = new THREE.PMREMGenerator(renderer);
Promise.all([
  new RGBELoader().loadAsync("assets/studio_small_09_1k.hdr"),
  new GLTFLoader().loadAsync("assets/pocket_watch_2k.glb"),
]).then(([hdr, gltf]) => {
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 1.15;
  hdr.dispose();

  const model = gltf.scene;
  const S = 2.35 / 0.0756; // высота часов на экране ≈ 2.35 единицы
  model.scale.setScalar(S);
  model.position.y = -0.0088 * S; // центр предмета, а не ось стрелок
  pivot.add(model);

  model.traverse((o) => {
    if (o.name === "pocket_watch_hand_hours") hands.h = o;
    if (o.name === "pocket_watch_hand_minutes") hands.m = o;
    if (o.name === "pocket_watch_hand_secondes") hands.s = o;
    if (o.isMesh) {
      const m = o.material;
      if (m.name === "pocket_watch_glass") glassMat = m;
      else if (m.name === "pocket_watch" && !metalMat) metalMat = m;
      if (m.map) m.map.anisotropy = 8;
    }
  });
  if (glassMat) tuneGlass();
  if (metalMat) tintable(metalMat);

  ready = true;
  canvas.classList.add("ready");
  $("#loading").classList.add("done");
  if (!reduce) gsap.to(intro, { k: 1, duration: 2.2, ease: "power3.out" });
  ScrollTrigger.refresh();
}).catch((e) => {
  console.error(e);
  $("#loading").classList.add("done");
});

// перекраска металла прямо в шейдере: золото → серебро / розовое / воронёное
function tintable(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMix = { value: 0 };
    sh.uniforms.uTint = { value: metal.tint };
    mat.userData.sh = sh;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uMix; uniform vec3 uTint;")
      // красим только «цветной» металл: светлый кремовый циферблат почти не насыщен и остаётся как есть
      .replace("#include <map_fragment>", "#include <map_fragment>\nvec3 c0 = diffuseColor.rgb;\nfloat mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b));\nfloat sat = (mx - mn) / max(mx, 1e-3);\nfloat lum = dot(c0, vec3(.299,.587,.114));\ndiffuseColor.rgb = mix(c0, clamp(lum * uTint, 0., 1.), uMix * smoothstep(.16, .34, sat));");
  };
  mat.needsUpdate = true;
}

/* время на часах */
const nowEl = $("#nowTime");
let lastMin = -1;
function setHands(spinHours) {
  const d = new Date();
  const sec = d.getSeconds() + d.getMilliseconds() / 1000;
  const min = d.getMinutes() + sec / 60 + spinHours * 60;
  const hr = (d.getHours() % 12) + min / 60;
  if (hands.s) hands.s.rotation.z = -(sec / 60) * TAU;
  if (hands.m) hands.m.rotation.z = -(min / 60) * TAU;
  if (hands.h) hands.h.rotation.z = -(hr / 12) * TAU;
  if (d.getMinutes() !== lastMin) {
    lastMin = d.getMinutes();
    nowEl.textContent = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
}

/* кадр */
const sky = $("#sky");
let nightShown = -1;
function frame(t) {
  requestAnimationFrame(frame);
  setHands(st.spin);
  if (!ready) return;
  const k = intro.k;
  const sway = reduce ? 0 : Math.sin(t / 2600) * 0.05 * (1 - Math.min(1, st.spin / 3));
  pivot.rotation.set(st.rx, st.ry + sway - (1 - k) * 1.1, st.rz);
  const depth = camera.position.z - (st.z - (1 - k) * 1.6);
  const halfH = Math.tan((camera.fov * Math.PI) / 360) * depth, halfW = halfH * camera.aspect;
  pivot.position.set(mobile ? 0 : st.x * halfW, mobile ? halfH * 0.36 + st.y * halfH : st.y * halfH, st.z - (1 - k) * 1.6);
  const sh = metalMat && metalMat.userData.sh;
  if (sh) sh.uniforms.uMix.value = metal.mix;
  scene.environmentIntensity = 1.15 + st.night * 0.55; // ночью чуть больше света студии, чтобы золото не темнело
  key.intensity = 0.9 + st.night * 0.6;
  const n = Math.round(st.night * 100) / 100;
  if (n !== nightShown) {
    nightShown = n;
    sky.style.setProperty("--night-k", n);
    document.body.classList.toggle("is-night", n > 0.5);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
addEventListener("resize", size);

/* ---------------- прокрутка ---------------- */
// положение часов в каждой главе (x — доля половины ширины экрана, z — ближе к камере)
const KEYS = {
  hero:  { ry: -0.5, rx: 0.12, rz: 0.04, x: 0.42, y: 0, z: 0, night: 0 },
  time:  { ry: -0.06, rx: 0.02, rz: 0, x: 0.36, y: -0.05, z: 3.2, night: 0 },
  glass: { ry: 1.32, rx: -0.12, rz: 0.06, x: 0.4, y: 0, z: 1.2, night: 0.15 },
  back:  { ry: Math.PI, rx: 0.06, rz: -0.05, x: 0.4, y: 0, z: 1.6, night: 1 },
  metal: { ry: TAU - 0.5, rx: 0.16, rz: 0.03, x: 0.42, y: 0, z: 0.4, night: 1 },
  visit: { ry: TAU - 0.22, rx: 0.1, rz: 0, x: 0.46, y: 0.05, z: -1.4, night: 1 },
};
const MOBILE_Z = { hero: -0.6, time: 1.6, glass: -0.6, back: 0.4, metal: -0.3, visit: -3.2 };

function keyFor(name) {
  const k = { ...KEYS[name] };
  if (mobile) { k.z = MOBILE_Z[name]; k.y = 0; }
  return k;
}

function initScroll() {
  gsap.registerPlugin(ScrollTrigger);
  if (!reduce && window.Lenis) {
    const lenis = new Lenis({ anchors: true, lerp: 0.09 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const sections = $$(".ch");
  Object.assign(st, keyFor("hero"));
  sections.forEach((sec, i) => {
    if (i === 0) return;
    const name = sec.dataset.ch, prev = sections[i - 1].dataset.ch;
    if (reduce) {
      ScrollTrigger.create({ trigger: sec, start: "top 60%", onEnter: () => Object.assign(st, keyFor(name)), onLeaveBack: () => Object.assign(st, keyFor(prev)) });
      return;
    }
    gsap.fromTo(st, keyFor(prev), {
      ...keyFor(name), ease: "power1.inOut", immediateRender: false,
      scrollTrigger: { trigger: sec, start: "top bottom", end: "top 15%", scrub: 1, invalidateOnRefresh: true },
    });
  });
  // стрелки «проматывают день», пока листаешь главу о времени
  const timeSec = $('[data-ch="time"]');
  if (reduce) st.spin = 0;
  else gsap.fromTo(st, { spin: 0 }, { spin: 24, ease: "none", immediateRender: false, scrollTrigger: { trigger: timeSec, start: "top 40%", end: "bottom top", scrub: 1.5 } });
  // текст глав слегка гаснет, уходя наверх
  if (!reduce) sections.forEach((sec) => {
    gsap.to($(".copy", sec), { opacity: 0.0, ease: "none", scrollTrigger: { trigger: sec, start: "bottom 55%", end: "bottom 15%", scrub: true } });
  });
  addEventListener("resize", () => ScrollTrigger.refresh());
}

/* ---------------- металл ---------------- */
const METALS = [
  { n: "Золото", c: "#c9a25a", tint: [1, 1, 1], mix: 0, price: "18 000" },
  { n: "Серебро", c: "#c9ced2", tint: [1.62, 1.66, 1.72], mix: 1, price: "14 000" },
  { n: "Розовое золото", c: "#d6a08c", tint: [1.9, 1.32, 1.18], mix: 1, price: "19 500" },
  { n: "Воронёная сталь", c: "#2c333b", tint: [0.16, 0.19, 0.25], mix: 1, price: "16 000" },
];
const box = $("#metals");
box.innerHTML = METALS.map((m, i) => `<button type="button" class="metal" role="radio" aria-checked="${i === 0}" data-i="${i}"><i style="background:${m.c}"></i>${m.n}</button>`).join("");
function pickMetal(i) {
  const m = METALS[i];
  $$(".metal", box).forEach((b, j) => { b.setAttribute("aria-checked", j === i); b.tabIndex = j === i ? 0 : -1; });
  $("#metalName").textContent = m.n;
  $("#metalPrice").textContent = m.price;
  const to = new THREE.Color(...m.tint);
  if (reduce || !window.gsap) { metal.tint.copy(to); metal.mix = m.mix; return; }
  // из золота — плавно наращиваем смешивание; между не-золотыми — плавно меняем оттенок
  if (metal.mix === 0) metal.tint.copy(to);
  gsap.to(metal.tint, { r: to.r, g: to.g, b: to.b, duration: 0.9, ease: "power2.inOut" });
  gsap.to(metal, { mix: m.mix, duration: 0.9, ease: "power2.inOut" });
}
box.addEventListener("click", (e) => { const b = e.target.closest(".metal"); if (b) pickMetal(+b.dataset.i); });
box.addEventListener("keydown", (e) => { // стрелки переключают, как в обычной радиогруппе
  const cur = $$(".metal", box).findIndex((b) => b.getAttribute("aria-checked") === "true");
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const n = (cur + d + METALS.length) % METALS.length;
  pickMetal(n); $$(".metal", box)[n].focus();
});
$$(".metal", box).forEach((b, j) => (b.tabIndex = j === 0 ? 0 : -1));

/* ---------------- форма (демо) ---------------- */
const form = $("#form");
const F = { name: form.elements.namedItem("name"), phone: form.elements.namedItem("phone") };
form.addEventListener("input", (e) => {
  if (e.target === F.name || e.target === F.phone) { e.target.removeAttribute("aria-invalid"); $("#e-" + e.target.name).textContent = ""; }
  $("#done").textContent = "";
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const errs = {
    name: F.name.value.trim() ? "" : "Напишите, как к вам обращаться.",
    phone: F.phone.value.replace(/\D/g, "").length >= 9 ? "" : "Нужен номер, чтобы мастер перезвонил.",
  };
  let first = null;
  for (const k of ["name", "phone"]) {
    $("#e-" + k).textContent = errs[k];
    if (errs[k]) { F[k].setAttribute("aria-invalid", "true"); first = first || F[k]; } else F[k].removeAttribute("aria-invalid");
  }
  if (first) { first.focus(); return; }
  $("#done").textContent = `Спасибо, ${F.name.value.trim()}! Это демо: в настоящей мастерской вам бы перезвонили.`;
  form.reset();
});

// GSAP и Lenis грузятся с defer — ждём их
if (window.gsap && window.ScrollTrigger) initScroll();
else addEventListener("DOMContentLoaded", initScroll);
