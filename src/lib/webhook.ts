import type {FormFieldItem, LogEntry, SavedEndpoint, SimulationResult, SimulatedCell} from '../types';

export const DEFAULT_APPS_SCRIPT_SHEET_NAME = '';
export const DEFAULT_LOCK_TIMEOUT_MS = 10000;

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function isValidAppsScriptUrl(rawUrl: string): {valid: boolean; message?: string} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {valid: false, message: 'Enter your deployed Google Apps Script Web App URL.'};
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {valid: false, message: 'That does not look like a valid URL.'};
  }
  if (parsed.protocol !== 'https:') {
    return {valid: false, message: 'URL must use https://.'};
  }
  if (parsed.hostname.toLowerCase() !== 'script.google.com') {
    return {valid: false, message: 'Host must be script.google.com.'};
  }
  if (!parsed.pathname.startsWith('/macros/s/')) {
    return {
      valid: false,
      message: 'Use the deployed Web App URL starting with /macros/s/ and ending in /exec.',
    };
  }
  if (parsed.pathname.endsWith('/dev')) {
    return {
      valid: false,
      message: 'This looks like a /dev test URL. Use the deployed /exec URL for external requests.',
    };
  }
  return {valid: true};
}

export function sanitizeCellValue(value: unknown): {
  sanitized: string | number | boolean;
  wasFormulaEscaped: boolean;
  wasObjectSerialized: boolean;
} {
  if (value === null || value === undefined) {
    return {sanitized: '', wasFormulaEscaped: false, wasObjectSerialized: false};
  }
  if (typeof value === 'object') {
    return {
      sanitized: JSON.stringify(value),
      wasFormulaEscaped: false,
      wasObjectSerialized: true,
    };
  }
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
    return {
      sanitized: `'${value}`,
      wasFormulaEscaped: true,
      wasObjectSerialized: false,
    };
  }
  return {
    sanitized: value as string | number | boolean,
    wasFormulaEscaped: false,
    wasObjectSerialized: false,
  };
}

/**
 * Mirrors the exact Apps Script doPost header resolution and cell sanitization logic.
 */
export function simulateWebhookWrite(
  rawPayload: unknown,
  initialHeaders: string[],
): SimulationResult {
  const inputArray = Array.isArray(rawPayload)
    ? rawPayload
    : rawPayload !== undefined && rawPayload !== null
      ? [rawPayload]
      : [];

  const records: Record<string, unknown>[] = inputArray.map((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return item as Record<string, unknown>;
    }
    return {value: item};
  });

  const cleanInitial = initialHeaders.map((h) => h.trim()).filter(Boolean);
  const headers = [...cleanInitial];
  const addedHeaders: string[] = [];

  if (headers.length === 0) {
    headers.push('Timestamp');
    addedHeaders.push('Timestamp');
  }

  const headerIndex: Record<string, number> = {};
  headers.forEach((header, idx) => {
    const normalized = header.trim().toLowerCase();
    if (normalized && !(normalized in headerIndex)) {
      headerIndex[normalized] = idx;
    }
  });

  records.forEach((record) => {
    Object.keys(record).forEach((key) => {
      const normalized = key.trim().toLowerCase();
      if (!normalized) return;
      if (!(normalized in headerIndex)) {
        headerIndex[normalized] = headers.length;
        headers.push(key);
        addedHeaders.push(key);
      }
    });
  });

  const timestampIndex = 'timestamp' in headerIndex ? headerIndex['timestamp'] : -1;
  const nowDisplay = new Date().toISOString();
  const initialSet = new Set(cleanInitial.map((h) => h.trim().toLowerCase()));

  let escapedCount = 0;
  let serializedCount = 0;

  const rows: SimulatedCell[][] = records.map((record) => {
    const row: SimulatedCell[] = headers.map((header) => ({
      header,
      rawValue: '',
      sanitizedValue: '',
      wasFormulaEscaped: false,
      wasObjectSerialized: false,
      wasAutoTimestamp: false,
      isNewColumn: !initialSet.has(header.trim().toLowerCase()),
    }));

    Object.keys(record).forEach((key) => {
      const normalized = key.trim().toLowerCase();
      if (normalized in headerIndex) {
        const idx = headerIndex[normalized];
        const raw = record[key];
        const result = sanitizeCellValue(raw);
        if (result.wasFormulaEscaped) escapedCount += 1;
        if (result.wasObjectSerialized) serializedCount += 1;
        row[idx] = {
          header: headers[idx],
          rawValue: raw,
          sanitizedValue: result.sanitized,
          wasFormulaEscaped: result.wasFormulaEscaped,
          wasObjectSerialized: result.wasObjectSerialized,
          wasAutoTimestamp: false,
          isNewColumn: !initialSet.has(headers[idx].trim().toLowerCase()),
        };
      }
    });

    if (timestampIndex !== -1 && row[timestampIndex].sanitizedValue === '') {
      row[timestampIndex] = {
        ...row[timestampIndex],
        rawValue: nowDisplay,
        sanitizedValue: nowDisplay,
        wasAutoTimestamp: true,
      };
    }

    return row;
  });

  return {
    existingHeaders: cleanInitial,
    finalHeaders: headers,
    addedHeaders,
    rows,
    timestampIndex,
    escapedCount,
    serializedCount,
    recordCount: records.length,
  };
}

export function buildPayloadFromFields(fields: FormFieldItem[]): {
  payload: Record<string, unknown>;
  error?: string;
} {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const key = field.key.trim();
    if (!key) continue;
    if (field.type === 'number') {
      const num = Number(field.value);
      if (field.value.trim() !== '' && Number.isNaN(num)) {
        return {payload, error: `Field "${key}" must be a valid number.`};
      }
      payload[key] = field.value.trim() === '' ? '' : num;
    } else if (field.type === 'boolean') {
      const lower = field.value.trim().toLowerCase();
      payload[key] = lower === 'true' || lower === '1' || lower === 'yes';
    } else if (field.type === 'json') {
      if (!field.value.trim()) {
        payload[key] = null;
      } else {
        try {
          payload[key] = JSON.parse(field.value);
        } catch {
          return {payload, error: `Field "${key}" contains invalid JSON.`};
        }
      }
    } else {
      payload[key] = field.value;
    }
  }
  return {payload};
}

export function parseCsvToRecords(csvText: string): {
  records: Record<string, string>[];
  headers: string[];
  error?: string;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return {records: [], headers: [], error: 'Paste at least a header row and one data row.'};
  }

  const splitCsvLine = (line: string): string[] => {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    values.push(current.trim());
    return values;
  };

  const headers = splitCsvLine(lines[0]).filter(Boolean);
  if (headers.length === 0) {
    return {records: [], headers: [], error: 'First row must contain column headers.'};
  }

  if (lines.length === 1) {
    return {records: [], headers, error: 'Add at least one data row beneath the header row.'};
  }

  const records = lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = cols[idx] ?? '';
    });
    return obj;
  });

  return {records, headers};
}

export function generateAppsScriptCode(
  sheetName: string,
  lockTimeoutMs = DEFAULT_LOCK_TIMEOUT_MS,
): string {
  const escapedSheetName = sheetName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeTimeout = Math.max(1000, Math.min(30000, Math.round(lockTimeoutMs) || 10000));

  return `// Optional: set a dedicated tab name (e.g. 'Submissions' or 'Exports').
// Leave empty ('') to write to the first tab of the spreadsheet.
const SHEET_NAME = '${escapedSheetName}';

function doGet() {
  return jsonResponse({
    ok: true,
    status: 'success',
    message: 'Webhook is active'
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(${safeTimeout});

    let payload;
    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else if (e && e.parameter && Object.keys(e.parameter).length > 0) {
      payload = e.parameter;
    } else {
      return jsonResponse({
        ok: false,
        status: 'error',
        error: 'Empty request body'
      });
    }

    const records = (Array.isArray(payload) ? payload : [payload]).map(function (item) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        return item;
      }
      return { value: item };
    });

    if (records.length === 0) {
      return jsonResponse({
        ok: true,
        status: 'success',
        rowsAdded: 0
      });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = SHEET_NAME
      ? ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME)
      : ss.getSheets()[0];

    const lastCol = sheet.getLastColumn();
    const headers = lastCol > 0
      ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String)
      : [];
    let headersUpdated = false;

    if (headers.length === 0) {
      headers.push('Timestamp');
      headersUpdated = true;
    }

    const headerIndex = {};
    headers.forEach(function (header, idx) {
      const normalized = header.trim().toLowerCase();
      if (normalized && !(normalized in headerIndex)) {
        headerIndex[normalized] = idx;
      }
    });

    records.forEach(function (record) {
      Object.keys(record).forEach(function (key) {
        const normalized = key.trim().toLowerCase();
        if (!normalized) return;
        if (!(normalized in headerIndex)) {
          headerIndex[normalized] = headers.length;
          headers.push(key);
          headersUpdated = true;
        }
      });
    });

    if (headersUpdated) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }

    const timestampIdx = 'timestamp' in headerIndex ? headerIndex['timestamp'] : -1;
    const now = new Date();

    const rows = records.map(function (record) {
      const row = new Array(headers.length).fill('');
      Object.keys(record).forEach(function (key) {
        const normalized = key.trim().toLowerCase();
        if (normalized in headerIndex) {
          row[headerIndex[normalized]] = sanitizeCell(record[key]);
        }
      });
      if (timestampIdx !== -1 && row[timestampIdx] === '') {
        row[timestampIdx] = now;
      }
      return row;
    });

    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);

    return jsonResponse({
      ok: true,
      status: 'success',
      rowsAdded: rows.length
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      status: 'error',
      error: err && err.message ? err.message : String(err)
    });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}

function sanitizeCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  if (typeof value === 'string' && /^[=+\\-@\\t\\r]/.test(value)) {
    return "'" + value;
  }
  return value;
}

function jsonResponse(body) {
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}`;
}

export function generateCurlSnippet(
  url: string,
  payload: unknown,
  contentType: 'json' | 'form',
): string {
  const safeUrl = url.trim() || 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
  if (contentType === 'form') {
    const params = new URLSearchParams();
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      Object.entries(payload as Record<string, unknown>).forEach(([k, v]) => {
        params.append(k, typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? ''));
      });
    } else {
      params.append('value', String(payload ?? ''));
    }
    return `curl -L -X POST "${safeUrl}" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  --data-urlencode '${params.toString().replace(/'/g, "'\\''")}'`;
  }

  const bodyStr = JSON.stringify(payload, null, 2).replace(/'/g, "'\\''");
  return `curl -L -X POST "${safeUrl}" \\
  -H "Content-Type: text/plain;charset=UTF-8" \\
  -d '${bodyStr}'`;
}

export function generateFetchSnippet(
  url: string,
  payload: unknown,
  contentType: 'json' | 'form',
): string {
  const safeUrl = url.trim() || 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
  if (contentType === 'form') {
    return `const formData = new URLSearchParams(${JSON.stringify(
      payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {value: payload},
      null,
      2,
    )});

const response = await fetch('${safeUrl}', {
  method: 'POST',
  body: formData,
});

const result = await response.json();
console.log(result);`;
  }

  return `const response = await fetch('${safeUrl}', {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
  body: JSON.stringify(${JSON.stringify(payload, null, 2)}),
});

const result = await response.json();
console.log(result);`;
}

export function generatePythonSnippet(
  url: string,
  payload: unknown,
  contentType: 'json' | 'form',
): string {
  const safeUrl = url.trim() || 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
  if (contentType === 'form') {
    return `import requests

url = "${safeUrl}"
data = ${JSON.stringify(
      payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {value: payload},
      null,
      4,
    )}

response = requests.post(url, data=data, allow_redirects=True)
print(response.json())`;
  }

  return `import requests

url = "${safeUrl}"
payload = ${JSON.stringify(payload, null, 4)}

response = requests.post(url, json=payload, allow_redirects=True)
print(response.json())`;
}

export function exportLogsToCsv(logs: LogEntry[]): string {
  const headers = [
    'Timestamp',
    'Endpoint Name',
    'Method',
    'Format',
    'Status',
    'HTTP Code',
    'Rows Added',
    'Latency (ms)',
    'Payload Summary',
    'Error',
  ];

  const escapeCsv = (val: unknown): string => {
    const raw = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const rows = logs.map((log) =>
    [
      log.timestamp,
      log.endpointName,
      log.method,
      log.contentType,
      log.ok ? 'Success' : 'Error',
      log.statusCode ?? '',
      log.rowsAdded ?? '',
      log.latencyMs ?? '',
      log.payloadSummary,
      log.errorMessage ?? '',
    ]
      .map(escapeCsv)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

export const SAMPLE_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  fields: FormFieldItem[];
  batchJson: Record<string, unknown>[];
  csv: string;
}> = [
  {
    id: 'contact',
    label: 'Lead Inquiry',
    description: 'Single contact submission with metadata',
    fields: [
      {id: 'f1', key: 'name', value: 'Aarav Mehta', type: 'string'},
      {id: 'f2', key: 'email', value: 'aarav@example.org', type: 'string'},
      {id: 'f3', key: 'company', value: 'Northstar Labs', type: 'string'},
      {id: 'f4', key: 'source', value: 'Website Form', type: 'string'},
      {id: 'f5', key: 'subscribed', value: 'true', type: 'boolean'},
    ],
    batchJson: [
      {name: 'Aarav Mehta', email: 'aarav@example.org', company: 'Northstar Labs', source: 'Website Form'},
      {name: 'Priya Nair', email: 'priya@example.org', company: 'Cedar Analytics', source: 'Referral'},
      {name: 'David Kim', email: 'david@example.org', company: 'Harbor Logistics', source: 'Event Booth'},
    ],
    csv: `name,email,company,source\nAarav Mehta,aarav@example.org,Northstar Labs,Website Form\nPriya Nair,priya@example.org,Cedar Analytics,Referral\nDavid Kim,david@example.org,Harbor Logistics,Event Booth`,
  },
  {
    id: 'orders',
    label: 'Order Export',
    description: 'Nested items object serialized automatically',
    fields: [
      {id: 'o1', key: 'orderId', value: 'ORD-1042', type: 'string'},
      {id: 'o2', key: 'customer', value: 'Maya Lin', type: 'string'},
      {id: 'o3', key: 'total', value: '149.50', type: 'number'},
      {id: 'o4', key: 'items', value: '[{"sku":"KB-01","qty":1},{"sku":"MS-04","qty":2}]', type: 'json'},
      {id: 'o5', key: 'paid', value: 'true', type: 'boolean'},
    ],
    batchJson: [
      {orderId: 'ORD-1042', customer: 'Maya Lin', total: 149.5, items: [{sku: 'KB-01', qty: 1}], paid: true},
      {orderId: 'ORD-1043', customer: 'Rohan Joshi', total: 89.0, items: [{sku: 'HUB-2', qty: 1}], paid: false},
    ],
    csv: `orderId,customer,total,paid\nORD-1042,Maya Lin,149.50,true\nORD-1043,Rohan Joshi,89.00,false`,
  },
  {
    id: 'safety',
    label: 'Formula Safety Test',
    description: 'Verify formula injection escaping with leading = + - @',
    fields: [
      {id: 's1', key: 'name', value: 'Formula Check', type: 'string'},
      {id: 's2', key: 'formulaInput', value: '=SUM(A1:A10)', type: 'string'},
      {id: 's3', key: 'phone', value: '+1-555-0199', type: 'string'},
      {id: 's4', key: 'handle', value: '@sheetbridge', type: 'string'},
      {id: 's5', key: 'adjustment', value: '-420', type: 'string'},
    ],
    batchJson: [
      {name: 'Formula Check', formulaInput: '=IMPORTXML("https://example.com","//a")', phone: '+1-555-0199', handle: '@sheetbridge'},
    ],
    csv: `name,formulaInput,phone,handle\nFormula Check,=SUM(A1:A10),+1-555-0199,@sheetbridge`,
  },
];

export const DEFAULT_ENDPOINT: SavedEndpoint = {
  id: 'default',
  name: 'Primary Sheet Webhook',
  url: '',
  sheetName: '',
  existingHeaders: ['Timestamp', 'Name', 'Email'],
};
