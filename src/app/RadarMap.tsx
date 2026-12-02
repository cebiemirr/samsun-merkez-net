"use client";

import { useEffect, useRef, useState } from "react";

type RadarFrame = { time: number; path: string };
type RadarManifest = { host: string; radar?: { past?: RadarFrame[] } };

declare global {
  interface Window { L?: any }
}

function clock(time: number) {
  return new Date(time * 1000).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

export default function RadarMap() {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const framesRef = useRef<RadarFrame[]>([]);
  const hostRef = useRef("");
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [status, setStatus] = useState("Radar görüntüleri yükleniyor…");
  const [stamp, setStamp] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadScript = () => new Promise<void>((resolve, reject) => {
      if (window.L) return resolve();
      const existing = document.querySelector('script[data-leaflet="true"]') as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Harita motoru yüklenemedi.")), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.dataset.leaflet = "true";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Harita motoru yüklenemedi."));
      document.head.appendChild(script);
    });
    const load = async () => {
      try {
        if (!document.querySelector('link[data-leaflet="true"]')) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
          link.dataset.leaflet = "true";
          document.head.appendChild(link);
        }
        await loadScript();
        if (cancelled || !mapElement.current || !window.L) return;
        const L = window.L;
        const map = L.map(mapElement.current, { zoomControl: false, scrollWheelZoom: false, maxZoom: 12 }).setView([41.3378, 36.2629], 10);
        mapRef.current = map;
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(map);
        L.control.zoom({ position: "topright" }).addTo(map);
        const marker = L.circleMarker([41.2867, 36.33], {
          radius: 6, color: "#ffffff", weight: 2, fillColor: "#22a6f2", fillOpacity: 1,
        }).addTo(map);
        marker.bindTooltip("Samsun merkez", { permanent: false });
        const response = await fetch("https://api.rainviewer.com/public/weather-maps.json", { cache: "no-store" });
        if (!response.ok) throw new Error("Radar verisi şu anda alınamıyor.");
        const data = (await response.json()) as RadarManifest;
        const list = data.radar?.past ?? [];
        if (!data.host || !list.length) throw new Error("Kullanılabilir radar görüntüsü bulunamadı.");
        if (cancelled) return;
        hostRef.current = data.host;
        framesRef.current = list;
        setFrames(list);
        setPosition(list.length - 1);
        setStamp(clock(list[list.length - 1].time));
        setStatus("Canlı radar verisi · Son 2 saat");
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "Radar yüklenemedi.");
      }
    };
    load();
    return () => {
      cancelled = true;
      if (mapRef.current) mapRef.current.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !window.L || !frames.length) return;
    const frame = frames[position];
    if (!frame) return;
    if (layerRef.current) mapRef.current.removeLayer(layerRef.current);
    const url = hostRef.current + frame.path + "/256/{z}/{x}/{y}/2/1_1.png";
    layerRef.current = window.L.tileLayer(url, { opacity: 0.78, maxNativeZoom: 7, maxZoom: 12, tileSize: 256, zIndex: 10 }).addTo(mapRef.current);
    setStamp(clock(frame.time));
  }, [frames, position]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => setPosition((p) => (p + 1) % frames.length), 850);
    return () => window.clearInterval(timer);
  }, [playing, frames.length]);

  useEffect(() => {
    if (!frames.length) return;
    const refresh = window.setInterval(async () => {
      try {
        const response = await fetch("https://api.rainviewer.com/public/weather-maps.json", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as RadarManifest;
        const list = data.radar?.past ?? [];
        if (data.host && list.length) {
          hostRef.current = data.host;
          framesRef.current = list;
          setFrames(list);
          setPosition(list.length - 1);
        }
      } catch { /* keep the last available radar frames */ }
    }, 10 * 60 * 1000);
    return () => window.clearInterval(refresh);
  }, [frames.length]);

  const step = (delta: number) => {
    setPlaying(false);
    setPosition((p) => Math.max(0, Math.min(frames.length - 1, p + delta)));
  };

  return (
    <div style={{ borderRadius: 16, overflow: "hidden", border: "1px solid rgba(148,181,220,.2)", background: "#0a1728" }}>
      <div style={{ position: "relative" }}>
        <div ref={mapElement} style={{ height: 390, width: "100%", background: "#142b43" }} />
        <div style={{ position: "absolute", left: 12, top: 12, zIndex: 500, background: "rgba(5,16,31,.86)", border: "1px solid rgba(255,255,255,.16)", borderRadius: 10, padding: "8px 11px", color: "#e8f5ff", fontSize: 12, fontWeight: 750, pointerEvents: "none" }}>
          <span style={{ color: "#56d5a2" }}>●</span> ATAKUM RADAR
        </div>
        <div style={{ position: "absolute", left: 12, bottom: 12, zIndex: 500, display: "flex", gap: 7 }}>
          <button onClick={() => mapRef.current?.setView([41.3378, 36.2629], 10)} style={mapButton}>Atakum</button>
          <button onClick={() => mapRef.current?.setView([41.2867, 36.33], 8)} style={mapButton}>Samsun geneli</button>
        </div>
      </div>
      <div style={{ padding: 14, background: "rgba(8,20,36,.98)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <div style={{ color: "#dcecff", fontSize: 13, fontWeight: 750 }}>{status}</div>
          <div style={{ color: "#83bce8", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{stamp || "--:--"}</div>
        </div>
        <input aria-label="Radar zaman çizelgesi" type="range" min={0} max={Math.max(0, frames.length - 1)} value={Math.min(position, Math.max(0, frames.length - 1))} onChange={(e) => { setPlaying(false); setPosition(Number(e.target.value)); }} disabled={!frames.length} style={{ width: "100%", accentColor: "#48b8ff" }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 12 }}>
          <button onClick={() => step(-1)} disabled={!frames.length || position === 0} aria-label="Önceki radar görüntüsü" style={controlButton}>⏮</button>
          <button onClick={() => setPlaying((v) => !v)} disabled={frames.length < 2} style={{ ...controlButton, minWidth: 112, background: "#1678bd", borderColor: "#2998df", fontWeight: 800 }}>{playing ? "Ⅱ Duraklat" : "▶ Oynat"}</button>
          <button onClick={() => step(1)} disabled={!frames.length || position >= frames.length - 1} aria-label="Sonraki radar görüntüsü" style={controlButton}>⏭</button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", color: "#8299b6", fontSize: 10, marginTop: 12 }}>
          <span>{frames.length ? clock(frames[0].time) : "—"}</span>
          <span>10 dakikalık radar kareleri</span>
          <span>{frames.length ? clock(frames[frames.length - 1].time) : "—"}</span>
        </div>
        <div style={{ color: "#7189a8", fontSize: 10, marginTop: 12, lineHeight: 1.5 }}>
          Harita: OpenStreetMap · Yağış radarı: <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer" style={{ color: "#79caff" }}>RainViewer</a>. Radar kareleri geçmiş gözlemlerdir; kısa vadeli yağış tahmini değildir.
        </div>
      </div>
    </div>
  );
}

const mapButton: React.CSSProperties = {
  border: "1px solid rgba(143,190,231,.35)", borderRadius: 10, background: "rgba(5,16,31,.9)",
  color: "#eef7ff", padding: "8px 11px", fontSize: 12, fontWeight: 750, cursor: "pointer",
};

const controlButton: React.CSSProperties = {
  border: "1px solid rgba(143,190,231,.28)", borderRadius: 12, background: "rgba(255,255,255,.07)",
  color: "#eef7ff", padding: "11px 16px", fontSize: 15, cursor: "pointer", minWidth: 48,
};
