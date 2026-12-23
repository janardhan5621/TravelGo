import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2, Bus, Compass, Plane, RotateCw, Search, Train } from 'lucide-react';
import type { Destination, TravelPackage } from '../../types.ts';
import { formatCurrency } from '../../lib/api.ts';
import { SafeImage } from './SafeImage.tsx';
import { HeroGlobe3D } from './HeroGlobe3D.tsx';
import { HoloFlight3D } from './HoloFlight3D.tsx';
import { TiltFlipCard } from './TiltFlipCard.tsx';
import { Reveal3D } from './Reveal3D.tsx';
import type { HubTab } from './TravelHubPage.tsx';

export interface SearchFilters {
  q: string;
  date: string;
  maxBudget: string;
  travellers: string;
}

interface HomePageProps {
  destinations: Destination[];
  packages: TravelPackage[];
  onSearchPackages: (filters: SearchFilters) => void;
  onOpenHub: (tab: HubTab, query?: string, maxPrice?: string) => void;
  onSelectDestination: (destinationId: string) => void;
  onBookPackage: (packageId: string) => void;
  onViewAllDestinations: () => void;
  onViewAllPackages: () => void;
}

type SearchMode = HubTab | 'package';

const SEARCH_MODES: { id: SearchMode; label: string; placeholder: string; cta: string }[] = [
  { id: 'all', label: 'All Modes', placeholder: 'Santorini, Kyoto, Zurich, Alleppey...', cta: 'Search All' },
  { id: 'flight', label: 'Flights', placeholder: 'City, airport, or route...', cta: 'Search Flights' },
  { id: 'train', label: 'Trains', placeholder: 'Station, city, or corridor...', cta: 'Search Trains' },
  { id: 'bus', label: 'Buses', placeholder: 'Origin, stop, or destination...', cta: 'Search Buses' },
  { id: 'hotel', label: 'Hotels', placeholder: 'City, hotel name, or area...', cta: 'Search Hotels' },
  { id: 'package', label: 'Packages', placeholder: 'Santorini, Kyoto, Bali...', cta: 'Search Trips' },
];

export function HomePage({
  destinations,
  packages,
  onSearchPackages,
  onOpenHub,
  onSelectDestination,
  onBookPackage,
  onViewAllDestinations,
  onViewAllPackages,
}: HomePageProps) {
  const [searchMode, setSearchMode] = useState<SearchMode>('all');
  const [q, setQ] = useState('');
  const [date, setDate] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [travellers, setTravellers] = useState('2');
  const [flippedMap, setFlippedMap] = useState<Record<string, boolean>>({});
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [holoEnabled, setHoloEnabled] = useState(true);

  const activeModeMeta = SEARCH_MODES.find((m) => m.id === searchMode) || SEARCH_MODES[0];

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (searchMode === 'package') {
      onSearchPackages({ q, date, maxBudget, travellers });
      return;
    }
    onOpenHub(searchMode, q.trim(), maxBudget.trim());
  };

  const toggleFlip = (id: string) => {
    setFlippedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div>
      {/* 3D Ocean-Blue Hero Section with Rotating Three.js Globe & Sculpted Airliner */}
      <section
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setParallax({
            x: ((e.clientX - rect.left) / rect.width - 0.5) * 14,
            y: ((e.clientY - rect.top) / rect.height - 0.5) * 10,
          });
        }}
        onMouseLeave={() => setParallax({ x: 0, y: 0 })}
        className="tg-ocean-hero relative overflow-hidden text-[#F7FAFC]"
      >
        {/* Subtle synchronized zoom-in / zoom-out sky depth layer */}
        <div
          aria-hidden="true"
          className="tg-hero-zoom-bg pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 54% at 48% 46%, rgba(57, 169, 219, 0.24), transparent 64%), radial-gradient(ellipse 38% 30% at 14% 82%, rgba(255, 159, 67, 0.16), transparent 60%)',
          }}
        />

        {/* Open-sky 3D holographic passenger flight sweeping across the hero */}
        <HoloFlight3D active={holoEnabled} />

        {/* Drifting ambient cloud wisps (non-blocking) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="tg-cloud-wisp w-[460px] h-[170px] -top-12 -left-16 opacity-75" />
          <div
            className="tg-cloud-wisp w-[390px] h-[145px] top-24 right-8 opacity-60"
            style={{ animationDuration: '21s', animationDelay: '-5s' }}
          />
          <div
            className="tg-cloud-wisp w-[520px] h-[170px] bottom-8 left-1/3 opacity-45"
            style={{ animationDuration: '24s', animationDelay: '-10s' }}
          />
        </div>

        <div className="max-w-6xl mx-auto px-6 pt-12 pb-16 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 tg-hero-rise">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#A5E8F5] mb-3.5">
                <Plane className="w-3.5 h-3.5 text-[#FF9F43]" />
                <span>Curated Global Routes</span>
                <span aria-hidden="true">·</span>
                <span>Cloud-Ready Booking</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight text-[#F7FAFC] leading-[1.08] mb-5">
                Explore the world, one journey at a time.
              </h1>
              <p className="text-base sm:text-lg text-[#F7FAFC]/85 leading-relaxed max-w-xl mb-8">
                Discover amazing destinations, unforgettable experiences, and smarter ways to travel with TravelGo.
              </p>
              <div className="flex flex-wrap items-center gap-4 tg-hero-rise-delay">
                <button
                  type="button"
                  onClick={onViewAllDestinations}
                  className="btn-3d-sunset inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Destinations
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onViewAllPackages}
                  className="btn-3d-outline px-6 py-3 rounded-lg border border-[#A5E8F5]/45 bg-[#123B5D]/55 text-[#F7FAFC] hover:bg-[#123B5D] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start Your Journey
                </button>
                <button
                  type="button"
                  onClick={() => setHoloEnabled((prev) => !prev)}
                  aria-pressed={holoEnabled}
                  className={`inline-flex items-center gap-2 px-4 py-3 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    holoEnabled
                      ? 'border-[#A5E8F5]/55 bg-[#39A9DB]/20 text-[#A5E8F5]'
                      : 'border-[#A5E8F5]/25 bg-[#172B3A]/55 text-[#F7FAFC]/70 hover:text-[#F7FAFC]'
                  }`}
                >
                  <Plane className="w-3.5 h-3.5" />
                  <span>{holoEnabled ? 'Holo Flight: On' : 'Holo Flight: Off'}</span>
                </button>
              </div>
            </div>

            <div
              className="lg:col-span-6 relative transition-transform duration-300 ease-out"
              style={{ transform: `translate3d(${parallax.x * 0.45}px, ${parallax.y * 0.35}px, 0)` }}
            >
              <HeroGlobe3D />
              {/* Subtle floating destination labels around the globe */}
              <button
                type="button"
                onClick={() => onSelectDestination('dest-santorini')}
                className="tg-float-slow tg-glass-strong hidden sm:flex items-center gap-2 absolute top-6 left-2 px-3.5 py-2 rounded-lg text-xs font-medium text-[#F7FAFC] hover:border-[#A5E8F5] transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#39A9DB]" />
                <span>Santorini · $1,480</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectDestination('dest-kyoto')}
                className="tg-float-delayed tg-glass-strong hidden sm:flex items-center gap-2 absolute bottom-8 right-2 px-3.5 py-2 rounded-lg text-xs font-medium text-[#F7FAFC] hover:border-[#A5E8F5] transition-colors cursor-pointer"
              >
                <Plane className="w-3.5 h-3.5 text-[#FF9F43]" />
                <span>Kyoto · $1,820</span>
              </button>
            </div>
          </div>

          {/* Elevated All-in-One Glassmorphism Search & Booking Strip */}
          <form
            onSubmit={handleSearch}
            className="mt-10 tg-glass-strong text-[#F7FAFC] rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-5 border-b border-[#A5E8F5]/15 pb-3" role="tablist" aria-label="Booking mode">
              {SEARCH_MODES.map((m) => {
                const active = searchMode === m.id;
                const Icon =
                  m.id === 'flight'
                    ? Plane
                    : m.id === 'train'
                      ? Train
                      : m.id === 'bus'
                        ? Bus
                        : m.id === 'hotel'
                          ? Building2
                          : Compass;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSearchMode(m.id)}
                    className={`inline-flex items-center gap-1.5 text-sm font-semibold pb-2 -mb-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-[#A5E8F5] border-[#FF9F43]'
                        : 'text-[#F7FAFC]/70 border-transparent hover:text-[#F7FAFC]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4">
                <label htmlFor="hero-q" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1.5">
                  {searchMode === 'hotel' ? 'City or hotel' : searchMode === 'package' ? 'Destination or package' : 'Destination or route'}
                </label>
                <input
                  id="hero-q"
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={activeModeMeta.placeholder}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-sky-600"
                />
              </div>
              <div className="lg:col-span-3">
                <label htmlFor="hero-date" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1.5">
                  {searchMode === 'hotel' ? 'Check-in date' : 'Travel date'}
                </label>
                <input
                  id="hero-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-sky-600"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="hero-budget" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1.5">
                  {searchMode === 'hotel' ? 'Max / night ($)' : 'Max budget ($)'}
                </label>
                <input
                  id="hero-budget"
                  type="number"
                  min="20"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                  placeholder={searchMode === 'hotel' ? '300' : '2500'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums focus:border-sky-600"
                />
              </div>
              <div className="lg:col-span-1">
                <label htmlFor="hero-guests" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1.5">
                  Guests
                </label>
                <input
                  id="hero-guests"
                  type="number"
                  min="1"
                  max="20"
                  value={travellers}
                  onChange={(e) => setTravellers(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums focus:border-sky-600"
                />
              </div>
              <div className="lg:col-span-2">
                <button
                  type="submit"
                  className="btn-3d w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4 shrink-0" />
                  <span>{activeModeMeta.cta}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* One Website, Every Booking Mode */}
      <section className="max-w-6xl mx-auto px-6 pt-12">
        <Reveal3D>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Everything in One Place</h2>
              <p className="text-sm text-[#A5E8F5]/75 mt-1">
                No more jumping between four different sites — book flights, trains, buses, and hotels together in TravelGo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenHub('all')}
              className="btn-3d-outline inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#A5E8F5]/35 text-xs font-semibold text-[#A5E8F5] hover:border-[#39A9DB] whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
            >
              Compare All Modes
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </Reveal3D>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              tab: 'flight' as HubTab,
              title: 'Flights',
              detail: 'Domestic & international cabins with live seat maps.',
              cta: 'Browse flights',
              Icon: Plane,
            },
            {
              tab: 'train' as HubTab,
              title: 'Trains',
              detail: 'High-speed & sleeper coaches with instant berth selection.',
              cta: 'Browse trains',
              Icon: Train,
            },
            {
              tab: 'bus' as HubTab,
              title: 'Buses',
              detail: 'AC sleeper & executive intercity coaches with open seats.',
              cta: 'Browse buses',
              Icon: Bus,
            },
            {
              tab: 'hotel' as HubTab,
              title: 'Hotels',
              detail: 'Filter by city, star rating, price range, room & amenities.',
              cta: 'Browse hotels',
              Icon: Building2,
            },
          ].map(({ tab, title, detail, cta, Icon }, idx) => (
            <Reveal3D key={tab} delay={idx * 55}>
              <button
                type="button"
                onClick={() => onOpenHub(tab)}
                className="w-full h-full text-left tg-glass rounded-xl p-5 flex flex-col border border-[#A5E8F5]/18 hover:border-[#39A9DB] hover:-translate-y-1 transition-all duration-300 cursor-pointer group"
              >
                <Icon className="w-6 h-6 text-[#FF9F43] mb-3 transition-transform duration-300 group-hover:scale-110" />
                <h3 className="font-display text-xl font-bold text-white mb-1">{title}</h3>
                <p className="text-xs text-[#F7FAFC]/75 leading-relaxed flex-1 mb-4">{detail}</p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A5E8F5] group-hover:text-white">
                  {cta}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            </Reveal3D>
          ))}
        </div>
      </section>

      {/* Interactive 3D Destination Cards (Tilt + Flip) */}
      <section className="py-16 max-w-6xl mx-auto px-6">
        <Reveal3D>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
            <div>
              <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Popular Destinations</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Move across a card for 3D depth or flip to preview travel highlights.
              </p>
            </div>
            <button
              type="button"
              onClick={onViewAllDestinations}
              className="btn-3d-outline px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-sky-800 dark:text-sky-300 hover:border-sky-600 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All Destinations
            </button>
          </div>
        </Reveal3D>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {destinations.slice(0, 6).map((dest, idx) => (
            <Reveal3D key={dest.destination_id} delay={idx * 65}>
              <TiltFlipCard
                flipped={Boolean(flippedMap[dest.destination_id])}
                front={
                  <article className="group tg-glass flex flex-col h-full rounded-xl overflow-hidden">
                    <div
                      onClick={() => onSelectDestination(dest.destination_id)}
                      className="relative aspect-[4/3] overflow-hidden bg-slate-800 cursor-pointer"
                    >
                      <SafeImage
                        src={dest.image}
                        alt={`${dest.name}, ${dest.country}`}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <span className="tg-price-float pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold text-sky-100">
                        {dest.country}
                      </span>
                    </div>
                    <div className="p-5 flex flex-col flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                        <span>{dest.country}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dest.best_season}</span>
                      </div>
                      <h3
                        onClick={() => onSelectDestination(dest.destination_id)}
                        className="text-lg font-semibold text-slate-900 dark:text-white mb-2 cursor-pointer hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
                      >
                        {dest.name}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-4">{dest.description}</p>
                      <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-sm">
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          From {formatCurrency(dest.estimated_budget)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFlip(dest.destination_id);
                            }}
                            aria-label={`Flip ${dest.name} highlights`}
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-600 hover:text-sky-700 transition-colors cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectDestination(dest.destination_id)}
                            className="font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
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
                      <span className="text-xs font-medium text-sky-200">{dest.region} · {dest.country}</span>
                      <button
                        type="button"
                        onClick={() => toggleFlip(dest.destination_id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-100 hover:text-white cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        Front
                      </button>
                    </div>
                    <h3 className="font-display text-2xl font-bold mb-2">{dest.name}</h3>
                    <p className="text-xs text-sky-100/90 mb-4">Best time to visit: {dest.best_season}</p>
                    <ul className="space-y-2 text-sm text-sky-50 flex-1">
                      {dest.highlights.map((h) => (
                        <li key={h} className="leading-snug">• {h}</li>
                      ))}
                    </ul>
                    <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-between gap-3">
                      <span className="font-mono tabular-nums font-semibold">Est. {formatCurrency(dest.estimated_budget)}</span>
                      <button
                        type="button"
                        onClick={() => onSelectDestination(dest.destination_id)}
                        className="btn-3d px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Explore Packages
                      </button>
                    </div>
                  </article>
                }
              />
            </Reveal3D>
          ))}
        </div>
      </section>

      {/* Featured 3D Travel Packages */}
      <section className="border-t border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-6xl mx-auto px-6">
          <Reveal3D>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
              <div>
                <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Featured Packages</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">All-inclusive itineraries with verified live seat availability.</p>
              </div>
              <button
                type="button"
                onClick={onViewAllPackages}
                className="btn-3d-outline px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-sky-800 dark:text-sky-300 hover:border-sky-600 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
              >
                All Packages
              </button>
            </div>
          </Reveal3D>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {packages.slice(0, 3).map((pkg, idx) => (
              <Reveal3D key={pkg.package_id} delay={idx * 80}>
                <TiltFlipCard
                  front={
                    <article
                      className={`group tg-glass flex flex-col h-full rounded-xl overflow-hidden ${
                        idx === 0 ? 'tg-popular-card' : ''
                      }`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-slate-800">
                        <SafeImage
                          src={pkg.destination_image}
                          alt={pkg.title}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="tg-shimmer-badge pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white">
                          {idx === 0 ? 'Popular · OCEAN15' : 'Save 15% · OCEAN15'}
                        </span>
                        <span className="tg-price-float pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-md font-mono tabular-nums text-xs font-bold text-white">
                          {formatCurrency(pkg.price)}
                        </span>
                      </div>
                      <div className="p-5 flex flex-col flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
                          <span>{pkg.destination_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{pkg.duration_label}</span>
                        </div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">{pkg.title}</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-4">{pkg.description}</p>
                        <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(pkg.price)} <span className="text-xs font-sans font-normal text-slate-500">/ guest</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onBookPackage(pkg.package_id)}
                            className="btn-3d px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Book Now
                          </button>
                        </div>
                      </div>
                    </article>
                  }
                />
              </Reveal3D>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
