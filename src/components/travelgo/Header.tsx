import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, Menu, Plane, X } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { NotificationItem, PageRoute, User } from '../../types.ts';
import type { HubTab } from './TravelHubPage.tsx';

interface HeaderProps {
  currentPage: PageRoute;
  activeHubTab?: HubTab;
  onNavigate: (page: PageRoute, mapTab?: 'vehicles' | 'routes' | 'food' | 'places') => void;
  onOpenHub: (tab: HubTab) => void;
  user: User | null;
  onLogout: () => void;
}

export function Header({ currentPage, activeHubTab, onNavigate, onOpenHub, user, onLogout }: HeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setNotifOpen(false);
      return;
    }
    apiRequest<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
  }, [user, currentPage]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const go = (page: PageRoute, mapTab?: 'vehicles' | 'routes' | 'food' | 'places') => {
    setMoreOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    onNavigate(page, mapTab);
  };

  const goHub = (tab: HubTab) => {
    setMoreOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    onOpenHub(tab);
  };

  const linkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 text-sm font-medium pb-0.5 border-b-2 transition-colors cursor-pointer ${
      active
        ? 'text-[#A5E8F5] border-[#FF9F43]'
        : 'text-[#F7FAFC]/80 border-transparent hover:text-[#F7FAFC]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#172B3A]/90 backdrop-blur-lg border-b border-[#A5E8F5]/18">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => go(user ? 'home' : 'auth')}
          className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight text-[#F7FAFC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plane className="w-5 h-5 text-[#FF9F43] -rotate-12" />
          <span>TravelGo</span>
        </button>

        {/* Desktop navigation — all TravelGo booking modes on one line + More dropdown */}
        <nav className="hidden lg:flex items-center gap-4 xl:gap-5" aria-label="Primary">
          <button type="button" onClick={() => goHub('flight')} className={linkClass(currentPage === 'hub' && activeHubTab === 'flight')}>
            Flights
          </button>
          <button type="button" onClick={() => goHub('train')} className={linkClass(currentPage === 'hub' && activeHubTab === 'train')}>
            Trains
          </button>
          <button type="button" onClick={() => goHub('bus')} className={linkClass(currentPage === 'hub' && activeHubTab === 'bus')}>
            Buses
          </button>
          <button type="button" onClick={() => goHub('hotel')} className={linkClass(currentPage === 'hub' && activeHubTab === 'hotel')}>
            Hotels
          </button>
          <button
            type="button"
            onClick={() => go('packages')}
            className={linkClass(currentPage === 'packages' || currentPage === 'booking')}
          >
            Packages
          </button>
          <button type="button" onClick={() => go('map', 'vehicles')} className={linkClass(currentPage === 'map')}>
            Rides
          </button>
          {user && (
            <button type="button" onClick={() => go('my_bookings')} className={linkClass(currentPage === 'my_bookings')}>
              My Bookings
            </button>
          )}

          {/* Dropdown for Destinations, Food Zones, Offers, Itinerary, Driver & Admin */}
          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-sm font-medium pb-0.5 border-b-2 transition-colors cursor-pointer ${
                currentPage === 'destinations' ||
                currentPage === 'destination_details' ||
                currentPage === 'offers' ||
                currentPage === 'itinerary' ||
                currentPage === 'driver' ||
                currentPage === 'admin'
                  ? 'text-[#A5E8F5] border-[#FF9F43]'
                  : 'text-[#F7FAFC]/80 border-transparent hover:text-[#F7FAFC]'
              }`}
            >
              <span>More</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`} />
            </button>
            {moreOpen && (
              <div className="absolute right-0 mt-3 w-48 rounded-xl border border-[#A5E8F5]/22 bg-[#172B3A] shadow-2xl py-1.5 z-50 tg-field-in">
                <button
                  type="button"
                  onClick={() => goHub('all')}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-[#A5E8F5] hover:bg-[#123B5D] cursor-pointer"
                >
                  All-in-One Search
                </button>
                <button
                  type="button"
                  onClick={() => go('home')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => go('destinations')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Destinations
                </button>
                <button
                  type="button"
                  onClick={() => go('map', 'food')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Food Zones
                </button>
                <button
                  type="button"
                  onClick={() => go('offers')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Offers &amp; Coupons
                </button>
                <button
                  type="button"
                  onClick={() => go('map', 'routes')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Routes Map
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => go('itinerary')}
                    className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                  >
                    Itinerary Planner
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => go('driver')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#F7FAFC]/90 hover:bg-[#123B5D] hover:text-[#A5E8F5] cursor-pointer"
                >
                  Driver Portal
                </button>
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => go('admin')}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-[#FF9F43] hover:bg-[#123B5D] cursor-pointer"
                  >
                    Admin Dashboard
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Right utility & auth actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative p-2 rounded-lg border border-[#A5E8F5]/22 text-[#F7FAFC]/80 hover:text-[#F7FAFC] hover:border-[#39A9DB] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {notifications.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF9F43]" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#A5E8F5]/25 bg-[#172B3A] shadow-2xl overflow-hidden z-50 tg-field-in">
                    <div className="px-4 py-2.5 border-b border-[#A5E8F5]/15 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#F7FAFC]">Notifications</span>
                      <span className="text-[11px] text-[#A5E8F5]/75">{notifications.length} recent</span>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#A5E8F5]/10">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-xs text-[#A5E8F5]/70">No notifications yet.</div>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div key={n.notification_id} className="p-3.5 text-xs">
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#39A9DB] mb-0.5">
                              <span className="capitalize">{n.event_type.replace('_', ' ')}</span>
                              <span className="text-[#A5E8F5]/60">{n.channel === 'aws-sns' ? 'SNS' : 'Demo'}</span>
                            </div>
                            <div className="font-semibold text-[#F7FAFC]">{n.subject}</div>
                            <p className="text-[#F7FAFC]/70 mt-0.5 leading-snug">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => go('profile')}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#A5E8F5]/22 hover:border-[#39A9DB] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Open profile"
              >
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt={user.name} className="w-6 h-6 rounded-full object-cover" />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#39A9DB]/25 border border-[#A5E8F5]/40 text-[#F7FAFC] text-xs font-bold flex items-center justify-center">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-medium text-[#F7FAFC] max-w-[96px] truncate">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="hidden sm:inline-flex btn-3d-outline px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#A5E8F5]/25 text-[#F7FAFC]/90 hover:border-[#FF9F43] hover:text-[#FF9F43] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Logout
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => go('auth')}
              className="btn-3d-sunset px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}

          {/* Responsive mobile drawer button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-lg border border-[#A5E8F5]/22 text-[#F7FAFC] hover:border-[#39A9DB] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible mobile menu */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile"
          className="lg:hidden border-t border-[#A5E8F5]/15 bg-[#123B5D]/98 px-6 py-4 grid grid-cols-2 gap-2.5 text-sm font-medium tg-field-in"
        >
          <button type="button" onClick={() => go('home')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Home
          </button>
          <button type="button" onClick={() => goHub('all')} className="text-left py-2 px-3 rounded-lg text-[#FF9F43] hover:bg-[#172B3A]">
            All-in-One
          </button>
          <button type="button" onClick={() => goHub('flight')} className="text-left py-2 px-3 rounded-lg text-[#A5E8F5] hover:bg-[#172B3A]">
            Flights
          </button>
          <button type="button" onClick={() => goHub('train')} className="text-left py-2 px-3 rounded-lg text-[#A5E8F5] hover:bg-[#172B3A]">
            Trains
          </button>
          <button type="button" onClick={() => goHub('bus')} className="text-left py-2 px-3 rounded-lg text-[#A5E8F5] hover:bg-[#172B3A]">
            Buses
          </button>
          <button type="button" onClick={() => goHub('hotel')} className="text-left py-2 px-3 rounded-lg text-[#A5E8F5] hover:bg-[#172B3A]">
            Hotels
          </button>
          <button type="button" onClick={() => go('destinations')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Destinations
          </button>
          <button type="button" onClick={() => go('packages')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Packages
          </button>
          <button type="button" onClick={() => go('map', 'vehicles')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Rides
          </button>
          <button type="button" onClick={() => go('map', 'food')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Food Zones
          </button>
          <button type="button" onClick={() => go('offers')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Offers
          </button>
          <button type="button" onClick={() => go('driver')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
            Driver Portal
          </button>
          {user && (
            <>
              <button type="button" onClick={() => go('itinerary')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
                Itinerary
              </button>
              <button type="button" onClick={() => go('my_bookings')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
                My Bookings
              </button>
              <button type="button" onClick={() => go('profile')} className="text-left py-2 px-3 rounded-lg text-[#F7FAFC] hover:bg-[#172B3A]">
                Profile
              </button>
              {user.role === 'admin' && (
                <button type="button" onClick={() => go('admin')} className="text-left py-2 px-3 rounded-lg text-[#FF9F43] hover:bg-[#172B3A]">
                  Admin
                </button>
              )}
              <button type="button" onClick={onLogout} className="text-left py-2 px-3 rounded-lg text-rose-300 hover:bg-[#172B3A]">
                Logout
              </button>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
