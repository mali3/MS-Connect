import React, { useState, useEffect } from 'react';
import { StorageService } from '../services/storage';
import { CSVService } from '../services/csvService';
import { Resource, ContactMessage, SubmissionStatus, ResourceType, AppConfig } from '../types';
import { GeminiService } from '../services/geminiService';

const downloadCSV = (data: any[], filename: string) => {
    if (!data.length) return;
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(obj => Object.values(obj).map(v => `"${v}"`).join(',')).join('\n');
    const csvContent = "data:text/csv;charset=utf-8," + headers + "\n" + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'RESOURCES' | 'MESSAGES' | 'SETTINGS'>('RESOURCES');
  const [resources, setResources] = useState<Resource[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [config, setConfig] = useState<AppConfig>({ externalCsvUrl: '' });
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    refreshData();
  }, []);

  const refreshData = () => {
    setResources(StorageService.getResources());
    setMessages(StorageService.getMessages());
    setConfig(StorageService.getConfig());
  };

  const handleStatusChange = (id: string, newStatus: SubmissionStatus) => {
    const res = resources.find(r => r.id === id);
    if (res) {
      StorageService.saveResource({ ...res, status: newStatus });
      refreshData();
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this resource?")) {
      StorageService.deleteResource(id);
      refreshData();
    }
  };

  const handleAnalyzeMessage = async (msg: ContactMessage) => {
    setAnalyzingId(msg.id);
    const summary = await GeminiService.summarizeMessage(msg.message);
    const updatedMsg = { ...msg, aiSummary: summary };
    StorageService.updateMessage(updatedMsg);
    refreshData();
    setAnalyzingId(null);
  };

  const handleSaveConfig = () => {
    StorageService.saveConfig(config);
    alert('Settings saved. Refresh the home page to see external data.');
  };

  const handleSyncNow = async () => {
    if (!config.externalCsvUrl) return;
    setSyncing(true);
    try {
      await CSVService.fetchExternalData(config.externalCsvUrl);
      const newConfig = { ...config, lastSync: new Date().toISOString() };
      setConfig(newConfig);
      StorageService.saveConfig(newConfig);
      alert('Sync successful! Data from your Google Sheet will now be visible on the map.');
    } catch (e) {
      alert('Sync failed. Please check the URL and ensure the sheet is published to the web as CSV.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-[#fff4eb] min-h-screen pb-12">
      <div className="bg-stone-950 text-white px-6 py-4 shadow-md flex justify-between items-center border-b border-stone-800">
        <h1 className="text-xl font-bold tracking-tight">Admin Dashboard</h1>
        <div className="text-sm text-orange-300 font-mono">MS-CONNECT-ADMIN-v2.0</div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="flex flex-wrap gap-4 mb-6 items-center">
          <button
            onClick={() => setActiveTab('RESOURCES')}
            className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'RESOURCES' ? 'bg-orange-600 text-white shadow-lg' : 'bg-white/90 text-stone-700 hover:bg-orange-100/50 border border-orange-200/80'}`}
          >
            Manage Resources
          </button>
          <button
            onClick={() => setActiveTab('MESSAGES')}
            className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'MESSAGES' ? 'bg-orange-600 text-white shadow-lg' : 'bg-white/90 text-stone-700 hover:bg-orange-100/50 border border-orange-200/80'}`}
          >
            Contact Messages
          </button>
          <button
            onClick={() => setActiveTab('SETTINGS')}
            className={`px-4 py-2 rounded-lg font-medium transition ${activeTab === 'SETTINGS' ? 'bg-orange-600 text-white shadow-lg' : 'bg-white/90 text-stone-700 hover:bg-orange-100/50 border border-orange-200/80'}`}
          >
            External Data (CSV)
          </button>
          
          <div className="flex-grow"></div>
          
          <button 
            onClick={() => downloadCSV(resources, 'ms_resources_export.csv')}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 flex items-center gap-2 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
            Export to CSV
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {activeTab === 'RESOURCES' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-800 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3">Name</th>
                    <th className="px-6 py-3">Type</th>
                    <th className="px-6 py-3">Location</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resources.map((res) => (
                    <tr key={res.id} className="hover:bg-slate-50 transition">
                      <td className="px-6 py-4 font-medium text-slate-900">{res.name}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase
                          ${res.type === ResourceType.SPECIALIST ? 'bg-blue-100 text-blue-800' : ''}
                          ${res.type === ResourceType.REHAB ? 'bg-pink-100 text-pink-800' : ''}
                          ${res.type === ResourceType.SUPPORT ? 'bg-orange-100 text-orange-800' : ''}
                          ${res.type === ResourceType.NUTRITION ? 'bg-green-100 text-green-800' : ''}
                        `}>
                          {res.type}
                        </span>
                      </td>
                      <td className="px-6 py-4">{res.city}, {res.zip}</td>
                      <td className="px-6 py-4">
                        <select 
                          value={res.status}
                          onChange={(e) => handleStatusChange(res.id, e.target.value as SubmissionStatus)}
                          className={`rounded border px-2 py-1 text-xs font-bold outline-none
                            ${res.status === SubmissionStatus.APPROVED ? 'border-green-300 text-green-700 bg-green-50' : ''}
                            ${res.status === SubmissionStatus.PENDING ? 'border-yellow-300 text-yellow-700 bg-yellow-50' : ''}
                            ${res.status === SubmissionStatus.REJECTED ? 'border-red-300 text-red-700 bg-red-50' : ''}
                          `}
                        >
                          <option value={SubmissionStatus.APPROVED}>APPROVED</option>
                          <option value={SubmissionStatus.PENDING}>PENDING</option>
                          <option value={SubmissionStatus.REJECTED}>REJECTED</option>
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <button onClick={() => handleDelete(res.id)} className="text-red-600 hover:text-red-800 font-medium">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'MESSAGES' && (
             <div className="divide-y divide-slate-100">
               {messages.length === 0 && <div className="p-12 text-center text-slate-400 italic">No messages received yet.</div>}
               {messages.map((msg) => (
                 <div key={msg.id} className="p-6 hover:bg-slate-50 transition">
                   <div className="flex justify-between mb-2">
                     <h3 className="font-bold text-slate-900">{msg.name} <span className="font-normal text-slate-500 text-sm ml-2">&lt;{msg.email}&gt;</span></h3>
                     <span className="text-xs text-slate-400">{new Date(msg.date).toLocaleDateString()}</span>
                   </div>
                   <p className="text-slate-700 mb-4">{msg.message}</p>
                   
                   <div className="bg-slate-100 rounded-lg p-3 border border-slate-200">
                     <div className="flex items-center justify-between mb-1">
                       <span className="text-[10px] font-black text-indigo-700 uppercase tracking-widest flex items-center gap-1">
                         <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8z"/><path d="M12 6a1 1 0 0 0-1 1v4H7a1 1 0 0 0 0 2h4v4a1 1 0 0 0 2 0v-4h4a1 1 0 0 0 0-2h-4V7a1 1 0 0 0-1-1z"/></svg>
                         AI Insight Summary
                       </span>
                       {!msg.aiSummary && (
                         <button 
                           onClick={() => handleAnalyzeMessage(msg)}
                           disabled={analyzingId === msg.id}
                           className="text-[10px] bg-white border border-slate-300 px-2 py-0.5 rounded shadow-sm hover:bg-slate-50 disabled:opacity-50 font-bold uppercase"
                         >
                           {analyzingId === msg.id ? 'Analyzing...' : 'Generate Summary'}
                         </button>
                       )}
                     </div>
                     {msg.aiSummary ? (
                       <p className="text-sm text-slate-600 leading-relaxed italic border-l-2 border-indigo-400 pl-3 py-1">"{msg.aiSummary}"</p>
                     ) : (
                       <p className="text-xs text-slate-400">Click generate to extract core intent via Gemini.</p>
                     )}
                   </div>
                 </div>
               ))}
             </div>
          )}

          {activeTab === 'SETTINGS' && (
            <div className="p-8 max-w-2xl">
              <h3 className="text-lg font-bold text-slate-900 mb-2">Google Sheets Database Link</h3>
              <p className="text-sm text-slate-500 mb-6">
                Connect an external spreadsheet to populate points on the map automatically. 
                Ensure your Google Sheet is <strong>"Published to the web"</strong> as a <strong>CSV</strong> file.
              </p>
              
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">CSV URL / Google Sheets Link</label>
                  <input 
                    type="url" 
                    className="w-full border-2 border-slate-200 rounded-lg px-4 py-3 focus:border-indigo-500 outline-none transition font-mono text-sm"
                    placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                    value={config.externalCsvUrl}
                    onChange={(e) => setConfig({ ...config, externalCsvUrl: e.target.value })}
                  />
                </div>

                <div className="flex items-center gap-4">
                  <button 
                    onClick={handleSaveConfig}
                    className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-indigo-700 shadow-md transition"
                  >
                    Save Link
                  </button>
                  <button 
                    onClick={handleSyncNow}
                    disabled={!config.externalCsvUrl || syncing}
                    className="bg-white border-2 border-slate-200 text-slate-700 px-6 py-2 rounded-lg font-bold hover:bg-slate-50 disabled:opacity-50 transition flex items-center gap-2"
                  >
                    {syncing ? 'Syncing...' : 'Sync Now'}
                    {!syncing && (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                    )}
                  </button>
                </div>

                {config.lastSync && (
                   <div className="mt-4 p-4 bg-indigo-50 rounded-lg border border-indigo-100 flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></div>
                      <span className="text-xs text-indigo-700 font-medium">Last successful sync: {new Date(config.lastSync).toLocaleString()}</span>
                   </div>
                )}

                <div className="mt-8 p-4 bg-slate-100 rounded-lg border border-slate-200">
                  <h4 className="text-xs font-black uppercase tracking-widest text-slate-500 mb-2">Required Columns in CSV</h4>
                  <ul className="text-xs text-slate-600 space-y-1 font-mono">
                    <li>• name (e.g. "Hospital Center")</li>
                    <li>• lat (e.g. "42.3470")</li>
                    <li>• lng (e.g. "-83.0600")</li>
                    <li>• type (e.g. "Specialist", "Rehab")</li>
                    <li>• address, city, zip, description (optional)</li>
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