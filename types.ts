
export enum ResourceType {
  SPECIALIST = 'SPECIALIST',
  REHAB = 'REHAB',
  SUPPORT = 'SUPPORT',
  NUTRITION = 'NUTRITION'
}

/** The map/directory can be filtered to one category or show everything. */
export type ResourceFilter = ResourceType | 'ALL';

export enum SubmissionStatus {
  APPROVED = 'APPROVED',
  PENDING = 'PENDING',
  REJECTED = 'REJECTED'
}

export interface Resource {
  id: string;
  name: string;
  address: string;
  city: string;
  state?: string;
  zip: string;
  lat: number;
  lng: number;
  type: ResourceType;
  description: string;
  imageUrl?: string;
  phone?: string;
  url?: string;
  status: SubmissionStatus;
  isExternal?: boolean; 
}

export interface ClinicalTrial {
  title: string;
  url: string;
  status: string;
  conditions: string;
  interventions: string;
  sex: string;
  age: string;
  startDate: string;
  completionDate: string;
  locations: string;
}

export interface Treatment {
  name: string;
  type: string;
  frequency: string;
  url: string;
  description: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  date: string;
  aiSummary?: string; 
}

export interface ZipCodeData {
  zip: string;
  lat: number;
  lng: number;
}

export interface AppConfig {
  externalCsvUrl: string;
  lastSync?: string;
}