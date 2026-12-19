# WarmClaim

**Winter Hacks 2026** — A volunteer coordination app for winter blanket donations. Shelters post what they need on a map; volunteers see open bundles ranked by tonight's coldest temperature first, claim one with their name, and hand it off. No bundle is ever claimed twice.

## Problem

Winter shelters need blankets fast. Volunteers want to help but don't know where to go. Without coordination, two volunteers might show up for the same need (wasted effort) or a need gets missed entirely.

## Who It's For

- **Shelter staff**: Post a need in 30 seconds — tap the map to set location, enter name, area, what's needed.
- **Winter donation volunteers**: See open bundles on a map, ranked by tonight's lowest temperature (coldest first), claim one with your name, deliver it, mark it done.
- **Anyone organizing a local winter drive**: No accounts, no passwords — just type your name and go.

## Live Demo

- **Frontend (S3 static website)**: http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com
- **API (API Gateway)**: https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com
- **Repository**: https://github.com/CoderKanha47/aws-project

> **Note**: No real authentication. Volunteer name is stored locally in your browser and sent with each action. Anyone can type any name.

## Architecture

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────┐
│   Browser   │────▶│  API Gateway     │────▶│   Lambda    │
│  (Next.js)  │     │  (HTTP API)      │     │  Functions  │
└─────────────┘     └────────┬─────────┘     └──────┬──────┘
                              │                      │
              ┌───────────────┘                      │
              ▼                                      │
      ┌───────────────┐                              │
      │      S3       │                              │
      │ (Static Site) │                              │
      └───────────────┘                              │
                                                     ▼
                                             ┌───────────────┐
                                             │  DynamoDB     │
                                             │  (On-Demand)  │
                                             │  GSI: status  │
                                             │  + createdAt  │
                                             └───────────────┘
                                                   │
                     ┌─────────────────────────────┼─────────────────────────────┐
                     ▼                             ▼                             ▼
           ┌─────────────────┐           ┌─────────────────┐           ┌─────────────────┐
           │ updateWeather   │           │  Open-Meteo     │           │  Esri World     │
           │ Lambda (hourly  │──────────▶│  Weather API    │           │  Dark Gray      │
           │ EventBridge +   │           │  (temperature_2m)│           │  (Leaflet)      │
           │ post-triggered) │           └─────────────────┘           └─────────────────┘
           └─────────────────┘
```

### AWS Services Used

| Service | Purpose |
|---------|---------|
| **Amazon S3** | Static website hosting for the Next.js export (`frontend/out`) |
| **Amazon API Gateway** | HTTP API with CORS, routes to Lambda |
| **AWS Lambda** | 6 functions (Node.js 20, esbuild): createBundle, listBundles, claimBundle, deliverBundle, releaseBundle, updateWeather |
| **Amazon DynamoDB** | Single table `BlanketRunTable` with GSI `StatusCreatedAtIndex` (status + createdAt) |
| **Amazon EventBridge** | Hourly schedule triggering `updateWeather` Lambda |
| **AWS SAM** | Infrastructure as Code (template.yaml deploys backend + S3 bucket) |

Region: `ap-south-1` (Mumbai). All services on Free Tier.

## How Double-Claim Is Prevented

The **claim** operation uses a DynamoDB **conditional write**:

```typescript
UpdateExpression: "SET #status = :claimed, claimedBy = :volunteer"
ConditionExpression: "id = :id AND #status = :open"
```

- The `ConditionExpression` requires the item to exist **and** have `status = "OPEN"`.
- DynamoDB evaluates this atomically. If two volunteers send a claim at the same millisecond, only one passes the condition; the other gets `409 Conflict`.
- The same pattern protects **deliver** (only the claimer can deliver) and **release** (only the claimer can release back to OPEN).

See `backend/functions/claimBundle/app.ts` for the exact implementation.

## Map & Weather Features

### Interactive Map (Leaflet + Esri World Dark Gray)

- **Post a need**: Tap the map to set the exact delivery location (latitude/longitude).
- **View open bundles**: Open needs appear as pins on the map. Pins are coloured by tonight's forecasted minimum temperature (red ≤ 0°C → green > 15°C, grey when weather data is unavailable).
- **Claim from map**: Each pin's popup shows shelter details and a **Claim bundle** button.
- **Dark tiles**: Uses Esri World Dark Gray base map for a temperature-first, night-appropriate visual identity.

> **Map data © Esri, HERE, Garmin, FAO, NOAA, USGS, OpenStreetMap contributors**

### Weather Integration (Open-Meteo)

- An **hourly EventBridge-scheduled Lambda** (`updateWeather`) fetches tonight's minimum temperature for every geolocated bundle.
- **Weather-triggered-on-post**: After a shelter successfully posts a need with coordinates, the `createBundle` Lambda asynchronously invokes `updateWeather` (InvocationType: `Event`) so the new bundle gets its temperature within seconds — no need to wait for the next hourly run.
- It scans `BlanketRunTable`, filters items with valid lat/lon, batches calls to the Open-Meteo API (`hourly=temperature_2m`, `timezone=auto`, `forecast_days=2`), computes the minimum over the next 12 local hours, and writes `minTempC` back to DynamoDB.
- Weather failures are swallowed (logged only) so posting/claiming never breaks.

> **Weather data by Open-Meteo**

### Coldest-First Ranking

- The **Open** tab and map pins are sorted by `minTempC` ascending (coldest first).
- Bundles without coordinates or without weather data appear last.
- This ensures volunteers see the most urgent needs — where tonight's cold is harshest — at the top of the list and on the map.

## Dark Temperature-First UI

The entire interface is designed around temperature as the primary visual signal:

- **Dark navy theme** — night-appropriate, high contrast for winter conditions.
- **Hero open-needs map** — full-width map with a red→green gradient legend showing the temperature colour scale.
- **"Most urgent tonight" featured card** — when on the Open tab, the coldest geolocated bundle is promoted to a prominent card with a large temperature value, icy glow border, and a direct **Claim bundle** button.
- **Temperature-first cards** — every open bundle card has a 4 px left border in its temperature colour, and a large `temp-big` block showing tonight's low (e.g., `-5.1°C tonight's low`).
- **Sentence-based stats chips** — live counters phrased as readable sentences: *"3 places below 5°C tonight"*, *"5 needs open"*, *"2 bundles claimed"*, *"1 bundle delivered"*.
- **Compact header** — three-step flow (Post → Claim → Deliver) in a single row with descriptions hidden on mobile.
- **Responsive dashboard** — two-column layout on desktop (≥1200px), single column on tablet and mobile; hero map scales 420px / 360px / 300px at 1440 / 768 / 390 px viewports.

## Setup (Local Development)

### Prerequisites

- Node.js 20+
- AWS CLI configured (`aws configure`) with permissions for Lambda, API Gateway, DynamoDB, S3, CloudFormation, EventBridge
- SAM CLI (`sam --version`)

### Backend

```bash
cd backend
sam build
sam deploy --stack-name blanket-run --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset
```

Outputs: `ApiUrl`, `FrontendBucketName`, `SiteUrl`.

### Frontend

```bash
cd frontend
# Create .env with NEXT_PUBLIC_API_URL=<ApiUrl from sam deploy>
echo "NEXT_PUBLIC_API_URL=https://your-api-url.execute-api.ap-south-1.amazonaws.com" > .env
npm install
npm run dev          # http://localhost:3000
npm run build        # static export to out/
```

### Deploy Frontend to S3

```bash
aws s3 sync frontend/out s3://<FrontendBucketName> --delete
# Visit the SiteUrl from stack outputs
```

### Test & Seed Scripts

The repository includes two helper scripts under `scripts/`:
- **`scripts/race.mjs`**: Fires two concurrent claims against a newly created test bundle via `Promise.all` to verify the `409 Conflict` atomic claim guarantee, then deletes the test bundle. Run with `node scripts/race.mjs`.
- **`scripts/seed.mjs`**: Clears existing items and seeds 6 realistic winter shelter needs with real Indian coordinates and tonight's temperatures. Run with `node scripts/seed.mjs`.

## Limitations

- **No authentication** — volunteer name is self-declared and stored in `localStorage`. No identity verification.
- **Public API with no rate limiting** — anyone can call the endpoints without restriction.
- **No real-time updates** — lists refresh after each action; no WebSockets or polling.
- **No chat, notifications, or payments** — intentionally cut per hackathon scope.
- **S3 website hosting** — HTTP only (no TLS). CloudFront + OAC was blocked by AWS account verification gate.
- **Single region** — deployed to `ap-south-1` only.
- **Demo data is fictional** — shelters and volunteer names are made up (coordinates are real Indian cities).
- **`scripts/seed.mjs` deletes every item in the table** — running it wipes all existing data in `BlanketRunTable`.

## AI Tools Used

| Tool | Role |
|------|------|
| **Gemini (Pro)** | Foundation — wrote `ARCHITECTURE.md`: data model, API contracts, AWS services, folder structure, task list |
| **MiMo** | Builder — scaffolded backend (SAM, Lambda, DynamoDB), frontend (Next.js, CSS, UI), deployed to AWS (repo includes `scripts/race.mjs` and `scripts/seed.mjs`) |
| **Nemotron** | Docs — this `README.md`, `WRITEUP.md`; demo script was drafted with Claude |
| **Kanha with Claude** | Master Architect — scope decisions, cut list, hosting fallback choice |

---

*Built for Winter Hacks 2026 (17–20 Dec 2026).*