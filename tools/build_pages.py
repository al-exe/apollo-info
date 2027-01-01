#!/usr/bin/env python3
"""Builds index.html (Home) and plans.html (Plans) from the 2026-12-20 design.

From the 2026-12-20 design (Home is option B, "pick one to watch"). Versions: VERSIONS.md.
Run from the repository root: python3 tools/build_pages.py. The pages are plain HTML; this script only
keeps the shared header and footer in one place. Prices are Alex's: change them only when he says so.
"""
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = (ROOT / "VERSION").read_text().strip()
LOGO = re.search(r'<svg class="logo-art".*?</svg>', (ROOT / "support.html").read_text(), re.S).group(0)
# The design book's sun and moon. The button shows once assets/theme-button.js runs
ICON = '<svg class="{}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>'
THEME = ('<button class="round" id="theme" type="button" hidden>' + ICON.format("moon", '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>')
         + ICON.format("sun", '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>') + "</button>")
MARK = '<svg viewBox="0 0 64 64" width="20" height="20" aria-hidden="true"><path fill="var(--btn)" d="M25.5 8.5a7.5 7.5 0 0 1 13 0l22.3 41.2c2.7 5-.9 11-6.6 11H44.5a3 3 0 0 1-3-3V46.2a9.5 9.5 0 0 0-19 0V57.7a3 3 0 0 1-3 3H9.8c-5.7 0-9.3-6-6.6-11Z"/></svg>'
PERSON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4.2 4.3-6 8-6s6.8 1.8 8 6"/></svg>'
UP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
MAIL = "mailto:support@apollohome.app"
e = html.escape


def header(page="", up=""):
    """The site header. up is "../" for pages in docs/."""
    cur = ' aria-current="page"'
    return f"""<header class="in top"><a class="logo" aria-label="Apollo home" href="{up or "./"}">{LOGO}</a><nav class="nav" aria-label="Main navigation">
<a class="link" href="{up or "./"}#how">How it works</a><a class="link" href="{up}plans"{cur if page == 'plans' else ''}>Plans</a><a class="link" href="{up}docs/"{cur if page == 'guide' else ''}>Guide</a><a class="link" href="{up}support"{cur if page == 'help' else ''}>Help &amp; contact</a>
{THEME}<a class="btn2" href="{up}dashboard/">Log in</a><a class="btn small" href="{up}join">Get started</a>
<details class="menu"><summary aria-label="Menu"><svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true"><path d="M0 1h18M0 7h18M0 13h18" stroke="currentColor" stroke-width="2"/></svg></summary><ul>
<li><a href="{up or "./"}#how">How it works</a></li><li><a href="{up}plans">Plans</a></li><li><a href="{up}docs/">Guide</a></li><li><a href="{up}support">Help &amp; contact</a></li><li><a href="{up}dashboard/">Log in</a></li></ul></details>
</nav></header>"""


def footer(up="", named=True):
    """named: whether it says who runs Apollo. The privacy page doesn't; the Terms and every other page do (Alex, 2026-12-31)."""
    return f"""<footer class="in foot"><a class="logo" aria-label="Apollo home" href="{up or "./"}">{LOGO}</a><div class="foot-cols">
<div><a href="{up or "./"}#how">How it works</a><a href="{up}plans">Plans</a><a href="{up}docs/">Guide</a><a href="{up}join">Get started</a><a href="{up}support">Help &amp; contact</a><a href="{up}dashboard/">Log in</a></div>
<div><a href="{up}privacy">Privacy Policy</a><a href="{up}terms">Terms &amp; Conditions</a><a href="{up}join#texting">Text messaging &amp; consent</a></div>
<div class="who">{"<span>Apollo is run by Alex Lee</span>" if named else ""}<a href="{MAIL}">support@apollohome.app</a><span>Site version {VERSION}</span></div>
</div></footer>"""


def styles(sheet, up=""):
    """What every page loads: the theme (the dashboard's own file, so both follow one choice), the design book's tokens, then the page's styles."""
    links = "".join(f'<link rel="stylesheet" href="{up}assets/{name}.css?v={VERSION}">' for name in ("tokens", sheet, "chrome"))
    return f'<script src="{up}dashboard/theme.js"></script>{links}<script src="{up}assets/theme-button.js?v={VERSION}" defer></script>'


def head(title, desc, page, shared=""):
    """shared is the title a link to the page shows in messages; without one, apps use the page's title."""
    og = f'<meta property="og:title" content="{e(shared)}"><meta property="og:site_name" content="Apollo">' if shared else ""
    return f"""<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="apollo-site-version" content="{VERSION}"><meta name="description" content="{e(desc)}"><title>{e(title)}</title>{og}<link rel="icon" href="assets/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="assets/apple-touch-icon.png">{styles("v2")}</head><body><a class="skip" href="#main">Skip to content</a>
{header(page)}<main id="main">
"""


def foot(script=""):
    return f"""</main>{footer()}{script}</body></html>
"""


def restyle(page, up, which):
    """Gives a page styled by site.css the shared header and footer, and the look (chrome.css). Its words stay as they are."""
    text = page.read_text()
    text = re.sub(r'<header class="(?:site-header wrap|in top)">.*?</header>', lambda m: header(which, up), text, count=1, flags=re.S)
    text = re.sub(r'<footer class="(?:footer wrap|in foot)">.*?</footer>', lambda m: footer(up, page.name != "privacy.html"), text, count=1, flags=re.S)
    text = re.sub(r'(?:<script src="[^"]*theme\.js"></script>)?(?:<link rel="stylesheet" href="[^"]*">)+(?:<script src="[^"]*theme-button\.js[^"]*" defer></script>)?',
                  lambda m: styles("site", up), text, count=1)
    page.write_text(text)


# The eight steps of one repair, and who does each in Blue, Gold and Black.
STEPS = [
    ("Gets the facts and answers your tenant", "Hears from the tenant and gets the facts", ("ai", "ai", "ai")),
    (None, "Answers the tenant’s questions about the home", ("ai", "ai", "ai")),
    ("Suggests what to do next", "Suggests what to do next", ("ai", "aiop", "aiop")),
    ("Calls pros for prices and times", "Calls pros for prices and times", ("you", "op", "op")),
    ("Approves the work and the cost", "Approves the work and the cost", ("you", "you", "you")),
    ("Sets the visit with your tenant", "Sets the visit with the tenant", ("youtext", "op", "op")),
    ("Follows up until it’s fixed", "Follows up until it’s fixed", ("you", "op", "op")),
    ("Goes to the property", "Goes to the property", ("youpro", "youpro", "onsite")),
    ("Pays the pro", "Pays the pro", ("you", "you", "op")),
]
WHO = {"ai": "Apollo AI", "aiop": "Apollo AI, then Apollo operator", "op": "Apollo operator", "onsite": "Apollo on-site person, or your pro", "you": "", "youtext": "Through Apollo", "youpro": "You or your pro"}
TABLE_WHO = {"ai": "Apollo AI", "aiop": "Apollo AI, then Apollo operator", "op": "Apollo operator", "onsite": "Apollo on-site person, or your pro", "you": "You", "youtext": "You, through Apollo", "youpro": "You or your pro"}
TONE = {"ai": "ai", "aiop": "op", "op": "op", "onsite": "op"}
# Who handles what: each role has a badge and a colour. Apollo AI is Apollo blue (Alex, 2026-12-20); the operator comes with Gold, the on-site person with Black.
ROLES = {"ai": ("Apollo AI", "ai"), "op": ("Apollo operator", "op"), "onsite": ("Apollo on-site person", "onsite"), "you": ("You", "you"), "pro": ("Your pro", "you")}
CELL = {"ai": ["ai"], "aiop": ["ai", "then", "op"], "op": ["op"], "onsite": ["onsite", "or", "pro"], "you": ["you"], "youtext": ["you", "through Apollo"], "youpro": ["you", "or", "pro"]}


def badges(code):
    out = []
    for part in CELL[code]:
        if part in ROLES:
            name, tone = ROLES[part]
            out.append(f'<span class="badge b-{tone}">{name}</span>')
        else:
            out.append(f'<span class="j">{part}</span>')
    return '<span class="who">' + "".join(out) + "</span>"

PLANS = [
    dict(key="blue", name="Apollo Blue", short="$10 a unit", line="Apollo asks the questions. You handle the repair.", price="$10 a unit each month",
         after="$5 for each unit after your first 5", cta=("Get started", "join"), intro="Apollo:", mine=2, status="",
         does=["Answers tenants at any hour, from the details you give it", "Asks what you’d ask, and for a photo when it helps", "Suggests a safe fix to try first, when there is one",
               "Suggests your next step, based on your own notes", "Alerts you at once if someone could be in danger", "Passes your updates to the tenant, in your words",
               "Keeps every request and update in one place"]),
    dict(key="gold", name="Apollo Gold", short="$30 a unit", line="A person at Apollo calls the pros.", price="$30 a unit each month",
         after="$15 for each unit after your first 5", cta=("Ask to join", "join"), intro="Everything in Blue, plus an Apollo operator who:", mine=5, status="Opening first to a small group",
         does=["Takes over a request when you reply HANDLE", "Works out what’s needed, and gets prices and times", "Sends you the options, with costs and our pick",
               "Sets the visit with your tenant and the pro", "Follows up until it’s fixed", "Never books or spends without your OK", "Gives the request back when you reply TAKE BACK"]),
    dict(key="black", name="Apollo Black", short="Coming soon", line="Apollo handles the whole repair.", price="Coming soon", after="",
         cta=("Tell us you’re interested", MAIL + "?subject=Apollo%20Black"), intro="Everything in Gold, and with your OK, Apollo also:", mine=7,
         fine="Apollo pays the pro for you, once you approve the cost. The repair itself is still your cost.",
         status="Coming soon", does=["Sends someone to look when nobody can tell what’s wrong", "Takes photos and tells you what they show", "Has someone there to let the pro in", "Pays the pro for you"]),
]

# The dashboard's three moments on Home. The repair and what Apollo AI says are written for this page, not its exact words
# (Alex, 2026-12-26), and the dashboard is simplified, so both can be read at this size. Only show what it can do: it texts and books nobody.
STORIES = [
    ("When something breaks, you see it all here.", "What’s wrong, what the tenant checked and when they’re home, for each of your properties."),
    ("When you’re not sure, ask what’s wrong.", "Apollo AI goes through the tenant’s answers and tells you the likely cause."),
    ("When you’re ready, ask what to do next.", "Who to call, what to tell them and when the tenant is home."),
]
FACTS = [("What’s wrong", "The door only latches when Pat leans on it."), ("What Pat checked", "The latch hits a quarter inch above its hole. The deadbolt still locks."),
         ("When Pat is home", "Friday, 8 to noon")]
ASKED = [("What’s likely wrong?", "<p><strong>The door probably wasn’t set right.</strong></p><p>The latch hits too high, and the lock itself sounds fine. The installer should fix the door, not only the plate.</p>"), ("What should I do next?", "<ol><li><strong>Call the installer back.</strong> Ask if it’s under warranty.</li><li><strong>Tell them the latch hits a quarter inch too high.</strong></li><li><strong>Offer Friday morning.</strong> Pat is home.</li></ol>")]
ROWS = [("Front door won’t latch", "Maple Court"), ("Kitchen power cuts out", "Elm Street"), ("Dishwasher won’t drain", "Plumber comes Monday")]

# You stay in charge: what a buyer worries about first, and the answer (2026-12-22 copy).
YOURS = [
    ("You make the calls.", "Apollo passes your answers on, and asks you first about costs and anything you’re still deciding."),
    ("There’s no software to switch to.", "Your lease, your rent app and your plumber stay the same. Apollo works alongside them."),
    ("You pick who does the work.", "Call a pro or fix it yourself. Apollo never hires anyone or spends your money on its own."),
]

# The first conversation home.js plays, still, for anyone without motion or scripts. assets/home.js says where the texts come from.
CHAT = [
    ("pat", "the heat won’t come on"),
    ("ap", "Is the thermostat screen on?"),
    ("pat", "no it’s totally blank"),
    ("ap", "That’s usually dead batteries. Can you try two new AAs?"),
    ("pat", "that worked, it’s warming up!"),
    ("end", "Fixed, and nobody bothered you."),
]


def bar(n):
    return '<span class="bar" role="img" aria-label="Apollo does {0} of the 8 steps of a repair. {2}">{1}</span>'.format(
        n, "".join('<i class="on"></i>' if i < n else "<i></i>" for i in range(8)), "You approve." if n == 7 else "You approve and pay.")


def home():
    chat = "".join(f'<div class="text {c}">{e(t)}</div>' for c, t in CHAT)
    stories = "".join(
        f'<button class="story" type="button" aria-pressed="{"true" if i == 0 else "false"}" aria-controls="dash"><strong>{e(t)}</strong><span>{e(x)}</span></button>'
        for i, (t, x) in enumerate(STORIES))
    row = lambda i: f'<div class="dash-row{"" if i else " on"}"><b>{e(ROWS[i][0])}</b><small>{e(ROWS[i][1])}</small></div>'
    views = ('<div class="dash-view on"><h3 class="dash-head">' + e(ROWS[0][0]) + '</h3><div class="dash-facts">'
             + "".join(f"<p><b>{e(h)}</b>{e(x)}</p>" for h, x in FACTS) + "</div></div>"
             + "".join(f'<div class="dash-view"><h3 class="dash-head">{MARK}Apollo AI</h3><p class="dash-you">{e(q)}</p><div class="dash-says">{a}</div></div>' for q, a in ASKED))
    dash = (f'<div class="dash" id="dash" data-at="0"><div class="dash-list"><h3>Dashboard</h3><h4>Needs you</h4>{row(0)}{row(1)}<div class="dash-more"><h4>Moving</h4>{row(2)}</div></div>'
            f'<div class="dash-pane"><div class="dash-views" aria-live="polite">{views}</div><p class="dash-ask" aria-hidden="true">Ask Apollo AI{UP}</p></div></div>')
    cards = "".join(
        f'<a class="card" href="plans"><strong>{p["name"]}</strong><span class="line">{e(p["line"])}</span>{bar(p["mine"])}'
        f'<span class="note">Apollo does {p["mine"]} of a repair’s 8 steps</span>'
        + (f'<span class="note">{p["status"]}</span>' if p["status"] else "") + "</a>"
        for p in PLANS)
    points = "".join(f"<div><h3>{e(h)}</h3><p>{e(x)}</p></div>" for h, x in YOURS)
    body = f"""<section class="in hero"><div class="hero-copy"><h1><span>Your properties,</span> <span>managed by AI.</span></h1>
<p class="sub">Tenants text Apollo. You take it easy.</p>
<div class="actions"><a class="btn" href="join">Get started</a><a href="#how">See how it works</a></div></div>
<div class="hero-texts"><div class="texts" id="live-texts"><button class="texts-toggle" type="button" hidden aria-label="Pause the conversation"><svg viewBox="0 0 14 14" aria-hidden="true"><path class="i-pause" fill="currentColor" d="M3 2h3v10H3zM8 2h3v10H8z"/><path class="i-play" fill="currentColor" d="M3 1.5v11l9.5-5.5z" style="display:none"/></svg></button>
<p class="sr-only">Three short examples. The heat won’t come on: Apollo has the tenant put new batteries in the thermostat, and it works. A pipe leaks under the sink: Apollo sends the landlord the details, the landlord picks a plumber, and Apollo checks the time with the tenant. A stove burner keeps dying: Apollo finds out it may be the socket, not the coil.</p>
<div class="texts-body" aria-hidden="true">{chat}</div><div class="texts-dots" aria-hidden="true"><i class="on"></i><i></i><i></i></div></div></div></section>
<section class="rule" id="how"><div class="in how"><h2 class="h2">Track and resolve everything with Apollo.</h2>
<div class="stories"><div class="story-list" role="group" aria-label="Examples">{stories}</div>
{dash}</div></div></section>
<section class="rule"><div class="in yours"><h2 class="h2">The decisions stay yours.</h2><div class="points">{points}</div></div></section>
<section class="rule"><div class="in plans"><div class="plans-head"><h2 class="h2">Pick how much to hand over.</h2><a href="plans">Compare plans and prices</a></div><div class="cards">{cards}</div></div></section>
<section class="band"><div class="in"><h2><span>Next time something breaks,</span> <span>let Apollo handle it.</span></h2></div></section>
"""
    return (head("Your properties, managed by AI | Apollo",
                 "Tenants text Apollo. You take it easy.", "home", shared="Your properties, managed by AI")
            + body + foot(f'<script src="assets/home.js?v={VERSION}" defer></script>'))


def panel(p, i):
    rows = [(a, w[i]) for a, _, w in STEPS if a]
    theirs = "".join(f'<div class="row"><b>{e(s)}</b>{badges(c)}</div>' for s, c in rows if not c.startswith("you"))
    yours = "".join(f'<div class="row"><b>{e(s)}</b><span>{WHO[c]}</span></div>' for s, c in rows if c.startswith("you"))
    after = "".join(f'<p class="after">{x}</p>' for x in (p["after"], p["status"]) if x and x != p["price"])
    does = "".join(f"<li>{e(d)}</li>" for d in p["does"])
    return f"""<div class="panel" id="plan-{p['key']}" role="region" aria-label="{p['name']}"{'' if i == 0 else ' hidden'}>
<div class="detail"><div class="detail-main"><p class="line">{e(p['line'])}</p><div><p class="price">{p['price']}</p>{after}</div><a class="btn" href="{p['cta'][1]}">{e(p['cta'][0])}</a></div>
<div class="detail-list"><p>{e(p['intro'])}</p><ul>{does}</ul></div></div>
<div class="split"><h3>One repair, step by step, in {p['name']}</h3><div class="cols">
<section class="col" aria-label="Apollo does"><div class="col-head apollo">{MARK}<strong>Apollo does</strong></div>{theirs}</section>
<section class="col" aria-label="You do"><div class="col-head">{PERSON}<strong>You do</strong></div>{yours}</section></div>
<p class="fine">{p.get("fine", "You pay the pro directly for repairs.")} More than 20 units? <a href="{MAIL}?subject=Apollo%20for%20more%20than%2020%20units">Talk to us</a>.</p></div></div>"""


# One real landlord's dishwasher, 2019 (their account, in our words), and the same repair with Gold (texts we wrote).
WITHOUT = [("Nov 18", "in", "Call from the tenant", "The dishwasher won’t turn on."), ("", "out", "Handyman sent", "They say to replace it."), ("Nov 19", "out", "Online order", "A new one, with installation."),
           ("Nov 25", "x", "Driver", "says it can’t be installed and leaves the box."), ("Nov 26", "out", "Call to the store", "Earliest new date: Nov 30."), ("Nov 30", "x", "Installer", "opens the box: a dented door. Too late to claim."),
           ("Dec 10", "x", "Maker", "orders a new door, for Dec 27."), ("Dec 17", "in", "Call from an installer", "A whole new one is on order."), ("", "out", "Call to the store", "There’s no such order."),
           ("", "out", "Call with the store manager", "A long one."), ("Dec 23", "in", "Call from the maker", "Delivery is Dec 31."), ("", "in", "Call from the store", "Dec 31."),
           ("", "in", "Voicemail from the door fitter", "Dec 27, between 1 and 4."), ("Dec 27", "x", "Maker", "fits the new door."), ("", "out", "Call to the store, 2 PM", "Wait for a call."),
           ("", "out", "Calls to the store, from 6 PM", "Again and again."), ("", "in", "Call from the store manager, 8 PM", "On the schedule, but no time yet."),
           ("Dec 28", "out", "Calls to the store, from 9 AM", "Again and again."), ("", "in", "Call from the store manager", "We can’t do it. Here’s a refund."), ("Dec 29", "out", "Handyman sent", "Installed in 20 minutes.")]
WITH_GOLD = [("Nov 18", "msg", "New request #1024 from Pat: the dishwasher won’t turn on. No lights, no leaks, and the breaker is fine.\n\nKnow the fix? Reply and I’ll tell Pat.\nWant us to take it? Reply HANDLE."),
             ("", "me", "HANDLE"), ("", "msg", "#1024 needs your OK. Your handyman says it’s too old to be worth fixing.\n1. A new one, about $400, installed Nov 25 (our pick)\n2. Try a repair first\nReply 1, 2, or CALL ME."),
             ("", "me", "1"), ("Nov 19", "msg", "Your order is ready. The store has emailed you the bill, about $400. Text me when it’s paid."), ("", "me", "paid"),
             ("Nov 26", "msg", "The dishwasher came with a dented door. We reported it in time.\n1. A free replacement, installed Dec 3 (our pick)\n2. A full refund\nReply 1, 2, or CALL ME."),
             ("", "me", "1"), ("Dec 3", "msg", "The new dishwasher is in, and Pat says it works. #1024 is closed.")]


def plans():
    picks = "".join(
        f'<button class="pick" type="button" aria-pressed="{"true" if i == 0 else "false"}" aria-controls="plan-{p["key"]}" data-plan="{p["key"]}"><span class="ring" aria-hidden="true"></span><span class="txt"><span class="name">{p["name"]}</span><span class="short">{p["short"]}</span></span></button>'
        for i, p in enumerate(PLANS))
    panels = "".join(panel(p, i) for i, p in enumerate(PLANS))
    # The table leaves out "Pays the pro" (Alex, 2026-12-20); the picker still counts it among the 8 steps.
    trs = "".join(f'<tr><th scope="row">{e(s)}</th>' + "".join(f'<td>{badges(c)}</td>' for c in w) + "</tr>" for _, s, w in STEPS if s != "Pays the pro")
    n = 0
    evs = []
    for d, k, h, t in WITHOUT:
        mine = k != "x"
        n += mine
        evs.append(f'<div class="ev{"" if mine else " x"}"><span class="d">{d}</span><span class="w"><b>{e(h)}{"." if mine else ""}</b> {e(t)}</span><span class="n">{n if mine else ""}</span></div>')
    msgs = "".join((f'<p class="day">{d}</p>' if d else "") + f'<p class="m{" me" if k == "me" else ""}">{e(t)}</p>' for d, k, t in WITH_GOLD)
    body = f"""<section class="in plans-top"><div><h1>Plans and prices</h1><p class="sub">Priced by the unit, by the month. Tenants never pay.</p></div>
<div class="picker"><div class="picks" role="group" aria-label="Plans">{picks}</div>{panels}</div></section>
<section class="rule"><div class="in sec calc"><div class="calc-in"><h2 class="h2s">What would it cost you?</h2><div><label for="units">Units you look after</label>
<div class="stepper"><button type="button" id="less" aria-label="One fewer unit">−</button><input id="units" type="number" min="1" max="99" value="6" inputmode="numeric"><button type="button" id="more" aria-label="One more unit">+</button></div></div></div>
<div class="calc-out" aria-live="polite"><div><b>Apollo Blue</b><span class="sum" id="sum-blue">$55</span><small class="per">a month</small></div><div><b>Apollo Gold</b><span class="sum" id="sum-gold">$165</span><small class="per">a month</small></div><div class="later"><b>Apollo Black</b><span class="sum">Coming soon</span></div></div></div></section>
<section class="rule"><div class="in sec"><h2 class="h2s">Who handles what.</h2><div class="table-wrap"><table class="t">
<thead><tr><th scope="col" style="width:31%">Step</th><th scope="col" style="width:21%">Blue</th><th scope="col" style="width:23%">Gold</th><th scope="col" style="width:25%">Black, coming soon</th></tr></thead><tbody>{trs}</tbody></table></div></div></section>
<section class="rule"><div class="in sec"><div class="repair-head"><h2 class="h2s">One repair, handed over.</h2><p>A dishwasher took one landlord 16 calls and chores. With Gold, it should take 4 short replies.</p></div>
<div class="repair"><div><div class="count"><span>16</span><strong>Without Apollo</strong></div>{"".join(evs)}</div>
<div><div class="count gold"><span>4</span><strong>With Apollo Gold</strong></div><div class="thread">{msgs}</div></div></div>
<p class="source">Without Apollo: a landlord’s own account from 2019, with their dates and calls, in our words (<a href="https://www.biggerpockets.com/forums/311/topics/786065-replacing-dishwasher-nightmare">read it here</a>). Where they wrote “more calls”, we counted one. With Apollo Gold: texts we wrote to show how it’s meant to work, not a real customer’s result. One of the four replies says they’ve paid the store.</p></div></section>
<section class="band"><div class="in"><h2>Tell us about your homes.</h2><a class="btn" href="join">Get started</a></div></section>
"""
    return (head("Plans and prices | Apollo", "What each Apollo plan does and costs. Blue: Apollo asks the questions, you handle the repair. Gold: a person at Apollo calls the pros. Black is coming soon.", "plans")
            + body + foot(f'<script src="assets/plans.js?v={VERSION}" defer></script>'))


if __name__ == "__main__":
    (ROOT / "index.html").write_text(home())
    (ROOT / "plans.html").write_text(plans())
    for name, which in [("join.html", ""), ("support.html", "help"), ("terms.html", ""), ("privacy.html", "")]:
        restyle(ROOT / name, "", which)
    for page in ROOT.glob("docs/*.html"):
        restyle(page, "../", "guide")
    # Every other public page carries the same version date.
    for page in [*ROOT.glob("*.html"), *ROOT.glob("docs/*.html")]:
        text = page.read_text()
        stamped = re.sub(r'<meta name="apollo-site-version" content="[^"]*">', f'<meta name="apollo-site-version" content="{VERSION}">', text)
        if stamped != text:
            page.write_text(stamped)
    print("built index.html and plans.html, version", VERSION)
