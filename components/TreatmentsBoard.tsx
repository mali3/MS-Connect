import React, { useState, useMemo } from 'react';
import { Treatment } from '../types';

interface TreatmentsBoardProps {
  treatments: Treatment[];
}

const TreatmentsBoard: React.FC<TreatmentsBoardProps> = ({ treatments }) => {
  const [filters, setFilters] = useState({
    name: '',
    type: '',
    frequency: '',
    description: ''
  });

  const uniqueTypes = useMemo(() => Array.from(new Set(treatments.map(t => t.type.trim()).filter(t => t !== ''))), [treatments]);

  const filteredTreatments = useMemo(() => {
    return treatments.filter(t => {
      return (
        t.name.toLowerCase().includes(filters.name.toLowerCase()) &&
        t.type.toLowerCase().includes(filters.type.toLowerCase()) &&
        t.frequency.toLowerCase().includes(filters.frequency.toLowerCase()) &&
        t.description.toLowerCase().includes(filters.description.toLowerCase())
      );
    });
  }, [treatments, filters]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => setFilters({
    name: '',
    type: '',
    frequency: '',
    description: ''
  });

  const getTypeColor = (type: string) => {
    const t = type.toUpperCase();
    if (t.includes('INJECTABLE')) return 'bg-orange-100 text-orange-900 border-orange-200';
    if (t.includes('ORAL')) return 'bg-amber-100 text-amber-900 border-amber-200';
    if (t.includes('INFUSION')) return 'bg-stone-200 text-stone-900 border-stone-300';
    return 'bg-orange-50 text-orange-900 border-orange-200';
  };

  return (
    <div className="bg-white/95 rounded-2xl shadow-xl border border-orange-200/80 overflow-hidden">
      <div className="p-6 bg-stone-950 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">FDA-Approved MS Treatments</h2>
          <p className="text-orange-200/80 text-sm mt-1">Explore current disease-modifying therapies (DMTs) and symptomatic medications.</p>
        </div>
        <button 
          onClick={resetFilters}
          className="px-4 py-2 bg-stone-800 text-stone-300 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-orange-600 hover:text-white transition border border-stone-700"
        >
          Reset Filters
        </button>
      </div>

      <div className="overflow-x-auto max-h-[700px] overflow-y-auto">
        <table className="w-full text-left border-collapse table-fixed">
          <thead className="sticky top-0 z-20">
            <tr className="bg-orange-50/60 border-b border-orange-200">
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[25%]">Treatment Name</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[12%]">Type</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[15%]">Frequency</th>
              <th className="px-6 py-4 text-[10px] font-black uppercase text-stone-500 tracking-widest w-[48%]">Description & Clinical Notes</th>
            </tr>
            <tr className="bg-white border-b-2 border-orange-100 shadow-sm">
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Search name..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.name}
                  onChange={(e) => handleFilterChange('name', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <select 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.type}
                  onChange={(e) => handleFilterChange('type', e.target.value)}
                >
                  <option value="">All Types</option>
                  {uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Filter frequency..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.frequency}
                  onChange={(e) => handleFilterChange('frequency', e.target.value)}
                />
              </td>
              <td className="px-4 py-2">
                <input 
                  type="text" 
                  placeholder="Keyword search description..." 
                  className="w-full px-3 py-1.5 text-xs border border-orange-200 rounded outline-none focus:ring-2 focus:ring-orange-500/20"
                  value={filters.description}
                  onChange={(e) => handleFilterChange('description', e.target.value)}
                />
              </td>
            </tr>
          </thead>
          <tbody className="divide-y divide-orange-100">
            {filteredTreatments.length > 0 ? (
              filteredTreatments.map((t, idx) => (
                <tr key={idx} className="hover:bg-orange-50/50 transition-colors group">
                  <td className="px-6 py-5">
                    <div className="font-bold text-stone-900 text-sm leading-tight mb-1">{t.name}</div>
                    <a 
                      href={t.url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-orange-600 text-[10px] font-black uppercase hover:text-orange-800 flex items-center gap-1"
                    >
                      Learn More
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path></svg>
                    </a>
                  </td>
                  <td className="px-6 py-5">
                    <span className={`px-2 py-1 rounded text-[9px] font-black uppercase border whitespace-nowrap ${getTypeColor(t.type)}`}>
                      {t.type || 'N/A'}
                    </span>
                  </td>
                  <td className="px-6 py-5">
                    <div className="text-[11px] text-stone-700 font-bold uppercase tracking-tight">
                      {t.frequency || 'Varies'}
                    </div>
                  </td>
                  <td className="px-6 py-5">
                    <div className="text-xs text-stone-700 leading-relaxed font-medium">
                      {t.description}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-6 py-32 text-center text-stone-400 italic font-medium bg-orange-50/20">
                  <svg className="w-12 h-12 mx-auto mb-4 text-orange-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  No treatments found matching your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="p-4 bg-orange-50/50 border-t border-orange-200 flex justify-between items-center text-[10px] text-stone-500 font-bold uppercase tracking-widest">
        <div className="flex gap-4">
           <span>Treatment Database: {treatments.length}</span>
           <span className="text-orange-600 font-black">Filtered Results: {filteredTreatments.length}</span>
        </div>
        <span>Data verified via NMSS & Mayoclinic</span>
      </div>
    </div>
  );
};

export default TreatmentsBoard;