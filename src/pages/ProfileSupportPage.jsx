import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModernSelect } from '../components/ui/ModernSelect';
import { MoroccanPhoneInput } from '../components/ui/MoroccanPhoneInput';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { supabase, uploadToBucket } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { getCitySelectOptions, normalizeMoroccanPhone, validateMoroccanPhone } from '../utils/loopaLogic';

export function ProfileSupportPage() {
  const { user, profile, isAdmin, refreshProfile, signOut } = useAuth();
  const { lang, tr } = useLanguage();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [emailInput, setEmailInput] = useState(profile?.email || user?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || 'Casablanca');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);

  const hydratedProfileKeyRef = useRef('');

  useEffect(() => {
    if (!profile?.id) return;
    const prevUserId = hydratedProfileKeyRef.current.split(':')[0];
    const isInitialForUser = prevUserId !== profile.id;
    const syncKey = `${profile.id}:${profile.updated_at || ''}`;
    if (hydratedProfileKeyRef.current !== syncKey) {
      hydratedProfileKeyRef.current = syncKey;
      if (isInitialForUser) {
        setFullName(profile.full_name || '');
        setEmailInput(profile.email || user?.email || '');
        setPhone(profile.phone || '');
        setCity(profile.city || 'Casablanca');
        setBio(profile.bio || '');
        setAvatarUrl(profile.avatar_url || '');
      } else if (profile.avatar_url) {
        setAvatarUrl(profile.avatar_url);
      }
    }
  }, [profile, user?.email]);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id || !supabase) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadToBucket('avatars', file, user.id);
      const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
      if (error) throw error;
      setAvatarUrl(url);
      await refreshProfile();
      addToast({ title: tr('Profile photo updated!', 'Photo de profil mise à jour !', 'تم تحديث صورة الحساب!'), type: 'success' });
    } catch (err) {
      addToast({ title: 'Avatar upload failed', description: err.message, type: 'error' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.id || !supabase) return;
    await supabase.from('profiles').update({ avatar_url: '' }).eq('id', user.id);
    setAvatarUrl('');
    await refreshProfile();
    addToast({ title: tr('Profile photo removed', 'Photo supprimée', 'تمت إزالة الصورة'), type: 'info' });
  };

  const initialPhoneNorm = profile?.phone?.trim() ? normalizeMoroccanPhone(profile.phone) : '';
  const currentPhoneNorm = phone.trim() ? normalizeMoroccanPhone(phone) : '';
  const hasProfileChanges = Boolean(
    profile?.id &&
      (fullName.trim() !== (profile.full_name || '').trim() ||
        emailInput.trim().toLowerCase() !== (profile.email || user?.email || '').trim().toLowerCase() ||
        currentPhoneNorm !== initialPhoneNorm ||
        (city || 'Casablanca') !== (profile.city || 'Casablanca') ||
        bio.trim() !== (profile.bio || '').trim())
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!supabase || !user?.id) return;
    if (!hasProfileChanges && !profile?.profile_edit_note) {
      return;
    }
    if (!fullName.trim()) {
      addToast({ title: tr('Full name is required', 'Le nom complet est requis', 'الاسم الكامل مطلوب'), type: 'error' });
      return;
    }
    if (phone.trim() && currentPhoneNorm !== initialPhoneNorm && !validateMoroccanPhone(phone)) {
      addToast({
        title: tr('Invalid Moroccan phone number', 'Numéro marocain invalide', 'رقم الهاتف المغربي غير صحيح'),
        description: tr(
          'Start with 06, 6, 07, or 7 after +212 (9 digits after 0, e.g. 0612345678).',
          'Commencez par 06, 6, 07 ou 7 après +212 (ex: 0612345678).',
          'ابدأ بـ 06 أو 6 أو 07 أو 7 بعد +212 (مثال: 0612345678).'
        ),
        type: 'error',
      });
      return;
    }
    const normalizedPhone = currentPhoneNorm;
    setSavingProfile(true);
    const trimmedEmail = emailInput.trim();
    const currentEmail = (profile?.email || user?.email || '').trim();
    let emailNotice = '';

    if (trimmedEmail && trimmedEmail.toLowerCase() !== currentEmail.toLowerCase()) {
      const { error: authEmailErr } = await supabase.auth.updateUser(
        { email: trimmedEmail },
        { emailRedirectTo: `${window.location.origin}/auth?type=email_change` }
      );
      if (authEmailErr) {
        setSavingProfile(false);
        addToast({ title: tr('Email update failed', 'Échec mise à jour e-mail', 'فشل تحديث البريد'), description: authEmailErr.message, type: 'error' });
        return;
      }
      emailNotice = tr(
        'Check both old/new inboxes to confirm your email change.',
        'Vérifiez vos boîtes e-mail pour confirmer le changement.',
        'تحقق من بريدك القديم والجديد لتأكيد تغيير البريد الإلكتروني.'
      );
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        email: trimmedEmail || currentEmail,
        phone: normalizedPhone,
        city,
        bio: bio.trim(),
        profile_edit_note: '',
      })
      .eq('id', user.id);
    setSavingProfile(false);
    if (error) {
      addToast({ title: 'Update failed', description: error.message, type: 'error' });
      return;
    }
    await refreshProfile();
    addToast({
      title: tr('Profile saved!', 'Profil enregistré !'),
      description: emailNotice || undefined,
      type: 'success',
    });
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!supabase || !user) return;
    if (!newPassword && !confirmNewPassword) {
      return;
    }
    if (newPassword.length < 6) {
      addToast({
        title: tr('Password too short', 'Mot de passe trop court', 'كلمة المرور قصيرة جداً'),
        description: tr('Password must be at least 6 characters.', 'Minimum 6 caractères requis.', 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.'),
        type: 'error',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      addToast({
        title: tr('Passwords do not match', 'Les mots de passe ne correspondent pas'),
        type: 'error',
      });
      return;
    }
    setUpdatingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPassword(false);
    if (error) {
      addToast({ title: tr('Password update failed', 'Échec modification'), description: error.message, type: 'error' });
      return;
    }
    setNewPassword('');
    setConfirmNewPassword('');
    addToast({
      title: tr('Password updated!', 'Mot de passe mis à jour !'),
      description: tr('Your new password is active immediately.', 'Votre nouveau mot de passe est actif immédiatement.'),
      type: 'success',
    });
  };

  const handleSendResetLink = async () => {
    const targetEmail = (emailInput || profile?.email || user?.email || '').trim();
    if (!supabase || !targetEmail) return;
    setSendingResetEmail(true);
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
      redirectTo: `${window.location.origin}/auth?type=recovery`,
    });
    setSendingResetEmail(false);
    if (error) {
      addToast({ title: tr('Reset email failed', 'Échec d’envoi'), description: error.message, type: 'error' });
      return;
    }
    addToast({
      title: tr('Password reset email sent', 'E-mail de réinitialisation envoyé'),
      description: targetEmail,
      type: 'success',
    });
  };

  return (
    <div className={isAdmin ? 'max-w-7xl mx-auto px-4 sm:px-6 space-y-6' : 'space-y-6'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
            {tr('Account Information', 'Informations du Compte', 'معلومات الحساب')}
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 dark:text-white mt-1">
            {tr('Edit Profile & Security', 'Modifier le Profil & Sécurité', 'تعديل الملف الشخصي والأمان')}
          </h1>
        </div>

        {user && (
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-2 rounded-full glass-pill px-4 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
          >
            <LogOut className="w-4 h-4" /> {tr('Sign Out', 'Déconnexion', 'تسجيل الخروج')}
          </button>
        )}
      </div>

      {profile?.profile_edit_note && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-amber-400">
              {tr('Admin Requested a Profile Edit', 'L’Administration a demandé une modification du profil', 'طلبت الإدارة تعديل ملفك الشخصي')}
            </p>
            <p className="mt-0.5">{profile.profile_edit_note}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Profile Details */}
        <SpotlightCard className="lg:col-span-7" innerClassName="p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display font-bold text-xl">{tr('Profile Settings', 'Paramètres du Profil')}</h2>
            {user && !isAdmin && (
              <Link
                to={`/owners/${user.id}`}
                className="text-xs font-semibold text-[#E84393] hover:underline inline-flex items-center gap-1"
              >
                {tr('View Public Profile', 'Voir Profil Public', 'عرض الملف العام')}
                <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
              </Link>
            )}
          </div>

          {/* Profile Photo Uploader */}
          <div className="flex items-center gap-4 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3.5">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={fullName || 'Profile photo'}
                className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-white/15"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-loop-gradient text-white font-display font-bold text-2xl flex items-center justify-center shrink-0">
                {(fullName || user?.email || 'L')[0].toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {tr('Profile Photo', 'Photo de Profil', 'صورة الملف الشخصي')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:opacity-95">
                  <Camera className="w-3.5 h-3.5" />
                  {uploadingAvatar
                    ? tr('Uploading...', 'Envoi...', 'جاري الرفع...')
                    : avatarUrl
                      ? tr('Change Photo', 'Changer Photo', 'تغيير الصورة')
                      : tr('Upload Photo', 'Ajouter Photo', 'رفع صورة')}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 rounded-full glass-pill px-3 py-1.5 text-[11px] font-semibold text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3 h-3" /> {tr('Remove', 'Supprimer', 'حذف')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Full Name', 'Nom Complet')}</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="loopa-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Account Email', 'E-mail du Compte')}</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@loopa.ma"
                    className="loopa-input ps-9 pe-3"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Phone (+212)', 'Téléphone (+212)')}</label>
                <MoroccanPhoneInput
                  value={phone}
                  onChange={setPhone}
                  placeholder="06 12 34 56 78"
                  ariaLabel={tr('Phone (+212)', 'Téléphone (+212)')}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('City', 'Ville', 'المدينة')}</label>
                <ModernSelect
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  icon={MapPin}
                  ariaLabel={tr('City', 'Ville', 'المدينة')}
                  searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
                  options={getCitySelectOptions(lang)}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Bio', 'Bio', 'نبذة عنك')}</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={tr(
                  'Photographer & weekend camper in Casablanca...',
                  'Photographe & campeur week-end à Casablanca...',
                  'مصور ومحب للتخييم في الدار البيضاء...'
                )}
                className="loopa-input"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile || (!hasProfileChanges && !profile?.profile_edit_note)}
              className="rounded-xl bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
            >
              {savingProfile ? tr('Saving...', 'Enregistrement...', 'جاري الحفظ...') : tr('Save Profile Changes', 'Enregistrer le Profil', 'حفظ التغييرات')}
            </button>
          </form>
        </SpotlightCard>

        {/* Right Column: Password & Verification Shortcut (or Admin Shortcut) */}
        <div className="lg:col-span-5 space-y-6">
          <SpotlightCard innerClassName="p-6 space-y-4">
            <form onSubmit={handleUpdatePassword} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base flex items-center gap-1.5 text-slate-900 dark:text-white">
                  <KeyRound className="w-4 h-4 text-[#F97316]" /> {tr('Change / Reset Password', 'Modifier / Réinitialiser le Mot de Passe')}
                </h2>
                <button
                  type="button"
                  disabled={sendingResetEmail}
                  onClick={handleSendResetLink}
                  className="text-[11px] font-semibold text-[#E84393] hover:underline disabled:opacity-50"
                >
                  {sendingResetEmail ? tr('Sending...', 'Envoi...') : tr('Send Reset Email', 'Envoyer Lien Reset')}
                </button>
              </div>
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={tr('New password (min 6)', 'Nouveau mot de passe (min 6)')}
                    className="loopa-input pe-9 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label="Toggle password"
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={tr('Confirm new password', 'Confirmer le mot de passe')}
                    className="loopa-input pe-9 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass((s) => !s)}
                    aria-label="Toggle confirm password"
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={updatingPassword || !newPassword || !confirmNewPassword}
                className="w-full rounded-xl glass-pill px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white hover:border-[#E84393] disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
              >
                {updatingPassword ? tr('Updating...', 'Mise à jour...', 'جاري التحديث...') : tr('Update Password', 'Mettre à Jour le Mot de Passe', 'تحديث كلمة المرور')}
              </button>
            </form>
          </SpotlightCard>

          {isAdmin ? (
            <SpotlightCard innerClassName="p-6 space-y-3" spotlightColor="rgba(244, 63, 94, 0.16)">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400" /> Administrator Access
                </h2>
                <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-rose-400 uppercase">
                  ADMIN
                </span>
              </div>
              <Link
                to="/admin"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-loop-gradient py-3 text-xs font-bold text-white shadow-glow hover:opacity-95"
              >
                Open Admin Dashboard (/admin) <ArrowRight className="w-4 h-4 rtl-flip" />
              </Link>
            </SpotlightCard>
          ) : (
            <SpotlightCard innerClassName="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {tr('Account Verification', 'Vérification du Compte', 'توثيق الحساب')}
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                    ['approved', 'verified'].includes(profile?.kyc_status)
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : profile?.kyc_status === 'rejected'
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                  }`}
                >
                  {profile?.kyc_status === 'verified' ? 'approved' : profile?.kyc_status || 'unverified'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'Upload your Moroccan CIN and selfie on the dedicated Verification page.',
                  'Envoyez votre CIN et selfie sur la page dédiée de vérification.',
                  'ارفع البطاقة الوطنية والسيلفي في صفحة التوثيق المخصصة.'
                )}
              </p>
              <Link
                to="/verify"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 py-2.5 text-xs font-bold text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
              >
                {tr('Go to CIN Verification', 'Aller à la Vérification CIN', 'الانتقال إلى توثيق الحساب')}
                <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
              </Link>
            </SpotlightCard>
          )}
        </div>
      </div>
    </div>
  );
}
