// Requests: the properties you may see, each property's requests, and one request with its timeline.
// Steps 1–3 of the plan. The API half is bot/dashboard/modules/requests.py in the apollo repo, which decides
// who sees and changes what; nothing here is a security check.
//
// A status change is a landlord's YES: the page first shows exactly what the tenant will read, and Save sends it,
// through the same code as a YES by text. Operators and admins see why they can't change a status yet.

// Into the page, leaving out what's false or empty (h() does the same for a node's children).
const show = (main, ...nodes) => main.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false && n !== ""));

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

const DAY = 86400;

function when(at) {
  const d = new Date(at * 1000);
  const ago = Date.now() / 1000 - at;
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (ago < DAY && d.getDate() === new Date().getDate()) return `Today, ${time}`;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric", year: ago > 300 * DAY ? "numeric" : undefined })}, ${time}`;
}

function age(at) {
  const s = Date.now() / 1000 - at;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < DAY) return `${Math.round(s / 3600)} h`;
  return plural(Math.round(s / DAY), "day", "days");
}

function chips(h, r) {
  return h("span", { class: "chips" },
    r.priority === "emergency" && h("span", { class: "chip chip-emergency" }, "Emergency"),
    h("span", { class: `chip chip-status${r.status === "done" ? " chip-done" : ""}` }, r.status));
}

function back(h, href, text) {
  return h("p", { class: "dash-back" }, h("a", { href }, `← ${text}`));
}

// ---- all properties

async function properties(main, params, { api, h }) {
  const { properties, statuses } = await api("GET", "/properties");
  const cards = properties.map((p) => h("a", { class: "card card-link", href: `#/properties/${encodeURIComponent(p.id)}` },
    h("h2", {}, p.name),
    p.address && h("p", { class: "address" }, p.address),
    h("p", { class: "count" }, p.open ? plural(p.open, "open request", "open requests") : "No open requests"),
    h("div", { class: "chips" },
      p.emergencies > 0 && h("span", { class: "chip chip-emergency" }, plural(p.emergencies, "emergency", "emergencies")),
      statuses.filter((s) => p.by_status[s]).map((s) => h("span", { class: "chip" }, `${p.by_status[s]} ${s}`)))));
  show(main, 
    h("h1", {}, "Properties"),
    properties.length
      ? h("div", { class: "cards" }, cards)
      : h("p", { class: "dash-note" }, "No properties yet. Ask Apollo's admin if that's wrong."));
}

// ---- one property's requests

async function property(main, { pid }, { api, h }) {
  const { property: p, requests } = await api("GET", `/properties/${encodeURIComponent(pid)}/requests`);
  let showing = "open";
  const list = h("div", { class: "rows" });
  const tabs = h("div", { class: "tabs", role: "tablist" });

  function draw() {
    const rows = requests.filter((r) => (showing === "open") === (r.status !== "done"));
    rows.sort((a, b) => (showing === "open" ? (b.priority === "emergency") - (a.priority === "emergency") : 0) || b.created - a.created);
    tabs.replaceChildren(...[["open", "Open"], ["done", "Done"]].map(([key, label]) => {
      const n = requests.filter((r) => (key === "open") === (r.status !== "done")).length;
      return h("button", { type: "button", role: "tab", "aria-selected": String(showing === key),
        onclick: () => { showing = key; draw(); } }, `${label} (${n})`);
    }));
    list.replaceChildren(...(rows.length ? rows.map((r) =>
      h("a", { class: `row${r.priority === "emergency" ? " row-emergency" : ""}`, href: `#/requests/${r.id}` },
        h("span", { class: "row-main" },
          h("strong", {}, r.summary),
          h("span", { class: "row-sub" }, `#${r.id} · ${r.location} · ${r.reporter}`)),
        h("span", { class: "row-side" }, chips(h, r), h("span", { class: "row-age" }, age(r.created)))))
      : [h("p", { class: "dash-note" }, showing === "open" ? "No open requests." : "Nothing done yet.")]));
  }

  draw();
  show(main, back(h, "#/properties", "Properties"), h("h1", {}, p.name),
    p.address && h("p", { class: "lede" }, p.address), tabs, list);
}

// ---- one request

async function request(main, { case_id }, ctx) {
  const { api, h } = ctx;
  const data = await api("GET", `/requests/${encodeURIComponent(case_id)}`);
  const r = data.request;
  const reload = () => request(main, { case_id }, ctx);

  const timeline = h("ol", { class: "timeline" }, data.timeline.map((t) =>
    h("li", { class: `t-${t.kind}` },
      h("span", { class: "t-when" }, when(t.at)),
      h("span", { class: "t-what" }, t.text),
      t.words && h("blockquote", {}, t.words))));

  show(main, 
    back(h, `#/properties/${encodeURIComponent(r.property.id)}`, r.property.name),
    h("div", { class: "req-head" }, h("h1", {}, r.summary), chips(h, r)),
    h("p", { class: "lede" }, `Request #${r.id} · ${r.location} · from ${r.reporter} · ${when(r.created)}`),
    r.details && h("section", { class: "panel" }, h("h2", {}, "What the tenant sent"), h("p", { class: "words" }, r.details)),
    h("div", { class: "req-grid" },
      h("section", { class: "panel" }, h("h2", {}, "What happened"), data.timeline.length ? timeline
        : h("p", { class: "dash-note" }, "Nothing on record yet.")),
      h("div", { class: "req-actions" },
        statusPanel(data, ctx, reload),
        notePanel(r, ctx, reload),
        correctPanel(r, ctx, reload))));
}

function statusPanel(data, { api, h }, reload) {
  const r = data.request;
  if (!data.can.status) {
    return h("section", { class: "panel" }, h("h2", {}, "Status"), h("p", {}, chips(h, r)),
      h("p", { class: "dash-note" }, data.status_note));
  }
  const select = h("select", { id: "status" }, data.statuses.map((s) => h("option", { value: s, selected: s === r.status }, s)));
  const said = h("textarea", { id: "said", rows: 3, maxlength: 600, placeholder: "Optional, e.g. The plumber comes Thursday between 2 and 4." });
  const preview = h("div", { class: "preview", hidden: true });
  const error = h("p", { class: "dash-error", role: "alert" });
  const check = h("button", { type: "button", class: "button small" }, "Preview the text");
  let ready = null;

  const changed = () => { ready = null; preview.hidden = true; check.textContent = "Preview the text"; };
  select.addEventListener("change", changed);
  said.addEventListener("input", changed);

  check.addEventListener("click", async () => {
    error.textContent = "";
    const body = { status: select.value, said: said.value, send: !!ready };
    check.disabled = true;
    try {
      const out = await api("POST", `/requests/${r.id}/status`, body);
      if (!ready) {
        ready = out;
        preview.replaceChildren(
          h("p", { class: "preview-label" }, "Your tenant"),
          h("p", { class: "bubble" }, out.tenant),
          out.card && h("details", {}, h("summary", {}, "As your YES card by text would read"), h("p", { class: "words" }, out.card)));
        preview.hidden = false;
        check.textContent = "Send it";
      } else {
        preview.replaceChildren(h("p", { class: "dash-ok" }, out.done));
        setTimeout(reload, 1200);
      }
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
    } finally {
      check.disabled = false;
    }
  });

  return h("section", { class: "panel form" }, h("h2", {}, "Change the status"),
    h("label", { for: "status" }, "Status"), select,
    h("label", { for: "said" }, "Your words for the tenant"), said,
    h("p", { class: "hint" }, "Nothing is sent until you press Send it, after seeing the text."),
    preview, check, error);
}

function notePanel(r, { api, h }, reload) {
  const text = h("textarea", { id: "note", rows: 3, maxlength: 2000, placeholder: "Only staff see notes. They're never texted." });
  const error = h("p", { class: "dash-error", role: "alert" });
  const save = h("button", { type: "button", class: "button small", onclick: async () => {
    error.textContent = "";
    try {
      await api("POST", `/requests/${r.id}/notes`, { text: text.value });
      reload();
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
    }
  } }, "Add note");
  return h("section", { class: "panel form" }, h("h2", {}, h("label", { for: "note" }, "Add a note")), text, save, error);
}

function correctPanel(r, { api, h }, reload) {
  const summary = h("input", { id: "fix-summary", value: r.summary, maxlength: 160 });
  const location = h("input", { id: "fix-location", value: r.location, maxlength: 80 });
  const error = h("p", { class: "dash-error", role: "alert" });
  const save = h("button", { type: "button", class: "button small", onclick: async () => {
    error.textContent = "";
    const body = {};
    if (summary.value.trim() !== r.summary) body.summary = summary.value;
    if (location.value.trim() !== r.location) body.location = location.value;
    try {
      await api("POST", `/requests/${r.id}/correct`, body);
      reload();
    } catch (e) {
      if (e.message !== "signed out") error.textContent = e.message;
    }
  } }, "Save correction");
  return h("details", { class: "panel form" }, h("summary", {}, "Correct the details"),
    h("label", { for: "fix-summary" }, "What"), summary,
    h("label", { for: "fix-location" }, "Where"), location,
    h("p", { class: "hint" }, "The tenant's own words and the priority stay as they are. Every correction is logged."),
    save, error);
}

export default {
  id: "requests",
  routes: { properties, "properties/{pid}": property, "requests/{case_id}": request },
};
