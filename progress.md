# Logbook

## Current state (the only section that may be rewritten)
- Objective: Help winter donation volunteers deliver blanket bundles to shelters, with no bundle claimed twice.
- Must-have feature: shelter posts a need, volunteer sees open bundles, claims one (atomic), marks it delivered.
- Cut list: passwords/login (name entry only), maps, chat, notifications, payments.
- Stack: Next.js + TypeScript (static export) hosted on S3 static website, API Gateway, Lambda, DynamoDB, SAM. Region ap-south-1.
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

### [Thu Dec 17 2026 11:38] [Builder / MiMo] Step: Task 7c - Host frontend/out on S3 + CloudFront OAC (BLOCKED by AWS account gate)
- Objective: Add private S3 bucket + CloudFront with Origin Access Control to stack blanket-run (ap-south-1), rebuild frontend with NEXT_PUBLIC_API_URL set, sync out/ to the bucket, invalidate CloudFront, test the URL, update only the ARCHITECTURE.md hosting line, remove amplify.yml.
- Done: Added FrontendBucket (private, SSE-S3, BucketOwnerEnforced, full public-access block), FrontendOAC (sigv4/always), FrontendDistribution (index.html root, http2and3, PriceClass_100, managed CachingOptimized cache policy, 403/404 -> /404.html), FrontendBucketPolicy (s3:GetObject for cloudfront.amazonaws.com conditioned on the distribution ARN), plus FrontendBucketName/CloudFrontDistributionId/SiteUrl outputs in backend/template.yaml. Rebuilt frontend with $env:NEXT_PUBLIC_API_URL set (sam build succeeded). Attempted sam deploy.
- Result: BLOCKED
- Proof / error: Frontend build: `npm run build` -> "✓ Compiled successfully"; URL confirmed inlined: Select-String 'cxeaeieyd5' matched frontend\out\_next\static\chunks\2_xxlq-wdbsk2.js. `sam build` -> "Build Succeeded". `sam deploy` -> FrontendBucket + FrontendOAC CREATE_COMPLETE, then FrontendDistribution CREATE_FAILED: "Access denied for operation 'AWS::CloudFront::Distribution: Your account must be verified before you can add new CloudFront resources. To verify your account, please contact AWS Support..." (CloudFront 403, account-level gate). Stack -> UPDATE_ROLLBACK_COMPLETE (bucket/OAC rolled back; stack is back to its pre-change state, verified via describe-stacks). Not retried: error is a deterministic account-verification requirement, not transient.
- Files changed: backend/template.yaml (Frontend* resources + outputs added; NOT rolled back in the file), frontend/out (rebuilt with API URL inlined). NOT done: ARCHITECTURE.md untouched (would describe hosting that does not exist), amplify.yml kept (see Next).
- Next: BLOCKED - Master Architect must choose: (a) request AWS account verification for CloudFront via AWS Support, then re-run sam deploy (template is ready); (b) fall back to a plain S3 static-website endpoint (no CloudFront); or (c) other hosting. WARNING: until resolved, any `sam deploy` of this template will fail at FrontendDistribution - temporarily remove the four Frontend* resources to deploy backend-only changes (e.g. Task 4).

### [Thu Dec 17 2026 11:53] [Builder / MiMo] Step: Task 7d - S3 static website hosting (fallback chosen by Master Architect)
- Objective: Remove CloudFront distribution + OAC from backend/template.yaml, configure the frontend bucket for static website hosting with public read (s3:GetObject only), deploy, sync frontend/out, test the website URL in ap-south-1, delete amplify.yml, update the hosting and stack lines in ARCHITECTURE.md and progress.md Current state, then log and stop.
- Done: Rewrote FrontendBucket (WebsiteConfiguration index.html/404.html, BlockPublicPolicy/RestrictPublicBuckets false so the public policy is allowed, ACLs still blocked), replaced the CloudFront bucket policy with a public `Principal: '*'` / `s3:GetObject` policy, deleted FrontendOAC + FrontendDistribution resources and the CloudFrontDistributionId output, SiteUrl now `!GetAtt FrontendBucket.WebsiteURL`. Ran sam build + sam deploy, `aws s3 sync frontend/out s3://... --delete`, tested the website URL, deleted amplify.yml, updated ARCHITECTURE.md hosting line (S3 static website) and IaC line (SAM: backend + S3 hosting), and progress.md Current state stack line.
- Result: PASS
- Proof / error: `sam deploy` -> "Successfully created/updated stack - blanket-run in ap-south-1"; outputs: FrontendBucketName=blanket-run-frontendbucket-dkvuezpy5ihm, SiteUrl=http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com. `aws s3 sync` -> 17 files uploaded (index.html, 404.html, _next/**). Test: root URL -> HTTP 200, body contains "Open bundles"; /no-such-page -> HTTP 404 (ErrorDocument working). Public read NOT blocked. `Test-Path amplify.yml` after delete -> False.
- Files changed: backend/template.yaml, amplify.yml (deleted), ARCHITECTURE.md (hosting + IaC lines only), progress.md (Current state + this entry)
- Next: Task 4 - claimBundle Lambda with atomic conditional update (two concurrent requests, one must 409).

### [Thu Dec 17 2026 12:26] [Builder / MiMo] Step: Task 4+5 - claimBundle + deliverBundle TypeScript Lambdas implemented and deployed
- Objective: Implement claimBundle and deliverBundle in TypeScript with DynamoDB conditional writes, wire both into backend/template.yaml, and deploy to stack blanket-run (ap-south-1).
- Done: Wrote backend/functions/claimBundle/app.ts (UpdateCommand: UpdateExpression "SET #status = :claimed, claimedBy = :volunteer", ConditionExpression "id = :id AND #status = :open", ReturnValues ALL_NEW, 409 on ConditionalCheckFailedException, 400 on missing id/volunteerName) and backend/functions/deliverBundle/app.ts (ConditionExpression "id = :id AND #status = :claimed AND claimedBy = :volunteer", UpdateExpression "SET #status = :delivered", 409 on ConditionalCheckFailedException), plus package.json for each. Added ClaimBundleFunction (POST /bundles/{id}/claim) and DeliverBundleFunction (POST /bundles/{id}/deliver) to backend/template.yaml (nodejs20.x, esbuild metadata, DynamoDBCrudPolicy). Ran sam build + sam deploy.
- Result: PASS
- Proof / error: `sam build` -> "Build Succeeded" for all 4 functions. `sam deploy --stack-name blanket-run --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset` -> changeset added ClaimBundleFunction, DeliverBundleFunction (+ IAM roles and HttpApi permissions), modified BlanketRunApi; "Successfully created/updated stack - blanket-run in ap-south-1" (CloudFormation UPDATE_COMPLETE at 2026-12-17 12:25:47). ApiUrl https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com.
- Files changed: backend/functions/claimBundle/app.ts, backend/functions/claimBundle/package.json, backend/functions/deliverBundle/app.ts, backend/functions/deliverBundle/package.json, backend/template.yaml
- Next: Tests - concurrent claim race (one 200, one 409), wrong-volunteer deliver 409, claimer deliver 200.

### [Thu Dec 17 2026 12:28] [Builder / MiMo] Step: Task 4+5 tests - claim race, ownership delivery
- Objective: Prove on the deployed API that two truly concurrent claims yield one 200 and one 409, a wrong volunteer cannot deliver (409), and the claimer can (200).
- Done: Created a fresh OPEN bundle via POST /bundles (id aeab9e07-6b7d-43bb-9dd1-bb3c313ef44c). Ran a Node script firing two claim POSTs with Promise.all (same bundle, volunteers "Asha" and "Vikram") so both requests were in flight simultaneously. Then POSTed /deliver twice on the claimed bundle: first "Vikram" (wrong), then "Asha" (claimer).
- Result: PASS
- Proof / error: Create -> HTTP 201, status OPEN. Concurrent claim race (`node race.mjs aeab9e07-...`) -> "codes: 200,409" / "RACE TEST PASS": Asha 200 -> status CLAIMED, claimedBy "Asha"; Vikram 409 -> {"error":"Conflict: bundle is not open (already claimed, delivered, or not found)"}. Deliver wrong volunteer -> HTTP 409 {"error":"Conflict: only the volunteer who claimed this bundle can mark it delivered"}; deliver by claimer -> HTTP 200 with status DELIVERED, claimedBy "Asha" -> "DELIVER TEST PASS". (All commands run against https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com.)
- Files changed: none (tests only; test scripts in %TEMP%\opencode\brtest, outside repo)
- Next: Task 6 seed demo data / Task 9 UI claim+deliver interactions, per Master Architect.

### [Thu Dec 17 2026 12:44] [Builder / MiMo] Step: Task 8+9 - Full UI (form, tabs, claim/deliver, 409 handling) deployed to S3
- Objective: Build the complete frontend UI in frontend/ - post-a-need form, Open/Claimed/Delivered tabs, claim button with volunteer name, deliver button for claimed bundles, friendly 409 message + list refresh, mobile-first winter look in plain CSS (no new libraries) - then build, sync to the S3 website bucket, and test the full flow on the live URL.
- Done: Rewrote frontend/services/api.ts (Bundle type with claimedBy, ApiError carrying HTTP status, error body surfaced as message, fetchBundles/createBundle/claimBundle/deliverBundle). Added frontend/app/globals.css (ice-blue winter palette, cards, badges, mobile-first with one min-width:560px breakpoint, 44px touch targets, no libraries) imported from app/layout.tsx. Rewrote frontend/app/page.tsx: volunteer-name field persisted to localStorage, client-validated post form, three status tabs loading the active tab, Claim on OPEN cards and Mark delivered on CLAIMED cards, success/error notice banner, on ApiError 409 shows a friendly "someone else claimed it" / "only the claimer can deliver" message and re-fetches the active tab (also re-fetches after every success). Ran npm run build, synced frontend/out to s3://blanket-run-frontendbucket-dkvuezpy5ihm --delete, then tested live.
- Result: PASS
- Proof / error: `npm run build` -> "✓ Compiled successfully", TypeScript passed, "/" static (Next.js 16.5.2). `aws s3 sync frontend/out s3://blanket-run-frontendbucket-dkvuezpy5ihm --delete` -> 23 files uploaded, old build id 0SQPZurkS-* deleted, new D3ricZKHtg4SOY13HOgvO deployed. Live site http://blanket-run-frontendbucket-dkvuezpy5ihm.s3-website.ap-south-1.amazonaws.com -> HTTP 200, HTML contains "Blanket Run", "Post a need", "Shelter name", "Delivery area", "Loading bundles"; served chunk 3kpkj46k5c4sx.js contains "Claim bundle", "Mark delivered", the friendly 409 message text and the API URL; CSS chunk 1qhmlxcrop8jv.css contains badge-open. Full flow script (%TEMP%\opencode\brtest\live-flow.mjs, same endpoints/bodies the page uses) -> 10/10 PASS: create 201; OPEN/CLAIMED/DELIVERED lists 200; claim 200 CLAIMED by Asha; second claim 409; wrong-volunteer deliver 409; refresh-after-409 shows bundle gone from OPEN; claimer deliver 200 DELIVERED; bundle present in DELIVERED tab.
- Files changed: frontend/services/api.ts, frontend/app/page.tsx, frontend/app/layout.tsx, frontend/app/globals.css (new), frontend/out (rebuilt + synced)
- Next: Task 6 seed demo data if Master Architect wants a richer demo; Docs can start README/writeup against this UI.

### [Thu Dec 17 2026 18:47] [Builder / MiMo] Step: Release endpoint + fixed toast + intro header, deployed
- Objective: Add POST /bundles/{id}/release (CLAIMED -> OPEN only when claimedBy matches, conditional write removing claimedBy, else 409) with a "Can't deliver" button on claimed cards; show success/error as a fixed toast visible from any scroll position; add a short header explaining the audience and the 3 steps (post, claim, deliver); test release with right and wrong volunteer, deploy backend, sync frontend to S3, update ARCHITECTURE.md's API table, log with real system time.
- Done: Created backend/functions/releaseBundle/app.ts (UpdateCommand: UpdateExpression "SET #status = :open REMOVE claimedBy", ConditionExpression "id = :id AND #status = :claimed AND claimedBy = :volunteer", ReturnValues ALL_NEW, 409 on ConditionalCheckFailedException, 400 on missing id/volunteerName) + package.json; added ReleaseBundleFunction (POST /bundles/{id}/release, nodejs20.x, esbuild, DynamoDBCrudPolicy) to backend/template.yaml; sam build + sam deploy. Frontend: added releaseBundle() to services/api.ts; page.tsx gained handleRelease, a "Can't deliver" button beside "Mark delivered" on CLAIMED cards, a fixed toast (replaces the inline notice, auto-dismiss 6s + dismiss button), and a header intro ("For shelters and winter donation volunteers...") with a 3-step post/claim/deliver list; globals.css gained .toast (position:fixed, top:12px, z-index:1000), .btn-release, .button-row, .intro/.steps styles. Tested release on the deployed API, built frontend, synced to S3, verified live, updated ARCHITECTURE.md (API table row + release Key Logic bullet + releaseBundle folder line).
- Result: PASS
- Proof / error: Release tests (%TEMP%\opencode\brtest\release-test.mjs) -> 9/9 PASS: create 201; claim 200 CLAIMED by Asha; wrong volunteer (Vikram) release -> 409 and bundle still CLAIMED; right volunteer (Asha) release -> 200 status OPEN with claimedBy removed; release on OPEN -> 409; missing volunteerName -> 400; bundle back in OPEN list without claimedBy. `sam build` -> "Build Succeeded" (5 functions); `sam deploy` -> "Successfully created/updated stack - blanket-run in ap-south-1" (ReleaseBundleFunction CREATE_COMPLETE at 2026-12-17 18:15:52). BUILD HURDLE (1 attempt, not a retry loop): sam build hung/failed at deliverBundle NpmInstall with "npm error Invalid Version:" - root cause was a package-lock.json left corrupt by an earlier interrupted npm run (19 empty `"node_modules/.../@smithy/core": {}` entries); fixed by deleting deliverBundle/node_modules + package-lock.json and re-running npm install (clean lock, 0 empty entries), after which build+deploy succeeded; the other four function dirs already had clean locks. `npm run build` (frontend) -> "✓ Compiled successfully", TypeScript passed, "/" static. `aws s3 sync frontend/out s3://blanket-run-frontendbucket-dkvuezpy5ihm --delete` -> 24 files, old build D3ricZKHtg4SOY13HOgvO removed, new hcSsB8Rs3QAKPgfdO9fFp deployed. Live site -> HTTP 200, HTML contains "For shelters and winter donation volunteers", "1. Post", "2. Claim", "3. Deliver"; chunk 1egw9-8aicr_u.js contains "Can't deliver", "/release" and "Claim released"; CSS chunk 3wyoze6wa66ta.css contains .toast{...position:fixed...z-index:1000} and .btn-release.
- Files changed: backend/functions/releaseBundle/app.ts (new), backend/functions/releaseBundle/package.json (new), backend/functions/deliverBundle/package-lock.json (regenerated clean), backend/template.yaml, backend/.gitignore (new: ignores .aws-sam/ and functions/*/node_modules/ so a future git add -A cannot commit build output), frontend/services/api.ts, frontend/app/page.tsx, frontend/app/globals.css, frontend/out (rebuilt + synced), ARCHITECTURE.md, progress.md
- Next: Stopped per Master Architect instruction. Docs can document release/"Can't deliver" in README; Task 6 seed demo data still open.

### [Thu Dec 17 2026 20:00] [Builder / MiMo] Step: Task 6 - scripts/seed.mjs demo data (3 OPEN / 2 CLAIMED / 1 DELIVERED)
- Objective: Add scripts/seed.mjs that first deletes the existing test items in BlanketRunTable only, then creates 6 realistic-but-fictional winter shelter needs (blankets and jackets) through the deployed API, leaving 3 OPEN, 2 CLAIMED, 1 DELIVERED; run it, verify the counts in each tab, log with real system time.
- Done: Created scripts/seed.mjs (ESM, no new dependencies: AWS CLI via execFileSync for DynamoDB, global fetch for the API). It scans BlanketRunTable (projection id, paginated) and batch-write-item deletes every item in that table only, then POSTs 6 needs to /bundles, claims 3 via /bundles/{id}/claim (Asha, Vikram, Priya) and delivers 1 via /bundles/{id}/deliver, then GETs each status and asserts 3/2/1 (non-zero exit on mismatch). API URL resolved from frontend/.env NEXT_PUBLIC_API_URL with fallback to the deployed URL; region ap-south-1; table name BlanketRunTable. Ran it against the live stack, then verified counts with fresh independent calls to the same endpoints the UI tabs use.
- Result: PASS
- Proof / error: Pre-run `aws dynamodb scan --select COUNT` -> Count 6 (old test items). `node scripts/seed.mjs` -> "Deleted 6 existing item(s) from BlanketRunTable", created 6 bundles (84743aa0 Sunrise Shelter, 89f6d87f Harbor Light Mission, be5218b1 St. Brigid's Parish Hall, 849d6fde Northgate Warming Center, 8b1d2417 Riverbend Family Shelter, 659259aa Maple Court Shelter), claimed 3 (Asha, Vikram, Priya), delivered 1 (Priya), tab counts OPEN 3 PASS / CLAIMED 2 PASS / DELIVERED 1 PASS -> "SEED PASS: 3 OPEN, 2 CLAIMED, 1 DELIVERED". Independent re-check: GET /bundles?status=OPEN -> 200 count 3; ?status=CLAIMED -> 200 count 2 (Northgate by Asha, Riverbend by Vikram); ?status=DELIVERED -> 200 count 1 (Maple Court by Priya); table total now 6; live site HTTP 200. Fictional names only, no real people or shelters.
- Files changed: scripts/seed.mjs (new), progress.md
- Next: Stopped per Master Architect instruction. Demo data is in the table for the video; re-run `node scripts/seed.mjs` any time to reset to a clean 3/2/1 state.

### [Thu Dec 17 2026 20:45] [Docs / Nemotron] Step: Write README.md, WRITEUP.md, DEMO_SCRIPT.md
- Objective: Produce the three required submission docs (README, writeup, demo script) documenting only PASS features, with live URLs, architecture, double-claim prevention, setup, limitations, and AI tools used (Gemini, MiMo, Nemotron, Claude). State no real authentication.
- Done: Created README.md (problem, audience, live URLs, architecture diagram, AWS services, double-claim explanation, setup, limitations, AI tools), WRITEUP.md (project summary, AWS services, AI tools table, key achievement, demo flow, what was cut), DEMO_SCRIPT.md (2:30–2:45 script with timestamps, two-device claim race, AWS visibility in network tab, what not to show).
- Result: PASS
- Proof / error: Files created at repo root: README.md, WRITEUP.md, DEMO_SCRIPT.md. All content sourced from progress.md PASS entries and ARCHITECTURE.md.
- Files changed: README.md, WRITEUP.md, DEMO_SCRIPT.md, progress.md
- Next: Stopped per Master Architect instruction. Submission package ready (public repo push, YouTube demo recording per DEMO_SCRIPT.md, these three docs).
