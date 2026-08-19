import React, { useEffect, useMemo, useState } from 'react';
import { ClinicalTrial } from '../types';

interface TrialsBoardProps {
  trials: ClinicalTrial[];
}

const EMPTY_FILTERS = {
  title: '',
  status: '',
  conditions: '',
  interventions: '',
  sex: '',
  age: '',
  locations: '',
};

const getStatusColor = (status: string) => {
  const s = status.toUpperCase();
  if (s.includes('RECRUITING') && !s.includes('NOT')) return 'bg-emerald-100 text-emerald-900 border-emerald-200';
  if (s.includes('COMPLETED')) return 'bg-stone-200 text-stone-900 border-stone-300';
  if (s.includes('TERMINATED') || s.includes('WITHDRAWN')) return 'bg-red-100 text-red-900 border-red-200';
  if (s.includes('ACTIVE')) return 'bg-amber-100 text-amber-900 border-amber-200';
  return 'bg-brand-50 text-brand-900 border-brand-200';
};

/** Rendering all ~800 studies at once made mobile scrolling crawl. */
const PAGE_SIZE = 50;

const TrialsBoard: React.FC<TrialsBoardProps> = ({ trials }) => {
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const uniqueStatuses = useMemo(
    () => Array.from(new Set(trials.map((t) => t.status.trim()).filter(Boolean))).sort(),
    [trials],
  );

  const uniqueSexes = useMemo(
    () => Array.from(new Set(trials.map((t) => t.sex.trim().toUpperCase()).filter(Boolean))).sort(),
    [trials],
  );

  const filteredTrials = useMemo(() => {
    const contains = (value: string, needle: string) => value.toLowerCase().includes(needle.toLowerCase());
    return trials.filter(
      (t) =>
        contains(t.title, filters.title) &&
        // Exact match: "ACTIVE_NOT_RECRUITING" used to also match a "RECRUITING" selection.
        (!filters.status || t.status.trim() === filters.status) &&
        contains(t.conditions, filters.conditions) &&
        contains(t.interventions, filters.interventions) &&
        // Exact match: selecting MALE used to also return every FEMALE study,
        // because "female".includes("male") is true.
        (!filters.sex || t.sex.trim().toUpperCase() === filters.sex) &&
        contains(t.age, filters.age) &&
        contains(t.locations, filters.locations),
    );
  }, [trials, filters]);

  const visibleTrials = filteredTrials.slice(0, visibleCount);
  const remaining = filteredTrials.length - visibleTrials.length;

  // Any filter change starts the list over from the top.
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
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">Research registry</h2>
          <p className="mt-1 text-sm text-brand-200/80">
            Browse and filter {trials.length} multiple sclerosis studies.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFilters({ ...EMPTY_FILTERS })}
          disabled={!hasActiveFilters}
          className="w-full rounded-lg border border-stone-700 bg-stone-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-stone-300 transition hover:bg-brand-600 hover:text-white disabled:opacity-40 disabled:hover:bg-stone-800 disabled:hover:text-stone-300 md:w-auto"
        >
          Reset all filters
        </button>
      </div>

      {/* ------------------------------------------------- mobile filter panel */}
      <div className="grid grid-cols-1 gap-3 border-b border-brand-100 bg-brand-50/40 p-4 sm:grid-cols-2 lg:hidden">
        <div>
          <label htmlFor="trial-m-title" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Search titles
          </label>
          <input id="trial-m-title" type="search" className={filterInputClass} value={filters.title} onChange={(e) => handleFilterChange('title', e.target.value)} />
        </div>
        <div>
          <label htmlFor="trial-m-status" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Status
          </label>
          <select id="trial-m-status" className={filterInputClass} value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
            <option value="">All statuses</option>
            {uniqueStatuses.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="trial-m-cond" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Conditions
          </label>
          <input id="trial-m-cond" type="search" className={filterInputClass} value={filters.conditions} onChange={(e) => handleFilterChange('conditions', e.target.value)} />
        </div>
        <div>
          <label htmlFor="trial-m-loc" className="mb-1 block text-[10px] font-black uppercase tracking-widest text-stone-500">
            Location
          </label>
          <input id="trial-m-loc" type="search" className={filterInputClass} value={filters.locations} onChange={(e) => handleFilterChange('locations', e.target.value)} />
        </div>
      </div>

      {/* ------------------------------------------------------ mobile results */}
      <ul className="divide-y divide-brand-100 lg:hidden">
        {filteredTrials.length === 0 ? (
          <li className="p-10 text-center text-sm font-medium italic text-stone-400">
            No clinical trials match your current filters.
          </li>
        ) : (
          visibleTrials.map((trial, idx) => (
            <li key={`${trial.url || trial.title}-${idx}`} className="p-4 transition-colors hover:bg-brand-50/40 sm:p-5">
              <a
                href={trial.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold leading-snug text-brand-700 underline-offset-2 hover:underline"
              >
                {trial.title}
              </a>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className={`rounded border px-2 py-1 text-[9px] font-black uppercase ${getStatusColor(trial.status)}`}>
                  {trial.status.replace(/_/g, ' ') || 'Unknown'}
                </span>
                {trial.sex && (
                  <span className="rounded border border-stone-200 bg-stone-50 px-2 py-1 text-[9px] font-black uppercase text-stone-600">
                    {trial.sex}
                  </span>
                )}
                {trial.age && <span className="text-[11px] font-semibold text-stone-500">{trial.age}</span>}
              </div>
              <dl className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-stone-600">
                {trial.conditions && (
                  <div>
                    <dt className="inline font-black uppercase tracking-wider text-stone-400">Conditions: </dt>
                    <dd className="inline">{trial.conditions.replace(/\|/g, ', ')}</dd>
                  </div>
                )}
                {trial.interventions && (
                  <div>
                    <dt className="inline font-black uppercase tracking-wider text-stone-400">Interventions: </dt>
                    <dd className="inline italic">{trial.interventions.replace(/\|/g, ', ')}</dd>
                  </div>
                )}
                {trial.locations && (
                  <div>
                    <dt className="inline font-black uppercase tracking-wider text-stone-400">Locations: </dt>
                    <dd className="inline">{trial.locations}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))
        )}
      </ul>

      {/* ------------------------------------------------------- desktop table */}
      <div className="hidden max-h-[700px] overflow-auto lg:block">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">
            Multiple sclerosis clinical trials, filterable by title, status, condition, intervention, sex, age and
            location
          </caption>
          <colgroup>
            {/* These add up to exactly 100%; the previous set summed to 115% and
                pushed the last column out of the container. */}
            <col className="w-[25%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
            <col className="w-[14%]" />
            <col className="w-[9%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
          </colgroup>
          <thead className="sticky top-0 z-20">
            <tr className="border-b border-brand-200 bg-brand-50">
              {['Study title', 'Status', 'Conditions', 'Interventions', 'Sex', 'Age range', 'Locations'].map((h) => (
                <th key={h} scope="col" className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-stone-500">
                  {h}
                </th>
              ))}
            </tr>
            <tr className="border-b-2 border-brand-100 bg-white shadow-sm">
              <td className="px-3 py-2">
                <label htmlFor="trial-title" className="sr-only">
                  Search study titles
                </label>
                <input id="trial-title" type="search" placeholder="Search titles…" className={filterInputClass} value={filters.title} onChange={(e) => handleFilterChange('title', e.target.value)} />
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-status" className="sr-only">
                  Filter by status
                </label>
                <select id="trial-status" className={filterInputClass} value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
                  <option value="">All</option>
                  {uniqueStatuses.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-conditions" className="sr-only">
                  Filter by condition
                </label>
                <input id="trial-conditions" type="search" placeholder="Conditions…" className={filterInputClass} value={filters.conditions} onChange={(e) => handleFilterChange('conditions', e.target.value)} />
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-interventions" className="sr-only">
                  Filter by intervention
                </label>
                <input id="trial-interventions" type="search" placeholder="Drugs / tools…" className={filterInputClass} value={filters.interventions} onChange={(e) => handleFilterChange('interventions', e.target.value)} />
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-sex" className="sr-only">
                  Filter by sex
                </label>
                <select id="trial-sex" className={filterInputClass} value={filters.sex} onChange={(e) => handleFilterChange('sex', e.target.value)}>
                  <option value="">Any</option>
                  {uniqueSexes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-age" className="sr-only">
                  Filter by age range
                </label>
                <input id="trial-age" type="search" placeholder="Age…" className={filterInputClass} value={filters.age} onChange={(e) => handleFilterChange('age', e.target.value)} />
              </td>
              <td className="px-3 py-2">
                <label htmlFor="trial-locations" className="sr-only">
                  Filter by location
                </label>
                <input id="trial-locations" type="search" placeholder="Region…" className={filterInputClass} value={filters.locations} onChange={(e) => handleFilterChange('locations', e.target.value)} />
              </td>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-100">
            {filteredTrials.length > 0 ? (
              visibleTrials.map((trial, idx) => (
                <tr key={`${trial.url || trial.title}-${idx}`} className="group transition-colors hover:bg-brand-50/50">
                  <td className="px-4 py-4">
                    <a
                      href={trial.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-sm font-bold text-brand-700 group-hover:underline"
                      title={trial.title}
                    >
                      {trial.title}
                    </a>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`inline-block rounded border px-2 py-1 text-[9px] font-black uppercase ${getStatusColor(trial.status)}`}>
                      {trial.status.replace(/_/g, ' ') || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="text-[11px] font-medium text-stone-700 line-clamp-2" title={trial.conditions}>
                      {trial.conditions.replace(/\|/g, ', ')}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="text-[11px] italic text-stone-700 line-clamp-2" title={trial.interventions}>
                      {trial.interventions.replace(/\|/g, ', ') || 'No intervention data'}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-center text-[11px] font-bold text-stone-500">{trial.sex || '—'}</td>
                  <td className="px-4 py-4 text-[11px] text-stone-600">{trial.age || '—'}</td>
                  <td className="px-4 py-4">
                    <div className="text-[11px] leading-relaxed text-stone-600 line-clamp-2" title={trial.locations}>
                      {trial.locations || 'Multi-center'}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="bg-brand-50/20 px-6 py-24 text-center font-medium italic text-stone-400">
                  <svg className="mx-auto mb-4 h-12 w-12 text-brand-200" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  No clinical trials match your current filters.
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
          Showing <span className="text-brand-700">{visibleTrials.length}</span> of {filteredTrials.length} matching
          studies ({trials.length} total)
        </span>
        <span>Source: ClinicalTrials.gov</span>
      </div>
    </div>
  );
};

export default TrialsBoard;
