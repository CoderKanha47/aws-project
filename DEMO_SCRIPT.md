# Demo Script — WarmClaim (Under 3 Minutes)

**Target length**: 2:30–2:45  
**Record on**: Two devices (phone + laptop, or two browser profiles)  
**Live URLs**:  
- Frontend: http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com  
- API: https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com  
- Repository: https://github.com/CoderKanha47/aws-project

---

## 0:00–0:15 — Intro (Frontend)

> **Narrator**: "WarmClaim — winter donation coordination. No accounts. No double-claims. Built on AWS Free Tier."

- Open the site on Device A (primary).
- Show the header: "For shelters and winter donation volunteers..."
- Point out the 3 steps: Post → Claim → Deliver.

---

## 0:15–0:35 — Shelter Posts a Need (Device A)

> **Narrator**: "A shelter posts what it needs. Takes 10 seconds."

- Fill form:
  - Shelter name: "Sunrise Shelter"
  - Area: "Downtown"
  - Description: "5 blankets needed for tonight"
- Tap **Post need**.
- Toast: "Your need is posted — volunteers can see it now."
- Switch to **Open** tab → bundle appears with badge "OPEN".

**AWS on screen**: Network tab shows `POST /bundles` → 201 from API Gateway → Lambda → DynamoDB.

---

## 0:35–1:00 — Two Volunteers Race to Claim (Device A + Device B)

> **Narrator**: "Two volunteers see the same open bundle. Both tap Claim at the same time. Only one wins."

- Device A: Enter volunteer name "Asha".
- Device B (incognito/second phone): Enter volunteer name "Vikram".
- Both tap **Claim bundle** simultaneously (count down "3, 2, 1, go").
- Device A: Toast "Claimed! Thanks Asha — deliver it when the blankets are dropped off." Bundle moves to **Claimed** tab, shows "Claimed by Asha".
- Device B: Toast "Someone else claimed this bundle first — it is no longer open. The list below is up to date." Bundle disappears from **Open** tab.

**AWS on screen**: 
- Network tab on Device B shows `POST /bundles/{id}/claim` → 409 Conflict.
- Explain: "DynamoDB conditional write: `ConditionExpression: id = :id AND #status = :open`. Evaluated atomically. One wins, one gets 409."
- Map data © Esri, HERE, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors

---

## 1:00–1:20 — Deliver (Device A)

> **Narrator**: "The claimer delivers and marks it done."

- Device A: Switch to **Claimed** tab. Bundle shows "Claimed by Asha".
- Tap **Mark delivered**.
- Toast: "Delivered! The shelter has been notified of the drop-off."
- Bundle moves to **Delivered** tab with status DELIVERED.

**AWS on screen**: Network tab shows `POST /bundles/{id}/deliver` → 200. Condition: `status = CLAIMED AND claimedBy = volunteer`.

---

## 1:20–1:40 — Wrong Volunteer Cannot Deliver (Device B)

> **Narrator**: "Only the person who claimed it can mark it delivered."

- Device B: Refresh, go to **Claimed** tab. Bundle shows "Claimed by Asha".
- Enter name "Vikram", tap **Mark delivered**.
- Toast: "Only the volunteer who claimed this bundle can mark it delivered (or it is already delivered). The list below is up to date."
- Bundle stays in **Claimed** tab.

**AWS on screen**: Network tab shows 409 from `/deliver` with condition check failure.

---

## 1:40–2:00 — Release / "Can't Deliver" (Device A)

> **Narrator**: "Plans change. The claimer can release it back to open."

- Device A: In **Claimed** tab, tap **Can't deliver**.
- Toast: "Claim released — the bundle is open again for other volunteers."
- Bundle reappears in **Open** tab, no "Claimed by" line.

**AWS on screen**: Network tab shows `POST /bundles/{id}/release` → 200. Condition: `status = CLAIMED AND claimedBy = volunteer`. Update: `SET status = OPEN REMOVE claimedBy`.

---

## 2:00–2:15 — Architecture Recap (Visual)

> **Narrator**: "Everything runs on AWS Free Tier. S3 hosts the static Next.js export. API Gateway routes to five Lambda functions. DynamoDB enforces the no-double-claim guarantee with conditional writes."

- Quick diagram overlay (or point to browser):
  - Browser → API Gateway (HTTPS) → Lambda (Node.js 20) → DynamoDB (On-Demand)
  - S3 Website URL in address bar
  - Region: ap-south-1

---

## 2:15–2:30 — Limitations & Close

> **Narrator**: "No real authentication — names are self-declared. Public API with no rate limiting. No chat, notifications, or real-time sync. CloudFront was blocked by AWS account verification, so we use S3 website hosting (HTTP only). All code is open source."

- Show GitHub repo URL.

---

## Recording Tips

- Use screen recording on Device A (primary) + capture Device B in a corner (or cut between them).
- Keep narration tight; trim pauses.
- Show network tab briefly (DevTools → Network → filter "bundles") for the 409/200 proof.
- Total target: **2:30–2:45**.

---

## What NOT to Show (Not Implemented / Cut)

- Login / password screens
- Chat / notifications
- HTTPS / CloudFront (S3 website is HTTP)
- Multi-region
- Real shelters or volunteers (all seeded data is fictional)