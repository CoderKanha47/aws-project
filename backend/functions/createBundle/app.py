import datetime
import json
import os
import uuid

import boto3

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(os.environ["TABLE_NAME"])

REQUIRED_FIELDS = ("shelterName", "area", "description")


def _response(status_code, payload):
    return {
        "statusCode": status_code,
        "headers": {
            "content-type": "application/json",
            "access-control-allow-origin": "*",
        },
        "body": json.dumps(payload),
    }


def handler(event, context):
    try:
        body = json.loads(event.get("body") or "")
    except (json.JSONDecodeError, TypeError):
        return _response(400, {"error": "Invalid input: body must be valid JSON"})

    if not isinstance(body, dict):
        return _response(400, {"error": "Invalid input: body must be a JSON object"})

    for field in REQUIRED_FIELDS:
        value = body.get(field)
        if not isinstance(value, str) or not value.strip():
            return _response(
                400,
                {"error": f"Invalid input: '{field}' is required and must be a non-empty string"},
            )

    item = {
        "id": str(uuid.uuid4()),
        "shelterName": body["shelterName"].strip(),
        "area": body["area"].strip(),
        "description": body["description"].strip(),
        "status": "OPEN",
        "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }

    table.put_item(Item=item)

    return _response(201, item)
