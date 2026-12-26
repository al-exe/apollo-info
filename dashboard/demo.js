// Demo mode: the live dashboard, pointed at the practice home on OMEN instead of the real one (Alex, 2026-12-23): made-up homes and
// people, the real code, pretend phones. The server passes the calls on (bot/dashboard/modules/practice.py in the apollo repo), for
// admins only: it decides that, not this page. Here is only whether it's on, as whom the admin looks, and where a call then goes.

export const KEY = "apollo.dashboard.demo";
export const MODULE = "practice";   // in an admin's /me when the server has demo mode
export const ROLES = { admin: "Admin", landlord: "Landlord", operator: "Operator" };

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}
const write = (role) => localStorage.setItem(KEY, JSON.stringify({ on: true, role }));

export const isOn = () => !!read()?.on;
export const role = () => (ROLES[read()?.role] ? read().role : "admin");
export const turnOn = () => write("admin");
export const leave = () => localStorage.removeItem(KEY);
export function setRole(r) {
  if (ROLES[r]) write(r);
}

// Where a page's call goes in demo mode: the pretend phones, or the made-up dashboard as the role chosen.
export const path = (p) => (p.startsWith("/phones/") ? `/practice${p}` : `/practice/as/${role()}${p}`);

// A new conversation counts its requests from the same number again (90001 up), so what the Desk kept for the old ones goes.
export function forgetDrafts() {
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) if (/^apollo\.dashboard\.(desk|request)\.(draft|tab)\.9\d{4}\b/.test(key)) store.removeItem(key);
  }
}
