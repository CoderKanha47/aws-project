"use client";

import { useEffect, useState } from "react";
import { Bundle, fetchOpenBundles } from "@/services/api";

export default function Home() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOpenBundles()
      .then((data) => setBundles(data))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main>
      <h1>Open bundles</h1>
      {loading && <p>Loading…</p>}
      {error && <p>Error: {error}</p>}
      {!loading && !error && bundles.length === 0 && <p>No open bundles.</p>}
      <ul>
        {bundles.map((b) => (
          <li key={b.id}>
            <strong>{b.shelterName}</strong> — {b.area} — {b.description} ({b.createdAt})
          </li>
        ))}
      </ul>
    </main>
  );
}
