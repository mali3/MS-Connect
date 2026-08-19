/**
 * Thin client for the server's AI endpoints.
 *
 * These calls used to run in the browser with `new GoogleGenAI({ apiKey: process.env.API_KEY })`,
 * and vite inlined that key into the published bundle — anyone could read it from
 * devtools. The key now lives only on the server (see /api/ai/* in server.ts).
 */

const postJson = async <T>(url: string, body: unknown): Promise<T | null> => {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      console.warn(`[GeminiService] ${url} responded ${response.status}`);
      return null;
    }
    return (await response.json()) as T;
  } catch (error) {
    console.warn(`[GeminiService] ${url} failed:`, error);
    return null;
  }
};

export const GeminiService = {
  summarizeMessage: async (messageContent: string): Promise<string> => {
    const data = await postJson<{ summary?: string }>('/api/ai/summarize', { message: messageContent });
    return data?.summary?.trim() || 'Summary unavailable — the AI service is not configured or could not be reached.';
  },

  getZipCoordinates: async (zip: string): Promise<{ lat: number; lng: number } | null> => {
    const data = await postJson<{ lat?: number; lng?: number }>('/api/ai/geocode-zip', { zip });
    if (typeof data?.lat === 'number' && typeof data?.lng === 'number') {
      return { lat: data.lat, lng: data.lng };
    }
    return null;
  },
};
