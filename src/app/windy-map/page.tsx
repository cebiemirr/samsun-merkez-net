"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    windyInit?: (options: Record<string, unknown>, callback: (api: any) => void) => void;
  }
}

const WINDY_KEY = process.env.NEXT_PUBLIC_WINDY_API_KEY ?? "";

export default function WindyMapPage() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [layer, setLayer] = useState("wind");
  const initialized = useRef(false);

  useEffect(() => {
    if (!WINDY_KEY) {
      setError("Windy anahtarı henüz bağlanmadı. Windy Map Forecast anahtarını Vercel Preview ortamında NEXT_PUBLIC_WINDY_API_KEY adıyla tanımlayın. Anahtarın Windy panelindeki domain kısıtlamasında vercel.app alan adı bulunmalı.");
      return;
    }
    if (initialized.current) return;
    initialized.current = true;
    let cancelled = false;

    const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[src="' + src + '"]') as HTMLScriptElement | null;
      if (existing) {
        if (src.includes("libBoot") && window.windyInit) return resolve();
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Windy harita kütüphanesi yüklenemedi.")), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Windy harita kütüphanesi yüklenemedi."));
      document.head.appendChild(script);
    });

    const start = async () => {
      try {
        await loadScript("https://unpkg.com/leaflet@1.4.0/dist/leaflet.js");
        await loadScript("https://api.windy.com/assets/map-forecast/libBoot.js");
        if (cancelled || !window.windyInit) return;
        window.windyInit({
          key: WINDY_KEY,
          lat: 41.2867,
          lon: 36.33,
          zoom: 8,
          overlay: "wind",
          level: "surface",
          product: "gfs",
          menu: true,
          verbose: false,
        }, (api) => {
          if (cancelled) return;
          (window as any).__samsunWindyApi = api;
          setReady(true);
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Windy haritası başlatılamadı.");
      }
    };
    start();
    return () => { cancelled = true; };
  }, []);

  const changeLayer = (next: string) => {
    const api = (window as any).__samsunWindyApi;
    if (!api?.store) return;
    api.store.set("overlay", next);
    setLayer(next);
  };

  return (
    <main style={{ minHeight: "100vh", background: "#071426", color: "#e8f3ff", padding: 14 }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <a href="/" style={{ color: "#8bdcff", textDecoration: "none", fontSize: 14 }}>← Samsun hava durumu</a>
        <h1 style={{ fontSize: 23, margin: "14px 0 6px" }}>🌬️ Samsun Windy haritası</h1>
        <p style={{ color: "#a9bfd8", fontSize: 13, margin: "0 0 14px" }}>Ücretsiz geliştirme testi · GFS modeli · Samsun ve çevresi</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {[
            ["wind", "💨 Rüzgâr"],
            ["temp", "🌡️ Sıcaklık"],
            ["pressure", "🧭 Basınç"],
          ].map(([value, label]) => (
            <button key={value} onClick={() => changeLayer(value)} disabled={!ready} style={{
              border: layer === value ? "1px solid #38a9ef" : "1px solid #36506b",
              background: layer === value ? "#155a8a" : "#12243a",
              color: "#eef7ff", borderRadius: 10, padding: "10px 13px", fontWeight: 700,
              opacity: ready ? 1 : 0.55,
            }}>{label}</button>
          ))}
        </div>
        {error && <div style={{ background: "#3a2630", border: "1px solid #8e5362", padding: 12, borderRadius: 10, marginBottom: 10, fontSize: 13 }}>{error}</div>}
        {!ready && !error && <div style={{ color: "#9db6d1", padding: 12 }}>Windy haritası yükleniyor…</div>}
        <div id="windy" style={{ width: "100%", height: "min(72vh, 720px)", minHeight: 440, borderRadius: 14, overflow: "hidden", background: "#142b43" }} />
        <p style={{ color: "#91a9c2", fontSize: 12, lineHeight: 1.5, marginTop: 10 }}>
          Windy ücretsiz test anahtarı yalnızca geliştirme içindir; üretim ortamında kullanılamaz. Test paketinde GFS modeli ile rüzgâr, sıcaklık ve basınç katmanları bulunur. Yeni kar katmanı bu ücretsiz pakette yer almaz.
        </p>
      </div>
    </main>
  );
}
