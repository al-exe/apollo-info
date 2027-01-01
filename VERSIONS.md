# Site versions

Each version of the public site is named by its date (Pacific time), newest first. The live one is in `VERSION`, in every page's `<meta name="apollo-site-version">`, and at the foot of Home and Plans. Each version names the last commit of that day, so any version can be seen again with `git checkout <commit>`.

To publish a new version: set `VERSION` to today's date, run `python3 tools/build_pages.py`, add a section here, merge, then add the merge commit to its section.

## 2026-12-31

- The privacy policy is rewritten, short and in plain words. It matches how Apollo works now: Claude reads messages and writes replies, photos and phone numbers aren't sent, and what a repair professional may get once the landlord agrees. What the sign-up page and the Terms already say about texting is left to them. It no longer names who runs Apollo, in the text or the footer; the Terms and the other pages still do. Its date is at the end. (#74, `536bb08`)
- Prices on Plans change after the first 5 units, not 4, and Gold is $15 after that, not $16 (Alex). The calculator adds them up the same way. (#76, `fa82c60`)

## 2026-12-30

- Terms, privacy page, guide and Home no longer say that nothing goes out without a YES: people agree in their own words, and Apollo may text about a repair by itself (#72, `341fc38`; Alex: "Publish them"). The guide's longer examples still show the older wording.
- Prices on Plans (Alex): Blue is $10 a unit for the first 4, then $5. Gold is the same, $30, then $16. The calculator adds them up.

## 2026-12-29

- The contact address on every page is now support@apollohome.app (Alex). Mail to the old Gmail address still arrives.

## 2026-12-26

- Home's "See what happens when a tenant needs something." now shows the landlord dashboard with Apollo AI in place of the three demo videos (Alex: "deploy when done"). Three moments: the request, what's likely wrong, and what to do next.
- Its heading is now "Track and resolve everything with Apollo." (Alex).
- Under "The decisions stay yours.", "You pick who does the work." replaces "It says when it doesn't know." (Alex asked for a different one).
- The dashboard there is simplified so it can be read at that size, and its words are written for the page. The landlord's question there is in Apollo blue (Alex).
- The link beside the headline says "See how it works" instead of "Watch an example", since there's no video to watch.

## 2026-12-25

- The header stays at the top of every page as you scroll. On phones it's a little slimmer.
- In the texts beside Home's headline, the tenant is now gray on the left and Apollo is blue on the right with its mark (Alex).
- Home's closing banner no longer has a Get started button. The ones in the header, beside the headline and in the footer stay.
- Headings are set a little less tight, so no line shows where two letters met (Alex).

## 2026-12-24

New texts beside the headline on Home (#46, `64cabd9`; Alex: "Publish it").

- The scrolling chat card is gone. Three short repairs play in large type instead: the tenant fixes the heat, the landlord confirms a plumber, and Apollo finds the likely cause of a dead stove burner.
- The lines are written for the page and aren't Apollo's exact words, unlike before: the old chat was word for word and too long to read in passing. `assets/home.js` says which chats they come from.
- The new texting they come from isn't live for tenants yet.
- The demo films under it are unchanged.
- The line under the headline is now "Tenants text Apollo. You take it easy." (Alex), in link previews too.
- On a computer the first screen sits in the middle of the window, and each chat starts level with the headline.
- The headline keeps its two lines at every width. The wider texts had squeezed it onto four on smaller windows.

## 2026-12-22

The site on the Apollo design language, the same look as the dashboard (#33, `a93c561`).

- Dark mode on every page, with a sun and moon button. It follows the device until someone picks, and shares that choice with the dashboard.
- Every colour, corner and the font come from `assets/tokens.css`, the design book's own file. The page is light grey with white cards, as the dashboard is.
- Apollo Black says "Coming soon" everywhere. No other words changed, and the consent text at `join.html#texting` is word for word as before.
- The operator's badge on Plans stays gold, as it comes with Gold (Alex, 2026-12-22). Everything else is the book's.

Later the same day, new copy on every page people read before joining, and in the guide (#36, `3969080`):

- Home: "Your properties, managed by AI.", one short line under it, three examples whose headings say what happens, a new section on what stays with the landlord, and a new closing line.
- Plans: each plan says who does the work. Apollo Black does 7 of a repair's 8 steps, so the landlord only approves. Prices are the same.
- Get started is for landlords and property managers. Help starts with 911, then email and keywords.
- Guide: headings are tasks, pages open with the answer, and tenants are added by text, not on the dashboard.
- Unchanged: Privacy, every recorded text, and the consent text at `join.html#texting`, word for word.
- Terms: Apollo is free for tenants, and landlords pay for their plan. New effective date, December 22 (Alex).

## 2026-12-20

The redesign (#24, `f74b456`; #26 for the other pages, #27 for the role badges, #28).

- Home rebuilt: headline "Your properties, AI-managed.", the playing chat, one demo film at a time picked from three short stories, the plans as cards (how many of a repair's 8 steps Apollo does in each), and the closing band. The feature lists and the Q&A are gone from Home; the emergency answer stays on Help and in the Terms.
- New Plans page (`plans.html`): a picker that splits one repair into "Apollo does" and "You do" for Blue, Gold, and Black, a cost calculator, a who-does-what table, and one real dishwasher repair compared with Gold.
- The plans table is now "Who handles what.", with a badge and colour for each role: Apollo AI in Apollo blue, the Apollo operator in gold, the Apollo on-site person in black, and you or your pro outlined (#27). The picker's "Apollo does" column uses the same badges. The table no longer has a "Pays the pro" row (#28).
- Prices are fillers chosen by Alex: Blue $20 a unit for the first 4, then $10; Gold $30, then $16; Black coming soon; over 20 units, talk to us.
- Plans added to every page's menu. "How it works" now links to `index.html#how`.
- Get started, Help, Terms, Privacy, and the Guide take the same header, footer, and Line B look (`assets/chrome.css`, #26); their words are unchanged, and the consent text at `join.html#texting` is word for word as before.

## 2026-12-18

Last commit `068cd35`. The dashboard uses the public address (#23).

## 2026-12-17

Last commit `1a4c23a`. The dashboard (#6 to #19), a site refresh with Log in, Get started, the playing chat and demo videos (#15), the guide rewrite (#21), and Home edits with a phone check (#22).

## 2026-12-16

Last commit `1ef0561`. The house logo (#2), the privacy page on what may go to Anthropic (#3), a new look with landlord-first copy (#4), and the guide for landlords and tenants (#5).

## 2026-12-15

Last commit `f830734`. First published, then described as a service for landlords and tenants (#1).
