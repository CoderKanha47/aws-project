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
