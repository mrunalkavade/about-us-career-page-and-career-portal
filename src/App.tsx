import {useEffect, useMemo, useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, Menu} from 'lucide-react';
import type {
  ActiveView,
  ContentTypeMode,
  FormFieldItem,
  LogEntry,
  PayloadMode,
  ProxyResponse,
  SavedEndpoint,
} from './types';
import {
  DEFAULT_ENDPOINT,
  SAMPLE_PRESETS,
  buildPayloadFromFields,
  createId,
  isValidAppsScriptUrl,
  parseCsvToRecords,
} from './lib/webhook';
import {Sidebar} from './components/Sidebar';
import {SendView} from './components/SendView';
import {PreviewView} from './components/PreviewView';
import {ScriptView} from './components/ScriptView';
import {LogsView} from './components/LogsView';

const STORAGE_KEYS = {
  endpoints: 'sheetbridge.endpoints.v1',
  activeEndpointId: 'sheetbridge.activeEndpointId.v1',
  logs: 'sheetbridge.logs.v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const VIEW_TITLES: Record<ActiveView, string> = {
  send: 'Send Data',
  preview: 'Preview & Rules',
  script: 'Script & Setup',
  logs: 'Activity Log',
};

export default function App() {
  const [endpoints, setEndpoints] = useState<SavedEndpoint[]>(() => {
    const saved = readStorage<SavedEndpoint[]>(STORAGE_KEYS.endpoints, []);
    return saved.length > 0 ? saved : [DEFAULT_ENDPOINT];
  });

  const [activeEndpointId, setActiveEndpointId] = useState<string>(() => {
    const savedId = readStorage<string>(STORAGE_KEYS.activeEndpointId, 'default');
    return savedId || 'default';
  });

  const [logs, setLogs] = useState<LogEntry[]>(() =>
    readStorage<LogEntry[]>(STORAGE_KEYS.logs, []),
  );

  const [activeView, setActiveView] = useState<ActiveView>('send');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [payloadMode, setPayloadMode] = useState<PayloadMode>('form');
  const [contentType, setContentType] = useState<ContentTypeMode>('json');
  const [fields, setFields] = useState<FormFieldItem[]>(() =>
    SAMPLE_PRESETS[0].fields.map((f) => ({...f, id: createId()})),
  );
  const [jsonDraft, setJsonDraft] = useState<string>(() =>
    JSON.stringify(SAMPLE_PRESETS[0].batchJson, null, 2),
  );
  const [csvDraft, setCsvDraft] = useState<string>(SAMPLE_PRESETS[0].csv);

  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastResponse, setLastResponse] = useState<ProxyResponse | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.endpoints, JSON.stringify(endpoints));
    } catch {
      // Ignore storage quota errors
    }
  }, [endpoints]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.activeEndpointId,
        JSON.stringify(activeEndpointId),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [activeEndpointId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.logs,
        JSON.stringify(logs.slice(0, 200)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [logs]);

  const activeEndpoint = useMemo(
    () => endpoints.find((ep) => ep.id === activeEndpointId) ?? endpoints[0],
    [endpoints, activeEndpointId],
  );

  const updateActiveEndpoint = (patch: Partial<SavedEndpoint>) => {
    setEndpoints((prev) =>
      prev.map((ep) =>
        ep.id === activeEndpoint.id ? {...ep, ...patch} : ep,
      ),
    );
  };

  const handleCreateEndpoint = (name: string) => {
    const newEp: SavedEndpoint = {
      id: createId(),
      name,
      url: '',
      sheetName: '',
      existingHeaders: ['Timestamp'],
    };
    setEndpoints((prev) => [...prev, newEp]);
    setActiveEndpointId(newEp.id);
    setLastResponse(null);
    setActiveView('send');
  };

  const handleDeleteEndpoint = (id: string) => {
    if (endpoints.length <= 1) return;
    const remaining = endpoints.filter((ep) => ep.id !== id);
    setEndpoints(remaining);
    if (activeEndpointId === id) {
      setActiveEndpointId(remaining[0].id);
      setLastResponse(null);
    }
  };

  const currentPayload = useMemo(() => {
    if (payloadMode === 'form') {
      const built = buildPayloadFromFields(fields);
      return built.error ? {} : built.payload;
    }
    if (payloadMode === 'json') {
      try {
        return JSON.parse(jsonDraft);
      } catch {
        return [];
      }
    }
    const csv = parseCsvToRecords(csvDraft);
    return csv.error ? [] : csv.records;
  }, [payloadMode, fields, jsonDraft, csvDraft]);

  const pushLog = (entry: Omit<LogEntry, 'id' | 'timestamp'>) => {
    setLogs((prev) =>
      [
        {
          ...entry,
          id: createId(),
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 200),
    );
  };

  const handleCheckWebhook = async () => {
    const check = isValidAppsScriptUrl(activeEndpoint.url);
    if (!check.valid) {
      setActiveView('send');
      setLastResponse({ok: false, error: check.message});
      return;
    }

    setChecking(true);
    try {
      const res = await fetch('/api/webhook-proxy', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          url: activeEndpoint.url,
          method: 'GET',
        }),
      });
      const data = (await res.json()) as ProxyResponse;
      setLastResponse(data);
      updateActiveEndpoint({
        lastCheckedAt: new Date().toISOString(),
        lastStatus: data.ok ? 'active' : 'error',
        lastMessage:
          data.parsedJson && typeof data.parsedJson.message === 'string'
            ? data.parsedJson.message
            : data.error,
      });
      pushLog({
        endpointName: activeEndpoint.name,
        endpointUrl: activeEndpoint.url,
        method: 'GET',
        contentType: 'json',
        ok: data.ok,
        statusCode: data.statusCode,
        latencyMs: data.latencyMs,
        payloadSummary: 'Health check',
        requestPayload: null,
        responseBody: data.parsedJson ?? data.rawBody,
        errorMessage: data.error ?? data.hint,
      });
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : 'Network request failed.';
      setLastResponse({ok: false, error: errorMsg});
      updateActiveEndpoint({
        lastCheckedAt: new Date().toISOString(),
        lastStatus: 'error',
        lastMessage: errorMsg,
      });
      pushLog({
        endpointName: activeEndpoint.name,
        endpointUrl: activeEndpoint.url,
        method: 'GET',
        contentType: 'json',
        ok: false,
        payloadSummary: 'Health check',
        requestPayload: null,
        responseBody: null,
        errorMessage: errorMsg,
      });
    } finally {
      setChecking(false);
    }
  };

  const handleSendPayload = async (payload: unknown, summary: string) => {
    setSending(true);
    try {
      const res = await fetch('/api/webhook-proxy', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          url: activeEndpoint.url,
          method: 'POST',
          contentType,
          body: payload,
        }),
      });
      const data = (await res.json()) as ProxyResponse;
      setLastResponse(data);

      const rowsAdded =
        data.parsedJson && typeof data.parsedJson.rowsAdded === 'number'
          ? data.parsedJson.rowsAdded
          : undefined;

      updateActiveEndpoint({
        lastCheckedAt: new Date().toISOString(),
        lastStatus: data.ok ? 'active' : 'error',
      });

      pushLog({
        endpointName: activeEndpoint.name,
        endpointUrl: activeEndpoint.url,
        method: 'POST',
        contentType,
        ok: data.ok,
        statusCode: data.statusCode,
        latencyMs: data.latencyMs,
        rowsAdded,
        payloadSummary: summary,
        requestPayload: payload,
        responseBody: data.parsedJson ?? data.rawBody,
        errorMessage: data.error ?? data.hint,
      });
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : 'Failed to send request.';
      setLastResponse({ok: false, error: errorMsg});
      pushLog({
        endpointName: activeEndpoint.name,
        endpointUrl: activeEndpoint.url,
        method: 'POST',
        contentType,
        ok: false,
        payloadSummary: summary,
        requestPayload: payload,
        responseBody: null,
        errorMessage: errorMsg,
      });
    } finally {
      setSending(false);
    }
  };

  const handleReplayLog = (log: LogEntry) => {
    if (log.requestPayload === null || log.requestPayload === undefined) return;
    setContentType(log.contentType);
    if (Array.isArray(log.requestPayload)) {
      setJsonDraft(JSON.stringify(log.requestPayload, null, 2));
      setPayloadMode('json');
    } else if (typeof log.requestPayload === 'object') {
      const entries = Object.entries(
        log.requestPayload as Record<string, unknown>,
      );
      setFields(
        entries.map(([key, val]) => {
          if (typeof val === 'number') {
            return {id: createId(), key, value: String(val), type: 'number'};
          }
          if (typeof val === 'boolean') {
            return {id: createId(), key, value: String(val), type: 'boolean'};
          }
          if (val !== null && typeof val === 'object') {
            return {
              id: createId(),
              key,
              value: JSON.stringify(val),
              type: 'json',
            };
          }
          return {
            id: createId(),
            key,
            value: val === null || val === undefined ? '' : String(val),
            type: 'string',
          };
        }),
      );
      setPayloadMode('form');
    } else {
      setJsonDraft(JSON.stringify(log.requestPayload, null, 2));
      setPayloadMode('json');
    }
    setActiveView('send');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        endpoints={endpoints}
        activeEndpointId={activeEndpoint.id}
        onSelectEndpoint={(id) => {
          setActiveEndpointId(id);
          setLastResponse(null);
        }}
        onCreateEndpoint={handleCreateEndpoint}
        onDeleteEndpoint={handleDeleteEndpoint}
        logCount={logs.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-md shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 truncate hidden sm:inline max-w-[200px]">
                {activeEndpoint.name}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {activeEndpoint.lastStatus && (
              <span
                className={`hidden md:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeEndpoint.lastStatus === 'active'
                    ? 'text-sheet-700'
                    : 'text-red-600'
                }`}
              >
                {activeEndpoint.lastStatus === 'active' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                {activeEndpoint.lastStatus === 'active' ? 'Active' : 'Error'}
              </span>
            )}

            <button
              type="button"
              onClick={handleCheckWebhook}
              disabled={checking || sending}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700"
            >
              {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Check Webhook
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-5xl mx-auto">
            {activeView === 'send' && (
              <SendView
                endpoint={activeEndpoint}
                onUpdateEndpoint={updateActiveEndpoint}
                payloadMode={payloadMode}
                onChangePayloadMode={setPayloadMode}
                contentType={contentType}
                onChangeContentType={setContentType}
                fields={fields}
                onChangeFields={setFields}
                jsonDraft={jsonDraft}
                onChangeJsonDraft={setJsonDraft}
                csvDraft={csvDraft}
                onChangeCsvDraft={setCsvDraft}
                sending={sending}
                checking={checking}
                lastResponse={lastResponse}
                onSend={handleSendPayload}
                onCheckWebhook={handleCheckWebhook}
                onOpenScript={() => setActiveView('script')}
              />
            )}

            {activeView === 'preview' && (
              <PreviewView
                endpoint={activeEndpoint}
                onUpdateEndpoint={updateActiveEndpoint}
                currentPayload={currentPayload}
              />
            )}

            {activeView === 'script' && (
              <ScriptView
                endpoint={activeEndpoint}
                onUpdateEndpoint={updateActiveEndpoint}
                currentPayload={currentPayload}
                contentType={contentType}
              />
            )}

            {activeView === 'logs' && (
              <LogsView
                logs={logs}
                onClearLogs={() => setLogs([])}
                onReplayLog={handleReplayLog}
                onGoToSend={() => setActiveView('send')}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
