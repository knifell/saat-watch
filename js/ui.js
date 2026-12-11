// Интерфейс без 3D: металл, гравировка, форма. Работает, даже если WebGL не запустился.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const METALS = [
  { n: "Золото", c: "#c9a25a", tint: [1, 1, 1], mix: 0, medal: "#e2c27e", price: "18 000" },
  { n: "Серебро", c: "#c9ced2", tint: [1.62, 1.66, 1.72], mix: 1, medal: "#d9dde1", price: "14 000" },
  { n: "Розовое золото", c: "#d6a08c", tint: [1.9, 1.32, 1.18], mix: 1, medal: "#e6b4a2", price: "19 500" },
  { n: "Воронёная сталь", c: "#28344a", tint: [0.18, 0.26, 0.42], mix: 1, medal: "#4a5d80", price: "16 000" },
];

export function initUI({ onMetal, onEngrave }) {
  /* металл */
  const box = $("#metals");
  box.innerHTML = METALS.map((m, i) => `<button type="button" class="metal" role="radio" aria-checked="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-i="${i}"><i style="background:${m.c}"></i>${m.n}</button>`).join("");
  const pick = (i) => {
    $$(".metal", box).forEach((b, j) => { b.setAttribute("aria-checked", j === i); b.tabIndex = j === i ? 0 : -1; });
    $("#metalName").textContent = METALS[i].n;
    $("#metalPrice").textContent = METALS[i].price;
    onMetal(METALS[i]);
  };
  box.addEventListener("click", (e) => { const b = e.target.closest(".metal"); if (b) pick(+b.dataset.i); });
  box.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const cur = $$(".metal", box).findIndex((b) => b.getAttribute("aria-checked") === "true");
    const n = (cur + d + METALS.length) % METALS.length;
    pick(n); $$(".metal", box)[n].focus();
  });

  /* гравировка: что пишете — то на обороте часов, и это же попадает в форму */
  const engrave = $("#engrave"), formText = $("#f-text");
  const send = () => { const t = engrave.value.trim() || engrave.placeholder; onEngrave(t); if (!formText.dataset.touched) formText.value = engrave.value.trim(); };
  engrave.addEventListener("input", send);
  formText.addEventListener("input", () => (formText.dataset.touched = "1"));
  send();

  /* форма (демо) */
  const form = $("#form");
  const F = { name: $("#f-name"), phone: $("#f-phone") };
  form.addEventListener("input", (e) => {
    const k = e.target === F.name ? "name" : e.target === F.phone ? "phone" : null;
    if (k) { e.target.removeAttribute("aria-invalid"); $("#e-" + k).textContent = ""; }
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
    form.reset(); delete formText.dataset.touched;
  });

  /* ссылка «к записи»: переводим фокус на первое поле */
  $$('a[href="#visit"]').forEach((a) => a.addEventListener("click", () => setTimeout(() => F.name.focus({ preventScroll: true }), 900)));
}
