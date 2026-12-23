import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plane,
  RotateCcw,
  ShieldCheck,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../../lib/api.ts';
import type { AppStatus, User } from '../../types.ts';

interface AuthPageProps {
  appStatus: AppStatus | null;
  onAuthenticated: (user: User) => void;
  onContinueAsGuest?: () => void;
  onExploreHub?: () => void;
  onReplayIntro?: () => void;
}

const AUTH_BG_IMAGE = '/src/assets/images/auth_aerial_horizon_1797934204980.jpg';
const REMEMBER_EMAIL_KEY = 'travelgo_remembered_email';

export function AuthPage({ appStatus, onAuthenticated, onContinueAsGuest, onExploreHub, onReplayIntro }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin_setup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Load only non-sensitive remembered email hint (never password or token)
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const canShowAdminClaim = Boolean(appStatus && (!appStatus.admin_claimed || appStatus.admin_code_configured));

  const switchMode = (next: 'login' | 'register' | 'admin_setup') => {
    setMode(next);
    setError('');
    setSuccess('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter both fields.');
      return;
    }

    setSubmitting(true);
    try {
      let res: { user: User; token: string };
      if (mode === 'login') {
        res = await apiRequest('/api/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        try {
          if (rememberMe) localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
          else localStorage.removeItem(REMEMBER_EMAIL_KEY);
        } catch {
          // ignore storage errors
        }
      } else if (mode === 'register') {
        res = await apiRequest('/api/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
      } else {
        res = await apiRequest('/api/admin/claim', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, setup_code: setupCode }),
        });
      }
      setAuthToken(res.token);
      setSuccess(mode === 'register' ? 'Account created. Taking you into TravelGo...' : 'Signed in. Launching your dashboard...');
      window.setTimeout(() => onAuthenticated(res.user), 360);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="min-h-[calc(100vh-4rem)] flex items-center relative overflow-hidden py-10 px-6 bg-[#123B5D]">
      {/* Full-screen cinematic aerial travel background */}
      <img
        src={AUTH_BG_IMAGE}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="tg-auth-bg absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0b1826]/82 via-[#123B5D]/60 to-[#172B3A]/85"
      />

      {/* Moving translucent clouds + subtle flying horizon airplane */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="tg-cloud-wisp w-[460px] h-[160px] top-12 -left-12 opacity-65" />
        <div
          className="tg-cloud-wisp w-[420px] h-[150px] bottom-10 right-4 opacity-55"
          style={{ animationDuration: '20s', animationDelay: '-6s' }}
        />
        <div className="tg-horizon-plane absolute top-[22%] left-0 flex items-center gap-2 text-[#A5E8F5]/75">
          <div className="w-20 h-[1.5px] bg-gradient-to-r from-transparent to-[#A5E8F5]/70" />
          <Plane className="w-5 h-5 rotate-12" />
        </div>
      </div>

      <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center relative z-10">
        {/* Left editorial welcome showcase */}
        <div className="lg:col-span-7 text-[#F7FAFC] tg-hero-rise">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#A5E8F5] mb-4">
            <Plane className="w-4 h-4 text-[#FF9F43]" />
            <span>Flights · Trains · Buses · Hotels — One Platform</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight leading-[1.08] text-[#F7FAFC] mb-5">
            Every journey booked in one place.
          </h1>
          <p className="text-base sm:text-lg text-[#F7FAFC]/85 max-w-xl leading-relaxed mb-7">
            Skip juggling separate sites for buses, trains, flights, and hotels. Search routes, pick exact seats, filter stays, and manage every ticket inside TravelGo.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 max-w-xl mb-8">
            {[
              { icon: Compass, title: 'Flights, Trains & Buses', desc: 'Compare fares & pick exact seats' },
              { icon: MapPin, title: 'Hotels & Rides', desc: 'Filter stays & track local rides' },
              { icon: Tag, title: 'One Booking Hub', desc: 'Vouchers, coupons & cancellations' },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-xl p-4 bg-[#172B3A]/68 border border-[#A5E8F5]/20 tg-float-slow"
                style={{ animationDuration: title === 'Hotels & Rides' ? '6.2s' : '5.4s' }}
              >
                <Icon className="w-4 h-4 text-[#FF9F43] mb-2" />
                <div className="text-sm font-semibold text-[#F7FAFC]">{title}</div>
                <div className="text-xs text-[#A5E8F5]/80 mt-0.5">{desc}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            {onExploreHub && (
              <button
                type="button"
                onClick={onExploreHub}
                className="btn-3d-sunset inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Book Flights, Trains, Buses &amp; Hotels
              </button>
            )}
            {onContinueAsGuest && (
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="btn-3d-outline inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#A5E8F5]/45 bg-[#123B5D]/65 hover:bg-[#123B5D] text-[#F7FAFC] text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Explore Home
              </button>
            )}
            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#A5E8F5] hover:text-[#F7FAFC] hover:bg-[#172B3A]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay 3D Intro
              </button>
            )}
          </div>
        </div>

        {/* Right glassmorphism login & registration card */}
        <div className="lg:col-span-5">
          <div className="tg-auth-card rounded-2xl p-7 sm:p-8 text-[#F7FAFC]">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#39A9DB] to-[#123B5D] border border-[#A5E8F5]/40 flex items-center justify-center shadow-lg">
                  <Plane className="w-5 h-5 text-[#F7FAFC] -rotate-12" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-[#F7FAFC] leading-tight">TravelGo</div>
                  <div className="text-[11px] text-[#A5E8F5]/85">Traveller &amp; Partner Portal</div>
                </div>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#A5E8F5]/80" aria-hidden="true" />
            </div>

            {/* Smooth segmented switcher */}
            <div className="flex items-center gap-1 bg-[#0b1826]/75 p-1 rounded-xl border border-[#A5E8F5]/15 mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login' ? 'bg-[#39A9DB] text-[#F7FAFC] shadow-sm' : 'text-[#A5E8F5]/75 hover:text-[#F7FAFC]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register' ? 'bg-[#39A9DB] text-[#F7FAFC] shadow-sm' : 'text-[#A5E8F5]/75 hover:text-[#F7FAFC]'
                }`}
              >
                Register
              </button>
              {canShowAdminClaim && (
                <button
                  type="button"
                  onClick={() => switchMode('admin_setup')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'admin_setup' ? 'bg-[#39A9DB] text-[#F7FAFC] shadow-sm' : 'text-[#A5E8F5]/75 hover:text-[#F7FAFC]'
                  }`}
                >
                  Admin
                </button>
              )}
            </div>

            <div key={mode} className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#F7FAFC]">
                  {mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create account' : 'Admin setup'}
                </h2>
                <p className="text-xs text-[#A5E8F5]/80 mt-1">
                  {mode === 'login'
                    ? 'Sign in to access your bookings, wishlist, rides, and itineraries.'
                    : mode === 'register'
                    ? 'Register with server-verified password hashing.'
                    : appStatus?.admin_code_configured
                    ? 'Enter ADMIN_SETUP_CODE to create an administrator account.'
                    : 'Claim the one-time initial administrator account for this workspace.'}
                </p>
              </div>

              {error && (
                <div role="alert" className="p-3 rounded-lg bg-rose-950/75 border border-rose-500/50 text-rose-100 text-xs tg-field-in">
                  {error}
                </div>
              )}

              {success && (
                <div role="status" className="p-3 rounded-lg bg-emerald-950/75 border border-emerald-500/50 text-emerald-100 text-xs flex items-center gap-2 tg-field-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{success}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode !== 'login' && (
                  <div className="tg-field-in" style={{ animationDelay: '30ms' }}>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                      Full name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#A5E8F5]/65 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        placeholder="Alex Rivera"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="tg-input-glow w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] placeholder-[#A5E8F5]/40 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="tg-field-in" style={{ animationDelay: '70ms' }}>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#A5E8F5]/65 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="tg-input-glow w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] placeholder-[#A5E8F5]/40 focus:outline-none"
                    />
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="tg-field-in" style={{ animationDelay: '110ms' }}>
                    <label htmlFor="auth-phone" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                      Phone number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#A5E8F5]/65 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-phone"
                        type="tel"
                        placeholder="+1 555 0100"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="tg-input-glow w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] placeholder-[#A5E8F5]/40 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {mode === 'admin_setup' && appStatus?.admin_code_configured && (
                  <div className="tg-field-in" style={{ animationDelay: '110ms' }}>
                    <label htmlFor="auth-code" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                      Admin setup code
                    </label>
                    <input
                      id="auth-code"
                      type="password"
                      required
                      value={setupCode}
                      onChange={(e) => setSetupCode(e.target.value)}
                      className="tg-input-glow w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] focus:outline-none"
                    />
                  </div>
                )}

                <div className="tg-field-in" style={{ animationDelay: '140ms' }}>
                  <label htmlFor="auth-pass" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                    Password {mode !== 'login' ? '(min 8 characters)' : ''}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#A5E8F5]/65 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-pass"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'login' ? 1 : 8}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="tg-input-glow w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] placeholder-[#A5E8F5]/40 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A5E8F5]/75 hover:text-[#F7FAFC] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="tg-field-in" style={{ animationDelay: '180ms' }}>
                    <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#F7FAFC]/90 mb-1.5">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#A5E8F5]/65 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-confirm"
                        type={showConfirm ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="tg-input-glow w-full pl-9 pr-10 py-2.5 text-sm rounded-lg border border-[#A5E8F5]/25 bg-[#0b1826]/75 text-[#F7FAFC] placeholder-[#A5E8F5]/40 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((prev) => !prev)}
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A5E8F5]/75 hover:text-[#F7FAFC] cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'login' && (
                  <div className="flex items-center justify-between text-xs pt-0.5 tg-field-in" style={{ animationDelay: '175ms' }}>
                    <label className="inline-flex items-center gap-2 text-[#A5E8F5]/90 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded border-[#A5E8F5]/40 bg-[#0b1826] accent-[#FF9F43]"
                      />
                      <span>Remember email</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="text-[#FF9F43] hover:text-[#ffb46b] font-medium cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-3d-sunset w-full py-3 rounded-lg disabled:opacity-60 text-sm font-bold cursor-pointer mt-2 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'login'
                    ? 'Sign In to TravelGo'
                    : mode === 'register'
                    ? 'Create Account'
                    : 'Claim Admin Access'}
                </button>
              </form>

              <div className="pt-3 border-t border-[#A5E8F5]/15 text-center text-xs text-[#A5E8F5]/80">
                {mode === 'login' ? (
                  <>
                    New to TravelGo?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="text-[#FF9F43] font-semibold hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[#FF9F43] font-semibold hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Honest Forgot Password Guidance Modal */}
      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
        >
          <div className="tg-auth-card max-w-md w-full rounded-2xl p-6 text-[#F7FAFC]">
            <div className="flex items-center justify-between mb-3">
              <h3 id="forgot-title" className="font-display text-xl font-bold">Reset Password</h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Close modal"
                className="p-1 text-[#A5E8F5]/70 hover:text-[#F7FAFC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#F7FAFC]/85 leading-relaxed mb-4">
              Automated email reset links require an external email/SMTP service or Amazon SES/Cognito in AWS deployment mode.
              In this local preview, contact your workspace administrator to update credentials or register a new traveller account.
            </p>
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
