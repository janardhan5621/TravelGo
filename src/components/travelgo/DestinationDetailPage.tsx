import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, ExternalLink, Heart, Star, Trash2 } from 'lucide-react';
import type { Destination, Review, TravelPackage, User } from '../../types.ts';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { SafeImage } from './SafeImage.tsx';

interface DestinationDetailPageProps {
  destination: Destination;
  packages: TravelPackage[];
  user: User | null;
  wishlistIds: string[];
  onToggleWishlist: (destinationId: string) => void;
  onBack: () => void;
  onBookPackage: (packageId: string) => void;
  onRequireAuth: () => void;
}

export function DestinationDetailPage({
  destination,
  packages,
  user,
  wishlistIds,
  onToggleWishlist,
  onBack,
  onBookPackage,
  onRequireAuth,
}: DestinationDetailPageProps) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const wished = wishlistIds.includes(destination.destination_id);

  const loadReviews = () => {
    apiRequest<{ reviews: Review[] }>(`/api/destinations/${destination.destination_id}/reviews`)
      .then((res) => setReviews(res.reviews))
      .catch(() => {});
  };

  useEffect(() => {
    loadReviews();
  }, [destination.destination_id]);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          destination_id: destination.destination_id,
          rating,
          comment,
        }),
      });
      setComment('');
      setRating(5);
      setNotice('Thank you! Your review has been published.');
      loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await apiRequest(`/api/reviews/${reviewId}`, { method: 'DELETE' });
      loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove review.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-sky-300 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Destinations
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch mb-14">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-400 mb-2">
            <span>{destination.country}</span>
            <span aria-hidden="true">·</span>
            <span>{destination.destination_type || destination.region}</span>
            <span aria-hidden="true">·</span>
            <span>Best season: {destination.best_season}</span>
            {avgRating && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  {avgRating} ({reviews.length})
                </span>
              </>
            )}
          </div>
          <h1 className="font-display text-4xl font-bold text-white mb-4">
            {destination.name}
          </h1>
          <p className="text-base text-slate-300 leading-relaxed mb-6">
            {destination.description}
          </p>
          <p className="font-mono tabular-nums text-sm font-semibold text-white mb-6">
            Estimated budget: {formatCurrency(destination.estimated_budget)} per traveller
          </p>

          <div className="flex flex-wrap items-center gap-3 mb-6">
            <button
              type="button"
              onClick={() => onToggleWishlist(destination.destination_id)}
              className={`btn-3d-outline inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                wished
                  ? 'border-rose-500/60 bg-rose-950/40 text-rose-200'
                  : 'border-slate-700 text-slate-200 hover:border-sky-400'
              }`}
            >
              <Heart className={`w-4 h-4 ${wished ? 'fill-rose-500 text-rose-500' : ''}`} />
              {wished ? 'Saved to Wishlist' : 'Add to Wishlist'}
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${destination.latitude ?? 20},${destination.longitude ?? 0}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-3d-outline inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-sky-300 hover:border-sky-400"
            >
              <ExternalLink className="w-4 h-4" />
              Open Map Directions
            </a>
          </div>

          <div className="pt-5 border-t border-[#1E3250]">
            <h2 className="text-sm font-semibold text-white mb-3">Highlights</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {destination.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2 text-sm text-slate-300">
                  <Check className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-[#1E3250] bg-slate-900">
            <SafeImage
              src={destination.image}
              alt={destination.name}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Packages */}
      <div className="border-t border-[#1E3250] pt-10 mb-14">
        <h2 className="font-display text-2xl font-bold text-white mb-6">
          Available Packages in {destination.name}
        </h2>
        {packages.length === 0 ? (
          <p className="text-slate-400">No active packages are listed for this destination yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {packages.map((pkg) => (
              <article
                key={pkg.package_id}
                className="flex flex-col bg-[#0C172B] border border-[#1E3250] rounded-xl p-6"
              >
                <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
                  <span>{pkg.duration_label}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pkg.availability} seats left</span>
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{pkg.title}</h3>
                <p className="text-sm text-slate-300 mb-4">{pkg.description}</p>
                <ul className="space-y-1.5 mb-5 text-sm text-slate-400">
                  {pkg.inclusions.map((inc) => (
                    <li key={inc} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-sky-400 mt-1 shrink-0" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {formatCurrency(pkg.price)}
                  </span>
                  <button
                    type="button"
                    disabled={pkg.availability < 1}
                    onClick={() => onBookPackage(pkg.package_id)}
                    className="btn-3d px-4 py-2 rounded-lg disabled:opacity-50 text-sm font-semibold cursor-pointer"
                  >
                    {pkg.availability > 0 ? 'Book Now' : 'Sold Out'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Ratings & Reviews */}
      <div className="border-t border-[#1E3250] pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-6">
            <h2 className="font-display text-xl font-bold text-white mb-1">Write a Review</h2>
            <p className="text-xs text-slate-400 mb-4">Share your travel experience to help fellow explorers.</p>

            {notice && <div className="mb-4 p-3 rounded-lg bg-sky-950/50 border border-sky-800 text-sky-200 text-xs">{notice}</div>}
            {error && <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-200 text-xs">{error}</div>}

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-2">Rating</div>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star className={`w-5 h-5 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="rev-comment" className="block text-xs font-medium text-slate-400 mb-1.5">Your review</label>
                <textarea
                  id="rev-comment"
                  rows={3}
                  required
                  minLength={5}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Favorite spots, season tips, food highlights..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50 cursor-pointer">
                {submitting ? 'Submitting...' : user ? 'Submit Review' : 'Sign In to Review'}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            Traveller Reviews {reviews.length > 0 ? `(${reviews.length})` : ''}
          </h2>
          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-8 text-sm text-slate-400">
              No reviews yet for {destination.name}. Be the first to share your impressions!
            </div>
          ) : (
            reviews.map((rev) => (
              <article key={rev.review_id} className="rounded-xl border border-[#1E3250] bg-[#0C172B] p-5">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="text-sm font-semibold text-white">{rev.user_name}</div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star key={s} className={`w-3.5 h-3.5 ${s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-700'}`} />
                      ))}
                      <span className="text-[11px] text-slate-500 ml-2 font-mono">{rev.created_at.slice(0, 10)}</span>
                    </div>
                  </div>
                  {(user?.user_id === rev.user_id || user?.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteReview(rev.review_id)}
                      aria-label="Delete review"
                      className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{rev.comment}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
