// Desk: the requests an Apollo remote operator has (Apollo Gold), and what they do about them, from a phone first. In the look of
// Cases ("Line B"): the list, then one request with its details in a box that folds, a summary and Apollo's next steps, then Tenant,
// Landlord and Notes, with the text box at the bottom. The summary is Claude's where the server has it (`brief`, bot/desk_brief.py),
// else what the tenant reported and the server's own next step. Tenant and Landlord can take the whole card (Expand). On a computer the list sits on the left and the request is a
// card as tall as the window, with its own scroll: its title and its text box stay put.
// Where the server has it (`chat`, the practice homes only so far), Claude is a tab too, or a second card just like it beside the
// request on a wide window (desk-chat.js): it's one conversation, whichever way it's shown.
//
// The API half is bot/dashboard/modules/desk.py in the apollo repo; the texting service (bot.web_operator) checks every text
// again and words it. This page shows only what those say: a text is "sent" only when the route says so. `sending` means nobody
// knows whether it arrived, and `unsent` that it didn't: call them.
//
// A text goes in two presses: Preview shows exactly what they'll read (send: false), Send sends it. Each Send carries a key of
// the page's own, so the same key never sends twice: a new key for each new message and after the route says no, the same key to
// try again when the answer was lost. What's typed, and a Send whose answer was lost, are kept in this browser until it's settled.

import { deskChat } from "../desk-chat.js?v=3";

const DRAFTS = "apollo.dashboard.desk.draft";   // + .<request>.<tenant|landlord|notes|claude>: {text, key, unsure}
const TABS = "apollo.dashboard.desk.tab";        // + .<request>
const DETAILS = "apollo.dashboard.desk.details";  // "open" or "closed", as it was left on this device
const SIDES = { tenant: "Tenant", landlord: "Landlord", notes: "Notes" };
const BESIDE = window.matchMedia("(min-width: 1200px)");   // room for Claude beside the request
const DEFINITE = [400, 403, 404, 409];  // the route said no: a new key. Anything else may have sent: the same key again
let refresh = null;   // the timer that looks for new texts on the open request
let shownPage = null;     // the request's page that's drawn: an older one's chat stops asking for news
let listCache = null;

const first = (name) => (name || "").trim().split(/\s+/)[0] || "them";
const names = (list) => list.length < 3 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;

// The date, the time and the time zone, in the zone of whoever is looking.
function clock(at) {
  const d = new Date(at * 1000);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
    ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
}

function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function load(id, mode) {
  try { return JSON.parse(localStorage.getItem(`${DRAFTS}.${id}.${mode}`)) || { text: "" }; } catch { return { text: "" }; }
}
function keep(id, mode, draft) {
  try {
    if (draft.text || draft.unsure) localStorage.setItem(`${DRAFTS}.${id}.${mode}`, JSON.stringify(draft));
    else localStorage.removeItem(`${DRAFTS}.${id}.${mode}`);
  } catch {}
}

// By when the landlord was promised an answer, as words, until they've had one. An emergency says that instead.
const heard = (r) => r.heard ?? Boolean(r.answered);   // a server from before says only `answered`
function due(h, r, by = "Answer by") {
  if (r.urgent) return h("span", { class: "status alert" }, "Emergency");
  return !heard(r) && h("span", { class: `status${r.late ? " late" : ""}` }, r.late ? `Late, answer was due ${clock(r.due)}` : `${by} ${clock(r.due)}`);
}
const WAITING = { you: "Waiting for you", tenant: "Waiting for the tenant", landlord: "Waiting for the landlord" };

// ---- the list

async function getList(api, fresh = false) {
  if (!fresh && listCache && Date.now() - listCache.at < 15000) return listCache.data;
  const data = await api("GET", "/desk");
  listCache = { at: Date.now(), data };
  return data;
}

// What needs the operator first: emergencies, then what waits for them, then what waits for someone else. Each as the server sorted it.
function groups(requests) {
  const calm = requests.filter((r) => !r.urgent);
  return [["Emergency", requests.filter((r) => r.urgent)],
    ...["you", "tenant", "landlord"].map((who) => [WAITING[who], calm.filter((r) => r.waiting_on === who)]),
    ["With you", calm.filter((r) => !WAITING[r.waiting_on])]].filter(([, rows]) => rows.length);
}

// The list beside a request can be minimized to a strip, and stays as it was left, on this device.
const LIST = "apollo.dashboard.desk.list";
function minimize(pane, { h, icon }) {
  const button = h("button", { type: "button", class: "list-toggle", onclick: () => {
    const mini = !pane.classList.contains("mini");
    try { localStorage.setItem(LIST, mini ? "mini" : ""); } catch {}
    set(mini);
  } }, icon("list"));
  const set = (mini) => {
    pane.classList.toggle("mini", mini);
    button.setAttribute("aria-expanded", String(!mini));
    button.setAttribute("aria-label", mini ? "Show the list of requests" : "Minimize the list of requests");
    button.title = mini ? "Show the list" : "Minimize the list";
  };
  let mini = false;
  try { mini = localStorage.getItem(LIST) === "mini"; } catch {}
  set(mini);
  pane.prepend(button);
}

// The strip: every request still a press away, by its home and number. A dot: it's waiting for you.
function deskStrip(data, { h }, current) {
  const tile = (r) => h("a", { class: `tile${r.urgent ? " alert" : ""}${r.waiting_on === "you" ? " you" : ""}`, href: `#/desk/${r.id}`, title: r.summary,
    "aria-label": [r.property.name, `#${r.id}`, r.summary, due(h, r)?.textContent, WAITING[r.waiting_on]].filter(Boolean).join(". "),
    "aria-current": String(r.id) === String(current) ? "true" : null },
  h("span", { class: "home" }, r.property.name), h("span", { class: "id" }, `#${r.id}`), !r.urgent && r.late && h("span", { class: "late" }, "Late"));
  return h("div", { class: "strip" }, groups(data.requests).map(([, rows]) => h("div", { class: "rows" }, rows.map(tile))));
}

function deskList(data, ctx, current) {
  const { h } = ctx;
  ctx.setBadge("desk", data.requests.filter((r) => r.waiting_on === "you").length);
  const row = (r) => h("a", { class: `row${r.urgent ? " alert" : ""}`, href: `#/desk/${r.id}`,
    "aria-current": String(r.id) === String(current) ? "true" : null },
    h("span", { class: "top" }, h("strong", {}, r.summary)),
    h("span", { class: "sub" }, r.urgent ? h("span", { class: "status alert" }, WAITING[r.waiting_on] || "Emergency") : due(h, r),
      h("span", {}, r.property.name), r.last && h("span", { class: "age" }, `Last ${r.last.kind === "call" ? "call" : "text"} ${clock(r.last.at)}`)));
  if (!data.requests.length) {
    return [h("div", { class: "page" }, h("h1", {}, "Desk"),
      h("p", { class: "empty" }, "Nothing is with you. When a landlord hands a request over, it shows up here."))];
  }
  return [h("div", { class: "page" }, h("h1", {}, "Desk"), groups(data.requests).map(([name, rows]) => h("section", { class: "group" },
    h("h2", {}, name, " ", h("span", { class: "n" }, rows.length)), h("div", { class: "rows" }, rows.map(row)))))];
}

async function list(main, params, ctx) {
  clearInterval(refresh);
  shownPage = null;
  const data = await getList(ctx.api, true);
  if (ctx.stale()) return;
  if (ctx.wide && data.requests.length) return location.replace(`#/desk/${groups(data.requests)[0][1][0].id}`);
  main.className = "";
  main.replaceChildren(...deskList(data, ctx, null));
  window.scrollTo(0, 0);
}

// ---- one request

async function one(main, { case_id }, ctx) {
  const { api, h, icon } = ctx;
  clearInterval(refresh);
  const id = case_id;
  const [got, listData] = await Promise.all([api("GET", `/desk/${encodeURIComponent(id)}`), ctx.wide ? getList(api) : null]);
  if (ctx.stale()) return;
  let data = got;
  let mode = sessionStorage.getItem(`${TABS}.${id}`) || (data.chat ? "claude" : "tenant");
  const sides = () => (data.chat && !BESIDE.matches ? { claude: "Claude", ...SIDES } : SIDES);
  if (!sides()[mode]) mode = "tenant";
  const photos = new Map();   // n -> data, once loaded
  const head = h("header", { class: "desk-head" });   // stays put on a computer, as the box at the bottom does
  const content = h("div", { class: "case desk" });
  const notice = h("p", { class: "desk-notice", role: "status", "aria-live": "polite" });
  let dock = null;
  let full = false;   // Tenant or Landlord has the whole card
  const busy = () => content.querySelector(".call, .give-back .buttons");   // a form open on the page: don't draw over it

  const reload = async () => {
    try {
      const fresh = await api("GET", `/desk/${encodeURIComponent(id)}`);
      if (location.hash !== `#/desk/${id}` || busy()) return;
      if (JSON.stringify(fresh) !== JSON.stringify(data)) {
        const only = JSON.stringify({ ...fresh, brief: 0 }) === JSON.stringify({ ...data, brief: 0 });
        data = fresh;
        if (only) return content.querySelector(".brief")?.replaceWith(summary());   // the rest stays as it is under the operator's hands
        draw();
        dock?.people();
      }
    } catch (e) {
      if (e.status === 404) { listCache = null; location.replace("#/desk"); }
    }
  };

  function say(text, bad = false) {
    notice.textContent = text || "";
    notice.className = `desk-notice${bad ? " bad" : ""}`;
    notice.setAttribute("role", bad ? "alert" : "status");
  }

  async function post(path, body) {
    try {
      return await api("POST", `/desk/${encodeURIComponent(id)}${path}`, body);
    } catch (e) {
      if (e.message !== "signed out") say(e.message, true);
      return null;
    }
  }

  // The people on one side: those a text goes to, and why one can't get it, with "I called them".
  function people(side) {
    return h("ul", { class: "desk-people" }, data[side].map((p) => {
      const li = h("li", { "data-person": p.id }, h("span", { class: "who" }, h("strong", {}, p.name),
        p.texted && h("button", { type: "button", class: "link small", onclick: () => li.append(callForm(p, li)) }, "I called them")),
      p.why && h("p", { class: p.texted ? "why" : "muted" }, p.why));
      return li;
    }));
  }

  function callForm(p, li) {
    li.querySelector(".call")?.remove();
    const words = h("textarea", { class: "input", rows: 2, maxlength: 2000, "aria-label": `What you and ${first(p.name)} said, optional` });
    const save = h("button", { type: "button", class: "primary small", onclick: async () => {
      save.disabled = true;
      if (await post("/note", { kind: "call", to: p.id, text: words.value })) {
        say(`Written down: you called ${first(p.name)}.`);
        form.remove();   // first: while it's open, reload() leaves the page as it is
        reload();
      } else save.disabled = false;
    } }, "Save the call");
    const form = h("div", { class: "form call" }, h("label", {}, `What you and ${first(p.name)} said, optional`), words,
      h("div", { class: "buttons" }, save, h("button", { type: "button", class: "link", onclick: () => form.remove() }, "Cancel")));
    queueMicrotask(() => words.focus());
    return form;
  }

  // What they and the operator wrote each other, oldest first.
  function talk(side) {
    const byId = new Map(data[side].map((p) => [p.id, p]));
    const texts = data[side].flatMap((p) => p.texts.map((t) => ({ ...t, person: p })))
      .sort((a, b) => a.at - b.at || a.id - b.id);
    const report = side === "tenant" && reported();
    if (!texts.length && !report) return h("p", { class: "muted" }, "No texts yet.");
    return h("div", { class: "talk" }, report, texts.map((t) => {
      const who = first(byId.get(t.person.id)?.name);
      const pics = t.photos ? ` (${t.photos} ${t.photos === 1 ? "photo" : "photos"})` : "";
      if (t.kind === "from") {
        const answer = !t.apollo && h("button", { type: "button", class: "link small", onclick: async (e) => {
          const button = e.currentTarget;
          button.disabled = true;
          const out = await post("/let-apollo", { log_id: t.id });
          if (out) { say(out.done); reload(); } else button.disabled = false;
        } }, "Let Apollo answer");
        return h("div", { class: "msg" }, h("span", { class: "by" }, `${who}, ${clock(t.at)}`),
          h("p", { class: "bubble" }, t.text + pics), t.apollo ? h("span", { class: "by" }, "Apollo answers this one too.") : answer);
      }
      const what = { to: `To ${who}, ${clock(t.at)}`, sending: `To ${who}, ${clock(t.at)}. Nobody knows whether it arrived. `
        + "Ask before you send it again.", unsent: `To ${who}, ${clock(t.at)}. It didn't reach them. Call them.` }[t.kind];
      return h("div", { class: `msg ours${t.kind === "to" ? "" : " trouble"}` }, h("p", { class: "bubble" }, t.text), h("span", { class: "by" }, what));
    }));
  }

  // What the tenant wrote when they reported it, and their photos: the first message of their conversation.
  function reported() {
    const r = data.request;
    const said = data.words || (r.details || "").trim();
    const pics = data.photos.length > 0 && h("div", { class: "photos" }, data.photos.map((n) => photos.has(n)
      ? h("img", { src: `data:image/jpeg;base64,${photos.get(n)}`, alt: `The tenant's photo ${n}`,
        onclick: (e) => e.currentTarget.classList.toggle("big") })
      : h("span", { class: "slot" }, `Photo ${n}`)));
    return (said || pics) && h("div", { class: "msg" }, h("span", { class: "by" }, `${data.tenant[0] ? first(data.tenant[0].name) : "The tenant"} reported it, ${clock(r.created)}`),
      said && h("p", { class: "bubble" }, said), pics);
  }

  // Where it stands. Without Claude's: what the tenant reported, and the next step as the server works it out.
  function summary() {
    const b = data.brief || {};
    const at = b.lead && { ready: `Updated ${clock(b.at)}`, writing: "Updating…", failed: `Couldn't be updated since ${clock(b.at)}` }[b.state];
    const row = (name, words, next) => words && h("div", { class: next ? "nx" : null }, h("dt", {}, name), h("dd", {}, words));
    return h("section", { class: "brief" }, h("h2", {}, "Summary", h("span", { role: "status" }, at || (b.state === "writing" && "Being written…"))),
      h("p", { class: "lead" }, b.lead || data.words || data.request.details || data.request.summary),
      h("dl", {}, row("What happened last", b.last), row("Next", b.next || data.next?.do, true)));
  }

  function notes() {
    if (!data.notes.length) return h("p", { class: "muted" }, "No notes yet. Notes stay on the Desk: they're never texted.");
    return h("ul", { class: "notes" }, data.notes.map((n) => h("li", {},
      h("span", { class: "words" }, n.kind === "call" ? [h("strong", {}, `Called ${first(n.to)}`), n.text && `: ${n.text}`] : n.text),
      h("span", { class: "by" }, `${n.by}, ${clock(n.at)}`))));
  }

  function draw() {
    const r = data.request;
    const fact = (name, ...value) => h("div", {}, h("dt", {}, name), h("dd", {}, ...value));
    const people_ = (side) => data[side].filter((p) => p.texted).map((p) => p.name).join(", ") || data[side].map((p) => p.name).join(", ");
    let kept = null;   // until someone folds or opens it: open on a computer, folded on a phone, where the summary would be off the screen
    try { kept = localStorage.getItem(DETAILS); } catch {}
    const isOpen = kept ? kept === "open" : matchMedia("(min-width: 900px)").matches;
    const details = h("details", { class: "meta", open: isOpen, }, h("summary", { onclick: () => {
      try { localStorage.setItem(DETAILS, details.open ? "closed" : "open"); } catch {}   // it's about to change
    } }, "Details", h("span", { class: "short" }, [people_("tenant"), r.property.name].filter(Boolean).join(", "), (r.urgent || r.late) && due(h, r)), icon("down")),
    h("dl", { class: "desk-facts" },
      r.urgent ? fact("Priority", due(h, r), r.late && h("span", {}, "Nobody reached yet"))
        : !heard(r) && fact("Answer landlord by", h("span", { class: `status${r.late ? " late" : ""}` }, clock(r.due), r.late && ". Late")),
      fact("Reported", clock(r.created)),
      fact("Handed over", clock(r.taken)),
      people_("tenant") && fact("Tenant", people_("tenant")),
      people_("landlord") && fact("Landlord", people_("landlord")),
      fact("Property", [r.property.name, r.property.address].filter(Boolean).join(", ")),
      r.location && fact("Where", r.location)),
    h("div", { class: "meta-foot" }, h("a", { class: "link small", href: `#/knowledge/${r.property.id}`, target: "_blank", rel: "noopener" }, `${r.property.name} property page`),
      backButton()));
    const wide = full && (mode === "tenant" || mode === "landlord");   // Notes and Claude have no Expand
    page.classList.toggle("full", wide);
    const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Who" }, Object.entries(sides()).map(([key, label]) => h("button", {
      type: "button", role: "tab", "aria-selected": String(mode === key), onclick: () => {
        if (mode === key) return;
        mode = key;
        sessionStorage.setItem(`${TABS}.${id}`, key);
        draw();
        newDock();
        content.querySelector("[role=tab][aria-selected=true]").focus();   // drawn again: the keyboard stays where it was
      } }, label, key === "notes" && data.notes.length > 0 && [" ", h("span", { class: "n" }, data.notes.length)])));
    const grower = (mode === "tenant" || mode === "landlord") && h("button", { type: "button", class: "link small grow", "aria-expanded": String(wide), onclick: () => {
      full = !full;
      draw();
      content.querySelector(".grow").focus();
      if (full) content.scrollTop = content.scrollHeight;   // the newest texts, by the box
    } }, icon(wide ? "collapse" : "expand"), h("span", {}, wide ? "Collapse" : "Expand"));
    head.replaceChildren(h("a", { class: "link back phone-only", href: "#/desk" }, "All requests"),
      h("h1", {}, r.summary), h("span", { class: "pill id" }, `#${r.id}`));
    content.replaceChildren(...[
      details,
      summary(),
      data.next_steps.length > 0 && h("section", { class: "steps" }, h("h2", {}, "Apollo's next steps for the landlord"),
        data.next_steps.map((line) => h("p", {}, line))),
      h("section", { class: "desk-tabs" }, h("div", { class: "tab-row" }, tabs, grower), h("div", { class: "tab-panel", role: "tabpanel" },
        mode === "claude" ? claude.body : mode === "notes" ? notes() : [people(mode), talk(mode)]))].filter(Boolean));
  }

  // Back: two presses, the second says what happens. At the end of Details.
  function backButton() {
    const box = h("div", { class: "give-back" });
    const ask = () => box.replaceChildren(h("p", {}, `Give #${data.request.id} back? The landlord and the tenant are texted that it's the `
      + "landlord's again, and you can't text them about it from here any more."),
    h("div", { class: "buttons" }, h("button", { type: "button", class: "primary small", onclick: async (e) => {
      e.currentTarget.disabled = true;
      const out = await post("/back", {});
      if (!out) return ask();
      listCache = null;
      box.replaceChildren(h("p", { class: "done-msg", role: "status" }, out.done));
      setTimeout(() => { if (location.hash === `#/desk/${id}`) location.hash = "#/desk"; }, 2500);
    } }, "Yes, give it back"), h("button", { type: "button", class: "link", onclick: () => draw() }, "Cancel")));
    box.append(h("button", { type: "button", class: "link small quiet", onclick: ask }, "Give it back to the landlord"));
    return box;
  }

  // ---- the box at the bottom: a text to the tenant or the landlord, or a note

  function newDock() {
    const old = dock?.node;
    dock = mode === "claude" ? claudeDock() : mode === "notes" ? noteDock() : textDock(mode);
    if (old) old.replaceWith(dock.node);
    else rest.append(dock.node);
    keyboard(dock.node);
    fit(page, dock.node);
    say("");
  }

  function claudeDock() {
    return { node: h("div", { class: "desk-dock" }, notice, claude.input, claude.foot), people: () => {} };
  }

  function noteDock() {
    const draft = load(id, "notes");
    const box = h("textarea", { id: "desk-text", rows: 1, maxlength: 2000, placeholder: "Write a note for the Desk" });
    box.value = draft.text;
    const save = h("button", { type: "button", class: "primary" }, "Save note");
    const ready = () => { save.disabled = !box.value.trim(); };
    ready();
    box.addEventListener("input", () => { grow(box); keep(id, "notes", { text: box.value }); ready(); });
    save.addEventListener("click", async () => {
      if (!box.value.trim()) return;
      save.disabled = true;
      if (await post("/note", { kind: "note", text: box.value })) {
        keep(id, "notes", { text: "" });
        box.value = "";
        grow(box);
        say("Note saved.");
        reload();
      }
      ready();
    });
    const node = h("div", { class: "desk-dock" }, notice, h("div", { class: "composer" },
      h("label", { class: "vh", for: "desk-text" }, "A note"), box, save));
    queueMicrotask(() => grow(box));
    return { node, people: () => {} };
  }

  function textDock(side) {
    let draft = load(id, side);
    let shown = null;   // the preview: exactly what they'll read
    const box = h("textarea", { id: "desk-text", rows: 1, maxlength: 1600 });
    box.value = draft.text;
    const ahead = h("div", { class: "ahead" });
    const go = h("button", { type: "button", class: "primary" }, "Preview");
    const save = () => keep(id, side, draft);
    const label = h("label", { class: "vh", for: "desk-text" }, "");
    const reach = () => data[side].filter((p) => p.texted && p.can_text).map((p) => first(p.name));
    const cant = () => data[side].filter((p) => p.texted && !p.can_text);

    // Who can't get it, and why, before anything is sent: with "I called them", which opens in the list above.
    const whys = () => cant().map((p) => h("p", { class: "why" }, p.why, " ", h("button", { type: "button", class: "link small",
      onclick: () => {
        const li = content.querySelector(`[data-person="${p.id}"]`);
        li?.querySelector(".who button")?.click();
        li?.scrollIntoView({ block: "center" });
      } }, "I called them")));

    function showPeople() {
      const to = reach();
      box.placeholder = to.length ? `Text ${names(to)}` : `Text the ${side}`;
      label.textContent = box.placeholder;
      if (!shown && !draft.unsure) ahead.replaceChildren(...whys());
    }

    // What's shown above the box: nothing yet, the preview with Send, or a Send whose answer was lost.
    function stage() {
      box.readOnly = Boolean(draft.unsure);
      if (draft.unsure) {
        go.textContent = "Send again";
        go.disabled = false;
        ahead.replaceChildren(h("p", { class: "why" }, "Apollo didn't say whether this went. Press Send again: if it went, it won't go twice."),
          h("button", { type: "button", class: "link small quiet", onclick: () => {
            draft = { text: draft.text };
            shown = null;   // so it takes a new Preview, after the list shows whether that one may have gone
            save();
            stage();
            reload();
          } }, "Don't send it"));
        return;
      }
      if (!shown) {
        go.textContent = "Preview";
        go.disabled = !box.value.trim();
        showPeople();
        return;
      }
      const to = reach();
      go.textContent = to.length ? `Send to ${names(to)}` : "Send";
      go.disabled = !to.length;
      ahead.replaceChildren(...[
        h("div", { class: "draft" }, h("span", { class: "label" }, to.length ? `${names(to)} will read` : "Nobody here can get your text"),
          h("p", { class: "text" }, shown)),
        side === "tenant" && shown.includes("$") && h("p", { class: "why" }, "There's a $ in this. Tenants don't see costs: "
          + "take it out unless you mean them to."),
        whys(),
        h("button", { type: "button", class: "link small quiet", onclick: () => { shown = null; stage(); box.focus(); } }, "Change it"),
      ].flat().filter(Boolean));
    }

    box.addEventListener("input", () => {
      grow(box);
      if (shown) shown = null;
      draft.text = box.value;
      save();
      stage();
    });

    async function preview() {
      go.disabled = true;
      say("");
      const out = await post("/text", { to: side, text: box.value, send: false });
      if (out && box.value === draft.text) shown = out.text;
      stage();
    }

    async function send() {
      if (!draft.key) draft.key = newKey();
      draft.text = box.value;
      draft.unsure = true;   // until the route answers
      save();
      go.disabled = true;
      say("");
      let out = null;
      try {
        out = await api("POST", `/desk/${encodeURIComponent(id)}/text`, { to: side, text: draft.text, send: true, key: draft.key });
      } catch (e) {
        if (e.message === "signed out") return;
        if (DEFINITE.includes(e.status)) {
          draft = { text: draft.text };   // it said no: a new Send gets a new key
          shown = null;
          say(e.message, true);
        } else {
          say(e.message, true);
        }
        save();
        stage();
        return;
      }
      draft = { text: "" };
      save();
      shown = null;
      box.value = "";
      grow(box);
      say(out.done);
      stage();
      reload();
    }

    go.addEventListener("click", () => (draft.unsure || shown ? send() : preview()));
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !go.disabled) go.click();
    });
    stage();
    const node = h("div", { class: "desk-dock" }, notice, ahead, h("div", { class: "composer" }, label, box, go));
    queueMicrotask(() => grow(box));
    return { node, people: () => { if (!shown && !draft.unsure) showPeople(); } };
  }

  const rest = h("div", { class: "desk-rest" }, content);
  const page = h("div", { class: "desk-page" }, head, rest);
  const mine = shownPage = {};
  const open = () => shownPage === mine && location.hash === `#/desk/${id}`;
  const beside = h("aside", { class: "desk-claude", "aria-label": "Claude" });
  const besideNotice = h("p", { class: "desk-notice bad", role: "alert" });
  const claude = data.chat && deskChat(ctx, { id, open, grow, changed: reload, draft: load(id, "claude").text, keep: (text) => keep(id, "claude", { text }),
    post: async (path, body) => {
      besideNotice.textContent = "";
      const out = await post(path, body);
      if (!out && beside.isConnected) { besideNotice.textContent = notice.textContent; say(""); }   // said where they're looking
      return out;
    } });
  // Beside the request on a wide window, else a tab: the same nodes either way, so nothing is lost when the window changes.
  const place = () => {
    if (!open()) return BESIDE.removeEventListener("change", place);
    if (BESIDE.matches) {
      beside.replaceChildren(h("header", { class: "desk-head" }, h("h2", {}, "Claude"), claude.foot), h("div", { class: "desk-rest" },
        h("div", { class: "chat-scroll", tabindex: "0", role: "region", "aria-label": "You and Claude" }, claude.body),
        h("div", { class: "desk-dock" }, besideNotice, claude.input)));
      page.after(beside);
    } else beside.remove();
    if (!sides()[mode]) mode = "tenant";
    draw();
    newDock();
    return claude.toEnd();
  };
  draw();
  newDock();
  if (ctx.wide) {
    const listPane = main.querySelector(".pane-list");
    const scroll = listPane ? listPane.scrollTop : 0;
    main.className = "split desk-split";
    const pane = h("nav", { class: "pane-list", "aria-label": "Desk" }, ...deskList(listData, ctx, id), deskStrip(listData, ctx, id));
    minimize(pane, ctx);
    main.replaceChildren(pane, h("div", { class: `pane-content${claude ? " with-claude" : ""}` }, page));
    pane.scrollTop = scroll;
    if (claude) main.classList.add("wider");
  } else {
    main.className = "";
    main.replaceChildren(page);
    window.scrollTo(0, 0);
  }

  if (claude) {
    if (BESIDE.matches) place();
    BESIDE.addEventListener("change", place);
    claude.watch();
  }
  // Photos come after the page: they're large.
  if (data.photos.length) {
    api("GET", `/desk/${encodeURIComponent(id)}/photos`).then((out) => {
      for (const p of out.photos) photos.set(p.n, p.data);
      if (location.hash === `#/desk/${id}` && !busy()) draw();
    }).catch(() => {});
  }
  // New texts show up while it's open: looked for every 20 seconds, and when the page comes back into view.
  refresh = setInterval(() => {
    if (location.hash !== `#/desk/${id}`) return clearInterval(refresh);
    if (document.visibilityState === "visible") reload();
  }, 20000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && location.hash === `#/desk/${id}`) reload();
  }, { once: true });
}

function grow(box) {
  box.style.height = "auto";
  box.style.height = `${Math.min(box.scrollHeight + box.offsetHeight - box.clientHeight, 140)}px`;
}

// On a phone the box sits at the bottom, above the keyboard when it's open (the visual viewport), and the page leaves room for it.
function keyboard(node) {
  const vv = window.visualViewport;
  if (!vv) return;
  let shown = false;
  const place = () => {
    if (!node.isConnected) {   // not on the page yet, or gone from it
      if (shown) { vv.removeEventListener("resize", place); vv.removeEventListener("scroll", place); }
      return;
    }
    shown = true;
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    node.style.bottom = matchMedia("(min-width: 900px)").matches ? "" : `${covered}px`;
  };
  vv.addEventListener("resize", place);
  vv.addEventListener("scroll", place);
  requestAnimationFrame(place);
}

function fit(page, dock) {
  new ResizeObserver(() => {
    page.style.paddingBottom = matchMedia("(min-width: 900px)").matches ? "" : `${dock.offsetHeight + 16}px`;
  }).observe(dock);
}

export default {
  id: "desk",
  routes: { desk: list, "desk/{case_id}": one },
  menuOf: () => "desk",
  forget: () => { listCache = null; clearInterval(refresh); shownPage = null; },   // demo mode, See as or the homes changed
  badge: async ({ api }) => (await getList(api)).requests.filter((r) => r.waiting_on === "you").length,
};
