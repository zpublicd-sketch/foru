import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Flag, MapPin, Package, ShieldCheck, Star } from 'lucide-react';
import { fetchPublicProfilesMap, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { ZelligePattern } from '../components/ui/ZelligePattern';
import { ItemCard } from '../components/ui/ItemCard';
import { PageLoader } from '../components/ui/PageLoader';
import { MembershipStatusPill } from '../components/ui/SubscriptionStatusStrip';
import { UserAvatar } from '../components/ui/UserAvatar';

export function PublicProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile, isAdmin } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const [owner, setOwner] = useState(null);
  const [ownerItems, setOwnerItems] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious or fraudulent account');
  const [reportDesc, setReportDesc] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const [pRes, iRes, rRes] = await Promise.all([
        supabase.from('public_profiles').select('*').eq('id', id).maybeSingle(),
        supabase.from('items').select('*').eq('owner_id', id).order('created_at', { ascending: false }),
        supabase.from('reviews').select('*, item:items(id, title)').eq('reviewee_id', id).order('created_at', { ascending: false }),
      ]);

      if (!active) return;
      const ownerData = pRes.data || null;
      setOwner(ownerData);

      const loadedItems = (iRes.data || []).map((item) => ({ ...item, owner: ownerData }));
      setOwnerItems(loadedItems);

      const rawReviews = rRes.data || [];
      const reviewerMap = await fetchPublicProfilesMap(rawReviews.map((r) => r.reviewer_id));
      setReviews(rawReviews.map((r) => ({ ...r, reviewer: reviewerMap[r.reviewer_id] || null })));
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const visibleItems = useMemo(() => {
    if (user?.id === id || isAdmin) return ownerItems;
    return ownerItems.filter((item) => ['available', 'rented', 'sold'].includes(item.status));
  }, [ownerItems, user?.id, id, isAdmin]);

  const avgStars = useMemo(() => {
    if (reviews.length === 0) return Number(owner?.rating_avg || 5.0).toFixed(1);
    const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews, owner?.rating_avg]);

  const handleSubmitProfileReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth', { state: { from: `/owners/${id}` } });
      return;
    }
    if (!supabase || !owner || submittingReview) return;
    if (user.id === owner.id) {
      addToast({ title: tr('Cannot review your own profile', 'Vous ne pouvez pas vous évaluer', 'لا يمكنك تقييم حسابك الخاص'), type: 'error' });
      return;
    }
    setSubmittingReview(true);
    const { data: inserted, error } = await supabase
      .from('reviews')
      .insert({
        reviewer_id: user.id,
        reviewee_id: owner.id,
        review_type: 'profile',
        rating: reviewRating,
        comment: reviewComment.trim(),
      })
      .select('*, item:items(id, title)')
      .single();
    setSubmittingReview(false);
    if (error) {
      addToast({ title: tr('Could not submit review', 'Échec publication avis', 'تعذر نشر التقييم'), description: error.message, type: 'error' });
      return;
    }
    setReviews((prev) => [{ ...inserted, reviewer: profile }, ...prev]);
    setReviewComment('');
    addToast({ title: tr('Profile review published!', 'Avis publié sur le profil !', 'تم نشر التقييم على الحساب!'), type: 'success' });
  };

  const handleReportProfile = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth', { state: { from: `/owners/${id}` } });
      return;
    }
    if (!supabase || !owner || reporting) return;
    setReporting(true);
    const { data, error } = await supabase.rpc('submit_report', {
      p_target_type: 'profile',
      p_target_item_id: null,
      p_target_user_id: owner.id,
      p_reason: reportReason,
      p_description: reportDesc.trim(),
    });
    setReporting(false);
    if (error || !data?.ok) {
      addToast({
        title: tr('Could not submit report', 'Échec du signalement', 'تعذر إرسال البلاغ'),
        description: error?.message || data?.error || '',
        type: 'error',
      });
      return;
    }
    setShowReportForm(false);
    setReportDesc('');
    addToast({
      title: tr('User reported to Admin!', 'Profil signalé à l’Admin !', 'تم إرسال البلاغ إلى الإدارة!'),
      description: tr('Trust & Safety team will review this profile.', 'Notre équipe examinera ce profil.', 'سيقوم فريق الأمان بمراجعة هذا الحساب.'),
      type: 'info',
    });
  };

  if (loading) {
    return <PageLoader label={tr('Loading owner profile & item history...', 'Chargement du profil...', 'جاري تحميل الملف الشخصي...')} />;
  }

  if (!owner) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <p className="font-display font-bold text-2xl">{tr('Owner profile not found', 'Profil introuvable', 'الحساب غير موجود')}</p>
        <Link to="/marketplace" className="text-sm text-[#E84393] underline">
          {tr('Back to Marketplace', 'Retour au Marché', 'العودة إلى السوق')}
        </Link>
      </div>
    );
  }

  const displayName = owner.business_name || owner.full_name || 'LOOPA Owner';
  const joinedDate = owner.created_at ? new Date(owner.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '2026';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/marketplace" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#E84393]">
          <ArrowLeft className="w-4 h-4 rtl-flip" /> {tr('Back to Marketplace', 'Retour au Marché', 'العودة إلى السوق')}
        </Link>
        {user?.id !== owner.id && (
          <button
            type="button"
            onClick={() => setShowReportForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-full glass-pill px-3.5 py-1.5 text-xs font-semibold text-rose-400 hover:border-rose-400"
          >
            <Flag className="w-3.5 h-3.5" /> {tr('Report Profile', 'Signaler ce Profil', 'الإبلاغ عن الحساب')}
          </button>
        )}
      </div>

      {showReportForm && user?.id !== owner.id && (
        <SpotlightCard innerClassName="p-5 border border-rose-500/30 space-y-3 text-xs">
          <h3 className="font-display font-bold text-base text-rose-400 flex items-center gap-2">
            <Flag className="w-4 h-4" /> {tr('Report User Profile to Admin', 'Signaler ce Profil à l’Admin', 'الإبلاغ عن هذا المستخدم للإدارة')}
          </h3>
          <form onSubmit={handleReportProfile} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'Suspicious or fraudulent account', label: tr('Suspicious / scammer', 'Compte suspect / arnaque', 'حساب مشبوه / احتيال') },
                { key: 'Fake identity or misleading info', label: tr('Fake identity', 'Fausse identité', 'هوية مزيفة') },
                { key: 'Harassment or abusive behavior', label: tr('Harassment / abuse', 'Harcèlement / abus', 'تحرش أو إساءة') },
                { key: 'Repeated no-shows or policy violation', label: tr('Policy violation', 'Non-respect des règles', 'مخالفة الشروط') },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setReportReason(opt.key)}
                  className={`rounded-full px-3 py-1 text-[11px] transition-colors ${
                    reportReason === opt.key ? 'bg-rose-500 text-white font-bold' : 'glass-pill text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder={tr('Optional description for Trust & Safety review...', 'Description optionnelle...', 'وصف إضافي لمراجعة الإدارة (اختياري)...')}
              className="loopa-input"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={reporting}
                className="rounded-xl bg-rose-500 px-4 py-2 font-bold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                {reporting ? tr('Submitting...', 'Envoi...', 'جاري الإرسال...') : tr('Submit Profile Report', 'Envoyer le Signalement', 'إرسال البلاغ')}
              </button>
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="rounded-xl glass-pill px-4 py-2"
              >
                {tr('Cancel', 'Annuler', 'إلغاء')}
              </button>
            </div>
          </form>
        </SpotlightCard>
      )}

      {/* Poster Identity Hero Card */}
      <SpotlightCard innerClassName="p-6 sm:p-8 relative overflow-hidden">
        <ZelligePattern position="top-right" opacity={0.07} className="w-52 h-52 text-slate-900 dark:text-white" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start sm:items-center gap-4">
            <UserAvatar
              src={owner.avatar_url}
              name={displayName}
              sizeClass="w-16 h-16 sm:w-20 sm:h-20"
              roundedClass="rounded-3xl"
              textClass="font-extrabold text-2xl sm:text-3xl"
              imgClassName="shadow-glow border border-white/15"
              fallbackClassName="shadow-glow"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                  {displayName}
                </h1>
                {owner.verified_owner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-0.5 text-xs font-semibold text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" /> {tr('Verified Owner', 'Propriétaire Vérifié', 'مالك موثق')}
                  </span>
                )}
                {user?.id === owner.id && (
                  <MembershipStatusPill active={profile?.membership_tier === 'plus'} />
                )}
                <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-mono uppercase text-slate-500 dark:text-slate-300">
                  {owner.role === 'business' ? 'LOOPA Business' : tr('Peer Owner', 'Particulier', 'عضو LOOPA')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#F97316]" /> {owner.city || 'Casablanca'}
                  {owner.neighborhood ? ` • ${owner.neighborhood}` : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-400" /> {tr('Member since', 'Membre depuis', 'عضو منذ')} {joinedDate}
                </span>
              </div>

              {owner.bio && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl pt-1">
                  {owner.bio}
                </p>
              )}
            </div>
          </div>

          {/* Stats Pills */}
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5 text-center">
              <div className="inline-flex items-center gap-1 font-mono text-xl font-extrabold text-amber-400">
                <Star className="w-4 h-4 fill-amber-400" /> {avgStars}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">{reviews.length} {tr('Reviews', 'Avis', 'تقييمات')}</p>
            </div>
            <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5 text-center">
              <p className="font-mono text-xl font-extrabold text-emerald-400">{owner.total_rentals || 0}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{tr('Loops Done', 'Locations', 'كراءات منجزة')}</p>
            </div>
            <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5 text-center">
              <p className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">{visibleItems.length}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{tr('Items Posted', 'Annonces', 'إعلانات')}</p>
            </div>
          </div>
        </div>
      </SpotlightCard>

      {/* History of Items Posted */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl sm:text-2xl flex items-center gap-2 text-slate-900 dark:text-white">
            <Package className="w-5 h-5 text-[#E84393]" /> {tr('Items Posted by', 'Articles publiés par', 'إعلانات')} {displayName} ({visibleItems.length})
          </h2>
        </div>

        {visibleItems.length === 0 ? (
          <SpotlightCard className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {tr('This owner has no active public listings right now.', 'Aucune annonce active pour le moment.', 'لا توجد إعلانات نشطة حالياً لهذا المالك.')}
            </p>
          </SpotlightCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleItems.map((item) => (
              <ItemCard key={item.id} item={{ ...item, owner: item.owner || owner }} />
            ))}
          </div>
        )}
      </section>

      {/* Reviews & Stars Received */}
      <section className="space-y-4">
        <h2 className="font-display font-bold text-xl sm:text-2xl flex items-center gap-2 text-slate-900 dark:text-white">
          <Star className="w-5 h-5 text-amber-400 fill-amber-400" /> {tr('Reviews & Star Ratings', 'Avis & Évaluations', 'التقييمات والتعليقات')} ({reviews.length})
        </h2>

        {user?.id !== owner.id && (
          <SpotlightCard innerClassName="p-5 space-y-3 text-xs">
            <form onSubmit={handleSubmitProfileReview} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {tr(`Rate & Comment on ${displayName}`, `Évaluer ${displayName}`, `أضف تقييمك لـ ${displayName}`)}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button key={s} type="button" onClick={() => setReviewRating(s)} aria-label={`${s} stars`}>
                      <Star className={`w-4 h-4 ${s <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={tr('Share your experience dealing with this member...', 'Partagez votre avis sur ce membre...', 'شارك تجربتك مع هذا العضو...')}
                className="loopa-input"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="rounded-xl bg-loop-gradient px-4 py-2 font-bold text-white shadow-sm disabled:opacity-50"
              >
                {submittingReview ? tr('Publishing...', 'Publication...', 'جاري النشر...') : tr(`Submit ${reviewRating}★ Review`, `Publier ${reviewRating}★`, `نشر تقييم ${reviewRating}★`)}
              </button>
            </form>
          </SpotlightCard>
        )}

        {reviews.length === 0 ? (
          <SpotlightCard className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {tr('No reviews yet — leave the first rating!', 'Aucun avis pour le moment.', 'لا توجد تقييمات بعد — كن أول من يقيّم!')}
            </p>
          </SpotlightCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => (
              <SpotlightCard key={rev.id} innerClassName="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {rev.reviewer?.full_name || tr('Verified Renter', 'Membre LOOPA', 'عضو LOOPA')}
                    </p>
                    {rev.item?.id ? (
                      <Link
                        to={`/items/${rev.item.id}`}
                        className="text-[11px] text-[#E84393] hover:underline"
                      >
                        {tr('Rented:', 'Loué :', 'استأجر:')} {rev.item.title}
                      </Link>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400" aria-label={`${rev.rating} stars`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${i < Number(rev.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {rev.comment || 'Smooth handover and great condition!'}
                </p>
                <p className="text-[10px] font-mono text-slate-400">
                  {rev.created_at ? new Date(rev.created_at).toLocaleDateString() : ''}
                </p>
              </SpotlightCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
