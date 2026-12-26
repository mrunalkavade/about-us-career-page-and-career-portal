import {useMemo, useState} from 'react';
import {Check, Copy, Download} from 'lucide-react';
import type {ContentTypeMode, SavedEndpoint} from '../types';
import {
  DEFAULT_LOCK_TIMEOUT_MS,
  generateAppsScriptCode,
  generateCurlSnippet,
  generateFetchSnippet,
  generatePythonSnippet,
} from '../lib/webhook';

interface ScriptViewProps {
  endpoint: SavedEndpoint;
  onUpdateEndpoint: (patch: Partial<SavedEndpoint>) => void;
  currentPayload: unknown;
  contentType: ContentTypeMode;
}

type SnippetLang = 'curl' | 'js' | 'python';

export function ScriptView({
  endpoint,
  onUpdateEndpoint,
  currentPayload,
  contentType,
}: ScriptViewProps) {
  const [lockTimeout, setLockTimeout] = useState(DEFAULT_LOCK_TIMEOUT_MS);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [snippetLang, setSnippetLang] = useState<SnippetLang>('curl');

  const scriptCode = useMemo(
    () => generateAppsScriptCode(endpoint.sheetName, lockTimeout),
    [endpoint.sheetName, lockTimeout],
  );

  const snippetCode = useMemo(() => {
    const safePayload =
      currentPayload && !(Array.isArray(currentPayload) && currentPayload.length === 0)
        ? currentPayload
        : {name: 'Aarav Mehta', email: 'aarav@example.org'};
    if (snippetLang === 'js') {
      return generateFetchSnippet(endpoint.url, safePayload, contentType);
    }
    if (snippetLang === 'python') {
      return generatePythonSnippet(endpoint.url, safePayload, contentType);
    }
    return generateCurlSnippet(endpoint.url, safePayload, contentType);
  }, [snippetLang, endpoint.url, currentPayload, contentType]);

  const copyText = async (text: string, target: 'script' | 'snippet') => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'script') {
        setCopiedScript(true);
        setTimeout(() => setCopiedScript(false), 1800);
      } else {
        setCopiedSnippet(true);
        setTimeout(() => setCopiedSnippet(false), 1800);
      }
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handleDownloadGs = () => {
    const blob = new Blob([scriptCode], {type: 'text/plain;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = endpoint.sheetName.trim()
      ? endpoint.sheetName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
      : 'sheet-webhook';
    link.download = `${baseName}.gs`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Deployment Checklist
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01. Open Script Editor',
              detail: 'In Google Sheets, open Extensions then Apps Script.',
            },
            {
              step: '02. Paste Webhook Code',
              detail: 'Replace the default Code.gs content with the configured script below and save.',
            },
            {
              step: '03. Deploy as Web App',
              detail: 'Choose Deploy, New deployment, Web app. Set Execute as to Me and access to Anyone.',
            },
            {
              step: '04. Connect Here',
              detail: 'Copy the /exec Web App URL into Send Data and click Check Webhook.',
            },
          ].map((item) => (
            <div key={item.step} className="space-y-1">
              <div className="text-xs font-semibold text-slate-900">
                {item.step}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="script-sheet-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                SHEET_NAME
              </label>
              <input
                id="script-sheet-name"
                type="text"
                value={endpoint.sheetName}
                onChange={(e) => onUpdateEndpoint({sheetName: e.target.value})}
                placeholder="'' (first tab)"
                className="w-48 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
              />
            </div>

            <div>
              <label
                htmlFor="lock-timeout"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Lock timeout (ms)
              </label>
              <input
                id="lock-timeout"
                type="number"
                min={1000}
                max={30000}
                step={1000}
                value={lockTimeout}
                onChange={(e) => setLockTimeout(Number(e.target.value) || 10000)}
                className="w-32 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 tabular-nums focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadGs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download .gs
            </button>
            <button
              type="button"
              onClick={() => copyText(scriptCode, 'script')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sheet-700 text-xs font-medium text-white hover:bg-sheet-800 whitespace-nowrap shrink-0"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Script
                </>
              )}
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono leading-relaxed text-slate-800 bg-slate-50/40 overflow-x-auto max-h-[460px]">
          {scriptCode}
        </pre>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Integration Snippets
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pre-filled with your active endpoint URL and current payload.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md">
              {(
                [
                  {id: 'curl', label: 'cURL'},
                  {id: 'js', label: 'JavaScript'},
                  {id: 'python', label: 'Python'},
                ] as Array<{id: SnippetLang; label: string}>
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSnippetLang(lang.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    snippetLang === lang.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => copyText(snippetCode, 'snippet')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedSnippet ? (
                <>
                  <Check className="w-3.5 h-3.5 text-sheet-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono leading-relaxed text-slate-800 bg-slate-50/40 overflow-x-auto max-h-80">
          {snippetCode}
        </pre>
      </section>
    </div>
  );
}
