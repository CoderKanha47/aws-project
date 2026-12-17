# Logbook

## Current state (the only section that may be rewritten)
- Objective: Help winter donation volunteers deliver blanket bundles to shelters, with no bundle claimed twice.
- Must-have feature: shelter posts a need, volunteer sees open bundles, claims one (atomic), marks it delivered.
- Cut list: passwords/login (name entry only), maps, chat, notifications, payments.
- Stack: Next.js + TypeScript on Amplify, API Gateway, Lambda, DynamoDB, SAM. Region ap-south-1.
- Current role: Builder

## Decisions (Master Architect)
- 17 Dec: Project is Blanket Run. A claim uses a DynamoDB conditional write so only one volunteer can win.

## Entries (append only, newest at the bottom)

### [Thu Dec 17 2026 10:00] [Foundation / Gemini] Step: Write ARCHITECTURE.md
- Objective: Define data model, API contracts, AWS services, folder structure, and task list.
- Done: Created ARCHITECTURE.md with detailed technical design.
- Result: PASS
- Proof / error: File ARCHITECTURE.md created.
- Files changed: ARCHITECTURE.md
- Next: Builder to scaffold the project.

### [Thu Dec 17 2026 11:30] [Foundation / Gemini] Step: Revise ARCHITECTURE.md
- Objective: Refine data model, API, structure, and task list per requirements.
- Done: Updated ARCHITECTURE.md with simplified entity model, GSI, refined API logic, and updated task sequence.
- Result: PASS
- Proof / error: File ARCHITECTURE.md updated.
- Files changed: ARCHITECTURE.md
- Next: Builder to scaffold the project.

### [Thu Dec 17 2026 12:15] [Builder / MiMo] Step: Task 1 - DynamoDB table and GSI
- Objective: Define the BlanketRunTable and StatusCreatedAtIndex GSI in backend/template.yaml and create them in AWS.
- Done: Wrote backend/template.yaml (PAY_PER_REQUEST, partition key id, GSI on status+createdAt, outputs), deployed CloudFormation stack `blanket-run` in ap-south-1, verified with describe-table.
- Result: PASS
- Proof / error: `aws cloudformation deploy --template-file backend\template.yaml --stack-name blanket-run --region ap-south-1` -> "Successfully created/updated stack - blanket-run". `aws dynamodb describe-table --table-name BlanketRunTable` -> TableStatus ACTIVE, GSI StatusCreatedAtIndex keys [status HASH, createdAt RANGE].
- Files changed: backend/template.yaml
- Next: Task 2 - createBundle Lambda and POST /bundles endpoint.

### [Thu Dec 17 2026 09:52] [Builder / MiMo] Step: Task 2 - createBundle Lambda and POST /bundles
- Objective: Implement the createBundle Lambda and POST /bundles HTTP API endpoint, deploy with sam build + sam deploy to stack `blanket-run` (ap-south-1), and verify 201 (valid) / 400 (invalid).
- Done: Added backend/functions/createBundle/app.py (JSON validation, uuid id, status OPEN, UTC createdAt, put_item), added BlanketRunApi (HTTP API with CORS) and CreateBundleFunction (python3.12, DynamoDBCrudPolicy) to backend/template.yaml, added ApiUrl output. Ran `sam build` then `sam deploy`. API URL: https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com
- Result: PASS
- Proof / error: `sam build` -> "Build Succeeded". `sam deploy --stack-name blanket-run --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset` -> "Successfully created/updated stack - blanket-run". Valid POST /bundles {"shelterName":"Sunrise Shelter","area":"Downtown","description":"5 blankets needed"} -> HTTP 201 + bundle id dd3a1838-2d90-445f-bc88-67e1e439ea1b, status OPEN. Invalid POST /bundles {"shelterName":"","area":"Downtown"} -> HTTP 400 {"error": "Invalid input: 'shelterName' is required and must be a non-empty string"}. `aws dynamodb scan` confirms the OPEN item persisted. (First inline curl attempt returned a spurious 400 because PowerShell mangled the JSON quotes; retested with -d @file.)
- Files changed: backend/functions/createBundle/app.py, backend/template.yaml
- Next: Task 3 - listBundles Lambda with status filter via GSI.

### [Thu Dec 17 2026 10:44] [Builder / MiMo] Step: Task 2b - Rewrite createBundle in TypeScript (Node.js + SAM esbuild)
- Objective: Convert the createBundle Lambda from Python to TypeScript built with SAM esbuild, redeploy to stack `blanket-run` (ap-south-1), rerun the 201/400 tests, and delete the Python file. All backend code is TypeScript from now on.
- Done: Installed esbuild 0.28.2 globally (`npm install -g esbuild`). Wrote backend/functions/createBundle/app.ts (same validation rules, uuid via node:crypto, DynamoDB DocumentClient, put -> 201) plus package.json (@aws-sdk/client-dynamodb, @aws-sdk/lib-dynamodb). Deleted app.py. Set Runtime nodejs20.x and Metadata BuildMethod esbuild (EntryPoints app.ts, Minify, Target node20) in backend/template.yaml.
- Result: PASS
- Proof / error: First `sam build` failed with "property Metadata not defined for resource of type AWS::Serverless::Function" (Metadata had been placed inside Properties); moved it to be a sibling of Properties and it built (single fix, not a retry loop). Then `sam build` -> "Build Succeeded" (NodejsNpmEsbuildBuilder: NpmInstall + EsbuildBundle). `sam deploy --stack-name blanket-run --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset` -> "Successfully created/updated stack - blanket-run". Valid POST /bundles -> HTTP 201, id 028798ba-395d-4c18-b6c9-9a0c49f67409, status OPEN, createdAt 2026-12-17T05:14:12.751Z. Invalid POST /bundles {"shelterName":""} -> HTTP 400 with the field error. backend/functions/createBundle/ now contains only app.ts + package.json.
- Files changed: backend/functions/createBundle/app.ts, backend/functions/createBundle/package.json, backend/functions/createBundle/app.py (deleted), backend/template.yaml
- Next: Task 3 - listBundles TypeScript Lambda, GET /bundles?status= via StatusCreatedAtIndex GSI.

### [Thu Dec 17 2026 10:47] [Builder / MiMo] Step: Task 3 - listBundles TypeScript Lambda, GET /bundles?status= via GSI
- Objective: Implement listBundles in TypeScript (Node.js, SAM esbuild) reading from the StatusCreatedAtIndex GSI, deploy to stack `blanket-run`, and test the status filter.
- Done: Wrote backend/functions/listBundles/app.ts (QueryCommand on StatusCreatedAtIndex with #status = :status, ScanIndexForward true, default status OPEN, 400 on unknown status) + package.json. Added ListBundlesFunction (nodejs20.x, esbuild metadata, GET /bundles route, DynamoDBCrudPolicy) to backend/template.yaml. Ran `sam build` + `sam deploy`.
- Result: PASS
- Proof / error: `sam build` -> "Build Succeeded" for both functions. `sam deploy ...` -> "Successfully created/updated stack - blanket-run" (ListBundlesFunction + permission created). `GET /bundles?status=OPEN` -> HTTP 200 with 2 items: dd3a1838-2d90-445f-bc88-67e1e439ea1b (from Task 2) and 028798ba-395d-4c18-b6c9-9a0c49f67409 (from Task 2b), both status OPEN, ordered by createdAt. `GET /bundles?status=DELIVERED` -> HTTP 200 []. `GET /bundles?status=BOGUS` -> HTTP 400 {"error": "Invalid input: 'status' must be one of OPEN, CLAIMED, DELIVERED"}.
- Files changed: backend/functions/listBundles/app.ts, backend/functions/listBundles/package.json, backend/template.yaml
- Next: Task 4 - claimBundle Lambda with atomic conditional update (two concurrent requests, one must 409).

### [Thu Dec 17 2026 10:59] [Builder / MiMo] Step: Task 7a - Minimal Next.js frontend in frontend/
- Objective: Create a minimal Next.js TypeScript App Router app in frontend/ with one page listing OPEN bundles from the deployed API via NEXT_PUBLIC_API_URL, and verify the production build passes.
- Done: Wrote frontend/package.json (next 16.5.2, react 19), tsconfig.json, next.config.ts, .gitignore, .env (NEXT_PUBLIC_API_URL=https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com — public URL, not a secret), app/layout.tsx, app/page.tsx (client component: fetch + loading/error/empty states, plain list, no styling), services/api.ts (fetchOpenBundles → GET {API_URL}/bundles?status=OPEN). Ran npm install + npm run build in frontend/.
- Result: PASS
- Proof / error: `npm install` -> added 28 packages, 0 vulnerabilities. `npm run build` -> "✓ Compiled successfully", TypeScript passed, "Generating static pages (3/3)", route "/" built (Next.js 16.5.2 Turbopack, Environments: .env). No errors.
- Files changed: frontend/package.json, frontend/tsconfig.json, frontend/next.config.ts, frontend/.gitignore, frontend/.env, frontend/app/layout.tsx, frontend/app/page.tsx, frontend/services/api.ts
- Next: Task 4 (backend claimBundle) per architecture order; frontend deployed after repo push (Amplify console steps delivered to Master Architect).

### [Thu Dec 17 2026 11:15] [Builder / MiMo] Step: Task 7b - Static export + root amplify.yml for Amplify Hosting
- Objective: Switch frontend to `output: 'export'`, rebuild and confirm frontend/out exists, add repo-root amplify.yml (appRoot frontend, baseDirectory out), ensure frontend/package-lock.json is not git-ignored.
- Done: Set `output: "export"` in frontend/next.config.ts, ran `npm run build` (static export succeeded), created amplify.yml at repo root with appRoot `frontend`, preBuild `npm ci`, build `npm run build`, artifacts.baseDirectory `out`. Verified lock file not ignored (only .gitignore in repo is frontend/.gitignore, which contains no lock-file pattern).
- Result: PASS
- Proof / error: `npm run build` -> "✓ Compiled successfully", routes `/` and `/_not-found` static; `Test-Path out` -> True (out contains index.html, 404.html, _next/). `git check-ignore -v frontend/package-lock.json` -> no output, exit 1 = not ignored; `Test-Path frontend\package-lock.json` -> True.
- Files changed: frontend/next.config.ts, amplify.yml (new)
- Next: Push repo, then Amplify console (New app → monorepo path `frontend` → env var NEXT_PUBLIC_API_URL → Save and deploy); backend Task 4 claimBundle.
