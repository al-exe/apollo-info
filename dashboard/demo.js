// Demo mode: the dashboard with made-up homes, people and cases, answered here in the browser instead of by Apollo's
// server, so nothing is texted and no real data changes (Alex, 2026-12-21; agent-hub/apollo/dashboard-demo-mode-2026-12-21.md).
// Only an admin may turn it on (app.js checks the real account); they can then see it as an admin, a landlord or an operator.
// The answers follow bot/dashboard/modules/requests.py and knowledge.py in the apollo repo, and the tenant's status text
// bot.py's _status_message: keep them in step when those change. What's changed stays on this device until Reset.

export const KEY = "apollo.dashboard.demo";
export const ROLES = { admin: "Admin", landlord: "Landlord", operator: "Operator" };
const STATUSES = ["new", "in progress", "scheduled", "on the way", "done"];
const EDITORS = ["admin", "landlord"];
const STATUS_WAIT = "Only the landlord can change the status for now. Every status text tells the tenant their landlord did it, " +
  "so changes by Apollo's team wait for their own wording.";
const NOT_EDITOR = "Only an admin or the property's landlord can change its information.";
const CHANGED = "Someone changed this since you opened it. Reload to see their version, then make your change again.";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}
const write = (s) => localStorage.setItem(KEY, JSON.stringify(s));

export const isOn = () => !!read()?.on;
export const role = () => (ROLES[read()?.role] ? read().role : "admin");
export const turnOn = () => write({ on: true, role: "admin", data: seed() });
export const leave = () => localStorage.removeItem(KEY);
export const reset = () => write({ ...read(), data: seed() });
export function setRole(r) {
  if (ROLES[r]) write({ ...read(), role: r });
}

// ---- the made-up homes and cases

const LONG = "Water is coming up through the floor drain in the laundry room every time the washing machine drains, and it smells";
const SECTIONS = [
  ["Trash and recycling", false, "Trash goes out Monday night, black bin.\nRecycling goes out Thursday night, blue bin by the curb.\nBulky items: call the city, 311."],
  ["Heat and AC", false, "Central AC, thermostat in the hallway.\nFilter is behind the vent in the hall ceiling.\nBreaker for the AC is number 14."],
  ["Water and shutoffs", false, "Main water shutoff: under the kitchen sink, blue handle.\nWater heater in the garage closet."],
  ["Who to call", true, "AC: CoolFlow HVAC, 555-0188.\nPlumbing: Rivera Plumbing, 555-0142.\nRepairs under $150, go ahead without asking."],
];
const BIRCH = [
  ["Trash and recycling", false, "Trash goes out Tuesday night, green bin by the garage."],
  ["Heat", false, "Gas furnace in the basement. Thermostat in the living room."],
];

function seed() {
  const now = Date.now() / 1000, min = 60, hour = 3600, day = 86400;
  const doc = (name, address, sections) => ({ name, address, version: 1, edits: [],
    sections: sections.map(([heading, staff_only, block]) => ({ heading, staff_only, block })) });
  const c = (id, home, summary, location, reporter, status, priority, ago, details, changedAgo) =>
    ({ id, home, summary, location, reporter, status, priority, created: now - ago, changed: now - (changedAgo ?? ago),
      details, answered: status !== "new", notes: [], next_steps: [] });
  const cases = [
    c(107, "elm", "Gas smell in the kitchen", "kitchen", "Lee Park", "new", "emergency", 6 * min,
      "It smells like gas in the kitchen. The stove is off."),
    c(101, "maple", "AC stopped working this afternoon and it's really hot", "living room", "Pat Tenant", "new", "urgent", 25 * min,
      "The AC stopped working this afternoon and it's really hot in here. It's Friday, so can someone come before the weekend?"),
    c(106, "oak", LONG, "laundry room", "Sam Ortiz-Villanueva", "new", "routine", day + hour, `${LONG}.`),
    c(104, "maple", "Toilet not flushing", "bathroom", "Pat Tenant", "scheduled", "routine", 2 * day, "The toilet won't flush.", 3 * hour),
    c(103, "elm", "Fridge door not closing", "kitchen", "Lee Park", "in progress", "routine", 3 * day, "The fridge door won't close.", 5 * hour),
    c(102, "oak", "Bathroom fan rattles when it's on", "bathroom", "Sam Ortiz-Villanueva", "done", "routine", 6 * day, "The fan rattles.", 4 * day),
  ];
  cases[0].next_steps = ["Call Lee now and make sure everyone is out."];
  cases[1].next_steps = ["Most likely AC unit failure or thermostat issue.",
    "Call CoolFlow HVAC at 555-0188 to come before the weekend.",
    "Tell the technician the AC stopped working this afternoon and no other issues were noticed."];
  cases[1].notes = [{ at: now - hour, by: "Dana Reyes", text: "Pat prefers a call before visits." }];
  return {
    cases,
    homes: {
      maple: doc("Maple Court", "12 Maple Court", SECTIONS),
      elm: doc("Elm Street", "48 Elm Street", SECTIONS),
      oak: doc("Oak Avenue", "301 Oak Avenue", SECTIONS),
      birch: doc("Birch Lane", "7 Birch Lane", BIRCH),   // no cases yet: as a landlord, Birch Lane alone is the first visit
    },
  };
}

// ---- answers, in the server's shapes

const ok = (data) => ({ status: 200, data });
const no = (status, error, more = {}) => ({ status, data: { error, ...more } });
const oneLine = (v, limit) => String(v ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, limit);
const byName = (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());
const first = (name) => String(name).trim().split(/\s+/)[0];

function row(d, c) {
  return { id: c.id, summary: c.summary, location: c.location, reporter: c.reporter, status: c.status, priority: c.priority,
    created: c.created, property: { id: c.home, name: d.homes[c.home].name }, answered: c.answered,
    next_steps: c.next_steps.length > 0, changed: c.changed };
}

// bot._status_message, for a status a landlord sets.
function quote(said) {
  return `“${said}”${/[.!?]$/.test(said) ? "" : "."}`;
}
const SAID_STATUS = { new: ["Your landlord reopened your request.", ""],
  "in progress": ["Your landlord marked your request in progress.", ""],
  scheduled: ["Your landlord marked your request scheduled.", "I don't have a time."],
  "on the way": ["Your landlord says someone is on the way.", "I don't have an arrival time."],
  done: ["Your landlord marked your request done.", ""] };
function tenantText(c, status, said) {
  const [head, unknown] = SAID_STATUS[status];
  let news = c.status !== status ? [head, said ? `They said: ${quote(said)}` : unknown].filter(Boolean).join(" ")
    : `Your landlord says: ${quote(said)}`;
  if (status === "done" && c.priority === "emergency") news += " If it isn't over for you, text me what's happening.";
  if (status === "scheduled" && said) news += "\nCan you or someone be there to let them in then? Reply YES and I'll tell your " +
    "landlord. If that time doesn't work, tell me what does and I'll pass it on.";
  return c.priority === "emergency" ? `Update on your request #${c.id} (${c.summary}): ${news}` : `${news}\n${c.summary} (#${c.id})`;
}

function lastEdit(doc) {
  const e = [...doc.edits].reverse().find((x) => !x.undone);
  return e ? { said: e.said, by: e.by, at: e.at } : null;
}
const sectionsOut = (doc) => doc.sections.map((s) => ({ heading: s.heading, text: s.block, staff_only: s.staff_only, block: s.block }));

function saveDoc(doc, sections, who, said) {
  doc.edits.push({ at: Date.now() / 1000, by: who.name || who.email, said, before: doc.sections });
  doc.sections = sections;
  doc.version += 1;
  return ok({ ok: true, version: String(doc.version), sections: sectionsOut(doc), said, last_edit: lastEdit(doc) });
}

// Tell Apollo, without the model: the landlord's words replace the line they share the most words with, or (starting
// "remove", "delete" or "take out") take it out; otherwise they're added to the section they fit best. Like the real
// one, a change or a removal waits for a yes and an addition doesn't.
const SMALL = new Set(["the", "and", "for", "now", "our", "are", "with", "that", "this", "from", "into", "goes", "out", "it's"]);
const words = (s) => new Set(s.toLowerCase().match(/[a-z0-9$']+/g)?.filter((w) => w.length > 2 && !SMALL.has(w)) || []);
function sortTell(doc, text) {
  const removing = /^(remove|delete|take out)\b/i.test(text);
  const said = words(text);
  let best = null;
  doc.sections.forEach((s, si) => s.block.split("\n").forEach((line, li) => {
    const score = [...words(line)].filter((w) => said.has(w)).length + [...words(s.heading)].filter((w) => said.has(w)).length / 2;
    if (!best || score > best.score) best = { si, li, line, score };
  }));
  const sentence = text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? "" : ".");
  if (removing) return best?.score >= 1 ? { kind: "remove", si: best.si, li: best.li, was: best.line } : null;
  if (best?.score >= 2) return { kind: "change", si: best.si, li: best.li, was: best.line, now: sentence };
  const si = best?.score > 0 ? best.si : Math.max(0, doc.sections.findIndex((s) => !s.staff_only));
  return { kind: "add", si, now: sentence };
}
function applyTell(doc, p) {
  const sections = doc.sections.map((s) => ({ ...s }));
  const s = sections[p.si];
  if (!s) return null;
  const lines = s.block.split("\n");
  if (p.kind === "add") lines.push(p.now);
  else if (lines[p.li] !== p.was) return null;
  else if (p.kind === "change") lines[p.li] = p.now;
  else lines.splice(p.li, 1);
  if (!lines.length) sections.splice(p.si, 1);
  else s.block = lines.join("\n");
  const said = { add: `Added to ${s.heading}.`, change: `Changed a line in ${s.heading}.`, remove: `Took a line out of ${s.heading}.` }[p.kind];
  return { sections, said };
}

function respond(d, who, method, path, body) {
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const may = (id) => d.homes[id];
  if (method === "GET" && path === "/cases") {
    return ok({ cases: d.cases.map((c) => row(d, c)).sort((a, b) => b.created - a.created),
      properties: Object.entries(d.homes).map(([id, h]) => ({ id, name: h.name })).sort(byName), statuses: STATUSES });
  }
  if (method === "GET" && path === "/properties") {
    return ok({ statuses: STATUSES, properties: Object.entries(d.homes).map(([id, h]) => {
      const open = d.cases.filter((c) => c.home === id && c.status !== "done");
      const by_status = {};
      for (const c of open) by_status[c.status] = (by_status[c.status] || 0) + 1;
      return { id, name: h.name, address: h.address, open: open.length, by_status,
        emergencies: open.filter((c) => c.priority === "emergency").length };
    }).sort(byName) });
  }
  if (parts[0] === "requests" && parts.length >= 2) {
    const c = d.cases.find((x) => String(x.id) === parts[1]);
    if (!c) return no(404, "There's no such request.");
    const landlord = who.role === "landlord";
    if (method === "GET" && parts.length === 2) {
      return ok({ request: { ...row(d, c), details: c.details, property: { id: c.home, name: d.homes[c.home].name } },
        timeline: [], next_steps: c.next_steps, photos: [], notes: c.notes, statuses: STATUSES,
        can: { status: landlord, note: true, correct: true }, status_note: landlord ? "" : STATUS_WAIT });
    }
    if (method === "POST" && parts[2] === "status") {
      if (!landlord) return no(403, STATUS_WAIT);
      const status = String(body?.status || ""), said = oneLine(body?.said, 600);
      if (!STATUSES.includes(status)) return no(400, "Choose a status.");
      if (status === c.status && !said) return no(400, `It's already ${status}. Choose another status, or write words for ${first(c.reporter)}.`);
      if (body?.send !== true) return ok({ card: "", tenant: tenantText(c, status, said) });
      if (status !== c.status) c.changed = Date.now() / 1000;
      c.status = status;
      c.answered = true;
      return ok({ done: `Demo: nothing was sent. For real, ${first(c.reporter)} would get the text.` });
    }
    if (method === "POST" && parts[2] === "notes") {
      const text = String(body?.text || "").trim().slice(0, 2000);
      if (!text) return no(400, "Write the note first.");
      c.notes.push({ at: Date.now() / 1000, by: who.name || who.email, text });
      return ok({ ok: true });
    }
    if (method === "POST" && parts[2] === "correct") {
      let changed = false;
      for (const [field, limit] of [["summary", 160], ["location", 80]]) {
        if (!(field in (body || {}))) continue;
        const value = oneLine(body[field], limit);
        if (!value) return no(400, `The ${field} can't be empty.`);
        if (value !== c[field]) { c[field] = value; changed = true; }
      }
      return changed ? ok({ ok: true }) : no(400, "Nothing changed.");
    }
  }
  if (method === "GET" && path === "/knowledge") {
    return ok({ properties: Object.entries(d.homes).map(([id, h]) => ({ id, name: h.name, address: h.address, has_doc: true,
      sections: h.sections.filter((s) => !s.staff_only).length, staff_sections: h.sections.filter((s) => s.staff_only).length,
      updated: "" })).sort(byName) });
  }
  if (parts[0] === "knowledge" && parts.length >= 2) {
    const doc = may(parts[1]);
    if (!doc) return no(404, "This property has no information yet.");
    if (method === "GET" && parts.length === 2) {
      return ok({ id: parts[1], exists: true, name: doc.name, address: doc.address, sections: sectionsOut(doc),
        version: String(doc.version), can_edit: EDITORS.includes(who.role), last_edit: lastEdit(doc) });
    }
    if (method !== "POST") return no(404, "That isn't in the demo.");
    if (!EDITORS.includes(who.role)) return no(403, NOT_EDITOR);
    if (String(body?.version ?? "") !== String(doc.version)) return no(409, CHANGED);
    if (parts[2] === "section") {
      const si = body.section, s = doc.sections[si];
      if (!Number.isInteger(si) || !s) return no(400, "That section isn't there any more. Reload the page.");
      if (body.delete === true) {
        if (doc.sections.length === 1) return no(400, "This is the home's only section, so it can't be deleted. Edit it instead.");
        if (body.confirmed !== true) {
          const question = `Delete the whole “${s.heading}” section? Apollo won't know any of it any more.`;
          return no(409, question, { confirm: { question, delete: true, parts: s.block.split("\n").map((was) => ({ was, now: "" })) } });
        }
        return saveDoc(doc, doc.sections.filter((_, i) => i !== si), who, `Deleted the “${s.heading}” section.`);
      }
      const block = String(body.text || "").replace(/\r\n/g, "\n");
      if (!block.trim()) return no(400, `“${s.heading}” can't be empty. To take the whole section out, choose Delete section.`);
      if (block === s.block) return no(400, "Nothing changed.");
      return saveDoc(doc, doc.sections.map((x, i) => (i === si ? { ...x, block } : x)), who, `Saved your edit to ${s.heading}.`);
    }
    if (parts[2] === "undo") {
      const e = [...doc.edits].reverse().find((x) => !x.undone);
      if (!e) return no(400, "There's nothing to undo.");
      e.undone = true;
      doc.sections = e.before;
      doc.version += 1;
      return ok({ ok: true, version: String(doc.version), sections: sectionsOut(doc), said: `Undone: ${e.said}`, last_edit: lastEdit(doc) });
    }
    if (parts[2] === "tell") {
      const text = oneLine(body.text, 800);
      if (!text) return no(400, "Write what to add, change or remove first.");
      const asked = body.proposal && typeof body.proposal === "object";
      const p = asked ? body.proposal : sortTell(doc, text);
      if (!p) return no(400, "Apollo couldn't find that line. Say which section it's in, or edit the section yourself.");
      const done = applyTell(doc, p);
      if (!done) return no(409, CHANGED);
      if (p.kind !== "add" && !(asked && body.confirmed === true)) {
        const question = "Have a second look before it's saved:";
        return no(409, question, { proposal: p, confirm: { question, parts: [{ was: p.was, now: p.now || "" }] } });
      }
      return saveDoc(doc, done.sections, who, done.said);
    }
  }
  return no(404, "That isn't in the demo.");
}

// The answer to one call, as {status, data}: `who` is the person as the demo sees them (their role is the one chosen).
// Each answer is read fresh from storage, so a page changing what it got never changes the demo.
export function answer(method, path, body, who) {
  const s = read();
  if (!s?.data) return no(409, "The demo was reset. Reload the page.");
  const out = respond(s.data, who, method, path.split("?")[0], body || {});
  if (method !== "GET" && out.status < 400) write(s);
  return JSON.parse(JSON.stringify(out));
}
