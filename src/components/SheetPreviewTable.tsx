import type {SimulationResult} from '../types';

interface SheetPreviewTableProps {
  simulation: SimulationResult;
  sheetName: string;
  compact?: boolean;
}

export function SheetPreviewTable({
  simulation,
  sheetName,
  compact = false,
}: SheetPreviewTableProps) {
  const {finalHeaders, addedHeaders, rows, escapedCount, serializedCount} = simulation;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-5 py-8 text-center">
        <p className="text-sm font-medium text-slate-700">No rows to preview yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Add a field or valid JSON record to see the exact spreadsheet row output.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-slate-900">
            {sheetName.trim() ? `Tab: ${sheetName.trim()}` : 'First sheet tab'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {rows.length} {rows.length === 1 ? 'row' : 'rows'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {finalHeaders.length} {finalHeaders.length === 1 ? 'column' : 'columns'}
          </span>
          {addedHeaders.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-sheet-700 font-medium tabular-nums">
                +{addedHeaders.length} new {addedHeaders.length === 1 ? 'header' : 'headers'}
              </span>
            </>
          )}
          {escapedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium tabular-nums">
                {escapedCount} formula-escaped
              </span>
            </>
          )}
          {serializedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700 font-medium tabular-nums">
                {serializedCount} JSON-serialized
              </span>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="w-10 px-3 py-2 text-[11px] font-mono font-medium text-slate-400 border-r border-slate-200 text-center tabular-nums">
                1
              </th>
              {finalHeaders.map((header) => {
                const isNew = addedHeaders.some(
                  (h) => h.trim().toLowerCase() === header.trim().toLowerCase(),
                );
                return (
                  <th
                    key={header}
                    className={`px-3 py-2 text-xs font-medium border-r last:border-r-0 border-slate-200 whitespace-nowrap ${
                      isNew ? 'bg-sheet-50 text-sheet-800' : 'text-slate-700'
                    }`}
                  >
                    <span>{header}</span>
                    {isNew && (
                      <span className="ml-1.5 text-[10px] font-normal text-sheet-700">
                        (new)
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className="border-b last:border-b-0 border-slate-100 hover:bg-slate-50/70 transition-colors"
              >
                <td className="px-3 py-2 text-[11px] font-mono text-slate-400 bg-slate-50/50 border-r border-slate-200 text-center tabular-nums">
                  {rowIdx + 2}
                </td>
                {row.map((cell, cellIdx) => {
                  const displayVal =
                    cell.sanitizedValue === '' ? '—' : String(cell.sanitizedValue);
                  return (
                    <td
                      key={`${rowIdx}-${cellIdx}`}
                      className={`px-3 ${
                        compact ? 'py-2' : 'py-2.5'
                      } text-xs font-mono border-r last:border-r-0 border-slate-100 max-w-[260px] truncate tabular-nums ${
                        cell.wasFormulaEscaped
                          ? 'bg-amber-50/70 text-amber-900'
                          : cell.wasAutoTimestamp
                            ? 'text-slate-400 italic'
                            : cell.sanitizedValue === ''
                              ? 'text-slate-300'
                              : 'text-slate-800'
                      }`}
                      title={
                        cell.wasFormulaEscaped
                          ? `Formula neutralized with leading apostrophe: ${displayVal}`
                          : cell.wasAutoTimestamp
                            ? 'Filled automatically by script with new Date()'
                            : cell.wasObjectSerialized
                              ? `Serialized with JSON.stringify(): ${displayVal}`
                              : displayVal
                      }
                    >
                      {cell.wasAutoTimestamp ? 'auto: now()' : displayVal}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
