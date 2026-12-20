import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  ShieldCheck,
  UploadCloud,
  User,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { supabase, resolveKycUrl, uploadToBucket } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { PhoneRequiredModal, hasValidProfilePhone } from '../components/auth/PhoneRequiredModal';

export function VerifyKycPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { tr } = useLanguage();
  const { addToast } = useToast();

  const [cinUrl, setCinUrl] = useState(profile?.cin_doc_url || '');
  const [selfieUrl, setSelfieUrl] = useState(profile?.selfie_url || '');
  const [cinPreview, setCinPreview] = useState('');
  const [selfiePreview, setSelfiePreview] = useState('');
  const [uploadingCin, setUploadingCin] = useState(false);
  const [uploadingSelfie, setUploadingSelfie] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const hydratedProfileKeyRef = useRef('');

  const isApproved = ['approved', 'verified'].includes(profile?.kyc_status);
  const isPending = profile?.kyc_status === 'pending';

  useEffect(() => {
    let active = true;
    if (!cinUrl) {
      setCinPreview('');
    } else {
      resolveKycUrl(cinUrl).then((url) => active && setCinPreview(url));
    }
    return () => {
      active = false;
    };
  }, [cinUrl]);

  useEffect(() => {
    let active = true;
    if (!selfieUrl) {
      setSelfiePreview('');
    } else {
      resolveKycUrl(selfieUrl).then((url) => active && setSelfiePreview(url));
    }
    return () => {
      active = false;
    };
  }, [selfieUrl]);

  useEffect(() => {
    if (!profile?.id) return;
    const syncKey = `${profile.id}:${profile.updated_at || ''}`;
    if (hydratedProfileKeyRef.current !== syncKey) {
      hydratedProfileKeyRef.current = syncKey;
      setCinUrl(profile.cin_doc_url || '');
      setSelfieUrl(profile.selfie_url || '');
    }
  }, [profile]);

  const handleKycUpload = async (field, e) => {
    if (isApproved || isPending) return;
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file || !user?.id || !supabase) return;

    const setSlotLoading = field === 'cin' ? setUploadingCin : setUploadingSelfie;
    const dbColumn = field === 'cin' ? 'cin_doc_url' : 'selfie_url';
    setSlotLoading(true);
    try {
      const url = await uploadToBucket('kyc-docs', file, user.id);
      if (field === 'cin') setCinUrl(url);
      else setSelfieUrl(url);

      const { error: saveErr } = await supabase
        .from('profiles')
        .update({ [dbColumn]: url })
        .eq('id', user.id);
      if (saveErr) throw saveErr;

      addToast({
        title:
          field === 'cin'
            ? tr('CIN Document uploaded', 'Document CIN envoyé', 'تم رفع صورة البطاقة الوطنية')
            : tr('Selfie uploaded', 'Selfie envoyé', 'تم رفع صورة السيلفي'),
        type: 'success',
      });
    } catch (err) {
      addToast({
        title: tr('Upload failed', 'Échec de l’envoi', 'فشل الرفع'),
        description: err.message,
        type: 'error',
      });
    } finally {
      setSlotLoading(false);
      inputEl.value = '';
    }
  };

  const handleSubmitKyc = async () => {
    if (isApproved || isPending) return;
    if (!hasValidProfilePhone(profile)) {
      setPhoneModalOpen(true);
      return;
    }
    if (!supabase || !user?.id || !cinUrl || !selfieUrl || submittingKyc) {
      if (!cinUrl || !selfieUrl) {
        addToast({
          title: tr(
            'Upload both CIN & Selfie first',
            'Envoyez d’abord votre CIN et Selfie',
            'يرجى رفع صورة البطاقة والسيلفي أولاً'
          ),
          type: 'error',
        });
      }
      return;
    }
    setSubmittingKyc(true);
    const { error } = await supabase
      .from('profiles')
      .update({ cin_doc_url: cinUrl, selfie_url: selfieUrl, kyc_status: 'pending', kyc_rejection_reason: '' })
      .eq('id', user.id);
    setSubmittingKyc(false);
    if (error) {
      addToast({
        title: tr('KYC submission failed', 'Échec de soumission', 'فشل إرسال الطلب'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    await refreshProfile();
    addToast({
      title: tr(
        'CIN KYC Submitted for Admin Review',
        'Vérification CIN envoyée pour validation',
        'تم إرسال طلب توثيق الهوية للمراجعة'
      ),
      type: 'success',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
            {tr('Moroccan CIN Verification', 'Vérification d’Identité CIN', 'توثيق الهوية بالبطاقة الوطنية')}
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
            {tr('Verify Your LOOPA Account', 'Vérifiez Votre Compte LOOPA', 'توثيق حسابك في LOOPA')}
          </h1>
        </div>

        <Link
          to="/profile"
          className="inline-flex items-center gap-2 rounded-full glass-pill px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#E84393]"
        >
          <User className="w-4 h-4 text-[#E84393]" />
          {tr('Edit Profile Info', 'Modifier Infos Profil', 'تعديل معلومات الحساب')}
        </Link>
      </div>

      <SpotlightCard innerClassName="p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-xl flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            {tr('CIN KYC & Verified Owner', 'Vérification CIN & Propriétaire Vérifié', 'البطاقة الوطنية وشارة المالك الموثق')}
          </h2>
          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-mono font-bold uppercase ${
              isApproved
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : profile?.kyc_status === 'rejected'
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
            }`}
          >
            {profile?.kyc_status === 'verified' ? 'approved' : profile?.kyc_status || 'unverified'}
          </span>
        </div>

        {isApproved ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-4 flex items-start gap-3">
              <div className="rounded-xl bg-emerald-500/20 p-2 text-emerald-400 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {tr('Identity Verified & Locked', 'Identité Vérifiée & Verrouillée', 'الهوية موثقة ومقفلة')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'Your Moroccan CIN and verification selfie have been approved by LOOPA Trust & Safety.',
                    'Votre carte CIN marocaine et votre selfie ont été approuvés par LOOPA.',
                    'تمت الموافقة على بطاقتك الوطنية وصورة السيلفي من طرف فريق الثقة والأمان.'
                  )}
                </p>
              </div>
            </div>

            <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200 px-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{tr('Verified Owner badge displayed on all your listings', 'Badge Propriétaire Vérifié affiché sur vos annonces', 'شارة المالك الموثق تظهر على جميع إعلاناتك')}</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{tr('Higher renter trust & priority marketplace visibility', 'Confiance accrue & visibilité prioritaire', 'ثقة أعلى من المكترين وظهور أولوي في السوق')}</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{tr('Eligible for high-value equipment rentals', 'Éligible aux équipements de haute valeur', 'مؤهل لكراء المعدات ذات القيمة العالية')}</span>
              </li>
            </ul>

            <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-white/10">
              {tr('Need to update your identity documents? Contact LOOPA Support.', 'Besoin de mettre à jour vos documents ? Contactez le Support LOOPA.', 'تحتاج لتحديث وثائقك؟ تواصل مع دعم LOOPA.')}
            </p>
          </div>
        ) : isPending ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 flex items-start gap-3">
              <div className="rounded-xl bg-amber-500/20 p-2 text-amber-400 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {tr('Under Admin Review', 'En Cours de Vérification', 'قيد مراجعة الإدارة')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'Your CIN card and verification selfie are locked while our Casablanca moderation team verifies your identity.',
                    'Votre CIN et selfie sont verrouillés pendant la vérification par notre équipe.',
                    'البطاقة الوطنية والسيلفي مقفلان حالياً أثناء تحقق فريق الدار البيضاء من هويتك.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 opacity-80 pointer-events-none select-none">
              <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 p-4 text-center space-y-2">
                {cinPreview ? <img src={cinPreview} alt="CIN preview" className="h-24 w-full object-contain rounded-lg" /> : <UploadCloud className="w-6 h-6 mx-auto text-[#E84393]" />}
                <p className="text-xs font-semibold">{tr('CIN Submitted ✓', 'CIN Soumise ✓', 'تم إرسال البطاقة ✓')}</p>
              </div>
              <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 p-4 text-center space-y-2">
                {selfiePreview ? <img src={selfiePreview} alt="Selfie preview" className="h-24 w-full object-contain rounded-lg" /> : <UserCheck className="w-6 h-6 mx-auto text-emerald-400" />}
                <p className="text-xs font-semibold">{tr('Selfie Submitted ✓', 'Selfie Soumis ✓', 'تم إرسال السيلفي ✓')}</p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {profile?.kyc_status === 'rejected' && (
              <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-300 space-y-1">
                <p className="font-bold text-rose-400">
                  {tr('Verification Rejected — Please Re-upload', 'Vérification Refusée — Veuillez Renvoyer', 'تم رفض التوثيق — يرجى إعادة الرفع')}
                </p>
                {profile.kyc_rejection_reason && (
                  <p>{tr('Reason:', 'Motif :', 'السبب:')} {profile.kyc_rejection_reason}</p>
                )}
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {tr(
                'Upload your Moroccan CIN card and a selfie to earn the Verified Owner badge (stored in private encrypted storage and reviewed via signed URLs).',
                'Envoyez votre carte CIN marocaine et un selfie pour obtenir le badge Propriétaire Vérifié (stockage privé sécurisé).',
                'قم برفع صورة البطاقة الوطنية المغربية وصورة سيلفي للحصول على شارة المالك الموثق (محفوظة في تخزين خاص وآمن).'
              )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                  cinUrl
                    ? 'border-emerald-500/50 bg-emerald-500/5'
                    : 'border-slate-300 dark:border-white/15 hover:border-[#E84393]'
                }`}
              >
                {uploadingCin ? (
                  <Loader2 className="w-6 h-6 mx-auto text-[#E84393] animate-spin" />
                ) : (
                  <UploadCloud className={`w-6 h-6 mx-auto ${cinUrl ? 'text-emerald-400' : 'text-[#E84393]'}`} />
                )}
                <p className="mt-2 text-xs font-semibold">
                  {uploadingCin
                    ? tr('Uploading CIN...', 'Envoi CIN...', 'جاري رفع البطاقة...')
                    : cinUrl
                      ? tr('CIN Uploaded ✓ (Replace)', 'CIN Envoyée ✓ (Remplacer)', 'تم رفع البطاقة ✓ (تغيير)')
                      : tr('Upload CIN Photo', 'Photo CIN', 'رفع صورة البطاقة الوطنية')}
                </p>
                {cinPreview && (
                  <img src={cinPreview} alt="CIN" className="mt-2 h-24 w-full object-contain rounded-lg" />
                )}
                <p className="mt-1 text-[10px] font-mono text-slate-400">JPG, PNG, WebP (Max 5 MB)</p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  disabled={uploadingCin}
                  onChange={(e) => handleKycUpload('cin', e)}
                  className="hidden"
                />
              </label>

              <label
                className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                  selfieUrl
                    ? 'border-emerald-500/50 bg-emerald-500/5'
                    : 'border-slate-300 dark:border-white/15 hover:border-emerald-400'
                }`}
              >
                {uploadingSelfie ? (
                  <Loader2 className="w-6 h-6 mx-auto text-emerald-400 animate-spin" />
                ) : (
                  <UserCheck className="w-6 h-6 mx-auto text-emerald-400" />
                )}
                <p className="mt-2 text-xs font-semibold">
                  {uploadingSelfie
                    ? tr('Uploading Selfie...', 'Envoi Selfie...', 'جاري رفع السيلفي...')
                    : selfieUrl
                      ? tr('Selfie Uploaded ✓ (Replace)', 'Selfie Envoyé ✓ (Remplacer)', 'تم رفع السيلفي ✓ (تغيير)')
                      : tr('Upload Selfie', 'Selfie', 'رفع صورة سيلفي')}
                </p>
                {selfiePreview && (
                  <img src={selfiePreview} alt="Selfie" className="mt-2 h-24 w-full object-contain rounded-lg" />
                )}
                <p className="mt-1 text-[10px] font-mono text-slate-400">JPG, PNG, WebP (Max 5 MB)</p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  disabled={uploadingSelfie}
                  onChange={(e) => handleKycUpload('selfie', e)}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={uploadingCin || uploadingSelfie || submittingKyc}
              onClick={handleSubmitKyc}
              className="w-full rounded-xl bg-emerald-500 py-3.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors"
            >
              {submittingKyc
                ? tr('Submitting...', 'Envoi en cours...')
                : tr('Submit CIN Verification', 'Soumettre Vérification CIN')}
            </button>
          </>
        )}
      </SpotlightCard>
      <PhoneRequiredModal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        actionLabel={tr(
          'Add your Moroccan phone number before submitting CIN KYC verification so Admin can verify your contact details.',
          'Ajoutez votre numéro marocain avant de soumettre votre vérification CIN afin de valider vos coordonnées.',
          'أضف رقم هاتفك المغربي قبل إرسال طلب توثيق البطاقة الوطنية للتحقق من بيانات التواصل.'
        )}
      />
    </div>
  );
}
