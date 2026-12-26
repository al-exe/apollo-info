// Properties: what Apollo knows about each home, which it tells tenants who ask. The design's "tell Apollo, it sorts the
// details" (Alex, 2026-12-17), in the Desk's look (Alex, 2026-12-25): a box for the landlord to add, change or remove
// details in their own words, at the bottom. Each heading is one block of text,
// editable by hand, never deleted by hand (Alex, 2026-12-17), in a box of its own (side by side on a computer). Apollo adds to a section, or changes the words it quotes;
// what it would change or take out is shown first and waits for a yes. "Undo last edit" is always there while there's
// one to undo, and again for the one before. On a computer the properties are listed on the left.
//
// The API half is bot/dashboard/modules/knowledge.py in the apollo repo: who may read and edit, the warnings (a code
// in a section tenants are told), the model that sorts, and the kept versions behind Undo.

import { fit, grow, keyboard, minimize } from "../parts.js?v=1";

const PROPERTY = "apollo.dashboard.knowledge.property", LIST = "apollo.dashboard.knowledge.list";

async function list(main, params, { api }) {
  const { properties } = await api("GET", "/knowledge");
  const saved = sessionStorage.getItem(PROPERTY);
  const p = properties.find((x) => x.id === saved) || properties[0];
  if (p) location.replace(`#/knowledge/${encodeURIComponent(p.id)}`);
  else main.replaceChildren(Object.assign(document.createElement("p"), { className: "note", textContent: "No properties yet." }));
}

async function doc(main, { pid }, ctx) {
  const { api, h } = ctx;
  const [{ properties }, d, open] = await Promise.all([api("GET", "/knowledge"), api("GET", `/knowledge/${encodeURIComponent(pid)}`),
    ctx.wide ? api("GET", "/properties").catch(() => null) : null]);
  if (ctx.stale()) return;
  sessionStorage.setItem(PROPERTY, pid);

  let editing = null;     // the section being edited
  let banner = null;      // {text, kind?, warnings?, confirm?, retry?}
  let fresh = null;       // the section just changed, to show where it went
  let busy = false;

  const filters = properties.length > 1 && h("div", { class: "filters phone-only", role: "group", "aria-label": "Property" },
    properties.map((p) => h("button", { type: "button", "aria-pressed": String(p.id === pid),
      onclick: () => { if (p.id !== pid) location.hash = `#/knowledge/${encodeURIComponent(p.id)}`; } }, p.name)));
  const body = h("div", { class: "sections" });
  const notice = h("div", { class: "notice", "aria-live": "polite" });   // what was saved, with Undo

  // After a save: the new version, and what to say.
  function saved(out) {
    const before = d.sections.map((s) => `${s.heading}\n${s.block}`);
    d.sections = out.sections;
    d.version = out.version;
    d.last_edit = out.last_edit;
    editing = null;
    banner = { text: out.said || "Saved." };
    fresh = d.sections.findIndex((s) => !before.includes(`${s.heading}\n${s.block}`));
    draw();
    document.querySelector(".sec.fresh")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function failed(e, retry) {
    if (e.message === "signed out") return;
    if (e.status === 409 && e.data?.confirm) {
      // Apollo changes or takes out words only after the landlord has seen exactly which, and said yes.
      banner = { kind: "confirm", text: e.data.confirm.question, parts: e.data.confirm.parts, retry,
        proposal: e.data.proposal, del: e.data.confirm.delete === true };
    } else if (e.status === 409 && e.data?.warnings) {
      // With Tell Apollo, the warnings come with what Apollo proposed, so "Save anyway" saves that, not a new guess.
      banner = { kind: "warn", text: "Have a second look before it's saved:", warnings: e.data.warnings, retry,
        proposal: e.data.proposal || null };
    } else {
      banner = { kind: "bad", text: e.message };
    }
    draw();
  }

  async function run(call, retry) {
    if (busy) return;
    busy = true;
    try {
      saved(await call());
      return true;
    } catch (e) {
      failed(e, retry);
      return false;
    } finally {
      busy = false;
    }
  }

  const changeSection = (si, text, accept = false) => run(
    () => api("POST", `/knowledge/${encodeURIComponent(pid)}/section`,
      { version: d.version, section: si, text, accept_warnings: accept }),
    () => changeSection(si, text, true));
  // Deleting a whole section shows what goes first, and happens only on "Yes, delete" (Alex, 2026-12-17).
  const deleteSection = (si, confirmed = false) => run(
    () => api("POST", `/knowledge/${encodeURIComponent(pid)}/section`, { version: d.version, section: si, delete: true, confirmed }),
    () => deleteSection(si, true));

  const undo = () => { fresh = null; run(() => api("POST", `/knowledge/${encodeURIComponent(pid)}/undo`, { version: d.version })); };
  const undoButton = () => d.can_edit && d.last_edit && h("button", { type: "button", class: "undo", onclick: undo }, "Undo last edit");
  const when = (at) => {
    const t = new Date(at * 1000);
    const time = t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return t.toDateString() === new Date().toDateString() ? `today at ${time}`
      : `${t.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
  };

  function bannerNode() {
    if (!banner) {
      // Nothing just happened: the last edit, while it can still be undone.
      if (!d.can_edit || !d.last_edit) return null;
      return h("div", { class: "status-line last-edit" },
        h("p", {}, `Last edit by ${d.last_edit.by.split(" ")[0]}, ${when(d.last_edit.at)}: ${d.last_edit.said}`), undoButton());
    }
    if (banner.kind === "wait") return h("div", { class: "status-line", role: "status" }, h("p", {}, banner.text));
    if (banner.kind === "confirm") {
      return h("div", { class: "status-line warn", role: "alert" }, h("p", {}, h("strong", {}, banner.text)),
        h("div", { class: "changes" }, banner.parts.map((c) => h("div", { class: "change" },
          c.was && h("p", { class: "was" }, h("span", { class: "k" }, "Now"), h("span", {}, c.was)),
          c.now ? h("p", { class: "now" }, h("span", { class: "k" }, "Will say"), h("span", {}, c.now))
            : h("p", { class: "now gone" }, h("span", { class: "k" }, "Will say"), h("span", {}, "Taken out"))))),
        h("div", { class: "buttons" },
          h("button", { type: "button", class: "primary small", onclick: () => banner.retry() }, banner.del ? "Yes, delete" : "Yes, save"),
          h("button", { type: "button", class: "link", onclick: () => { banner = null; draw(); } }, "Cancel")));
    }
    if (banner.kind === "warn") {
      return h("div", { class: "status-line warn", role: "alert" }, h("p", {}, banner.text),
        h("ul", {}, banner.warnings.map((w) => h("li", {}, w))),
        h("div", { class: "buttons" },
          h("button", { type: "button", class: "primary small", onclick: () => banner.retry() }, "Save anyway"),
          h("button", { type: "button", class: "link", onclick: () => { banner = null; draw(); } }, "Cancel")));
    }
    return h("div", { class: "status-line", role: banner.kind === "bad" ? "alert" : "status" },
      h("p", {}, banner.text),
      banner.kind === "bad" ? h("button", { type: "button", class: "link quiet", onclick: () => { banner = null; draw(); } },
        "Dismiss") : undoButton());
  }

  function sectionEditor(si, s) {
    const box = h("textarea", { class: "input", "aria-label": `Edit ${s.heading}`, maxlength: 8000 });
    box.value = s.block;
    const fit = () => { box.style.height = "auto"; box.style.height = `${box.scrollHeight + 2}px`; };
    box.addEventListener("input", fit);
    const node = h("div", { class: "block editing" }, h("div", { class: "form" }, box,
      h("p", { class: "hint" }, "One detail per line. Apollo tells tenants all of it, word for word",
        s.staff_only ? ", except this section: it's staff only." : "."),
      h("div", { class: "buttons" },
        h("button", { type: "button", class: "primary small", onclick: () => changeSection(si, box.value) }, "Save"),
        h("button", { type: "button", class: "link", onclick: () => { editing = null; draw(); } }, "Cancel"),
        d.sections.length > 1 && h("button", { type: "button", class: "link quiet delete-sec", onclick: () => deleteSection(si) },
          "Delete section"))));
    queueMicrotask(() => { fit(); box.focus(); box.setSelectionRange(box.value.length, box.value.length); });
    return node;
  }

  function draw() {
    const can = d.can_edit;
    const sections = d.sections.map((s, si) => h("section", { class: `sec${s.staff_only ? " staff" : ""}${fresh === si ? " fresh" : ""}` },
      h("div", { class: "sec-head" },
        h("h2", {}, s.heading, s.staff_only && h("span", { class: "pill staff" }, "Staff only")),
        can && editing !== si && h("button", { type: "button", class: "link small", "aria-label": `Edit ${s.heading}`,
          onclick: () => { editing = si; fresh = null; draw(); } }, "Edit")),
      editing === si ? sectionEditor(si, s) : h("div", { class: "block" }, s.block.split("\n").map((line) => h("p", {}, line)))));
    notice.replaceChildren(...[bannerNode()].filter(Boolean));
    body.replaceChildren(...[...sections,
      !d.exists && h("p", { class: "empty" }, "There's no information about this home yet. Ask Apollo's admin to start it.")]
      .filter(Boolean));
  }

  // Tell Apollo: the landlord's words, sorted into the right section by Apollo.
  const say = h("textarea", { id: "tell", rows: 1, maxlength: 800, placeholder: ctx.wide ? "Tell Apollo what to add, change or remove" : "Tell Apollo what to change" });
  const send = h("button", { type: "submit", class: "primary" }, "Send");
  say.addEventListener("input", () => grow(say));
  say.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); composer.requestSubmit(); }
  });

  // With `proposal`, the landlord has seen what Apollo would do (a change to say yes to, or warnings) and said yes:
  // that exact change is saved, without asking the model again.
  async function tell(text, proposal = null) {
    send.disabled = true;
    say.disabled = true;
    fresh = null;
    banner = { kind: "wait", text: proposal ? "Saving…" : "Apollo is sorting it…" };
    draw();
    const ok = await run(() => api("POST", `/knowledge/${encodeURIComponent(pid)}/tell`,
      { version: d.version, text, ...(proposal ? { proposal, confirmed: true, accept_warnings: true } : {}) }),
    () => tell(text, banner?.proposal));
    send.disabled = false;
    say.disabled = false;
    if (ok) {
      say.value = "";
      grow(say);
    }
    say.focus();
  }
  const composer = d.can_edit && d.exists && h("form", { class: "composer", onsubmit: (e) => {
    e.preventDefault();
    const text = say.value.trim();
    if (text && !busy) tell(text);
  } }, h("label", { class: "vh", for: "tell" }, "Tell Apollo about this home"), say, send);

  draw();
  // What was saved (with Undo) stays beside the box: above it, at the bottom, as on the Desk.
  const dock = h("div", { class: "desk-dock" }, notice, composer || null);
  const head = h("header", { class: "desk-head" }, h("h1", {}, d.name), d.address && h("p", { class: "muted" }, d.address));
  const page = h("article", { class: "desk-page props" }, head, h("div", { class: "desk-rest" }, h("div", { class: "case desk" }, filters,
    h("p", { class: "muted" }, "Everything Apollo knows about this home. Tenants are told all of it, except Staff only."), body), dock));
  keyboard(dock);
  fit(page, dock);
  if (ctx.wide) {
    const counts = new Map((open?.properties || []).map((p) => [p.id, p.open]));
    const opens = (id) => (!counts.has(id) ? "" : counts.get(id) ? `${counts.get(id)} open ${counts.get(id) === 1 ? "request" : "requests"}`
      : "No open requests");
    const at = (p) => ({ href: `#/knowledge/${encodeURIComponent(p.id)}`, "aria-current": p.id === pid ? "true" : null });
    const was = main.querySelector(".pane-list .page")?.scrollTop || 0;
    const pane = h("nav", { class: "pane-list", "aria-label": "Properties" }, h("div", { class: "page" }, h("h1", {}, "Properties"),
      h("div", { class: "rows" }, properties.map((p) => h("a", { class: "row", ...at(p) }, h("strong", {}, p.name),
        h("span", { class: "sub" }, h("span", {}, opens(p.id) || p.address)))))),
    h("div", { class: "strip" }, h("div", { class: "rows" }, properties.map((p) => h("a", { class: "tile", ...at(p) }, h("span", { class: "home" }, p.name))))));
    minimize(pane, ctx, LIST, "properties");
    main.className = "split desk-split";
    main.replaceChildren(pane, h("div", { class: "pane-content" }, page));
    pane.querySelector(".page").scrollTop = was;
  } else {
    main.className = "";
    main.replaceChildren(page);
  }
  window.scrollTo(0, 0);
}

export default {
  id: "knowledge",
  routes: { knowledge: list, "knowledge/{pid}": doc },
};
