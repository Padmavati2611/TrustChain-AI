import React, { useEffect, useState, useCallback } from 'react';
import {
  Star,
  Globe,
  ShieldCheck,
  MessageSquarePlus,
  ExternalLink,
  Info,
} from 'lucide-react';
import { getPlatformProfile, type PlatformProfileInfo } from '../lib/platformProfiles.ts';
import { validateURL, type PlatformId } from '../lib/qrRecognitionEngine.ts';
import { useToast } from '../context/ToastContext.tsx';

interface PlatformReviewRow {
  id: number;
  platformId: string;
  platformName: string;
  reviewerName: string;
  reviewerRole: string;
  rating: number;
  comment: string;
  isSeeded: boolean;
  createdAt: string;
}

interface PlatformOverviewAndReviewsProps {
  platformId: PlatformId;
  platformName: string;
  domain?: string | null;
  onStatsLoaded?: (stats: { averageRating: number | null; totalReviews: number; description: string }) => void;
}

export const PlatformOverviewAndReviews: React.FC<PlatformOverviewAndReviewsProps> = ({
  platformId,
  platformName,
  domain,
  onStatsLoaded,
}) => {
  const { notify } = useToast();
  const [profile, setProfile] = useState<PlatformProfileInfo>(() =>
    getPlatformProfile(platformId, platformName, domain)
  );
  const [reviews, setReviews] = useState<PlatformReviewRow[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [totalReviews, setTotalReviews] = useState(0);
  const [loading, setLoading] = useState(false);

  // Review composer state
  const [showForm, setShowForm] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadPlatformDetails = useCallback(async () => {
    setLoading(true);
    const localProfile = getPlatformProfile(platformId, platformName, domain);
    setProfile(localProfile);

    try {
      const qs = new URLSearchParams();
      if (platformName) qs.set('name', platformName);
      if (domain) qs.set('domain', domain);

      const res = await fetch(`/api/platforms/${encodeURIComponent(platformId)}/reviews?${qs.toString()}`);
      if (!res.ok) throw new Error('Failed to load platform reviews');
      const data = await res.json();

      if (data.profile) setProfile(data.profile);
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setAverageRating(data.stats?.averageRating ?? null);
      setTotalReviews(data.stats?.totalReviews ?? 0);
      onStatsLoaded?.({
        averageRating: data.stats?.averageRating ?? null,
        totalReviews: data.stats?.totalReviews ?? 0,
        description: (data.profile || localProfile).description,
      });
    } catch {
      onStatsLoaded?.({
        averageRating: null,
        totalReviews: 0,
        description: localProfile.description,
      });
    } finally {
      setLoading(false);
    }
  }, [platformId, platformName, domain, onStatsLoaded]);

  useEffect(() => {
    void loadPlatformDetails();
  }, [loadPlatformDetails]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comment.trim().length < 5) {
      notify('Please write at least 5 characters in your review.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/platforms/${encodeURIComponent(platformId)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platformName: profile.name,
          reviewerName: reviewerName.trim() || undefined,
          rating,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save review');
      notify('Platform review published.', 'success');
      setComment('');
      setReviewerName('');
      setRating(5);
      setShowForm(false);
      await loadPlatformDetails();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save review', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const safeWebsite = profile.officialWebsite ? validateURL(profile.officialWebsite) : null;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
      {/* Platform Description Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-400 font-semibold">
            <Info className="w-3.5 h-3.5" />
            <span>Platform Description &amp; Trust Overview</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300 font-normal">{profile.categoryLabel}</span>
          </div>
          <h3 className="text-lg font-bold text-white">{profile.name}</h3>
          <p className="text-xs text-slate-400">{profile.tagline}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="flex items-center justify-end gap-1 text-amber-400">
              <Star className="w-4 h-4 fill-amber-400" />
              <span className="font-mono tabular-nums text-sm font-bold text-white">
                {averageRating !== null ? averageRating.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-slate-400">/ 5</span>
            </div>
            <p className="font-mono tabular-nums text-[11px] text-slate-400">
              {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
            </p>
          </div>
        </div>
      </div>

      {/* Platform Description Body */}
      <div className="space-y-3 text-xs">
        <p className="text-slate-200 leading-relaxed">{profile.description}</p>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
          <div>
            <dt className="text-slate-400">Verification &amp; Trust Model</dt>
            <dd className="text-cyan-300 font-medium mt-0.5">{profile.trustModel}</dd>
          </div>
          <div>
            <dt className="text-slate-400">Supported Formats / Standards</dt>
            <dd className="text-slate-200 mt-0.5">
              {profile.supportedStandards.length > 0
                ? profile.supportedStandards.join(' · ')
                : 'Unverified / Generic Payload'}
            </dd>
          </div>
        </dl>

        {safeWebsite?.valid && safeWebsite.normalizedUrl && (
          <div className="pt-1">
            <a
              href={safeWebsite.normalizedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Official Website: {safeWebsite.hostname}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* Community & Verifier Reviews */}
      <div className="border-t border-slate-800 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">Platform Reviews &amp; Verifier Feedback</h4>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50 hover:text-white"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Cancel Review' : 'Write a Review'}</span>
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmitReview} className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Your Name (optional)</label>
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="e.g. Campus Verifier"
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1424] px-3 py-1.5 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Rating</label>
                <div className="flex items-center gap-1.5 py-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-0.5"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 font-mono tabular-nums text-slate-300">{rating}/5</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Review Comment</label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={`Share your experience scanning or verifying ${profile.name}...`}
                className="w-full rounded-lg border border-slate-700 bg-[#0D1424] px-3 py-2 text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <span>{submitting ? 'Publishing...' : 'Publish Review'}</span>
            </button>
          </form>
        )}

        {loading ? (
          <p className="text-xs text-slate-400 py-2">Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No reviews submitted for {profile.name} yet. Click Write a Review to add the first rating.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80 border-t border-slate-800/80">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{rev.reviewerName}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400 capitalize">{rev.reviewerRole}</span>
                    {rev.isSeeded && (
                      <>
                        <span className="text-slate-500">·</span>
                        <span className="text-[11px] text-slate-500">Sample Review</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-700'}`}
                        />
                      ))}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <p className="text-slate-300 leading-relaxed">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
