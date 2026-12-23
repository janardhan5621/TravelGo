import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api.ts';
import type { AppStatus, Destination, PageRoute, TravelPackage, User } from './types.ts';
import { Header } from './components/travelgo/Header.tsx';
import { HomePage, type SearchFilters } from './components/travelgo/HomePage.tsx';
import { DestinationsPage } from './components/travelgo/DestinationsPage.tsx';
import { DestinationDetailPage } from './components/travelgo/DestinationDetailPage.tsx';
import { PackagesPage } from './components/travelgo/PackagesPage.tsx';
import { InteractiveMapPage } from './components/travelgo/InteractiveMapPage.tsx';
import { OffersPage } from './components/travelgo/OffersPage.tsx';
import { ItineraryPage } from './components/travelgo/ItineraryPage.tsx';
import { BookingPage } from './components/travelgo/BookingPage.tsx';
import { MyBookingsPage } from './components/travelgo/MyBookingsPage.tsx';
import { ProfilePage } from './components/travelgo/ProfilePage.tsx';
import { AuthPage } from './components/travelgo/AuthPage.tsx';
import { AdminPage } from './components/travelgo/AdminPage.tsx';
import { DriverPage } from './components/travelgo/DriverPage.tsx';
import { TravelChatbot } from './components/travelgo/TravelChatbot.tsx';
import { CinematicIntro } from './components/travelgo/CinematicIntro.tsx';
import { TravelHubPage, type HubTab } from './components/travelgo/TravelHubPage.tsx';

const RECENT_STORAGE_KEY = 'travelgo_recent_destinations';
const INTRO_SEEN_KEY = 'travelgo_intro_seen_v1';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  // Start directly on the redesigned Login portal interface after intro
  const [page, setPage] = useState<PageRoute>('auth');
  const [hubTab, setHubTab] = useState<HubTab>('all');
  const [hubQuery, setHubQuery] = useState('');
  const [hubMaxPrice, setHubMaxPrice] = useState('');
  const [mapInitialTab, setMapInitialTab] = useState<'vehicles' | 'routes' | 'food' | 'places' | undefined>(undefined);
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [pendingBookingPkgId, setPendingBookingPkgId] = useState<string | null>(null);
  const [pendingCoupon, setPendingCoupon] = useState<string>('');
  const [packageFilters, setPackageFilters] = useState<SearchFilters>({
    q: '',
    date: '',
    maxBudget: '',
    travellers: '1',
  });
  const [loadError, setLoadError] = useState('');

  const refreshCatalog = useCallback(async () => {
    try {
      const [statusRes, destRes, pkgRes] = await Promise.all([
        apiRequest<AppStatus>('/api/status'),
        apiRequest<{ destinations: Destination[] }>('/api/destinations'),
        apiRequest<{ packages: TravelPackage[] }>('/api/packages'),
      ]);
      setAppStatus(statusRes);
      setDestinations(destRes.destinations);
      setPackages(pkgRes.packages);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load TravelGo catalog.');
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await apiRequest<{ destination_ids: string[] }>('/api/wishlist');
      setWishlistIds(res.destination_ids);
    } catch {
      setWishlistIds([]);
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleReplayIntro = useCallback(() => {
    try {
      sessionStorage.removeItem(INTRO_SEEN_KEY);
    } catch {
      // ignore storage errors
    }
    setShowIntro(true);
  }, []);

  const navigate = (next: PageRoute, mapTab?: 'vehicles' | 'routes' | 'food' | 'places') => {
    if (mapTab) setMapInitialTab(mapTab);
    else if (next !== 'map') setMapInitialTab(undefined);
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openHub = (tab: HubTab, query = '', maxPrice = '') => {
    setHubTab(tab);
    setHubQuery(query);
    setHubMaxPrice(maxPrice);
    setPage('hub');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectDestination = (id: string) => {
    setSelectedDestinationId(id);
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    navigate('destination_details');
  };

  const handleToggleWishlist = async (destId: string) => {
    if (!user) {
      navigate('auth');
      return;
    }
    const exists = wishlistIds.includes(destId);
    try {
      const res = await apiRequest<{ destination_ids: string[] }>(`/api/wishlist/${destId}`, {
        method: exists ? 'DELETE' : 'POST',
      });
      setWishlistIds(res.destination_ids);
    } catch {
      // ignore toggle failure
    }
  };

  const handleBookPackage = (id: string) => {
    setSelectedPackageId(id);
    navigate('booking');
  };

  const handleSearchPackages = (filters: SearchFilters) => {
    setPackageFilters(filters);
    navigate('packages');
  };

  const handleApplyOfferAndBrowse = (code: string) => {
    setPendingCoupon(code);
    navigate('packages');
  };

  const handleAuthenticated = (authenticatedUser: User) => {
    setUser(authenticatedUser);
    refreshCatalog();
    refreshWishlist();
    if (pendingBookingPkgId) {
      setSelectedPackageId(pendingBookingPkgId);
      setPendingBookingPkgId(null);
      navigate('booking');
      return;
    }
    if (authenticatedUser.role === 'admin') navigate('admin');
    else if (authenticatedUser.role === 'driver') navigate('driver');
    else navigate('home');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/logout', { method: 'POST' });
    } catch {
      // ignore sign out error
    }
    setAuthToken(null);
    setUser(null);
    setWishlistIds([]);
    navigate('auth');
  };

  const selectedDestination = destinations.find((d) => d.destination_id === selectedDestinationId) || null;
  const selectedPackage = packages.find((p) => p.package_id === selectedPackageId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1826] text-[#F7FAFC]">
      {showIntro && <CinematicIntro onComplete={handleIntroComplete} />}

      <Header
        currentPage={page}
        activeHubTab={page === 'hub' ? hubTab : undefined}
        onNavigate={navigate}
        onOpenHub={(tab) => openHub(tab)}
        user={user}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        <div key={`${page}-${page === 'hub' ? hubTab : ''}-${selectedDestinationId || ''}-${selectedPackageId || ''}`} className="tg-page-enter">
          {loadError && (
            <div className="max-w-6xl mx-auto px-6 pt-6">
              <div className="p-4 rounded-lg border border-rose-900 bg-rose-950/60 text-rose-200 text-sm">{loadError}</div>
            </div>
          )}

          {page === 'auth' && (
            <AuthPage
              appStatus={appStatus}
              onAuthenticated={handleAuthenticated}
              onExploreHub={() => openHub('all')}
              onContinueAsGuest={() => navigate('home')}
              onReplayIntro={handleReplayIntro}
            />
          )}

          {page === 'home' && (
            <HomePage
              destinations={destinations}
              packages={packages}
              onSearchPackages={handleSearchPackages}
              onOpenHub={openHub}
              onSelectDestination={handleSelectDestination}
              onBookPackage={handleBookPackage}
              onViewAllDestinations={() => navigate('destinations')}
              onViewAllPackages={() => navigate('packages')}
            />
          )}

          {page === 'hub' && (
            <TravelHubPage
              initialTab={hubTab}
              initialQuery={hubQuery}
              initialMaxPrice={hubMaxPrice}
              user={user}
              onRequireAuth={() => navigate('auth')}
              onOpenMyBookings={() => navigate('my_bookings')}
              onBookingCreated={() => refreshCatalog()}
            />
          )}

          {page === 'destinations' && (
            <DestinationsPage
              destinations={destinations}
              wishlistIds={wishlistIds}
              recentIds={recentIds}
              onToggleWishlist={handleToggleWishlist}
              onSelectDestination={handleSelectDestination}
            />
          )}

          {page === 'destination_details' && selectedDestination && (
            <DestinationDetailPage
              destination={selectedDestination}
              packages={packages.filter((p) => p.destination_id === selectedDestination.destination_id)}
              user={user}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onBack={() => navigate('destinations')}
              onBookPackage={handleBookPackage}
              onRequireAuth={() => navigate('auth')}
            />
          )}

          {page === 'packages' && (
            <PackagesPage
              destinations={destinations}
              initialFilters={packageFilters}
              pendingCoupon={pendingCoupon}
              onBookPackage={handleBookPackage}
            />
          )}

          {page === 'map' && (
            <InteractiveMapPage
              destinations={destinations}
              wishlistIds={wishlistIds}
              user={user}
              googleMapsConfigured={Boolean(appStatus?.google_maps_configured)}
              initialTab={mapInitialTab}
              onToggleWishlist={handleToggleWishlist}
              onSelectDestination={handleSelectDestination}
              onRequireAuth={() => navigate('auth')}
            />
          )}

          {page === 'driver' && (
            <DriverPage user={user} onAuthenticated={handleAuthenticated} />
          )}

          {page === 'offers' && (
            <OffersPage onApplyAndBrowse={handleApplyOfferAndBrowse} />
          )}

          {page === 'itinerary' && (
            user ? (
              <ItineraryPage destinations={destinations} />
            ) : (
              <AuthPage appStatus={appStatus} onAuthenticated={handleAuthenticated} onContinueAsGuest={() => navigate('home')} />
            )
          )}

          {page === 'booking' && selectedPackage && (
            <BookingPage
              pkg={selectedPackage}
              user={user}
              initialCoupon={pendingCoupon}
              onBack={() => navigate(user ? 'my_bookings' : 'packages')}
              onRequireAuth={() => {
                setPendingBookingPkgId(selectedPackage.package_id);
                navigate('auth');
              }}
              onBookingCreated={() => {
                setPendingCoupon('');
                refreshCatalog();
              }}
            />
          )}

          {page === 'my_bookings' && (
            user ? (
              <MyBookingsPage
                onBrowsePackages={() => navigate('packages')}
                onOpenHub={(tab) => openHub(tab)}
                onBookingChanged={() => refreshCatalog()}
              />
            ) : (
              <AuthPage appStatus={appStatus} onAuthenticated={handleAuthenticated} onContinueAsGuest={() => navigate('home')} />
            )
          )}

          {page === 'profile' && (
            user ? (
              <ProfilePage
                user={user}
                onUserUpdated={setUser}
                onSelectDestination={handleSelectDestination}
                onWishlistChanged={setWishlistIds}
              />
            ) : (
              <AuthPage appStatus={appStatus} onAuthenticated={handleAuthenticated} onContinueAsGuest={() => navigate('home')} />
            )
          )}

          {page === 'admin' && (
            user?.role === 'admin' ? (
              <AdminPage
                appStatus={appStatus}
                destinations={destinations}
                packages={packages}
                currentUser={user}
                onDataChanged={() => refreshCatalog()}
              />
            ) : (
              <AuthPage appStatus={appStatus} onAuthenticated={handleAuthenticated} onContinueAsGuest={() => navigate('home')} />
            )
          )}
        </div>
      </main>

      <footer className="border-t border-[#A5E8F5]/15 py-8 mt-12 bg-[#0b1826]">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#A5E8F5]/75">
          <span>TravelGo — Cloud-Based Travel Booking System</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleReplayIntro}
              className="text-xs font-medium text-[#FF9F43] hover:underline cursor-pointer"
            >
              Replay 3D Intro
            </button>
            <span>Local JSON Demo Storage · AWS Ready</span>
          </div>
        </div>
      </footer>

      <TravelChatbot onNavigate={navigate} onOpenHub={(tab) => openHub(tab)} />
    </div>
  );
}
