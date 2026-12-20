import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModernSelect } from '../components/ui/ModernSelect';
import { MoroccanPhoneInput } from '../components/ui/MoroccanPhoneInput';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { supabase, uploadToBucket } from '../lib/supabase';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { SubscriptionReferenceCard } from '../components/ui/SubscriptionStatusStrip';
import { UserAvatar } from '../components/ui/UserAvatar';
import { getCitySelectOptions, normalizeMoroccanPhone, validateMoroccanPhone } from '../utils/loopaLogic';

export function ProfileSupportPage() {
  const { user, profile, isAdmin, refreshProfile, setSelfDeleting, signOut } = useAuth();
  const { lang, tr } = useLanguage();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [emailInput, setEmailInput] = useState(profile?.email || user?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || 'Casablanca');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pendingNewEmail, setPendingNewEmail] = useState(user?.new_email || '');

  useEffect(() => {
    setPendingNewEmail(user?.new_email || '');
  }, [user?.new_email]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [checkingDeleteEligibility, setCheckingDeleteEligibility] = useState(false);
  const [deleteEligibility, setDeleteEligibility] = useState(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteKeyword, setDeleteKeyword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (resetCooldown <= 0) return undefined;
    const tmr = window.setTimeout(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(tmr);
  }, [resetCooldown]);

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
      } else {
        setAvatarUrl(profile.avatar_url || '');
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
    const { error } = await supabase.from('profiles').update({ avatar_url: '' }).eq('id', user.id);
    if (error) {
      addToast({ title: tr('Failed to remove photo', 'Échec de suppression', 'تعذر حذف الصورة'), description: error.message, type: 'error' });
      return;
    }
    setAvatarUrl('');
    await refreshProfile();
    addToast({ title: tr('Profile photo removed', 'Photo supprimée', 'تمت إزالة الصورة'), type: 'info' });
  };

  const confirmedEmail = (user?.email || profile?.email || '').trim();
  const initialPhoneNorm = profile?.phone?.trim() ? normalizeMoroccanPhone(profile.phone) : '';
  const currentPhoneNorm = phone.trim() ? normalizeMoroccanPhone(phone) : '';
  const hasProfileChanges = Boolean(
    profile?.id &&
      (fullName.trim() !== (profile.full_name || '').trim() ||
        emailInput.trim().toLowerCase() !== confirmedEmail.toLowerCase() ||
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
    if (initialPhoneNorm && !phone.trim()) {
      addToast({
        title: tr('Phone number cannot be removed', 'Le numéro ne peut pas être supprimé', 'لا يمكن حذف رقم الهاتف'),
        description: tr(
          'Enter a valid Moroccan mobile number (06 or 07) to update it.',
          'Saisissez un numéro marocain valide (06 ou 07) pour le modifier.',
          'أدخل رقم هاتف مغربي صحيح (06 أو 07) لتحديثه.'
        ),
        type: 'error',
      });
      return;
    }
    if (phone.trim() && !validateMoroccanPhone(phone)) {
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
    const currentEmail = confirmedEmail;
    let emailNotice = '';

    if (trimmedEmail && trimmedEmail.toLowerCase() !== currentEmail.toLowerCase()) {
      const { data: emailUpdateData, error: authEmailErr } = await supabase.auth.updateUser(
        { email: trimmedEmail },
        { emailRedirectTo: `${window.location.origin}/auth?type=email_change` }
      );
      if (authEmailErr) {
        setSavingProfile(false);
        addToast({ title: tr('Email update failed', 'Échec mise à jour e-mail', 'فشل تحديث البريد'), description: authEmailErr.message, type: 'error' });
        return;
      }
      setPendingNewEmail(emailUpdateData?.user?.new_email || trimmedEmail);
      // Keep the input showing the confirmed email until both confirmation links are clicked
      setEmailInput(currentEmail);
      emailNotice = tr(
        `Confirmation links sent to both ${currentEmail} and ${trimmedEmail}. Your email stays ${currentEmail} until confirmed.`,
        `Liens envoyés à ${currentEmail} et ${trimmedEmail}. Votre e-mail reste ${currentEmail} jusqu’à confirmation.`,
        `تم إرسال روابط التأكيد إلى ${currentEmail} و${trimmedEmail}. سيبقى بريدك الحالي فعالاً حتى التأكيد.`
      );
    }

    // Never overwrite profiles.email before Supabase confirms the email change
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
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
      title: emailNotice
        ? tr('Profile saved — confirm email change', 'Profil enregistré — confirmez l’e-mail', 'تم الحفظ — أكد تغيير البريد')
        : tr('Profile saved!', 'Profil enregistré !', 'تم حفظ الملف الشخصي!'),
      description: emailNotice || undefined,
      type: 'success',
      duration: emailNotice ? 8000 : 4000,
    });
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!supabase || !user) return;
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      addToast({
        title: tr('All password fields are required', 'Tous les champs sont requis', 'جميع حقول كلمة المرور مطلوبة'),
        type: 'error',
      });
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
        title: tr('Passwords do not match', 'Les mots de passe ne correspondent pas', 'كلمتا المرور غير متطابقتين'),
        type: 'error',
      });
      return;
    }

    const authEmail = (user.email || profile?.email || '').trim();
    if (!authEmail) {
      addToast({
        title: tr('Account email not found', 'Adresse e-mail introuvable', 'تعذر العثور على البريد الإلكتروني'),
        type: 'error',
      });
      return;
    }

    setUpdatingPassword(true);
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: currentPassword,
    });
    if (verifyErr) {
      setUpdatingPassword(false);
      addToast({
        title: tr('Current password is incorrect', 'Le mot de passe actuel est incorrect', 'كلمة المرور الحالية غير صحيحة'),
        type: 'error',
      });
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setUpdatingPassword(false);
    if (error) {
      addToast({
        title: tr('Password update failed', 'Échec modification', 'فشل تحديث كلمة المرور'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    addToast({
      title: tr('Password updated!', 'Mot de passe mis à jour !', 'تم تحديث كلمة المرور!'),
      description: tr('Your new password is active immediately.', 'Votre nouveau mot de passe est actif immédiatement.', 'كلمة المرور الجديدة مفعلة الآن فوراً.'),
      type: 'success',
    });
  };

  const handleSendResetLink = async () => {
    const targetEmail = (user?.email || emailInput || profile?.email || '').trim();
    if (!supabase || !targetEmail || sendingResetEmail || resetCooldown > 0) return;
    setSendingResetEmail(true);
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
      redirectTo: `${window.location.origin}/auth?type=recovery`,
    });
    setSendingResetEmail(false);
    if (error) {
      addToast({
        title: tr('Reset email failed', 'Échec d’envoi', 'فشل إرسال رابط الاستعادة'),
        description: error.message,
        type: 'error',
      });
      return;
    }
    setResetCooldown(30);
    addToast({
      title: tr('Password reset email sent', 'E-mail de réinitialisation envoyé', 'تم إرسال رابط إعادة التعيين'),
      description: targetEmail,
      type: 'success',
    });
  };

  const evaluateDeletionSafeguards = useCallback(async () => {
    if (!supabase || !user?.id) return null;
    setCheckingDeleteEligibility(true);
    setDeleteError('');
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('check_account_deletion_eligibility');
      if (!rpcErr && rpcData?.ok) {
        const normalized = {
          eligible: Boolean(rpcData.eligible),
          activeBookings: Number(rpcData.active_bookings || 0),
          heldEscrowMad: Number(rpcData.held_escrow_mad || 0),
          heldEscrowCount: Number(rpcData.held_escrow_count || 0),
          openDisputes: Number(rpcData.open_disputes || 0) + Number(rpcData.open_reports || 0),
          walletBalanceMad: Number(rpcData.wallet_balance_mad ?? profile?.wallet_balance_mad ?? 0),
        };
        setDeleteEligibility(normalized);
        return normalized;
      }

      // Client-side fallback if check_account_deletion_eligibility RPC is not yet deployed
      const [bookingsRes, heldTxRes, disputesRes, reportsRes] = await Promise.all([
        supabase
          .from('bookings')
          .select('id, status, deposit_mad')
          .or(`renter_id.eq.${user.id},owner_id.eq.${user.id}`)
          .not('status', 'in', '(completed,cancelled)'),
        supabase
          .from('transactions')
          .select('id')
          .eq('user_id', user.id)
          .eq('status', 'held'),
        supabase
          .from('disputes')
          .select('id, status')
          .in('status', ['open', 'under_review']),
        supabase
          .from('reports')
          .select('id, status')
          .eq('reporter_id', user.id)
          .in('status', ['open', 'reviewing']),
      ]);

      const activeRows = bookingsRes.data || [];
      const activeBookings = activeRows.length;
      const heldBookingEscrowRows = activeRows.filter((b) => Number(b.deposit_mad || 0) > 0);
      const heldEscrowMad = heldBookingEscrowRows.reduce((sum, b) => sum + Number(b.deposit_mad || 0), 0);
      const heldEscrowCount = Math.max(heldBookingEscrowRows.length, (heldTxRes.data || []).length);
      const openDisputes = (disputesRes.data || []).length + (reportsRes.data || []).length;
      const walletBalanceMad = Number(profile?.wallet_balance_mad || 0);
      const eligible =
        activeBookings === 0 &&
        heldEscrowMad <= 0 &&
        heldEscrowCount === 0 &&
        openDisputes === 0 &&
        walletBalanceMad <= 0;

      const fallbackResult = {
        eligible,
        activeBookings,
        heldEscrowMad,
        heldEscrowCount,
        openDisputes,
        walletBalanceMad,
      };
      setDeleteEligibility(fallbackResult);
      return fallbackResult;
    } catch {
      const fallbackErr = {
        eligible: false,
        activeBookings: 0,
        heldEscrowMad: 0,
        heldEscrowCount: 0,
        openDisputes: 0,
        walletBalanceMad: Number(profile?.wallet_balance_mad || 0),
        loadFailed: true,
      };
      setDeleteEligibility(fallbackErr);
      return fallbackErr;
    } finally {
      setCheckingDeleteEligibility(false);
    }
  }, [profile?.wallet_balance_mad, user?.id]);

  const openDeleteModal = () => {
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteKeyword('');
    setDeleteError('');
    setDeleteEligibility(null);
    setDeleteModalOpen(true);
    evaluateDeletionSafeguards();
  };

  const closeDeleteModal = () => {
    if (deletingAccount) return;
    setDeleteModalOpen(false);
    setDeletePassword('');
    setDeleteKeyword('');
    setDeleteError('');
  };

  useEffect(() => {
    if (!deleteModalOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !deletingAccount) {
        setDeleteModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [deleteModalOpen, deletingAccount]);

  const handleConfirmDeleteAccount = async (e) => {
    e.preventDefault();
    if (!supabase || !user?.id || deletingAccount) return;
    if (!deleteEligibility?.eligible) return;
    if (!deletePassword || deleteKeyword.trim() !== 'DELETE') return;

    const authEmail = (user.email || profile?.email || '').trim();
    if (!authEmail) {
      setDeleteError(
        tr('Account email not found.', 'Adresse e-mail introuvable.', 'تعذر العثور على البريد الإلكتروني.')
      );
      return;
    }

    setDeletingAccount(true);
    setDeleteError('');

    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: deletePassword,
    });
    if (verifyErr) {
      setDeletingAccount(false);
      setDeleteError(
        tr('Incorrect password.', 'Mot de passe incorrect.', 'كلمة المرور غير صحيحة.')
      );
      return;
    }

    setSelfDeleting?.(true);
    const { data: delData, error: delErr } = await supabase.rpc('delete_own_account');

    if (delErr || delData?.ok === false) {
      setSelfDeleting?.(false);
      setDeletingAccount(false);
      if (delData && delData.ok === false && (
        delData.active_bookings > 0 ||
        delData.held_escrow_mad > 0 ||
        delData.open_disputes > 0 ||
        delData.open_reports > 0 ||
        delData.wallet_balance_mad > 0
      )) {
        setDeleteEligibility({
          eligible: false,
          activeBookings: Number(delData.active_bookings || 0),
          heldEscrowMad: Number(delData.held_escrow_mad || 0),
          heldEscrowCount: Number(delData.held_escrow_count || 0),
          openDisputes: Number(delData.open_disputes || 0) + Number(delData.open_reports || 0),
          walletBalanceMad: Number(delData.wallet_balance_mad || 0),
        });
      }
      setDeleteError(
        delData?.error ||
          delErr?.message ||
          tr(
            'Could not delete account right now.',
            'Impossible de supprimer le compte pour le moment.',
            'تعذر حذف الحساب حالياً.'
          )
      );
      return;
    }

    try {
      await supabase.auth.signOut();
    } catch {
      // Session already invalidated after auth.users deletion
    }
    await signOut();
    setSelfDeleting?.(false);
    setDeletingAccount(false);
    setDeleteModalOpen(false);
    addToast({
      title: tr('Account permanently deleted', 'Compte supprimé définitivement', 'تم حذف الحساب نهائياً'),
      description: tr(
        'Your LOOPA profile, listings, and data have been removed.',
        'Votre profil LOOPA, vos annonces et vos données ont été supprimés.',
        'تمت إزالة ملفك الشخصي وإعلاناتك وبياناتك من LOOPA.'
      ),
      type: 'info',
    });
    navigate('/', { replace: true });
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
            <UserAvatar
              src={avatarUrl}
              name={fullName || user?.email || 'L'}
              alt={fullName || 'Profile photo'}
              sizeClass="w-16 h-16"
              roundedClass="rounded-2xl"
              textClass="font-bold text-2xl"
            />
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
                {pendingNewEmail && pendingNewEmail.toLowerCase() !== confirmedEmail.toLowerCase() && (
                  <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-amber-700 dark:text-amber-200">
                    {tr(
                      `Pending change to ${pendingNewEmail} — confirm links in both your current and new email inboxes.`,
                      `Changement en attente vers ${pendingNewEmail} — confirmez les liens dans vos deux boîtes e-mail.`,
                      `تغيير معلق إلى ${pendingNewEmail} — أكد الروابط المرسلة إلى بريدك الحالي والجديد معاً.`
                    )}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Phone (+212)', 'Téléphone (+212)')}</label>
                <MoroccanPhoneInput
                  required={Boolean(initialPhoneNorm)}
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
              <h2 className="font-display font-bold text-base flex items-center gap-1.5 text-slate-900 dark:text-white">
                <KeyRound className="w-4 h-4 text-[#F97316]" />{' '}
                {tr('Change / Reset Password', 'Modifier / Réinitialiser le Mot de Passe', 'تغيير / استعادة كلمة المرور')}
              </h2>
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={tr('Current password', 'Mot de passe actuel', 'كلمة المرور الحالية')}
                    className="loopa-input pe-9 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass((s) => !s)}
                    aria-label="Toggle current password"
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={tr('New password (min 6)', 'Nouveau mot de passe (min 6)', 'كلمة المرور الجديدة (6 أحرف على الأقل)')}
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
                    placeholder={tr('Confirm password', 'Confirmer le mot de passe', 'تأكيد كلمة المرور')}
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
                disabled={updatingPassword || !currentPassword || !newPassword || !confirmNewPassword}
                className="w-full rounded-xl glass-pill px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white hover:border-[#E84393] disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
              >
                {updatingPassword ? tr('Updating...', 'Mise à jour...', 'جاري التحديث...') : tr('Update Password', 'Mettre à Jour le Mot de Passe', 'تحديث كلمة المرور')}
              </button>
              <div className="pt-1 text-center">
                <button
                  type="button"
                  disabled={sendingResetEmail || resetCooldown > 0}
                  onClick={handleSendResetLink}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#E84393] dark:hover:text-[#E84393] hover:underline disabled:opacity-50 disabled:no-underline transition-colors"
                >
                  {sendingResetEmail
                    ? tr('Sending reset link...', 'Envoi du lien...', 'جاري إرسال الرابط...')
                    : resetCooldown > 0
                      ? tr(
                          `Reset link sent (${resetCooldown}s)`,
                          `Lien envoyé (${resetCooldown}s)`,
                          `تم إرسال الرابط (${resetCooldown}ث)`
                        )
                      : tr(
                          'Forgot current password? Send a reset link via email',
                          'Mot de passe actuel oublié ? Envoyer un lien de réinitialisation',
                          'نسيت كلمة المرور الحالية؟ إرسال رابط إعادة التعيين عبر البريد'
                        )}
                </button>
              </div>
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
            <>
              <SubscriptionReferenceCard variant="panel" />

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

              <SpotlightCard
                className="border border-red-500/25"
                innerClassName="p-6 space-y-3"
                spotlightColor="rgba(239, 68, 68, 0.14)"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base flex items-center gap-2 text-red-500 dark:text-red-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {tr('Danger Zone', 'Zone de Danger', 'منطقة الخطر')}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {tr(
                    'Deleting your account permanently removes your profile data, item listings, and remaining LOOPA Points. This action cannot be undone.',
                    'La suppression de votre compte efface définitivement votre profil, vos annonces et vos Points LOOPA. Cette action est irréversible.',
                    'حذف حسابك يزيل بيانات ملفك الشخصي وإعلاناتك ونقاط LOOPA المتبقية بشكل دائم. لا يمكن التراجع عن هذا الإجراء.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={openDeleteModal}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 px-4 text-xs font-bold text-red-500 dark:text-red-400 hover:bg-red-500/20 hover:border-red-500/60 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  {tr('Delete Account', 'Supprimer mon compte', 'حذف الحساب')}
                </button>
              </SpotlightCard>
            </>
          )}
        </div>
      </div>

      {deleteModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={closeDeleteModal}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-modal-title"
              className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-red-500/30 bg-white dark:bg-[#11141F] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-500 dark:text-red-400 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div>
                  <h3
                    id="delete-account-modal-title"
                    className="font-display font-bold text-base text-slate-900 dark:text-white"
                  >
                    {tr('Delete Your LOOPA Account', 'Supprimer votre compte LOOPA', 'حذف حساب LOOPA الخاص بك')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr('Permanent & irreversible action', 'Action définitive et irréversible', 'إجراء دائم ولا يمكن التراجع عنه')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={deletingAccount}
                aria-label={tr('Close', 'Fermer', 'إغلاق')}
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkingDeleteEligibility ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-6 flex flex-col items-center justify-center gap-2.5 text-center">
                <Loader2 className="w-5 h-5 text-[#E84393] animate-spin" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr(
                    'Checking active rentals, escrow deposits, and wallet balance...',
                    'Vérification des locations actives, cautions séquestres et solde...',
                    'جاري التحقق من الحجوزات النشطة والضمان ورصيد المحفظة...'
                  )}
                </p>
              </div>
            ) : deleteEligibility && !deleteEligibility.eligible ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {tr(
                      'Resolve the following before deleting your account:',
                      'Veuillez régler les éléments suivants avant de supprimer votre compte :',
                      'يرجى تسوية النقاط التالية قبل حذف حسابك:'
                    )}
                  </p>
                  {deleteEligibility.loadFailed ? (
                    <p className="text-xs text-slate-700 dark:text-slate-200">
                      {tr(
                        'Unable to verify account eligibility right now. Please try again.',
                        'Impossible de vérifier l’éligibilité du compte pour le moment. Réessayez.',
                        'تعذر التحقق من أهلية حذف الحساب حالياً. يرجى المحاولة مرة أخرى.'
                      )}
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {deleteEligibility.activeBookings > 0 && (
                        <li className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>
                            {tr(
                              `Active or pending bookings (${deleteEligibility.activeBookings}) — complete or cancel all active rentals.`,
                              `Locations actives ou en attente (${deleteEligibility.activeBookings}) — terminez ou annulez vos locations en cours.`,
                              `حجوزات نشطة أو قيد الانتظار (${deleteEligibility.activeBookings}) — أكمل أو ألغِ جميع عمليات الكراء النشطة.`
                            )}
                          </span>
                        </li>
                      )}
                      {(deleteEligibility.heldEscrowMad > 0 || deleteEligibility.heldEscrowCount > 0) && (
                        <li className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>
                            {tr(
                              `Held escrow deposits (${deleteEligibility.heldEscrowMad} MAD) — complete OTP handover/return or wait for escrow release.`,
                              `Cautions séquestres bloquées (${deleteEligibility.heldEscrowMad} MAD) — finalisez la validation OTP ou attendez la libération du séquestre.`,
                              `ودائع ضمان محجوزة (${deleteEligibility.heldEscrowMad} درهم) — أكمل تأكيد رمز OTP أو انتظر فك الضمان.`
                            )}
                          </span>
                        </li>
                      )}
                      {deleteEligibility.openDisputes > 0 && (
                        <li className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>
                            {tr(
                              `Open disputes or reports (${deleteEligibility.openDisputes}) — resolve open moderation cases with support first.`,
                              `Litiges ou signalements ouverts (${deleteEligibility.openDisputes}) — résolvez vos dossiers ouverts avec le support.`,
                              `نزاعات أو بلاغات مفتوحة (${deleteEligibility.openDisputes}) — يجب إغلاق جميع النزاعات والبلاغات المفتوحة أولاً.`
                            )}
                          </span>
                        </li>
                      )}
                      {deleteEligibility.walletBalanceMad > 0 && (
                        <li className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>
                            {tr(
                              `Remaining wallet balance (${deleteEligibility.walletBalanceMad} MAD) — withdraw your remaining MAD balance before closing your account.`,
                              `Solde portefeuille restant (${deleteEligibility.walletBalanceMad} MAD) — retirez votre solde restant avant de supprimer votre compte.`,
                              `رصيد المحفظة المتبقي (${deleteEligibility.walletBalanceMad} درهم) — اسحب رصيدك المتبقي بالدرهم قبل حذف الحساب.`
                            )}
                          </span>
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(deleteEligibility.activeBookings > 0 || deleteEligibility.heldEscrowCount > 0 || deleteEligibility.openDisputes > 0) && (
                    <Link
                      to="/dashboard?tab=active-loops"
                      onClick={closeDeleteModal}
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill px-3 py-2 text-xs font-bold text-slate-900 dark:text-white hover:border-[#E84393]"
                    >
                      {tr('Open Active Loops', 'Voir Mes Locations', 'عرض الحجوزات النشطة')}
                    </Link>
                  )}
                  {deleteEligibility.walletBalanceMad > 0 && (
                    <Link
                      to="/dashboard?tab=wallet"
                      onClick={closeDeleteModal}
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl glass-pill px-3 py-2 text-xs font-bold text-emerald-500 dark:text-emerald-400 hover:border-emerald-400"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      {tr('Withdraw Balance', 'Retirer le Solde', 'سحب الرصيد')}
                    </Link>
                  )}
                </div>

                <button
                  type="button"
                  onClick={closeDeleteModal}
                  className="w-full rounded-xl glass-pill py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-white/25"
                >
                  {tr('Close', 'Fermer', 'إغلاق')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
                <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-200 leading-relaxed">
                  {tr(
                    'All your personal data, saved favorites, listings, and LOOPA Points will be permanently erased.',
                    'Toutes vos données personnelles, favoris, annonces et Points LOOPA seront définitivement supprimés.',
                    'سيتم مسح جميع بياناتك الشخصية والمفضلة والإعلانات ونقاط LOOPA بشكل دائم.'
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    {tr('Current password', 'Mot de passe actuel', 'كلمة المرور الحالية')}
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showDeletePassword ? 'text' : 'password'}
                      dir="ltr"
                      value={deletePassword}
                      onChange={(e) => {
                        setDeletePassword(e.target.value);
                        if (deleteError) setDeleteError('');
                      }}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="loopa-input ps-9 pe-10 text-xs text-start"
                    />
                    <button
                      type="button"
                      onClick={() => setShowDeletePassword((v) => !v)}
                      aria-label={tr('Toggle current password', 'Afficher le mot de passe', 'إظهار كلمة المرور')}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      {showDeletePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    <span>
                      {tr('Type', 'Tapez', 'اكتب')}{' '}
                    </span>
                    <span
                      dir="ltr"
                      className="inline-block rounded-md border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-red-500 dark:text-red-300"
                    >
                      DELETE
                    </span>
                    <span>
                      {' '}{tr('to confirm', 'pour confirmer', 'للتأكيد')}
                    </span>
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={deleteKeyword}
                    onChange={(e) => {
                      setDeleteKeyword(e.target.value);
                      if (deleteError) setDeleteError('');
                    }}
                    placeholder="DELETE"
                    autoComplete="off"
                    spellCheck={false}
                    className="loopa-input font-mono text-xs tracking-wider text-start"
                  />
                </div>

                {deleteError && (
                  <p className="rounded-xl border border-red-500/35 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
                    {deleteError}
                  </p>
                )}

                <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    disabled={deletingAccount}
                    className="sm:flex-1 rounded-xl glass-pill py-2.5 px-4 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-white/25 disabled:opacity-45"
                  >
                    {tr('Cancel', 'Annuler', 'إلغاء')}
                  </button>
                  <button
                    type="submit"
                    disabled={deletingAccount || !deletePassword || deleteKeyword.trim() !== 'DELETE'}
                    className="sm:flex-[1.3] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 py-2.5 px-4 text-xs font-bold text-white shadow-lg shadow-red-600/20 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                  >
                    {deletingAccount ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {deletingAccount
                        ? tr('Deleting Account...', 'Suppression...', 'جاري الحذف...')
                        : tr('Permanently Delete Account', 'Supprimer définitivement', 'حذف الحساب نهائياً')}
                    </span>
                  </button>
                </div>
              </form>
            )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
