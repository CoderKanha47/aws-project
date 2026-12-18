# WarmClaim — Winter Hacks 2026 Writeup

## Project Summary

**WarmClaim** (tagline: "Coldest places first") helps winter shelters and volunteers coordinate blanket donations. Shelters post needs on a map; volunteers see open bundles ranked by tonight's coldest temperature, claim and deliver bundles. The core guarantee: **no bundle is ever claimed twice**, enforced by DynamoDB conditional writes.

## AWS Services Used

- **Amazon S3** — Static website hosting (Next.js export)
- **Amazon API Gateway** — HTTP API with CORS
- **AWS Lambda** — 6 functions (Node.js 20, esbuild): createBundle, listBundles, claimBundle, deliverBundle, releaseBundle, updateWeather
- **Amazon DynamoDB** — On-demand table with GSI on `status + createdAt`
- **Amazon EventBridge** — Hourly schedule triggering `updateWeather` Lambda
- **AWS SAM** — Infrastructure as Code (single `template.yaml`)

Region: `ap-south-1`. All on Free Tier.

## Live URLs

- Frontend: http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com
- API: https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com

## AI Tools Used

| AI Tool | Role | Contribution |
|---------|------|--------------|
| **Gemini (Pro)** | Foundation | Authored `ARCHITECTURE.md` — data model, API contracts, AWS service selection, folder structure, task list |
| **GLM-5.3-Flash / MiMo** | Builder | Implemented all backend Lambdas (TypeScript + SAM), frontend (Next.js App Router, plain CSS, full UI with Leaflet maps), deployed to AWS, wrote integration tests proving atomic claim (409 on race), ownership delivery, release |
| **Nemotron** | Docs | Authored `README.md`, `WRITEUP.md`, `DEMO_SCRIPT.md` |
| **Claude** | Master Architect | Defined scope, cut list (no auth, chat, notifications, payments), chose S3 static hosting fallback when CloudFront was blocked by account verification, approved maps/weather re-introduction |

## Key Technical Achievements

1. **Atomic Claim**: Single DynamoDB `UpdateCommand` with `ConditionExpression: "id = :id AND #status = :open"`. Two concurrent requests for the same bundle: one succeeds (200, status → CLAIMED), the other fails (409 Conflict). Verified with a Node script firing `Promise.all` against the live API.

2. **Interactive Map with Leaflet + OpenStreetMap**: Shelters tap the map to set exact delivery coordinates. Open bundles render as temperature-coloured pins (red ≤ 0°C → green > 15°C) with popups containing a Claim button. Map data © OpenStreetMap contributors.

3. **Hourly Weather Refresh via EventBridge + Open-Meteo**: A scheduled Lambda (`updateWeather`) runs every hour, scans all geolocated bundles, fetches tonight's minimum temperature from Open-Meteo (`hourly=temperature_2m`, `timezone=auto`, `forecast_days=2`), computes the 12-hour local-night minimum, and writes `minTempC` back to DynamoDB. Weather failures are caught and logged only — core flows never break. Weather data by Open-Meteo.

4. **Coldest-First Ranking**: The Open tab and map pins sort by `minTempC` ascending (coldest first). Bundles without coordinates or weather data appear last. This directs volunteers to where tonight's cold is harshest.

## Demo Flow (Under 3 Minutes)

1. Open the site on two phones (or browser + incognito).
2. Shelter posts a need → taps map to set location → appears in "Open" tab and on map as a pin.
3. Both volunteers enter names, tap **Claim bundle** at the same time (or one from the map popup, one from the list).
4. One sees "Claimed!", the other sees "Someone else claimed this bundle first — it is no longer open."
5. Claimer taps **Mark delivered** → moves to "Delivered" tab.
6. Wrong volunteer tries **Mark delivered** → "Only the volunteer who claimed this bundle can mark it delivered."
7. Claimer taps **Can't deliver** → bundle returns to "Open" tab.

AWS is visible in the demo: the API URL in the browser network tab, the S3 website URL, the EventBridge schedule in the AWS console, and the 409 responses coming from Lambda + DynamoDB conditional writes.

## What Was Cut (Intentional)

- Passwords/login (name entry only)
- Chat, notifications, payments
- CloudFront + TLS (blocked by AWS account verification; S3 website hosting used instead)

## Repository

Public repo: (to be uploaded)

## Video

YouTube demo under 3 minutes: (to be uploaded)