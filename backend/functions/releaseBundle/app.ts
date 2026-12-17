import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.TABLE_NAME ?? "BlanketRunTable";

interface ApiEvent {
  pathParameters?: Record<string, string | undefined> | null;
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
  const id = event.pathParameters?.id?.trim();
  if (!id) {
    return response(400, { error: "Invalid input: 'id' path parameter is required" });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(event.body ?? "");
  } catch {
    return response(400, { error: "Invalid input: body must be valid JSON" });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return response(400, { error: "Invalid input: body must be a JSON object" });
  }

  const volunteerName = (parsed as Record<string, unknown>).volunteerName;
  if (typeof volunteerName !== "string" || volunteerName.trim() === "") {
    return response(400, {
      error: "Invalid input: 'volunteerName' is required and must be a non-empty string",
    });
  }

  try {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { id },
        UpdateExpression: "SET #status = :open REMOVE claimedBy",
        ConditionExpression: "id = :id AND #status = :claimed AND claimedBy = :volunteer",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":id": id,
          ":claimed": "CLAIMED",
          ":open": "OPEN",
          ":volunteer": volunteerName.trim(),
        },
        ReturnValues: "ALL_NEW",
      }),
    );

    return response(200, result.Attributes);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "ConditionalCheckFailedException" ||
        (error as { __type?: string }).__type === "ConditionalCheckFailedException")
    ) {
      return response(409, {
        error: "Conflict: only the volunteer who claimed this bundle can release it (or it is no longer claimed)",
      });
    }
    throw error;
  }
}
