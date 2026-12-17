# Architecture Document: Blanket Run

## 1. Must-Have Feature: The Bundle Lifecycle
**Objective**: Enable a volunteer to claim and deliver blanket bundles without double-claiming.
**End-to-End Flow**:
1. **Create**: A shelter posts a bundle (e.g., "5 blankets needed in Downtown").
2. **View**: A volunteer views all `OPEN` bundles.
3. **Claim**: A volunteer claims a bundle with their name. The system uses a DynamoDB conditional expression to ensure the status is still `OPEN`.
4. **Deliver**: The volunteer marks the bundle as delivered after drop-off. The system ensures only the person who claimed it can mark it as delivered.
5. **System**: The bundle status transitions: `OPEN` -> `CLAIMED` -> `DELIVERED`.

## 2. Data Model (DynamoDB)

### Table: `BlanketRunTable`
**Partition Key**: `id` (String)

### Global Secondary Index (GSI)
**Index Name**: `StatusCreatedAtIndex`
- **Partition Key**: `status` (String)
- **Sort Key**: `createdAt` (String)

| Attribute | Type | Description |
|---|---|---|
| `id` | String | Unique identifier (UUID) |
| `shelterName` | String | Name of the shelter |
| `area` | String | Delivery area/neighborhood |
| `description` | String | Details of the need |
| `status` | String | `OPEN` \| `CLAIMED` \| `DELIVERED` |
| `claimedBy` | String | Name of the volunteer (if status is `CLAIMED`) |
| `createdAt` | String | ISO 8601 timestamp |

## 3. API Contracts (REST API via API Gateway)

| Method | Endpoint | Description | Request Body | Success Response | Errors |
|---|---|---|---|---|---|
| `POST` | `/bundles` | Create a new bundle | `{ shelterName, area, description }` | `201 Created` + Bundle Object | `400` (Invalid Input) |
| `GET` | `/bundles` | List bundles by status | Query Param: `status` | `200 OK` + `Array<Bundle>` | `400` (Invalid Status) |
| `POST` | `/bundles/{id}/claim` | Claim an open bundle | `{ volunteerName }` | `200 OK` + Updated Bundle | `400` (Invalid Input), `409` (Conflict/Already Claimed) |
| `POST` | `/bundles/{id}/deliver` | Mark bundle as delivered | `{ volunteerName }` | `200 OK` + Updated Bundle | `400` (Invalid Input), `409` (Not claimed by you/Already delivered) |
| `POST` | `/bundles/{id}/release` | Release a claimed bundle back to open | `{ volunteerName }` | `200 OK` + Updated Bundle (status `OPEN`, `claimedBy` removed) | `400` (Invalid Input), `409` (Not claimed by you/Not claimed) |

**Key Logic**:
- **Atomic Claim**: `ConditionExpression: "id = :id AND #status = :open"`
- **Secure Delivery**: `ConditionExpression: "id = :id AND #status = :claimed AND claimedBy = :volunteer"`
- **Claimer-only Release**: `ConditionExpression: "id = :id AND #status = :claimed AND claimedBy = :volunteer"`, `UpdateExpression: "SET #status = :open REMOVE claimedBy"`
- **CORS**: Configured on API Gateway to allow requests from the Amplify-hosted frontend domain.

## 4. AWS Services (Free Tier Optimized)

- **Frontend Hosting**: **Amazon S3 static website hosting** (public read, static export from `frontend/out`).
- **Compute**: **AWS Lambda** (API handlers).
- **API**: **Amazon API Gateway** (HTTP API) with CORS enabled.
- **Database**: **Amazon DynamoDB** (On-demand capacity).
- **Infrastructure as Code**: **AWS SAM** (backend + S3 frontend hosting resources).

## 5. Folder Structure

```text
blanket-run/
├── .gitignore
├── ARCHITECTURE.md
├── AGENTS.md
├── progress.md
├── backend/             # SAM / Lambda source code
│   ├── functions/       # Lambda handler functions
│   │   ├── createBundle/
│   │   ├── listBundles/
│   │   ├── claimBundle/
│   │   ├── deliverBundle/
│   │   └── releaseBundle/
│   └── template.yaml    # SAM template
└── frontend/            # Next.js App Router
    ├── app/             # App Router directories
    ├── components/
    ├── services/        # API client logic
    └── public/
```

## 6. Implementation Task List

### Phase 1: Backend Foundation
1. [ ] **Task 1**: Define DynamoDB table and GSI in `template.yaml`. (Test: `aws dynamodb describe-table`)
2. [ ] **Task 2**: Implement `createBundle` Lambda and API endpoint. (Test: `curl -X POST ...`)
3. [ ] **Task 3**: Implement `listBundles` Lambda (supporting `status` filter via GSI). (Test: `curl -X GET ...`)
4. [ ] **Task 4**: Implement `claimBundle` Lambda with atomic conditional update. (Test: Two concurrent requests, one must fail with `409`)
5. [ ] **Task 5**: Implement `deliverBundle` Lambda with ownership verification. (Test: Wrong volunteer gets `409`)
6. [ ] **Task 6**: Seed demo data into DynamoDB. (Test: `listBundles` returns seeded items)

### Phase 2: Frontend & Deployment
7. [ ] **Task 7**: Scaffold Next.js App Router and deploy to AWS Amplify Hosting. (Test: Access site via Amplify URL)
8. [ ] **Task 8**: Implement `BundleList` and `BundleForm` in UI. (Test: UI can create and view bundles)
9. [ ] **Task 9**: Implement `Claim` and `Deliver` interactions in UI. (Test: Full end-to-end flow in browser)
