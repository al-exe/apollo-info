#!/usr/bin/env python3
"""Checks for the site's guide pages (docs/*.html) and the links into them.

    python3 tools/check_guide.py [--recordings DIR] [--overflow URL_BASE]

Exits 0 when every check passes; otherwise prints one line per failure and exits 1.

- links:     every local href/src/poster resolves to a file, and every #fragment to an id in it.
             Links leave out ".html" (GitHub Pages serves plans.html at /plans).
- anchors:   the guide's section ids that people may have bookmarked still exist.
- verbatim:  every example marked <div class="sms" data-recording="NAME"> shows texts Apollo really sent,
             word for word: each bubble equals a text in NAME.json from the apollo repo's demo recordings.
- facts:     the Emergencies page keeps every safety fact.
- shape:     each guide page opens with the eyebrow, h1 and lead; one sidebar everywhere; no red banners;
             no marketing words; "Google account" is never mentioned without the emailed code.
- overflow:  (with --overflow) no guide page scrolls sideways at phone width (390px), in headless Chrome.
"""
from __future__ import annotations

import argparse
import asyncio
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUIDE = ["index", "tenants", "landlords", "dashboard", "emergencies", "reference"]
SIDEBAR = ["./", "tenants", "landlords", "dashboard", "emergencies", "reference", "../privacy", "../terms", "../support"]
ANCHORS = {
    "docs/index.html": ["joining", "yes-no", "keywords", "limits", "late"],
    "docs/tenants.html": ["repair", "try", "follow-up", "check", "questions", "message", "safety-advice", "emergency", "more"],
    "docs/landlords.html": ["setup", "requests", "status", "update", "got-it", "people", "handbook", "dashboard", "both", "privacy"],
    "docs/emergencies.html": ["at-once", "asks", "after", "not-joined", "landlords"],
    "docs/dashboard.html": ["sign-in", "who", "cases", "request", "status", "notes", "properties", "trouble"],
    "docs/reference.html": ["keywords", "limits", "late", "privacy"],
}
FACTS = ["call 911", "gas smell", "carbon monoxide", "fire or smoke", "sparks", "feeling ill",
         "hurt, trapped, threatened or attacked", "breaking in", "collapsing", "heavy leak", "sewage",
         "freezing weather", "locked out", "should i text your landlord now, as an emergency?", "never says", "safe",
         "got it", "if the text to your landlord fails", "haven't joined", "stop", "smoke detector", "no smoke",
         "can miss one"]
BANNED = re.compile(r"\b(?:simply|just|seamless(?:ly)?|effortless(?:ly)?|powerful|revolutionary|easy|easily)\b|!", re.I)
DEFAULT_RECORDINGS = Path.home() / "dev/apollo/demo-videos/2026-12-17-next-steps"


def pages() -> list[Path]:
    return sorted(ROOT.glob("*.html")) + sorted((ROOT / "docs").glob("*.html"))


def rel(p: Path) -> str:
    return str(p.relative_to(ROOT))


def plain(s: str) -> str:
    """Text as a reader sees it: curly quotes read as straight ones, spaces collapsed, lower case."""
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", s).lower()


def article_text(t: str, examples: bool = False) -> str:
    m = re.search(r"<article[^>]*>(.*?)</article>", t, re.S)
    body = m.group(1) if m else ""
    if not examples:
        body = re.sub(r'<div class="sms".*?\n</div>', " ", body, flags=re.S)  # Apollo's own texts are quoted, not ours
    return html.unescape(re.sub(r"<[^>]+>", " ", body))


def links() -> list[str]:
    bad = []
    for p in pages():
        t = p.read_text()
        for h in re.findall(r'(?:href|src|poster)="([^"]+)"', t):
            if h.startswith(("http", "mailto:", "data:")):
                continue
            path, _, frag = h.partition("#")
            path = path.split("?")[0]
            target = (p.parent / path).resolve() if path else p
            if target.is_dir():
                target = target / "index.html"
            elif not target.exists():
                target = target.with_name(target.name + ".html")
            if path.endswith(".html"):
                bad.append(f"links: {rel(p)} -> {h}: leave out .html")
            if path and not target.exists():
                bad.append(f"links: {rel(p)} -> {h}: no such file")
            elif frag and not frag.startswith("/") and target.suffix == ".html" and f'id="{frag}"' not in target.read_text():
                bad.append(f"links: {rel(p)} -> {h}: no id {frag!r}")
    return bad


def anchors() -> list[str]:
    bad = []
    for f, ids in ANCHORS.items():
        p = ROOT / f
        if not p.exists():
            bad.append(f"anchors: {f} is missing")
            continue
        t = p.read_text()
        bad += [f"anchors: {f}#{i} is missing" for i in ids if f'id="{i}"' not in t]
    return bad


def _bubbles(block: str) -> list[str]:
    out = []
    for inner in re.findall(r'<div class="bubble[^"]*">(.*?)</div>', block, re.S):
        s = re.sub(r"<br\s*/?>", "\n", inner)
        out.append(html.unescape(re.sub(r"<[^>]+>", "", s)).strip())
    return out


def verbatim(recordings: Path) -> list[str]:
    if not recordings.is_dir():
        print(f"warning: no recordings at {recordings}; the word-for-word check was skipped")
        return []
    bad = []
    for p in sorted((ROOT / "docs").glob("*.html")):
        for name, block in re.findall(r'<div class="sms"[^>]*data-recording="([^"]+)"[^>]*>(.*?)\n</div>', p.read_text(), re.S):
            rec = recordings / f"{name}.json"
            if not rec.exists():
                bad.append(f"verbatim: {rel(p)}: no recording {name}")
                continue
            texts = {e["text"].strip() for e in json.loads(rec.read_text())["events"] if "text" in e}
            for b in _bubbles(block):
                if b not in texts:
                    bad.append(f"verbatim: {rel(p)} ({name}): not in the recording: {b[:70]!r}")
    return bad


def facts() -> list[str]:
    t = plain(article_text((ROOT / "docs/emergencies.html").read_text(), examples=True))
    return [f"facts: emergencies.html no longer says {f!r}" for f in FACTS if f not in t]


class _Sidebar(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside, self.hrefs = 0, []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "aside" and "doc-nav" in (a.get("class") or ""):
            self.inside = 1
        elif self.inside and tag == "div" and "doc-toc" in (a.get("class") or ""):
            self.inside = 2
        elif self.inside == 1 and tag == "a":
            self.hrefs.append(a.get("href"))

    def handle_endtag(self, tag):
        if tag == "div" and self.inside == 2:
            self.inside = 1
        elif tag == "aside":
            self.inside = 0


def shape() -> list[str]:
    bad = []
    for name in GUIDE:
        p = ROOT / "docs" / f"{name}.html"
        if not p.exists():
            bad.append(f"shape: docs/{name}.html is missing")
            continue
        t = p.read_text()
        m = re.search(r'<article class="prose">\s*<h1>[^<]+</h1>\s*<p class="lead">', t)
        if not m:
            bad.append(f"shape: docs/{name}.html doesn't open with the h1 and lead (no label above it: #20)")
        sb = _Sidebar()
        sb.feed(t)
        if sb.hrefs != SIDEBAR:
            bad.append(f"shape: docs/{name}.html sidebar is {sb.hrefs}")
        unmarked = len(re.findall(r'<div class="sms"(?![^>]*data-recording)', t))
        if unmarked:
            bad.append(f"shape: docs/{name}.html has {unmarked} example(s) with no data-recording")
        words = sorted({w.lower() for w in BANNED.findall(article_text(t))})
        if words:
            bad.append(f"shape: docs/{name}.html uses {words}")
    for p in pages():
        t = p.read_text()
        if 'class="emergency"' in t or "card alert" in t:
            bad.append(f"shape: {rel(p)} has a red banner")
        if "Google account" in t and "code" not in t:
            bad.append(f"shape: {rel(p)} mentions a Google account but not the emailed code")
    return bad


async def _scroll_width(ws_url: str, url: str) -> int:
    import websockets
    async with websockets.connect(ws_url, max_size=None) as ws:
        n = 0

        async def cmd(method, params=None):
            nonlocal n
            n += 1
            await ws.send(json.dumps({"id": n, "method": method, "params": params or {}}))
            while True:
                r = json.loads(await ws.recv())
                if r.get("id") == n:
                    return r

        await cmd("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True})
        await cmd("Page.navigate", {"url": url})
        await asyncio.sleep(2)
        r = await cmd("Runtime.evaluate", {"expression": "document.documentElement.scrollWidth", "returnByValue": True})
        return r["result"]["result"]["value"]


def overflow(base: str) -> list[str]:
    bad = []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as prof:
        chrome = subprocess.Popen(["google-chrome", "--headless=new", "--disable-gpu", "--remote-debugging-port=9334",
                                   f"--user-data-dir={prof}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(50):
                try:
                    tabs = json.load(urllib.request.urlopen("http://127.0.0.1:9334/json"))
                    break
                except OSError:
                    time.sleep(0.2)
            ws_url = next(t["webSocketDebuggerUrl"] for t in tabs if t["type"] == "page")
            for name in GUIDE:
                w = asyncio.run(_scroll_width(ws_url, f"{base.rstrip('/')}/docs/{name}.html"))
                if w > 390:
                    bad.append(f"overflow: docs/{name}.html is {w}px wide at a 390px phone width")
        finally:
            chrome.terminate()
            chrome.wait(timeout=10)
    return bad


# Things the guide must not show or promise. Each line: (page glob, text that must not appear, why).
NOT_SHOWN = [
    ("*.html", "code sent to their email", "emailed-code sign-in is off in production; say so where it's described"),
    ("docs/*.html", "I'll check if anyone else has asked", "Apollo doesn't do this; don't show it as normal"),
]
# Things that must appear: (page, text).
MUST_SAY = [
    ("docs/dashboard.html", "once the sign-in page offers it"),
]


def promises() -> list[str]:
    bad = []
    for pattern, text, why in NOT_SHOWN:
        for p in sorted(ROOT.glob(pattern)):
            if plain(text) in plain(p.read_text()):
                bad.append(f"promises: {rel(p)} says {text!r}: {why}")
    for page, text in MUST_SAY:
        if plain(text) not in plain(article_text((ROOT / page).read_text(), examples=True)):
            bad.append(f"promises: {page} no longer says {text!r}")
    return bad


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--recordings", type=Path, default=DEFAULT_RECORDINGS)
    ap.add_argument("--overflow", metavar="URL_BASE")
    args = ap.parse_args()
    bad = links() + anchors() + verbatim(args.recordings) + facts() + shape() + promises()
    if args.overflow:
        bad += overflow(args.overflow)
    for b in bad:
        print(b)
    print(f"{len(bad)} problems" if bad else "all guide checks pass")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
