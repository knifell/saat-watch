// Настоящие 3D-часы: PBR-модель, свет студии (HDRI), верное время, перекраска металла, гравировка на обороте.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

const TAU = Math.PI * 2;
const H_WORLD = 2.35;           // высота часов в единицах сцены
const MODEL_H = 0.0756;         // реальная высота модели, м
const BACK_Z = -0.0078;         // задняя крышка (локально, до масштаба)

export async function createWatch(canvas, { reduce = false, onProgress = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  camera.position.set(0, 0, 10);
  const key = new THREE.DirectionalLight(0xfff1dc, 0.9); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9a0, 0); rim.position.set(4, 2, -5); scene.add(rim);     // контровой свет ночью
  const rim2 = new THREE.DirectionalLight(0xc8d8ff, 0); rim2.position.set(-4, -1, -5); scene.add(rim2);
  const pivot = new THREE.Group(); scene.add(pivot);

  let mobile = false;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    mobile = w < 760;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_, done, total) => onProgress(done / total);
  const [hdr, gltf] = await Promise.all([
    new RGBELoader(manager).loadAsync("assets/studio_small_09_1k.hdr"),
    new GLTFLoader(manager).loadAsync(innerWidth < 760 ? "assets/watch-1k.glb" : "assets/watch-2k.glb"),
  ]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose(); pmrem.dispose();

  const model = gltf.scene;
  const S = H_WORLD / MODEL_H;
  model.scale.setScalar(S);
  model.position.y = -0.0088 * S; // центр предмета, а не ось стрелок
  pivot.add(model);
  model.updateMatrixWorld(true);

  const hands = {};
  let metalMat = null, glassMat = null;
  model.traverse((o) => {
    if (/hand_hours$/.test(o.name)) hands.h = o;
    if (/hand_minutes$/.test(o.name)) hands.m = o;
    if (/hand_secondes?$/.test(o.name)) hands.s = o;
    if (o.isMesh) {
      if (o.material.name === "pocket_watch_glass") glassMat = o.material;
      else if (o.material.name === "pocket_watch" && !metalMat) metalMat = o.material;
      if (o.material.map) o.material.map.anisotropy = 8;
    }
  });

  // Стрелки в модели повёрнуты не на 12: находим их исходный угол по самой дальней от оси точке.
  const v = new THREE.Vector3();
  for (const k of ["h", "m", "s"]) {
    const hand = hands[k]; if (!hand) continue;
    let best = 0, ang = 0;
    hand.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        hand.worldToLocal(v);
        const r = v.x * v.x + v.y * v.y;
        if (r > best) { best = r; ang = Math.atan2(v.x, v.y); } // угол по часовой стрелке от «12»
      }
    });
    hand.userData.a0 = ang;
    hand.userData.r0 = hand.rotation.z;
  }

  // Стекло: чистое, только отражения студии.
  if (glassMat) Object.assign(glassMat, { transmission: 0, transparent: true, opacity: 0.14, roughness: 0.03, metalness: 0, envMapIntensity: 1.6, depthWrite: false, roughnessMap: null });
  if (glassMat) glassMat.needsUpdate = true;

  // Перекраска металла в шейдере: красим только насыщенный «металл», кремовый циферблат не трогаем.
  const tint = { mix: 0, color: new THREE.Color(1, 1, 1) };
  let sh = null;
  if (metalMat) {
    metalMat.onBeforeCompile = (s) => {
      s.uniforms.uMix = { value: 0 }; s.uniforms.uTint = { value: tint.color }; sh = s;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uMix; uniform vec3 uTint;")
        .replace("#include <map_fragment>", `#include <map_fragment>
vec3 c0 = diffuseColor.rgb;
float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b));
float sat = (mx - mn) / max(mx, 1e-3);
float lum = dot(c0, vec3(.299,.587,.114));
diffuseColor.rgb = mix(c0, clamp(lum * uTint, 0., 1.), uMix * smoothstep(.16, .34, sat));`);
    };
    metalMat.needsUpdate = true;
  }

  // Гравировка: гладкий медальон на обороте, текст рисуем на холсте.
  const cnv = document.createElement("canvas"); cnv.width = cnv.height = 1024;
  const ctx = cnv.getContext("2d");
  const engr = new THREE.CanvasTexture(cnv); engr.colorSpace = THREE.SRGBColorSpace; engr.anisotropy = 8;
  const rough = new THREE.CanvasTexture(cnv);
  const medalMat = new THREE.MeshPhysicalMaterial({ map: engr, roughnessMap: rough, metalness: 1, roughness: 1, color: new THREE.Color("#e2c27e"), transparent: true, envMapIntensity: 2.2 });
  const medal = new THREE.Mesh(new THREE.CircleGeometry(0.0172, 96), medalMat);
  medal.position.set(0, 0, BACK_Z - 0.00012); medal.rotation.y = Math.PI;
  medalMat.polygonOffset = true; medalMat.polygonOffsetFactor = -2;
  model.add(medal);

  function drawEngraving(text) {
    const W = 1024;
    // фон: светлый = полированный металл (низкая шероховатость), тёмные буквы = матовая насечка
    ctx.fillStyle = "#f2efe8"; ctx.fillRect(0, 0, W, W);
    ctx.strokeStyle = "#8a7d66"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W * 0.46, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, W / 2, W * 0.435, 0, TAU); ctx.stroke();
    const words = text.split(/\s+/).filter(Boolean), lines = [];
    ctx.font = "120px Forum, Georgia, serif";
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > W * 0.72 && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    const n = Math.min(lines.length, 3), size = n > 2 ? 104 : 124;
    ctx.font = `${size}px Forum, Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = 0; i < n; i++) {
      const y = W / 2 + (i - (n - 1) / 2) * size * 1.12;
      ctx.fillStyle = "#fffaf0"; ctx.fillText(lines[i], W / 2 + 2, y + 3); // блик на краю резца
      ctx.fillStyle = "#2f281d"; ctx.strokeStyle = "#2f281d"; ctx.lineWidth = 3;
      ctx.fillText(lines[i], W / 2, y); ctx.strokeText(lines[i], W / 2, y);
    }
    engr.needsUpdate = true; rough.needsUpdate = true;
  }
  // шероховатость: из того же холста (светлое → гладко). Для этого яркость переворачиваем в шейдере.
  medalMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>",
      "float roughnessFactor = roughness;\nvec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );\nroughnessFactor = mix(.75, .34, texelRoughness.g);"); // сатиновый металл, буквы матовые
  };

  let text = "";
  const api = {
    resize,
    setMetal(m) {
      const to = new THREE.Color(...m.tint), medalTo = new THREE.Color(m.medal);
      if (reduce || !window.gsap) { tint.color.copy(to); tint.mix = m.mix; medalMat.color.copy(medalTo); return; }
      if (tint.mix === 0) tint.color.copy(to);
      const opts = { duration: 0.9, ease: "power2.inOut", onUpdate: () => (api.dirty = true) };
      gsap.to(tint.color, { r: to.r, g: to.g, b: to.b, ...opts });
      gsap.to(tint, { mix: m.mix, ...opts });
      gsap.to(medalMat.color, { r: medalTo.r, g: medalTo.g, b: medalTo.b, ...opts });
    },
    setEngraving(t) {
      text = t;
      const draw = () => { drawEngraving(text); api.dirty = true; };
      document.fonts ? document.fonts.load("120px Forum").then(draw, draw) : draw();
    },
    dirty: true,
    render(st, now) {
      // стрелки: настоящее время + «прокрутка дня»
      const sec = now.getSeconds() + Math.floor(now.getMilliseconds() / 166) * 0.166;
      const min = now.getMinutes() + sec / 60 + st.spin * 60;
      const hr = (now.getHours() % 12) + min / 60;
      // a0 — угол кончика в собственных координатах стрелки; поворот на rotation.z против часовой
      const set = (hand, clockAngle) => { if (hand) hand.rotation.z = hand.userData.a0 - clockAngle; };
      set(hands.s, (sec / 60) * TAU); set(hands.m, (min / 60) * TAU); set(hands.h, (hr / 12) * TAU);

      // глубина так, чтобы часы занимали st.f высоты экрана; центр — в (cx, cy)
      const halfTan = Math.tan((camera.fov * Math.PI) / 360);
      const depth = H_WORLD / (st.f * 2 * halfTan);
      const halfH = halfTan * depth, halfW = halfH * camera.aspect;
      pivot.position.set((st.cx * 2 - 1) * halfW, -(st.cy * 2 - 1) * halfH, camera.position.z - depth);
      pivot.rotation.set(st.rx, st.ry, st.rz);

      // медальон виден, только когда оборот смотрит на нас
      const facing = -Math.cos(st.ry) * Math.cos(st.rx);
      medalMat.opacity = THREE.MathUtils.smoothstep(facing, 0.55, 0.85);
      medal.visible = medalMat.opacity > 0.01;

      // ночью — больше света студии и контровой свет, чтобы золото не темнело
      scene.environmentIntensity = 1.1 + st.night * 0.45;
      key.intensity = 0.9 + st.night * 0.5;
      rim.intensity = st.night * 2.2; rim2.intensity = st.night * 1.2;
      if (sh) { sh.uniforms.uMix.value = tint.mix; }
      renderer.render(scene, camera);
      api.dirty = false;
    },
  };
  return api;
}
