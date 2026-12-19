// Tests concurrent claims on a single bundle to ensure only one succeeds.
// Usage: node scripts/race.mjs

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REGION = "ap-south-1";
const TABLE = "BlanketRunTable";

function resolveApiUrl() {
  if (process.env.SEED_API_URL) return process.env.SEED_API_URL;
  try {
    const envFile = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "..", "frontend", ".env"),
      "utf8",
    );
    const match = envFile.match(/^NEXT_PUBLIC_API_URL=(.+)$/m);
    if (match) return match[1].trim();
  } catch {
    // fall through to default
  }
  return "https://cxeaeieyd5.execute-api.ap-south-1.amazonaws.com";
}

const API_URL = resolveApiUrl();

async function api(path, method, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  return { status: res.status, payload };
}

function deleteBundle(id) {
  const args = [
    "dynamodb", "batch-write-item",
    "--request-items", JSON.stringify({
      [TABLE]: [{ DeleteRequest: { Key: { id: { S: id } } } }]
    }),
    "--region", REGION
  ];
  execFileSync("aws", args, { encoding: "utf8" });
}

async function main() {
  console.log(`API: ${API_URL}`);

  // 1. Create a bundle via the API
  console.log("Creating test bundle...");
  const createRes = await api("/bundles", "POST", {
    shelterName: "Race Test Shelter",
    area: "Race Track",
    description: "Testing concurrency",
    lat: 10.0,
    lon: 20.0,
  });

  if (createRes.status !== 201 && createRes.status !== 200) {
    console.error(`Failed to create bundle: ${createRes.status} ${JSON.stringify(createRes.payload)}`);
    process.exit(1);
  }

  const bundleId = createRes.payload.id;
  console.log(`Created bundle: ${bundleId}`);

  // 2. Fire two concurrent claims with Promise.all
  console.log("Firing two concurrent claims...");
  const results = await Promise.all([
    api(`/bundles/${bundleId}/claim`, "POST", { volunteerName: "Volunteer A" }),
    api(`/bundles/${bundleId}/claim`, "POST", { volunteerName: "Volunteer B" }),
  ]);

  // 3. Print the status codes
  const statuses = results.map(r => r.status).sort((a, b) => a - b);
  console.log(`Status codes: ${statuses.join(',')}`);

  // 4. Expect 200 and 409
  if (statuses[0] === 200 && statuses[1] === 409) {
    console.log("RACE TEST PASS");
  } else {
    console.error(`RACE TEST FAIL: expected [200, 409], got ${JSON.stringify(statuses)}`);
    // Even if it fails, we should attempt to delete the bundle if it was created
    // but the instruction says "expect 200 and 409, then delete the test bundle"
    // so I will continue to deletion.
  }

  // 5. Delete the test bundle
  console.log(`Deleting bundle: ${bundleId}`);
  try {
    deleteBundle(bundleId);
    console.log("Bundle deleted successfully.");
  } catch (err) {
    console.error(`Failed to delete bundle: ${err.message}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
