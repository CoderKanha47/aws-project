import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.TABLE_NAME ?? "BlanketRunTable";

interface BundleItem {
  id: string;
  lat?: number;
  lon?: number;
}

interface ForecastLocation {
  utc_offset_seconds?: number;
  hourly?: {
    time?: string[];
    temperature_2m?: (number | null)[];
  };
}

const HOURS_OF_NIGHT = 12;
const BATCH_SIZE = 50;

async function scanAll(): Promise<BundleItem[]> {
  const items: BundleItem[] = [];
  let exclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb.send(
      new ScanCommand({
        TableName: TABLE_NAME,
        ProjectionExpression: "id, lat, lon",
        ExclusiveStartKey: exclusiveStartKey,
      }),
    );
    for (const item of page.Items ?? []) {
      items.push(item as BundleItem);
    }
    exclusiveStartKey = page.LastEvaluatedKey;
  } while (exclusiveStartKey);
  return items;
}

function localHourFloor(utcOffsetSeconds: number): string {
  const localNow = new Date(Date.now() + utcOffsetSeconds * 1000);
  return `${localNow.toISOString().slice(0, 13)}:00`;
}

function tonightMin(forecast: ForecastLocation): number | null {
  const times = forecast.hourly?.time;
  const temps = forecast.hourly?.temperature_2m;
  if (!times || !temps || times.length === 0) return null;

  const offset = forecast.utc_offset_seconds ?? 0;
  const floor = localHourFloor(offset);
  let start = times.findIndex((t) => t >= floor);
  if (start < 0) start = 0;
  const end = Math.min(start + HOURS_OF_NIGHT, temps.length);

  let min: number | null = null;
  for (let i = start; i < end; i++) {
    const t = temps[i];
    if (typeof t === "number" && (min === null || t < min)) min = t;
  }
  return min;
}

async function fetchForecasts(targets: BundleItem[]): Promise<Map<string, number>> {
  const updates = new Map<string, number>();
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const chunk = targets.slice(i, i + BATCH_SIZE);
    const lats = chunk.map((b) => b.lat).join(",");
    const lons = chunk.map((b) => b.lon).join(",");
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lats}&longitude=${lons}` +
      `&hourly=temperature_2m&timezone=auto&forecast_days=2`;

    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
    const body: unknown = await res.json();
    const forecasts: ForecastLocation[] = Array.isArray(body) ? body : [body];

    forecasts.forEach((forecast, idx) => {
      const bundle = chunk[idx];
      if (!bundle) return;
      const min = tonightMin(forecast);
      if (min !== null) updates.set(bundle.id, min);
    });
  }
  return updates;
}

export async function handler() {
  try {
    const items = await scanAll();
    const targets = items.filter(
      (b) => typeof b.lat === "number" && typeof b.lon === "number" && Number.isFinite(b.lat) && Number.isFinite(b.lon),
    );
    if (targets.length === 0) {
      console.log("updateWeather: no bundles with coordinates, nothing to do");
      return;
    }

    const updates = await fetchForecasts(targets);
    let saved = 0;
    for (const [id, minTempC] of updates) {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { id },
          UpdateExpression: "SET minTempC = :t",
          ExpressionAttributeValues: { ":t": minTempC },
        }),
      );
      saved += 1;
    }
    console.log(`updateWeather: ${saved}/${targets.length} bundle(s) updated with tonight's min temp`);
  } catch (err) {
    console.error("updateWeather failed (weather data is optional, core flows unaffected):", err);
  }
}