import React, { useMemo, useState } from 'react';
import { AlertCircle, MailPlus, ShieldAlert, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';

const EMAIL_RE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i;
const MAX_INVITEES = 5; // 1 Organizer + up to 5 invitees = 6 max members

export interface SplitRow {
  label: string;
  email: string;
  isOrganizer: boolean;
  rentalShare: number;
  escrowShare: number;
  totalShare: number;
  statusLabel: string;
}

export interface GroupRentalPanelProps {
  isGroupRental: boolean;
  onToggleGroupRental: (enabled: boolean) => void;
  invitedEmails: string[];
  onChangeInvitedEmails: (emails: string[]) => void;
  organizerEmail?: string;
  organizerName?: string;
  rentalPoolMad: number;
  escrowDepositMad: number;
  isOrganizerKycVerified?: boolean;
}

export function computeExactGroupSplit(
  invitedEmails: string[],
  organizerLabel: string,
  organizerEmail: string,
  rentalPoolMad: number,
  escrowDepositMad: number,
  tr: (en: string, fr?: string, ar?: string) => string
): SplitRow[] {
  const safeRentalPool = Number.isFinite(Number(rentalPoolMad)) ? Math.max(0, Number(rentalPoolMad)) : 0;
  const safeEscrow = Number.isFinite(Number(escrowDepositMad)) ? Math.max(0, Number(escrowDepositMad)) : 0;
  const memberCount = Math.max(1, 1 + invitedEmails.length);
  const baseRental = Math.floor((safeRentalPool / memberCount) * 100) / 100;
  const baseEscrow = Math.floor((safeEscrow / memberCount) * 100) / 100;
  const memberTotal = Math.round((baseRental + baseEscrow) * 100) / 100;

  const totalPool = Math.round((safeRentalPool + safeEscrow) * 100) / 100;
  const orgRental = Math.round((safeRentalPool - baseRental * (memberCount - 1)) * 100) / 100;
  const orgEscrow = Math.round((safeEscrow - baseEscrow * (memberCount - 1)) * 100) / 100;
  const orgTotal = Math.round((totalPool - memberTotal * (memberCount - 1)) * 100) / 100;

  return [
    {
      label: organizerLabel || tr('You', 'Vous', 'أنت'),
      email: organizerEmail,
      isOrganizer: true,
      rentalShare: orgRental,
      escrowShare: orgEscrow,
      totalShare: orgTotal,
      statusLabel: tr('Organizer — Ready to Pay', 'Organisateur — Prêt à payer', 'المنظم — جاهز للدفع'),
    },
    ...invitedEmails.map((email) => ({
      label: email,
      email,
      isOrganizer: false,
      rentalShare: baseRental,
      escrowShare: baseEscrow,
      totalShare: memberTotal,
      statusLabel: tr('Pending Invite', 'Invitation en attente', 'دعوة معلقة'),
    })),
  ];
}

export const GroupRentalPanel: React.FC<GroupRentalPanelProps> = ({
  isGroupRental,
  onToggleGroupRental,
  invitedEmails,
  onChangeInvitedEmails,
  organizerEmail = '',
  organizerName = '',
  rentalPoolMad,
  escrowDepositMad,
  isOrganizerKycVerified = true,
}) => {
  const { tr } = useLanguage();
  const currencyUnit = tr('MAD', 'MAD', 'درهم');

  const [draftEmail, setDraftEmail] = useState('');
  const [chipError, setChipError] = useState('');

  const addEmailsFromInput = (raw: string) => {
    const candidates = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (candidates.length === 0) return;

    const next = [...invitedEmails];
    let errorMsg = '';

    for (const email of candidates) {
      if (!EMAIL_RE.test(email)) {
        errorMsg = tr(`Invalid email format: ${email}`, `Format d'e-mail invalide : ${email}`, `بريد إلكتروني غير صالح: ${email}`);
        continue;
      }
      if (organizerEmail && email === organizerEmail.trim().toLowerCase()) {
        errorMsg = tr('You cannot invite your own email address.', 'Vous ne pouvez pas inviter votre propre e-mail.', 'لا يمكنك دعوة بريدك الإلكتروني الخاص.');
        continue;
      }
      if (next.includes(email)) {
        errorMsg = tr(`Already added: ${email}`, `Déjà ajouté : ${email}`, `تمت إضافته مسبقاً: ${email}`);
        continue;
      }
      if (next.length >= MAX_INVITEES) {
        errorMsg = tr('Maximum 6 total participants (you + 5 friends).', 'Maximum 6 participants au total (vous + 5 amis).', 'الحد الأقصى 6 مشاركين (أنت + 5 أصدقاء).');
        break;
      }
      next.push(email);
    }

    setChipError(errorMsg);
    if (next.length !== invitedEmails.length) {
      onChangeInvitedEmails(next);
      setDraftEmail('');
    }
  };

  const removeEmail = (target: string) => {
    setChipError('');
    onChangeInvitedEmails(invitedEmails.filter((e) => e !== target));
  };

  const splitRows = useMemo(
    () =>
      computeExactGroupSplit(
        invitedEmails,
        organizerName || tr('You', 'Vous', 'أنت'),
        organizerEmail,
        rentalPoolMad,
        escrowDepositMad,
        tr
      ),
    [invitedEmails, organizerName, organizerEmail, rentalPoolMad, escrowDepositMad, tr]
  );

  const highValueNeedsKyc = escrowDepositMad >= 1000 && !isOrganizerKycVerified;

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-3.5 space-y-3 transition-all">
      {/* Toggle Header */}
      <label className="flex items-center justify-between cursor-pointer text-xs">
        <span className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <Users className="w-4 h-4 text-sky-400" />
          {tr('LOOPA Group Rental (Split Cost)', 'Location de Groupe (Partager le coût)', 'كراء جماعي (تقسيم التكلفة)')}
        </span>
        <input
          type="checkbox"
          checked={isGroupRental}
          onChange={(e) => onToggleGroupRental(e.target.checked)}
          className="accent-[#E84393]"
        />
      </label>

      {isGroupRental && (
        <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs">
          {/* Email Chip / Tag Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-sky-400">
                {tr(
                  'Invite friends by email (max 5 friends)',
                  'Inviter des amis par e-mail (max 5)',
                  'ادعُ الأصدقاء عبر البريد (الحد الأقصى 5)'
                )}
              </label>
              <span className="font-mono text-[10px] text-slate-400">
                {1 + invitedEmails.length} / 6
              </span>
            </div>

            <div className="rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/10 p-2 space-y-2 focus-within:border-sky-400/70">
              {invitedEmails.length > 0 && (
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {invitedEmails.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-[11px] font-mono text-sky-300"
                    >
                      {email}
                      <button
                        type="button"
                        onClick={() => removeEmail(email)}
                        aria-label={`Remove ${email}`}
                        className="hover:text-rose-400 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="email"
                  value={draftEmail}
                  dir="ltr"
                  onChange={(e) => {
                    setDraftEmail(e.target.value);
                    if (chipError) setChipError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
                      if (draftEmail.trim()) {
                        e.preventDefault();
                        addEmailsFromInput(draftEmail);
                      }
                    }
                  }}
                  placeholder="amina@ensa.ma (press Enter)"
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none px-1 py-1"
                />
                <button
                  type="button"
                  onClick={() => addEmailsFromInput(draftEmail)}
                  disabled={!draftEmail.trim() || invitedEmails.length >= MAX_INVITEES}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 border border-sky-500/30 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <MailPlus className="w-3 h-3" />
                  {tr('Add', 'Ajouter', 'إضافة')}
                </button>
              </div>
            </div>

            {chipError && (
              <p className="text-[11px] text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{chipError}</span>
              </p>
            )}
          </div>

          {/* Live Split Breakdown (NO premature Paid labels) */}
          <div className="rounded-xl bg-white/80 dark:bg-[#090B10]/90 border border-slate-200 dark:border-white/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-1 border-b border-slate-200/70 dark:border-white/10">
              <span>{tr('Live Split Breakdown', 'Répartition en Direct', 'تفاصيل التقسيم المباشر')}</span>
              <span>{1 + invitedEmails.length} {tr('participants', 'participants', 'مشاركين')}</span>
            </div>

            <div className="space-y-2">
              {splitRows.map((row) => (
                <div
                  key={row.email || row.label}
                  className="rounded-xl bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5 px-2.5 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{row.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold shrink-0 ${
                        row.isOrganizer
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      {tr('Rental', 'Location', 'الكراء')}: {row.rentalShare.toFixed(2)} +{' '}
                      {tr('Escrow', 'Caution', 'الضمان')}: {row.escrowShare.toFixed(2)}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white text-[11px]">
                      {row.totalShare.toFixed(2)} {currencyUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed pt-1">
              {tr(
                'Creating this group booking holds the calendar for 24h (or until 2h before pickup). You pay only your Organizer share now; friends pay their share via secure invite links.',
                'La création bloque le calendrier 24h (ou jusqu’à 2h avant remise). Vous payez uniquement votre part maintenant ; vos amis paient via leurs liens sécurisés.',
                'إنشاء الحجز الجماعي يحجز التاريخ لمدة 24 ساعة. تدفع حصتك فقط الآن، ويدفع أصدقاؤك حصصهم عبر روابط الدعوة الآمنة.'
              )}
            </p>
          </div>

          {highValueNeedsKyc && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {tr(
                    'High-value item (Escrow ≥ 1,000 MAD): CIN verification is required for the Organizer.',
                    'Article de haute valeur (Caution ≥ 1 000 MAD) : vérification CIN requise pour l’organisateur.',
                    'معدات عالية القيمة (الضمان ≥ 1000 درهم): يتطلب توثيق البطاقة الوطنية للمنظم.'
                  )}
                </p>
                <Link to="/verify" className="underline font-bold text-amber-200">
                  {tr('Verify CIN now →', 'Vérifier CIN →', 'وثّق حسابك الآن ←')}
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
