import React, { useState, useMemo } from 'react';
import { ClinicalTrial } from '../types';

interface TrialsBoardProps {
  trials: ClinicalTrial[];
}

const TrialsBoard: React.FC<TrialsBoardProps> = ({ trials }) => {
  const [filters, setFilters] = useState({
    title: '',
    status: '',
    conditions: '',
    interventions: '',
    sex: '',
    age: '',
    locations: ''
  });

  const uniqueStatuses = useMemo(() => Array.from(new Set(trials.map(t => t.status))), [trials]);

  const filteredTrials = useMemo(() => {
    return trials.filter(t => {
      return (
        t.title.toLowerCase().includes(filters.title.toLowerCase()) &&
        t.status.toLowerCase().includes(filters.status.toLowerCase()) &&
        t.conditions.toLowerCase().includes(filters.conditions.toLowerCase()) &&
        t.interventions.toLowerCase().includes(filters.interventions.toLowerCase()) &&
        t.sex.toLowerCase().includes(filters.sex.toLowerCase()) &&
        t.age.toLowerCase().includes(filters.age.toLowerCase()) &&
        t.locations.toLowerCase().includes(filters.locations.toLowerCase())
      );
    });
  }, [trials, filters]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => setFilters({
    title: '',
    status: '',
    conditions: '',
    interventions: '',
    sex: '',
    age: '',
    locations: ''
  });

  const getStatusColor = (status: string) => {
    const s = status.toUpperCase();
    if (s.includes('RECRUITING')) return 'bg-orange-100 text-orange-900 border-orange-200';
    if (s.includes('COMPLETED')) return 'bg-stone-200 text-stone-900 border-stone-300';
    if (s.includes('TERMINATED')) return 'bg-red-100 text-red-900 border-red-200';
    if (s.includes('ACTIVE')) return 'bg-amber-100 text-amber-900 border-amber-200';
    if (s.includes('INVITATION')) return 'bg-orange-50 text-orange-900 border-orange-200';
    return 'bg-stone-100 text-stone-800 border-stone-200';
  };

  return (
    <div className="bg-white/95 rounded-2xl shadow-xl border border-orange-200/80 overflow-hidden">
      <div className="p-6 bg-stone-950 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Comprehensive Research Registry</h2>
          <p className="text-orange-200/80 text-sm mt-1">Browse and filter {trials.length} active Multiple Sclerosis clinical studies.</p>
        </div>
        <button 
          onClick={resetFilters}
          className="px-4 py-2 bg-stone-800 text-stone-300 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-orange-600 hover:text-white transition border border-stone-700"
        >
          Reset All Filters
        </button>
      </div>

      <div className="overflow-x-auto max-h-[700px] overflow-y-auto">
        <table className="w-full text-left border-collapse table-fixed">
          <thead className="sticky top-0 z-20">
            <tr className="bg-orange-50/60 border-b border-orange-200">
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[30%]">Study Title & URL</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[12%]">Status</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[18%]">Conditions</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[15%]">Interventions</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[8%] text-center">Sex</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[12%]">Age Range</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[20%]">Locations</th>
            </tr>
            <tr className="bg-white border-b-2 border-orange-100 shadow-sm">
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Search titles..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.title}
                  onChange={(e) => handleFilterChange('title', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <select 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                >
                  <option value="">All Statuses</option>
                  {uniqueStatuses.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                </select>
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Filter conditions..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.conditions}
                  onChange={(e) => handleFilterChange('conditions', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Filter drugs/tools..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.interventions}
                  onChange={(e) => handleFilterChange('interventions', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <select 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20 text-center"
                  value={filters.sex}
                  onChange={(e) => handleFilterChange('sex', e.target.value)}
                >
                  <option value="">Any</option>
                  <option value="ALL">ALL</option>
                  <option value="FEMALE">FEMALE</option>
                  <option value="MALE">MALE</option>
                </select>
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Filter age..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.age}
                  onChange={(e) => handleFilterChange('age', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Filter region..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.locations}
                  onChange={(e) => handleFilterChange('locations', e.target.value)}
                />
              </td>
            </tr>
          </thead>
          <tbody className="divide-y divide-orange-100">
            {filteredTrials.length > 0 ? (
              filteredTrials.map((trial, idx) => (
                <tr key={idx} className="hover:bg-orange-50/50 transition-colors group">
                  <td className="px-6 py-4">
                    <a 
                      href={trial.url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-orange-600 font-bold hover:text-orange-800 text-sm block leading-tight truncate group-hover:underline"
                      title={trial.title}
                    >
                      {trial.title}
                    </a>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded text-[9px] font-black uppercase border whitespace-nowrap ${getStatusColor(trial.status)}`}>
                      {trial.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-[11px] text-stone-700 font-medium line-clamp-2" title={trial.conditions}>
                      {trial.conditions.replace(/\|/g, ', ')}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-[11px] text-stone-700 italic line-clamp-2" title={trial.interventions}>
                      {trial.interventions || 'No intervention data'}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-[11px] text-center font-bold text-stone-500">
                    {trial.sex}
                  </td>
                  <td className="px-6 py-4 text-[11px] text-stone-600">
                    {trial.age}
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-[11px] text-stone-600 leading-relaxed line-clamp-2" title={trial.locations}>
                      {trial.locations || 'Global / Multi-center'}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-6 py-32 text-center text-stone-400 italic font-medium bg-orange-50/20">
                  <svg className="w-12 h-12 mx-auto mb-4 text-orange-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  No clinical trials found matching your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="p-4 bg-orange-50/50 border-t border-orange-200 flex justify-between items-center text-[10px] text-stone-500 font-bold uppercase tracking-widest">
        <div className="flex gap-4">
           <span>Total Database: {trials.length}</span>
           <span className="text-orange-600 font-black">Filtered Results: {filteredTrials.length}</span>
        </div>
        <span>Last Sync: {new Date().toLocaleDateString()} via ClinicalTrials.gov</span>
      </div>
    </div>
  );
};

export default TrialsBoard;