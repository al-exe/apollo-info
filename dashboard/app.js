// The dashboard's shell: sign-in, the menu, and loading each module the person may see.
// Plan: agent-hub/apollo/dashboard-mvp-plan-2026-12-17.md. The API half is bot/dashboard/ in the apollo repo.
//
// A module is one file in modules/, named by its id, exporting:
//   export default { id, label, routes: { "<pattern>": async (main, params, ctx) => {...} } }
// Patterns are paths after "#/", with {names}, e.g. "properties" or "properties/{pid}". The first route is the
// module's menu entry. The API decides what anyone may see; nothing here is a security check.
// Data from the API goes into the page with textContent only (h() below), never as HTML.

import config from "./config.js?v=2";

const TOKEN = "apollo.dashboard.token";
const main = document.getElementById("main");
const menu = document.getElementById("menu");
let me = null;
const loaded = new Map();

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

function show(...nodes) {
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
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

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

async function signInPage(message = "") {
  me = null;
  menu.hidden = true;
  const button = h("div", { id: "google-button" });
  const error = h("p", { class: "dash-error", role: "alert" }, message);
  show(h("section", { class: "dash-signin" },
    h("h1", {}, "Sign in"),
    h("p", { class: "lede" }, "For landlords and Apollo's team. Use the Google account you gave Apollo."),
    button, error));
  if (!config.googleClientId) {
    error.textContent = "Sign-in isn't set up yet.";
    return;
  }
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
        const out = await api("POST", "/signin", { credential });
        localStorage.setItem(TOKEN, out.token);
        start(out);
      } catch (e) {
        error.textContent = e.message;
      }
    },
  });
  google.accounts.id.renderButton(button, { theme: "outline", size: "large", shape: "pill", text: "signin_with" });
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

// ---- modules and routes

async function start(who) {
  me = who;
  for (const m of who.modules) {
    if (!/^[a-z_]+$/.test(m.id) || loaded.has(m.id)) continue;
    loaded.set(m.id, (await import(`./modules/${m.id}.js?v=2`)).default);
  }
  menu.replaceChildren(
    ...who.modules.filter((m) => loaded.has(m.id)).map((m) =>
      h("a", { href: `#/${Object.keys(loaded.get(m.id).routes)[0]}`, "data-module": m.id }, m.label)),
    h("span", { class: "dash-who" }, who.user.name || who.user.email),
    h("button", { type: "button", onclick: signOut }, "Sign out"));
  menu.hidden = false;
  route();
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

async function route() {
  if (!me) return;
  const path = location.hash.replace(/^#\/?/, "");
  for (const [id, mod] of loaded) {
    for (const [pattern, render] of Object.entries(mod.routes)) {
      const params = match(pattern, path);
      if (!params) continue;
      for (const a of menu.querySelectorAll("a")) {
        if (a.dataset.module === id) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      }
      show(h("p", { class: "dash-loading" }, "Loading…"));
      try {
        await render(main, params, { api, h, me });
      } catch (e) {
        if (e.message !== "signed out") show(h("p", { class: "dash-error", role: "alert" }, e.message));
      }
      return;
    }
  }
  const first = loaded.values().next().value;
  if (first) location.hash = `#/${Object.keys(first.routes)[0]}`;
  else show(h("p", { class: "dash-note" }, "There's nothing here for your account yet."));
}

window.addEventListener("hashchange", route);

(async () => {
  if (!localStorage.getItem(TOKEN)) return signInPage();
  try {
    start(await api("GET", "/me"));
  } catch (e) {
    if (e.message !== "signed out") show(h("p", { class: "dash-error", role: "alert" }, e.message));
  }
})();
