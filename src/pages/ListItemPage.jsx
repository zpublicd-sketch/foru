import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Layers, ShieldCheck, Sparkles, Trash2, UploadCloud, Wand2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useSmartPricing } from '../hooks/useSmartPricing';
import { supabase, uploadToBucket } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { ModernSelect } from '../components/ui/ModernSelect';
import { ModernRange } from '../components/ui/ModernRange';
import { ModernNumberInput } from '../components/ui/ModernNumberInput';
import { ItemCard } from '../components/ui/ItemCard';
import { PageLoader } from '../components/ui/PageLoader';
import { Step3LocationAvailability } from '../components/listing/Step3LocationAvailability';
import { mergeBlockedRanges } from '../components/listing/OwnerAvailabilityCalendar';
import { PhoneRequiredModal, hasValidProfilePhone } from '../components/auth/PhoneRequiredModal';
import {
  findCityByNameOrId,
  findNeighborhood,
  getLocalizedCityName,
  getLocalizedNeighborhoodName,
} from '../data/moroccoLocations';
import {
  CATEGORIES,
  CONDITIONS,
  getItemStatusMeta,
  getTodayIsoLocal,
  normalizeBlockedDates,
  normalizeItemStatus,
  requiresModerationReview,
} from '../utils/loopaLogic';
import { validatePickupNote } from '../utils/pickupNoteGuard';

function createClientIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function ListItemPage() {
  const { id: editItemId } = useParams();
  const isEditMode = Boolean(editItemId);
  const { user, profile, isAdmin } = useAuth();
  const { lang, isRtl, t, tr } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const initialCityObj = useMemo(() => findCityByNameOrId(profile?.city || 'Casablanca'), [profile?.city]);
  const initialNeighborhoodObj = useMemo(() => initialCityObj.neighborhoods[0], [initialCityObj]);

  const [loadingExisting, setLoadingExisting] = useState(isEditMode);
  const [adminNote, setAdminNote] = useState('');
  const [existingStatus, setExistingStatus] = useState('');
  const [hasOpenReport, setHasOpenReport] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Photography & Tech');
  const [condition, setCondition] = useState('Mint');
  const [retailValueMad, setRetailValueMad] = useState(12000);
  const [dailyPriceMad, setDailyPriceMad] = useState(150);
  const [weekendPriceMad, setWeekendPriceMad] = useState(260);
  const [depositMad, setDepositMad] = useState(1500);

  // Localized Location + Private Coordinates
  const [cityId, setCityId] = useState(initialCityObj.id);
  const [city, setCity] = useState(initialCityObj.name_en);
  const [neighborhoodId, setNeighborhoodId] = useState(initialNeighborhoodObj.id);
  const [neighborhood, setNeighborhood] = useState(initialNeighborhoodObj.name_en);
  const [exactLat, setExactLat] = useState(initialNeighborhoodObj.center_lat);
  const [exactLng, setExactLng] = useState(initialNeighborhoodObj.center_lng);
  const [privatePickupNotes, setPrivatePickupNotes] = useState('');

  // Handover, Booking Mode & Smart Rules
  const [allowsDelivery, setAllowsDelivery] = useState(true);
  const [allowsPickup, setAllowsPickup] = useState(true);
  const [instantBooking, setInstantBooking] = useState(true);
  const [minNoticeHours, setMinNoticeHours] = useState(2);
  const [minRentalDays, setMinRentalDays] = useState(1);

  const [lastMinuteDiscountPct, setLastMinuteDiscountPct] = useState(15);
  const [blockedDates, setBlockedDates] = useState([]);
  const [resellEnabled, setResellEnabled] = useState(false);
  const [resellPriceMad, setResellPriceMad] = useState(8500);
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [validationIssue, setValidationIssue] = useState(null);
  const [idempotencyKey] = useState(() => createClientIdempotencyKey());

  useEffect(() => {
    if (!editItemId || !supabase || !user?.id) {
      setLoadingExisting(false);
      return;
    }

    let active = true;
    async function loadItemForEdit() {
      setLoadingExisting(true);
      const { data, error } = await supabase.from('items').select('*').eq('id', editItemId).maybeSingle();
      if (!active) return;

      if (error || !data) {
        addToast({ title: tr('Listing not found', 'Annonce introuvable', 'الإعلان غير موجود'), type: 'error' });
        navigate('/dashboard');
        return;
      }

      if (data.owner_id !== user.id && !isAdmin) {
        addToast({
          title: tr(
            'Only the owner or Admin can edit this listing',
            'Seul le propriétaire ou l’Admin peut modifier cette annonce',
            'يمكن للمالك أو الإدارة فقط تعديل هذا الإعلان'
          ),
          type: 'error',
        });
        navigate(`/items/${editItemId}`);
        return;
      }

      const cObj = findCityByNameOrId(data.city_id || data.city || 'Casablanca');
      const nObj = findNeighborhood(cObj, data.neighborhood_id || data.neighborhood || cObj.neighborhoods[0].id);
      setTitle(data.title || '');
      setDescription(data.description || '');
      setCategory(data.category || 'Photography & Tech');
      setCondition(data.condition || 'Mint');
      setRetailValueMad(Number(data.retail_value_mad || 1000));
      setDailyPriceMad(Number(data.daily_price_mad || 100));
      setWeekendPriceMad(Number(data.weekend_price_mad || 180));
      setDepositMad(Number(data.deposit_mad || 500));
      setCityId(cObj.id);
      setCity(cObj.name_en);
      setNeighborhoodId(nObj.id);
      setNeighborhood(nObj.name_en);
      setAllowsDelivery(data.allows_delivery !== false && data.delivery_available !== false);
      setAllowsPickup(data.allows_pickup !== false);
      setInstantBooking(Boolean(data.instant_booking));
      setMinNoticeHours([2, 24, 48].includes(Number(data.min_notice_hours)) ? Number(data.min_notice_hours) : 2);
      setMinRentalDays(Math.min(3, Math.max(1, Number(data.min_rental_days) || 1)));
      setLastMinuteDiscountPct(Number(data.last_minute_discount_pct || 0));
      setResellEnabled(Boolean(data.resell_enabled));
      setResellPriceMad(Number(data.resell_price_mad || 0));
      setPhotos(Array.isArray(data.photos) ? data.photos : []);
      setExistingStatus(data.status || '');

      const [privRes, pickupRes, blockedRes] = await Promise.all([
        supabase
          .from('item_private_locations')
          .select('exact_lat, exact_lng, private_pickup_notes')
          .eq('item_id', editItemId)
          .maybeSingle(),
        supabase
          .from('item_pickup_instructions')
          .select('pickup_note')
          .eq('item_id', editItemId)
          .maybeSingle(),
        supabase
          .from('item_blocked_dates')
          .select('blocked_date')
          .eq('item_id', editItemId),
      ]);

      if (!active) return;

      const priv = privRes?.data;
      setExactLat(Number(priv?.exact_lat ?? data.approx_lat ?? data.latitude ?? nObj.center_lat));
      setExactLng(Number(priv?.exact_lng ?? data.approx_lng ?? data.longitude ?? nObj.center_lng));
      setPrivatePickupNotes(pickupRes?.data?.pickup_note ?? priv?.private_pickup_notes ?? '');

      const mergedBlocked = normalizeBlockedDates([
        ...(Array.isArray(data.blocked_dates) ? data.blocked_dates : []),
        ...((blockedRes?.data || []).map((r) => r.blocked_date)),
      ]);
      setBlockedDates(mergedBlocked);

      let note = data.admin_review_note || '';
      if (!note) {
        const { data: notif } = await supabase
          .from('notifications')
          .select('body')
          .eq('user_id', user.id)
          .ilike('link', `%${editItemId}%`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (notif?.body) note = notif.body;
      }
      setAdminNote(note);

      const { data: openReportRes } = await supabase.rpc('check_item_has_open_report', {
        p_item_id: editItemId,
      });
      setHasOpenReport(Boolean(openReportRes));
      setLoadingExisting(false);
    }

    loadItemForEdit();
    return () => {
      active = false;
    };
  }, [editItemId, user?.id, isAdmin, addToast, navigate]);

  const smartPricing = useSmartPricing({ retailValueMad, category, condition });
  const currencyUnit = tr('MAD', 'MAD', 'درهم');
  const todayIso = useMemo(() => getTodayIsoLocal(), []);
  const safeLang = lang === 'ar' || lang === 'fr' ? lang : 'en';
  const localizedCityObj = useMemo(() => findCityByNameOrId(cityId), [cityId]);
  const localizedNeighborhoodObj = useMemo(
    () => findNeighborhood(localizedCityObj, neighborhoodId),
    [localizedCityObj, neighborhoodId]
  );
  const isOwnerKycVerified =
    ['approved', 'verified'].includes(profile?.kyc_status) || Boolean(profile?.verified_owner);

  const getCategoryLabel = (catId) => {
    const found = CATEGORIES.find((c) => c.id === catId);
    if (!found) return catId;
    return lang === 'fr' ? found.frLabel : lang === 'ar' ? found.arLabel : found.label;
  };

  const getConditionLabel = (cond) => {
    const map = {
      New: tr('New', 'Neuf', 'جديد'),
      Mint: tr('Mint', 'Comme neuf', 'ممتاز كالجديد'),
      Good: tr('Good', 'Bon état', 'حالة جيدة'),
      Fair: tr('Fair', 'Acceptable', 'مقبول'),
    };
    return map[cond] || cond;
  };

  const applySmartPricing = () => {
    setDailyPriceMad(smartPricing.dailyPriceMad);
    setWeekendPriceMad(smartPricing.weekendPriceMad);
    setDepositMad(smartPricing.depositMad);
    addToast({
      title: tr('LOOPA Smart Pricing Applied', 'Tarif Intelligent LOOPA appliqué', 'تم تطبيق التسعير الذكي من LOOPA'),
      description: `${smartPricing.dailyPriceMad} ${tr('MAD/day', 'MAD/jour', 'درهم/يوم')} • ${tr('Est.', 'Est.', 'تقدير')} ${smartPricing.estimatedMonthlyIncomeMad} ${tr('MAD/mo', 'MAD/mois', 'درهم/شهر')}`,
      type: 'success',
    });
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = [];
      for (const file of files.slice(0, 5)) {
        const url = await uploadToBucket('item-photos', file, user?.id || 'items');
        urls.push(url);
      }
      setPhotos((prev) => [...prev, ...urls]);
      addToast({
        title: tr(`${urls.length} photo(s) uploaded`, `${urls.length} photo(s) ajoutée(s)`, `تم رفع ${urls.length} صورة بنجاح`),
        type: 'success',
      });
    } catch (err) {
      addToast({ title: tr('Upload failed', 'Échec du téléchargement', 'فشل رفع الصور'), description: err.message, type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setValidationIssue(null);

    if (!user || !supabase) {
      addToast({ title: tr('Please sign in first', 'Veuillez vous connecter d’abord', 'يرجى تسجيل الدخول أولاً'), type: 'error' });
      return;
    }
    if (!isAdmin && !hasValidProfilePhone(profile)) {
      setPhoneModalOpen(true);
      return;
    }
    if (!title.trim()) {
      const msg = tr('Item title is required in Step 1.', 'Le titre de l’article est requis à l’étape 1.', 'عنوان المنتج مطلوب في الخطوة 1.');
      setValidationIssue({ step: 1, message: msg });
      addToast({ title: msg, type: 'error' });
      return;
    }
    if (Number(dailyPriceMad) < 10 || Number(retailValueMad) < 50) {
      const msg = tr(
        'Daily price must be at least 10 MAD and retail value at least 50 MAD.',
        'Le prix journalier doit être d’au moins 10 MAD et la valeur d’au moins 50 MAD.',
        'يجب أن يكون السعر اليومي 10 درهم على الأقل وقيمة الشراء 50 درهم على الأقل.'
      );
      setValidationIssue({ step: 2, message: msg });
      addToast({ title: tr('Enter valid MAD prices', 'Saisissez des prix valides en MAD', 'أدخل أسعاراً صحيحة بالدرهم'), description: msg, type: 'error' });
      return;
    }
    if (resellEnabled && Number(resellPriceMad) <= 0) {
      const msg = tr('Enter a valid LOOPA Resell buyout price.', 'Saisissez un prix d’achat LOOPA Resell valide.', 'أدخل سعر شراء دائم صحيح.');
      setValidationIssue({ step: 2, message: msg });
      addToast({ title: msg, type: 'error' });
      return;
    }
    if (!allowsDelivery && !allowsPickup) {
      const msg = tr('Select at least one handover method (Delivery or Self-Pickup).', 'Sélectionnez au moins un mode de remise.', 'اختر طريقة تسليم واحدة على الأقل.');
      setValidationIssue({ step: 3, message: msg });
      addToast({ title: msg, type: 'error' });
      return;
    }

    const pickupValidationError = allowsPickup ? validatePickupNote(privatePickupNotes, safeLang) : null;
    if (pickupValidationError) {
      setValidationIssue({ step: 3, message: pickupValidationError });
      addToast({
        title: tr('Invalid pickup note', 'Note de remise invalide', 'ملاحظة التسليم غير صالحة'),
        description: pickupValidationError,
        type: 'error',
      });
      return;
    }

    const cleanBlockedDates = normalizeBlockedDates(blockedDates).filter((d) => d >= todayIso);
    const blockedRangesPayload = mergeBlockedRanges(cleanBlockedDates).map(({ start_date, end_date }) => ({
      start_date,
      end_date,
    }));

    setSubmitting(true);

    const needsAdminApproval =
      isEditMode && !isAdmin && requiresModerationReview(existingStatus, hasOpenReport);

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('publish_item_listing', {
      p_item_id: isEditMode ? editItemId : null,
      p_idempotency_key: isEditMode ? null : idempotencyKey,
      p_title: title.trim(),
      p_description: description.trim(),
      p_category: category,
      p_condition: condition,
      p_retail_value_mad: Number(retailValueMad),
      p_daily_price_mad: Number(dailyPriceMad),
      p_weekend_price_mad: Number(weekendPriceMad),
      p_deposit_mad: Number(depositMad),
      p_quality_score: smartPricing.qualityScore,
      p_last_minute_discount_pct: Number(lastMinuteDiscountPct),
      p_resell_enabled: resellEnabled,
      p_resell_price_mad: resellEnabled ? Number(resellPriceMad) : null,
      p_photos: photos,
      p_city: localizedCityObj.name_en,
      p_city_id: localizedCityObj.id,
      p_neighborhood: localizedNeighborhoodObj.name_en,
      p_neighborhood_id: localizedNeighborhoodObj.id,
      p_exact_lat: exactLat,
      p_exact_lng: exactLng,
      p_private_pickup_notes: '',
      p_allows_delivery: allowsDelivery,
      p_allows_pickup: allowsPickup,
      p_instant_booking: instantBooking,
      p_min_notice_hours: Number(minNoticeHours),
      p_min_rental_days: Number(minRentalDays),
      p_blocked_ranges: blockedRangesPayload,
    });

    setSubmitting(false);

    if (rpcErr || !rpcRes?.ok || !rpcRes?.item?.id) {
      const errMsg =
        rpcErr?.message ||
        rpcRes?.error ||
        tr('Could not save listing', 'Impossible d’enregistrer l’annonce', 'تعذر حفظ الإعلان');
      if (rpcRes?.step) {
        setValidationIssue({ step: rpcRes.step, message: errMsg });
      }
      addToast({ title: tr('Publish failed', 'Échec de publication', 'فشل النشر'), description: errMsg, type: 'error' });
      return;
    }

    const resultData = rpcRes.item;

    // Persist or delete isolated pickup instructions in public.item_pickup_instructions (RLS + anti-bypass guarded)
    const trimmedPickupNote = privatePickupNotes.trim();
    if (allowsPickup && trimmedPickupNote) {
      const { error: pickupSaveErr } = await supabase.from('item_pickup_instructions').upsert(
        {
          item_id: resultData.id,
          owner_id: resultData.owner_id || user.id,
          pickup_note: trimmedPickupNote,
        },
        { onConflict: 'item_id' }
      );
      if (pickupSaveErr) {
        addToast({
          title: tr('Listing saved, but pickup note was rejected', 'Annonce enregistrée, note rejetée', 'تم حفظ الإعلان ولكن رُفضت ملاحظة التسليم'),
          description: pickupSaveErr.message,
          type: 'error',
        });
      }
    } else {
      await supabase
        .from('item_pickup_instructions')
        .delete()
        .eq('item_id', resultData.id)
        .eq('owner_id', resultData.owner_id || user.id);
    }

    // Broadcast live item update so other open users on Marketplace see it immediately
    if (supabase && resultData && resultData.status === 'available') {
      const syncCh = supabase.channel('items-live-sync');
      syncCh.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          syncCh
            .send({
              type: 'broadcast',
              event: 'sync',
              payload: {
                event: isEditMode ? 'update' : 'insert',
                item: resultData,
              },
            })
            .finally(() => supabase.removeChannel(syncCh));
        }
      });
    }

    addToast({
      title: rpcRes.requires_kyc
        ? tr('Saved as Pending Verification!', 'Enregistré — Vérification CIN requise !', 'تم الحفظ — يتطلب توثيق الهوية!')
        : needsAdminApproval || rpcRes.needs_admin_review
          ? tr('Edits Submitted for Admin Approval!', 'Modifications envoyées pour validation !', 'تم إرسال التعديلات لموافقة الإدارة!')
          : isEditMode
            ? tr('Listing Updated Live!', 'Annonce mise à jour en direct !', 'تم تحديث الإعلان ونشره فوراً!')
            : tr('Live on LOOPA Marketplace!', 'En ligne sur LOOPA !', 'تم نشر إعلانك في سوق LOOPA!'),
      description: rpcRes.requires_kyc
        ? tr(
            'High-value listings require Moroccan CIN verification before going live.',
            'Les articles de haute valeur nécessitent une vérification CIN avant publication.',
            'المنتجات عالية القيمة تتطلب توثيق البطاقة الوطنية قبل الظهور في السوق.'
          )
        : needsAdminApproval || rpcRes.needs_admin_review
          ? tr(
              'Your item stays under review until Admin verifies your edits and approves it.',
              'Votre article reste en examen jusqu’à validation de vos modifications par l’Admin.',
              'سيبقى منتجك قيد المراجعة حتى تتحقق الإدارة من التعديلات وتوافق عليها.'
            )
          : tr(
              'Changes are immediately visible across LOOPA Marketplace.',
              'Vos modifications sont immédiatement visibles sur LOOPA Marketplace.',
              'أصبحت التعديلات ظاهرة فوراً في سوق LOOPA.'
            ),
      type: rpcRes.requires_kyc || needsAdminApproval ? 'success' : 'realtime',
    });
    navigate(`/items/${resultData.id}`);
  };

  if (loadingExisting) {
    return <PageLoader label={tr('Loading your listing for editing...', 'Chargement de votre annonce...', 'جاري تحميل الإعلان للتعديل...')} />;
  }

  const editRequiresReview =
    isEditMode && !isAdmin && requiresModerationReview(existingStatus, hasOpenReport);
  const bannerStatusKey =
    hasOpenReport && normalizeItemStatus(existingStatus) === 'available' ? 'reported' : existingStatus;
  const statusMeta = getItemStatusMeta(bannerStatusKey, tr);

  const previewItem = {
    id: editItemId || 'preview',
    title: title || tr('Sony A7 III Creator Kit', 'Kit Sony A7 III Créateur', 'طقم تصوير Sony A7 III احترافي'),
    category,
    condition,
    daily_price_mad: dailyPriceMad,
    quality_score: smartPricing.qualityScore,
    city: getLocalizedCityName(localizedCityObj, safeLang),
    neighborhood: getLocalizedNeighborhoodName(localizedNeighborhoodObj, safeLang),
    photos,
    delivery_available: allowsDelivery,
    instant_booking: instantBooking,
    last_minute_discount_pct: lastMinuteDiscountPct,
    resell_enabled: resellEnabled,
    resell_price_mad: resellPriceMad,
    owner: { verified_owner: profile?.verified_owner || false },
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
      <div>
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
          {isEditMode
            ? editRequiresReview
              ? tr('Edit & Resubmit Listing', 'Modifier & Soumettre à Nouveau', 'تعديل وإعادة إرسال الإعلان')
              : tr('Edit Live Listing', 'Modifier l’Annonce en Direct', 'تعديل الإعلان المباشر')
            : tr('Visual Listing Wizard + Smart Pricing', 'Assistant de Publication + Tarif Intelligent', 'معالج نشر الإعلانات + التسعير الذكي')}
        </p>
        <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
          {isEditMode
            ? editRequiresReview
              ? tr('Update Item & Resubmit for Approval', 'Mettre à jour & Soumettre pour Validation', 'تحديث المنتج وإعادة إرساله للموافقة')
              : tr('Update Your Listing', 'Mettre à jour votre Annonce', 'تحديث إعلانك')
            : tr('List an Item & Earn MAD', 'Publier un Article & Gagner des MAD', 'انشر منتجك واربح بالدرهم')}
        </h1>
      </div>

      {isEditMode && (adminNote || existingStatus) && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 text-xs ${
            editRequiresReview
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
          }`}
        >
          {editRequiresReview ? (
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-bold">
              <span>{tr('Listing Status:', 'Statut de l’annonce :', 'حالة الإعلان:')}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
            {adminNote ? <p>{adminNote}</p> : null}
            <p className="opacity-85">
              {editRequiresReview
                ? tr(
                    'This listing is reported, rejected, or under review. Saving your edits will send it to Admin review before going live.',
                    'Cette annonce est signalée, refusée ou en cours d’examen. Vos modifications seront soumises à l’Admin avant publication.',
                    'هذا الإعلان مُبلّغ عنه أو مرفوض أو قيد المراجعة. عند حفظ التعديلات سيتم إرساله لمراجعة الإدارة قبل النشر.'
                  )
                : tr(
                    'Edits apply immediately and stay live in the Marketplace unless the listing is reported or under review.',
                    'Vos modifications s’appliquent immédiatement et restent en ligne sur le Marché (sauf si l’annonce est signalée ou en cours d’examen).',
                    'تُطبَّق تعديلاتك فوراً وتبقى منشورة في السوق ما لم يكن الإعلان مُبلّغاً عنه أو قيد المراجعة.'
                  )}
            </p>
          </div>
        </div>
      )}

      {/* Stepper */}
      <div className="flex flex-wrap gap-2">
        {[
          { n: 1, label: tr('01. Gear & Photos', '01. Matériel & Photos', '01. المعدات والصور') },
          { n: 2, label: tr('02. Smart Pricing & Resell', '02. Tarif Intelligent & Vente', '02. التسعير الذكي والبيع') },
          { n: 3, label: t('step3TabLabel') !== 'step3TabLabel' ? t('step3TabLabel') : tr('03. Location, Availability & Publish', '03. Lieu, Disponibilité & Publier', '03. الموقع، التوفر والنشر') },
        ].map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setStep(s.n)}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-all ${
              step === s.n
                ? 'bg-loop-gradient text-white shadow-glow'
                : 'glass-pill text-slate-600 dark:text-slate-300'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Wizard Steps */}
        <form onSubmit={handlePublish} className="lg:col-span-7">
          <SpotlightCard innerClassName="p-6 sm:p-8 space-y-5">
            {step === 1 && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {tr('Item Title', 'Titre de l’article', 'عنوان المنتج')}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={tr(
                      'e.g., Sony A7 III + 24-70mm GM Creator Kit',
                      'ex. Kit Sony A7 III + 24-70mm GM',
                      'مثال: كاميرا Sony A7 III مع عدسة 24-70mm'
                    )}
                    className="loopa-input px-4"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Category', 'Catégorie', 'الفئة')}
                    </label>
                    <ModernSelect
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      icon={Layers}
                      ariaLabel={tr('Category', 'Catégorie', 'الفئة')}
                      options={CATEGORIES.map((c) => ({ value: c.id, label: getCategoryLabel(c.id) }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Condition', 'État', 'الحالة')}
                    </label>
                    <ModernSelect
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      icon={ShieldCheck}
                      ariaLabel={tr('Condition', 'État', 'الحالة')}
                      options={CONDITIONS.map((c) => ({ value: c, label: getConditionLabel(c) }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {tr('Description & Included Accessories', 'Description & Accessoires inclus', 'الوصف والملحقات المرفقة')}
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={tr(
                      'Includes 2 batteries, 128GB SD card, carrying case...',
                      'Inclut 2 batteries, carte SD 128 Go, sacoche...',
                      'يتضمن بطاريتين، بطاقة ذاكرة 128GB، حقيبة حمل...'
                    )}
                    className="loopa-input px-4"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {tr('Upload Photos (Max 5 images)', 'Télécharger des photos (5 max)', 'رفع صور المنتج (5 صور كحد أقصى)')}
                  </label>
                  <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 p-6 cursor-pointer hover:border-[#E84393] transition-colors">
                    <UploadCloud className="w-7 h-7 text-[#E84393]" />
                    <span className="mt-2 text-xs font-semibold">
                      {uploading
                        ? tr('Uploading photos...', 'Envoi des photos...', 'جاري رفع الصور...')
                        : tr('Click to upload up to 5 photos', 'Cliquez pour ajouter jusqu’à 5 photos', 'اضغط لرفع ما يصل إلى 5 صور')}
                    </span>
                    <input type="file" multiple accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                  {photos.length > 0 && (
                    <div className="mt-3 flex gap-2.5 flex-wrap">
                      {photos.map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative group">
                          <img src={url} alt={tr('Uploaded preview', 'Aperçu', 'معاينة الصورة')} className="w-16 h-16 rounded-xl object-cover" />
                          <button
                            type="button"
                            onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={tr('Remove photo', 'Supprimer la photo', 'حذف الصورة')}
                            className="absolute -top-1.5 -end-1.5 p-1 rounded-full bg-rose-500 text-white shadow"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl bg-loop-gradient px-6 py-2.5 text-xs font-bold text-white"
                >
                  {tr('Next: Smart Pricing', 'Suivant : Tarif Intelligent', 'التالي: التسعير الذكي')} {isRtl ? '←' : '→'}
                </button>
              </>
            )}

            {step === 2 && (
              <>
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                      <Wand2 className="w-4 h-4" /> {tr('LOOPA Smart Pricing Engine', 'Moteur de Tarif Intelligent LOOPA', 'محرك التسعير الذكي LOOPA')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                      {tr('Recommended:', 'Recommandé :', 'الموصى به:')}{' '}
                      <strong>{smartPricing.dailyPriceMad} {tr('MAD/day', 'MAD/jour', 'درهم/يوم')}</strong> •{' '}
                      {tr('Deposit', 'Caution', 'الضمان')}{' '}
                      <strong>{smartPricing.depositMad} {currencyUnit}</strong> •{' '}
                      {tr('Est.', 'Est.', 'تقدير')}{' '}
                      <strong>{smartPricing.estimatedMonthlyIncomeMad} {tr('MAD/mo', 'MAD/mois', 'درهم/شهر')}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={applySmartPricing}
                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white shrink-0 hover:bg-emerald-600"
                  >
                    {tr('One-Click Apply', 'Appliquer en 1 clic', 'تطبيق بنقرة واحدة')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Retail Value (MAD)', 'Valeur neuve (MAD)', 'قيمة الشراء الأصلية (درهم)')}
                    </label>
                    <ModernNumberInput
                      min={100}
                      step={50}
                      unit={currencyUnit}
                      value={retailValueMad}
                      onChange={setRetailValueMad}
                      ariaLabel={tr('Retail Value', 'Valeur neuve', 'قيمة الشراء الأصلية')}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Daily Price (MAD)', 'Prix par jour (MAD)', 'السعر اليومي (درهم)')}
                    </label>
                    <ModernNumberInput
                      min={10}
                      step={5}
                      unit={currencyUnit}
                      value={dailyPriceMad}
                      onChange={setDailyPriceMad}
                      ariaLabel={tr('Daily Price', 'Prix par jour', 'السعر اليومي')}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Weekend Price (MAD)', 'Prix week-end (MAD)', 'سعر عطلة نهاية الأسبوع (درهم)')}
                    </label>
                    <ModernNumberInput
                      min={10}
                      step={10}
                      unit={currencyUnit}
                      value={weekendPriceMad}
                      onChange={setWeekendPriceMad}
                      ariaLabel={tr('Weekend Price', 'Prix week-end', 'سعر عطلة نهاية الأسبوع')}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Escrow Security Deposit (MAD)', 'Caution séquestre (MAD)', 'مبلغ الضمان المؤمّن (درهم)')}
                    </label>
                    <ModernNumberInput
                      min={0}
                      step={50}
                      unit={currencyUnit}
                      value={depositMad}
                      onChange={setDepositMad}
                      ariaLabel={tr('Escrow Security Deposit', 'Caution séquestre', 'مبلغ الضمان المؤمّن')}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">
                      {tr('Last-Minute Auto-Discount (%)', 'Réduction Dernière Minute (%)', 'خصم اللحظة الأخيرة التلقائي (%)')}
                    </span>
                    <span className="font-mono font-bold text-[#E84393]">{lastMinuteDiscountPct}%</span>
                  </div>
                  <ModernRange
                    min={0}
                    max={50}
                    step={5}
                    value={lastMinuteDiscountPct}
                    onChange={(e) => setLastMinuteDiscountPct(Number(e.target.value))}
                    ariaLabel={tr('Last-minute auto-discount percentage', 'Réduction dernière minute', 'نسبة خصم اللحظة الأخيرة')}
                    className="w-full"
                  />
                </div>

                <label className="flex items-center justify-between rounded-2xl p-3.5 bg-slate-100 dark:bg-white/5 cursor-pointer text-xs">
                  <span className="font-semibold">
                    {tr('Enable LOOPA Resell (Allow permanent buyout)', 'Activer l’achat définitif LOOPA Resell', 'تفعيل خيار الشراء الدائم (LOOPA Resell)')}
                  </span>
                  <input
                    type="checkbox"
                    checked={resellEnabled}
                    onChange={(e) => setResellEnabled(e.target.checked)}
                    className="accent-amber-500"
                  />
                </label>

                {resellEnabled && (
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      {tr('Buyout Price (MAD)', 'Prix d’achat définitif (MAD)', 'سعر الشراء الدائم (درهم)')}
                    </label>
                    <ModernNumberInput
                      min={50}
                      step={50}
                      unit={currencyUnit}
                      value={resellPriceMad}
                      onChange={setResellPriceMad}
                      ariaLabel={tr('Buyout Price', 'Prix d’achat définitif', 'سعر الشراء الدائم')}
                    />
                  </div>
                )}

                <div className="flex gap-3">
                  <button type="button" onClick={() => setStep(1)} className="rounded-xl glass-pill px-5 py-2.5 text-xs font-bold">
                    {isRtl ? '→' : '←'} {tr('Back', 'Retour', 'رجوع')}
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="rounded-xl bg-loop-gradient px-6 py-2.5 text-xs font-bold text-white">
                    {tr('Next: Location & Submit', 'Suivant : Lieu & Envoi', 'التالي: الموقع والنشر')} {isRtl ? '←' : '→'}
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <Step3LocationAvailability
                cityId={cityId}
                neighborhoodId={neighborhoodId}
                exactLat={exactLat}
                exactLng={exactLng}
                onChangeCity={(nextCityId, nextCityEn, nextNId, nextNEn, lat, lng) => {
                  setCityId(nextCityId);
                  setCity(nextCityEn);
                  setNeighborhoodId(nextNId);
                  setNeighborhood(nextNEn);
                  setExactLat(lat);
                  setExactLng(lng);
                }}
                onChangeNeighborhood={(nextNId, nextNEn, lat, lng) => {
                  setNeighborhoodId(nextNId);
                  setNeighborhood(nextNEn);
                  setExactLat(lat);
                  setExactLng(lng);
                }}
                onChangePin={(lat, lng) => {
                  setExactLat(lat);
                  setExactLng(lng);
                }}
                allowsDelivery={allowsDelivery}
                onToggleDelivery={setAllowsDelivery}
                allowsPickup={allowsPickup}
                onTogglePickup={setAllowsPickup}
                privatePickupNotes={privatePickupNotes}
                onChangePickupNotes={setPrivatePickupNotes}
                instantBooking={instantBooking}
                onChangeInstantBooking={setInstantBooking}
                minNoticeHours={minNoticeHours}
                onChangeMinNoticeHours={setMinNoticeHours}
                minRentalDays={minRentalDays}
                onChangeMinRentalDays={setMinRentalDays}
                blockedDates={blockedDates}
                onChangeBlockedDates={setBlockedDates}
                depositMad={depositMad}
                dailyPriceMad={dailyPriceMad}
                isKycVerified={isOwnerKycVerified}
                isEditMode={isEditMode}
                editRequiresReview={editRequiresReview}
                submitting={submitting}
                validationIssue={validationIssue}
                onJumpToStep={(targetStep) => {
                  setValidationIssue(null);
                  setStep(targetStep);
                }}
                onBack={() => setStep(2)}
              />
            )}
          </SpotlightCard>
        </form>

        {/* Right: Live Updating Marketplace Card Preview */}
        <div className="lg:col-span-5 sticky top-24 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-[#E84393]" />{' '}
            {tr('Live Marketplace Card Preview', 'Aperçu en direct sur le Marché', 'معاينة مباشرة لبطاقة السوق')}
          </div>
          <ItemCard item={previewItem} />
        </div>
      </div>
      <PhoneRequiredModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        actionLabel={tr(
          'Add your Moroccan phone number before publishing a listing so renters can coordinate pickup and delivery safely.',
          'Ajoutez votre numéro marocain avant de publier une annonce afin de coordonner la remise et la livraison.',
          'أضف رقم هاتفك المغربي قبل نشر الإعلان لتسهيل تنسيق التسليم والتوصيل مع المكتري.'
        )}
      />
    </div>
  );
}
