"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ApiError,
  Bundle,
  BundleStatus,
  claimBundle,
  createBundle,
  deliverBundle,
  fetchBundles,
  releaseBundle,
} from "@/services/api";

const MapPicker = dynamic(() => import("@/components/MapPicker").then((mod) => mod.MapPicker), {
  ssr: false,
  loading: () => <div style={{ height: 280, borderRadius: 8, border: "1px solid #ccc", display: "flex", alignItems: "center", justifyContent: "center", color: "#666" }}>Loading map…</div>,
});

const MapView = dynamic(() => import("@/components/MapView").then((mod) => mod.MapView), {
  ssr: false,
  loading: () => <div style={{ height: 400, borderRadius: 8, border: "1px solid #ccc", display: "flex", alignItems: "center", justifyContent: "center", color: "#666" }}>Loading map…</div>,
});

const TABS: { status: BundleStatus; label: string }[] = [
  { status: "OPEN", label: "Open" },
  { status: "CLAIMED", label: "Claimed" },
  { status: "DELIVERED", label: "Delivered" },
];

const BADGE_CLASS: Record<BundleStatus, string> = {
  OPEN: "badge badge-open",
  CLAIMED: "badge badge-claimed",
  DELIVERED: "badge badge-delivered",
};

interface Notice {
  kind: "ok" | "error";
  text: string;
}

function formatCreatedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTempColor(temp?: number): string {
  if (temp === undefined) return "#6b7280";
  if (temp <= 0) return "#dc2626";
  if (temp <= 5) return "#ef4444";
  if (temp <= 10) return "#f97316";
  if (temp <= 15) return "#eab308";
  return "#22c55e";
}

function TempBadge({ temp }: { temp?: number }) {
  if (temp === undefined) return null;
  const color = getTempColor(temp);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        padding: "2px 8px",
        borderRadius: "999px",
        fontSize: "0.75rem",
        fontWeight: 600,
        background: `${color}15`,
        color,
        border: `1px solid ${color}40`,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
      {temp.toFixed(1)}°C
    </span>
  );
}

export default function Home() {
  const [tab, setTab] = useState<BundleStatus>("OPEN");
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [volunteerName, setVolunteerName] = useState("");
  const [shelterName, setShelterName] = useState("");
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async (status: BundleStatus) => {
    setLoading(true);
    setListError(null);
    try {
      setBundles(await fetchBundles(status));
    } catch (err) {
      setListError(err instanceof Error ? err.message : String(err));
      setBundles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("blanketRunVolunteer");
    if (saved) setVolunteerName(saved);
  }, []);

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function updateVolunteerName(value: string) {
    setVolunteerName(value);
    window.localStorage.setItem("blanketRunVolunteer", value);
  }

  function handleMapSelect(selectedLat: number, selectedLon: number) {
    setLat(selectedLat);
    setLon(selectedLon);
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!shelterName.trim() || !area.trim() || !description.trim()) {
      setNotice({
        kind: "error",
        text: "Please fill in shelter name, area and description.",
      });
      return;
    }
    if (lat === null || lon === null) {
      setNotice({
        kind: "error",
        text: "Please tap the map to set the delivery location.",
      });
      return;
    }
    setPosting(true);
    setNotice(null);
    try {
      await createBundle({
        shelterName: shelterName.trim(),
        area: area.trim(),
        description: description.trim(),
        lat,
        lon,
      });
      setShelterName("");
      setArea("");
      setDescription("");
      setLat(null);
      setLon(null);
      setNotice({ kind: "ok", text: "Your need is posted — volunteers can see it now." });
      setTab("OPEN");
      await load("OPEN");
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof ApiError ? err.message : "Could not post the need. Please try again.",
      });
    } finally {
      setPosting(false);
    }
  }

  function friendlyConflict(kind: "claim" | "deliver"): string {
    return kind === "claim"
      ? "Someone else claimed this bundle first — it is no longer open. The list below is up to date."
      : "Only the volunteer who claimed this bundle can mark it delivered (or it is already delivered). The list below is up to date.";
  }

  async function handleClaim(bundle: Bundle) {
    const name = volunteerName.trim();
    if (!name) {
      setNotice({ kind: "error", text: "Enter your volunteer name before claiming a bundle." });
      return;
    }
    setBusyId(bundle.id);
    setNotice(null);
    try {
      await claimBundle(bundle.id, name);
      setNotice({ kind: "ok", text: `Claimed! Thanks ${name} — deliver it when the blankets are dropped off.` });
      await load(tab);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setNotice({ kind: "error", text: friendlyConflict("claim") });
        await load(tab);
      } else {
        setNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Claim failed. Please try again.",
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeliver(bundle: Bundle) {
    const name = volunteerName.trim();
    if (!name) {
      setNotice({ kind: "error", text: "Enter your volunteer name before marking a bundle delivered." });
      return;
    }
    setBusyId(bundle.id);
    setNotice(null);
    try {
      await deliverBundle(bundle.id, name);
      setNotice({ kind: "ok", text: "Delivered! The shelter has been notified of the drop-off." });
      await load(tab);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setNotice({ kind: "error", text: friendlyConflict("deliver") });
        await load(tab);
      } else {
        setNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not mark as delivered. Please try again.",
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRelease(bundle: Bundle) {
    const name = volunteerName.trim();
    if (!name) {
      setNotice({ kind: "error", text: "Enter your volunteer name before releasing a bundle." });
      return;
    }
    setBusyId(bundle.id);
    setNotice(null);
    try {
      await releaseBundle(bundle.id, name);
      setNotice({ kind: "ok", text: "Claim released — the bundle is open again for other volunteers." });
      await load(tab);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setNotice({
          kind: "error",
          text: "Only the volunteer who claimed this bundle can release it (or it is no longer claimed). The list below is up to date.",
        });
        await load(tab);
      } else {
        setNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Could not release the bundle. Please try again.",
        });
      }
    } finally {
      setBusyId(null);
    }
  }

  const openBundles = useMemo(() => {
    const open = bundles.filter((b) => b.status === "OPEN");
    return open.sort((a, b) => {
      if (a.minTempC === undefined && b.minTempC === undefined) return 0;
      if (a.minTempC === undefined) return 1;
      if (b.minTempC === undefined) return -1;
      return a.minTempC - b.minTempC;
    });
  }, [bundles]);

  const claimedBundles = useMemo(() => bundles.filter((b) => b.status === "CLAIMED"), [bundles]);
  const deliveredBundles = useMemo(() => bundles.filter((b) => b.status === "DELIVERED"), [bundles]);

  const displayBundles = useMemo(() => {
    switch (tab) {
      case "OPEN":
        return openBundles;
      case "CLAIMED":
        return claimedBundles;
      case "DELIVERED":
        return deliveredBundles;
    }
  }, [tab, openBundles, claimedBundles, deliveredBundles]);

  return (
    <main>
      <>
        {notice && (
          <div
            className={`toast ${notice.kind === "ok" ? "toast-ok" : "toast-error"}`}
            role={notice.kind === "ok" ? "status" : "alert"}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
            >
              ×
            </button>
          </div>
        )}

        <header className="site-header">
        <h1>Blanket Run</h1>
        <p className="tagline">Winter warmth, one bundle at a time</p>
        <p className="intro">
          For shelters and winter donation volunteers: shelters post the blankets they need,
          volunteers claim a bundle and hand it over — no bundle is ever claimed twice.
        </p>
        <ol className="steps">
          <li>
            <strong>1. Post</strong> — a shelter posts what it needs.
          </li>
          <li>
            <strong>2. Claim</strong> — a volunteer claims an open bundle.
          </li>
          <li>
            <strong>3. Deliver</strong> — the volunteer drops it off and marks it delivered.
          </li>
        </ol>
      </header>

      <section className="panel">
        <h2>Your volunteer name</h2>
        <div className="volunteer-row">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="volunteer">Name used to claim and deliver</label>
            <input
              id="volunteer"
              type="text"
              placeholder="e.g. Asha"
              value={volunteerName}
              onChange={(e) => updateVolunteerName(e.target.value)}
              autoComplete="name"
            />
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Post a need</h2>
        <form onSubmit={handlePost} className="form-clearfix" noValidate>
          <div className="field">
            <label htmlFor="shelter">Shelter name</label>
            <input
              id="shelter"
              type="text"
              placeholder="e.g. Sunrise Shelter"
              value={shelterName}
              onChange={(e) => setShelterName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="area">Delivery area</label>
            <input
              id="area"
              type="text"
              placeholder="e.g. Downtown"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="description">What is needed?</label>
            <textarea
              id="description"
              placeholder="e.g. 5 blankets needed for the night shelter"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Delivery location (tap map)</label>
            <MapPicker lat={lat ?? undefined} lon={lon ?? undefined} onSelect={handleMapSelect} height={280} />
            {lat !== null && lon !== null && (
              <p className="hint" style={{ marginTop: 8, fontSize: "0.8rem", color: "#666" }}>
                Selected: {lat.toFixed(6)}, {lon.toFixed(6)}
              </p>
            )}
          </div>
          <button className="btn-primary" type="submit" disabled={posting}>
            {posting ? "Posting…" : "Post need"}
          </button>
        </form>
      </section>

      <nav className="tabs" aria-label="Bundle status">
        {TABS.map((t) => (
          <button
            key={t.status}
            type="button"
            className={`tab${tab === t.status ? " active" : ""}`}
            aria-pressed={tab === t.status}
            onClick={() => {
              setNotice(null);
              setTab(t.status);
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {loading && <p className="status-line">Loading bundles…</p>}
      {listError && (
        <p className="notice notice-error" role="alert">
          Could not load bundles: {listError}
        </p>
      )}
      {!loading && !listError && displayBundles.length === 0 && (
        <div className="empty">
          {tab === "OPEN"
            ? "No open bundles right now. Post the first need above."
            : tab === "CLAIMED"
            ? "No bundles are in transit yet."
            : "Nothing delivered yet — be the first!"}
        </div>
      )}

      {tab === "OPEN" && openBundles.length > 0 && (
        <div className="panel" style={{ marginTop: 16 }}>
          <h3 style={{ marginBottom: 12 }}>Open needs map</h3>
          <MapView
            bundles={openBundles}
            onClaim={handleClaim}
            volunteerName={volunteerName}
            busyId={busyId}
          />
        </div>
      )}

      <ul className="list">
        {displayBundles.map((b) => (
          <li key={b.id} className="bundle">
            <div className="bundle-top">
              <div>
                <h3>{b.shelterName}</h3>
                <p className="area">{b.area}</p>
              </div>
              <span className={BADGE_CLASS[b.status] ?? "badge badge-open"}>{b.status}</span>
            </div>
            <p className="description">{b.description}</p>
            {b.lat !== undefined && b.lon !== undefined && (
              <p className="meta" style={{ fontSize: "0.75rem", color: "#666" }}>
                Location: {b.lat.toFixed(6)}, {b.lon.toFixed(6)}
              </p>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <TempBadge temp={b.minTempC} />
              <p className="meta">Posted {formatCreatedAt(b.createdAt)}</p>
            </div>
            {b.claimedBy && <p className="claimed-by">Claimed by {b.claimedBy}</p>}
            <div className="bundle-actions">
              {b.status === "OPEN" && (
                <>
                  <p className="hint">Claim with your name: {volunteerName.trim() || "— set it above —"}</p>
                  <button
                    type="button"
                    className="btn-claim"
                    disabled={busyId === b.id}
                    onClick={() => void handleClaim(b)}
                  >
                    {busyId === b.id ? "Claiming…" : "Claim bundle"}
                  </button>
                </>
              )}
              {b.status === "CLAIMED" && (
                <>
                  <p className="hint">
                    Delivering as: {volunteerName.trim() || "— set it above —"}
                    {b.claimedBy ? ` (claimer: ${b.claimedBy})` : ""}
                  </p>
                  <div className="button-row">
                    <button
                      type="button"
                      className="btn-deliver"
                      disabled={busyId === b.id}
                      onClick={() => void handleDeliver(b)}
                    >
                      {busyId === b.id ? "Saving…" : "Mark delivered"}
                    </button>
                    <button
                      type="button"
                      className="btn-release"
                      disabled={busyId === b.id}
                      onClick={() => void handleRelease(b)}
                    >
                      {busyId === b.id ? "Saving…" : "Can't deliver"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
    </main>
  );
}