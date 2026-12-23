import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Clock, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { Destination, Itinerary, ItineraryItem } from '../../types.ts';

interface ItineraryPageProps {
  destinations: Destination[];
}

export function ItineraryPage({ destinations }: ItineraryPageProps) {
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [destinationId, setDestinationId] = useState(destinations[0]?.destination_id || '');
  const [startDate, setStartDate] = useState('2026-06-15');
  const [days, setDays] = useState(4);

  const [itemDay, setItemDay] = useState(1);
  const [itemTime, setItemTime] = useState('09:30');
  const [itemActivity, setItemActivity] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadItineraries = () => {
    setLoading(true);
    apiRequest<{ itineraries: Itinerary[] }>('/api/itineraries')
      .then((res) => {
        setItineraries(res.itineraries);
        if (!selectedId && res.itineraries[0]) {
          setSelectedId(res.itineraries[0].itinerary_id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load itineraries.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadItineraries();
  }, []);

  const selected = itineraries.find((it) => it.itinerary_id === selectedId) || null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ itinerary: Itinerary }>('/api/itineraries', {
        method: 'POST',
        body: JSON.stringify({
          title,
          destination_id: destinationId,
          start_date: startDate,
          days: Number(days),
          items: [],
        }),
      });
      setTitle('');
      setNotice('New itinerary created.');
      setItineraries((prev) => [res.itinerary, ...prev]);
      setSelectedId(res.itinerary.itinerary_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create itinerary.');
    }
  };

  const handleAddActivity = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    const nextItem: ItineraryItem = {
      item_id: `tmp-${Date.now()}`,
      day: Number(itemDay),
      time: itemTime,
      activity: itemActivity,
      notes: itemNotes,
    };
    const nextItems = [...selected.items, nextItem].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
    try {
      const res = await apiRequest<{ itinerary: Itinerary }>(`/api/itineraries/${selected.itinerary_id}`, {
        method: 'PUT',
        body: JSON.stringify({ items: nextItems }),
      });
      setItineraries((prev) => prev.map((it) => (it.itinerary_id === selected.itinerary_id ? res.itinerary : it)));
      setItemActivity('');
      setItemNotes('');
      setNotice('Activity added to schedule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add activity.');
    }
  };

  const handleRemoveActivity = async (itemId: string) => {
    if (!selected) return;
    const nextItems = selected.items.filter((i) => i.item_id !== itemId);
    try {
      const res = await apiRequest<{ itinerary: Itinerary }>(`/api/itineraries/${selected.itinerary_id}`, {
        method: 'PUT',
        body: JSON.stringify({ items: nextItems }),
      });
      setItineraries((prev) => prev.map((it) => (it.itinerary_id === selected.itinerary_id ? res.itinerary : it)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove activity.');
    }
  };

  const handleDeleteItinerary = async (id: string) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/itineraries/${id}`, { method: 'DELETE' });
      const remaining = itineraries.filter((it) => it.itinerary_id !== id);
      setItineraries(remaining);
      setSelectedId(remaining[0]?.itinerary_id || '');
      setNotice('Itinerary deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete itinerary.');
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="font-display text-4xl font-bold text-white mb-2">Travel Itinerary Planner</h1>
        <p className="text-slate-400">Organize custom day-by-day activities, timings, and travel notes saved directly to your account.</p>
      </div>

      {notice && <div className="mb-5 p-3.5 rounded-lg border border-sky-800 bg-sky-950/50 text-sky-200 text-sm">{notice}</div>}
      {error && <div className="mb-5 p-3.5 rounded-lg border border-rose-900 bg-rose-950/60 text-rose-200 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-5">
          <form onSubmit={handleCreate} className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-5 space-y-3.5">
            <h2 className="font-semibold text-white text-sm">Create Trip Plan</h2>
            <input
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Santorini Sunset Escape"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
            />
            <select
              value={destinationId}
              onChange={(e) => setDestinationId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
            >
              {destinations.map((d) => (
                <option key={d.destination_id} value={d.destination_id}>{d.name} ({d.country})</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
              />
              <input
                type="number"
                min={1}
                max={30}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                placeholder="Days"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
              />
            </div>
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Create Itinerary
            </button>
          </form>

          <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-400 mb-1">Your Saved Trips</div>
            {loading ? (
              <div className="text-xs text-slate-500 py-3">Loading plans...</div>
            ) : itineraries.length === 0 ? (
              <div className="text-xs text-slate-500 py-3">No itineraries yet. Create your first plan above.</div>
            ) : (
              itineraries.map((it) => (
                <div
                  key={it.itinerary_id}
                  onClick={() => setSelectedId(it.itinerary_id)}
                  className={`flex items-center justify-between gap-2 p-3 rounded-lg border transition-colors cursor-pointer ${
                    selectedId === it.itinerary_id
                      ? 'bg-sky-600/20 border-sky-500/50 text-white'
                      : 'bg-[#081222] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{it.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">{it.destination_name} · {it.days} days</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteItinerary(it.itinerary_id);
                    }}
                    aria-label={`Delete ${it.title}`}
                    className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {!selected ? (
            <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-12 text-center text-slate-400 text-sm">
              Select or create a trip plan on the left to start organizing day-by-day activities.
            </div>
          ) : (
            <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">{selected.title}</h2>
                  <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                    <span>{selected.destination_name}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-sky-400" /> {selected.start_date}</span>
                    <span>·</span>
                    <span>{selected.days} day plan</span>
                  </div>
                </div>
              </div>

              <form onSubmit={handleAddActivity} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#081222] border border-slate-800 p-4 rounded-xl">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Day</label>
                  <input
                    type="number"
                    min={1}
                    max={selected.days}
                    value={itemDay}
                    onChange={(e) => setItemDay(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Time</label>
                  <input
                    type="time"
                    value={itemTime}
                    onChange={(e) => setItemTime(e.target.value)}
                    className="w-full px-2 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-400 mb-1">Activity</label>
                  <input
                    required
                    value={itemActivity}
                    onChange={(e) => setItemActivity(e.target.value)}
                    placeholder="Sunset catamaran cruise"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Notes</label>
                  <input
                    value={itemNotes}
                    onChange={(e) => setItemNotes(e.target.value)}
                    placeholder="Bring camera"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button type="submit" className="btn-3d w-full py-2 rounded-lg text-xs font-semibold cursor-pointer">
                    Add
                  </button>
                </div>
              </form>

              <div className="space-y-4">
                {Array.from({ length: selected.days }, (_, idx) => idx + 1).map((dayNum) => {
                  const dayItems = selected.items.filter((i) => i.day === dayNum);
                  return (
                    <div key={dayNum} className="rounded-xl border border-slate-800 bg-[#081222] overflow-hidden">
                      <div className="px-4 py-2.5 bg-[#0F2038] text-xs font-semibold text-sky-300">
                        Day {dayNum}
                      </div>
                      {dayItems.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-500">No activities planned yet for Day {dayNum}.</div>
                      ) : (
                        <div className="divide-y divide-slate-800/80">
                          {dayItems.map((it) => (
                            <div key={it.item_id} className="px-4 py-3 flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <span className="inline-flex items-center gap-1 font-mono text-xs text-sky-400 mt-0.5 shrink-0">
                                  <Clock className="w-3 h-3" />
                                  {it.time}
                                </span>
                                <div>
                                  <div className="text-sm font-medium text-white">{it.activity}</div>
                                  {it.notes && <div className="text-xs text-slate-400 mt-0.5">{it.notes}</div>}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRemoveActivity(it.item_id)}
                                aria-label={`Remove ${it.activity}`}
                                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
