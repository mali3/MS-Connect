import React, { useEffect, useState } from 'react';
import { StorageService } from '../services/storage';
import { CSVService } from '../services/csvService';
import { GeminiService } from '../services/geminiService';
import { AppConfig, ContactMessage, Resource, ResourceType, SubmissionStatus } from '../types';
import { SITE_NAME } from '../seo';

interface AdminPanelProps {
  onSignOut: () => void;
}

const CSV_COLUMNS: { key: keyof Resource; label: string }[] = [
  { key: 'id', label: 'ID' },
  { key: 'name', label: 'Name' },
  { key: 'type', label: 'Type' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'Zip Code' },
  { key: 'phone', label: 'Phone' },
  { key: 'lat', label: 'Latitude' },
  { key: 'lng', label: 'Longitude' },
  { key: 'url', label: 'URL' },
  { key: 'status', label: 'Status' },
  { key: 'description', label: 'Description' },
];

/**
 * The previous export built a `data:` URI and ran it through encodeURI(), which
 * corrupted any value containing `#`, `&` or a quote. A Blob with proper RFC 4180
 * quoting handles all of it.
 */
const downloadResourcesCSV = (rows: Resource[], filename: string) => {
  if (rows.length === 0) return;
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [
    CSV_COLUMNS.map((c) => escape(c.label)).join(','),
    ...rows.map((row) => CSV_COLUMNS.map((c) => escape(row[c.key])).join(',')),
  ].join('\r\n');

  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const TYPE_BADGE: Record<string, string> = {
  [ResourceType.SPECIALIST]: 'bg-blue-100 text-blue-800',
  [ResourceType.REHAB]: 'bg-pink-100 text-pink-800',
  [ResourceType.SUPPORT]: 'bg-brand-100 text-brand-800',
  [ResourceType.NUTRITION]: 'bg-green-100 text-green-800',
};

const STATUS_BADGE: Record<string, string> = {
  [SubmissionStatus.APPROVED]: 'border-green-300 text-green-700 bg-green-50',
  [SubmissionStatus.PENDING]: 'border-yellow-300 text-yellow-700 bg-yellow-50',
  [SubmissionStatus.REJECTED]: 'border-red-300 text-red-700 bg-red-50',
};

const AdminPanel: React.FC<AdminPanelProps> = ({ onSignOut }) => {
  const [activeTab, setActiveTab] = useState<'RESOURCES' | 'MESSAGES' | 'SETTINGS'>('RESOURCES');
  const [resources, setResources] = useState<Resource[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [config, setConfig] = useState<AppConfig>({ externalCsvUrl: '' });
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const refreshData = () => {
    setResources(StorageService.getResources());
    setMessages(StorageService.getMessages());
    setConfig(StorageService.getConfig());
  };

  useEffect(refreshData, []);

  // Auto-dismiss the status banner so it never lingers as stale information.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleStatusChange = (id: string, newStatus: SubmissionStatus) => {
    const res = resources.find((r) => r.id === id);
    if (!res) return;
    StorageService.saveResource({ ...res, status: newStatus });
    refreshData();
  };

  const handleDelete = (id: string) => {
    if (!window.confirm('Delete this resource? This cannot be undone.')) return;
    StorageService.deleteResource(id);
    refreshData();
  };

  const handleAnalyzeMessage = async (msg: ContactMessage) => {
    setAnalyzingId(msg.id);
    const summary = await GeminiService.summarizeMessage(msg.message);
    StorageService.updateMessage({ ...msg, aiSummary: summary });
    refreshData();
    setAnalyzingId(null);
  };

  const handleSyncNow = async () => {
    if (!config.externalCsvUrl) return;
    setSyncing(true);
    try {
      const rows = await CSVService.fetchExternalData(config.externalCsvUrl);
      if (rows.length === 0) {
        // fetchExternalData swallows failures and returns [], so an empty result
        // used to be reported as a successful sync.
        setNotice({ tone: 'error', text: 'Sync returned no rows. Check the URL and that the sheet is published as CSV.' });
        return;
      }
      const newConfig = { ...config, lastSync: new Date().toISOString() };
      setConfig(newConfig);
      StorageService.saveConfig(newConfig);
      setNotice({ tone: 'ok', text: `Sync successful — ${rows.length} rows read from the sheet.` });
    } catch {
      setNotice({ tone: 'error', text: 'Sync failed. Check the URL and your connection.' });
    } finally {
      setSyncing(false);
    }
  };

  const tabButton = (key: typeof activeTab, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setActiveTab(key)}
      aria-current={activeTab === key ? 'true' : undefined}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
        activeTab === key
          ? 'bg-brand-600 text-white shadow-lg'
          : 'border border-brand-200/80 bg-white/90 text-stone-700 hover:bg-brand-100/50'
      }`}
    >
      {label}
    </button>
  );

  const pendingCount = resources.filter((r) => r.status === SubmissionStatus.PENDING).length;

  return (
    <div className="min-h-screen bg-ivory pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-800 bg-brand-900 px-4 py-4 text-white shadow-sm sm:px-6">
        <h1 className="text-lg font-bold tracking-tight sm:text-xl">{SITE_NAME} admin dashboard</h1>
        <div className="flex items-center gap-4">
          {pendingCount > 0 && (
            <span className="rounded-full bg-yellow-500/20 px-3 py-1 text-xs font-bold text-yellow-200">
              {pendingCount} pending
            </span>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] rounded-lg border border-brand-400/60 px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#E2EFEC] transition hover:border-accent-300 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        {notice && (
          <p
            role="status"
            className={`mb-6 rounded-lg border px-4 py-3 text-sm font-semibold ${
              notice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {notice.text}
          </p>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-3">
          {tabButton('RESOURCES', 'Manage resources')}
          {tabButton('MESSAGES', 'Contact messages')}
          {tabButton('SETTINGS', 'External data (CSV)')}
          <div className="flex-grow" />
          <button
            type="button"
            onClick={() => downloadResourcesCSV(resources, 'connect-ms-resources.csv')}
            disabled={resources.length === 0}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-40"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export to CSV
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          {activeTab === 'RESOURCES' && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm text-stone-600">
                <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-800">
                  <tr>
                    <th scope="col" className="px-6 py-3">Name</th>
                    <th scope="col" className="px-6 py-3">Type</th>
                    <th scope="col" className="px-6 py-3">Location</th>
                    <th scope="col" className="px-6 py-3">Status</th>
                    <th scope="col" className="px-6 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {resources.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center italic text-stone-400">
                        No locally stored resources yet. Live listings are read directly from the Google Sheets.
                      </td>
                    </tr>
                  )}
                  {resources.map((res) => (
                    <tr key={res.id} className="transition hover:bg-stone-50">
                      <td className="px-6 py-4 font-medium text-stone-900">{res.name}</td>
                      <td className="px-6 py-4">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${TYPE_BADGE[res.type] ?? 'bg-stone-100 text-stone-700'}`}>
                          {res.type}
                        </span>
                      </td>
                      <td className="px-6 py-4">{[res.city, res.state, res.zip].filter(Boolean).join(', ')}</td>
                      <td className="px-6 py-4">
                        <label htmlFor={`status-${res.id}`} className="sr-only">
                          Status for {res.name}
                        </label>
                        <select
                          id={`status-${res.id}`}
                          value={res.status}
                          onChange={(e) => handleStatusChange(res.id, e.target.value as SubmissionStatus)}
                          className={`rounded border px-2 py-1 text-xs font-bold outline-none ${STATUS_BADGE[res.status] ?? ''}`}
                        >
                          <option value={SubmissionStatus.APPROVED}>APPROVED</option>
                          <option value={SubmissionStatus.PENDING}>PENDING</option>
                          <option value={SubmissionStatus.REJECTED}>REJECTED</option>
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() => handleDelete(res.id)}
                          className="font-medium text-red-600 transition hover:text-red-800"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'MESSAGES' && (
            <div className="divide-y divide-stone-100">
              {messages.length === 0 && (
                <p className="p-12 text-center italic text-stone-400">No messages received yet.</p>
              )}
              {messages.map((msg) => (
                <article key={msg.id} className="p-6 transition hover:bg-stone-50">
                  <div className="mb-2 flex flex-wrap justify-between gap-2">
                    <h3 className="font-bold text-stone-900">
                      {msg.name}{' '}
                      <a href={`mailto:${msg.email}`} className="ml-2 text-sm font-normal text-stone-500 underline">
                        {msg.email}
                      </a>
                    </h3>
                    <time dateTime={msg.date} className="text-xs text-stone-400">
                      {new Date(msg.date).toLocaleString()}
                    </time>
                  </div>
                  <p className="mb-4 whitespace-pre-wrap text-stone-700">{msg.message}</p>

                  <div className="rounded-lg border border-stone-200 bg-stone-100 p-3">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-brand-700">
                        AI insight summary
                      </span>
                      {!msg.aiSummary && (
                        <button
                          type="button"
                          onClick={() => handleAnalyzeMessage(msg)}
                          disabled={analyzingId === msg.id}
                          className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase shadow-sm transition hover:bg-stone-50 disabled:opacity-50"
                        >
                          {analyzingId === msg.id ? 'Analyzing…' : 'Generate summary'}
                        </button>
                      )}
                    </div>
                    {msg.aiSummary ? (
                      <p className="border-l-2 border-brand-400 py-1 pl-3 text-sm italic leading-relaxed text-stone-600">
                        {msg.aiSummary}
                      </p>
                    ) : (
                      <p className="text-xs text-stone-400">Generate a one-line summary of the sender's intent.</p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'SETTINGS' && (
            <div className="max-w-2xl p-6 sm:p-8">
              <h2 className="mb-2 text-lg font-bold text-stone-900">Google Sheets database link</h2>
              <p className="mb-6 text-sm text-stone-500">
                Connect an external spreadsheet to populate map points automatically. The sheet must be{' '}
                <strong>published to the web</strong> as <strong>CSV</strong>.
              </p>

              <div className="space-y-6">
                <div>
                  <label htmlFor="csv-url" className="mb-2 block text-sm font-semibold text-stone-700">
                    CSV URL / Google Sheets link
                  </label>
                  <input
                    id="csv-url"
                    type="url"
                    className="w-full rounded-lg border-2 border-stone-200 px-4 py-3 font-mono text-sm outline-none transition focus:border-brand-500"
                    placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                    value={config.externalCsvUrl}
                    onChange={(e) => setConfig({ ...config, externalCsvUrl: e.target.value })}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      StorageService.saveConfig(config);
                      setNotice({ tone: 'ok', text: 'Settings saved.' });
                    }}
                    className="rounded-lg bg-brand-600 px-6 py-2.5 font-bold text-white shadow-md transition hover:bg-brand-700"
                  >
                    Save link
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={!config.externalCsvUrl || syncing}
                    className="rounded-lg border-2 border-stone-200 bg-white px-6 py-2.5 font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
                  >
                    {syncing ? 'Syncing…' : 'Sync now'}
                  </button>
                </div>

                {config.lastSync && (
                  <p className="rounded-lg border border-brand-100 bg-brand-50 p-4 text-xs font-medium text-brand-800">
                    Last successful sync: {new Date(config.lastSync).toLocaleString()}
                  </p>
                )}

                <div className="rounded-lg border border-stone-200 bg-stone-100 p-4">
                  <h3 className="mb-2 text-xs font-black uppercase tracking-widest text-stone-500">
                    Recognised CSV columns
                  </h3>
                  <ul className="space-y-1 font-mono text-xs text-stone-600">
                    <li>• name / clinic name / specialist name</li>
                    <li>• address, city, state, zip</li>
                    <li>• lat, lng (optional — derived from zip when missing)</li>
                    <li>• type (Specialist, Rehab, Support, Nutrition)</li>
                    <li>• contact / phone, url, description</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
