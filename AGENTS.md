# Team rules (every model reads this first)

## Hackathon rules
- Winter Hacks, 17 Dec 8:00 AM IST to 20 Dec midnight IST. No project code or commits before the start.
- Theme: winter / festive season.
- The project must use AWS (service or AWS open-source tool), and the demo video must show it.
- Submit: public repo, YouTube demo under 3 minutes, short writeup that lists the AI tools used.
- One feature that works beats five that almost do.

## Roles
| Role | Model | Owns | Must not |
|---|---|---|---|
| Master Architect | Kanha + Claude | Scope, decisions, changes | - |
| Foundation | Gemini (strongest Pro available) | ARCHITECTURE.md: data model, API contracts, AWS services, folder structure, task list | Write app code |
| Builder | GLM-5.3-Flash (backup: MiMo) | Skeleton, functions, styling, tests, deploy | Change architecture without logging a BLOCKED entry |
| Docs | Nemotron | README.md, writeup, demo script | Edit app code, describe features that do not work |

## Logbook rules
1. Start of session: read AGENTS.md, progress.md, then only the files your task needs. Do not rely on earlier chat.
2. After EVERY step, append one entry to progress.md. Never edit or delete old entries.
3. PASS needs proof (command run and its result). Not tested means UNTESTED, never PASS.
4. After 2 failed attempts on the same problem: log BLOCKED and stop.
5. Keep your session under about 120k tokens. Near that, write a HANDOFF entry and stop.
6. Never put keys or secrets in any file.

## Entry format
### [date time] [role / model] Step: <name>
- Objective:
- Done:
- Result: PASS | FAIL | UNTESTED | BLOCKED
- Proof / error:
- Files changed:
- Next:
