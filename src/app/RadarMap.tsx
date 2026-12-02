"use client";

import { useEffect, useRef, useState } from "react";

type RadarFrame = { time: number; path: string };
type RadarManifest = { host: string; radar?: { past?: RadarFrame[] } };
type RadarMode = "rain" | "snow";
type SnowForecast = { hourly?: { time?: string[]; snowfall?: number[] } };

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
  const snowLayerRef = useRef<any>(null);
  const framesRef = useRef<RadarFrame[]>([]);
  const hostRef = useRef("");
  const [frames, setFrames] = useState<RadarFrame[]>([]);
  const [mode, setMode] = useState<RadarMode>("rain");
  const [snowStatus, setSnowStatus] = useState("Kar tahmin verisi yükleniyor…");
  const [snowUpdatedAt, setSnowUpdatedAt] = useState<number | null>(null);
  const [snowTimes, setSnowTimes] = useState<string[]>([]);
  const [snowValues, setSnowValues] = useState<number[][]>([]);
  const [snowPosition, setSnowPosition] = useState(0);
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
    if (mode !== "rain" || !mapRef.current || !window.L || !frames.length) return;
    const frame = frames[position];
    if (!frame) return;
    if (layerRef.current) mapRef.current.removeLayer(layerRef.current);
    const url = hostRef.current + frame.path + "/256/{z}/{x}/{y}/2/1_1.png";
    layerRef.current = window.L.tileLayer(url, { opacity: 0.78, maxNativeZoom: 7, maxZoom: 12, tileSize: 256, zIndex: 10 }).addTo(mapRef.current);
    setStamp(clock(frame.time));
  }, [frames, position, mode]);

  useEffect(() => {
    if (mode !== "rain" || !playing || frames.length < 2) return;
    const timer = window.setInterval(() => setPosition((p) => (p + 1) % frames.length), 850);
    return () => window.clearInterval(timer);
  }, [playing, frames.length, mode]);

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


  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    if (mode === "rain") {
      if (snowLayerRef.current) mapRef.current.removeLayer(snowLayerRef.current);
      snowLayerRef.current = null;
      setStatus("Yağmur radarı · Son 2 saatlik gözlem");
      return;
    }
    setPlaying(false);
    if (layerRef.current) mapRef.current.removeLayer(layerRef.current);
    layerRef.current = null;
    setSnowStatus("Kar tahmin verisi yükleniyor…");
    // Samsun geneli için düzenli tahmin ızgarası: kıyı ve iç kesimleri kapsar.
    const places = [
      { name: "Bafra batı", lat: 41.55, lon: 35.78 },
      { name: "Bafra", lat: 41.55, lon: 36.05 },
      { name: "Alaçam yönü", lat: 41.55, lon: 36.32 },
      { name: "Atakum kuzeyi", lat: 41.55, lon: 36.59 },
      { name: "Terme kuzeyi", lat: 41.55, lon: 36.86 },
      { name: "Batı iç kesim", lat: 41.38, lon: 35.78 },
      { name: "Ondokuzmayıs", lat: 41.38, lon: 36.05 },
      { name: "Atakum", lat: 41.38, lon: 36.32 },
      { name: "İlkadım", lat: 41.38, lon: 36.59 },
      { name: "Terme", lat: 41.38, lon: 36.86 },
      { name: "Vezirköprü yönü", lat: 41.21, lon: 35.78 },
      { name: "Havza yönü", lat: 41.21, lon: 36.05 },
      { name: "Canik", lat: 41.21, lon: 36.32 },
      { name: "Tekkeköy", lat: 41.21, lon: 36.59 },
      { name: "Çarşamba", lat: 41.21, lon: 36.86 },
      { name: "Güneybatı", lat: 41.04, lon: 35.78 },
      { name: "Ladik yönü", lat: 41.04, lon: 36.05 },
      { name: "Güney merkez", lat: 41.04, lon: 36.32 },
      { name: "Güneydoğu", lat: 41.04, lon: 36.59 },
      { name: "Terme güneyi", lat: 41.04, lon: 36.86 },
    ];
    let cancelled = false;
    const loadSnow = async () => {
      try {
        const results = await Promise.all(places.map(async place => {
          const params = new URLSearchParams({
            latitude: String(place.lat),
            longitude: String(place.lon),
            hourly: "snowfall",
            forecast_hours: "48",
            timezone: "Europe/Istanbul",
          });
          const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params.toString(), { cache: "no-store" });
          if (!response.ok) throw new Error(place.name + " kar tahmini alınamadı (HTTP " + response.status + ").");
          return await response.json() as SnowForecast;
        }));
        if (cancelled) return;
        const times = results[0]?.hourly?.time ?? [];
        const values = results.map(item => item.hourly?.snowfall ?? []);
        if (!times.length || values.length !== places.length || values.some(row => row.length !== times.length)) throw new Error("Saatlik kar tahmini eksik geldi. Lütfen yeniden dene.");
        setSnowTimes(times);
        setSnowValues(values);
        setSnowPosition(0);
        setSnowStatus("Saatlik ilçe bazlı kar tahmini · Önümüzdeki 48 saat");
        setSnowUpdatedAt(Date.now());
      } catch (error) {
        if (!cancelled) setSnowStatus(error instanceof Error ? error.message : "Kar tahmini alınamadı.");
      }
    };
    loadSnow();
    return () => { cancelled = true; };
  }, [mode]);


  useEffect(() => {
    if (mode !== "snow" || !mapRef.current || !window.L || !snowTimes.length) return;
    const places = [
      { name: "Bafra batı", lat: 41.55, lon: 35.78 },
      { name: "Bafra", lat: 41.55, lon: 36.05 },
      { name: "Alaçam yönü", lat: 41.55, lon: 36.32 },
      { name: "Atakum kuzeyi", lat: 41.55, lon: 36.59 },
      { name: "Terme kuzeyi", lat: 41.55, lon: 36.86 },
      { name: "Batı iç kesim", lat: 41.38, lon: 35.78 },
      { name: "Ondokuzmayıs", lat: 41.38, lon: 36.05 },
      { name: "Atakum", lat: 41.38, lon: 36.32 },
      { name: "İlkadım", lat: 41.38, lon: 36.59 },
      { name: "Terme", lat: 41.38, lon: 36.86 },
      { name: "Vezirköprü yönü", lat: 41.21, lon: 35.78 },
      { name: "Havza yönü", lat: 41.21, lon: 36.05 },
      { name: "Canik", lat: 41.21, lon: 36.32 },
      { name: "Tekkeköy", lat: 41.21, lon: 36.59 },
      { name: "Çarşamba", lat: 41.21, lon: 36.86 },
      { name: "Güneybatı", lat: 41.04, lon: 35.78 },
      { name: "Ladik yönü", lat: 41.04, lon: 36.05 },
      { name: "Güney merkez", lat: 41.04, lon: 36.32 },
      { name: "Güneydoğu", lat: 41.04, lon: 36.59 },
      { name: "Terme güneyi", lat: 41.04, lon: 36.86 },
    ];
    const group = window.L.layerGroup();
    places.forEach((place, index) => {
      const amount = snowValues[index]?.[snowPosition] ?? 0;
      const hasSnow = amount > 0.05;
      const color = amount >= 3 ? "#1769c2" : amount >= 1 ? "#27b8ff" : hasSnow ? "#8bdcff" : "#8fa6bd";
      const circle = window.L.circle([place.lat, place.lon], {
        radius: 12500,
        color, weight: hasSnow ? 2.5 : 1.5, fillColor: color,
        fillOpacity: hasSnow ? Math.min(0.68, 0.34 + amount * 0.12) : 0.20,
      });
      circle.bindPopup("<strong>" + place.name + "</strong><br/>Saatlik tahmini kar: " + amount.toFixed(1) + " cm");
      group.addLayer(circle);
      group.addLayer(window.L.circleMarker([place.lat, place.lon], {
        radius: hasSnow ? 8 : 6, color: "#fff", weight: 1.5, fillColor: color, fillOpacity: 1,
      }).bindTooltip(place.name + ": " + amount.toFixed(1) + " cm"));
    });
    if (snowLayerRef.current) mapRef.current.removeLayer(snowLayerRef.current);
    snowLayerRef.current = group.addTo(mapRef.current);
    setStamp(snowTimes[snowPosition]);
  }, [mode, snowTimes, snowValues, snowPosition]);
  
  useEffect(() => {
    if (mode !== "snow" || !playing || snowTimes.length < 2) return;
    const timer = window.setInterval(() => setSnowPosition(p => (p + 1) % snowTimes.length), 850);
    return () => window.clearInterval(timer);
  }, [mode, playing, snowTimes.length]);

  const latestRadarTime = frames.length ? frames[frames.length - 1].time * 1000 : 0;
  const radarAgeMinutes = latestRadarTime ? Math.max(0, Math.round((Date.now() - latestRadarTime) / 60000)) : null;
  const radarHealth = radarAgeMinutes === null ? "unavailable" : radarAgeMinutes <= 20 ? "fresh" : radarAgeMinutes <= 40 ? "delayed" : "stale";
  const step = (delta: number) => {
    setPlaying(false);
    setPosition((p) => Math.max(0, Math.min(frames.length - 1, p + delta)));
  };

  return (
    <div style={{ borderRadius: 16, overflow: "hidden", border: "1px solid rgba(148,181,220,.2)", background: "#0a1728" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 12, background: "rgba(8,20,36,.98)" }}>
        <button onClick={() => setMode("rain")} style={modeButton(mode === "rain")}>🌧️ Yağmur radarı</button>
        <button onClick={() => setMode("snow")} style={modeButton(mode === "snow")}>❄️ Kar radarı</button>
      </div>
      <div style={{ padding: "0 12px 10px", background: "rgba(8,20,36,.98)" }}>
        <a href="/windy-map" style={{ display: "block", textAlign: "center", border: "1px solid rgba(56,169,239,.55)", borderRadius: 10, padding: "10px 12px", color: "#dff3ff", background: "rgba(22,120,189,.18)", textDecoration: "none", fontSize: 13, fontWeight: 800 }}>
          🌬️ Windy haritasını aç · Ücretsiz test
        </a>
      </div>
      <div style={{ position: "relative" }}>
        <div ref={mapElement} style={{ height: 390, width: "100%", background: "#142b43" }} />
        <div style={{ position: "absolute", left: 12, top: 12, zIndex: 500, background: "rgba(5,16,31,.86)", border: "1px solid rgba(255,255,255,.16)", borderRadius: 10, padding: "8px 11px", color: "#e8f5ff", fontSize: 12, fontWeight: 750, pointerEvents: "none" }}>
          <span style={{ color: mode === "rain" ? "#56d5a2" : "#8bdcff" }}>●</span> {mode === "rain" ? "ATAKUM YAĞIŞ RADARI" : "SAMSUN KAR TAHMİNİ"}
        </div>
        <div style={{ position: "absolute", left: 12, bottom: 12, zIndex: 500, display: "flex", gap: 7 }}>
          <button onClick={() => mapRef.current?.setView([41.3378, 36.2629], 10)} style={mapButton}>Atakum</button>
          <button onClick={() => mapRef.current?.setView([41.2867, 36.33], 8)} style={mapButton}>Samsun geneli</button>
        </div>
      </div>
      {mode === "snow" ? <div style={{ padding: 14, background: "rgba(8,20,36,.98)", color: "#b9d5ed", fontSize: 12, lineHeight: 1.6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: snowUpdatedAt ? "#42d392" : "#e4ae50", display: "inline-block" }} />
          <strong>{snowUpdatedAt ? "Tahmin verisi alındı" : "Tahmin verisi bekleniyor"}</strong>
          <span style={{ marginLeft: "auto", color: "#83bce8" }}>{snowUpdatedAt ? new Date(snowUpdatedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "—"}</span>
        </div>
        {snowStatus}<br/><strong>{snowValues.every(row => (row[snowPosition] ?? 0) <= 0) ? "Bu saatte ilçelerde kar yağışı beklenmiyor." : "Saatlik kar yağışı tahmini mevcut."}</strong><br/>Seçili saat: <strong>{snowTimes[snowPosition]?.replace("T", " ") ?? "—"}</strong>
        <div style={{ marginTop: 12, padding: 11, borderRadius: 10, background: "rgba(255,255,255,.045)", border: "1px solid rgba(148,181,220,.18)" }}>
          <strong style={{ display: "block", color: "#e5f2ff", marginBottom: 9 }}>Kar tahmini renk skalası · cm/saat</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
            {[{ color: "#8fa6bd", label: "Gri", detail: "Kar beklenmiyor" }, { color: "#8bdcff", label: "Açık mavi", detail: "0,1–0,9 cm/saat" }, { color: "#27b8ff", label: "Mavi", detail: "1–2,9 cm/saat" }, { color: "#1769c2", label: "Koyu mavi", detail: "3 cm/saat ve üzeri" }].map(item => <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}><span style={{ width: 13, height: 13, flex: "0 0 13px", borderRadius: 4, background: item.color, border: "1px solid rgba(255,255,255,.55)" }} /><span><strong style={{ color: "#e5f2ff" }}>{item.label}</strong><br/>{item.detail}</span></div>)}
          </div>
        </div>
        <div style={{ marginTop: 9, color: "#91a9c2" }}>Bu katman radar ölçümü değil, Open-Meteo model tahminidir.</div>
        <input aria-label="Kar tahmini zaman çizelgesi" type="range" min={0} max={Math.max(0, snowTimes.length - 1)} value={Math.min(snowPosition, Math.max(0, snowTimes.length - 1))} onChange={e => { setPlaying(false); setSnowPosition(Number(e.target.value)); }} disabled={!snowTimes.length} style={{ width: "100%", accentColor: "#8bdcff", marginTop: 12 }} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
          <span>{snowTimes[0]?.slice(11,16) ?? "—"}</span><span>1 saatlik tahmin adımları</span><span>{snowTimes[snowTimes.length - 1]?.slice(11,16) ?? "—"}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, marginTop: 12 }}>
          <button onClick={() => { setPlaying(false); setSnowPosition(p => Math.max(0,p-1)); }} disabled={!snowTimes.length || snowPosition===0} style={controlButton}>⏮</button>
          <button onClick={() => setPlaying(v => !v)} disabled={snowTimes.length<2} style={{ ...controlButton, minWidth:112, background:"#1678bd", borderColor:"#2998df", fontWeight:800 }}>{playing ? "Ⅱ Duraklat" : "▶ Oynat"}</button>
          <button onClick={() => { setPlaying(false); setSnowPosition(p => Math.min(snowTimes.length-1,p+1)); }} disabled={!snowTimes.length || snowPosition>=snowTimes.length-1} style={controlButton}>⏭</button>
        </div>
      </div> : <div style={{ padding: 14, background: "rgba(8,20,36,.98)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <div style={{ color: "#dcecff", fontSize: 13, fontWeight: 750 }}>{status}</div>
          <div style={{ color: "#83bce8", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{stamp || "--:--"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10, fontSize: 11 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: radarHealth === "fresh" ? "#42d392" : radarHealth === "delayed" ? "#e4ae50" : "#ef6262", display: "inline-block" }} />
          <strong style={{ color: radarHealth === "fresh" ? "#72e0ae" : radarHealth === "delayed" ? "#f0c36e" : "#ff8d8d" }}>
            {radarHealth === "fresh" ? "Veri güncel" : radarHealth === "delayed" ? "Veri gecikmiş" : "Güncel radar verisi yok"}
          </strong>
          <span style={{ color: "#8299b6", marginLeft: "auto" }}>{radarAgeMinutes === null ? "—" : radarAgeMinutes + " dk önce"}</span>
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
      </div>}
    </div>
  );
}

const modeButton = (active: boolean): React.CSSProperties => ({
  border: active ? "1px solid #38a9ef" : "1px solid rgba(143,190,231,.25)",
  borderRadius: 11, background: active ? "linear-gradient(135deg,#176eaa,#124b7b)" : "rgba(255,255,255,.05)",
  color: "#eef7ff", padding: "12px 8px", fontSize: 13, fontWeight: 800, cursor: "pointer",
});

const mapButton: React.CSSProperties = {
  border: "1px solid rgba(143,190,231,.35)", borderRadius: 10, background: "rgba(5,16,31,.9)",
  color: "#eef7ff", padding: "8px 11px", fontSize: 12, fontWeight: 750, cursor: "pointer",
};

const controlButton: React.CSSProperties = {
  border: "1px solid rgba(143,190,231,.28)", borderRadius: 12, background: "rgba(255,255,255,.07)",
  color: "#eef7ff", padding: "11px 16px", fontSize: 15, cursor: "pointer", minWidth: 48,
};
