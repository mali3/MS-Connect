import React, { useEffect, useMemo, useState } from 'react';
import { Treatment } from '../types';

interface TreatmentsBoardProps {
  treatments: Treatment[];
}

const EMPTY_FILTERS = { name: '', type: '', frequency: '', description: '' };

const getTypeColor = (type: string) => {
  const t = type.toUpperCase();
  if (t.includes('INJECTABLE')) return 'bg-brand-100 text-brand-900 border-brand-200';
  if (t.includes('ORAL')) return 'bg-amber-100 text-amber-900 border-amber-200';
  if (t.includes('INFUSION')) return 'bg-stone-200 text-stone-900 border-stone-300';
  return 'bg-brand-50 text-brand-900 border-brand-200';
};

const PAGE_SIZE = 40;

const TreatmentsBoard: React.FC<TreatmentsBoardProps> = ({ treatments }) => {
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const uniqueTypes = useMemo(
    () => Array.from(new Set(treatments.map((t) => t.type.trim()).filter(Boolean))).sort(),
    [treatments],
  );

  const filteredTreatments = useMemo(() => {
    const contains = (value: string, needle: string) => value.toLowerCase().includes(needle.toLowerCase());
    return treatments.filter(
      (t) =>
        contains(t.name, filters.name) &&
        // Exact match so "Oral" cannot also select "Oral / Infusion" variants unintentionally.
        (!filters.type || t.type.trim() === filters.type) &&
        contains(t.frequency, filters.frequency) &&
        contains(t.description, filters.description),
    );
  }, [treatments, filters]);

  const visibleTreatments = filteredTreatments.slice(0, visibleCount);
  const remaining = filteredTreatments.length - visibleTreatments.length;

  useEffect(() => setVisibleCount(PAGE_SIZE), [filters]);

  const handleFilterChange = (key: keyof typeof filters, value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const filterInputClass =
    'w-full rounded border border-brand-200 px-3 py-1.5 text-xs outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20';

  const hasActiveFilters = Object.values(filters).some(Boolean);

  return (
    <div className="overflow-hidden rounded-2xl border border-brand-200/80 bg-white/95 shadow-xl">
      <div className="flex flex-col items-start justify-between gap-4 bg-stone-950 p-5 sm:p-6 md:flex-row md:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">FDA-approved MS treatments</h2>
          <p className="mt-1 text-sm text-brand-200/80">
            Disease-modifying therapies (DMTs) and symptomatic medications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFilters({ ...EMPTY_FILTERS })}
          disabled={!hasActiveFilters}
          className="w-full rounded-lg border border-stone-700 bg-stone-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-stone-300 transition hover:bg-brand-600 hover:text-white disabled:opacity-40 disabled:hover:bg-stone-800 disabled:hover:text-stone-300 md:w-auto"
        >
          Reset filters
        </button>
      </div>

      <div className="border-b border-brand-100 bg-brand-50/70 px-5 py-3 text-xs leading-relaxed text-stone-700 sm:px-6">
        <strong className="font-semibold text-stone-900">Educational resource only:</strong> Listings are compiled from
        public sources and are not clinically verified, endorsed, or a substitute for personalized medical advice.
        Always confirm medication details, dosing, and safety information with a qualified healthcare professional and
        the linked prescribing or source documentation.
      </div>

      {/* ------------------------------------------------- mobile filter panel */}
      <div className="grid grid-cols-1 gap-3 border-b border-brand-100 bg-brand-50/40 p-4 sm:grid-cols-2 md:hidden">
        <div>
          <label htmlFor="tx-m-name" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Search name
          </label>
          <input id="tx-m-name" type="search" className={filterInputClass} value={filters.name} onChange={(e) => handleFilterChange('name', e.target.value)} />
        </div>
        <div>
          <label htmlFor="tx-m-type" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Type
          </label>
          <select id="tx-m-type" className={filterInputClass} value={filters.type} onChange={(e) => handleFilterChange('type', e.target.value)}>
            <option value="">All types</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ------------------------------------------------------ mobile results */}
      <ul className="divide-y divide-brand-100 md:hidden">
        {filteredTreatments.length === 0 ? (
          <li className="p-10 text-center text-sm font-medium italic text-stone-400">
            No treatments match your current filters.
          </li>
        ) : (
          visibleTreatments.map((t, idx) => (
            <li key={`${t.name}-${idx}`} className="p-4 transition-colors hover:bg-brand-50/40 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-sm font-bold leading-tight text-stone-900">{t.name}</h3>
                <span className={`shrink-0 rounded border px-2 py-1 text-[9px] font-black uppercase ${getTypeColor(t.type)}`}>
                  {t.type || 'N/A'}
                </span>
              </div>
              <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-500">
                {t.frequency || 'Frequency varies'}
              </p>
              {t.description && (
                <p className="mt-2.5 text-xs font-medium leading-relaxed text-stone-700">{t.description}</p>
              )}
              {t.url && (
                <a
                  href={t.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-[10px] font-black uppercase text-brand-600 hover:text-brand-800"
                >
                  Learn more
                  <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                  </svg>
                </a>
              )}
            </li>
          ))
        )}
      </ul>

      {/* ------------------------------------------------------- desktop table */}
      <div className="hidden max-h-[700px] overflow-auto md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">
            FDA-approved multiple sclerosis treatments, filterable by name, type, frequency and description
          </caption>
          <colgroup>
            <col className="w-[25%]" />
            <col className="w-[12%]" />
            <col className="w-[15%]" />
            <col className="w-[48%]" />
          </colgroup>
          <thead className="sticky top-0 z-20">
            <tr className="border-b border-brand-200 bg-brand-50">
              {['Treatment name', 'Type', 'Frequency', 'Description & clinical notes'].map((h) => (
                <th key={h} scope="col" className="px-5 py-4 text-[10px] font-black uppercase tracking-widest text-stone-500">
                  {h}
                </th>
              ))}
            </tr>
            <tr className="border-b-2 border-brand-100 bg-white shadow-sm">
              <td className="px-4 py-2">
                <label htmlFor="tx-name" className="sr-only">
                  Search treatment names
                </label>
                <input id="tx-name" type="search" placeholder="Search name…" className={filterInputClass} value={filters.name} onChange={(e) => handleFilterChange('name', e.target.value)} />
              </td>
              <td className="px-4 py-2">
                <label htmlFor="tx-type" className="sr-only">
                  Filter by type
                </label>
                <select id="tx-type" className={filterInputClass} value={filters.type} onChange={(e) => handleFilterChange('type', e.target.value)}>
                  <option value="">All types</option>
                  {uniqueTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </td>
              <td className="px-4 py-2">
                <label htmlFor="tx-frequency" className="sr-only">
                  Filter by frequency
                </label>
                <input id="tx-frequency" type="search" placeholder="Frequency…" className={filterInputClass} value={filters.frequency} onChange={(e) => handleFilterChange('frequency', e.target.value)} />
              </td>
              <td className="px-4 py-2">
                <label htmlFor="tx-description" className="sr-only">
                  Search descriptions
                </label>
                <input id="tx-description" type="search" placeholder="Keyword search…" className={filterInputClass} value={filters.description} onChange={(e) => handleFilterChange('description', e.target.value)} />
              </td>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-100">
            {filteredTreatments.length > 0 ? (
              visibleTreatments.map((t, idx) => (
                <tr key={`${t.name}-${idx}`} className="transition-colors hover:bg-brand-50/50">
                  <td className="px-5 py-5">
                    <div className="mb-1 text-sm font-bold leading-tight text-stone-900">{t.name}</div>
                    {t.url && (
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[10px] font-black uppercase text-brand-600 hover:text-brand-800"
                      >
                        Learn more
                        <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                        </svg>
                      </a>
                    )}
                  </td>
                  <td className="px-5 py-5">
                    <span className={`inline-block whitespace-nowrap rounded border px-2 py-1 text-[9px] font-black uppercase ${getTypeColor(t.type)}`}>
                      {t.type || 'N/A'}
                    </span>
                  </td>
                  <td className="px-5 py-5">
                    <div className="text-[11px] font-bold uppercase tracking-tight text-stone-700">
                      {t.frequency || 'Varies'}
                    </div>
                  </td>
                  <td className="px-5 py-5">
                    <div className="text-xs font-medium leading-relaxed text-stone-700">{t.description}</div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="bg-brand-50/20 px-6 py-24 text-center font-medium italic text-stone-400">
                  <svg className="mx-auto mb-4 h-12 w-12 text-brand-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  No treatments match your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {remaining > 0 && (
        <div className="border-t border-brand-100 bg-white p-4 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="rounded-full border-2 border-brand-300 px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-brand-800 transition hover:bg-brand-50"
          >
            Show {Math.min(remaining, PAGE_SIZE)} more
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-200 bg-brand-50/50 p-4 text-[10px] font-bold uppercase tracking-widest text-stone-500">
        <span aria-live="polite">
          Showing <span className="text-brand-700">{visibleTreatments.length}</span> of {filteredTreatments.length}{' '}
          matching treatments ({treatments.length} total)
        </span>
        <span>Educational info only &mdash; confirm with your clinician &amp; official sources</span>
      </div>
    </div>
  );
};

export default TreatmentsBoard;
