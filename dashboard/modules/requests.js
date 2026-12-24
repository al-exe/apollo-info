// Cases: every request at the properties you may see, in one list (Needs you, Moving, Done), and one case.
// The refresh (Alex, 2026-12-21): each case a card, an emergency red, the open one blue; the case itself a card with
// the facts in a strip and Apollo's next step in a blue box. On a computer the list sits on the left and the case on
// the right, with Change status in a box beside it. The API
// half is bot/dashboard/modules/requests.py in the apollo repo, which decides who sees and changes what; nothing here
// is a security check.
//
// A status change is a landlord's YES: the sheet shows exactly what the tenant will read before Send. Operators and
// admins see why they can't change a status yet (deliberation item al-exe/apollo#162).

const DAY = 86400;
const MOVING = ["in progress", "scheduled", "on the way"];
const FILTER = "apollo.dashboard.cases.property";
let pictures = null;   // the open case's photos, { key, all: a promise of [{ n, data }] }, so drawing it again doesn't load them again
let cache = null;   // the last /cases answer, so moving between cases on a computer doesn't redraw the list from scratch

async function getCases(api, fresh = false) {
  if (!fresh && cache && Date.now() - cache.at < 15000) return cache.data;
  const data = await api("GET", "/cases");
  cache = { at: Date.now(), data };
  return data;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const first = (name) => (name || "").trim().split(/\s+/)[0] || "the tenant";

function age(at) {
  const s = Date.now() / 1000 - at;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < DAY) return `${Math.round(s / 3600)} h`;
  const d = new Date(at * 1000), today = new Date();
  const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function when(at) {
  const d = new Date(at * 1000);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  const old = Date.now() / 1000 - at > 300 * DAY;
  return `${d.toLocaleDateString([], { weekday: old ? undefined : "short", month: "short", day: "numeric", year: old ? "numeric" : undefined })}, ${time}`;
}

const isNew = (c) => c.status === "new";
const emergency = (c) => c.priority === "emergency";

// ---- the list

// A status as a word, in red for an emergency that nobody has moved yet.
function statusWord(h, c) {
  return h("span", { class: `status${emergency(c) && isNew(c) ? " alert" : ""}` }, cap(c.status));
}
const needYou = (n) => (n === 1 ? "1 needs you" : `${n} need you`);

function caseList(data, ctx, current, redraw) {
  const { h } = ctx;
  let pick = sessionStorage.getItem(FILTER) || "all";
  if (pick !== "all" && !data.properties.some((p) => p.id === pick)) pick = "all";
  const seen = data.cases.filter((c) => pick === "all" || c.property.id === pick);
  const needs = seen.filter(isNew).sort((a, b) => emergency(b) - emergency(a) || b.created - a.created);
  const moving = seen.filter((c) => MOVING.includes(c.status)).sort((a, b) => b.changed - a.changed);
  const done = seen.filter((c) => c.status === "done").sort((a, b) => b.changed - a.changed);
  ctx.setBadge("requests", data.cases.filter(isNew).length);
  const here = (c) => (String(c.id) === String(current) ? "true" : null);
  const showDone = sessionStorage.getItem("apollo.dashboard.cases.done") === "1";
  // One card: what's wrong (and Emergency), then where it stands, the property and when.
  const alarm = (c) => emergency(c) && isNew(c);
  const row = (c, at) => h("a", { class: `row${alarm(c) ? " alert" : ""}`, href: `#/requests/${c.id}`, "aria-current": here(c) },
    h("span", { class: "top" }, h("strong", {}, c.summary), alarm(c) && h("span", { class: "pill alert" }, "Emergency")),
    h("span", { class: "sub" }, statusWord(h, c), h("span", {}, c.property.name), h("span", {}, age(at))));
  const group = (title, rows) => h("section", { class: "group" }, h("h2", {}, title), h("div", { class: "rows" }, rows));

  const filters = data.properties.length > 1 && data.cases.length > 0 && h("div", { class: "filters", role: "group",
    "aria-label": "Property" }, [{ id: "all", name: "All" }, ...data.properties].map((p) => h("button", { type: "button",
    "aria-pressed": String(pick === p.id), onclick: () => { sessionStorage.setItem(FILTER, p.id); redraw(); } }, p.name)));

  if (!data.cases.length) {
    const title = h("h1", {}, "Cases");
    if (!data.properties.length) {
      return [h("div", { class: "page" }, title, h("p", { class: "empty" }, "No properties yet. Ask Apollo's admin if that's wrong."))];
    }
    const nothing = h("p", { class: "empty" }, "Nothing needs you. When a tenant texts Apollo, their case shows up here.");
    // On a phone a new landlord's welcome sits under the title; on a computer it fills the right side (cases(), below).
    if (!ctx.wide) return [h("div", { class: "page" }, title, newLandlord(data, ctx) && welcome(h, data, ctx), nothing)];
    const none = (name) => h("section", { class: "group" }, h("h2", {}, name), h("p", { class: "none" }, "None yet"));
    return [h("div", { class: "page" }, title, h("section", { class: "group" }, h("h2", {}, "Needs you"), nothing),
      none("Moving"), none("Done"))];
  }
  const title = h("div", { class: "title" }, h("h1", {}, "Cases"),
    needs.length > 0 && h("span", {}, needYou(needs.length)), moving.length > 0 && h("span", {}, `${moving.length} moving`));
  // The title and home filters stay at the top while the list scrolls under them.
  return [h("div", { class: "page" }, h("div", { class: "list-head" }, title, filters),
    needs.length > 0 && group("Needs you", needs.map((c) => row(c, c.created))),
    moving.length > 0 && group("Moving", moving.map((c) => row(c, c.changed))),
    !needs.length && !moving.length && h("p", { class: "empty" }, "Nothing needs you, and nothing is in progress."),
    done.length > 0 && h("section", { class: "group" },
      h("div", { class: "group-head" }, h("h2", {}, "Done"),
        h("button", { type: "button", class: "link small", "aria-expanded": String(showDone), onclick: () => {
          sessionStorage.setItem("apollo.dashboard.cases.done", showDone ? "0" : "1");
          redraw();
        } }, showDone ? "Hide" : `Show ${done.length}`)),
      showDone && h("div", { class: "rows open" }, done.map((c) => row(c, c.changed)))))];
}

// A new landlord's first visit: homes set up, no cases yet. What to do first, and what Apollo does. The server doesn't say
// yet whether they've texted JOIN or who has registered, so every step shows (the design's ticks wait for that).
const newLandlord = (data, ctx) => ctx.me?.user?.role === "landlord" && !data.cases.length && data.properties.length > 0;

function welcome(h, data, ctx) {
  const first = (ctx.me?.user?.name || "").trim().split(/\s+/)[0];
  const one = data.properties.length === 1 ? data.properties[0] : null;
  const step = (n, title, ...body) => h("li", {}, h("span", { class: "num", "aria-hidden": "true" }, String(n)),
    h("div", { class: "step" }, h("h3", {}, title), ...body));
  const card = (title, text) => h("div", { class: "explain" }, h("h3", {}, title), h("p", {}, text));
  return [h("section", { class: "welcome", "aria-labelledby": "welcome-title" },
    h("div", { class: "welcome-head" }, h("h2", { id: "welcome-title" }, first ? `Welcome, ${first}.` : "Welcome."),
      h("p", { class: "lead" }, `${one ? `${one.name} is` : "Your homes are"} set up. Three steps get you and your tenants started.`)),
    h("ol", { class: "steps" },
      step(1, "Get alerts by text", h("p", {}, "Text JOIN to Apollo from the phone number you gave us. New requests and "
        + "emergencies then reach you by text, and you can answer them there.")),
      step(2, `Check what Apollo knows about ${one ? one.name : "your homes"}`,
        h("p", {}, "Apollo answers your tenants from these details, word for word. We started them from what you told us. "
          + "Fix anything by telling Apollo in your own words."),
        h("a", { class: "primary", href: one ? `#/knowledge/${encodeURIComponent(one.id)}` : "#/knowledge" },
          one ? `Open ${one.name}` : "Open Properties")),
      step(3, "Add your tenants", h("p", {}, "Text Apollo each tenant's name and number. Then give them the invitation: "
        + "they join by texting JOIN from that phone."),
        h("p", { class: "example" }, "add Jane Doe 650-555-1234 as a tenant"))),
    h("div", { class: "explains" },
      card("What your tenants get", "One number to text about the home. Apollo asks what's wrong, suggests one safe thing "
        + "to try, and sends you a request ready to act on. They never pay, and nothing is sent without their YES, except an "
        + "obvious danger to life."),
      card("What you'll do here", "Open a request, read your tenant's own words and Apollo's next step, then change its "
        + "status. Your tenant reads exactly what you see before you press Send.")))];
}

// The first case to open on a computer: what needs you, else what's moving, else the latest done.
function topCase(data) {
  const order = (c) => (isNew(c) ? (emergency(c) ? 0 : 1) : MOVING.includes(c.status) ? 2 : 3);
  return [...data.cases].sort((a, b) => order(a) - order(b) || b.created - a.created)[0];
}

async function cases(main, params, ctx) {
  const { h } = ctx;
  const data = await getCases(ctx.api, true);
  if (ctx.stale()) return;
  // On a computer the list is always beside a case, so open the one at the top.
  if (ctx.wide && data.cases.length) return location.replace(`#/requests/${topCase(data).id}`);
  const draw = () => {
    const list = caseList(data, ctx, null, draw);
    if (ctx.wide && newLandlord(data, ctx)) {
      main.className = "split";
      main.replaceChildren(h("nav", { class: "pane-list", "aria-label": "Cases" }, ...list),
        h("div", { class: "pane-content" }, ...welcome(h, data, ctx)));
    } else {
      main.className = "";
      main.replaceChildren(...list);
    }
  };
  draw();
  window.scrollTo(0, 0);
}

// ---- one case

async function request(main, { case_id }, ctx) {
  const { api, h } = ctx;
  const [data, list] = await Promise.all([api("GET", `/requests/${encodeURIComponent(case_id)}`),
    ctx.wide ? getCases(api) : null]);
  if (ctx.stale()) return;
  const reload = () => { cache = null; request(main, { case_id }, ctx); };
  const page = casePage(data, ctx, reload);
  if (ctx.wide) {
    const redraw = () => request(main, { case_id }, ctx);
    const listPane = main.querySelector(".pane-list");
    const scroll = listPane ? listPane.scrollTop : 0;
    main.className = "split";
    const pane = h("nav", { class: "pane-list", "aria-label": "Cases" }, ...caseList(list, ctx, case_id, redraw));
    main.replaceChildren(pane, h("div", { class: "pane-content" }, ...page));
    pane.scrollTop = scroll;
  } else {
    main.className = "";
    main.replaceChildren(...page);
    window.scrollTo(0, 0);
  }
}

function casePage(data, ctx, reload) {
  const { h } = ctx;
  const r = data.request;
  const said = (r.details || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const notes = data.notes || [];

  // The facts: a grey strip on a computer, one wrapping line on a phone (where the names are read out, not shown).
  const fact = (name, ...value) => h("div", {}, h("dt", {}, name), h("dd", {}, ...value));
  const facts = h("dl", { class: "facts strip" },
    fact("Status", emergency(r) && h("span", { class: "pill alert" }, "Emergency"), h("span", { class: "status" }, cap(r.status))),
    fact("Home", r.property.name),
    r.location && fact("Where", cap(r.location)),
    r.reporter && fact("Tenant", r.reporter),
    fact("Reported", when(r.created)));

  const fix = data.can.correct && h("button", { type: "button", class: "link small fix", onclick: () => correctSheet(r, ctx, reload) },
    "Fix what or where");
  const statusNote = !data.can.status && data.status_note && h("p", { class: "note-text" }, data.status_note);

  // Notes: on a computer, written in place; on a phone, in a sheet from the bottom.
  const noteArea = h("div", {});
  const notesSection = (ctx.wide || notes.length > 0) && h("section", { class: "ruled notes-sec" }, h("h2", {}, "Notes"),
    notes.length > 0 ? h("ul", { class: "notes" }, notes.map((n) => h("li", {}, h("span", { class: "words" }, n.text),
      h("span", { class: "by" }, `${n.by}, ${when(n.at)}`))))
      : h("p", { class: "muted" }, "Only you and Apollo's team see notes."),
    ctx.wide && data.can.note && h("div", {}, noteArea, h("button", { type: "button", class: "link", onclick: (e) => {
      e.currentTarget.hidden = true;
      noteArea.replaceChildren(noteForm(r, ctx, reload));
      noteArea.querySelector("textarea").focus();
    } }, "Add a note")));

  const head = h("div", { class: "case-head" }, h("h1", {}, r.summary), h("span", { class: "pill id" }, `#${r.id}`));
  const pics = data.photos?.length > 0 && photoRow(r, data.photos, ctx);
  const tenant = (said.length > 0 || pics) && h("section", { class: "said" }, h("h2", {}, "Your tenant"),
    said.map((s) => h("p", { class: "bubble" }, s)), pics);
  const next = data.next_steps?.length > 0 && h("section", { class: "next" }, h("h2", {}, "Apollo's next step"),
    data.next_steps.map((line) => h("p", {}, line)),
    h("p", { class: "fine" }, "A suggestion, not checked. What happens is your call."));

  if (ctx.wide) {
    // On a computer: the request is one card, the tenant's words and notes on the left, the next step and Change status
    // on the right (under the request when the window is narrow).
    const box = h("section", { class: "status-box", "aria-label": data.can.status ? "Change status" : "Status" },
      data.can.status ? [h("h2", {}, "Change status"), statusForm(data, ctx, reload)]
        : [h("h2", {}, "Status"), statusNote]);
    return [h("article", { class: "case" }, head, facts,
      h("div", { class: "case-cols" }, h("div", { class: "col" }, tenant, notesSection),
        h("div", { class: "side" }, next, box, fix)))];
  }

  // On a phone: one column, and Change status in a sheet from the bottom.
  const tools = (fix || statusNote) && h("div", { class: "case-tools" }, statusNote, fix);
  const bar = (data.can.status || data.can.note) && h("div", { class: "actions" },
    data.can.status && h("button", { type: "button", class: "primary", onclick: () => sheet(ctx, "Change status",
      statusForm(data, ctx, reload)) }, "Change status"),
    data.can.note && h("button", { type: "button", class: data.can.status ? "secondary" : "primary",
      onclick: () => sheet(ctx, "Add a note", noteForm(r, ctx, reload)) }, "Add a note"));
  return [h("div", { class: "case" }, h("a", { class: "link back", href: "#/cases" }, "All cases"), head, facts, tools,
    tenant, next, notesSection), bar];
}

// The photos that went with a case: small squares, and a tap opens one larger. The page comes first and they follow, as they're
// large. They arrive inside the signed-in answer, so a photo has no address of its own.
function photoRow(r, numbers, ctx) {
  const { api, h } = ctx;
  const key = `${r.id}:${numbers.join()}`;
  const row = h("div", { class: "photos" });
  const name = (i) => (numbers.length > 1 ? `Photo ${i + 1} of ${numbers.length}` : "Photo");
  async function load() {
    row.replaceChildren(...numbers.map((_, i) => h("span", { class: "slot" }, name(i))));
    if (pictures?.key !== key) pictures = { key, all: api("GET", `/requests/${r.id}/photos`).then((out) => out.photos) };
    try {
      const all = await pictures.all;
      row.replaceChildren(...numbers.map((n, i) => {
        const photo = all.find((p) => p.n === n);
        if (!photo) return h("span", { class: "slot" }, "Can't be shown");
        const img = () => h("img", { src: `data:image/jpeg;base64,${photo.data}`, alt: `${name(i)} from ${first(r.reporter)}` });
        return h("button", { type: "button", "aria-haspopup": "dialog", onclick: () => sheet(ctx, name(i),
          h("div", { class: "photo-large" }, img()), "Close") }, img());
      }));
    } catch (e) {
      if (pictures?.key === key) pictures = null;
      if (e.message === "signed out") return;
      row.replaceChildren(h("p", { class: "photos-error", role: "alert" }, "Couldn't load the photos. ",
        h("button", { type: "button", class: "link", onclick: load }, "Try again")));
    }
  }
  load();
  return row;
}

// A sheet: from the bottom on a phone, in the middle on a computer. Escape or Cancel (`leave`) closes it.
function sheet(ctx, title, body, leave = "Cancel") {
  const { h } = ctx;
  const opener = document.activeElement;
  const close = () => {
    scrim.remove();
    document.removeEventListener("keydown", key);
    window.removeEventListener("hashchange", close);
    opener?.focus?.();
  };
  const key = (e) => { if (e.key === "Escape") close(); };
  const box = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title },
    h("div", { class: "sheet-head" }, h("h2", {}, title), h("button", { type: "button", onclick: close }, leave)), body);
  const scrim = h("div", { class: "scrim", onclick: (e) => { if (e.target === scrim) close(); } }, box);
  body.closeSheet = close;
  document.addEventListener("keydown", key);
  window.addEventListener("hashchange", close);   // going to another page (or Back) closes it
  document.body.append(scrim);
  (box.querySelector("textarea, input:checked, input:not([type=radio])") || box.querySelector("button"))?.focus();
}

function statusForm(data, ctx, reload) {
  const { api, h } = ctx;
  const r = data.request;
  const tenant = first(r.reporter);
  let pick = data.statuses[Math.min(data.statuses.indexOf(r.status) + 1, data.statuses.length - 1)];
  let ready = null, timer = null, asked = 0;
  const words = h("input", { id: "said", class: "input", maxlength: 600, autocomplete: "off",
    placeholder: "e.g. Thursday, 10 AM" });
  const reads = h("p", { class: "reads", id: "reads" }, "…");
  const back = h("p", { class: "note-text", hidden: true });   // a request with an operator: saving makes it the landlord's again
  const error = h("p", { class: "error", role: "alert" });
  const send = h("button", { type: "button", class: "primary", disabled: true }, `Send to ${tenant}`);
  const choices = h("fieldset", { class: "choices" }, h("legend", { class: "vh" }, "Status"),
    data.statuses.map((s) => {
      const radio = h("input", { type: "radio", name: "status", value: s, checked: s === pick });
      radio.addEventListener("change", () => { pick = s; marks(); preview(); });
      return h("label", {}, h("span", {}, radio, cap(s)), h("span", { class: "sel phone-only", hidden: s !== pick }, "Selected"));
    }));
  const marks = () => choices.querySelectorAll("label").forEach((l) => {
    l.querySelector(".sel").hidden = !l.querySelector("input").checked;
  });
  const form = h("div", { class: "form" },
    choices,
    h("label", { for: "said" }, `Words for ${tenant}, optional`), words,
    h("span", { class: "label" }, `${tenant} will read`),
    reads, back, send, error);

  // What the tenant would read comes from the texting service itself (send: false), so it's exactly what's sent. Its `back`
  // says whether saving takes the request back from an Apollo remote operator, and the Save says the same, so one handed over
  // since is refused (409) and previewed again.
  function preview(keepError = false) {
    ready = null;
    send.disabled = true;
    if (!keepError) error.textContent = "";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mine = ++asked;
      try {
        const out = await api("POST", `/requests/${r.id}/status`, { status: pick, said: words.value, send: false });
        if (mine !== asked) return;
        ready = out;
        reads.textContent = out.tenant;
        back.textContent = out.back ? out.back_text : "";
        back.hidden = !out.back;
        send.disabled = false;
      } catch (e) {
        if (mine !== asked || e.message === "signed out") return;
        reads.textContent = "…";
        error.textContent = e.message;
      }
    }, 350);
  }

  words.addEventListener("input", preview);
  send.addEventListener("click", async () => {
    if (!ready) return;
    send.disabled = true;
    error.textContent = "";
    try {
      const out = await api("POST", `/requests/${r.id}/status`, { status: pick, said: words.value, send: true,
        back: ready.back === true });
      form.replaceChildren(h("p", { class: "done-msg", role: "status" }, out.done || "Sent."));
      setTimeout(() => { form.closeSheet?.(); reload(); }, 1200);
    } catch (e) {
      if (e.message === "signed out") return;
      error.textContent = e.message;
      if (e.status === 409) return preview(true);
      send.disabled = false;
    }
  });
  preview();
  return form;
}

function noteForm(r, ctx, reload) {
  const { api, h } = ctx;
  const text = h("textarea", { id: "note", class: "input", rows: 3, maxlength: 2000 });
  const error = h("p", { class: "error", role: "alert" });
  const save = h("button", { type: "button", class: "primary small", onclick: async () => {
    error.textContent = "";
    save.disabled = true;
    try {
      await api("POST", `/requests/${r.id}/notes`, { text: text.value });
      form.closeSheet?.();
      reload();
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
      save.disabled = false;
    }
  } }, "Save note");
  const form = h("div", { class: "form" },
    h("label", { for: "note" }, "Only people on this dashboard see notes. They're never texted."), text,
    h("div", { class: "buttons" }, save), error);
  return form;
}

function correctSheet(r, ctx, reload) {
  const { api, h } = ctx;
  const summary = h("input", { id: "fix-summary", class: "input", value: r.summary, maxlength: 160 });
  const location = h("input", { id: "fix-location", class: "input", value: r.location, maxlength: 80 });
  const error = h("p", { class: "error", role: "alert" });
  const save = h("button", { type: "button", class: "primary", onclick: async () => {
    error.textContent = "";
    const body = {};
    if (summary.value.trim() !== r.summary) body.summary = summary.value;
    if (location.value.trim() !== r.location) body.location = location.value;
    try {
      await api("POST", `/requests/${r.id}/correct`, body);
      form.closeSheet?.();
      reload();
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
    }
  } }, "Save");
  const form = h("div", { class: "form" },
    h("label", { for: "fix-summary" }, "What"), summary,
    h("label", { for: "fix-location" }, "Where"), location,
    h("p", { class: "muted" }, "The tenant's own words and the priority stay as they are. Every fix is logged."),
    save, error);
  sheet(ctx, "Fix what or where", form);
}

// Old links (the first dashboard's Properties pages) go to Cases.
const toCases = async () => location.replace("#/cases");

export default {
  id: "requests",
  routes: { cases, "requests/{case_id}": request, properties: toCases, "properties/{pid}": toCases },
  menuOf: () => "requests",
  forget: () => { cache = pictures = null; },   // who or which homes changed (demo mode, the home picker)
  badge: async ({ api }) => (await getCases(api)).cases.filter(isNew).length,
};
