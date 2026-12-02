"use client";

import { useEffect, useMemo, useState } from "react";
import RadarMap from "./RadarMap";

type District = { name: string; latitude: number; longitude: number };
type Forecast = {
  current?: {
    time: string; temperature_2m: number; apparent_temperature: number;
    relative_humidity_2m: number; is_day: number; precipitation: number;
    rain: number; showers: number; snowfall: number; weather_code: number;
    wind_speed_10m: number; wind_gusts_10m: number;
  };
  hourly?: {
    time: string[]; temperature_2m: number[]; precipitation_probability: number[];
    precipitation: number[]; snowfall: number[]; snow_depth: number[];
    weather_code: number[]; wind_speed_10m: number[];
  };
  daily?: {
    time: string[]; weather_code: number[]; temperature_2m_max: number[];
    temperature_2m_min: number[]; precipitation_probability_max: number[];
    precipitation_sum: number[]; snowfall_sum: number[]; sunrise: string[]; sunset: string[];
  };
};

type ModelForecast = {
  current?: { temperature_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number };
  daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[]; snowfall_sum: number[]; precipitation_probability_max: number[]; weather_code: number[] };
};

const districts: District[] = [
  { name: "İlkadım", latitude: 41.2867, longitude: 36.33 },
  { name: "Atakum", latitude: 41.3378, longitude: 36.2629 },
  { name: "Canik", latitude: 41.2381, longitude: 36.3375 },
  { name: "Tekkeköy", latitude: 41.2117, longitude: 36.4611 },
  { name: "Çarşamba", latitude: 41.1989, longitude: 36.7217 },
  { name: "Bafra", latitude: 41.5678, longitude: 35.9069 },
  { name: "Terme", latitude: 41.2092, longitude: 36.9739 },
  { name: "Vezirköprü", latitude: 41.1436, longitude: 35.4547 },
  { name: "Havza", latitude: 40.9706, longitude: 35.6622 },
  { name: "Ladik", latitude: 40.9106, longitude: 35.8919 },
];

function weatherLabel(code: number) {
  if (code === 0) return "Açık";
  if ([1, 2].includes(code)) return "Az bulutlu";
  if (code === 3) return "Kapalı";
  if ([45, 48].includes(code)) return "Sisli";
  if ([51, 53, 55, 56, 57].includes(code)) return "Çisenti";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Yağmurlu";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Karlı";
  if ([95, 96, 99].includes(code)) return "Gök gürültülü";
  return "Değişken";
}
function weatherIcon(code: number) {
  if (code === 0) return "☀️";
  if ([1, 2].includes(code)) return "🌤️";
  if (code === 3) return "☁️";
  if ([45, 48].includes(code)) return "🌫️";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄️";
  if ([95, 96, 99].includes(code)) return "⛈️";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "🌧️";
  return "🌥️";
}
function dayName(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { weekday: "short" }).format(new Date(value + "T12:00:00"));
}
function dateLabel(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(new Date(value + "T12:00:00"));
}
function hourLabel(value: string) {
  return value.slice(11, 16);
}
const panel: React.CSSProperties = {
  background: "rgba(16, 28, 49, .78)", border: "1px solid rgba(148, 181, 220, .13)",
  borderRadius: 22, padding: 20, boxShadow: "0 18px 50px rgba(0,0,0,.16)",
};
const muted: React.CSSProperties = { color: "#91a6c4" };


type SnowPlace = { province: string; place: string; latitude: number; longitude: number };
type SnowPlaceResult = SnowPlace & { depthCm: number; next24Cm: number; updated: string };

const snowPlaces: SnowPlace[] = [
  { province: "Erzurum", place: "Palandöken", latitude: 39.856, longitude: 41.281 },
  { province: "Kars", place: "Sarıkamış", latitude: 40.327, longitude: 42.587 },
  { province: "Ardahan", place: "Yalnızçam", latitude: 41.104, longitude: 42.755 },
  { province: "Bolu", place: "Kartalkaya", latitude: 40.602, longitude: 31.799 },
  { province: "Kayseri", place: "Erciyes", latitude: 38.531, longitude: 35.449 },
  { province: "Kastamonu", place: "Ilgaz", latitude: 41.002, longitude: 33.754 },
  { province: "Bitlis", place: "Merkez", latitude: 38.401, longitude: 42.109 },
  { province: "Hakkâri", place: "Merkez", latitude: 37.574, longitude: 43.740 },
  { province: "Sivas", place: "Yıldız Dağı", latitude: 39.870, longitude: 36.985 },
  { province: "Rize", place: "Ovit", latitude: 40.704, longitude: 40.786 },
];

export default function Page() {
  const [district, setDistrict] = useState("İlkadım");
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [ecmwf, setEcmwf] = useState<ModelForecast | null>(null);
  const [ecmwfError, setEcmwfError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [snowPlacesData, setSnowPlacesData] = useState<SnowPlaceResult[]>([]);
  const [snowPlacesLoading, setSnowPlacesLoading] = useState(true);
  const [snowPlacesError, setSnowPlacesError] = useState("");


  const selected = districts.find((item) => item.name === district) ?? districts[0];

  useEffect(() => {
    let active = true;
    const loadSnowPlaces = async () => {
      try {
        setSnowPlacesLoading(true);
        setSnowPlacesError("");
        const results = await Promise.all(snowPlaces.map(async (place) => {
          const params = new URLSearchParams({
            latitude: String(place.latitude),
            longitude: String(place.longitude),
            hourly: "snow_depth,snowfall",
            forecast_hours: "48",
            timezone: "Europe/Istanbul",
          });
          const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params.toString(), { cache: "no-store" });
          if (!response.ok) throw new Error(place.province + " verisi alınamadı.");
          const data = await response.json() as { hourly?: { time: string[]; snow_depth: number[]; snowfall: number[] } };
          if (!data.hourly?.time?.length) throw new Error(place.province + " kar verisi eksik.");
          const now = new Date();
          const index = Math.max(0, data.hourly.time.findIndex((time) => new Date(time) >= now));
          const depth = data.hourly.snow_depth[index] ?? 0;
          const next24 = data.hourly.snowfall.slice(index, index + 24).reduce((sum, value) => sum + (value || 0), 0);
          return { ...place, depthCm: Math.max(0, depth * 100), next24Cm: Math.max(0, next24), updated: data.hourly.time[index] ?? "" };
        }));
        if (active) setSnowPlacesData(results.sort((a, b) => b.depthCm - a.depthCm || b.next24Cm - a.next24Cm));
      } catch (error) {
        if (active) setSnowPlacesError(error instanceof Error ? error.message : "Kar kalınlığı verileri alınamadı.");
      } finally {
        if (active) setSnowPlacesLoading(false);
      }
    };
    loadSnowPlaces();
    const interval = window.setInterval(loadSnowPlaces, 30 * 60 * 1000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);


  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const params = new URLSearchParams({
          latitude: String(selected.latitude), longitude: String(selected.longitude),
          current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,wind_speed_10m,wind_gusts_10m",
          hourly: "temperature_2m,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,wind_speed_10m",
          daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,sunrise,sunset",
          forecast_days: "7", timezone: "Europe/Istanbul",
        });
        const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params.toString(), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Hava durumu servisine şu anda ulaşılamıyor.");
        const result = (await response.json()) as Forecast;
        if (!result.current || !result.hourly || !result.daily) throw new Error("Servisten eksik hava durumu verisi geldi.");
        if (active) {
          setForecast(result);
          setUpdatedAt(new Date());
        }
      } catch (err) {
        if (active && !(err instanceof Error && err.name === "AbortError")) {
          setError(err instanceof Error ? err.message : "Beklenmeyen bir hata oluştu.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const loadEcmwf = async () => {
      try {
        setEcmwfError("");
        const modelParams = new URLSearchParams({
          latitude: String(selected.latitude), longitude: String(selected.longitude),
          current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
          daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum",
          forecast_days: "7", timezone: "Europe/Istanbul",
        });
        const modelResponse = await fetch("https://api.open-meteo.com/v1/ecmwf?" + modelParams.toString(), { signal: controller.signal, cache: "no-store" });
        if (!modelResponse.ok) throw new Error("ECMWF model verisi şu anda alınamıyor.");
        const modelData = (await modelResponse.json()) as ModelForecast;
        if (active) setEcmwf(modelData);
      } catch (err) {
        if (active && !(err instanceof Error && err.name === "AbortError")) setEcmwfError(err instanceof Error ? err.message : "ECMWF verisi alınamadı.");
      }
    };
    loadEcmwf();
    const interval = window.setInterval(load, 15 * 60 * 1000);
    const modelInterval = window.setInterval(loadEcmwf, 60 * 60 * 1000);
    return () => { active = false; controller.abort(); window.clearInterval(interval); window.clearInterval(modelInterval); };
  }, [selected.latitude, selected.longitude, refreshToken]);

  const current = forecast?.current;
  const hourly = forecast?.hourly;
  const daily = forecast?.daily;
  const startIndex = useMemo(() => {
    if (!hourly || !current) return 0;
    const found = hourly.time.findIndex((time) => time >= current.time);
    return Math.max(0, found);
  }, [hourly, current]);

  const alerts = useMemo(() => {
    if (!current || !daily) return [];
    const items: { title: string; detail: string; level: "warning" | "info" }[] = [];
    const next12Snow = hourly?.snowfall?.slice(startIndex, startIndex + 12).reduce((sum, value) => sum + (value || 0), 0) ?? 0;
    const next12RainChance = hourly?.precipitation_probability?.slice(startIndex, startIndex + 12) ?? [];
    const maxNext12RainChance = next12RainChance.length ? Math.max(...next12RainChance) : 0;
    if (current.wind_gusts_10m >= 60) items.push({ title: "Kuvvetli rüzgâr", detail: district + " için rüzgâr hamlesi " + Math.round(current.wind_gusts_10m) + " km/sa seviyesinde.", level: "warning" });
    if (next12Snow >= 0.2 || current.snowfall > 0) items.push({ title: "Kar yağışı bekleniyor", detail: district + " için önümüzdeki 12 saatte yaklaşık " + Math.max(next12Snow, current.snowfall).toFixed(1) + " cm kar tahmini var.", level: "warning" });
    else if ((daily.snowfall_sum?.[0] ?? 0) > 0) items.push({ title: "Bugün kar ihtimali", detail: district + " için günlük model tahmini " + daily.snowfall_sum[0].toFixed(1) + " cm kar gösteriyor; saatlik yağış zamanı değişebilir.", level: "info" });
    if (current.temperature_2m <= 1) items.push({ title: "Don ve buzlanma riski", detail: district + " için sıcaklık sıfıra yakın veya altında. Özellikle köprü ve yüksek kesimlerde dikkatli olun.", level: "warning" });
    if (maxNext12RainChance >= 70) items.push({ title: "Yağış olasılığı yüksek", detail: district + " için önümüzdeki 12 saatte yağış olasılığı en fazla %" + maxNext12RainChance + ".", level: "info" });
    return items;
  }, [current, daily, hourly, startIndex, district]);

  return (
    <main style={{ minHeight: "100vh", color: "#edf5ff", background: emergency ? "#090d15" : "radial-gradient(ellipse at 50% -15%, #173e70 0%, #0b1930 43%, #07111f 100%)", fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif", padding: "28px 16px 52px" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 46, height: 46, borderRadius: 15, display: "grid", placeItems: "center", background: "linear-gradient(135deg,#39a7ff,#2362d8)", fontSize: 24 }}>🌦️</div>
            <div><div style={{ fontSize: 21, fontWeight: 850, letterSpacing: "-.6px" }}>SAMSUN <span style={{ color: "#58b8ff" }}>MERKEZ NET</span></div><div style={{ ...muted, fontSize: 12, letterSpacing: 1.8 }}>HAVA DURUMU • RADAR • KIŞ TAKİBİ</div></div>
          </div>
          <button onClick={() => setEmergency(!emergency)} style={{ border: "1px solid " + (emergency ? "#ef6262" : "rgba(255,255,255,.18)"), background: emergency ? "rgba(190,45,45,.18)" : "rgba(255,255,255,.07)", color: "#fff", padding: "11px 16px", borderRadius: 13, fontWeight: 750, cursor: "pointer" }}>{emergency ? "✓ Acil görünüm açık" : "🚨 Acil görünüm"}</button>
        </header>

        {emergency && <div style={{ ...panel, borderColor: "#b84b54", marginBottom: 18, background: "rgba(112,28,38,.24)" }}><strong style={{ color: "#ff9da4" }}>ACİL BİLGİLENDİRME MODU</strong><p style={{ marginBottom: 0, ...muted }}>Bu ekran resmi afet bildirimi değildir. Hayati tehlikede 112'yi arayın; resmî uyarılar için MGM ve yetkili kurumları takip edin.</p></div>}

        <section style={{ ...panel, padding: 24, marginBottom: 18, background: "linear-gradient(115deg,rgba(27,69,119,.88),rgba(17,37,66,.88))" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
            <div><div style={{ ...muted, fontSize: 13, letterSpacing: 1.4 }}>SAMSUN / {district.toLocaleUpperCase("tr-TR")}</div><h1 style={{ fontSize: 27, margin: "7px 0 0", letterSpacing: "-.8px" }}>Şehrinde hava nasıl?</h1></div>
            <select value={district} onChange={(event) => setDistrict(event.target.value)} aria-label="İlçe seç" style={{ color: "#eef6ff", background: "#102b4b", border: "1px solid #41658c", borderRadius: 12, padding: "12px 14px", fontSize: 14, outline: "none" }}>{districts.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select>
          </div>
          {loading && !forecast ? <p style={{ ...muted, marginTop: 28 }}>Hava durumu verileri yükleniyor…</p> : null}
          {error && <div role="alert" style={{ marginTop: 18, padding: 14, borderRadius: 12, background: "rgba(190,65,65,.18)", color: "#ffb1b1" }}>{error} <button onClick={() => setRefreshToken((value) => value + 1)} style={{ marginLeft: 8, color: "#fff", background: "transparent", border: 0, textDecoration: "underline", cursor: "pointer" }}>Tekrar dene</button></div>}
          {current && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 18, alignItems: "center", marginTop: 28 }}>
            <div><div style={{ fontSize: 54, lineHeight: 1 }}>{weatherIcon(current.weather_code)}</div><div style={{ fontSize: 58, fontWeight: 300, letterSpacing: -3, marginTop: 8 }}>{Math.round(current.temperature_2m)}°</div><div style={{ fontSize: 17, fontWeight: 700 }}>{weatherLabel(current.weather_code)}</div><div style={{ ...muted, fontSize: 13, marginTop: 5 }}>Hissedilen {Math.round(current.apparent_temperature)}°C</div></div>
            {[["💧","Nem",current.relative_humidity_2m + "%"],["🌧️","Yağış",current.precipitation + " mm"],["💨","Rüzgâr",Math.round(current.wind_speed_10m) + " km/sa"],["🌬️","Hamle",Math.round(current.wind_gusts_10m) + " km/sa"]].map(([icon,label,value]) => <div key={label} style={{ padding: 15, borderRadius: 16, background: "rgba(5,19,38,.3)" }}><div style={{ fontSize: 20 }}>{icon}</div><div style={{ ...muted, fontSize: 12, marginTop: 10 }}>{label}</div><div style={{ fontSize: 20, fontWeight: 750, marginTop: 3 }}>{value}</div></div>)}
          </div>}
          <div style={{ ...muted, fontSize: 11, marginTop: 20 }}>Kaynak: Open-Meteo • {updatedAt ? "Son güncelleme " + updatedAt.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "Veri bekleniyor"} • 15 dakikada bir yenilenir</div>
        </section>

        {alerts.length > 0 && <section style={{ ...panel, marginBottom: 18 }}><h2 style={{ fontSize: 18, margin: "0 0 14px" }}>⚠️ Hava koşulu uyarıları</h2><div style={{ display: "grid", gap: 10 }}>{alerts.map((item) => <div key={item.title} style={{ padding: 14, borderRadius: 13, background: item.level === "warning" ? "rgba(194,111,38,.14)" : "rgba(52,133,194,.14)", border: "1px solid " + (item.level === "warning" ? "rgba(232,165,84,.25)" : "rgba(89,170,226,.2)") }}><strong>{item.title}</strong><div style={{ ...muted, fontSize: 13, marginTop: 4 }}>{item.detail}</div></div>)}</div><p style={{ ...muted, fontSize: 11, margin: "13px 0 0" }}>Otomatik tahmin göstergeleridir; resmî meteorolojik uyarı yerine geçmez.</p></section>}

        {hourly && <section style={{ ...panel, marginBottom: 18 }}><div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 16 }}><h2 style={{ fontSize: 18, margin: 0 }}>⏱️ Saatlik tahmin</h2><span style={{ ...muted, fontSize: 11 }}>Önümüzdeki 24 saat · yana kaydır</span></div><div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8, WebkitOverflowScrolling: "touch" }}>{hourly.time.slice(startIndex, startIndex + 24).map((time, index) => { const i = startIndex + index; return <div key={time} style={{ minWidth: 82, textAlign: "center", padding: "13px 8px", borderRadius: 14, background: "rgba(255,255,255,.045)" }}><div style={{ ...muted, fontSize: 12 }}>{index === 0 ? "Şimdi" : hourLabel(time)}</div><div style={{ fontSize: 24, margin: "12px 0" }}>{weatherIcon(hourly.weather_code[i])}</div><strong style={{ fontSize: 17 }}>{Math.round(hourly.temperature_2m[i])}°</strong><div style={{ color: "#72c6ff", fontSize: 11, marginTop: 8 }}>💧 %{hourly.precipitation_probability[i] ?? 0}</div>{hourly.snowfall[i] > 0 && <div style={{ color: "#b8e7ff", fontSize: 11 }}>❄ {hourly.snowfall[i]} cm</div>}</div>; })}</div></section>}

        {ecmwf && ecmwf.current && ecmwf.daily && <section style={{ ...panel, marginBottom: 18, borderColor: "rgba(87,174,235,.28)" }}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><h2 style={{ fontSize: 18, margin: 0 }}>🌍 ECMWF model karşılaştırması</h2><span style={{ color: "#86d0ff", fontSize: 11, fontWeight: 700 }}>IFS HRES · 9 km</span></div><p style={{ ...muted, fontSize: 12, lineHeight: 1.6 }}>Avrupa Orta Vadeli Hava Tahminleri Merkezi'nin bağımsız model çıktısı. Mevcut tahminle farkları karşılaştırarak belirsizliği gör.</p><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 10 }}><div style={{ background: "rgba(255,255,255,.045)", borderRadius: 13, padding: 13 }}><div style={muted}>Open-Meteo sıcaklık</div><strong style={{ fontSize: 22 }}>{current ? Math.round(current.temperature_2m) : "—"}°</strong></div><div style={{ background: "rgba(255,255,255,.045)", borderRadius: 13, padding: 13 }}><div style={muted}>ECMWF sıcaklık</div><strong style={{ fontSize: 22 }}>{Math.round(ecmwf.current.temperature_2m)}°</strong></div><div style={{ background: "rgba(255,255,255,.045)", borderRadius: 13, padding: 13 }}><div style={muted}>Sıcaklık farkı</div><strong style={{ fontSize: 22, color: Math.abs((current?.temperature_2m ?? ecmwf.current.temperature_2m) - ecmwf.current.temperature_2m) >= 3 ? "#ffc47b" : "#a8e6c1" }}>{current ? (ecmwf.current.temperature_2m - current.temperature_2m > 0 ? "+" : "") + (ecmwf.current.temperature_2m - current.temperature_2m).toFixed(1) + "°" : "—"}</strong></div></div><div style={{ marginTop: 14, display: "grid", gap: 8 }}><strong style={{ fontSize: 13 }}>ECMWF önümüzdeki 7 gün</strong>{ecmwf.daily.time.map((date, i) => <div key={date} style={{ display: "grid", gridTemplateColumns: "minmax(62px,1fr) 30px minmax(60px,1fr) minmax(70px,1fr)", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,.06)", fontSize: 12 }}><span>{i === 0 ? "Bugün" : dayName(date)} <span style={muted}>{dateLabel(date)}</span></span><span>{weatherIcon(ecmwf.daily!.weather_code[i])}</span><span>{Math.round(ecmwf.daily!.temperature_2m_max[i])}° / {Math.round(ecmwf.daily!.temperature_2m_min[i])}°</span><span style={{ color: "#82caff", textAlign: "right" }}>Yağış %{ecmwf.daily!.precipitation_probability_max[i] ?? 0}</span></div>)}</div><p style={{ ...muted, fontSize: 10, lineHeight: 1.5, marginBottom: 0 }}>ECMWF modeli yaklaşık 6 saatte bir güncellenir. IFS HRES'in yerel çözünürlüğü 9 km'dir. Tahminler kesinlik değil model senaryosudur. Kaynak: Open-Meteo ECMWF API.</p></section>}
        {ecmwfError && <section style={{ ...panel, marginBottom: 18 }}><strong>ECMWF modeli şu an alınamadı</strong><p style={{ ...muted, fontSize: 12, marginBottom: 0 }}>{ecmwfError} Diğer hava durumu verileri çalışmaya devam ediyor.</p></section>}

        {daily && <section style={{ ...panel, marginBottom: 18 }}><h2 style={{ fontSize: 18, margin: "0 0 16px" }}>7 günlük tahmin</h2><div style={{ display: "grid", gap: 2 }}>{daily.time.map((date, i) => <div key={date} style={{ display: "grid", gridTemplateColumns: "minmax(68px,1fr) 34px minmax(58px,1fr) minmax(62px,1fr) minmax(55px,.9fr)", alignItems: "center", gap: 6, padding: "12px 2px", borderBottom: "1px solid rgba(255,255,255,.07)" }}><div><strong style={{ fontSize: 12 }}>{i === 0 ? "Bugün" : dayName(date)}</strong><div style={{ ...muted, fontSize: 10, marginTop: 3 }}>{dateLabel(date)}</div></div><span style={{ fontSize: 20 }}>{weatherIcon(daily.weather_code[i])}</span><span style={{ ...muted, fontSize: 11 }}>{weatherLabel(daily.weather_code[i])}</span><span style={{ fontSize: 12, textAlign: "right", whiteSpace: "nowrap" }}>{Math.round(daily.temperature_2m_max[i])}° <span style={muted}>/ {Math.round(daily.temperature_2m_min[i])}°</span></span><span style={{ color: "#79caff", fontSize: 11, textAlign: "right", whiteSpace: "nowrap" }}>💧 %{daily.precipitation_probability_max[i] ?? 0}</span></div>)}</div></section>}

        {daily && <section style={{ ...panel, marginBottom: 18 }}><h2 style={{ fontSize: 18, margin: "0 0 14px" }}>❄️ Kar takip merkezi</h2><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>{daily.time.slice(0, 3).map((date, i) => <div key={date} style={{ background: "rgba(106,184,233,.09)", borderRadius: 14, padding: 15 }}><div style={muted}>{i === 0 ? "Bugün" : dayName(date)}</div><div style={{ fontSize: 25, fontWeight: 800, marginTop: 8 }}>{daily.snowfall_sum[i] ?? 0} <span style={{ fontSize: 13, fontWeight: 500 }}>cm</span></div><div style={{ ...muted, fontSize: 12 }}>Tahmini kar yağışı</div></div>)}</div><p style={{ ...muted, fontSize: 12, lineHeight: 1.6, marginBottom: 0 }}>Kar tahmini atmosferik model verisidir. Yerdeki gerçek kar kalınlığı, rakım ve yerel koşullara göre farklılık gösterebilir.</p></section>}

        <section style={{ ...panel, marginBottom: 18, padding: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
            <div><h2 style={{ fontSize: 17, margin: 0 }}>🏔️ Türkiye’nin en karlı noktaları</h2><div style={{ ...muted, fontSize: 11, marginTop: 4 }}>Seçili yüksek rakımlı bölgeler · Canlı model verisi</div></div>
            <span style={{ color: "#9bdcff", fontSize: 10, fontWeight: 750 }}>30 DK’DA GÜNCELLENİR</span>
          </div>
          {snowPlacesLoading && !snowPlacesData.length ? <p style={{ ...muted, fontSize: 12 }}>Kar kalınlıkları yükleniyor…</p> : null}
          {snowPlacesError && <p style={{ color: "#ffb1b1", fontSize: 12 }}>{snowPlacesError}</p>}
          {snowPlacesData.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 8, marginTop: 12 }}>
            {snowPlacesData.slice(0, 10).map((item, index) => <div key={item.province} style={{ display: "flex", alignItems: "center", gap: 9, padding: "10px 9px", borderRadius: 12, background: "rgba(255,255,255,.045)", border: "1px solid rgba(148,181,220,.1)" }}>
              <div style={{ width: 22, height: 22, flex: "0 0 22px", display: "grid", placeItems: "center", borderRadius: 7, background: index < 3 ? "rgba(56,189,248,.18)" : "rgba(255,255,255,.07)", color: index < 3 ? "#9bdcff" : "#b9cce0", fontSize: 11, fontWeight: 800 }}>{index + 1}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: "block", fontSize: 12 }}>{item.province}</strong>
                <div style={{ ...muted, fontSize: 10 }}>{item.place}</div>
                <div style={{ color: "#d9f1ff", fontSize: 11, marginTop: 4 }}>❄ {item.depthCm.toFixed(0)} cm yerde</div>
                <div style={{ color: "#83caff", fontSize: 10, marginTop: 2 }}>24 saatte +{item.next24Cm.toFixed(1)} cm</div>
              </div>
            </div>)}
          </div>}
          <p style={{ ...muted, fontSize: 10, lineHeight: 1.5, margin: "11px 0 0" }}>Sıralama, seçilen dağ ve yüksek rakımlı noktalar için modelin tahmin ettiği kar örtüsüne göredir; resmî il geneli ölçümü değildir. Kar kalınlığı Open-Meteo tarafından tahmin edilir.</p>
        </section>

        <section style={{ ...panel, marginBottom: 18 }}>
          <div style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>🛰️ Samsun hareketli yağış radarı</h2>
            <div style={{ ...muted, fontSize: 11, marginTop: 5 }}>Samsun merkez odaklı · Son radar görüntülerini oynat</div>
          </div>
          <RadarMap />
        </section>

        <section style={{ ...panel, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 16 }}>
          <div><h2 style={{ fontSize: 16, margin: "0 0 8px" }}>🧭 Güvenli yolculuk</h2><p style={{ ...muted, fontSize: 12, lineHeight: 1.6, margin: 0 }}>Yağış, sis ve buzlanmada hızınızı düşürün. Yola çıkmadan önce resmî uyarıları kontrol edin.</p></div>
          <div><h2 style={{ fontSize: 16, margin: "0 0 8px" }}>📞 Acil durum</h2><p style={{ ...muted, fontSize: 12, lineHeight: 1.6, margin: 0 }}>Hayati tehlike, kaza veya kurtarma ihtiyacında 112 Acil Çağrı Merkezi'ni arayın.</p><a href="tel:112" style={{ display: "inline-block", marginTop: 9, color: "#ff9da4", fontWeight: 800, textDecoration: "none" }}>112'yi ara ↗</a></div>
          <div><h2 style={{ fontSize: 16, margin: "0 0 8px" }}>📢 Resmî kaynaklar</h2><p style={{ ...muted, fontSize: 12, lineHeight: 1.6, margin: 0 }}><a href="https://www.mgm.gov.tr/" target="_blank" rel="noreferrer" style={{ color: "#79caff" }}>Meteoroloji Genel Müdürlüğü</a><br/><a href="https://www.afad.gov.tr/" target="_blank" rel="noreferrer" style={{ color: "#79caff" }}>AFAD</a></p></div>
        </section>
        <footer style={{ ...muted, fontSize: 11, textAlign: "center", marginTop: 24 }}>Samsun Merkez Net • Tahminler bilgilendirme amaçlıdır, resmî uyarı niteliği taşımaz.</footer>
      </div>
    </main>
  );
}
