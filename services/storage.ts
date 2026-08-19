import { AppConfig, ContactMessage, Resource } from '../types';
import { INITIAL_MESSAGES, INITIAL_RESOURCES, SPECIALISTS_LIVE_CSV_URL } from '../constants';

const RESOURCES_KEY = 'ms_resources_data';
const MESSAGES_KEY = 'ms_messages_data';
const CONFIG_KEY = 'ms_app_config';
const DEFAULT_CSV_URL = SPECIALISTS_LIVE_CSV_URL;

/**
 * localStorage can be unavailable (Safari private mode, disabled cookies, SSR)
 * and its contents can be corrupt. Every access goes through these helpers so a
 * bad value degrades to the fallback instead of throwing during render.
 */
const readJson = <T>(key: string, fallback: T): T => {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch (error) {
    console.warn(`[StorageService] Could not read "${key}", resetting it:`, error);
    try {
      localStorage.removeItem(key);
    } catch {
      /* nothing else we can do */
    }
    return fallback;
  }
};

const writeJson = (key: string, value: unknown): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Most commonly a QuotaExceededError; the app stays usable without persistence.
    console.warn(`[StorageService] Could not write "${key}":`, error);
  }
};

const asArray = <T>(value: unknown, fallback: T[]): T[] => (Array.isArray(value) ? (value as T[]) : fallback);

export const StorageService = {
  getConfig: (): AppConfig => {
    const parsed = readJson<Partial<AppConfig> | null>(CONFIG_KEY, null);
    if (!parsed || typeof parsed !== 'object') {
      const defaultConfig: AppConfig = { externalCsvUrl: DEFAULT_CSV_URL };
      writeJson(CONFIG_KEY, defaultConfig);
      return defaultConfig;
    }
    // Migrate configs still pointing at the retired sheet.
    if (!parsed.externalCsvUrl || parsed.externalCsvUrl.includes('2PACX-1vSoXlSlzr7G')) {
      parsed.externalCsvUrl = DEFAULT_CSV_URL;
      writeJson(CONFIG_KEY, parsed);
    }
    return parsed as AppConfig;
  },

  saveConfig: (config: AppConfig) => writeJson(CONFIG_KEY, config),

  getResources: (): Resource[] => {
    const stored = readJson<unknown>(RESOURCES_KEY, null);
    if (stored === null) {
      writeJson(RESOURCES_KEY, INITIAL_RESOURCES);
      return [...INITIAL_RESOURCES];
    }
    // Drop entries that lost the fields the map depends on.
    return asArray<Resource>(stored, []).filter(
      (r) => r && typeof r.id === 'string' && Number.isFinite(r.lat) && Number.isFinite(r.lng),
    );
  },

  saveResource: (resource: Resource) => {
    const resources = StorageService.getResources();
    const existingIndex = resources.findIndex((r) => r.id === resource.id);
    if (existingIndex >= 0) {
      resources[existingIndex] = resource;
    } else {
      resources.push(resource);
    }
    writeJson(RESOURCES_KEY, resources);
  },

  deleteResource: (id: string) => {
    writeJson(
      RESOURCES_KEY,
      StorageService.getResources().filter((r) => r.id !== id),
    );
  },

  getMessages: (): ContactMessage[] => {
    const stored = readJson<unknown>(MESSAGES_KEY, null);
    if (stored === null) {
      writeJson(MESSAGES_KEY, INITIAL_MESSAGES);
      return [...INITIAL_MESSAGES];
    }
    return asArray<ContactMessage>(stored, []).filter((m) => m && typeof m.id === 'string');
  },

  saveMessage: (message: ContactMessage) => {
    const messages = StorageService.getMessages();
    messages.push(message);
    writeJson(MESSAGES_KEY, messages);
  },

  updateMessage: (message: ContactMessage) => {
    const messages = StorageService.getMessages();
    const index = messages.findIndex((m) => m.id === message.id);
    if (index >= 0) {
      messages[index] = message;
      writeJson(MESSAGES_KEY, messages);
    }
  },
};
