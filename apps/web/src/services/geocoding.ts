import { useLanguageStore } from '../store/useLanguageStore';

const BASE = 'https://nominatim.openstreetmap.org';

/** The language names are asked in, so one address does not mix Arabic and Latin script. */
const language = () => {
  const lang = useLanguageStore.getState().language;
  return lang === 'ar' ? 'ar' : lang === 'en' ? 'en' : 'fr';
};

/** "Street, area, city" for a point, or null when the lookup fails. */
export async function addressAt(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(
      `${BASE}/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=${language()}`,
    );
    const data = await res.json();
    if (!data?.display_name) return null;
    const a = data.address ?? {};
    const parts = [a.road, a.suburb || a.neighbourhood, a.city || a.town || a.state].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : String(data.display_name).split(',').slice(0, 3).join(',');
  } catch {
    return null;
  }
}

/** Where a typed address is, in Tunisia; null when it is not found. */
export async function pointOf(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(
      `${BASE}/search?format=json&limit=1&countrycodes=tn&q=${encodeURIComponent(address)}&accept-language=${language()}`,
    );
    const [first] = await res.json();
    return first ? { lat: Number(first.lat), lng: Number(first.lon) } : null;
  } catch {
    return null;
  }
}
