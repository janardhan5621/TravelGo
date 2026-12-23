import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Heart, MapPin, Trash2 } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import type { Destination, User } from '../../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface ProfilePageProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onSelectDestination: (destinationId: string) => void;
  onWishlistChanged: (ids: string[]) => void;
}

export function ProfilePage({ user, onUserUpdated, onSelectDestination, onWishlistChanged }: ProfilePageProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [homeCity, setHomeCity] = useState(user.home_city || '');
  const [bio, setBio] = useState(user.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || '');
  const [bookingCount, setBookingCount] = useState<number>(0);
  const [itineraryCount, setItineraryCount] = useState<number>(0);
  const [wishlist, setWishlist] = useState<Destination[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadData = () => {
    apiRequest<{ user: User; booking_count: number; itinerary_count: number }>('/api/profile')
      .then((res) => {
        setBookingCount(res.booking_count);
        setItineraryCount(res.itinerary_count);
      })
      .catch(() => {});
    apiRequest<{ destinations: Destination[]; destination_ids: string[] }>('/api/wishlist')
      .then((res) => {
        setWishlist(res.destinations);
        onWishlistChanged(res.destination_ids);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 500 * 1024) {
      setError('Profile picture must be smaller than 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setStatus('');
    setError('');
    try {
      const res = await apiRequest<{ user: User }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          phone,
          home_city: homeCity,
          bio,
          avatar_url: avatarUrl,
        }),
      });
      onUserUpdated(res.user);
      setStatus('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    }
  };

  const handleRemoveWishlist = async (destId: string) => {
    try {
      const res = await apiRequest<{ destination_ids: string[] }>(`/api/wishlist/${destId}`, { method: 'DELETE' });
      setWishlist((prev) => prev.filter((d) => d.destination_id !== destId));
      onWishlistChanged(res.destination_ids);
    } catch {
      // ignore
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Edit Profile Card */}
      <div className="lg:col-span-6 bg-[#0C172B] border border-[#1E3250] rounded-xl p-7">
        <h1 className="font-display text-3xl font-bold text-white mb-1">Traveller Profile</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-6">
          <span>{user.email}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{user.role}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{bookingCount} booking{bookingCount === 1 ? '' : 's'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{itineraryCount} itinerary</span>
        </div>

        {/* Avatar Upload */}
        <div className="flex items-center gap-4 mb-6 pb-5 border-b border-slate-800">
          <div className="relative">
            {avatarUrl ? (
              <img src={avatarUrl} alt={name} className="w-16 h-16 rounded-full object-cover border-2 border-sky-500/60" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-sky-600/20 border-2 border-sky-500/40 flex items-center justify-center text-xl font-bold text-sky-200">
                {name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile picture"
              className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white border border-[#0C172B] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarChange} className="hidden" />
          </div>
          <div className="text-xs text-slate-400">
            <div className="font-semibold text-white mb-0.5">Profile Picture</div>
            <div>PNG, JPEG, or WebP (max 500 KB). Click Save Changes to persist.</div>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                className="text-rose-400 hover:underline mt-1 cursor-pointer"
              >
                Remove photo
              </button>
            )}
          </div>
        </div>

        {status && <div className="mb-4 p-3 rounded-lg bg-sky-950/50 border border-sky-800 text-sky-200 text-sm">{status}</div>}
        {error && <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-200 text-sm">{error}</div>}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-400 mb-1.5">Full name</label>
            <input id="prof-name" type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-400 mb-1.5">Phone number</label>
              <input id="prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>
            <div>
              <label htmlFor="prof-city" className="block text-xs font-medium text-slate-400 mb-1.5">Home city</label>
              <input id="prof-city" type="text" value={homeCity} onChange={(e) => setHomeCity(e.target.value)} placeholder="San Francisco" className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>
          </div>
          <div>
            <label htmlFor="prof-bio" className="block text-xs font-medium text-slate-400 mb-1.5">Travel style &amp; bio</label>
            <textarea id="prof-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Coastal hiker, food enthusiast, photography lover..." className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
          </div>
          <button type="submit" className="btn-3d px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer">
            Save Changes
          </button>
        </form>
      </div>

      {/* Wishlist Card */}
      <div className="lg:col-span-6 bg-[#0C172B] border border-[#1E3250] rounded-xl p-7">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-400 fill-rose-400" />
            Wishlist ({wishlist.length})
          </h2>
        </div>

        {wishlist.length === 0 ? (
          <div className="p-8 rounded-xl border border-slate-800 bg-[#081222] text-sm text-slate-400 text-center">
            No saved destinations yet. Tap the heart icon on any destination card to save favourites here.
          </div>
        ) : (
          <div className="space-y-3">
            {wishlist.map((d) => (
              <div
                key={d.destination_id}
                className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-800 bg-[#081222] hover:border-sky-500/50 transition-colors"
              >
                <SafeImage src={d.image} alt={d.name} className="w-16 h-16 rounded-lg object-cover shrink-0 cursor-pointer" />
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onSelectDestination(d.destination_id)}>
                  <div className="text-sm font-semibold text-white truncate">{d.name}</div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                    <MapPin className="w-3 h-3 text-sky-400" />
                    <span>{d.country}</span>
                    <span>·</span>
                    <span className="font-mono text-slate-200">{formatCurrency(d.estimated_budget)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveWishlist(d.destination_id)}
                  aria-label={`Remove ${d.name}`}
                  className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
