// The dashboard's shell: sign-in, the top bar (menu, light or dark, who's signed in), and loading each module the
// person may see. Plan: agent-hub/apollo/dashboard-mvp-plan-2026-12-17.md. Look: the refresh (Alex, 2026-12-21; see
// dashboard.css), after the "Line B" design (2026-12-18). The API half is bot/dashboard/ in the apollo repo.
//
// A module is one file in modules/, named by its id, exporting:
//   export default { id, routes: { "<pattern>": async (main, params, ctx) => {...} }, badge?: async (ctx) => n }
// Patterns are paths after "#/", with {names}, e.g. "cases" or "requests/{case_id}". The first route is the module's
// menu entry, and its label comes from the API. A badge is a grey count beside it. The API decides what anyone may see;
// nothing here is a security check. Data from the API goes into the page with textContent only (h() below), never as HTML.

import config from "./config.js?v=3";
import * as demo from "./demo.js?v=3";

const TOKEN = "apollo.dashboard.token";
const THEME = "apollo.dashboard.theme";
const main = document.getElementById("main");
const menu = document.getElementById("menu");
const whoBox = document.getElementById("who");
const themeButton = document.getElementById("theme");
const HOMES = "apollo.dashboard.homes";
let me = null;     // who the page is drawn for: in demo mode, the admin as the role they chose
let real = null;   // who is really signed in (/me): only this decides whether demo mode and the home picker are offered
let trouble = null;   // why demo mode has nothing to show, if it hasn't
let gen = 0;       // goes up whenever who or what the page shows changes: a page drawn before may call nothing after
const loaded = new Map();

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false && c !== "") el.append(c instanceof Node ? c : String(c));
  return el;
}

// Icons, drawn here (no HTML strings)
export function icon(name) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", name === "back" || name === "send" ? "2" : "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const shapes = {
    sun: [["circle", { cx: 12, cy: 12, r: 4 }], ["path", { d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" }]],
    moon: [["path", { d: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" }]],
    back: [["path", { d: "M15 5l-7 7 7 7" }]],
    pencil: [["path", { d: "M4 20h4L19 9l-4-4L4 16z" }]],
    send: [["path", { d: "M12 19V5M5 12l7-7 7 7" }]],
    list: [["rect", { x: 3, y: 4.5, width: 18, height: 15, rx: 2.5 }], ["path", { d: "M9 4.5v15" }]],
    expand: [["path", { d: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" }]],
    collapse: [["path", { d: "M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7" }]],
    down: [["path", { d: "M6 9l6 6 6-6" }]],
    stop: [["rect", { x: 7, y: 7, width: 10, height: 10, rx: 1.5, fill: "currentColor" }]],
  }[name];
  for (const [tag, attrs] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}

function show(...nodes) {
  main.className = "";
  main.replaceChildren(...nodes);
}

// Every call the modules make. In demo mode (a real admin only) it goes to the made-up homes instead of the real ones: the
// server passes it on (demo.js). The admin's home picker then narrows what the lists show.
export async function api(method, path, body) {
  const mine = gen;
  const data = await call(method, inDemo() ? demo.path(path) : path, body);
  if (mine !== gen) throw new Error("signed out");   // an answer that arrived after a switch: shown nowhere
  return narrow(method, path, data);
}

async function call(method, path, body) {
  const token = localStorage.getItem(TOKEN);
  let res;
  try {
    res = await fetch(config.api + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    throw new Error("Couldn't reach Apollo. Check your connection and try again in a minute.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/signin") {
    localStorage.removeItem(TOKEN);
    signInPage("Please sign in again.");
    throw new Error("signed out");
  }
  if (!res.ok) {
    const e = new Error(data.error || "Something went wrong.");
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

// ---- light or dark (theme.js set it before the page drew)

function drawTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  themeButton.replaceChildren(icon(dark ? "sun" : "moon"));
  themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#151a20" : "#ffffff");
}
themeButton.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME, next); } catch {}
  drawTheme();
});
drawTheme();

// ---- sign-in

function loadGoogle() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = h("script", { src: "https://accounts.google.com/gsi/client", async: true });
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load Google sign-in."));
    document.head.append(s);
  });
}

// Two ways in: Google's button, and for someone without a Google account, a 6-digit code sent to their email. The
// API says which are set up (GET /signin); either way, only emails on Apollo's access list get in.
async function signInPage(message = "") {
  me = real = null;
  gen += 1;
  drawStrip();
  menu.hidden = true;
  whoBox.hidden = true;
  document.body.classList.add("signed-out");
  const error = h("p", { class: "error", role: "alert" }, message);
  const logo = document.querySelector(".bar .logo svg").cloneNode(true);
  const section = h("section", { class: "signin" },
    h("h1", { class: "logo" }, logo, h("span", { class: "vh" }, "Apollo: sign in")),
    h("p", {}, "Sign in to see your cases and properties. Use the email you gave Apollo."));
  show(section);
  let ways = { google: Boolean(config.googleClientId), email: false };
  try {
    ways = await call("GET", "/signin");
  } catch (e) {
    error.textContent = e.message;
  }
  const useGoogle = Boolean(ways.google && config.googleClientId);
  if (!useGoogle && !ways.email) {
    if (!error.textContent) error.textContent = "Sign-in isn't set up yet.";
    section.append(error);
    return;
  }
  const button = useGoogle && h("div", { id: "google-button" });
  const byEmail = ways.email && h("div", { class: "by-email" });
  section.append(...[button, useGoogle && byEmail && h("p", { class: "or" }, h("span", {}, "or")), byEmail, error]
    .filter(Boolean));
  if (byEmail) emailStep(byEmail, error, !useGoogle);
  if (useGoogle) googleButton(button, error);
}

const signedIn = (out) => {
  localStorage.setItem(TOKEN, out.token);
  start(out);
};

function emailStep(box, error, only, email = "") {
  const input = h("input", { class: "input", id: "signin-email", type: "email", autocomplete: "email",
    autocapitalize: "off", spellcheck: "false", required: true, value: email });
  const send = h("button", { type: "submit", class: only ? "primary" : "secondary" }, "Email me a code");
  box.replaceChildren(h("form", { class: "field", onsubmit: async (ev) => {
    ev.preventDefault();
    error.textContent = "";
    send.disabled = true;
    try {
      await call("POST", "/signin/code", { email: input.value });
      codeStep(box, error, only, input.value.trim());
    } catch (e) {
      error.textContent = e.message;
      send.disabled = false;
    }
  } }, h("label", { for: "signin-email" }, "Email"), input, send));
}

function codeStep(box, error, only, email) {
  const input = h("input", { class: "input", id: "signin-code", inputmode: "numeric", autocomplete: "one-time-code",
    pattern: "[0-9 ]{6,7}", maxlength: "7", required: true });
  const go = h("button", { type: "submit", class: "primary" }, "Sign in");
  const again = h("button", { type: "button", class: "link small", onclick: async () => {
    error.textContent = "";
    try {
      await call("POST", "/signin/code", { email });
      sent.textContent = `A new code is on its way to ${email}, if it has access. Codes sent before it stop working.`;
    } catch (e) {
      error.textContent = e.message;
    }
  } }, "Send a new code");
  const sent = h("p", { class: "hint" }, `If ${email} has access to Apollo, a 6-digit code is on its way. `
    + "It works once, for 10 minutes. It can take a minute, and may land in spam.");
  box.replaceChildren(h("form", { class: "field", onsubmit: async (ev) => {
    ev.preventDefault();
    error.textContent = "";
    go.disabled = true;
    try {
      signedIn(await call("POST", "/signin", { email, code: input.value }));
    } catch (e) {
      error.textContent = e.message;
      go.disabled = false;
      input.select();
    }
  } }, sent, h("label", { for: "signin-code" }, "Code"), input, go,
  h("div", { class: "more" }, again, h("button", { type: "button", class: "link small quiet",
    onclick: () => { error.textContent = ""; emailStep(box, error, only, email); } }, "Use another email"))));
  input.focus();
}

async function googleButton(button, error) {
  try {
    await loadGoogle();
  } catch (e) {
    error.textContent = e.message;
    return;
  }
  google.accounts.id.initialize({
    client_id: config.googleClientId,
    callback: async ({ credential }) => {
      error.textContent = "";
      try {
        signedIn(await call("POST", "/signin", { credential }));
      } catch (e) {
        error.textContent = e.message;
      }
    },
  });
  // Google draws its own button; the nearest it offers to the design's: blue, square-cornered, the full width.
  google.accounts.id.renderButton(button, { theme: "filled_blue", size: "large", shape: "rectangular", text: "signin_with",
    width: Math.min(400, button.clientWidth || 334) });
}

async function signOut() {
  try {
    await call("POST", "/signout");
  } catch {}
  demo.leave();
  localStorage.removeItem(TOKEN);
  window.google?.accounts?.id?.disableAutoSelect();
  location.hash = "";
  signInPage();
}

// ---- demo mode and the home picker, for admins only (Alex, 2026-12-21). Landlords stay landlords and operators
// operators: neither is offered. The picker filters what the page shows; what each person may see is still the API's.

const isAdmin = () => real?.user?.role === "admin";
const hasDemo = () => isAdmin() && real.modules.some((m) => m.id === demo.MODULE);
const inDemo = () => hasDemo() && demo.isOn();

// Who the page is drawn for, and their menu. In demo mode the menu is the made-up dashboard's own, for the role chosen.
// Its Phones page is retired for now (Alex, 2026-12-25): add PHONES to the menu to bring it back. Its old address leads to the first page.
const PHONES = null;   // { id: "phones", label: "Phones" }
async function shown() {
  if (!inDemo()) return { ...real, modules: real.modules.filter((m) => m.id !== demo.MODULE) };
  const user = { ...real.user, role: demo.role() };
  try {
    const { modules } = await call("GET", demo.path("/me"));
    return { user, modules: [...modules, PHONES].filter(Boolean) };
  } catch (e) {
    return { user, modules: [], trouble: e };
  }
}

function picked() {
  try {
    return JSON.parse(localStorage.getItem(HOMES) || "{}")[inDemo() ? "demo" : "real"] || null;
  } catch {
    return null;
  }
}

function pick(ids) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(HOMES) || "{}"); } catch {}
  all[inDemo() ? "demo" : "real"] = ids && ids.length ? ids : null;
  localStorage.setItem(HOMES, JSON.stringify(all));
}

// The lists, narrowed to the homes picked. A pick that matches none of them (a home no longer there) narrows nothing.
function narrow(method, path, data) {
  const only = method === "GET" && isAdmin() && picked();
  if (!only || !Array.isArray(data?.properties) || !data.properties.some((p) => only.includes(p.id))) return data;
  const out = { ...data, properties: data.properties.filter((p) => only.includes(p.id)) };
  if (path === "/cases") out.cases = data.cases.filter((c) => only.includes(c.property?.id));
  return out;
}

// Something changed who or what the page shows: draw it all again. A request or home that was open may not be there
// any more (demo and real ones differ, or it isn't among the homes picked): back to the list, which opens one that is.
function redraw({ keepMenu = false } = {}) {
  gen += 1;
  for (const mod of loaded.values()) mod.forget?.();
  if (!real) return;   // signed out: the sign-in page stays
  const back = { requests: "#/cases", knowledge: "#/knowledge", desk: "#/desk" }[location.hash.match(/^#\/(requests|knowledge|desk)\/./)?.[1]];
  if (keepMenu) keepWhoUntil = Date.now() + 2000;   // the list may move on to one of its own pages: the menu stays open
  else show(h("p", { class: "loading" }, "Loading…"));
  if (back) location.replace(back);   // its hashchange also closes any open sheet (a note, a status change)
  if (keepMenu) {
    badges();
    if (!back) route({ keepMenu });
  } else {
    me = null;   // no page is drawn until it's known what this one may show
    start(real);
  }
}

function drawStrip() {
  document.querySelector(".demo-strip")?.remove();
  document.body.classList.toggle("demo", inDemo());
  if (!inDemo()) return;
  const says = h("p", { role: "status" }, "Demo mode");
  const again = h("button", { type: "button", onclick: async () => {
    const mine = gen;
    again.disabled = true;
    says.textContent = "Starting over…";
    try {
      await call("POST", demo.path("/phones/new"));
      demo.forgetDrafts();
    } catch (e) {
      if (mine === gen) says.textContent = e.message;
      again.disabled = false;
      return;
    }
    if (mine === gen) redraw();
  } }, "Reset demo");
  document.querySelector(".bar").after(h("aside", { class: "demo-strip", "aria-label": "Demo mode" }, says, again,
    h("button", { type: "button", "aria-label": "Leave demo", onclick: () => { demo.leave(); redraw(); } }, "Leave",
      h("span", { class: "wide-only" }, " demo"))));
}

function adminControls() {
  const mine = gen;
  const toggle = hasDemo() && h("button", { type: "button", class: "demo-toggle", "aria-pressed": String(inDemo()), onclick: () => {
    if (inDemo()) demo.leave();
    else demo.turnOn();
    redraw();
  } }, inDemo() ? "Demo mode: on" : "Demo mode");
  const seeAs = inDemo() && h("div", { class: "see-as", role: "group", "aria-labelledby": "see-as" },
    h("span", { class: "label", id: "see-as" }, "See as"),
    Object.entries(demo.ROLES).map(([r, label]) => h("button", { type: "button", "data-role": r,
      "aria-pressed": String(demo.role() === r), onclick: () => { demo.setRole(r); redraw(); } }, label)));
  const homes = h("fieldset", { class: "homes" }, h("legend", {}, "Homes"));
  call("GET", inDemo() ? demo.path("/knowledge") : "/knowledge")
    .then(({ properties }) => {
      if (mine !== gen) return;   // the picks of the made-up homes and the real ones are kept apart
      const ids = properties.map((p) => p.id);
      const now = (picked() || []).filter((id) => ids.includes(id));
      pick(now);
      const all = h("input", { type: "checkbox", id: "home-all", checked: !now.length });
      const boxes = properties.map((p) => h("input", { type: "checkbox", name: "home", value: p.id, checked: now.includes(p.id) }));
      const changed = () => {
        const on = boxes.filter((b) => b.checked).map((b) => b.value);
        all.checked = !on.length;
        pick(on);
        redraw({ keepMenu: true });
      };
      all.addEventListener("change", () => {
        if (!all.checked) { all.checked = true; return; }   // "All homes" goes off by ticking a home
        boxes.forEach((b) => { b.checked = false; });
        changed();
      });
      boxes.forEach((b) => b.addEventListener("change", changed));
      homes.append(h("label", {}, all, "All homes"), ...properties.map((p, i) => h("label", {}, boxes[i], p.name)));
    })
    .catch(() => homes.remove());
  return h("div", { class: "admin-tools" }, toggle, seeAs, homes);
}

// ---- who's signed in: their first name, and a menu with sign-out

let whoWired = false;
let keepWhoUntil = 0;   // till then, moving the page leaves the name menu open (the home picker moved it)
function drawWho(user) {
  const name = user.name || user.email;
  const role = { admin: "Admin", operator: "Apollo's team", landlord: "Landlord" }[user.role] || "";
  const panel = h("div", { class: "who-menu", id: "who-menu", hidden: true },
    h("span", { class: "name" }, name),
    user.name && h("span", { class: "email" }, user.email),
    role && h("span", { class: "email" }, role),
    isAdmin() && adminControls(),
    h("button", { type: "button", onclick: signOut }, "Sign out"),
    h("a", { href: "../docs/dashboard" }, "How the dashboard works"),
    h("a", { href: "../privacy" }, "Privacy Policy"),
    h("a", { href: "../support" }, "Help and contact"));
  const button = h("button", { type: "button", class: "avatar", "aria-label": `Signed in as ${name}`, "aria-expanded": "false",
    "aria-controls": "who-menu", onclick: (e) => {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    } }, name.includes("@") ? name : name.trim().split(/\s+/)[0]);
  if (!whoWired) {
    whoWired = true;
    document.addEventListener("click", (e) => { if (!whoBox.contains(e.target)) closeWho(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeWho(); });
  }
  whoBox.replaceChildren(button, panel);
  whoBox.hidden = false;
}

// ---- modules, the menu and routes

export function setBadge(id, n) {
  const badge = menu.querySelector(`a[data-module="${id}"] .badge`);
  if (!badge) return;
  badge.textContent = n > 0 ? String(n) : "";
  badge.hidden = !(n > 0);
  badge.setAttribute("aria-label", n > 0 ? `, ${n} need you` : "");
}

// `who` is the real /me answer; the page is drawn for shown(): the same, or in demo the role chosen.
async function start(who) {
  real = who;
  gen += 1;
  if (demo.isOn() && !isAdmin()) demo.leave();   // someone else signed in on this device
  const mine = gen;
  const now = await shown();
  if (mine !== gen) return;   // switched again, or signed out, meanwhile
  me = now;
  trouble = now.trouble || null;
  document.body.classList.remove("signed-out");
  for (const m of me.modules) {
    if (!/^[a-z_]+$/.test(m.id) || loaded.has(m.id)) continue;
    try {
      loaded.set(m.id, (await import(`./modules/${m.id}.js?v=31`)).default);
    } catch (e) {
      // A module the server lists that this page can't load (the server is newer than the page) is left out, not the whole menu.
      console.error(`The ${m.id} module didn't load, so it's left out of the menu.`, e);
    }
  }
  if (mine !== gen) return;
  menu.replaceChildren(...me.modules.filter((m) => loaded.has(m.id)).map((m) =>
    h("a", { href: `#/${Object.keys(loaded.get(m.id).routes)[0]}`, "data-module": m.id }, m.label,
      h("span", { class: "badge", hidden: true }))));
  menu.hidden = false;
  drawWho(me.user);
  drawStrip();
  badges();
  route();
}

// The counts in the menu, read again: the phones changed what's on the other pages.
function recount() {
  for (const [id, mod] of loaded) if (id !== "phones") mod.forget?.();
  badges();
}

function badges() {
  for (const [id, mod] of loaded) {
    if (mod.badge && me.modules.some((m) => m.id === id)) mod.badge(ctx()).then((n) => setBadge(id, n)).catch(() => {});
  }
}

// A page's calls go through its own ctx: after any switch (demo on or off, See as, Reset, homes, sign-out) they're
// refused, so a page still on screen from before can't send anything to the wrong place (the real server, a real case).
function ctx() {
  const mine = gen;
  const guarded = (method, path, body) => (mine === gen ? api(method, path, body) : Promise.reject(new Error("signed out")));
  return { api: guarded, h, icon, me, setBadge, recount: () => { if (mine === gen) recount(); }, wide: wide.matches };
}

function match(pattern, path) {
  const want = pattern.split("/"), got = path.split("/");
  if (want.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith("{")) params[want[i].slice(1, -1)] = decodeURIComponent(got[i]);
    else if (want[i] !== got[i]) return null;
  }
  return params;
}

let routing = 0;
function closeWho() {
  const panel = document.getElementById("who-menu");
  if (panel && !panel.hidden) {
    panel.hidden = true;
    whoBox.querySelector(".avatar")?.setAttribute("aria-expanded", "false");
  }
}

async function route(opts) {
  if (!me) return;
  if (!opts?.keepMenu && Date.now() > keepWhoUntil) closeWho();
  const mine = ++routing;
  if (trouble) {
    return show(h("div", { class: "page" }, h("p", { class: "error", role: "alert" }, trouble.message),
      h("div", {}, h("button", { type: "button", class: "secondary small", onclick: () => redraw() }, "Try again"))));
  }
  const path = location.hash.replace(/^#\/?/, "");
  for (const [id, mod] of loaded) {
    if (!me.modules.some((m) => m.id === id)) continue;
    for (const [pattern, render] of Object.entries(mod.routes)) {
      const params = match(pattern, path);
      if (!params) continue;
      const owner = mod.menuOf?.(pattern) || id;
      for (const a of menu.querySelectorAll("a")) {
        if (a.dataset.module === owner) {
          a.setAttribute("aria-current", "page");
          menu.scrollLeft = a.offsetLeft - menu.offsetLeft - 40;   // on a phone the menu may not fit: the open one is in view
        } else a.removeAttribute("aria-current");
      }
      if (!main.querySelector(".pane-list")) show(h("p", { class: "loading" }, "Loading…"));
      try {
        await render(main, params, { ...ctx(), stale: () => mine !== routing });
      } catch (e) {
        if (e.message !== "signed out" && mine === routing) show(h("p", { class: "error page-error", role: "alert" }, e.message));
      }
      if (mine === routing) document.title = `${(main.querySelector(".pane-content h1") || main.querySelector("h1"))?.textContent || "Dashboard"} | Apollo`;
      return;
    }
  }
  const first = me.modules.map((m) => loaded.get(m.id)).find(Boolean);
  if (first) location.replace(`#/${Object.keys(first.routes)[0]}`);
  else show(h("p", { class: "note" }, "There's nothing here for your account yet."));
}

// A computer shows the list and one case or property side by side; a phone, one at a time. Same width as the CSS.
const wide = window.matchMedia("(min-width: 900px)");
wide.addEventListener("change", route);
window.addEventListener("hashchange", route);
// Demo mode turned on or off in another tab: this one follows.
window.addEventListener("storage", (e) => { if (e.key === demo.KEY || e.key === null) redraw(); });

(async () => {
  if (!localStorage.getItem(TOKEN)) return signInPage();
  try {
    await start(await call("GET", "/me"));
  } catch (e) {
    if (e.message !== "signed out") show(h("p", { class: "error page-error", role: "alert" }, e.message));
  }
})();
