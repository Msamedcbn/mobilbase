const LABELS: Record<number, string> = {
  0: "açık", 1: "az bulutlu", 2: "parçalı bulutlu", 3: "kapalı", 45: "sisli", 48: "sisli",
  51: "çisenti", 53: "çisenti", 55: "çisenti", 61: "yağmurlu", 63: "yağmurlu", 65: "kuvvetli yağmur",
  71: "kar yağışlı", 73: "kar yağışlı", 75: "yoğun kar", 80: "sağanak", 81: "sağanak", 82: "kuvvetli sağanak",
  95: "fırtına", 96: "dolulu fırtına", 99: "dolulu fırtına",
};
const URL = "https://api.open-meteo.com/v1/forecast?latitude=41.0082&longitude=28.9784&current=temperature_2m,weather_code&timezone=auto";
const HALF_HOUR = 30 * 60_000;
let cached = { at: 0, text: "" };

async function currentWeather(): Promise<string> {
  if (Date.now() - cached.at < HALF_HOUR) return cached.text;
  let text = "";
  try {
    const res = await fetch(URL, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    const current = res.ok ? (await res.json())?.current : null;
    if (typeof current?.temperature_2m === "number") {
      text = [`İstanbul ${Math.round(current.temperature_2m)}°`, LABELS[current.weather_code]].filter(Boolean).join(", ");
    }
  } catch {
    // Hava durumu yan bilgi; servis yanıt vermezse satır boş kalır.
  }
  cached = { at: Date.now(), text };
  return text;
}

/** Sayfayı bekletmemesi için Suspense içinde kullanılır. */
export async function Weather() {
  const text = await currentWeather();
  return text ? <span>{text}</span> : null;
}
