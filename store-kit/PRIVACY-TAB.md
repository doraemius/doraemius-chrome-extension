# Privacy tab

**Single purpose**
> Shows what the current web page does: which companies track you, what AI it runs, and scam warning signs.

**Permission justifications**
| Permission | Justification (paste) |
|---|---|
| `activeTab` | Reads the page the user asks to check, only after the user clicks the extension icon or presses its shortcut. |
| `scripting` | Runs the check inside that page to read its text, tables and request log. Nothing on the page is changed. |
| `storage` | Keeps the current report and the user's last 25 reports on this device. Nothing is synced or sent. |
| `sidePanel` | Shows the report in Chrome's side panel next to the page. |
| Host permission (optional): `https://*/*`, `http://*/*` | Requested for one site at a time, inside a click, only when the user re-checks a page after it changed or turns on "Watch AI from page load" for that site. Never requested at install. |

**Remote code:** No, I am not using remote code.

**Data usage:** Google counts data handled only on the device, so disclose it ([User Data FAQ #3](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)).
Tick **Website content** (Analyze reads the page), **Web history** (saved reports: address, title, time) and
**User activity** (network requests seen by Analyze and Watch live). Leave the rest unticked. These match the
privacy policy's "Data the extension handles" table. Tick the three certifications
(they cover not selling data, not using it for unrelated purposes, and not using it for creditworthiness).

**Privacy policy URL:** `https://doraemius.github.io/doraemius-chrome-extension/privacy`
