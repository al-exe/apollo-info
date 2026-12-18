// Requests: the properties you may see, with how many requests are open at each.
// Step 1 of the plan. A property's requests and one request's timeline come in step 2; changes in step 3.
// The API half is bot/dashboard/modules/requests.py in the apollo repo.

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

async function properties(main, params, { api, h }) {
  const { properties, statuses } = await api("GET", "/properties");
  const cards = properties.map((p) => h("article", { class: "card" },
    h("h2", {}, p.name),
    p.address && h("p", { class: "address" }, p.address),
    h("p", { class: "count" }, p.open ? plural(p.open, "open request", "open requests") : "No open requests"),
    h("div", { class: "chips" },
      p.emergencies > 0 && h("span", { class: "chip chip-emergency" }, plural(p.emergencies, "emergency", "emergencies")),
      statuses.filter((s) => p.by_status[s]).map((s) => h("span", { class: "chip" }, `${p.by_status[s]} ${s}`)))));
  main.replaceChildren(
    h("h1", {}, "Properties"),
    properties.length
      ? h("div", { class: "cards" }, cards)
      : h("p", { class: "dash-note" }, "No properties yet. Ask Apollo's admin if that's wrong."));
}

export default {
  id: "requests",
  routes: { properties },
};
