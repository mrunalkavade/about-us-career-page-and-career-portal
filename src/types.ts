export type FieldValueType = 'string' | 'number' | 'boolean' | 'json';

export interface FormFieldItem {
  id: string;
  key: string;
  value: string;
  type: FieldValueType;
}

export interface SavedEndpoint {
  id: string;
  name: string;
  url: string;
  sheetName: string;
  existingHeaders: string[];
  lastCheckedAt?: string;
  lastStatus?: 'active' | 'error';
  lastMessage?: string;
}

export type PayloadMode = 'form' | 'json' | 'csv';
export type ContentTypeMode = 'json' | 'form';
export type ActiveView = 'send' | 'preview' | 'script' | 'logs';

export interface ProxyResponse {
  ok: boolean;
  statusCode?: number;
  statusText?: string;
  latencyMs?: number;
  contentType?: string;
  redirectHops?: number;
  finalHost?: string;
  parsedJson?: Record<string, unknown> | null;
  rawBody?: string;
  hint?: string;
  error?: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  endpointName: string;
  endpointUrl: string;
  method: 'GET' | 'POST';
  contentType: ContentTypeMode;
  ok: boolean;
  statusCode?: number;
  latencyMs?: number;
  rowsAdded?: number;
  payloadSummary: string;
  requestPayload: unknown;
  responseBody: unknown;
  errorMessage?: string;
}

export interface SimulatedCell {
  header: string;
  rawValue: unknown;
  sanitizedValue: string | number | boolean;
  wasFormulaEscaped: boolean;
  wasObjectSerialized: boolean;
  wasAutoTimestamp: boolean;
  isNewColumn: boolean;
}

export interface SimulationResult {
  existingHeaders: string[];
  finalHeaders: string[];
  addedHeaders: string[];
  rows: SimulatedCell[][];
  timestampIndex: number;
  escapedCount: number;
  serializedCount: number;
  recordCount: number;
}
