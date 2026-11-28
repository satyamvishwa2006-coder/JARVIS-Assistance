import { useState } from 'react';
import { CloudSun, Droplets, Search, Wind } from 'lucide-react';
import type { WeatherData } from '../types/jarvis';

interface WeatherPanelProps {
  weather: WeatherData | null;
  loading: boolean;
  onLookup: (city: string) => void;
}

export function WeatherPanel({ weather, loading, onLookup }: WeatherPanelProps) {
  const [cityInput, setCityInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityInput.trim()) return;
    onLookup(cityInput.trim());
  };

  return (
    <div className="hud-panel p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <CloudSun className="w-4 h-4 text-cyan-400" />
        <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Live Weather</h2>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5 mb-3">
        <input
          type="text"
          value={cityInput}
          onChange={(e) => setCityInput(e.target.value)}
          placeholder="Enter city (e.g. Mumbai)..."
          className="flex-1 bg-slate-900/80 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={loading || !cityInput.trim()}
          aria-label="Check weather"
          className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40 transition"
        >
          <Search className="w-4 h-4" />
        </button>
      </form>

      {loading ? (
        <p className="text-xs font-mono text-cyan-300 animate-pulse py-3 text-center">
          Fetching live meteorological data...
        </p>
      ) : weather && weather.ok ? (
        <div className="space-y-2 text-xs font-mono">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-cyan-200">
              {weather.city}, {weather.country}
            </span>
            <span className="text-xl font-bold text-cyan-300">{weather.temperature_c}°C</span>
          </div>
          <p className="text-slate-300">
            {weather.condition} • Feels like {weather.feels_like_c}°C
          </p>
          <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-cyan-500/15">
            <span className="flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-cyan-400" />
              {weather.humidity_percent}%
            </span>
            <span className="flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-cyan-400" />
              {weather.wind_speed_kmh} km/h
            </span>
          </div>
        </div>
      ) : weather && weather.error ? (
        <p className="text-xs font-mono text-red-300 py-2">{weather.error}</p>
      ) : (
        <p className="text-xs font-mono text-slate-500 py-2">
          Enter a city or ask JARVIS “What’s the weather in Delhi?”
        </p>
      )}
    </div>
  );
}

