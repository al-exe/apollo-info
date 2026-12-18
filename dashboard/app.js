// The dashboard's shell: sign-in, the top bar (menu, light or dark, who's signed in), and loading each module the
// person may see. Plan: agent-hub/apollo/dashboard-mvp-plan-2026-12-17.md. Look: the "Line B" design (Alex,
// 2026-12-18; generators in apollo-canvas/gen/line.py and final.py). The API half is bot/dashboard/ in the apollo repo.
//
// A module is one file in modules/, named by its id, exporting:
//   export default { id, routes: { "<pattern>": async (main, params, ctx) => {...} }, badge?: async (ctx) => n }
// Patterns are paths after "#/", with {names}, e.g. "cases" or "requests/{case_id}". The first route is the module's
// menu entry, and its label comes from the API. A badge is a grey count beside it. The API decides what anyone may see;
// nothing here is a security check. Data from the API goes into the page with textContent only (h() below), never as HTML.

import config from "./config.js?v=2";

const TOKEN = "apollo.dashboard.token";
const THEME = "apollo.dashboard.theme";
const main = document.getElementById("main");
const menu = document.getElementById("menu");
const whoBox = document.getElementById("who");
const themeButton = document.getElementById("theme");
let me = null;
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

export async function api(method, path, body) {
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
    // Chrome blocks a public site from calling an address on a private network (the tailnet) until the person allows
    // "Local network access" for the site. The browser gives the page no way to tell that apart from being offline.
    throw new Error("Couldn't reach Apollo. Check your connection and try again. In Chrome, also allow Local "
      + "network access for this site: click the icon left of the address, then Site settings.");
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
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0f1113" : "#ffffff");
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
  me = null;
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
    ways = await api("GET", "/signin");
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
      await api("POST", "/signin/code", { email: input.value });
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
      await api("POST", "/signin/code", { email });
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
      signedIn(await api("POST", "/signin", { email, code: input.value }));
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
        signedIn(await api("POST", "/signin", { credential }));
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
    await api("POST", "/signout");
  } catch {}
  localStorage.removeItem(TOKEN);
  window.google?.accounts?.id?.disableAutoSelect();
  location.hash = "";
  signInPage();
}

// ---- who's signed in: their first name, and a menu with sign-out

function drawWho(user) {
  const name = user.name || user.email;
  const role = { admin: "Admin", operator: "Apollo's team", landlord: "Landlord" }[user.role] || "";
  const panel = h("div", { class: "who-menu", id: "who-menu", hidden: true },
    h("span", { class: "name" }, name),
    user.name && h("span", { class: "email" }, user.email),
    role && h("span", { class: "email" }, role),
    h("button", { type: "button", onclick: signOut }, "Sign out"),
    h("a", { href: "../docs/dashboard.html" }, "How the dashboard works"),
    h("a", { href: "../privacy.html" }, "Privacy Policy"),
    h("a", { href: "../support.html" }, "Help and contact"));
  const button = h("button", { type: "button", class: "avatar", "aria-label": `Signed in as ${name}`, "aria-expanded": "false",
    "aria-controls": "who-menu", onclick: (e) => {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    } }, name.includes("@") ? name : name.trim().split(/\s+/)[0]);
  document.addEventListener("click", (e) => { if (!whoBox.contains(e.target)) closeWho(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeWho(); });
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

async function start(who) {
  me = who;
  document.body.classList.remove("signed-out");
  for (const m of who.modules) {
    if (!/^[a-z_]+$/.test(m.id) || loaded.has(m.id)) continue;
    loaded.set(m.id, (await import(`./modules/${m.id}.js?v=5`)).default);
  }
  menu.replaceChildren(...who.modules.filter((m) => loaded.has(m.id)).map((m) =>
    h("a", { href: `#/${Object.keys(loaded.get(m.id).routes)[0]}`, "data-module": m.id }, m.label,
      h("span", { class: "badge", hidden: true }))));
  menu.hidden = false;
  drawWho(who.user);
  for (const [id, mod] of loaded) {
    if (mod.badge) mod.badge(ctx()).then((n) => setBadge(id, n)).catch(() => {});
  }
  route();
}

function ctx() {
  return { api, h, icon, me, setBadge, wide: wide.matches };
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

async function route() {
  if (!me) return;
  closeWho();
  const mine = ++routing;
  const path = location.hash.replace(/^#\/?/, "");
  for (const [id, mod] of loaded) {
    for (const [pattern, render] of Object.entries(mod.routes)) {
      const params = match(pattern, path);
      if (!params) continue;
      const owner = mod.menuOf?.(pattern) || id;
      for (const a of menu.querySelectorAll("a")) {
        if (a.dataset.module === owner) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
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
  const first = loaded.values().next().value;
  if (first) location.replace(`#/${Object.keys(first.routes)[0]}`);
  else show(h("p", { class: "note" }, "There's nothing here for your account yet."));
}

// A computer shows the list and one case or property side by side; a phone, one at a time. Same width as the CSS.
const wide = window.matchMedia("(min-width: 900px)");
wide.addEventListener("change", route);
window.addEventListener("hashchange", route);

(async () => {
  if (!localStorage.getItem(TOKEN)) return signInPage();
  try {
    start(await api("GET", "/me"));
  } catch (e) {
    if (e.message !== "signed out") show(h("p", { class: "error page-error", role: "alert" }, e.message));
  }
})();
