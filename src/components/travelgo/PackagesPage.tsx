import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import type { Destination, TravelPackage } from '../../types.ts';
import type { SearchFilters } from './HomePage.tsx';
import { SafeImage } from './SafeImage.tsx';
import { TiltFlipCard } from './TiltFlipCard.tsx';
import { Reveal3D } from './Reveal3D.tsx';

interface PackagesPageProps {
  destinations: Destination[];
  initialFilters: SearchFilters;
  pendingCoupon?: string;
  onBookPackage: (packageId: string) => void;
}

export function PackagesPage({ destinations, initialFilters, pendingCoupon, onBookPackage }: PackagesPageProps) {
  const [q, setQ] = useState(initialFilters.q);
  const [destinationId, setDestinationId] = useState('');
  const [destinationType, setDestinationType] = useState('all');
  const [durationFilter, setDurationFilter] = useState('all');
  const [date, setDate] = useState(initialFilters.date);
  const [maxBudget, setMaxBudget] = useState(initialFilters.maxBudget);
  const [travellers, setTravellers] = useState(initialFilters.travellers || '1');
  const [sort, setSort] = useState('price_asc');
  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const destTypes = useMemo(
    () => Array.from(new Set(destinations.map((d) => d.destination_type || 'Explore'))).sort(),
    [destinations]
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (destinationId) params.set('destination_id', destinationId);
    if (destinationType && destinationType !== 'all') params.set('destination_type', destinationType);
    if (durationFilter === 'short') params.set('max_duration', '5');
    if (durationFilter === 'medium') {
      params.set('min_duration', '6');
      params.set('max_duration', '7');
    }
    if (durationFilter === 'long') params.set('min_duration', '8');
    if (date) params.set('date', date);
    if (maxBudget) params.set('max_budget', maxBudget);
    if (travellers) params.set('travellers', travellers);
    if (sort) params.set('sort', sort);

    setLoading(true);
    setError('');
    apiRequest<{ packages: TravelPackage[] }>(`/api/packages?${params.toString()}`)
      .then((res) => {
        if (active) setPackages(res.packages);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load packages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, destinationId, destinationType, durationFilter, date, maxBudget, travellers, sort]);

  const resetFilters = () => {
    setQ('');
    setDestinationId('');
    setDestinationType('all');
    setDurationFilter('all');
    setDate('');
    setMaxBudget('');
    setTravellers('1');
    setSort('price_asc');
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-white mb-2">Travel Packages</h1>
          <p className="text-slate-400">Filter by destination, trip type, duration, travel date, budget ceiling, or popularity.</p>
        </div>
        {pendingCoupon && (
          <div className="px-3.5 py-2 rounded-lg bg-sky-950/60 border border-sky-500/40 text-xs text-sky-200">
            Coupon <strong className="font-mono text-sky-300">{pendingCoupon}</strong> ready for checkout
          </div>
        )}
      </div>

      <div className="tg-glass rounded-xl p-5 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label htmlFor="pk-q" className="block text-xs font-medium text-slate-400 mb-1.5">Search</label>
          <input
            id="pk-q"
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Keyword, city, or country..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="pk-dest" className="block text-xs font-medium text-slate-400 mb-1.5">Destination</label>
          <select
            id="pk-dest"
            value={destinationId}
            onChange={(e) => setDestinationId(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          >
            <option value="">All destinations</option>
            {destinations.map((d) => (
              <option key={d.destination_id} value={d.destination_id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pk-type" className="block text-xs font-medium text-slate-400 mb-1.5">Destination type</label>
          <select
            id="pk-type"
            value={destinationType}
            onChange={(e) => setDestinationType(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          >
            <option value="all">All types</option>
            {destTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pk-duration" className="block text-xs font-medium text-slate-400 mb-1.5">Duration</label>
          <select
            id="pk-duration"
            value={durationFilter}
            onChange={(e) => setDurationFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          >
            <option value="all">Any length</option>
            <option value="short">Short (1–5 days)</option>
            <option value="medium">Classic (6–7 days)</option>
            <option value="long">Extended (8+ days)</option>
          </select>
        </div>
        <div>
          <label htmlFor="pk-date" className="block text-xs font-medium text-slate-400 mb-1.5">Travel date</label>
          <input
            id="pk-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="pk-budget" className="block text-xs font-medium text-slate-400 mb-1.5">Max budget ($)</label>
          <input
            id="pk-budget"
            type="number"
            min="100"
            value={maxBudget}
            onChange={(e) => setMaxBudget(e.target.value)}
            placeholder="3000"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="pk-guests" className="block text-xs font-medium text-slate-400 mb-1.5">Travellers</label>
          <input
            id="pk-guests"
            type="number"
            min="1"
            max="20"
            value={travellers}
            onChange={(e) => setTravellers(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
          />
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor="pk-sort" className="block text-xs font-medium text-slate-400 mb-1.5">Sort by</label>
            <select
              id="pk-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
            >
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="popularity">Most Popular</option>
              <option value="duration_asc">Duration: Shortest</option>
              <option value="duration_desc">Duration: Longest</option>
              <option value="title">Title (A-Z)</option>
            </select>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            title="Clear all filters"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
      </div>

      <div className="text-xs text-slate-400 mb-5">
        {loading ? 'Filtering packages...' : <>Showing <strong className="text-white">{packages.length}</strong> available package{packages.length === 1 ? '' : 's'}</>}
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg border border-rose-900 bg-rose-950/60 text-rose-200 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-xl bg-slate-900 border border-[#1E3250]" />
          ))}
        </div>
      ) : packages.length === 0 ? (
        <div className="border border-[#1E3250] rounded-xl p-10 text-center bg-[#0C172B]">
          <p className="text-slate-400 mb-3">No travel packages match your current filters.</p>
          <button type="button" onClick={resetFilters} className="text-sm font-semibold text-sky-400 hover:underline cursor-pointer">
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {packages.map((pkg, idx) => (
            <Reveal3D key={pkg.package_id} delay={idx * 55}>
              <TiltFlipCard
                front={
                  <article
                    className={`group tg-glass flex flex-col h-full rounded-xl overflow-hidden ${
                      idx === 0 ? 'tg-popular-card' : ''
                    }`}
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                      <SafeImage src={pkg.destination_image} alt={pkg.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      <span className="tg-shimmer-badge pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white">
                        {idx === 0 ? 'Most Popular' : 'Save 15% · OCEAN15'}
                      </span>
                      <span className="tg-price-float pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-md font-mono tabular-nums text-xs font-bold text-white">
                        {formatCurrency(pkg.price)}
                      </span>
                    </div>
                    <div className="p-5 flex flex-col flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1.5">
                        <span>{pkg.destination_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pkg.duration_label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{pkg.availability} seats left</span>
                      </div>
                      <h2 className="text-lg font-semibold text-white mb-2">{pkg.title}</h2>
                      <p className="text-sm text-slate-300 mb-4 flex-1 line-clamp-2">{pkg.description}</p>
                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                        <span className="font-mono tabular-nums font-semibold text-white">
                          {formatCurrency(pkg.price)} <span className="text-xs font-sans font-normal text-slate-400">/ guest</span>
                        </span>
                        <button
                          type="button"
                          disabled={pkg.availability < 1}
                          onClick={() => onBookPackage(pkg.package_id)}
                          className="btn-3d px-4 py-2 rounded-lg disabled:opacity-50 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {pkg.availability > 0 ? 'Book Now' : 'Sold Out'}
                        </button>
                      </div>
                    </div>
                  </article>
                }
              />
            </Reveal3D>
          ))}
        </div>
      )}
    </section>
  );
}
