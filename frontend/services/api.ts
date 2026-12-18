export type BundleStatus = "OPEN" | "CLAIMED" | "DELIVERED";

export interface Bundle {
  id: string;
  shelterName: string;
  area: string;
  description: string;
  status: BundleStatus;
  claimedBy?: string;
  createdAt: string;
  lat?: number;
  lon?: number;
  minTempC?: number;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

function requireApiUrl(): string {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not set");
  }
  return API_URL;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${requireApiUrl()}${path}`, {
    cache: "no-store",
    ...init,
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const apiMessage =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : null;
    throw new ApiError(apiMessage ?? `Request failed with status ${res.status}`, res.status);
  }

  return payload as T;
}

export function fetchBundles(status: BundleStatus): Promise<Bundle[]> {
  return request<Bundle[]>(`/bundles?status=${status}`);
}

export function createBundle(input: {
  shelterName: string;
  area: string;
  description: string;
  lat: number;
  lon: number;
}): Promise<Bundle> {
  return request<Bundle>(`/bundles`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function claimBundle(id: string, volunteerName: string): Promise<Bundle> {
  return request<Bundle>(`/bundles/${encodeURIComponent(id)}/claim`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ volunteerName }),
  });
}

export function deliverBundle(id: string, volunteerName: string): Promise<Bundle> {
  return request<Bundle>(`/bundles/${encodeURIComponent(id)}/deliver`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ volunteerName }),
  });
}

export function releaseBundle(id: string, volunteerName: string): Promise<Bundle> {
  return request<Bundle>(`/bundles/${encodeURIComponent(id)}/release`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ volunteerName }),
  });
}
