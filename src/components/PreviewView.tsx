import React, {useMemo, useState} from 'react';
import {Plus, RotateCcw, X} from 'lucide-react';
import type {SavedEndpoint} from '../types';
import {simulateWebhookWrite} from '../lib/webhook';
import {SheetPreviewTable} from './SheetPreviewTable';

interface PreviewViewProps {
  endpoint: SavedEndpoint;
  onUpdateEndpoint: (patch: Partial<SavedEndpoint>) => void;
  currentPayload: unknown;
}

export function PreviewView({
  endpoint,
  onUpdateEndpoint,
  currentPayload,
}: PreviewViewProps) {
  const [newHeader, setNewHeader] = useState('');
  const [testInput, setTestInput] = useState('=SUM(A1:A10)');

  const handleAddHeader = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newHeader.trim();
    if (!trimmed) return;
    const exists = endpoint.existingHeaders.some(
      (h) => h.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (!exists) {
      onUpdateEndpoint({
        existingHeaders: [...endpoint.existingHeaders, trimmed],
      });
    }
    setNewHeader('');
  };

  const handleRemoveHeader = (headerToRemove: string) => {
    onUpdateEndpoint({
      existingHeaders: endpoint.existingHeaders.filter((h) => h !== headerToRemove),
    });
  };

  const simulation = useMemo(
    () => simulateWebhookWrite(currentPayload, endpoint.existingHeaders),
    [currentPayload, endpoint.existingHeaders],
  );

  const testSanitized = useMemo(() => {
    if (testInput === '') return {output: '', rule: 'Empty string passes through unchanged.'};
    if (/^[=+\-@\t\r]/.test(testInput)) {
      return {
        output: `'${testInput}`,
        rule: 'Starts with a formula trigger character (=, +, -, @, tab, CR). Prefixed with an apostrophe to prevent formula execution.',
      };
    }
    try {
      const parsed = JSON.parse(testInput);
      if (parsed && typeof parsed === 'object') {
        return {
          output: JSON.stringify(parsed),
          rule: 'Objects and arrays are serialized via JSON.stringify() before writing to a cell.',
        };
      }
    } catch {
      // Plain text string
    }
    return {
      output: testInput,
      rule: 'Safe scalar value written directly to the spreadsheet cell.',
    };
  }, [testInput]);

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Existing Sheet Header Row
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define the column headers currently in row 1 of your spreadsheet to preview exact case-insensitive matching and newly appended columns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateEndpoint({existingHeaders: []})}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Simulate Empty Sheet
          </button>
        </div>

        <form onSubmit={handleAddHeader} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newHeader}
            onChange={(e) => setNewHeader(e.target.value)}
            placeholder="Add column header (e.g. Company)"
            className="w-full sm:w-72 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Header
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateEndpoint({
                existingHeaders: ['Timestamp', 'Name', 'Email'],
              })
            }
            className="px-3 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Restore Default
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {endpoint.existingHeaders.length === 0 ? (
            <span className="text-xs text-slate-500">
              Empty sheet simulated: the script will insert <code className="font-mono text-slate-800">Timestamp</code> as column A automatically.
            </span>
          ) : (
            endpoint.existingHeaders.map((header, idx) => (
              <div
                key={`${header}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-800"
              >
                <span className="text-slate-400 tabular-nums">{idx + 1}.</span>
                <span>{header}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveHeader(header)}
                  aria-label={`Remove header ${header}`}
                  className="text-slate-400 hover:text-red-600 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-slate-900">
          Header Resolution Preview
        </h2>
        <SheetPreviewTable
          simulation={simulation}
          sheetName={endpoint.sheetName}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Cell Sanitization Tester
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Test any string or JSON value against the script&apos;s <code className="font-mono">sanitizeCell()</code> function before writing to Google Sheets.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="sanitize-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Incoming value
            </label>
            <input
              id="sanitize-input"
              type="text"
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
            />
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {['=SUM(A1:A10)', '+1-555-0199', '@handle', '{"k":"v"}', 'Normal text'].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setTestInput(sample)}
                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                  >
                    {sample}
                  </button>
                ),
              )}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-1.5">
              Written to sheet cell
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-900 min-h-[38px] break-all">
              {testSanitized.output === '' ? (
                <span className="text-slate-400">'' (empty cell)</span>
              ) : (
                testSanitized.output
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500">{testSanitized.rule}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
