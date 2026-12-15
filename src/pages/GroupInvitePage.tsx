import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { GroupInviteModal } from '../components/booking/GroupInviteModal';
import { useLanguage } from '../context/LanguageContext';

export function GroupInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { tr } = useLanguage();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <Link
        to="/dashboard?tab=active-loops"
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-300 hover:text-[#E84393]"
      >
        <ArrowLeft className="w-4 h-4 rtl-flip" />
        {tr('Back to Dashboard', 'Retour au Tableau de bord', 'العودة إلى لوحة التحكم')}
      </Link>

      <GroupInviteModal open asPage inviteToken={token || null} />
    </div>
  );
}
