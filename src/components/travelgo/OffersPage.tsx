import { useEffect, useState } from 'react';
import { Calendar, Check, Copy, Tag } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import type { Coupon } from '../../types.ts';
import { Reveal3D } from './Reveal3D.tsx';

interface OffersPageProps {
  onApplyAndBrowse: (code: string) => void;
}

export function OffersPage({ onApplyAndBrowse }: OffersPageProps) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ coupons: Coupon[] }>('/api/coupons')
      .then((res) => setCoupons(res.coupons))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load offers.'))
      .finally(() => setLoading(false));
  }, []);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="font-display text-4xl font-bold text-white mb-2">Offers &amp; Discount Coupons</h1>
        <p className="text-slate-400">Copy an active code below and apply it on the booking checkout page for verified instant savings.</p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-lg border border-rose-900 bg-rose-950/60 text-rose-200 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-xl bg-slate-900 border border-[#1E3250]" />
          ))}
        </div>
      ) : coupons.length === 0 ? (
        <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-10 text-center text-slate-400">
          No active promotional coupons are available right now. Check back soon!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {coupons.map((c, idx) => (
            <Reveal3D key={c.coupon_id} delay={idx * 65}>
              <article className="h-full flex flex-col rounded-2xl border border-[#1E3250] bg-gradient-to-br from-[#0C172B] to-[#0E223D] p-6 transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                    <Tag className="w-3.5 h-3.5" />
                    {c.discount_type === 'percent' ? `${c.discount_value}% OFF` : `${formatCurrency(c.discount_value)} OFF`}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Calendar className="w-3 h-3" />
                    Exp {c.expiry_date}
                  </span>
                </div>

                <h2 className="font-display text-xl font-bold text-white mb-2">{c.title}</h2>
                <p className="text-sm text-slate-300 leading-relaxed mb-4 flex-1">{c.description}</p>

                <div className="text-xs text-slate-400 mb-4 space-y-1">
                  <div>Minimum booking: <strong className="text-slate-200">{formatCurrency(c.min_spend)}</strong></div>
                  {c.max_discount > 0 && c.discount_type === 'percent' && (
                    <div>Maximum savings: <strong className="text-slate-200">{formatCurrency(c.max_discount)}</strong></div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#060D1A] border border-dashed border-sky-500/50 mb-4">
                  <span className="font-mono font-bold text-sky-300 tracking-wider text-sm">{c.code}</span>
                  <button
                    type="button"
                    onClick={() => void copyCode(c.code)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-200 hover:text-sky-300 cursor-pointer"
                  >
                    {copiedCode === c.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onApplyAndBrowse(c.code)}
                  className="btn-3d w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Apply &amp; Browse Packages
                </button>
              </article>
            </Reveal3D>
          ))}
        </div>
      )}
    </section>
  );
}
