import { useMemo, useState } from 'react';
import { Heart, RotateCw, Star, X } from 'lucide-react';
import type { Destination } from '../../types.ts';
import { formatCurrency } from '../../lib/api.ts';
import { SafeImage } from './SafeImage.tsx';
import { TiltFlipCard } from './TiltFlipCard.tsx';
import { Reveal3D } from './Reveal3D.tsx';

interface DestinationsPageProps {
  destinations: Destination[];
  wishlistIds: string[];
  recentIds: string[];
  onToggleWishlist: (destinationId: string) => void;
  onSelectDestination: (destinationId: string) => void;
}

export function DestinationsPage({
  destinations,
  wishlistIds,
  recentIds,
  onToggleWishlist,
  onSelectDestination,
}: DestinationsPageProps) {
  const [query, setQuery] = useState('');
  const [destType, setDestType] = useState('All');
  const [maxBudget, setMaxBudget] = useState('');
  const [sortBy, setSortBy] = useState('popularity');
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>({});

  const types = useMemo(() => {
    const unique = Array.from(new Set(destinations.map((d) => d.destination_type || 'Explore'))).sort();
    return ['All', ...unique];
  }, [destinations]);

  const recentDestinations = useMemo(
    () =>
      recentIds
        .map((id) => destinations.find((d) => d.destination_id === id))
        .filter((d): d is Destination => Boolean(d))
        .slice(0, 4),
    [recentIds, destinations]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const maxB = Number(maxBudget);
    const list = destinations.filter((d) => {
      if (destType !== 'All' && (d.destination_type || 'Explore') !== destType) return false;
      if (Number.isFinite(maxB) && maxB > 0 && d.estimated_budget > maxB) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q) ||
        (d.destination_type || '').toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'price_asc') list.sort((a, b) => a.estimated_budget - b.estimated_budget);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.estimated_budget - a.estimated_budget);
    else if (sortBy === 'rating') list.sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0));
    else if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else list.sort((a, b) => ((b.booking_count || 0) + (b.review_count || 0)) - ((a.booking_count || 0) + (a.review_count || 0)) || a.name.localeCompare(b.name));
    return list;
  }, [destinations, query, destType, maxBudget, sortBy]);

  const toggleFlip = (id: string) => {
    setFlippedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const clearFilters = () => {
    setQuery('');
    setDestType('All');
    setMaxBudget('');
    setSortBy('popularity');
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="font-display text-4xl font-bold text-white mb-2">Destinations</h1>
        <p className="text-slate-400">
          Smart-filter by destination type, budget, or popularity. Save favourites to your wishlist or flip any card for highlights.
        </p>
      </div>

      {/* Smart Filter Bar */}
      <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-5 mb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-4">
          <label htmlFor="dest-q" className="block text-xs font-medium text-slate-400 mb-1.5">Search name, country, or highlight</label>
          <input
            id="dest-q"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Santorini, temple, alpine..."
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
        </div>
        <div className="lg:col-span-3">
          <label htmlFor="dest-type" className="block text-xs font-medium text-slate-400 mb-1.5">Destination type</label>
          <select
            id="dest-type"
            value={destType}
            onChange={(e) => setDestType(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          >
            {types.map((t) => (
              <option key={t} value={t}>{t === 'All' ? 'All types' : t}</option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="dest-budget" className="block text-xs font-medium text-slate-400 mb-1.5">Max budget ($)</label>
          <input
            id="dest-budget"
            type="number"
            min="100"
            value={maxBudget}
            onChange={(e) => setMaxBudget(e.target.value)}
            placeholder="3000"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
          />
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="dest-sort" className="block text-xs font-medium text-slate-400 mb-1.5">Sort by</label>
          <select
            id="dest-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          >
            <option value="popularity">Popularity</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>
        <div className="lg:col-span-1">
          <button
            type="button"
            onClick={clearFilters}
            title="Clear all filters"
            className="w-full inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Recently Viewed Strip */}
      {recentDestinations.length > 0 && (
        <div className="mb-8">
          <div className="text-xs font-semibold text-slate-400 mb-2.5">Recently Viewed</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {recentDestinations.map((d) => (
              <button
                key={d.destination_id}
                type="button"
                onClick={() => onSelectDestination(d.destination_id)}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-[#1E3250] bg-[#0C172B] hover:border-sky-500/60 text-left cursor-pointer"
              >
                <SafeImage src={d.image} alt={d.name} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{d.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{d.country}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="text-xs text-slate-400 mb-5">
        Showing <strong className="text-white">{filtered.length}</strong> of {destinations.length} destination{destinations.length === 1 ? '' : 's'}
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[#1E3250] rounded-xl p-10 text-center bg-[#0C172B]">
          <p className="text-slate-400 mb-3">No destinations matched your current search criteria.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="text-sm font-semibold text-sky-400 hover:underline cursor-pointer"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((dest, idx) => {
            const wished = wishlistIds.includes(dest.destination_id);
            return (
              <Reveal3D key={dest.destination_id} delay={idx * 60}>
                <TiltFlipCard
                  flipped={Boolean(flippedMap[dest.destination_id])}
                  front={
                    <article className="group flex flex-col h-full bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-hidden">
                      <div
                        onClick={() => onSelectDestination(dest.destination_id)}
                        className="aspect-[4/3] overflow-hidden bg-slate-900 cursor-pointer relative"
                      >
                        <SafeImage
                          src={dest.image}
                          alt={dest.name}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWishlist(dest.destination_id);
                          }}
                          aria-label={wished ? `Remove ${dest.name} from wishlist` : `Add ${dest.name} to wishlist`}
                          className="absolute top-3 right-3 p-2 rounded-full bg-[#060D1A]/80 border border-slate-700 hover:border-rose-400 transition-colors cursor-pointer"
                        >
                          <Heart className={`w-4 h-4 ${wished ? 'fill-rose-500 text-rose-500' : 'text-slate-200'}`} />
                        </button>
                      </div>
                      <div className="p-5 flex flex-col flex-1">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1.5">
                          <span className="truncate">{dest.country} · {dest.destination_type || dest.region}</span>
                          {(dest.review_count || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-400 shrink-0">
                              <Star className="w-3.5 h-3.5 fill-amber-400" />
                              {dest.average_rating} ({dest.review_count})
                            </span>
                          )}
                        </div>
                        <h2
                          onClick={() => onSelectDestination(dest.destination_id)}
                          className="text-lg font-semibold text-white mb-2 cursor-pointer hover:text-sky-300"
                        >
                          {dest.name}
                        </h2>
                        <p className="text-sm text-slate-300 mb-4 flex-1 line-clamp-2">{dest.description}</p>
                        <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 text-sm">
                          <span className="font-mono tabular-nums font-semibold text-white">
                            Est. {formatCurrency(dest.estimated_budget)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFlip(dest.destination_id);
                              }}
                              aria-label={`Flip ${dest.name} details`}
                              className="p-1.5 rounded-md border border-slate-700 text-slate-300 hover:border-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectDestination(dest.destination_id)}
                              className="btn-3d px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              View Details
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  }
                  back={
                    <article className="flex flex-col h-full bg-gradient-to-br from-[#07192f] via-[#0b3556] to-[#0f766e] text-white border border-sky-700/60 rounded-xl p-6">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-medium text-sky-200">{dest.destination_type || dest.region} · {dest.country}</span>
                        <button
                          type="button"
                          onClick={() => toggleFlip(dest.destination_id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-100 hover:text-white cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          Front
                        </button>
                      </div>
                      <h2 className="font-display text-2xl font-bold mb-2">{dest.name}</h2>
                      <p className="text-xs text-sky-100/90 mb-4">Best season: {dest.best_season}</p>
                      <ul className="space-y-2 text-sm text-sky-50 flex-1">
                        {dest.highlights.map((h) => (
                          <li key={h}>• {h}</li>
                        ))}
                      </ul>
                      <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-between">
                        <span className="font-mono tabular-nums font-semibold">From {formatCurrency(dest.estimated_budget)}</span>
                        <button
                          type="button"
                          onClick={() => onSelectDestination(dest.destination_id)}
                          className="btn-3d px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          Explore
                        </button>
                      </div>
                    </article>
                  }
                />
              </Reveal3D>
            );
          })}
        </div>
      )}
    </section>
  );
}
