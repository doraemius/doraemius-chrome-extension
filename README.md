# Doraemius — Web & AI Security Checker

<img src="icons/icon-128.png" width="64" align="right" alt="Doraemius icon">

A free Chrome extension that shows **who is tracking you, what AI a page is running, and the warning
signs of scam pages**. Everything runs in your browser. No account, no server, no data collection.

## What it catches

**1. Companies tracking you on an ordinary page.** Known trackers (analytics, ad networks, fingerprinting)
and every third-party host the page contacted, with the evidence.

![Trackers on a news page](store-assets/screenshots/1-trackers.png)

**2. AI you were not told about.** Calls to AI providers, AI hidden behind the site's own server, AI models
running inside your browser, and pages talking to an AI engine on your own computer. Each finding says how
sure it is: *seen*, *likely* or *possible*.

![Hidden AI found and classified](store-assets/screenshots/2-hidden-ai.png)

**3. Scam and clone pages.** A title naming another website, password forms that send elsewhere or over
http, pop-under tabs, ad-redirect links, a public page reaching into your home network.

![Warning signs on a scam-style page](store-assets/screenshots/3-scam-signals.png)

**4. What the on-device AI says about itself.** For AI running on your device only, **AI info** asks it about
its trainer, instructions, customization and censorship. The answers are self-reported.

![AI info on an in-browser model](store-assets/doraemius-embedded-ai-info.png)

The toolbar badge turns **green ✓** when a page is clean, and shows a **yellow or red number** when it is not.

## Use it
1. Install from the Chrome Web Store *(link when published)*, or load it yourself: [ONBOARD.md](ONBOARD.md).
2. On any page, click the **D** icon (or press **Alt+Shift+D**).
3. Read the scorecard; open a section for the evidence; **Watch live** to see what the page does next.

Full feature list, and how each feature is tested: [docs/FEATURES.md](docs/FEATURES.md).

## Privacy
Nothing leaves your browser, and the code is built so that it cannot: it makes no network calls, uses
no remote code, and asks only for the permissions it needs. Each promise and its automatic check:
[docs/PROMISES.md](docs/PROMISES.md). Privacy policy: [docs/privacy.md](docs/privacy.md).

## Releases
How versions are recorded: [CHANGELOG.md](CHANGELOG.md).

| Version | Notes |
|---|---|
| 0.8.2 | [Fixes found on real sites with the packed build](docs/releases/v0.8.2.md) |
| 0.8.1 | [Review kit; 31 more AI sites recognized](docs/releases/v0.8.1.md) |
| 0.8.0 | [Tabs feature removed (one purpose, store rule)](docs/releases/v0.8.0.md) |
| 0.7.1 | [Store readiness: icons, new name, screenshots; Watch live refresh fixes](docs/releases/v0.7.1.md) |
| 0.7.0 | [Badge colours, tab switching, PR pipeline, review sign-off](docs/releases/v0.7.0.md) |
| 0.6.2 | [End-to-end tests and the bugs they found](docs/releases/v0.6.2.md) |
| 0.6.1 | [AI info](docs/releases/v0.6.1.md) |
| 0.6.0 | [Hidden AI detection](docs/releases/v0.6.0.md) |
| 0.5.0 | [On-device AI detection](docs/releases/v0.5.0.md) |
| 0.4.x | [0.4.0](docs/releases/v0.4.0.md) · [0.4.1](docs/releases/v0.4.1.md) · [0.4.2](docs/releases/v0.4.2.md) · [0.4.3](docs/releases/v0.4.3.md) · [0.4.4](docs/releases/v0.4.4.md) · [0.4.5](docs/releases/v0.4.5.md) |
| 0.1–0.3 | [0.1.0](docs/releases/v0.1.0.md) · [0.2.0](docs/releases/v0.2.0.md) · [0.3.0](docs/releases/v0.3.0.md) |

## Contribute
Start with [ONBOARD.md](ONBOARD.md), then [CONTRIBUTING.md](CONTRIBUTING.md). Agents: [AGENTS.md](AGENTS.md).
How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DESIGN.md](docs/DESIGN.md) ·
[docs/TESTING.md](docs/TESTING.md) · [docs/review/](docs/review/README.md) ·
[docs/WORKFLOW.md](docs/WORKFLOW.md) · [ABLATION](docs/ABLATION.md) · [ADJUDICATION](docs/ADJUDICATION.md) · [PROVENANCE](docs/PROVENANCE.md) · [docs/STORE.md](docs/STORE.md) · [store-kit/](store-kit/README.md).

## What's next
[TODO: web-embedded AI attacks to detect](docs/TODO-security.md)

## Support the project
[DONATE.md](DONATE.md): Buy Me a Coffee or Patreon.

Licence: Apache-2.0.
