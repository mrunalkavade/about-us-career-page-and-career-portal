import React, {useState} from 'react';
import {
  Check,
  Code2,
  History,
  Plus,
  Send,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {ActiveView, SavedEndpoint} from '../types';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  endpoints: SavedEndpoint[];
  activeEndpointId: string;
  onSelectEndpoint: (id: string) => void;
  onCreateEndpoint: (name: string) => void;
  onDeleteEndpoint: (id: string) => void;
  logCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveView;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'send', label: 'Send Data', icon: Send},
  {id: 'preview', label: 'Preview & Rules', icon: Table2},
  {id: 'script', label: 'Script & Setup', icon: Code2},
  {id: 'logs', label: 'Activity Log', icon: History},
];

export function Sidebar({
  activeView,
  onSelectView,
  endpoints,
  activeEndpointId,
  onSelectEndpoint,
  onCreateEndpoint,
  onDeleteEndpoint,
  logCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateEndpoint(trimmed);
    setNewName('');
    setAdding(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-5 h-14 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('send');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 rounded-md"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="5" fill="#15803d" />
            <path
              d="M5 7.5C5 6.94772 5.44772 6.5 6 6.5H18C18.5523 6.5 19 6.94772 19 7.5V16.5C19 17.0523 18.5523 17.5 18 17.5H6C5.44772 17.5 5 17.0523 5 16.5V7.5Z"
              stroke="white"
              strokeWidth="1.5"
            />
            <path d="M5 10.5H19M10 10.5V17.5" stroke="white" strokeWidth="1.5" />
          </svg>
          <span className="font-display text-[16px] font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            SheetBridge
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="px-3 py-4 space-y-1 shrink-0" aria-label="Workspace sections">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 ${
                isActive
                  ? 'bg-sheet-50 text-sheet-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-sheet-700' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'logs' && logCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-sheet-700' : 'text-slate-400'
                  }`}
                >
                  {logCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 pt-4 pb-2 border-t border-slate-100 flex-1 overflow-y-auto min-h-0">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-500">
            Saved endpoints
          </span>
          <button
            type="button"
            onClick={() => setAdding((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-sheet-700 hover:text-sheet-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 rounded px-1 py-0.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        {adding && (
          <form onSubmit={handleAddSubmit} className="mb-3 flex items-center gap-1.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Leads Sheet"
              autoFocus
              className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sheet-700 focus:outline-none focus:ring-1 focus:ring-sheet-700"
            />
            <button
              type="submit"
              aria-label="Save new endpoint"
              className="p-1.5 rounded-md bg-sheet-700 text-white hover:bg-sheet-800 shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        <div className="space-y-1">
          {endpoints.map((ep) => {
            const selected = ep.id === activeEndpointId;
            return (
              <div
                key={ep.id}
                className={`group flex items-center justify-between gap-2 rounded-md px-2.5 py-2 transition-colors ${
                  selected ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectEndpoint(ep.id);
                    onCloseMobile();
                  }}
                  className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sheet-700 rounded"
                >
                  <div className="text-[13px] font-medium truncate">
                    {ep.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {ep.sheetName ? `Tab: ${ep.sheetName}` : 'First tab'}
                    {ep.lastStatus === 'active'
                      ? ' · Active'
                      : ep.lastStatus === 'error'
                        ? ' · Error'
                        : ' · Unchecked'}
                  </div>
                </button>
                {endpoints.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteEndpoint(ep.id)}
                    aria-label={`Delete ${ep.name}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-slate-400 hover:text-red-600 transition-opacity shrink-0 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-slate-200 text-xs text-slate-500 shrink-0">
        Endpoints and logs are stored locally in your browser.
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close overlay"
            className="fixed inset-0 bg-slate-900/30"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
