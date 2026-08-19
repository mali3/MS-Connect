import { Resource, ContactMessage, SubmissionStatus, AppConfig } from '../types';
import { INITIAL_RESOURCES, INITIAL_MESSAGES, SPECIALISTS_LIVE_CSV_URL } from '../constants';

const RESOURCES_KEY = 'ms_resources_data';
const MESSAGES_KEY = 'ms_messages_data';
const CONFIG_KEY = 'ms_app_config';
const DEFAULT_CSV_URL = SPECIALISTS_LIVE_CSV_URL;

export const StorageService = {
  getConfig: (): AppConfig => {
    const data = localStorage.getItem(CONFIG_KEY);
    if (!data) {
      const defaultConfig = { externalCsvUrl: DEFAULT_CSV_URL };
      localStorage.setItem(CONFIG_KEY, JSON.stringify(defaultConfig));
      return defaultConfig;
    }
    const parsed = JSON.parse(data);
    if (!parsed.externalCsvUrl || parsed.externalCsvUrl.includes('2PACX-1vSoXlSlzr7G')) {
      parsed.externalCsvUrl = DEFAULT_CSV_URL;
      localStorage.setItem(CONFIG_KEY, JSON.stringify(parsed));
    }
    return parsed;
  },

  saveConfig: (config: AppConfig) => {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  },

  getResources: (): Resource[] => {
    const data = localStorage.getItem(RESOURCES_KEY);
    if (!data) {
      localStorage.setItem(RESOURCES_KEY, JSON.stringify(INITIAL_RESOURCES));
      return INITIAL_RESOURCES;
    }
    return JSON.parse(data);
  },

  saveResource: (resource: Resource) => {
    const resources = StorageService.getResources();
    const existingIndex = resources.findIndex(r => r.id === resource.id);
    if (existingIndex >= 0) {
      resources[existingIndex] = resource;
    } else {
      resources.push(resource);
    }
    localStorage.setItem(RESOURCES_KEY, JSON.stringify(resources));
  },

  deleteResource: (id: string) => {
    const resources = StorageService.getResources();
    const filtered = resources.filter(r => r.id !== id);
    localStorage.setItem(RESOURCES_KEY, JSON.stringify(filtered));
  },

  getMessages: (): ContactMessage[] => {
    const data = localStorage.getItem(MESSAGES_KEY);
    if (!data) {
      localStorage.setItem(MESSAGES_KEY, JSON.stringify(INITIAL_MESSAGES));
      return INITIAL_MESSAGES;
    }
    return JSON.parse(data);
  },

  saveMessage: (message: ContactMessage) => {
    const messages = StorageService.getMessages();
    messages.push(message);
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
  },

  updateMessage: (message: ContactMessage) => {
    const messages = StorageService.getMessages();
    const index = messages.findIndex(m => m.id === message.id);
    if (index >= 0) {
      messages[index] = message;
      localStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
    }
  }
};