// Properties: what Apollo knows about each home, which it tells tenants who ask. The design's "tell Apollo, it sorts the
// details" (Alex, 2026-12-17): a chat box for the landlord to add or remove details in their own words, which Apollo
// sorts into the home's sections; and any detail can be changed or deleted by hand. Each change shows what was saved,
// with Undo.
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
  const { api, h, icon } = ctx;
  const [{ properties }, d] = await Promise.all([api("GET", "/knowledge"), api("GET", `/knowledge/${encodeURIComponent(pid)}`)]);
  if (ctx.stale()) return;
  sessionStorage.setItem(PROPERTY, pid);
  main.className = "wide";

  let editing = null;     // [section, fact] being edited, or [section, null] for a new one
  let banner = null;      // {text, undo?, kind?, warnings?, retry?}
  let fresh = null;       // [section, fact] just added or changed, to show where it went
  let busy = false;

  const chips = properties.length > 1 && h("div", { class: "filters", role: "group", "aria-label": "Property" },
    properties.map((p) => h("button", { type: "button", class: "pick", "aria-pressed": String(p.id === pid),
      onclick: () => { if (p.id !== pid) location.hash = `#/knowledge/${encodeURIComponent(p.id)}`; } }, p.name)));
  const head = h("div", { class: "prop-head" }, chips, h("h1", {}, d.name));
  const body = h("div", { class: "sections" });
  const notice = h("div", { class: "notice", "aria-live": "polite" });   // what was saved, with Undo: just above the box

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
      return h("div", { class: "banner warn", role: "alert" }, h("p", {}, banner.text),
        h("ul", {}, banner.warnings.map((w) => h("li", {}, w))),
        h("div", { class: "row" },
          h("button", { type: "button", onclick: () => banner.retry() }, "Save anyway"),
          h("button", { type: "button", onclick: () => { banner = null; draw(); } }, "Cancel")));
    }
    return h("div", { class: `banner${banner.kind === "bad" ? " bad" : ""}`, role: banner.kind === "bad" ? "alert" : "status" },
      h("p", {}, banner.text),
      banner.undo && h("button", { type: "button", onclick: () => run(() => api("POST",
        `/knowledge/${encodeURIComponent(pid)}/undo`, { version: d.version, file: banner.undo })) }, "Undo"),
      !banner.undo && banner.kind !== "wait" && h("button", { type: "button", "aria-label": "Dismiss", onclick: () => { banner = null; draw(); } }, "OK"));
  }

  function factEditor(si, fi, text) {
    const box = h("textarea", { class: "input", rows: 3, "aria-label": fi === null ? "New detail" : "Edit this detail",
      maxlength: 600 });
    box.value = text;
    const node = h("div", { class: "editing" }, box,
      h("div", { class: "row" },
        h("button", { type: "button", class: "primary small-btn", onclick: () => changeFact(si, fi, box.value) },
          fi === null ? "Add" : "Save"),
        h("button", { type: "button", class: "secondary small-btn", onclick: () => { editing = null; draw(); } }, "Cancel"),
        fi !== null && h("button", { type: "button", class: "link danger", onclick: () => changeFact(si, fi, "") }, "Delete")));
    queueMicrotask(() => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); });
    return node;
  }

  function draw() {
    const can = d.can_edit;
    const sections = d.sections.map((s, si) => h("section", { class: "sec" },
      h("h2", {}, s.heading, s.staff_only && h("span", { class: "chip small quiet" }, "Staff only")),
      s.facts.map((text, fi) => {
        const here = editing && editing[0] === si && editing[1] === fi;
        const isFresh = fresh && fresh[0] === si && fresh[1] === fi;
        return h("div", { class: `fact${isFresh ? " fresh" : ""}` }, here ? factEditor(si, fi, text)
          : can ? h("button", { type: "button", "aria-label": `Edit: ${text}`, onclick: () => { editing = [si, fi]; draw(); } },
            h("span", {}, text), icon("pencil"))
          : h("p", {}, text));
      }),
      can && (editing && editing[0] === si && editing[1] === null
        ? h("div", { class: "fact" }, factEditor(si, null, ""))
        : h("button", { type: "button", class: "link add-fact", onclick: () => { editing = [si, null]; draw(); } },
          "+ Add a detail"))));
    notice.replaceChildren(...[bannerNode()].filter(Boolean));
    body.replaceChildren(...[...sections,
      !d.exists && h("p", { class: "note" }, "There's no information about this home yet. Ask Apollo's admin to start it.")]
      .filter(Boolean));
  }

  // Tell Apollo: the landlord's words, sorted into the right section by Apollo.
  const say = h("textarea", { id: "tell", rows: 1, maxlength: 800, placeholder: "Tell Apollo what to add or remove" });
  const send = h("button", { type: "submit", class: "send", "aria-label": "Send to Apollo" }, icon("send"));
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
  const composer = d.can_edit && d.exists && h("form", { class: "composer", onsubmit: (e) => {
    e.preventDefault();
    const text = say.value.trim();
    if (text && !busy) tell(text);
  } }, h("label", { class: "vh", for: "tell" }, "Tell Apollo about this home"), say, send);

  draw();
  main.replaceChildren(...[head, body, h("div", { class: "dock" }, notice, composer || null)].filter(Boolean));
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
