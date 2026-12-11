import { useEffect, useState } from 'react';
import { CloudSun } from 'lucide-react';
interface Weather {
  temperature: number;
  at: number;
  time: string;
}
function stored(): Weather | null {
  try {
    const x = JSON.parse(localStorage.getItem('flow-weather') || 'null');
    return typeof x?.temperature === 'number' && typeof x?.at === 'number' ? x : null;
  } catch {
    return null;
  }
}
export function Weather() {
  const [weather, setWeather] = useState(stored);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const load = async () => {
      const previous = stored();
      if (previous && Date.now() - previous.at < 900000) return;
      try {
        const timeout = setTimeout(() => controller.abort(), 5000);
        let response: Response;
        try {
          response = await fetch(
            'https://api.open-meteo.com/v1/forecast?latitude=46.5547&longitude=15.6459&current=temperature_2m&timezone=Europe%2FLjubljana',
            { signal: controller.signal },
          );
        } finally {
          clearTimeout(timeout);
        }
        if (!response.ok) return;
        const data = await response.json();
        if (typeof data.current?.temperature_2m !== 'number') return;
        const result = {
          temperature: data.current.temperature_2m,
          at: Date.now(),
          time: String(data.current.time),
        };
        if (!cancelled) {
          localStorage.setItem('flow-weather', JSON.stringify(result));
          setWeather(result);
        }
      } catch {}
    };
    void load();
    const timer = setInterval(() => void load(), 900000);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  return (
    <a
      className="weather-link"
      href="https://open-meteo.com/"
      target="_blank"
      rel="noreferrer"
      title="Météo de Maribor · source Open-Meteo"
    >
      <CloudSun size={16} />
      {weather
        ? `${Math.round(weather.temperature)} °C${Date.now() - weather.at > 900000 ? ' · dernière mesure' : ''}`
        : 'Météo indisponible'}
      <small>Open-Meteo</small>
    </a>
  );
}
