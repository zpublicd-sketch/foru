import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Building2,
  CalendarCheck,
  Camera,
  CheckCircle2,
  Coins,
  Compass,
  Hammer,
  Layers,
  Leaf,
  MapPin,
  ShieldCheck,
  Sparkles,
  Speaker,
  Truck,
  Wallet,
} from 'lucide-react';
import { ZelligePattern } from '../components/ui/ZelligePattern';
import { OrbitalHero } from '../components/ui/OrbitalHero';
import { ExpandingSearchPill } from '../components/ui/ExpandingSearchPill';
import { ModernRange } from '../components/ui/ModernRange';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ModernSelect } from '../components/ui/ModernSelect';
import { useUI } from '../context/UIContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useLanguage } from '../context/LanguageContext';
import { CATEGORIES, COMMISSION_RATE, SUBSCRIPTION_PACKS, computeSmartPricing, getCategoryDisplay, getPackDisplay } from '../utils/loopaLogic';

const STEPS = [
  {
    num: '01',
    title: 'Need Something / List an Item',
    frTitle: 'Chercher / Publier un Objet',
    arTitle: 'ابحث عن غرض / أعرض معداتك',
    desc: 'Search nearby gear in Casablanca & Morocco or list idle items in 60 seconds with Smart Pricing.',
    frDesc: 'Cherchez près de chez vous à Casablanca & au Maroc ou publiez en 60s avec Tarification Intelligente.',
    arDesc: 'ابحث عن المعدات القريبة في الدار البيضاء والمغرب أو انشر إعلانك في 60 ثانية بالتسعير الذكي.',
  },
  {
    num: '02',
    title: 'Book & Confirm',
    frTitle: 'Réserver & Confirmer',
    arTitle: 'احجز وأكد الموعد',
    desc: 'Pick dates on the real-time Smart Calendar, split costs with friends, or choose Instant Booking.',
    frDesc: 'Choisissez vos dates en temps réel, partagez à plusieurs ou réservez instantanément.',
    arDesc: 'اختر التواريخ على التقويم الذكي المباشر، أو قسّم التكلفة مع الأصدقاء، أو اختر الحجز الفوري.',
  },
  {
    num: '03',
    title: 'Verify & Handover',
    frTitle: 'Vérifier & Remettre',
    arTitle: 'تحقق وسلّم الغرض',
    desc: 'Log Before-Rental condition photos and unlock handover with a secure 4-digit OTP code.',
    frDesc: 'Prenez les photos d’état avant remise et débloquez la remise avec un code OTP à 4 chiffres.',
    arDesc: 'سجّل صور الحالة قبل الكراء وأتمم التسليم بأمان عبر رمز تحقق OTP من 4 أرقام.',
  },
  {
    num: '04',
    title: 'Return & Earn',
    frTitle: 'Rendre & Gagner',
    arTitle: 'أرجع واربح النقاط',
    desc: 'Confirm return OTP to release escrow payout, refund deposit, and earn LOOPA Points (8 Pts = 1 MAD).',
    frDesc: 'Confirmez le retour par OTP pour libérer le paiement, rembourser la caution et gagner des Points.',
    arDesc: 'أكد رمز الإرجاع لصرف أرباح المالك واسترجاع الضمان وكسب نقاط LOOPA (8 نقاط = 1 درهم).',
  },
];

const CATEGORY_ICONS = {
  'Home & DIY': Hammer,
  'Photography & Tech': Camera,
  'Leisure & Trip': Compass,
  'Events & Audio': Speaker,
};

export function HomePage() {
  const prefersReduced = useReducedMotion();
  const { openAI } = useUI();
  const { aiEnabled } = useSiteSettings();
  const { lang, t, tr } = useLanguage();

  // Interactive Owner Earnings Estimator State
  const [estCategory, setEstCategory] = useState('Photography & Tech');
  const [estRetail, setEstRetail] = useState(12000);
  const [estDays, setEstDays] = useState(10);

  const estimate = useMemo(() => {
    const smart = computeSmartPricing({
      retailValueMad: estRetail,
      category: estCategory,
      condition: 'Mint',
    });
    const gross = smart.dailyPriceMad * estDays;
    const netMonthly = Math.round(gross * (1 - COMMISSION_RATE));
    const yearly = netMonthly * 12;
    return { ...smart, gross, netMonthly, yearly };
  }, [estCategory, estRetail, estDays]);

  return (
    <div className="relative overflow-x-clip">
      {/* Ambient Hero Glows & Flowing Section Accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[960px] h-[580px] rounded-full -z-10"
        style={{ background: 'radial-gradient(ellipse at center, rgba(232,67,147,0.22) 0%, rgba(249,115,22,0.11) 44%, transparent 72%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[34%] -left-32 w-[560px] h-[560px] rounded-full -z-10"
        style={{ background: 'radial-gradient(circle, rgba(232,67,147,0.18) 0%, rgba(249,115,22,0.09) 44%, transparent 72%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[12%] -right-32 w-[580px] h-[580px] rounded-full -z-10"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(14,165,233,0.09) 44%, transparent 72%)' }}
      />

      {/* HERO SECTION */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-2 pb-6 lg:pb-14">
        <ZelligePattern position="top-right" className="w-72 h-72 text-[#E84393] dark:text-white opacity-[0.09] dark:opacity-[0.07]" />
        <ZelligePattern position="top-left" className="w-60 h-60 text-[#F97316] dark:text-white opacity-[0.075] dark:opacity-[0.05]" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-10 items-center">
          {/* 1. Badge, Headline & Subtitle */}
          <div className="w-full lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:self-end flex flex-col items-start text-start md:items-center md:text-center lg:items-start lg:text-start space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="inline-flex max-w-full items-center gap-1.5 sm:gap-2 rounded-full glass-pill px-3 sm:px-4 py-1.5 text-[clamp(7.5px,2.05vw,11px)] sm:text-[11px] font-mono tracking-tight min-[480px]:tracking-wider uppercase text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#F97316] shrink-0" />
              <span>{t('heroBadge')}</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="w-full font-display font-extrabold text-[clamp(1.75rem,8.2vw,2.5rem)] sm:text-6xl lg:text-[64px] tracking-[-0.04em] leading-[1.02] text-slate-900 dark:text-white text-start md:text-center lg:text-start"
            >
              {t('heroTitle1')}{' '}
              <span className="text-loop-gradient">{t('heroTitle2')}</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="w-full lg:max-w-2xl text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed text-start md:text-center lg:text-start"
            >
              <strong className="text-slate-900 dark:text-white">{t('heroSubtitleLead')}</strong> {t('heroSubtitleRest')}{' '}
              <span className="font-mono font-bold text-emerald-500">{t('heroSavings')}</span>.{' '}
              <span className="italic text-slate-500 dark:text-slate-400">{t('heroMotto')}</span>
            </motion.p>
          </div>

          {/* 2. Orbital Showcase Card (sits between Title+Paragraph and Search Form on < lg; right column on lg+) */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2">
            <OrbitalHero />
          </div>

          {/* 3. Search Bar & Action CTAs */}
          <div className="w-full lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:self-start space-y-5">
            <ExpandingSearchPill className="w-full" />

            <div className="flex flex-wrap items-center justify-start md:justify-center lg:justify-start gap-3 pt-1">
              <Link
                to="/marketplace"
                className="btn-loop-primary inline-flex w-full md:w-auto md:flex-auto lg:flex-none items-center justify-center gap-2 rounded-full bg-loop-gradient px-6 py-3 text-sm font-bold text-white shadow-glow"
              >
                {t('exploreMarketplace')} <ArrowRight className="w-4 h-4 rtl-flip" />
              </Link>
              <Link
                to="/list-item"
                className="btn-loop-secondary inline-flex w-full md:w-auto md:flex-auto lg:flex-none items-center justify-center gap-2 rounded-full glass-pill px-6 py-3 text-sm font-bold text-slate-900 dark:text-white"
              >
                {t('listIdleGear')}
              </Link>
              <span className="w-full text-center lg:w-auto lg:basis-auto lg:text-start text-xs font-mono text-slate-500 dark:text-slate-400">
                {tr('15% Simple Commission • Escrow Protected', 'Commission simple 15% • Séquestre Protégé', 'عمولة بسيطة 15% • محمي بالضمان')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3 KEY PILLARS BENTO ROW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-5 lg:py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <SpotlightCard className="p-6" spotlightColor="rgba(232, 67, 147, 0.15)">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 px-3 py-1 text-xs font-mono text-rose-400">
              {tr('For Renters', 'Pour Locataires', 'للمكترين')}
            </span>
            <h3 className="mt-4 font-display font-bold text-2xl text-slate-900 dark:text-white">
              {tr('Save up to', 'Économisez jusqu’à', 'وفّر حتى')} <span className="font-mono text-emerald-400">80%</span> {tr('vs. buying new', 'vs. l’achat neuf', 'مقارنة بالشراء جديداً')}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {tr(
                'Access pro cameras, power tools, and camping kits on demand, split group rentals with friends, and earn LOOPA Points on every loop.',
                'Accédez aux caméras pro, outils électriques et kits camping à la demande, partagez les frais en groupe et gagnez des Points LOOPA.',
                'احصل على كاميرات احترافية وأدوات ومعدات تخييم عند الطلب، قسّم التكلفة مع الأصدقاء واكسب نقاط LOOPA مع كل كراء.'
              )}
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-6" spotlightColor="rgba(249, 115, 22, 0.15)">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 px-3 py-1 text-xs font-mono text-amber-400">
              {tr('For Owners & Shops', 'Pour Propriétaires & Boutiques', 'للملاك والمتاجر')}
            </span>
            <h3 className="mt-4 font-display font-bold text-2xl text-slate-900 dark:text-white">
              {tr('Turn idle items into', 'Transformez vos objets en', 'حوّل أغراضك غير المستعملة إلى')} <span className="text-loop-gradient">{tr('MAD cash', 'revenus MAD', 'أرباح بالدرهم')}</span>
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {tr(
                'Keep 85% of every rental (15% platform fee), protected by CIN KYC verification, refundable escrow deposits, and 4-digit OTP handovers.',
                'Gardez 85% de chaque location (15% de frais), protégé par vérification CIN KYC, caution séquestre et remise par code OTP à 4 chiffres.',
                'احتفظ بـ 85% من كل كراء (15% عمولة المنصة)، مع حماية كاملة عبر توثيق البطاقة الوطنية والضمان ورمز OTP من 4 أرقام.'
              )}
            </p>
          </SpotlightCard>

          <SpotlightCard className="p-6" spotlightColor="rgba(16, 185, 129, 0.16)">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs font-mono text-emerald-400">
              {tr('For the Planet', 'Pour la Planète', 'من أجل الكوكب')}
            </span>
            <h3 className="mt-4 font-display font-bold text-2xl text-slate-900 dark:text-white">
              {tr('Share More.', 'Partagez Plus.', 'شارك أكثر.')} <span className="text-emerald-400">{tr('Waste Less.', 'Gaspillez Moins.', 'أهدر أقل.')}</span>
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {tr(
                'Every completed loop avoids unnecessary manufacturing, shrinks urban clutter in Casablanca apartments, and tracks your avoided CO₂.',
                'Chaque location évite une fabrication inutile, libère de l’espace dans vos logements et mesure le CO₂ économisé.',
                'كل عملية كراء مكتملة تقلل من التصنيع غير الضروري وتوفر المساحة في شقق الدار البيضاء وتقيس نسبة CO₂ المتفاداة.'
              )}
            </p>
          </SpotlightCard>
        </div>
      </section>

      {/* 4-STEP ANIMATED FLOW ("HOW LOOPA WORKS") */}
      <section id="how-it-works" className="relative max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-12">
        {/* Flowing connector wave behind the 4 step cards */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          fill="none"
          preserveAspectRatio="none"
          className="hidden lg:block pointer-events-none absolute inset-x-6 top-28 h-44 w-[calc(100%-3rem)] -z-10 opacity-50 blur-[6px]"
        >
          <defs>
            <linearGradient id="homeStepFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#E84393" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#F97316" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <path
            d="M40,95 C220,20 380,160 600,90 C820,20 980,155 1160,85"
            stroke="url(#homeStepFlowGrad)"
            strokeWidth="2"
            strokeDasharray="6 8"
          />
          {!prefersReduced && (
            <motion.path
              d="M40,95 C220,20 380,160 600,90 C820,20 980,155 1160,85"
              stroke="url(#homeStepFlowGrad)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="90 1100"
              animate={{ strokeDashoffset: [0, -1190] }}
              transition={{ repeat: Infinity, duration: 9, ease: 'linear' }}
            />
          )}
        </svg>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 lg:gap-4 mb-5 lg:mb-8">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#F97316]">
              {tr('How LOOPA Works', 'Comment ça marche', 'كيف تعمل LOOPA')}
            </p>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.03em] text-slate-900 dark:text-white mt-1">
              {tr('Four steps from idle to circular value', 'Quatre étapes vers la valeur circulaire', 'أربع خطوات نحو الاقتصاد الدائري')}
            </h2>
          </div>
          <Link
            to="/dashboard?tab=active-loops"
            className="text-xs font-semibold text-[#E84393] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            {tr('Try Live OTP Handover Tracker', 'Suivi Remise OTP en Direct', 'جرّب متتبع التسليم المباشر OTP')} <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((step, idx) => (
            <motion.div
              key={step.num}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
            >
              <SpotlightCard className="p-6 h-full">
                <span className="font-mono text-3xl font-bold text-loop-gradient">{step.num}</span>
                <h3 className="mt-4 font-display font-bold text-lg text-slate-900 dark:text-white">
                  {tr(step.title, step.frTitle, step.arTitle)}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {tr(step.desc, step.frDesc, step.arDesc)}
                </p>
              </SpotlightCard>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4 POPULAR RENTAL CATEGORIES (WARM IVORY SHOWCASE CARDS) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-12">
        <div className="mb-5 lg:mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-500">
            {tr('Curated Categories', 'Catégories Populaires', 'الفئات المختارة')}
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.03em] text-slate-900 dark:text-white mt-1">
            {tr('Everything you need, ready nearby', 'Tout ce dont vous avez besoin, tout près', 'كل ما تحتاجه، جاهز بالقرب منك')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id] || Sparkles;
            const catDisplay = getCategoryDisplay(cat, lang);
            return (
              <Link key={cat.id} to={`/marketplace?category=${encodeURIComponent(cat.id)}`}>
                <SpotlightCard className="p-3 h-full group">
                  <div className="rounded-2xl bg-[#F6F4EE] text-[#0F172A] p-5 flex flex-col justify-between min-h-[170px] relative overflow-hidden">
                    <ZelligePattern position="bottom-right" opacity={0.07} className="w-28 h-28 text-[#0F172A]" />
                    <div className="flex items-center justify-between">
                      <span className="p-2.5 rounded-xl bg-white shadow-sm text-[#E84393]">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                        {tr('Save ~', 'Économie ~', 'وفّر ~')}{cat.avgSavingsPct}%
                      </span>
                    </div>
                    <div className="mt-6">
                      <h3 className="font-display font-bold text-lg text-[#0F172A] group-hover:text-[#E84393] transition-colors">
                        {catDisplay.label}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">{catDisplay.tagline}</p>
                    </div>
                  </div>
                </SpotlightCard>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ASYMMETRIC BENTO GRID: TRUST & ECOSYSTEM */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 right-8 w-80 h-80 rounded-full -z-10"
          style={{ background: 'radial-gradient(circle, rgba(232,67,147,0.09) 0%, transparent 70%)' }}
        />
        <div className="mb-5 lg:mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#E84393]">
            {tr('LOOPA Trust & Ecosystem', 'Confiance & Écosystème LOOPA', 'منظومة الثقة LOOPA')}
          </p>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-[-0.03em] text-slate-900 dark:text-white mt-1">
            {tr('Engineered like fintech. Built for Morocco.', 'Conçu comme une fintech. Pensé pour le Maroc.', 'مصممة بدقة التقنية المالية. مهيأة للمغرب.')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
          {/* Wide Hero Tile (4 cols) */}
          <SpotlightCard className="md:col-span-4 p-7 relative" spotlightColor="rgba(16, 185, 129, 0.16)">
            <ZelligePattern position="top-right" opacity={0.07} className="w-44 h-44 text-emerald-400" />
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" /> {tr('LOOPA Protection & Escrow', 'Protection LOOPA & Séquestre', 'حماية LOOPA والضمان')}
            </div>
            <h3 className="mt-3 font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {tr(
                'CIN Verified Owners, Before/After Sliders & 4-Digit OTP Handovers',
                'Propriétaires Vérifiés CIN, Comparateur Avant/Après & Remise OTP 4 Chiffres',
                'ملاك موثقون بالبطاقة الوطنية، صور قبل/بعد والتسليم برمز OTP'
              )}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              {tr(
                'Security deposits are safely held in escrow and released only after both parties log condition photos and confirm the 4-digit Return OTP.',
                'Les cautions sont conservées en séquestre et libérées uniquement après photos d’état et confirmation du code OTP de retour.',
                'تُحفظ مبالغ الضمان بأمان ولا تُفرج إلا بعد توثيق صور الحالة وتأكيد رمز الإرجاع OTP من 4 أرقام.'
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-3 text-xs font-mono">
              <span className="rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-emerald-400">
                {tr('100% Escrow Protected', '100% Protégé par Séquestre', 'حماية ضمان 100%')}
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-1">
                {tr('Proof of Return Receipt', 'Reçu de Retour Certifié', 'وصل إثبات الإرجاع')}
              </span>
            </div>
          </SpotlightCard>

          {/* Tall Feature Tile (2 cols) */}
          <SpotlightCard className="md:col-span-2" innerClassName="p-6 flex flex-col justify-between" spotlightColor="rgba(245, 158, 11, 0.16)">
            <div>
              <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase tracking-wider">
                <Coins className="w-4 h-4" /> {tr('LOOPA Points', 'Points LOOPA', 'نقاط LOOPA')}
              </div>
              <h3 className="mt-3 font-display font-bold text-2xl text-slate-900 dark:text-white">
                {tr('8 Points = 1 MAD', '8 Points = 1 MAD', '8 نقاط = 1 درهم')}
              </h3>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {tr(
                  'Every rental and on-time return credits points directly to your 3D Metallic Card—redeemable for MAD wallet credit or discounts.',
                  'Chaque location et retour à temps crédite des points sur votre Carte Métal 3D—convertibles en solde MAD ou réductions.',
                  'كل عملية كراء وإرجاع في الوقت تمنحك نقاطاً مباشرة في بطاقتك المعدنية 3D قابلة للتحويل إلى رصيد بالدرهم.'
                )}
              </p>
            </div>
            <Link to="/dashboard?tab=wallet" className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:underline">
              {tr('Open Wallet & 3D Card', 'Ouvrir Portefeuille & Carte 3D', 'افتح المحفظة والبطاقة 3D')} <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
            </Link>
          </SpotlightCard>

          {/* 3 Bottom Bento Tiles (2 cols each) */}
          <SpotlightCard className="md:col-span-2 p-6">
            <Truck className="w-5 h-5 text-[#F97316]" />
            <h4 className="mt-3 font-display font-bold text-lg text-slate-900 dark:text-white">
              {tr('LOOPA Delivery', 'Livraison LOOPA', 'توصيل LOOPA')}
            </h4>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              {tr(
                'Optional door-to-door courier pickup & return across Casablanca, Rabat, Marrakech & Tangier.',
                'Collecte et retour par coursier porte-à-porte à Casablanca, Rabat, Marrakech & Tanger.',
                'خدمة استلام وإرجاع اختيارية من الباب إلى الباب في الدار البيضاء والرباط ومراكش وطنجة.'
              )}
            </p>
          </SpotlightCard>

          <SpotlightCard className="md:col-span-2 p-6">
            <CalendarCheck className="w-5 h-5 text-sky-400" />
            <h4 className="mt-3 font-display font-bold text-lg text-slate-900 dark:text-white">
              {tr('Smart Calendar & AI', 'Calendrier Intelligent & IA', 'التقويم الذكي والذكاء الاصطناعي')}
            </h4>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              {tr('Real-time locked dates synced via Supabase Realtime plus our ', 'Dates synchronisées en temps réel plus notre ', 'تواريخ متزامنة لحظياً مع مساعدنا ')}
              {aiEnabled ? (
                <button type="button" onClick={openAI} className="text-[#E84393] font-semibold underline">
                  {tr('LOOPA AI Concierge', 'Concierge LOOPA IA', 'مساعد LOOPA الذكي')}
                </button>
              ) : (
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {tr('LOOPA AI Concierge', 'Concierge LOOPA IA', 'مساعد LOOPA الذكي')}
                </span>
              )}.
            </p>
          </SpotlightCard>

          <SpotlightCard className="md:col-span-2 p-6">
            <Building2 className="w-5 h-5 text-[#E84393]" />
            <h4 className="mt-3 font-display font-bold text-lg text-slate-900 dark:text-white">LOOPA Business</h4>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              {tr(
                'Local shops, studios, and universities monetize inventory with Recharts revenue & utilization analytics.',
                'Boutiques, studios et universités rentabilisent leur stock avec analytiques de revenus Recharts.',
                'المتاجر والاستوديوهات والجامعات تستثمر مخزونها مع تحليلات دقيقة للعائدات ونسب الاستغلال.'
              )}
            </p>
          </SpotlightCard>
        </div>
      </section>

      {/* ECO IMPACT + SUBSCRIPTION PACKS + INTERACTIVE OWNER EARNINGS ESTIMATOR */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Subscription Packs Showcase (7 cols) */}
        <SpotlightCard className="lg:col-span-7" innerClassName="p-6 sm:p-8 flex flex-col justify-between" spotlightColor="rgba(16, 185, 129, 0.14)">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-mono uppercase tracking-wider">
                <Leaf className="w-4 h-4" /> {tr('Eco Impact & Subscription Packs', 'Éco-Impact & Packs d’Abonnement', 'الأثر البيئي وباقات الاشتراك')}
              </div>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-mono text-emerald-400">
                {tr('80% Avg Savings • 15% Commission', '80% d’économie • 15% Commission', 'توفير 80% • عمولة 15%')}
              </span>
            </div>

            <h2 className="mt-3 font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {tr('Curated Monthly Gear Bundles', 'Packs Mensuels de Matériel', 'باقات شهرية من المعدات المختارة')}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {tr(
                'Subscribe to exactly what your lifestyle demands—switch or pause anytime.',
                'Abonnez-vous exactement à ce dont vous avez besoin—changez ou mettez en pause à tout moment.',
                'اشترك فيما يناسب احتياجاتك فقط — مع إمكانية التبديل أو الإيقاف المؤقت في أي وقت.'
              )}
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {SUBSCRIPTION_PACKS.map((pack) => {
                const packDisplay = getPackDisplay(pack, lang);
                return (
                  <Link
                    key={pack.id}
                    to="/packs"
                    className="rounded-2xl bg-[#F6F4EE] text-[#0F172A] p-4 border border-slate-200 hover:border-[#E84393] transition-colors flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base text-[#0F172A]">{packDisplay.displayName}</span>
                      <span className="font-mono text-xs font-bold text-[#E84393] shrink-0">
                        {pack.monthlyPriceMad} {tr('MAD', 'MAD', 'درهم')}/{tr('mo', 'mois', 'شهر')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{packDisplay.displayDescription}</p>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <div>
                <p className="text-[11px] font-mono text-slate-400">{tr('Avg. User Savings', 'Économie Moy.', 'متوسط التوفير')}</p>
                <p className="font-mono text-xl font-bold text-emerald-400">80%</p>
              </div>
              <div>
                <p className="text-[11px] font-mono text-slate-400">{tr('Transparent Fee', 'Commission', 'العمولة')}</p>
                <p className="font-mono text-xl font-bold text-slate-900 dark:text-white">15%</p>
              </div>
              <div>
                <p className="text-[11px] font-mono text-slate-400">{tr('Rewards Rate', 'Récompenses', 'المكافآت')}</p>
                <p className="font-mono text-xl font-bold text-amber-400">{tr('8 Pts = 1 MAD', '8 Pts = 1 MAD', '8 نقاط = 1 درهم')}</p>
              </div>
            </div>
            <Link
              to="/packs"
              className="btn-loop-primary inline-flex items-center gap-1.5 rounded-full bg-loop-gradient px-5 py-2.5 text-xs font-bold text-white shadow-glow"
            >
              {tr('Explore All Packs', 'Voir Tous les Packs', 'تصفح جميع الباقات')} <ArrowRight className="w-3.5 h-3.5 rtl-flip" />
            </Link>
          </div>
        </SpotlightCard>

        {/* Interactive Owner Earnings Estimator (5 cols) */}
        <SpotlightCard className="lg:col-span-5 p-6 sm:p-8" spotlightColor="rgba(249, 115, 22, 0.16)">
          <div className="flex items-center gap-2 text-[#F97316] text-xs font-mono uppercase tracking-wider">
            <Wallet className="w-4 h-4" /> {tr('Owner Earnings Estimator', 'Simulateur de Revenus', 'حاسبة أرباح المالك')}
          </div>
          <h3 className="mt-2 font-display font-bold text-2xl text-slate-900 dark:text-white">
            {tr('Calculate your passive MAD income', 'Calculez vos revenus passifs en MAD', 'احسب دخلك الشهري الإضافي بالدرهم')}
          </h3>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {tr('Item Category', 'Catégorie', 'الفئة')}
              </label>
              <ModernSelect
                value={estCategory}
                onChange={(e) => setEstCategory(e.target.value)}
                icon={Layers}
                ariaLabel={tr('Item Category', 'Catégorie', 'الفئة')}
                options={CATEGORIES.map((c) => ({ value: c.id, label: getCategoryDisplay(c, lang).label }))}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-600 dark:text-slate-300">{tr('Item Retail Value', 'Valeur à Neuf', 'القيمة الجديدة للغرض')}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {estRetail.toLocaleString()} {tr('MAD', 'MAD', 'درهم')}
                </span>
              </div>
              <ModernRange
                min={500}
                max={40000}
                step={500}
                value={estRetail}
                onChange={(e) => setEstRetail(Number(e.target.value))}
                ariaLabel="Retail item value"
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-600 dark:text-slate-300">{tr('Days Rented / Month', 'Jours Loués / Mois', 'أيام الكراء / الشهر')}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {estDays} {tr('days', 'jours', 'أيام')}
                </span>
              </div>
              <ModernRange
                min={1}
                max={25}
                value={estDays}
                onChange={(e) => setEstDays(Number(e.target.value))}
                ariaLabel="Days rented per month"
                className="w-full"
              />
            </div>

            <div className="rounded-2xl bg-slate-100 dark:bg-[#0D1017] border border-slate-200 dark:border-white/10 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{tr('Smart Daily Rate', 'Tarif Journalier Suggéré', 'السعر اليومي الذكي المقترح')}</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {estimate.dailyPriceMad} {tr('MAD', 'MAD', 'درهم')}/{tr('day', 'jour', 'يوم')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{tr('15% LOOPA Commission', 'Commission LOOPA 15%', 'عمولة LOOPA 15%')}</span>
                <span className="font-mono">-{Math.round(estimate.gross * COMMISSION_RATE)} {tr('MAD', 'MAD', 'درهم')}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-baseline justify-between">
                <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">{tr('Net Monthly Income', 'Revenu Net Mensuel', 'صافي الدخل الشهري')}</span>
                <span className="font-mono text-2xl font-extrabold text-emerald-400">
                  <AnimatedCounter value={estimate.netMonthly} suffix={` ${tr('MAD', 'MAD', 'درهم')}`} />
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 text-end">
                ≈ {estimate.yearly.toLocaleString()} {tr('MAD', 'MAD', 'درهم')} / {tr('year', 'an', 'سنة')}
              </p>
            </div>

            <Link
              to="/list-item"
              className="btn-loop-primary w-full inline-flex items-center justify-center gap-2 rounded-xl bg-loop-gradient py-3 text-sm font-bold text-white shadow-glow"
            >
              <CheckCircle2 className="w-4 h-4" /> {tr('Start Earning on LOOPA', 'Commencer à Gagner', 'ابدأ الربح عبر LOOPA')}
            </Link>
          </div>
        </SpotlightCard>
      </section>
    </div>
  );
}
