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
  loading: () => <div className="map-frame map-frame--loading">Loading map…</div>,
});

const MapView = dynamic(() => import("@/components/MapView").then((mod) => mod.MapView), {
  ssr: false,
  loading: () => <div className="map-frame map-frame--loading">Loading map…</div>,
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

  const [stats, setStats] = useState<{
    open: number;
    claimed: number;
    delivered: number;
    below5: number;
    coldestC?: number;
  } | null>(null);
  const [openNeeds, setOpenNeeds] = useState<Bundle[]>([]);

  const refreshStats = useCallback(async () => {
    try {
      const [open, claimed, delivered] = await Promise.all([
        fetchBundles("OPEN"),
        fetchBundles("CLAIMED"),
        fetchBundles("DELIVERED"),
      ]);
      const temps = open
        .map((b) => b.minTempC)
        .filter((t): t is number => typeof t === "number");
      setStats({
        open: open.length,
        claimed: claimed.length,
        delivered: delivered.length,
        below5: open.filter((b) => typeof b.minTempC === "number" && b.minTempC < 5).length,
        coldestC: temps.length > 0 ? Math.min(...temps) : undefined,
      });
      setOpenNeeds(open);
    } catch {
      // stats are display-only; keep the last good values on failure
    }
  }, []);

  const load = useCallback(
    async (status: BundleStatus) => {
      setLoading(true);
      setListError(null);
      try {
        setBundles(await fetchBundles(status));
      } catch (err) {
        setListError(err instanceof Error ? err.message : String(err));
        setBundles([]);
      } finally {
        setLoading(false);
        void refreshStats();
      }
    },
    [refreshStats]
  );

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

  const featured = useMemo(
    () => (tab === "OPEN" ? openBundles.find((b) => b.minTempC !== undefined) : undefined),
    [tab, openBundles]
  );

  const coldest = useMemo(() => {
    let best: Bundle | undefined;
    for (const b of openNeeds) {
      if (typeof b.minTempC !== "number") continue;
      if (!best || b.minTempC < best.minTempC!) best = b;
    }
    return best;
  }, [openNeeds]);

  return (
    <main className="app">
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
        <h1>WarmClaim</h1>
        <p className="tagline">Coldest places first</p>
      </header>

      <section className="headline" aria-label="Tonight's cold snapshot">
        <h2 className="headline__title">
          {stats === null
            ? "Tonight, … places are below 5°C."
            : stats.below5 === 0
            ? "Tonight, no open needs are below 5°C."
            : stats.below5 === 1
            ? "Tonight, 1 place is below 5°C."
            : `Tonight, ${stats.below5} places are below 5°C.`}
        </h2>
        <p className="headline__sub">
          Shelters post what they need. Volunteers claim it. Nobody gets the same one twice.
        </p>
      </section>

      <section className="ticker" aria-label="Live bundle totals">
        <div className="ticker__track">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className="ticker__group"
              aria-hidden={copy === 1 ? "true" : undefined}
            >
              <span className="stats-chip stats-chip--cold">
                <strong>
                  {coldest && coldest.minTempC !== undefined
                    ? `${coldest.minTempC.toFixed(1)}°C`
                    : "—"}
                </strong>
                {coldest
                  ? `coldest open need · ${coldest.shelterName}`
                  : "coldest open need"}
              </span>
              <span className="stats-chip">
                <strong>{stats ? stats.open : "…"}</strong>
                {stats && stats.open === 1 ? "need" : "needs"} open
              </span>
              <span className="stats-chip">
                <strong>{stats ? stats.claimed : "…"}</strong>
                {stats && stats.claimed === 1 ? "bundle" : "bundles"} claimed
              </span>
              <span className="stats-chip">
                <strong>{stats ? stats.delivered : "…"}</strong>
                {stats && stats.delivered === 1 ? "bundle" : "bundles"} delivered
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="hero" aria-label="Open needs map">
        <div className="hero__bar">
          <h2>Open needs map</h2>
          <div className="map-legend">
            <span className="map-legend__label">Cold</span>
            <span className="map-legend__bar" aria-hidden="true" />
            <span className="map-legend__label">Mild</span>
          </div>
        </div>
        <MapView
          bundles={openNeeds}
          onClaim={handleClaim}
          volunteerName={volunteerName}
          busyId={busyId}
        />
      </section>

      <div className="dashboard">
        <div className="dashboard__side">
          <section className="panel">
            <h2>Your name</h2>
            <div className="field">
              <label htmlFor="volunteer">Name of the volunteer</label>
              <input
                id="volunteer"
                type="text"
                placeholder="e.g. Soovam"
                value={volunteerName}
                onChange={(e) => updateVolunteerName(e.target.value)}
                autoComplete="name"
              />
              <p className="hint">Use the same name to claim and deliver.</p>
            </div>
          </section>

          <section className="panel">
            <h2>Post a need</h2>
            <form onSubmit={handlePost} noValidate>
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
                <MapPicker lat={lat ?? undefined} lon={lon ?? undefined} onSelect={handleMapSelect} />
                {lat !== null && lon !== null && (
                  <p className="hint">
                    Selected: {lat.toFixed(6)}, {lon.toFixed(6)}
                  </p>
                )}
              </div>
              <div className="form-actions">
                <button className="btn-primary" type="submit" disabled={posting}>
                  {posting ? "Posting…" : "Post need"}
                </button>
              </div>
            </form>
          </section>
        </div>

        <div className="dashboard__main">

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

          {tab === "OPEN" && featured && (
            <article className="featured" aria-label="Most urgent tonight">
              <div className="featured__top">
                <span className="featured__eyebrow">Most urgent tonight</span>
                <span className="badge badge-open">OPEN</span>
              </div>
              <div className="featured__grid">
                <div className="featured__info">
                  <h3>{featured.shelterName}</h3>
                  <p className="area">{featured.area}</p>
                  <p className="description">{featured.description}</p>
                </div>
                <div
                  className="featured__temp"
                  style={{
                    background: `${getTempColor(featured.minTempC)}1a`,
                    borderColor: `${getTempColor(featured.minTempC)}59`,
                  }}
                >
                  <span className="featured__temp-row">
                    <span
                      className="featured__value"
                      style={{ color: getTempColor(featured.minTempC) }}
                    >
                      {featured.minTempC!.toFixed(1)}
                    </span>
                    <span
                      className="featured__unit"
                      style={{ color: getTempColor(featured.minTempC) }}
                    >
                      °C
                    </span>
                  </span>
                  <span className="featured__caption">tonight's low</span>
                </div>
              </div>
              <div className="featured__actions">
                <p className="hint">
                  Claim with your name: {volunteerName.trim() || "— set it above —"}
                </p>
                <button
                  type="button"
                  className="btn-claim"
                  disabled={busyId === featured.id}
                  onClick={() => void handleClaim(featured)}
                >
                  {busyId === featured.id ? "Claiming…" : "Claim bundle"}
                </button>
              </div>
            </article>
          )}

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

          <ul className="list">
            {displayBundles.map((b) => {
              const tempColor = getTempColor(b.minTempC);
              return (
                <li
                  key={b.id}
                  className="bundle"
                  style={{
                    borderLeftColor:
                      b.minTempC !== undefined ? tempColor : "var(--line-strong)",
                  }}
                >
                  <div className="bundle-top">
                    <div className="bundle-heading">
                      <h3>{b.shelterName}</h3>
                      <p className="area">{b.area}</p>
                    </div>
                    <span className={BADGE_CLASS[b.status] ?? "badge badge-open"}>{b.status}</span>
                  </div>
                  {b.minTempC !== undefined && (
                    <div
                      className="temp-big"
                      style={{ background: `${tempColor}14`, borderColor: `${tempColor}59` }}
                    >
                      <span className="temp-big__value" style={{ color: tempColor }}>
                        {b.minTempC.toFixed(1)}°C
                      </span>
                      <span className="temp-big__caption">tonight's low</span>
                    </div>
                  )}
                  <p className="description">{b.description}</p>
                  <div className="meta-row">
                    {b.lat !== undefined && b.lon !== undefined && (
                      <span className="coords">
                        Location: {b.lat.toFixed(6)}, {b.lon.toFixed(6)}
                      </span>
                    )}
                    <span className="posted">Posted {formatCreatedAt(b.createdAt)}</span>
                  </div>
                  {b.claimedBy && <p className="claimed-by">Claimed by {b.claimedBy}</p>}
                  <div className="bundle-actions">
                    {b.status === "OPEN" && (
                      <>
                        <p className="hint">
                          Claim with your name: {volunteerName.trim() || "— set it above —"}
                        </p>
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
              );
            })}
          </ul>
        </div>
      </div>
    </main>
  );
}