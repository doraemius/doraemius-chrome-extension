# Design decisions (UI and wording)

Each rule came from a user review; the date and reason are in git history and docs/EVIDENCE.md.

## Wording
- Say what was seen, not a verdict: "Talks to an AI engine on your computer (Ollama)", not "malicious".
- Confidence on every AI finding: **seen** (observed directly), **likely** (strong pattern), **possible** (clue).
- Buttons are verbs about the page, never about reporting someone: **Analyze**, **History**
  (earlier "Report this page / Report my tabs" sounded like reporting to an authority). The Tabs button was
  removed in 0.8.0: the store requires one purpose, and tab management is a different one.
- When something cannot be done, say what to do instead (click the D icon; open the embedded app directly).
- Self-reported AI answers are labelled as self-reported and possibly invented.

## Colour
- Scorecard: green = nothing notable, yellow = worth knowing, red = likely a problem.
  Dots show the count when yellow or red.
- Notices and errors are **neutral grey**, never red (red status text read as "the extension is broken").
- Toolbar badge: **green ✓** when all green; otherwise a **grey** badge with the number coloured
  **yellow** or **red** (count of findings at the worst level). Grey keeps the toolbar calm; the number's
  colour carries the level.

## Layout
- Top: title, then the version line (from the manifest).
- Main buttons on **one line** with short labels; tooltips give the long description.
- Report actions on one line: Copy MD · Save HTML · Save JSON · AI info (only for on-device AI).
- No redundant status line once a report is shown; empty status is hidden.
- No filler sections (the "no headings" note was removed).

## Panel state
- The panel always shows the report of the **active** tab or says why not: switching tabs shows that tab's
  stored report, or a cleared panel saying a new report is needed.
- Navigation clears; single-page-app address changes re-read; pop-ups from the watched page do not replace it.

## Store assets
- Screenshots contain no third-party site, model or vendor names (`store-assets/`).
