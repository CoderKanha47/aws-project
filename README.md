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

> **Note**: No real authentication. Volunteer name is stored locally in your browser and sent with each action. Anyone can type any name.

## Architecture

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────┐
│   Browser   │────▶│  API Gateway     │────▶│   Lambda    │
│  (Next.js)  │     │  (HTTP API)      │     │  Functions  │
└─────────────┘     └────────┬─────────┘     └──────┬──────┘
                             │                      │
                             │              ┌───────▼───────┐
                             │              │  DynamoDB     │
                             └─────────────▶│  (On-Demand)  │
                                            │  GSI: status  │
                                            │  + createdAt  │
                                            └───────────────┘
                                                  │
                    ┌─────────────────────────────┼─────────────────────────────┐
                    ▼                             ▼                             ▼
          ┌─────────────────┐           ┌─────────────────┐           ┌─────────────────┐
          │ updateWeather   │           │  Open-Meteo     │           │  OpenStreetMap  │
          │ Lambda (hourly  │──────────▶│  Weather API    │           │  (Leaflet)      │
          │ EventBridge)    │           │  (temperature_2m)│           │  Tiles          │
          └─────────────────┘           └─────────────────┘           └─────────────────┘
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

See `backend/functions/claimBundle/app.ts:47-63` for the exact implementation.

## Map & Weather Features

### Interactive Map (Leaflet + OpenStreetMap)

- **Post a need**: Tap the map to set the exact delivery location (latitude/longitude).
- **View open bundles**: Open needs appear as pins on the map. Pins are coloured by tonight's forecasted minimum temperature (red ≤ 0°C → green > 15°C, grey when weather data is unavailable).
- **Claim from map**: Each pin's popup shows shelter details and a **Claim bundle** button.

> **Map data © OpenStreetMap contributors**

### Weather Integration (Open-Meteo)

- An **hourly EventBridge-scheduled Lambda** (`updateWeather`) fetches tonight's minimum temperature for every geolocated bundle.
- It scans `BlanketRunTable`, filters items with valid lat/lon, batches calls to the Open-Meteo API (`hourly=temperature_2m`, `timezone=auto`, `forecast_days=2`), computes the minimum over the next 12 local hours, and writes `minTempC` back to DynamoDB.
- Weather failures are swallowed (logged only) so posting/claiming never breaks.

> **Weather data by Open-Meteo**

### Coldest-First Ranking

- The **Open** tab and map pins are sorted by `minTempC` ascending (coldest first).
- Bundles without coordinates or without weather data appear last.
- This ensures volunteers see the most urgent needs — where tonight's cold is harshest — at the top of the list and on the map.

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
cp .env.example .env  # or create .env with NEXT_PUBLIC_API_URL=<ApiUrl from sam deploy>
npm install
npm run dev          # http://localhost:3000
npm run build        # static export to out/
```

### Deploy Frontend to S3

```bash
aws s3 sync frontend/out s3://<FrontendBucketName> --delete
# Visit the SiteUrl from stack outputs
```

### Seed Demo Data (Optional)

```bash
cd ..
node scripts/seed.mjs
# Creates 3 OPEN, 2 CLAIMED, 1 DELIVERED bundles via the live API with real Indian city coordinates and tonight's temperatures
```

## Limitations

- **No authentication** — volunteer name is self-declared and stored in `localStorage`. No identity verification.
- **No real-time updates** — lists refresh after each action; no WebSockets or polling.
- **No chat, notifications, or payments** — intentionally cut per hackathon scope.
- **S3 website hosting** — HTTP only (no TLS). CloudFront + OAC was blocked by AWS account verification gate.
- **Single region** — deployed to `ap-south-1` only.
- **Demo data is fictional** — shelters and volunteer names are made up (coordinates are real Indian cities).

## AI Tools Used

| Tool | Role |
|------|------|
| **Gemini (Pro)** | Foundation — wrote `ARCHITECTURE.md`: data model, API contracts, AWS services, folder structure, task list |
| **GLM-5.3-Flash / MiMo** | Builder — scaffolded backend (SAM, Lambda, DynamoDB), frontend (Next.js, CSS, UI), deployed to AWS, wrote tests |
| **Nemotron** | Docs — this `README.md`, `WRITEUP.md`, `DEMO_SCRIPT.md` |
| **Claude** | Master Architect — scope decisions, cut list, hosting fallback choice |

---

*Built for Winter Hacks 2026 (17–20 Dec 2026). One feature that works beats five that almost do.*