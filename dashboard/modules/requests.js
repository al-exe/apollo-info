// The Dashboard: every request at the properties you may see, in one list (Needs you, Moving, Done), and one request. It's the Desk's
// twin (Alex, 2026-12-25: "it's almost the same as desk [...] Please build it like a mirror"): the same list that
// minimizes, the same card with Details, a summary and tabs, and the same box at the bottom, for notes. A landlord has Apollo AI in the second
// card, as the Desk has (Alex, 2026-12-26), or in a tab on a narrower window (`chat`, bot/landlord_chat.py). Without it, that card has
// the conversation.
// The API half is bot/dashboard/modules/requests.py in the apollo repo, which decides who sees and changes what; nothing here
// is a security check.
//
// Nobody writes to a tenant from here (Alex, 2026-12-25). A landlord reads their own texts with Apollo about the request, answers
// by texting Apollo, and can hand it over to Apollo Operations where the home has that. Apollo's team sees what the tenant reported.

import { deskChat, LANDLORD } from "../desk-chat.js?v=6";
import { clock, details, fit, grow, keyboard, minimize } from "../parts.js?v=1";

const DETAILS = "apollo.dashboard.request.details", LIST = "apollo.dashboard.request.list";   // as each was left on this device
const TABS = "apollo.dashboard.request.tab";   // + .<request>
const DRAFT = "apollo.dashboard.request.draft";   // + .<request>: what was typed to Apollo AI
// Apollo's A, from the logo at the top.
function mark() {
  const svg = document.querySelector(".bar .logo svg").cloneNode(true);
  svg.setAttribute("viewBox", "3 4 58 57");
  while (svg.children.length > 1) svg.lastElementChild.remove();
  return svg;
}
const BESIDE = window.matchMedia("(min-width: 1200px)");   // room for Apollo AI, or the conversation, beside the request
let refresh = null;     // the timer that looks for news on the open request
let shownPage = null;   // the one that's drawn: an older one stops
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

const isNew = (c) => c.status === "new";
const emergency = (c) => c.priority === "emergency";

// ---- the list

// A status as a word, in red for an emergency that nobody has moved yet.
function statusWord(h, c) {
  return h("span", { class: `status${emergency(c) && isNew(c) ? " alert" : ""}` }, cap(c.status));
}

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
  const group = (title, rows) => h("section", { class: "group" }, h("h2", {}, title, " ", h("span", { class: "n" }, rows.length)), h("div", { class: "rows" }, rows));

  const filters = data.properties.length > 1 && data.cases.length > 0 && h("div", { class: "filters", role: "group",
    "aria-label": "Property" }, [{ id: "all", name: "All" }, ...data.properties].map((p) => h("button", { type: "button",
    "aria-pressed": String(pick === p.id), onclick: () => { sessionStorage.setItem(FILTER, p.id); redraw(); } }, p.name)));

  if (!data.cases.length) {
    const title = h("h1", {}, "Dashboard");
    if (!data.properties.length) {
      return [h("div", { class: "page" }, title, h("p", { class: "empty" }, "No properties yet. Ask Apollo's admin if that's wrong."))];
    }
    const nothing = h("p", { class: "empty" }, "Nothing needs you. When a tenant texts Apollo, their request shows up here.");
    // On a phone a new landlord's welcome sits under the title; on a computer it fills the right side (cases(), below).
    if (!ctx.wide) return [h("div", { class: "page" }, title, newLandlord(data, ctx) && welcome(h, data, ctx), nothing)];
    const none = (name) => h("section", { class: "group" }, h("h2", {}, name), h("p", { class: "none" }, "None yet"));
    return [h("div", { class: "page" }, title, h("section", { class: "group" }, h("h2", {}, "Needs you"), nothing),
      none("Moving"), none("Done"))];
  }
  return [h("div", { class: "page" }, h("h1", {}, "Dashboard"), filters,
    needs.length > 0 && group("Needs you", needs.map((c) => row(c, c.created))),
    moving.length > 0 && group("Moving", moving.map((c) => row(c, c.changed))),
    !needs.length && !moving.length && h("p", { class: "empty" }, "Nothing needs you, and nothing is in progress."),
    done.length > 0 && h("section", { class: "group" },
      h("div", { class: "group-head" }, h("h2", {}, "Done ", h("span", { class: "n" }, done.length)),
        h("button", { type: "button", class: "link small", "aria-expanded": String(showDone), onclick: () => {
          sessionStorage.setItem("apollo.dashboard.cases.done", showDone ? "0" : "1");
          redraw();
        } }, showDone ? "Hide" : "Show")),
      showDone && h("div", { class: "rows open" }, done.map((c) => row(c, c.changed)))))];
}

// The strip, when the list is minimized: what's open still a press away, by its home and number. A dot: it needs you.
function strip(data, { h }, current) {
  const open = data.cases.filter((c) => c.status !== "done" || String(c.id) === String(current));
  const part = (cases) => cases.length > 0 && h("div", { class: "rows" }, cases.map((c) => h("a", {
    class: `tile${emergency(c) && isNew(c) ? " alert" : ""}${isNew(c) ? " you" : ""}`, href: `#/requests/${c.id}`, title: c.summary,
    "aria-label": [c.property.name, `#${c.id}`, c.summary, cap(c.status)].join(". "), "aria-current": String(c.id) === String(current) ? "true" : null },
  h("span", { class: "home" }, c.property.name), h("span", { class: "id" }, `#${c.id}`))));
  return h("div", { class: "strip" }, part(open.filter(isNew).sort((a, b) => emergency(b) - emergency(a) || b.created - a.created)),
    part(open.filter((c) => !isNew(c)).sort((a, b) => b.changed - a.changed)));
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
      card("What you'll do here", "Open a request to read your tenant's own words, Apollo's next step and your texts with "
        + "Apollo about it. To answer, text Apollo.")))];
}

// The first case to open on a computer: what needs you, else what's moving, else the latest done.
function topCase(data) {
  const order = (c) => (isNew(c) ? (emergency(c) ? 0 : 1) : MOVING.includes(c.status) ? 2 : 3);
  return [...data.cases].sort((a, b) => order(a) - order(b) || b.created - a.created)[0];
}

async function cases(main, params, ctx) {
  const { h } = ctx;
  clearInterval(refresh);
  shownPage = null;
  const data = await getCases(ctx.api, true);
  if (ctx.stale()) return;
  // On a computer the list is always beside a case, so open the one at the top.
  if (ctx.wide && data.cases.length) return location.replace(`#/requests/${topCase(data).id}`);
  const draw = () => {
    const list = caseList(data, ctx, null, draw);
    if (ctx.wide && newLandlord(data, ctx)) {
      main.className = "split desk-split";
      main.replaceChildren(h("nav", { class: "pane-list", "aria-label": "Requests" }, ...list),
        h("div", { class: "pane-content first-visit" }, ...welcome(h, data, ctx)));
    } else {
      main.className = "";
      main.replaceChildren(...list);
    }
  };
  draw();
  window.scrollTo(0, 0);
}

// ---- one request

const stored = (id) => { try { return localStorage.getItem(`${DRAFT}.${id}`) || ""; } catch { return ""; } };
function store(id, text) {
  try { if (text) localStorage.setItem(`${DRAFT}.${id}`, text); else localStorage.removeItem(`${DRAFT}.${id}`); } catch {}
}

async function request(main, { case_id: id }, ctx) {
  const { api, h } = ctx;
  clearInterval(refresh);
  const [got, listData] = await Promise.all([api("GET", `/requests/${encodeURIComponent(id)}`), ctx.wide ? getCases(api) : null]);
  if (ctx.stale()) return;
  let data = got, pane = null, dock = null;
  let full = false;   // the conversation has the whole card
  let mode = sessionStorage.getItem(`${TABS}.${id}`);
  const landlord = ctx.me?.user?.role === "landlord";
  const tenant = first(data.request.reporter);
  const head = h("header", { class: "desk-head" }), content = h("div", { class: "case desk" });
  const notice = h("p", { class: "desk-notice", role: "status", "aria-live": "polite" });
  const rest = h("div", { class: "desk-rest" }, content);
  const page = h("article", { class: "desk-page" }, head, rest);
  const talkHead = h("header", { class: "desk-head talk-head" }), talkScroll = h("div", { class: "chat-scroll", tabindex: "0", role: "region", "aria-label": "Conversation" });
  const talkRest = h("div", { class: "desk-rest" }, talkScroll);
  const beside = h("section", { class: "desk-chat", "aria-label": "Conversation and notes" }, talkHead, talkRest);
  const mine = shownPage = {};
  const open = () => shownPage === mine && location.hash === `#/requests/${id}`;
  const chatNotice = h("p", { class: "desk-notice bad", role: "alert" });
  const ai = data.chat && deskChat(ctx, { id, open, grow, who: LANDLORD, changed: () => reload(), draft: stored(id), keep: (text) => store(id, text),
    post: async (path, body) => {
      chatNotice.textContent = "";
      try {
        return await api("POST", `/requests/${encodeURIComponent(id)}${path}`, body);
      } catch (e) {
        if (e.message !== "signed out") chatNotice.textContent = e.message;
        return null;
      }
    } });
  const beside2 = () => ctx.wide && BESIDE.matches;
  const sides = () => [["talk", landlord ? "Apollo" : "Tenant"], ...(ai && !beside2() ? [["ai", LANDLORD.name]] : []), ["notes", "Notes"]];
  const settle = () => { if (!sides().some(([key]) => key === mode)) mode = "talk"; };

  function say(text, bad = false) {
    notice.textContent = text || "";
    notice.className = `desk-notice${bad ? " bad" : ""}`;
    notice.setAttribute("role", bad ? "alert" : "status");
  }

  const reload = async () => {
    try {
      const fresh = await api("GET", `/requests/${encodeURIComponent(id)}`);
      if (!open() || JSON.stringify(fresh) === JSON.stringify(data)) return;
      const over = fresh.can.hand_over !== data.can.hand_over || fresh.handed_over !== data.handed_over;
      data = fresh;
      draw();
      if (over && mode === "talk") newDock(true);
      cache = null;
      if (pane) await list();
    } catch (e) {
      if (e.status === 404) { cache = null; location.replace("#/cases"); }
    }
  };

  async function list() {
    const now = await getCases(api);
    if (!open()) return;
    const was = pane?.querySelector(".page")?.scrollTop || 0;
    const next = h("nav", { class: "pane-list", "aria-label": "Requests" }, ...caseList(now, ctx, id, list), strip(now, ctx, id));
    minimize(next, ctx, LIST, "requests");
    if (pane) pane.replaceWith(next);
    pane = next;
    next.querySelector(".page").scrollTop = was;
  }

  // Where it stands: what the tenant reported, what happened last, and in blue what's next.
  function summary() {
    const r = data.request;
    const last = data.timeline.filter((e) => !["note", "correct", "trying", "said"].includes(e.kind)).at(-1);
    const row = (name, words, next) => words && h("div", { class: next ? "nx" : null }, h("dt", {}, name), h("dd", {}, words));
    return h("section", { class: "brief" }, h("h2", {}, "Summary"), h("p", { class: "lead" }, (r.details || "").trim() || r.summary),
      h("dl", {}, row("Previously", last && `${last.text}, ${clock(last.at)}`),
        data.next_steps.length > 0 ? row("Apollo's next step", [...data.next_steps.map((line) => h("p", {}, line)),
          h("p", { class: "fine" }, "A suggestion, not checked. What happens is your call.")], true)
          : isNew(r) && landlord && !data.handed_over && row("Next", "Text Apollo what you'd like to do.", true)),
      landlord && data.photos.length > 0 && photoRow(r, data.photos, ctx));
  }

  // A landlord: what they and Apollo texted each other about it, or what's on record for one from before Apollo kept that.
  // Apollo's team: what the tenant wrote when they reported it, then what happened with it.
  function talk() {
    if (data.with_apollo?.length) {
      return h("div", { class: "talk" }, data.with_apollo.map((m) => h("div", { class: `msg${m.ours ? "" : " ours"}` },
        h("p", { class: "bubble" }, m.words), h("span", { class: "by" }, `${m.ours ? "Apollo" : "You"}, ${clock(m.at)}`))));
    }
    if (landlord) {
      return h("div", { class: "talk" }, data.timeline.filter((e) => ["sent", "failed", "seen", "status", "said", "operator"].includes(e.kind))
        .map((e) => h("p", { class: "event" }, `${e.text}${e.words ? `: “${e.words}”` : ""}, ${clock(e.at)}`)));
    }
    const r = data.request, said = (r.details || "").trim();
    const pics = data.photos.length > 0 && photoRow(r, data.photos, ctx);
    const after = data.timeline.filter((e) => ["status", "said", "operator"].includes(e.kind));
    return h("div", { class: "talk" }, (said || pics) && h("div", { class: "msg" }, h("span", { class: "by" }, `${tenant} reported it, ${clock(r.created)}`),
      said && h("p", { class: "bubble" }, said), pics),
    after.map((e) => (e.words ? h("div", { class: "msg ours" }, h("p", { class: "bubble" }, e.words), h("span", { class: "by" }, `To ${tenant}, ${clock(e.at)}`))
      : h("p", { class: "event" }, `${e.text}, ${clock(e.at)}`))));
  }

  function notes() {
    if (!data.notes.length) return h("p", { class: "muted" }, "No notes yet. Only you and Apollo's team see notes. They're never texted.");
    return h("ul", { class: "notes" }, data.notes.map((n) => h("li", {}, h("span", { class: "words" }, n.text), h("span", { class: "by" }, `${n.by}, ${clock(n.at)}`))));
  }

  function draw() {
    settle();
    const r = data.request, two = beside2() && !ai, bad = emergency(r) && isNew(r);
    const fact = (name, ...value) => h("div", {}, h("dt", {}, name), h("dd", {}, ...value));
    const landlords = (data.landlords || []).join(", ");
    const status = () => h("span", { class: `status${bad ? " alert" : ""}` }, emergency(r) ? `Emergency, ${r.status}` : cap(r.status));
    const meta = details(ctx, DETAILS, [[landlords || r.reporter, r.property.name].filter(Boolean).join(", "), status()],
      h("dl", { class: "desk-facts" }, fact("Status", status()), fact("Reported", clock(r.created)), r.reporter && fact("Tenant", r.reporter),
        landlords && fact("Landlord", landlords), fact("Property", [r.property.name, r.property.address].filter(Boolean).join(", ")),
        r.location && fact("Where", cap(r.location))),
      h("div", { class: "meta-foot" }, h("a", { class: "link small", href: `#/knowledge/${r.property.id}` }, `${r.property.name} property page`),
        data.can.correct && h("button", { type: "button", class: "link small", onclick: () => correctSheet(r, ctx, reload) }, "Fix what or where")));
    const wide = full && !two && mode === "talk";
    page.classList.toggle("full", wide);
    const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Who" }, sides().map(([key, label]) => h("button", {
      type: "button", role: "tab", "aria-selected": String(mode === key), onclick: () => {
        if (mode === key) return;
        mode = key;
        sessionStorage.setItem(`${TABS}.${id}`, key);
        draw();
        newDock();
        (two ? beside : page).querySelector("[role=tab][aria-selected=true]").focus();   // drawn again: the keyboard stays where it was
      } }, label, key === "notes" && data.notes.length > 0 && [" ", h("span", { class: "n" }, data.notes.length)])));
    const grower = !two && mode === "talk" && h("button", { type: "button", class: "link small grow", "aria-expanded": String(wide), onclick: () => {
      full = !full;
      draw();
      content.querySelector(".grow").focus();
      if (full) content.scrollTop = content.scrollHeight;
    } }, ctx.icon(wide ? "collapse" : "expand"), h("span", {}, wide ? "Collapse" : "Expand"));
    const panel = h("div", { class: "tab-panel", role: "tabpanel" }, mode === "ai" ? ai.body : mode === "notes" ? notes() : talk());
    head.replaceChildren(...[h("a", { class: "link back phone-only", href: "#/cases" }, "All requests"), h("h1", {}, r.summary), h("span", { class: "pill id" }, `#${r.id}`)]);
    content.replaceChildren(...[meta, summary(), !two && h("section", { class: "desk-tabs" }, h("div", { class: "tab-row" }, tabs, grower), panel)].filter(Boolean));
    if (two) {
      talkHead.replaceChildren(tabs);
      talkScroll.replaceChildren(h("div", { class: "case desk" }, panel));
    }
  }

  // ---- the box at the bottom: a note, or handing the request over

  function newDock(quiet = false) {
    const old = dock;
    settle();
    dock = mode === "ai" ? h("div", { class: "desk-dock" }, chatNotice, ai.input, ai.foot) : mode === "notes" ? noteDock() : handDock();
    old?.remove();
    (beside2() && !ai ? talkRest : rest).append(dock);
    keyboard(dock);
    fit(page, dock);
    if (!quiet) say("");
  }

  function noteDock() {
    const box = h("textarea", { id: "desk-text", rows: 1, maxlength: 2000, placeholder: "Write a note" });
    const save = h("button", { type: "button", class: "primary", disabled: true, onclick: async () => {
      save.disabled = true;
      say("");
      try {
        await api("POST", `/requests/${encodeURIComponent(id)}/notes`, { text: box.value });
        box.value = "";
        grow(box);
        say("Note saved.");
        reload();
      } catch (e) {
        if (e.message !== "signed out") say(e.message, true);
      }
      save.disabled = !box.value.trim();
    } }, "Save note");
    box.addEventListener("input", () => { grow(box); save.disabled = !box.value.trim(); });
    return h("div", { class: "desk-dock" }, notice, h("div", { class: "composer" }, h("label", { class: "vh", for: "desk-text" }, "A note"), box, save));
  }

  // Handing it over texts people, so it takes two presses. What the landlord reads after it is the texting service's own answer.
  function handDock() {
    const box = h("div", { class: "desk-dock hand" });
    const button = (words, kind, onclick) => h("button", { type: "button", class: kind, onclick }, words);
    const start = () => {
      box.replaceChildren(...[notice, data.handed_over && landlord ? h("p", { class: "note-text" }, "With Apollo Operations")
        : data.can.hand_over && button("Hand over to Apollo Operations", "secondary", ask)].filter(Boolean));
    };
    function ask() {
      say("");
      const yes = button("Hand over", "primary", async () => {
        yes.disabled = no.disabled = true;
        try {
          say((await api("POST", `/requests/${encodeURIComponent(id)}/hand-over`, {})).done);
          data = { ...data, can: { ...data.can, hand_over: false }, handed_over: true };
          reload();
        } catch (e) {
          if (e.message === "signed out") return;
          say(e.message, true);
        }
        start();
      });
      const no = button("Cancel", "secondary", () => { start(); box.querySelector("button").focus(); });
      box.replaceChildren(notice, h("p", { class: "ask" }, `Hand this over to Apollo Operations? They'll take it up with you and ${tenant}.`),
        h("div", { class: "buttons" }, yes, no));
      yes.focus();
    }
    start();
    return box;
  }

  const place = () => {   // the window got wider or narrower
    if (!open()) return BESIDE.removeEventListener("change", place);
    const typed = dock?.querySelector("#desk-text")?.value;
    if (BESIDE.matches) {
      if (ai) {
        talkHead.classList.remove("talk-head");
        beside.setAttribute("aria-label", LANDLORD.name);
        talkScroll.setAttribute("aria-label", `You and ${LANDLORD.name}`);
        talkHead.replaceChildren(h("h2", { class: "with-mark" }, mark(), LANDLORD.name), ai.foot);
        talkScroll.replaceChildren(ai.body);
        talkRest.replaceChildren(talkScroll, h("div", { class: "desk-dock" }, chatNotice, ai.input));
      }
      page.after(beside);
    } else beside.remove();
    draw();
    newDock();
    ai?.toEnd();
    const box = dock.querySelector("#desk-text");
    if (box && typed) { box.value = typed; box.dispatchEvent(new Event("input")); }
  };
  if (ctx.wide) {
    const was = main.querySelector(".pane-list .page")?.scrollTop || 0;
    cache = { at: Date.now(), data: listData };
    await list();
    if (ctx.stale()) return;
    main.className = "split desk-split";
    main.replaceChildren(pane, h("div", { class: "pane-content with-chat" }, page));
    if (ai) main.classList.add("wider");
    pane.querySelector(".page").scrollTop = was;
    place();
    BESIDE.addEventListener("change", place);
  } else {
    draw();
    newDock();
    main.className = "";
    main.replaceChildren(page);
    window.scrollTo(0, 0);
  }
  ai?.watch();
  // News shows up while it's open, as on the Desk: looked for every 20 seconds.
  refresh = setInterval(() => {
    if (!open()) return clearInterval(refresh);
    if (document.visibilityState === "visible") reload();
  }, 20000);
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

// Old links (the first dashboard's Properties pages) go to the list.
const toCases = async () => location.replace("#/cases");

export default {
  id: "requests",
  routes: { cases, "requests/{case_id}": request, properties: toCases, "properties/{pid}": toCases },
  menuOf: () => "requests",
  forget: () => { cache = pictures = null; clearInterval(refresh); shownPage = null; },   // who or which homes changed (demo mode, the home picker)
  badge: async ({ api }) => (await getCases(api)).cases.filter(isNew).length,
};
