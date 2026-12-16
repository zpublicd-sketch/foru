import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Users } from 'lucide-react';
import { useNotifications } from '../../hooks/useNotifications';
import { useLanguage } from '../../context/LanguageContext';
import { GroupInviteModal } from './GroupInviteModal';
import { UserAvatar } from '../ui/UserAvatar';
import { formatNotificationDisplay, formatShortRelativeTime } from '../../utils/notificationHelpers';

export interface NotificationBellProps {
  userId?: string | null;
  isAdmin?: boolean;
  adminAlertCount?: number;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  userId,
  isAdmin = false,
  adminAlertCount = 0,
}) => {
  const { lang, tr } = useLanguage();
  const navigate = useNavigate();
  const { notifications, unreadCount, markAllRead, markOneRead } = useNotifications(userId, 'navbar');

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [modalInviteToken, setModalInviteToken] = useState<string | null>(null);
  const [modalGroupId, setModalGroupId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const badgeCount = isAdmin ? adminAlertCount : unreadCount;

  useEffect(() => {
    const onExternalNavigate = (e: Event) => {
      const target = (e as CustomEvent<string>).detail;
      if (target) {
        navigate(target);
      }
    };
    window.addEventListener('loopa:navigate', onExternalNavigate);
    return () => window.removeEventListener('loopa:navigate', onExternalNavigate);
  }, [navigate]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [dropdownOpen]);

  const handleNotificationClick = (n: any) => {
    if (!n.is_read) markOneRead(n.id);
    setDropdownOpen(false);

    const payload = n.payload || {};
    if (n.type === 'group_rental_invite' && payload.invite_token) {
      setModalInviteToken(String(payload.invite_token));
      setModalGroupId(null);
      return;
    }
    if (
      ['group_rental_declined', 'group_rental_update', 'group_rental_confirmed'].includes(n.type) &&
      payload.group_rental_id
    ) {
      setModalGroupId(String(payload.group_rental_id));
      setModalInviteToken(null);
      return;
    }

    const formatted = formatNotificationDisplay(n, tr, { isAdmin });
    navigate(formatted.targetUrl);
    if (isAdmin && formatted.isChat && (formatted.senderId || formatted.conversationId)) {
      window.dispatchEvent(
        new CustomEvent('loopa:open-admin-chat', {
          detail: {
            userId: formatted.senderId,
            conversationId: formatted.conversationId,
          },
        })
      );
    }
  };

  return (
    <>
      <div className="relative" ref={wrapRef}>
        <button
          type="button"
          onClick={() => setDropdownOpen((o) => !o)}
          aria-label="Notifications"
          className="relative p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
        >
          <Bell className="w-4 h-4" />
          {badgeCount > 0 && (
            <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E84393] text-[9px] font-mono font-bold text-white flex items-center justify-center">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute end-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#11141D]/95 backdrop-blur-2xl shadow-2xl z-[80] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-xs text-slate-900 dark:text-white">
                  {tr('Notifications', 'Notifications', 'الإشعارات')}
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#E84393]/15 px-2 py-0.5 text-[10px] font-mono font-bold text-[#E84393]">
                    {unreadCount}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E84393] hover:underline"
                >
                  <CheckCheck className="w-3 h-3" />
                  {tr('Mark all read', 'Tout lu', 'قراءة الكل')}
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/5">
              {notifications.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  {tr('No notifications yet.', 'Aucune notification.', 'لا توجد إشعارات بعد.')}
                </p>
              ) : (
                notifications.slice(0, 8).map((n: any) => {
                  const formatted = formatNotificationDisplay(n, tr, { isAdmin });
                  const relTime = formatShortRelativeTime(n.created_at, lang, tr);
                  const showAvatar = Boolean(formatted.isChat || formatted.isReview);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className={`w-full text-start px-4 py-3 text-xs transition-colors hover:bg-slate-100/70 dark:hover:bg-white/5 flex items-start gap-2.5 ${
                        !n.is_read ? 'bg-[#E84393]/[0.05]' : ''
                      }`}
                    >
                      {showAvatar && (
                        <div className="relative shrink-0 mt-0.5">
                          <UserAvatar
                            src={formatted.senderAvatarUrl}
                            name={formatted.senderName}
                            sizeClass="w-8 h-8"
                            textClass="font-bold text-[11px]"
                            imgClassName="border border-slate-200 dark:border-white/15"
                          />
                          {!n.is_read && (
                            <span className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-[#E84393] ring-2 ring-white dark:ring-[#11141D]" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className={`text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0 ${!n.is_read ? 'font-bold' : 'font-semibold'}`}>
                            {!n.is_read && !showAvatar && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#E84393] shrink-0" />
                            )}
                            {String(n.type || '').startsWith('group_rental') && (
                              <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            )}
                            <span className="line-clamp-1">{formatted.title}</span>
                          </span>
                          {relTime && (
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">{relTime}</span>
                          )}
                        </div>
                        {formatted.badgeLabel && (
                          <span className="inline-block mt-1 rounded-full bg-amber-500/15 text-amber-500 dark:text-amber-300 px-2 py-0.5 text-[9px] font-bold">
                            {formatted.badgeLabel}
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {formatted.body}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-200/70 dark:border-white/10 text-center">
              <Link
                to={isAdmin ? '/admin' : '/dashboard?tab=notifications'}
                onClick={() => setDropdownOpen(false)}
                className="text-[11px] font-bold text-[#E84393] hover:underline"
              >
                {tr('Open Notification Center →', 'Voir toutes les notifications →', 'فتح مركز الإشعارات ←')}
              </Link>
            </div>
          </div>
        )}
      </div>

      <GroupInviteModal
        open={Boolean(modalInviteToken || modalGroupId)}
        inviteToken={modalInviteToken}
        groupRentalId={modalGroupId}
        onClose={() => {
          setModalInviteToken(null);
          setModalGroupId(null);
        }}
      />
    </>
  );
};
