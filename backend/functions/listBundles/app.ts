import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.TABLE_NAME ?? "BlanketRunTable";
const INDEX_NAME = "StatusCreatedAtIndex";
const VALID_STATUSES = ["OPEN", "CLAIMED", "DELIVERED"] as const;

interface ApiEvent {
  queryStringParameters?: Record<string, string | undefined> | null;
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
  const status =
    event.queryStringParameters?.status?.trim().toUpperCase() || "OPEN";

  if (!(VALID_STATUSES as readonly string[]).includes(status)) {
    return response(400, {
      error: `Invalid input: 'status' must be one of ${VALID_STATUSES.join(", ")}`,
    });
  }

  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: INDEX_NAME,
      KeyConditionExpression: "#status = :status",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":status": status },
      ScanIndexForward: true,
    }),
  );

  return response(200, result.Items ?? []);
}
