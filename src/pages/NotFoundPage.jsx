import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, SearchX } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SpotlightCard } from '../components/ui/SpotlightCard';

export function NotFoundPage() {
  const { tr } = useLanguage();

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <SpotlightCard className="max-w-lg w-full" innerClassName="p-8 sm:p-10 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-[#E84393]/20 to-[#F97316]/20 border border-[#E84393]/35 flex items-center justify-center text-[#E84393]">
          <SearchX className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#F97316]">404</p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
            {tr('Page not found', 'Page introuvable', 'الصفحة غير موجودة')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {tr(
              'The link you followed may be broken or the listing may have moved. Head back home or explore available gear across Morocco.',
              'Le lien suivi est peut-être expiré ou l’annonce a été déplacée. Retournez à l’accueil ou explorez le matériel disponible.',
              'الرابط الذي اتبعته قد يكون غير صحيح أو تم نقل الصفحة. عد إلى الرئيسية أو تصفح المعدات المتاحة في المغرب.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow"
          >
            <Home className="w-4 h-4" />
            {tr('Back to Home', 'Retour à l’accueil', 'العودة للرئيسية')}
          </Link>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-2 rounded-full glass-pill px-5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#E84393]/50"
          >
            <Compass className="w-4 h-4" />
            {tr('Browse Marketplace', 'Explorer le Marché', 'تصفح السوق')}
          </Link>
        </div>
      </SpotlightCard>
    </div>
  );
}
