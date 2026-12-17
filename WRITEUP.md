# Blanket Run — Winter Hacks 2026 Writeup

## Project Summary

**Blanket Run** helps winter shelters and volunteers coordinate blanket donations. Shelters post needs; volunteers claim and deliver bundles. The core guarantee: **no bundle is ever claimed twice**, enforced by DynamoDB conditional writes.

## AWS Services Used

- **Amazon S3** — Static website hosting (Next.js export)
- **Amazon API Gateway** — HTTP API with CORS
- **AWS Lambda** — 5 functions (Node.js 20, esbuild): createBundle, listBundles, claimBundle, deliverBundle, releaseBundle
- **Amazon DynamoDB** — On-demand table with GSI on `status + createdAt`
- **AWS SAM** — Infrastructure as Code (single `template.yaml`)

Region: `ap-south-1`. All on Free Tier.

## Live URLs

- Frontend: http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com
- API: https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com

## AI Tools Used

| AI Tool | Role | Contribution |
|---------|------|--------------|
| **Gemini (Pro)** | Foundation | Authored `ARCHITECTURE.md` — data model, API contracts, AWS service selection, folder structure, task list |
| **GLM-5.3-Flash / MiMo** | Builder | Implemented all backend Lambdas (TypeScript + SAM), frontend (Next.js App Router, plain CSS, full UI), deployed to AWS, wrote integration tests proving atomic claim (409 on race), ownership delivery, release |
| **Nemotron** | Docs | Authored `README.md`, `WRITEUP.md`, `DEMO_SCRIPT.md` |
| **Claude** | Master Architect | Defined scope, cut list (no auth, maps, chat, notifications), chose S3 static hosting fallback when CloudFront was blocked by account verification |

## Key Technical Achievement

The **atomic claim** uses a single DynamoDB `UpdateCommand` with `ConditionExpression: "id = :id AND #status = :open"`. Two concurrent requests for the same bundle: one succeeds (200, status → CLAIMED), the other fails (409 Conflict). Verified with a Node script firing `Promise.all` against the live API.

## Demo Flow (Under 3 Minutes)

1. Open the site on two phones (or browser + incognito).
2. Shelter posts a need → appears in "Open" tab.
3. Both volunteers enter names, tap **Claim bundle** at the same time.
4. One sees "Claimed!", the other sees "Someone else claimed this bundle first — it is no longer open."
5. Claimer taps **Mark delivered** → moves to "Delivered" tab.
6. Wrong volunteer tries **Mark delivered** → "Only the volunteer who claimed this bundle can mark it delivered."
7. Claimer taps **Can't deliver** → bundle returns to "Open" tab.

AWS is visible in the demo: the API URL in the browser network tab, the S3 website URL, and the 409 responses coming from Lambda + DynamoDB conditional writes.

## What Was Cut (Intentional)

- Passwords/login (name entry only)
- Maps, chat, notifications, payments
- CloudFront + TLS (blocked by AWS account verification; S3 website hosting used instead)

## Repository

Public repo: (to be uploaded)

## Video

YouTube demo under 3 minutes: (to be uploaded)