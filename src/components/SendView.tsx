import React, {useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ContentTypeMode,
  FieldValueType,
  FormFieldItem,
  PayloadMode,
  ProxyResponse,
  SavedEndpoint,
} from '../types';
import {
  SAMPLE_PRESETS,
  buildPayloadFromFields,
  createId,
  isValidAppsScriptUrl,
  parseCsvToRecords,
  simulateWebhookWrite,
} from '../lib/webhook';
import {SheetPreviewTable} from './SheetPreviewTable';

interface SendViewProps {
  endpoint: SavedEndpoint;
  onUpdateEndpoint: (patch: Partial<SavedEndpoint>) => void;
  payloadMode: PayloadMode;
  onChangePayloadMode: (mode: PayloadMode) => void;
  contentType: ContentTypeMode;
  onChangeContentType: (mode: ContentTypeMode) => void;
  fields: FormFieldItem[];
  onChangeFields: (fields: FormFieldItem[]) => void;
  jsonDraft: string;
  onChangeJsonDraft: (val: string) => void;
  csvDraft: string;
  onChangeCsvDraft: (val: string) => void;
  sending: boolean;
  checking: boolean;
  lastResponse: ProxyResponse | null;
  onSend: (payload: unknown, summary: string) => void;
  onCheckWebhook: () => void;
  onOpenScript: () => void;
}

export function SendView({
  endpoint,
  onUpdateEndpoint,
  payloadMode,
  onChangePayloadMode,
  contentType,
  onChangeContentType,
  fields,
  onChangeFields,
  jsonDraft,
  onChangeJsonDraft,
  csvDraft,
  onChangeCsvDraft,
  sending,
  checking,
  lastResponse,
  onSend,
  onCheckWebhook,
  onOpenScript,
}: SendViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [urlTouched, setUrlTouched] = useState(false);

  const urlCheck = useMemo(
    () => isValidAppsScriptUrl(endpoint.url),
    [endpoint.url],
  );

  const compiled = useMemo((): {
    payload: unknown;
    error?: string;
    summary: string;
    recordCount: number;
  } => {
    if (payloadMode === 'form') {
      const result = buildPayloadFromFields(fields);
      if (result.error) {
        return {payload: null, error: result.error, summary: 'Invalid field', recordCount: 0};
      }
      const keyCount = Object.keys(result.payload).length;
      if (keyCount === 0) {
        return {payload: null, error: 'Add at least one field with a key name.', summary: 'Empty form', recordCount: 0};
      }
      return {
        payload: result.payload,
        summary: `1 record · ${keyCount} ${keyCount === 1 ? 'field' : 'fields'}`,
        recordCount: 1,
      };
    }

    if (payloadMode === 'json') {
      if (!jsonDraft.trim()) {
        return {payload: null, error: 'Enter a JSON object or array of objects.', summary: 'Empty JSON', recordCount: 0};
      }
      try {
        const parsed = JSON.parse(jsonDraft);
        const count = Array.isArray(parsed) ? parsed.length : 1;
        return {
          payload: parsed,
          summary: `${count} ${count === 1 ? 'record' : 'records'} (JSON)`,
          recordCount: count,
        };
      } catch (err) {
        return {
          payload: null,
          error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
          summary: 'Invalid JSON',
          recordCount: 0,
        };
      }
    }

    const csvResult = parseCsvToRecords(csvDraft);
    if (csvResult.error) {
      return {payload: null, error: csvResult.error, summary: 'Invalid CSV', recordCount: 0};
    }
    return {
      payload: csvResult.records,
      summary: `${csvResult.records.length} ${csvResult.records.length === 1 ? 'row' : 'rows'} (CSV)`,
      recordCount: csvResult.records.length,
    };
  }, [payloadMode, fields, jsonDraft, csvDraft]);

  const simulation = useMemo(
    () =>
      simulateWebhookWrite(
        compiled.error ? [] : compiled.payload,
        endpoint.existingHeaders,
      ),
    [compiled.error, compiled.payload, endpoint.existingHeaders],
  );

  const handleAddField = () => {
    onChangeFields([
      ...fields,
      {id: createId(), key: '', value: '', type: 'string'},
    ]);
  };

  const handleUpdateField = (id: string, patch: Partial<FormFieldItem>) => {
    onChangeFields(
      fields.map((field) => (field.id === id ? {...field, ...patch} : field)),
    );
  };

  const handleRemoveField = (id: string) => {
    onChangeFields(fields.filter((field) => field.id !== id));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeFields(preset.fields.map((f) => ({...f, id: createId()})));
    onChangeJsonDraft(JSON.stringify(preset.batchJson, null, 2));
    onChangeCsvDraft(preset.csv);
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCsvDraft(reader.result);
        onChangePayloadMode('csv');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlTouched(true);
    if (!urlCheck.valid || compiled.error || compiled.payload === null) return;
    onSend(compiled.payload, compiled.summary);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="min-w-0">
            <label
              htmlFor="webhook-url"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Google Apps Script Web App URL
            </label>
            <input
              id="webhook-url"
              type="url"
              value={endpoint.url}
              onChange={(e) => onUpdateEndpoint({url: e.target.value})}
              onBlur={() => setUrlTouched(true)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
            />
            {urlTouched && !urlCheck.valid ? (
              <p className="mt-1.5 text-xs text-red-600">{urlCheck.message}</p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Paste the deployed <span className="font-mono">/exec</span> URL from Apps Script.{' '}
                <button
                  type="button"
                  onClick={onOpenScript}
                  className="text-sheet-700 font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 rounded"
                >
                  Need the setup steps?
                </button>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="target-sheet-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Target tab (<span className="font-mono">SHEET_NAME</span>)
            </label>
            <input
              id="target-sheet-name"
              type="text"
              value={endpoint.sheetName}
              onChange={(e) => onUpdateEndpoint({sheetName: e.target.value})}
              placeholder="First tab (default)"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Synced with Script Generator.
            </p>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                {id: 'form', label: 'Form Builder'},
                {id: 'json', label: 'Batch JSON'},
                {id: 'csv', label: 'CSV Import'},
              ] as Array<{id: PayloadMode; label: string}>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangePayloadMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 ${
                  payloadMode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Samples:</span>
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.id)}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {payloadMode === 'form'
                  ? 'Single Record Payload'
                  : payloadMode === 'json'
                    ? 'JSON Payload Editor'
                    : 'CSV Batch Converter'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {payloadMode === 'form'
                  ? 'Sent to doPost(e) as one spreadsheet row. New keys become new columns.'
                  : payloadMode === 'json'
                    ? 'Send a single object or an array of objects to append multiple rows in one lock.'
                    : 'Paste or upload a CSV file. Header names map case-insensitively to your sheet.'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
              <button
                type="button"
                onClick={() => onChangeContentType('json')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  contentType === 'json'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                JSON Body
              </button>
              <button
                type="button"
                onClick={() => onChangeContentType('form')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  contentType === 'form'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Form Params
              </button>
            </div>
          </div>

          <div className="p-5">
            {payloadMode === 'form' && (
              <div className="space-y-3">
                <div className="hidden sm:grid sm:grid-cols-[180px_110px_minmax(0,1fr)_36px] gap-2.5 px-1 text-[11px] font-medium text-slate-500">
                  <span>Column key</span>
                  <span>Type</span>
                  <span>Value</span>
                  <span aria-hidden="true" />
                </div>

                {fields.map((field) => (
                  <div
                    key={field.id}
                    className="grid grid-cols-1 sm:grid-cols-[180px_110px_minmax(0,1fr)_36px] gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      value={field.key}
                      onChange={(e) =>
                        handleUpdateField(field.id, {key: e.target.value})
                      }
                      placeholder="e.g. name"
                      aria-label="Column key"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
                    />
                    <select
                      value={field.type}
                      onChange={(e) =>
                        handleUpdateField(field.id, {
                          type: e.target.value as FieldValueType,
                        })
                      }
                      aria-label="Value type"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
                    >
                      <option value="string">Text</option>
                      <option value="number">Number</option>
                      <option value="boolean">Boolean</option>
                      <option value="json">JSON</option>
                    </select>
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) =>
                        handleUpdateField(field.id, {value: e.target.value})
                      }
                      placeholder={
                        field.type === 'json'
                          ? '{"tag":"vip"}'
                          : field.type === 'boolean'
                            ? 'true or false'
                            : 'Value'
                      }
                      aria-label="Field value"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveField(field.id)}
                      aria-label={`Remove ${field.key || 'field'}`}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleAddField}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-dashed border-slate-300 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Field
                  </button>
                </div>
              </div>
            )}

            {payloadMode === 'json' && (
              <div className="space-y-2.5">
                <textarea
                  value={jsonDraft}
                  onChange={(e) => onChangeJsonDraft(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  aria-label="JSON payload editor"
                  className="w-full rounded-md border border-slate-300 bg-slate-50 p-3.5 text-xs font-mono leading-relaxed text-slate-900 focus:bg-white focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Supports single object <code className="font-mono">{'{...}'}</code>, batch array{' '}
                    <code className="font-mono">{'[{...}]'}</code>, or primitives (wrapped as{' '}
                    <code className="font-mono">{'{ value }'}</code>).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        onChangeJsonDraft(
                          JSON.stringify(JSON.parse(jsonDraft), null, 2),
                        );
                      } catch {
                        // Keep raw input intact while user edits invalid JSON.
                      }
                    }}
                    className="font-medium text-sheet-700 hover:underline"
                  >
                    Format JSON
                  </button>
                </div>
              </div>
            )}

            {payloadMode === 'csv' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">
                    First row defines column headers. Commas inside quotes are supported.
                  </span>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.txt,text/csv"
                      onChange={handleCsvFileUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload CSV File
                    </button>
                  </div>
                </div>
                <textarea
                  value={csvDraft}
                  onChange={(e) => onChangeCsvDraft(e.target.value)}
                  rows={8}
                  spellCheck={false}
                  aria-label="CSV input"
                  className="w-full rounded-md border border-slate-300 bg-slate-50 p-3.5 text-xs font-mono leading-relaxed text-slate-900 focus:bg-white focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
                />
              </div>
            )}

            {contentType === 'form' && payloadMode !== 'form' && (
              <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                Note: Your Apps Script reads <code className="font-mono">e.parameter</code> as a flat object, so form-encoded mode works best for a single record rather than a batch array.
              </p>
            )}

            {compiled.error && (
              <div className="mt-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{compiled.error}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <div className="text-xs text-slate-600 tabular-nums">
              {compiled.error ? 'Fix payload issues before sending' : compiled.summary}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUrlTouched(true);
                  if (urlCheck.valid) onCheckWebhook();
                }}
                disabled={checking || sending}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700"
              >
                {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Check Webhook
              </button>
              <button
                type="submit"
                disabled={sending || Boolean(compiled.error)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-sheet-700 text-xs font-medium text-white hover:bg-sheet-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 focus-visible:ring-offset-1"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {sending ? 'Sending...' : 'Send to Sheet'}
              </button>
            </div>
          </div>
        </section>
      </form>

      {lastResponse && (
        <section
          className={`rounded-lg border p-5 ${
            lastResponse.ok
              ? 'border-sheet-200 bg-sheet-50/50'
              : 'border-red-200 bg-red-50/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              {lastResponse.ok ? (
                <CheckCircle2 className="w-4 h-4 text-sheet-700 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span
                className={`text-sm font-semibold ${
                  lastResponse.ok ? 'text-sheet-900' : 'text-red-900'
                }`}
              >
                {lastResponse.ok ? 'Response received' : 'Request failed'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
              {lastResponse.statusCode !== undefined && (
                <span>HTTP {lastResponse.statusCode}</span>
              )}
              {lastResponse.latencyMs !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{lastResponse.latencyMs} ms</span>
                </>
              )}
              {lastResponse.parsedJson &&
                typeof lastResponse.parsedJson.rowsAdded === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sheet-800 font-medium">
                      {String(lastResponse.parsedJson.rowsAdded)} rows added
                    </span>
                  </>
                )}
            </div>
          </div>

          {lastResponse.error && (
            <p className="text-xs text-red-800 mb-2">{lastResponse.error}</p>
          )}
          {lastResponse.hint && (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3">
              {lastResponse.hint}
            </p>
          )}
          <pre className="rounded-md border border-slate-200 bg-white p-3 text-xs font-mono text-slate-800 overflow-x-auto max-h-56">
            {lastResponse.parsedJson
              ? JSON.stringify(lastResponse.parsedJson, null, 2)
              : lastResponse.rawBody || lastResponse.error || 'No body returned'}
          </pre>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-900">
          Projected Spreadsheet Rows
        </h2>
        <SheetPreviewTable
          simulation={simulation}
          sheetName={endpoint.sheetName}
        />
      </section>
    </div>
  );
}
