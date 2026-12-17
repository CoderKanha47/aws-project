# Logbook

## Current state (the only section that may be rewritten)
- Objective: Help winter donation volunteers deliver blanket bundles to shelters, with no bundle claimed twice.
- Must-have feature: shelter posts a need, volunteer sees open bundles, claims one (atomic), marks it delivered.
- Cut list: passwords/login (name entry only), maps, chat, notifications, payments.
- Stack: Next.js + TypeScript on Amplify, API Gateway, Lambda, DynamoDB, SAM. Region ap-south-1.
- Current role: Foundation (Gemini)
- Next step: write ARCHITECTURE.md

## Decisions (Master Architect)
- 17 Dec: Project is Blanket Run. A claim uses a DynamoDB conditional write so only one volunteer can win.

## Entries (append only, newest at the bottom)
