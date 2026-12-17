export interface Bundle {
  id: string;
  shelterName: string;
  area: string;
  description: string;
  status: string;
  createdAt: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export async function fetchOpenBundles(): Promise<Bundle[]> {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is not set");
  }
  const res = await fetch(`${API_URL}/bundles?status=OPEN`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`API request failed with status ${res.status}`);
  }
  return (await res.json()) as Bundle[];
}
