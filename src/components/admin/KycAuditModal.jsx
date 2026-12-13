import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveKycUrl } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

function KycDocPanel({ title, rawUrl, timestamp, emptyLabel }) {
  const { tr } = useLanguage();
  const [resolvedUrl, setResolvedUrl] = useState('');
  const [loadingUrl, setLoadingUrl] = useState(Boolean(rawUrl));
  const [broken, setBroken] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    let active = true;
    setBroken(false);
    setZoomed(false);
    if (!rawUrl) {
      setResolvedUrl('');
      setLoadingUrl(false);
      return undefined;
    }
    setLoadingUrl(true);
    resolveKycUrl(rawUrl)
      .then((url) => {
        if (active) setResolvedUrl(url || rawUrl);
      })
      .finally(() => {
        if (active) setLoadingUrl(false);
      });
    return () => {
      active = false;
    };
  }, [rawUrl]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-[#090B10] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">{title}</p>
          {timestamp && (
            <p className="text-[10px] font-mono text-slate-400">
              Updated {new Date(timestamp).toLocaleDateString()}
            </p>
          )}
        </div>
        {resolvedUrl && !broken && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="inline-flex items-center gap-1 rounded-full glass-pill px-2.5 py-1 text-[11px] font-semibold"
              title={zoomed ? 'Reset zoom' : 'Zoom image'}
            >
              {zoomed ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
              {zoomed ? 'Fit' : 'Zoom'}
            </button>
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full glass-pill px-2.5 py-1 text-[11px] font-semibold text-[#E84393] hover:border-[#E84393]"
            >
              <ExternalLink className="w-3 h-3" /> Full
            </a>
          </div>
        )}
      </div>

      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-black/20 border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
        {loadingUrl ? (
          <p className="text-xs font-mono text-slate-400">Loading secure document...</p>
        ) : !resolvedUrl || broken ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center p-4 text-slate-400">
            <FileWarning className="w-7 h-7 opacity-60" />
            <p className="text-xs">{broken ? 'Image failed to load or access denied' : emptyLabel}</p>
          </div>
        ) : (
          <img
            src={resolvedUrl}
            alt={title}
            onClick={() => setZoomed((z) => !z)}
            onError={() => setBroken(true)}
            className={`w-full h-full object-contain cursor-pointer transition-transform duration-200 ${
              zoomed ? 'scale-150' : 'scale-100'
            }`}
          />
        )}
      </div>
    </div>
  );
}

export function KycAuditModal({ userProfile, onClose, onDecision, busy = false }) {
  const { tr } = useLanguage();
  const [rejectReason, setRejectReason] = useState(userProfile?.kyc_rejection_reason || '');

  useEffect(() => {
    setRejectReason(userProfile?.kyc_rejection_reason || '');
  }, [userProfile]);

  useEffect(() => {
    if (!userProfile) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [userProfile, onClose]);

  const isApproved = ['approved', 'verified'].includes(userProfile?.kyc_status);
  const statusTone = isApproved
    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
    : userProfile?.kyc_status === 'rejected'
      ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
      : 'bg-amber-500/15 border-amber-500/30 text-amber-400';

  const modalNode = (
    <AnimatePresence>
      {userProfile && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#12151E] shadow-2xl p-6 space-y-5"
          >
            {/* Modal Top Bar */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
              <div className="flex items-center gap-4 min-w-0">
                {userProfile.avatar_url ? (
                  <img
                    src={userProfile.avatar_url}
                    alt={userProfile.full_name || 'User Avatar'}
                    className="w-16 h-16 rounded-full object-cover shrink-0 border-2 border-[#E84393]/40"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-loop-gradient text-white font-display font-bold text-2xl flex items-center justify-center shrink-0">
                    {(userProfile.full_name || userProfile.email || 'L')[0].toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-extrabold text-xl text-slate-900 dark:text-white truncate">
                      {userProfile.full_name || 'LOOPA Member'}
                    </h2>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${statusTone}`}>
                      {userProfile.kyc_status || 'unverified'}
                    </span>
                    <span className="rounded-full bg-slate-100 dark:bg-white/10 px-2.5 py-0.5 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-300">
                      {userProfile.role || 'user'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Mail className="w-3.5 h-3.5 text-[#E84393]" /> {userProfile.email}
                    </span>
                    {userProfile.phone && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" /> {userProfile.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#F97316]" /> {userProfile.city || 'Casablanca'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close KYC Audit Modal"
                className="rounded-full p-2 glass-pill hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Side-by-Side Document Viewer */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <KycDocPanel
                title={tr('Moroccan CIN Card (Document)', 'Carte CIN Marocaine (Document)', 'البطاقة الوطنية المغربية')}
                rawUrl={userProfile.cin_doc_url}
                timestamp={userProfile.updated_at}
                emptyLabel={tr('No CIN card uploaded', 'Aucune CIN envoyée', 'لم يتم رفع صورة البطاقة')}
              />
              <KycDocPanel
                title={tr('Verification Selfie (Face Match)', 'Selfie de Vérification', 'صورة سيلفي للتحقق')}
                rawUrl={userProfile.selfie_url}
                timestamp={userProfile.updated_at}
                emptyLabel={tr('No verification selfie uploaded', 'Aucun selfie envoyé', 'لم يتم رفع صورة السيلفي')}
              />
            </div>

            {/* Optional Rejection Reason + Direct Audit Controls */}
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/10">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {tr('Rejection Reason (optional, shown to user if rejected)', 'Motif de refus (optionnel)', 'سبب الرفض (اختياري، يظهر للمستخدم)')}
                </label>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={tr('e.g., Blurry CIN corners or selfie mismatch...', 'Ex: Photo CIN floue...', 'مثال: الصورة غير واضحة أو غير مطابقة...')}
                  className="loopa-input"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  {tr(
                    'Compare public avatar above against verification selfie and CIN before approving.',
                    'Comparez l’avatar public avec le selfie et la CIN avant d’approuver.',
                    'قارن صورة الحساب أعلاه مع السيلفي والبطاقة الوطنية قبل الموافقة.'
                  )}
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!isApproved && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDecision(userProfile, true, '')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" /> {tr('Approve KYC', 'Approuver KYC', 'الموافقة وتوثيق')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDecision(userProfile, false, rejectReason.trim())}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" /> {tr('Reject / Revoke', 'Refuser / Révoquer', 'رفض / إلغاء')}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return modalNode;
  return createPortal(modalNode, document.body);
}
