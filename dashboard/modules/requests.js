// Cases: every request at the properties you may see, in one list (Needs you, Moving, Done), and one case.
// The "Apollo dashboard: cases view" design, layout A (Alex, 2026-12-17). On a computer the list and the case sit
// side by side. The API half is bot/dashboard/modules/requests.py in the apollo repo, which decides who sees and
// changes what; nothing here is a security check.
//
// A status change is a landlord's YES: the sheet shows exactly what the tenant will read before Send. Operators and
// admins see why they can't change a status yet (deliberation item al-exe/apollo#162).

const DAY = 86400;
const MOVING = ["in progress", "scheduled", "on the way"];
const FILTER = "apollo.dashboard.cases.property";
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
  if (d.toDateString() === new Date().toDateString()) return `Today at ${time}`;
  const old = Date.now() / 1000 - at > 300 * DAY;
  return `${d.toLocaleDateString([], { weekday: old ? undefined : "short", month: "short", day: "numeric", year: old ? "numeric" : undefined })} at ${time}`;
}

const isNew = (c) => c.status === "new";
const emergency = (c) => c.priority === "emergency";

// What's next on a case that needs someone, said to the person looking.
function nextLine(c, landlord) {
  if (emergency(c)) {
    if (c.answered) return landlord ? "You answered. Set a status once someone's on it." : "The landlord answered. No status yet.";
    return landlord ? "Sent to you at once. You haven't answered yet." : "Sent to the landlord at once. No answer yet.";
  }
  if (c.next_steps) return landlord ? "Apollo has a next step for you" : "Apollo sent the landlord next steps";
  return landlord ? "Waiting on you" : "Waiting on the landlord";
}

// ---- the list

function caseList(data, ctx, current, redraw) {
  const { h, me } = ctx;
  const landlord = me.user.role === "landlord";
  let pick = sessionStorage.getItem(FILTER) || "all";
  if (pick !== "all" && !data.properties.some((p) => p.id === pick)) pick = "all";
  const seen = data.cases.filter((c) => pick === "all" || c.property.id === pick);
  const needs = seen.filter(isNew).sort((a, b) => emergency(b) - emergency(a) || b.created - a.created);
  const moving = seen.filter((c) => MOVING.includes(c.status)).sort((a, b) => b.changed - a.changed);
  const done = seen.filter((c) => c.status === "done").sort((a, b) => b.changed - a.changed);
  ctx.setBadge("requests", data.cases.filter(isNew).length);
  const here = (c) => (String(c.id) === String(current) ? "true" : null);
  const href = (c) => `#/requests/${c.id}`;
  const showDone = sessionStorage.getItem("apollo.dashboard.cases.done") === "1";

  const filters = data.properties.length > 1 && data.cases.length > 0 && h("div", { class: "filters", role: "group", "aria-label": "Property" },
    [{ id: "all", name: "All properties" }, ...data.properties].map((p) => h("button", { type: "button", class: "pick",
      "aria-pressed": String(pick === p.id), onclick: () => { sessionStorage.setItem(FILTER, p.id); redraw(); } }, p.name)));

  const where = (c) => [cap(c.location), c.reporter && `reported by ${first(c.reporter)}`].filter(Boolean).join(", ");

  const lists = h("div", { class: "lists" },
    needs.length > 0 && h("section", { class: "group" },
      h("h2", {}, "Needs you", h("span", { class: "count" }, needs.length)),
      needs.map((c) => h("a", { class: `need${emergency(c) ? " alert" : ""}`, href: href(c), "aria-current": here(c) },
        h("div", { class: "top" }, h("strong", {}, c.summary),
          h("span", { class: `chip${emergency(c) ? " alert" : ""}` }, emergency(c) ? "Emergency" : "New")),
        h("span", { class: "where" }, h("span", {}, c.property.name), h("span", {}, where(c))),
        h("span", { class: "next" }, h("span", {}, nextLine(c, landlord)), h("span", { class: "age" }, age(c.created)))))),
    h("section", { class: "group" },
      h("h2", {}, "Moving", h("span", { class: "count" }, moving.length)),
      h("div", { class: "box" }, moving.length ? moving.map((c) => h("a", { class: "line", href: href(c), "aria-current": here(c) },
        h("span", { class: "text" }, h("strong", {}, c.summary), h("span", { class: "sub" }, c.property.name)),
        h("span", { class: "side" }, h("span", { class: "chip small" }, cap(c.status)), h("span", { class: "age" }, age(c.changed)))))
        : h("p", { class: "empty" }, "Nothing in progress."))),
    done.length > 0 && h("section", { class: "group" },
      h("button", { type: "button", class: "toggle-done", "aria-expanded": String(showDone), onclick: () => {
        sessionStorage.setItem("apollo.dashboard.cases.done", showDone ? "0" : "1");
        redraw();
      } }, h("span", {}, "Done", h("span", { class: "count" }, done.length)), h("span", { class: "act" }, showDone ? "Hide" : "Show")),
      showDone && h("div", { class: "box" }, done.map((c) => h("a", { class: "line done", href: href(c), "aria-current": here(c) },
        h("span", { class: "text" }, h("strong", {}, c.summary), h("span", { class: "sub" }, c.property.name)),
        h("span", { class: "age" }, age(c.changed)))))));

  const empty = !data.cases.length && h("div", { class: "empty-state" },
    h("h2", {}, data.properties.length ? "No cases yet" : "No properties yet"),
    h("p", {}, data.properties.length ? "When a tenant texts Apollo about something at home, it shows up here."
      : "Ask Apollo's admin if that's wrong."));
  return [h("div", { class: "page-head" }, h("h1", {}, "Cases")), filters, empty || lists];
}

async function cases(main, params, ctx) {
  const data = await getCases(ctx.api, true);
  if (ctx.stale()) return;
  const { h } = ctx;
  const waiting = data.cases.filter(isNew).length;
  const draw = () => {
    // With no cases yet there's nothing to pick, so a computer shows the one column too.
    if (ctx.wide && data.cases.length) {
      main.className = "split";
      main.replaceChildren(h("div", { class: "pane-list" }, ...caseList(data, ctx, null, draw)),
        h("div", { class: "pane-case" }, h("div", { class: "pane-empty" },
          h("h2", {}, waiting ? `${waiting} ${waiting === 1 ? "case needs" : "cases need"} you` : "Nothing needs you right now"),
          h("p", {}, "Pick a case on the left to see it here."))));
    } else {
      main.className = "";
      main.replaceChildren(...caseList(data, ctx, null, draw).filter(Boolean));
      window.scrollTo(0, 0);
    }
  };
  draw();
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
    const pane = h("div", { class: "pane-list" }, ...caseList(list, ctx, case_id, redraw));
    main.replaceChildren(pane, h("div", { class: "pane-case" }, ...page));
    pane.scrollTop = scroll;
  } else {
    main.className = "";
    main.replaceChildren(...page);
    window.scrollTo(0, 0);
  }
}

function casePage(data, ctx, reload) {
  const { h, icon } = ctx;
  const r = data.request;
  const tenant = first(r.reporter);
  const said = (r.details || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const notes = data.notes || [];

  const facts = h("dl", { class: "facts" },
    h("dt", {}, "Status"), h("dd", {}, emergency(r) && h("span", { class: "chip alert" }, "Emergency"),
      h("span", { class: `chip${r.status === "done" ? " quiet" : ""}` }, cap(r.status))),
    h("dt", {}, "Property"), h("dd", {}, r.property.name),
    h("dt", {}, "Where"), h("dd", {}, cap(r.location)),
    r.reporter && [h("dt", {}, "Tenant"), h("dd", {}, r.reporter)],
    h("dt", {}, "Reported"), h("dd", {}, when(r.created)),
    h("dt", {}, "Case"), h("dd", {}, String(r.id)),
    !ctx.wide && !data.can.status && data.status_note && h("p", { class: "status-note" }, data.status_note),
    data.can.correct && h("button", { type: "button", class: "link fix", onclick: () => correctSheet(r, ctx, reload) },
      "Fix what or where"));

  const left = [
    h("div", { class: "case-head" }, h("h1", {}, r.summary), facts),
    said.length > 0 && h("section", {}, h("h2", {}, "Your tenant"), said.map((s) => h("p", { class: "bubble" }, s))),
    data.next_steps?.length > 0 && h("section", { class: "step" }, h("h2", {}, "Apollo's next step"),
      data.next_steps.map((line) => h("p", {}, line))),
    notes.length > 0 && h("section", {}, h("h2", {}, "Notes"),
      h("ul", { class: "notes" }, notes.map((n) => h("li", {}, h("span", { class: "by" }, `${n.by}, ${when(n.at)}`),
        h("span", { class: "words" }, n.text))))),
  ];

  // On a computer, changing the status and adding a note sit beside the case; on a phone, in sheets from the bottom.
  const side = ctx.wide && h("aside", { class: "side-panel" },
    data.can.status ? [h("h2", {}, "Change status"), statusForm(data, ctx, reload)]
      : [h("h2", {}, "Status"), h("p", { class: "status-note" }, data.status_note)],
    data.can.note && [h("h2", {}, "Add a note"), noteForm(r, ctx, reload)]);

  const bar = !ctx.wide && h("div", { class: "actions" },
    data.can.status && h("button", { type: "button", class: "primary", onclick: () => sheet(ctx, "Change status",
      statusForm(data, ctx, reload)) }, "Change status"),
    data.can.note && h("button", { type: "button", class: data.can.status ? "secondary" : "primary",
      onclick: () => sheet(ctx, "Add a note", noteForm(r, ctx, reload)) }, "Add note"));

  return [
    h("a", { class: "back", href: "#/cases" }, icon("back"), "All cases"),
    h("div", { class: "case" }, ctx.wide ? [h("div", { class: "col" }, left), side] : left),
    bar,
  ];
}

// A sheet: from the bottom on a phone, in the middle on a computer. Escape or Cancel closes it.
function sheet(ctx, title, body) {
  const { h } = ctx;
  const opener = document.activeElement;
  const close = () => {
    scrim.remove();
    document.removeEventListener("keydown", key);
    opener?.focus?.();
  };
  const key = (e) => { if (e.key === "Escape") close(); };
  const box = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title },
    h("div", { class: "sheet-head" }, h("h2", {}, title), h("button", { type: "button", onclick: close }, "Cancel")), body);
  const scrim = h("div", { class: "scrim", onclick: (e) => { if (e.target === scrim) close(); } }, box);
  body.closeSheet = close;
  document.addEventListener("keydown", key);
  document.body.append(scrim);
  (box.querySelector("textarea, input, [aria-pressed=true]") || box.querySelector("button"))?.focus();
}

function statusForm(data, ctx, reload) {
  const { api, h } = ctx;
  const r = data.request;
  const tenant = first(r.reporter);
  let pick = data.statuses[Math.min(data.statuses.indexOf(r.status) + 1, data.statuses.length - 1)];
  let ready = null, timer = null, asked = 0;
  const choices = h("div", { class: "choices", role: "group", "aria-label": "Status" });
  const words = h("input", { id: "said", class: "input", maxlength: 600, autocomplete: "off",
    placeholder: "e.g. Thursday, 10 AM" });
  const reads = h("p", { class: "bubble" }, "…");
  const error = h("p", { class: "error", role: "alert" });
  const send = h("button", { type: "button", class: "primary", disabled: true }, `Send to ${tenant}`);
  const form = h("div", { class: "field-group", style: "display:flex;flex-direction:column;gap:14px" },
    choices,
    h("div", { class: "field" }, h("label", { for: "said" }, `Words for ${tenant} `, h("span", {}, "(optional)")), words),
    h("div", { class: "reads" }, h("span", {}, `${tenant} will read`), reads),
    send, error);

  const drawChoices = () => choices.replaceChildren(...data.statuses.map((s) => h("button", { type: "button",
    class: "pick big", "aria-pressed": String(s === pick), onclick: () => { pick = s; drawChoices(); preview(); } }, cap(s))));

  // What the tenant would read comes from the texting service itself (send: false), so it's exactly what's sent.
  function preview() {
    ready = null;
    send.disabled = true;
    error.textContent = "";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mine = ++asked;
      try {
        const out = await api("POST", `/requests/${r.id}/status`, { status: pick, said: words.value, send: false });
        if (mine !== asked) return;
        ready = out;
        reads.textContent = out.tenant;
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
      const out = await api("POST", `/requests/${r.id}/status`, { status: pick, said: words.value, send: true });
      form.replaceChildren(h("p", { class: "done-msg", role: "status" }, out.done || "Sent."));
      setTimeout(() => { form.closeSheet?.(); reload(); }, 1200);
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
      send.disabled = false;
    }
  });
  drawChoices();
  preview();
  return form;
}

function noteForm(r, ctx, reload) {
  const { api, h } = ctx;
  const text = h("textarea", { id: "note", class: "input", rows: 3, maxlength: 2000,
    placeholder: "Only people on this dashboard see notes. They're never texted." });
  const error = h("p", { class: "error", role: "alert" });
  const save = h("button", { type: "button", class: "primary", onclick: async () => {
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
  const form = h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("label", { class: "vh", for: "note" }, "Note"), text, save, error);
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
  const form = h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    h("div", { class: "field" }, h("label", { for: "fix-summary" }, "What"), summary),
    h("div", { class: "field" }, h("label", { for: "fix-location" }, "Where"), location),
    h("p", { class: "status-note" }, "The tenant's own words and the priority stay as they are. Every fix is logged."),
    save, error);
  sheet(ctx, "Fix what or where", form);
}

// Old links (the first dashboard's Properties pages) go to Cases.
const toCases = async () => location.replace("#/cases");

export default {
  id: "requests",
  routes: { cases, "requests/{case_id}": request, properties: toCases, "properties/{pid}": toCases },
  menuOf: () => "requests",
  badge: async ({ api }) => (await getCases(api)).cases.filter(isNew).length,
};
