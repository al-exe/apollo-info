# Site versions

Each version of the public site is named by its date (Pacific time), newest first. The live one is in `VERSION`, in every new page's `<meta name="apollo-site-version">`, and at the foot of Home and Plans. Each version has a git tag, `site-YYYY-MM-DD`, on the last commit of that day, so any version can be seen again with `git checkout site-YYYY-MM-DD`.

To publish a new version: set `VERSION` to today's date, run `python3 tools/build_pages.py`, add a section here, merge, then tag the merge commit.

## 2026-12-20

The redesign. Pull request: see the tag `site-2026-12-20`.

- Home rebuilt: headline "Your properties, AI-managed.", the playing chat, one demo film at a time picked from three short stories, the plans as cards (how many of a repair's 8 steps Apollo does in each), and the closing band. The feature lists and the Q&A are gone from Home; the emergency answer stays on Help and in the Terms.
- New Plans page (`plans.html`): a picker that splits one repair into "Apollo does" and "You do" for Blue, Gold, and Black, a cost calculator, a who-does-what table, and one real dishwasher repair compared with Gold.
- Prices are fillers chosen by Alex: Blue $20 a unit for the first 4, then $10; Gold $30, then $16; Black coming soon; over 20 units, talk to us.
- Plans added to every page's menu. "How it works" now links to `index.html#how`.
- Join, Terms, Privacy, Help, and the Guide are unchanged apart from the menu.

## 2026-12-18

Tag `site-2026-12-18` (`068cd35`). The dashboard uses the public address (#23).

## 2026-12-17

Tag `site-2026-12-17` (`1a4c23a`). The dashboard (#6 to #19), a site refresh with Log in, Get started, the playing chat and demo videos (#15), the guide rewrite (#21), and Home edits with a phone check (#22).

## 2026-12-16

Tag `site-2026-12-16` (`1ef0561`). The house logo (#2), the privacy page on what may go to Anthropic (#3), a new look with landlord-first copy (#4), and the guide for landlords and tenants (#5).

## 2026-12-15

Tag `site-2026-12-15` (`f830734`). First published, then described as a service for landlords and tenants (#1).
