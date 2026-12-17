// Seeds Blanket Run demo data through the deployed API.
// 1. Deletes ALL existing items in BlanketRunTable (and only that table).
// 2. Creates 6 fictional winter shelter needs: 3 OPEN, 2 CLAIMED, 1 DELIVERED.
// Usage: node scripts/seed.mjs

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

function aws(args) {
  const out = execFileSync("aws", [...args, "--region", REGION, "--output", "json"], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return out.trim() === "" ? {} : JSON.parse(out);
}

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
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(payload)}`);
  }
  return payload;
}

async function deleteAllItems() {
  const keys = [];
  let exclusiveStartKey;
  do {
    const args = ["dynamodb", "scan", "--table-name", TABLE, "--projection-expression", "id"];
    if (exclusiveStartKey) args.push("--exclusive-start-key", JSON.stringify(exclusiveStartKey));
    const page = aws(args);
    for (const item of page.Items ?? []) keys.push(item.id);
    exclusiveStartKey = page.LastEvaluatedKey;
  } while (exclusiveStartKey);

  for (let i = 0; i < keys.length; i += 25) {
    const chunk = keys.slice(i, i + 25);
    let requestItems = {
      [TABLE]: chunk.map((id) => ({ DeleteRequest: { Key: { id } } })),
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = aws(["dynamodb", "batch-write-item", "--request-items", JSON.stringify(requestItems)]);
      requestItems = result.UnprocessedItems ?? {};
      if (Object.keys(requestItems).length === 0) break;
    }
    if (Object.keys(requestItems).length > 0) {
      throw new Error(`Could not delete items: ${JSON.stringify(requestItems)}`);
    }
  }
  return keys.length;
}

const NEEDS = [
  {
    shelterName: "Sunrise Shelter",
    area: "Downtown",
    description: "10 fleece blankets for the overnight dorm — beds are doubling up during this cold snap.",
  },
  {
    shelterName: "Harbor Light Mission",
    area: "Riverside",
    description: "8 children's jackets (ages 6-12) for the morning school run in freezing wind.",
  },
  {
    shelterName: "St. Brigid's Parish Hall",
    area: "Old Town",
    description: "12 thermal blankets for the overflow mats in the basement before the weekend freeze.",
  },
  {
    shelterName: "Northgate Warming Center",
    area: "Northgate",
    description: "6 heavyweight blankets for the night-shift cots by the entrance doors.",
    claimedBy: "Asha",
  },
  {
    shelterName: "Riverbend Family Shelter",
    area: "Mill District",
    description: "5 adult jackets (size L/XL) for guests heading out to job interviews this week.",
    claimedBy: "Vikram",
  },
  {
    shelterName: "Maple Court Shelter",
    area: "West End",
    description: "9 fleece blankets for the family rooms — two newborns arrived last night.",
    claimedBy: "Priya",
    deliver: true,
  },
];

async function listStatus(status) {
  return api(`/bundles?status=${status}`, "GET");
}

async function main() {
  console.log(`API: ${API_URL}`);

  const deleted = await deleteAllItems();
  console.log(`Deleted ${deleted} existing item(s) from ${TABLE}.`);

  const created = [];
  for (const need of NEEDS) {
    const bundle = await api("/bundles", "POST", {
      shelterName: need.shelterName,
      area: need.area,
      description: need.description,
    });
    created.push({ need, bundle });
    console.log(`Created ${bundle.id} OPEN  ${need.shelterName}`);
  }

  for (const { need, bundle } of created) {
    if (!need.claimedBy) continue;
    const claimed = await api(`/bundles/${bundle.id}/claim`, "POST", { volunteerName: need.claimedBy });
    console.log(`Claimed ${bundle.id} CLAIMED by ${claimed.claimedBy}`);
    if (need.deliver) {
      const delivered = await api(`/bundles/${bundle.id}/deliver`, "POST", { volunteerName: need.claimedBy });
      console.log(`Delivered ${bundle.id} DELIVERED by ${delivered.claimedBy}`);
    }
  }

  const counts = {
    OPEN: await listStatus("OPEN"),
    CLAIMED: await listStatus("CLAIMED"),
    DELIVERED: await listStatus("DELIVERED"),
  };
  const expected = { OPEN: 3, CLAIMED: 2, DELIVERED: 1 };

  console.log("\nTab counts:");
  let ok = true;
  for (const status of ["OPEN", "CLAIMED", "DELIVERED"]) {
    const actual = counts[status].length;
    const want = expected[status];
    const good = actual === want;
    ok = ok && good;
    console.log(`  ${status}: ${actual} (expected ${want}) ${good ? "PASS" : "FAIL"}`);
    for (const b of counts[status]) {
      console.log(`    - ${b.shelterName} | ${b.area}${b.claimedBy ? ` | by ${b.claimedBy}` : ""}`);
    }
  }

  if (!ok) {
    console.error("\nSEED FAILED: tab counts do not match expected 3/2/1");
    process.exit(1);
  }
  console.log("\nSEED PASS: 3 OPEN, 2 CLAIMED, 1 DELIVERED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
