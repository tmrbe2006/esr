
export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
  RESPONDER = 'responder'
}

export interface User {
  id: string;
  name: string;
  username: string;
  password?: string;
  role: UserRole;
  department?: string;
  jobTitle?: string;
  country?: string; // Added field for login country
  ip?: string; // Added field for IP Address
  lastLocation?: { lat: number; lng: number; timestamp: number };
  deviceInfo?: {
    type: 'mobile' | 'desktop' | 'tablet';
    model: string; // e.g. "iPhone", "Samsung S21", "Windows PC"
    browser: string; // e.g. "Chrome", "Safari"
  };
}

export interface LoginLog {
  id: string;
  userId: string;
  userName: string;
  loginTime: number;
  logoutTime?: number;
  ip?: string;
  device?: string;
}

export interface JobTitle {
  id: string;
  job_name: string;
  description: string;
}

export interface EmergencyType {
  id: string;
  type_name: string;
  description: string;
  severity_level: 'High' | 'Medium' | 'Low';
  alert_color: string; // hex code
  default_procedures: string;
  sound?: string; // Optional legacy field
}

export interface Location {
  id: string;
  name: string; // maps to location_name
  floor_number: string;
  coords: { lat: number; lng: number }; // maps to coordinates
}

export enum EmergencyStatus {
  ACTIVE = 'active',
  CLOSED = 'closed'
}

export interface Emergency {
  id: string;
  typeId: string;
  typeName: string;
  locationId: string;
  locationName: string;
  notes?: string;
  createdBy: string; // user id
  creatorName: string;
  createdAt: number; // timestamp
  status: EmergencyStatus;
  responders: string[]; // array of user names or ids
  closedAt?: number;
  closedBy?: string;
  aiReport?: string;
  escalated?: boolean; // New field for escalation status
}

export interface Settings {
  darkMode: boolean;
  language: 'en' | 'ar';
  doNotDisturb: {
    enabled: boolean;
    start: string; // "22:00"
    end: string;   // "07:00"
  };
  themeColor: string;
}

export interface Stats {
  totalCases: number;
  activeCases: number;
  avgResponseTime: number; // in seconds
  personalResponses: number;
  personalOpened: number;
}

export type OfflineActionType = 'CREATE_EMERGENCY' | 'RESPOND' | 'CLOSE' | 'ESCALATE' | 'UPDATE_REPORT';

export interface OfflineAction {
  id: string; // UUID
  type: OfflineActionType;
  payload: any;
  timestamp: number;
}