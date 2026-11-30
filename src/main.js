import "@fontsource/unbounded/800.css";
import "@fontsource/playfair-display/600-italic.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./styles.css";
import { api } from "./api.js";
import { landscape, flowerSvg, peaksSvg } from "./art.js";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const state = {
  tab: "home",
  connected: false,
  running: false,
  subscription: "",
  node: null,
  nodes: [],
  mobile: false,
  busy: false,
  error: "",
  dragging: false,
};

const land = landscape();
const app = $("#app");
app.innerHTML =
  `<div class="scene" id="scene">${land.svg}</div>` +
  `<div class="bloom" id="bloom">${flowerSvg(104)}</div>` +
  `<div id="screen"></div>`;

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9H4z"/>',
  peaks: '<path d="M3 19l6-11 4 7 3-4 5 8z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
};

function nav() {
  const items = [["home", "Главная"], ["peaks", "Вершины"], ["settings", "Настройки"]];
  return (
    `<nav class="nav neu">` +
    items
      .map(
        ([id, label]) =>
          `<button class="tab${state.tab === id ? " on" : ""}" data-tab="${id}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${ICON[id]}</svg>${label}</button>`
      )
      .join("") +
    `</nav>`
  );
}

const meta = (a, b, c) =>
  `<div class="meta"><span><i class="sq"></i>${a}</span><span>${b}</span><span>${c}</span></div>`;
const cell = (k, v) => `<div><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`;
const short = (name) => (name.length > 11 ? name.slice(0, 10) + "…" : name);

function chipNodes() {
  const sel = state.nodes.find((n) => n.name === state.node);
  const rest = state.nodes
    .filter((n) => n !== sel)
    .sort((a, b) => (a.delay ?? 1e9) - (b.delay ?? 1e9));
  return [sel, ...rest].filter(Boolean).slice(0, land.peaks.length);
}

function slider() {
  const on = state.connected;
  const ready = state.running && state.nodes.length > 0;
  const label = state.busy
    ? "Подключаюсь…"
    : on
      ? "Онлайн — потяни назад"
      : ready
        ? "Потяни, чтобы туман рассеялся"
        : "Сначала добавь подписку";
  const aria = on ? "Отключить" : "Подключить";
  return (
    `<div class="track${on ? " on" : ""}" id="track">` +
    `<div class="fill" id="fill"></div>` +
    `<div class="label">${label}</div>` +
    `<button class="knob" id="knob" aria-label="${aria}" ${ready && !state.busy ? "" : "disabled"}>` +
    `<span><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#14181F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${on ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"}"/></svg></span>` +
    `</button></div>`
  );
}

function homeView() {
  const on = state.connected;
  const sel = state.nodes.find((n) => n.name === state.node);
  const nodes = chipNodes();
  const chips = nodes
    .map((n, i) => {
      const p = land.peaks[i];
      const isSel = n.name === state.node;
      const left = (p[0] / land.width) * 100;
      const top = ((p[1] - 70) / land.height) * 100;
      const lineTop = ((p[1] - 24) / land.height) * 100;
      const dotTop = ((p[1] - 4) / land.height) * 100;
      return (
        `<button class="chip${isSel ? " sel" : ""}" data-pick="${esc(n.name)}" style="left:${left}%;top:${top}%">` +
        `${isSel ? '<i class="sq"></i>' : ""}${esc(short(n.name))} ${n.delay ? n.delay + " ms" : "—"}</button>` +
        `<div class="stem" style="left:${left}%;top:${lineTop}%"></div>` +
        `<div class="dot${isSel ? " sel" : ""}" style="left:${left}%;top:${dotTop}%"></div>`
      );
    })
    .join("");
  const sub = on
    ? "Туман рассеивается."
    : state.nodes.length
      ? "Тишина — это скорость."
      : "Добавь подписку в настройках.";
  return (
    `<section class="home">` +
    `<div class="scene-space">` +
    `<div class="meta-wrap">${meta("FERN", "15/11/2026", on ? "FOG.CLEARING" : "FOG.THICK")}</div>` +
    `<div class="headline"><h1>${on ? "ONLINE" : "OFFLINE"}</h1><p class="serif">${sub}</p></div>` +
    chips +
    `</div>` +
    `<div class="sheet">` +
    slider() +
    `<div class="palette">PALETTE${["#1E4D35", "#2F6B4A", "#5F8A5E", "#A8C4A0", "#DCE8D8"].map((c) => `<i style="background:${c}"></i>`).join("")}</div>` +
    `<div class="info">${cell("NODE", sel ? sel.name : "—")}${cell("PROTO", sel ? sel.kind : "—")}${cell("PING", sel && sel.delay ? sel.delay + " ms" : "—")}${cell("STATE", on ? "ONLINE" : "OFFLINE")}</div>` +
    (state.mobile ? `<p class="note">На телефоне туннель появится в следующей версии: сейчас это только интерфейс.</p>` : "") +
    (state.error ? `<p class="err" role="alert">${esc(state.error)}</p>` : "") +
    nav() +
    `</div></section>`
  );
}

function peaksView() {
  const rows = state.nodes
    .map(
      (n, i) =>
        `<button class="row neu${n.name === state.node ? " sel" : ""}" data-node="${esc(n.name)}">` +
        `<span class="l"><span class="mono">${String(i + 1).padStart(2, "0")}</span><span><b>${esc(n.name)}</b><small>${esc(n.kind)}</small></span></span>` +
        `<span class="mono">${n.delay ? n.delay + " ms" : "—"}</span></button>`
    )
    .join("");
  return (
    `<section class="page">` +
    meta("FERN", "PEAKS", String(state.nodes.length)) +
    `<h2 class="big-serif">Peaks</h2>` +
    `<p class="serif">Чем выше вершина, тем быстрее узел.</p>` +
    `<div class="peaks-art">${peaksSvg(state.nodes, state.node)}</div>` +
    `<div class="rows">${rows || '<p class="note">Пока пусто. Добавь подписку в настройках.</p>'}</div>` +
    `<button class="pill neu" id="test"${state.running ? "" : " disabled"}>Проверить пинг</button>` +
    (state.error ? `<p class="err" role="alert">${esc(state.error)}</p>` : "") +
    nav() +
    `</section>`
  );
}

function settingsView() {
  return (
    `<section class="page">` +
    meta("FERN", "BASECAMP", "v0.1") +
    `<h2 class="big-serif">Camp</h2>` +
    `<p class="serif">Подписка и ядро.</p>` +
    `<label class="lbl" for="sub">Ссылка на подписку</label>` +
    `<input class="field" id="sub" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…" value="${esc(state.subscription)}" />` +
    `<button class="pill dark" id="save"${state.busy ? " disabled" : ""}>${state.busy ? "Запускаю ядро…" : "Сохранить"}</button>` +
    `<p class="note">Подходят подписки Clash/Mihomo и списки vless://, vmess://, trojan:// в base64. Ядро: Mihomo (GPL-3.0). Ссылка хранится только на этом устройстве.</p>` +
    (state.error ? `<p class="err" role="alert">${esc(state.error)}</p>` : "") +
    nav() +
    `</section>`
  );
}

// ---------- interaction ----------

function bindSlider() {
  const track = $("#track");
  const knob = $("#knob");
  const fill = $("#fill");
  if (!track || !knob) return;
  const range = () => Math.max(0, track.clientWidth - 52 - 12);
  const place = (p, anim) => {
    knob.style.transition = anim ? "transform .35s" : "none";
    fill.style.transition = anim ? "width .35s" : "none";
    knob.style.transform = `translateX(${p}px)`;
    fill.style.width = `${p + 58}px`;
  };
  place(state.connected ? range() : 0, false);

  let sx = 0;
  let base = 0;
  let pos = 0;
  let moved = 0;
  let drag = false;

  knob.addEventListener("pointerdown", (e) => {
    if (knob.disabled) return;
    drag = true;
    state.dragging = true;
    sx = e.clientX;
    base = state.connected ? range() : 0;
    pos = base;
    moved = 0;
    knob.setPointerCapture(e.pointerId);
  });
  knob.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - sx;
    moved = Math.max(moved, Math.abs(dx));
    pos = Math.min(range(), Math.max(0, base + dx));
    place(pos, false);
  });
  const end = async () => {
    if (!drag) return;
    drag = false;
    state.dragging = false;
    const r = range();
    const go = (!state.connected && pos > r * 0.8) || (state.connected && pos < r * 0.2);
    place(state.connected ? r : 0, true);
    if (go && moved > 8) await toggle();
  };
  knob.addEventListener("pointerup", end);
  knob.addEventListener("pointercancel", end);
  // Keyboard / screen reader: Enter or Space fires click with detail 0.
  knob.addEventListener("click", (e) => {
    if (e.detail === 0) toggle();
  });
}

async function toggle() {
  if (state.busy || !state.running) return;
  state.busy = true;
  state.error = "";
  render();
  try {
    if (state.connected) await api.disconnect();
    else await api.connect();
  } catch (e) {
    state.error = String(e);
  }
  state.busy = false;
  await refresh();
}

function bind() {
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => {
      state.tab = b.dataset.tab;
      state.error = "";
      render();
    };
  });
  document.querySelectorAll("[data-pick],[data-node]").forEach((b) => {
    b.onclick = async () => {
      try {
        await api.selectNode(b.dataset.pick || b.dataset.node);
      } catch (e) {
        state.error = String(e);
      }
      await refresh();
    };
  });
  const test = $("#test");
  if (test)
    test.onclick = async () => {
      test.disabled = true;
      test.textContent = "Проверяю…";
      try {
        await api.testDelays();
      } catch (e) {
        state.error = String(e);
      }
      await refresh();
    };
  const save = $("#save");
  if (save)
    save.onclick = async () => {
      const v = $("#sub").value.trim();
      state.subscription = v;
      state.busy = true;
      state.error = "";
      render();
      try {
        await api.saveSettings(v);
      } catch (e) {
        state.error = String(e);
      }
      state.busy = false;
      await refresh();
    };
  bindSlider();
}

let last = "";
function applyFog() {
  app.style.setProperty("--fog", state.connected ? ".55" : "1");
  app.style.setProperty("--veil", state.connected ? "0" : ".62");
}

function render() {
  app.dataset.tab = state.tab;
  applyFog();
  if (state.dragging) return;
  if (document.activeElement && document.activeElement.id === "sub") return;
  const key = JSON.stringify([state.tab, state.connected, state.running, state.node, state.nodes, state.busy, state.error, state.subscription, state.mobile]);
  if (key === last) return;
  last = key;
  $("#screen").innerHTML = state.tab === "home" ? homeView() : state.tab === "peaks" ? peaksView() : settingsView();
  bind();
}

async function refresh() {
  try {
    Object.assign(state, await api.state());
  } catch (e) {
    state.error = String(e);
  }
  render();
}

setInterval(() => {
  if (state.busy || state.dragging) return;
  if (state.subscription && (!state.nodes.length || state.tab === "peaks")) refresh();
}, 4000);

refresh();
