import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const lambda = new LambdaClient({});
const TABLE_NAME = process.env.TABLE_NAME ?? "BlanketRunTable";
const WEATHER_FUNCTION_NAME = process.env.WEATHER_FUNCTION_NAME ?? "blanket-run-UpdateWeatherFunction";

const REQUIRED_FIELDS = ["shelterName", "area", "description"] as const;
const OPTIONAL_FIELDS = ["lat", "lon"] as const;

interface ApiEvent {
  body?: string | null;
}

function response(statusCode: number, payload: unknown) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
    },
    body: JSON.stringify(payload),
  };
}

export async function handler(event: ApiEvent) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(event.body ?? "");
  } catch {
    return response(400, { error: "Invalid input: body must be valid JSON" });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return response(400, { error: "Invalid input: body must be a JSON object" });
  }

  const input = parsed as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const field of REQUIRED_FIELDS) {
    const value = input[field];
    if (typeof value !== "string" || value.trim() === "") {
      return response(400, {
        error: `Invalid input: '${field}' is required and must be a non-empty string`,
      });
    }
    fields[field] = value.trim();
  }

  const item: Record<string, unknown> = {
    id: randomUUID(),
    shelterName: fields.shelterName,
    area: fields.area,
    description: fields.description,
    status: "OPEN",
    createdAt: new Date().toISOString(),
  };

  for (const field of OPTIONAL_FIELDS) {
    const value = input[field];
    if (typeof value === "number" && Number.isFinite(value)) {
      item[field] = value;
    }
  }

  await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));

  if (typeof item.lat === "number" && typeof item.lon === "number") {
    try {
      await lambda.send(
        new InvokeCommand({
          FunctionName: WEATHER_FUNCTION_NAME,
          InvocationType: "Event",
          Payload: Buffer.from("{}"),
        }),
      );
    } catch (err) {
      console.error("async weather invoke failed (non-fatal, bundle already saved):", err);
    }
  }

  return response(201, item);
}
