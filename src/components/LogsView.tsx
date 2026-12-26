import {useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type {LogEntry} from '../types';
import {exportLogsToCsv} from '../lib/webhook';

interface LogsViewProps {
  logs: LogEntry[];
  onClearLogs: () => void;
  onReplayLog: (log: LogEntry) => void;
  onGoToSend: () => void;
}

export function LogsView({
  logs,
  onClearLogs,
  onReplayLog,
  onGoToSend,
}: LogsViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (statusFilter === 'success' && !entry.ok) return false;
      if (statusFilter === 'error' && entry.ok) return false;
      if (!q) return true;
      return (
        entry.endpointName.toLowerCase().includes(q) ||
        entry.payloadSummary.toLowerCase().includes(q) ||
        entry.method.toLowerCase().includes(q) ||
        (entry.errorMessage ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, query, statusFilter]);

  const selected = useMemo(
    () => filtered.find((entry) => entry.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const handleExportCsv = () => {
    const csv = exportLogsToCsv(filtered);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sheetbridge-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          No webhook requests recorded yet
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
          Run a health check or send your first payload to record response status, latency, and row counts here.
        </p>
        <button
          type="button"
          onClick={onGoToSend}
          className="mt-5 inline-flex items-center px-4 py-2 rounded-md bg-sheet-700 text-xs font-medium text-white hover:bg-sheet-800 transition-colors"
        >
          Send First Request
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search logs..."
              className="w-56 rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'success', 'error'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === filter
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 hover:border-red-200 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                <th className="px-4 py-2.5 whitespace-nowrap">Time</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Endpoint</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Method</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Summary</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Status</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Rows</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Latency</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const isSelected = selected?.id === entry.id;
                return (
                  <tr
                    key={entry.id}
                    onClick={() => setSelectedId(entry.id)}
                    className={`border-b last:border-b-0 border-slate-100 cursor-pointer text-xs transition-colors ${
                      isSelected ? 'bg-sheet-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900 font-medium whitespace-nowrap">
                      {entry.endpointName}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                      {entry.method}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-[240px] truncate">
                      {entry.payloadSummary}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          entry.ok ? 'text-sheet-700' : 'text-red-600'
                        }`}
                      >
                        {entry.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        {entry.ok ? 'Success' : 'Error'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {entry.rowsAdded ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {entry.latencyMs !== undefined ? `${entry.latencyMs} ms` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {selected.method} · {selected.endpointName}
              </h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                {new Date(selected.timestamp).toLocaleString()}
                {selected.statusCode !== undefined ? ` · HTTP ${selected.statusCode}` : ''}
              </p>
            </div>
            {selected.method === 'POST' && selected.requestPayload !== undefined && (
              <button
                type="button"
                onClick={() => onReplayLog(selected)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Load in Sender
              </button>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">
                Request payload
              </div>
              <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-800 overflow-x-auto max-h-60">
                {selected.method === 'GET'
                  ? 'GET health check (no body)'
                  : JSON.stringify(selected.requestPayload, null, 2)}
              </pre>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-600 mb-1.5">
                Response
              </div>
              <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-800 overflow-x-auto max-h-60">
                {selected.responseBody !== null && selected.responseBody !== undefined
                  ? typeof selected.responseBody === 'string'
                    ? selected.responseBody
                    : JSON.stringify(selected.responseBody, null, 2)
                  : selected.errorMessage || 'No response body'}
              </pre>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
