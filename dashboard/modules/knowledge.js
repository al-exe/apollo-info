// Properties: what Apollo knows about each home, which it tells tenants who ask. The design's "tell Apollo, it sorts the
// details" (Alex, 2026-12-17), drawn in "Line B" (Alex, 2026-12-18): a box for the landlord to add or remove details in
// their own words, which Apollo sorts into the home's sections (at the bottom on a phone, at the top on a computer);
// and any detail can be edited or deleted by hand. Each change shows what was saved, with Undo. On a computer the
// properties are listed on the left.
//
// The API half is bot/dashboard/modules/knowledge.py in the apollo repo: who may read and edit, the warnings (a code
// in a section tenants are told), the model that sorts, and the kept versions behind Undo.

const PROPERTY = "apollo.dashboard.knowledge.property";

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

  let editing = null;     // [section, fact] being edited, or [section, null] for a new one
  let banner = null;      // {text, undo?, kind?, warnings?, retry?}
  let fresh = null;       // [section, fact] just added or changed, to show where it went
  let busy = false;

  const filters = properties.length > 1 && h("div", { class: "filters phone-only", role: "group", "aria-label": "Property" },
    properties.map((p) => h("button", { type: "button", "aria-pressed": String(p.id === pid),
      onclick: () => { if (p.id !== pid) location.hash = `#/knowledge/${encodeURIComponent(p.id)}`; } }, p.name)));
  const body = h("div", { class: "sections" });
  const notice = h("div", { class: "notice", "aria-live": "polite" });   // what was saved, with Undo

  // After a save: the new version, and what to say.
  function saved(out) {
    d.sections = out.sections;
    d.version = out.version;
    editing = null;
    banner = { text: out.said || "Saved.", undo: out.undo || "" };
    draw();
  }

  function failed(e, retry) {
    if (e.message === "signed out") return;
    if (e.status === 409 && e.data?.warnings) {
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

  const changeFact = (si, fi, text, accept = false) => run(
    () => api("POST", `/knowledge/${encodeURIComponent(pid)}/fact`,
      { version: d.version, section: si, fact: fi, text, accept_warnings: accept }),
    () => changeFact(si, fi, text, true));

  function bannerNode() {
    if (!banner) return null;
    if (banner.kind === "warn") {
      return h("div", { class: "status-line warn", role: "alert" }, h("p", {}, banner.text),
        h("ul", {}, banner.warnings.map((w) => h("li", {}, w))),
        h("div", { class: "buttons" },
          h("button", { type: "button", class: "primary small", onclick: () => banner.retry() }, "Save anyway"),
          h("button", { type: "button", class: "link", onclick: () => { banner = null; draw(); } }, "Cancel")));
    }
    return h("div", { class: "status-line", role: banner.kind === "bad" ? "alert" : "status" },
      h("p", {}, banner.text),
      banner.undo && h("button", { type: "button", class: "link", onclick: () => run(() => api("POST",
        `/knowledge/${encodeURIComponent(pid)}/undo`, { version: d.version, file: banner.undo })) }, "Undo"),
      banner.kind === "bad" && h("button", { type: "button", class: "link quiet", onclick: () => { banner = null; draw(); } },
        "Dismiss"));
  }

  function factEditor(si, fi, text) {
    const box = h("textarea", { class: "input", rows: 2, "aria-label": fi === null ? "New detail" : "Edit this detail",
      maxlength: 600 });
    box.value = text;
    const node = h("div", { class: "fact editing" }, h("div", { class: "form" }, box,
      h("div", { class: "buttons" },
        h("button", { type: "button", class: "primary small", onclick: () => changeFact(si, fi, box.value) },
          fi === null ? "Add" : "Save"),
        h("button", { type: "button", class: "link", onclick: () => { editing = null; draw(); } }, "Cancel"))));
    queueMicrotask(() => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); });
    return node;
  }

  function draw() {
    const can = d.can_edit;
    const sections = d.sections.map((s, si) => h("section", { class: "sec" },
      h("h2", {}, s.heading, s.staff_only && [" ", h("span", { class: "n" }, "Staff only")]),
      h("div", { class: "facts-list" }, s.facts.map((text, fi) => {
        if (editing && editing[0] === si && editing[1] === fi) return factEditor(si, fi, text);
        const isFresh = fresh && fresh[0] === si && fresh[1] === fi;
        return h("div", { class: `fact${isFresh ? " fresh" : ""}` }, h("span", {}, text),
          can && h("span", { class: "tools" },
            h("button", { type: "button", class: "link small", "aria-label": `Edit: ${text}`,
              onclick: () => { editing = [si, fi]; fresh = null; draw(); } }, "Edit"),
            h("button", { type: "button", class: "link small quiet", "aria-label": `Delete: ${text}`,
              onclick: () => { fresh = null; changeFact(si, fi, ""); } }, "Delete")));
      }),
      can && editing && editing[0] === si && editing[1] === null && factEditor(si, null, "")),
      can && !(editing && editing[0] === si && editing[1] === null)
        && h("button", { type: "button", class: "link add-fact", onclick: () => { editing = [si, null]; fresh = null; draw(); } },
          "Add a detail")));
    notice.replaceChildren(...[bannerNode()].filter(Boolean));
    body.replaceChildren(...[...sections,
      !d.exists && h("p", { class: "empty" }, "There's no information about this home yet. Ask Apollo's admin to start it.")]
      .filter(Boolean));
  }

  // Tell Apollo: the landlord's words, sorted into the right section by Apollo.
  const say = h("textarea", { id: "tell", rows: 1, maxlength: 800, placeholder: "Tell Apollo what to add or remove" });
  const send = h("button", { type: "submit", class: "primary" }, "Send");
  const grow = () => { say.style.height = "auto"; say.style.height = `${Math.min(say.scrollHeight + 2, 120)}px`; };
  say.addEventListener("input", grow);
  say.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); composer.requestSubmit(); }
  });

  async function tell(text, proposal = null) {
    send.disabled = true;
    say.disabled = true;
    const before = d.sections.map((s) => s.facts.join("\n"));
    banner = { kind: "wait", text: "Apollo is sorting it…" };
    draw();
    const ok = await run(() => api("POST", `/knowledge/${encodeURIComponent(pid)}/tell`,
      { version: d.version, text, ...(proposal ? { proposal, accept_warnings: true } : {}) }),
    () => tell(text, banner?.proposal));
    send.disabled = false;
    say.disabled = false;
    if (ok) {
      say.value = "";
      grow();
      fresh = findChange(before, d.sections);
      draw();
      document.querySelector(".fact.fresh")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    say.focus();
  }
  const composer = d.can_edit && d.exists && h("form", { class: "tell", onsubmit: (e) => {
    e.preventDefault();
    const text = say.value.trim();
    if (text && !busy) tell(text);
  } }, h("label", { class: "vh", for: "tell" }, "Tell Apollo about this home"), say, send);

  draw();
  // What was saved (with Undo) stays beside the Tell box: above it at the bottom of a phone, below it on a computer.
  const dock = h("div", { class: "dock" }, notice, composer || null);
  const page = h("div", { class: `props${ctx.wide ? "" : " page"}` }, h("h1", {}, d.name), filters, dock, body);
  if (!ctx.wide) new ResizeObserver(() => { page.style.paddingBottom = `${dock.offsetHeight + 32}px`; }).observe(dock);
  if (ctx.wide) {
    const counts = new Map((open?.properties || []).map((p) => [p.id, p.open]));
    const opens = (id) => (!counts.has(id) ? "" : counts.get(id) ? `${counts.get(id)} open ${counts.get(id) === 1 ? "case" : "cases"}`
      : "No open cases");
    main.className = "split";
    main.replaceChildren(h("nav", { class: "pane-list", "aria-label": "Properties" }, h("div", { class: "page" },
      h("h1", {}, "Properties"),
      h("div", { class: "rows prop-list" }, properties.map((p) => h("a", { class: "row", href: `#/knowledge/${encodeURIComponent(p.id)}`,
        "aria-current": p.id === pid ? "true" : null }, h("strong", {}, p.name), opens(p.id) && h("span", { class: "sub" }, opens(p.id))))))),
    h("div", { class: "pane-content" }, page));
  } else {
    main.className = "";
    main.replaceChildren(page);
  }
  window.scrollTo(0, 0);
}

// Where a change landed: the first fact that's new or different.
function findChange(before, sections) {
  for (let si = 0; si < sections.length; si++) {
    const was = (before[si] || "").split("\n");
    for (let fi = 0; fi < sections[si].facts.length; fi++) {
      if (!was.includes(sections[si].facts[fi])) return [si, fi];
    }
  }
  return null;
}

export default {
  id: "knowledge",
  routes: { knowledge: list, "knowledge/{pid}": doc },
};
