import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CheckCircle2, Coins, Leaf, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';

const ORBIT_STEPS = [
  { id: 'list', label: 'List', frLabel: 'Publier', arLabel: 'أضف', icon: Sparkles, color: 'text-rose-400', desc: 'Monetize idle gear', frDesc: 'Rentabilisez vos objets', arDesc: 'اربح من معداتك غير المستعملة' },
  { id: 'rent', label: 'Rent', frLabel: 'Louer', arLabel: 'اِكْتَرِ', icon: Camera, color: 'text-amber-400', desc: 'Save up to 80%', frDesc: 'Économisez jusqu’à 80%', arDesc: 'وفّر حتى 80%' },
  { id: 'protect', label: 'Protect', frLabel: 'Protéger', arLabel: 'حماية', icon: ShieldCheck, color: 'text-emerald-400', desc: 'Escrow & OTP', frDesc: 'Séquestre & OTP', arDesc: 'ضمان ورمز OTP' },
  { id: 'earn', label: 'Earn Points', frLabel: 'Points', arLabel: 'النقاط', icon: Coins, color: 'text-amber-300', desc: '8 Pts = 1 MAD', frDesc: '8 Pts = 1 MAD', arDesc: '8 نقاط = 1 درهم' },
  { id: 'planet', label: 'Save Planet', frLabel: 'Planète', arLabel: 'البيئة', icon: Leaf, color: 'text-emerald-300', desc: 'Share More. Waste Less.', frDesc: 'Partagez Plus. Gaspillez Moins.', arDesc: 'شارك أكثر. أهدر أقل.' },
];

const HERO_SHOWCASE_ITEMS = [
  {
    title: 'Sony A7 III Creator Kit',
    frTitle: 'Kit Créateur Sony A7 III',
    arTitle: 'عدة التصوير Sony A7 III',
    price: 150,
    quality: 98,
    points: 120,
    rating: '4.9',
    city: 'Casablanca',
    frCity: 'Casablanca',
    arCity: 'الدار البيضاء',
    neighborhood: 'Maarif',
    frNeighborhood: 'Maarif',
    arNeighborhood: 'المعاريف',
    category: 'Photography & Tech',
    photo: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Bosch 18V Hammer Drill Kit',
    frTitle: 'Kit Perceuse Bosch 18V',
    arTitle: 'طقم مثقاب Bosch 18V',
    price: 65,
    quality: 96,
    points: 60,
    rating: '4.8',
    city: 'Casablanca',
    frCity: 'Casablanca',
    arCity: 'الدار البيضاء',
    neighborhood: 'Anfa',
    frNeighborhood: 'Anfa',
    arNeighborhood: 'أنفا',
    category: 'Home & DIY',
    photo: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Atlas 4-Season Geodesic Tent',
    frTitle: 'Tente Atlas 4 Saisons',
    arTitle: 'خيمة الأطلس لـ 4 فصول',
    price: 110,
    quality: 97,
    points: 90,
    rating: '5.0',
    city: 'Marrakech',
    frCity: 'Marrakech',
    arCity: 'مراكش',
    neighborhood: 'Gueliz',
    frNeighborhood: 'Guéliz',
    arNeighborhood: 'جليز',
    category: 'Leisure & Trip',
    photo: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'JBL PartyBox 310 Audio Kit',
    frTitle: 'Pack Audio JBL PartyBox 310',
    arTitle: 'طقم صوتيات JBL PartyBox 310',
    price: 180,
    quality: 99,
    points: 140,
    rating: '4.9',
    city: 'Rabat',
    frCity: 'Rabat',
    arCity: 'الرباط',
    neighborhood: 'Agdal',
    frNeighborhood: 'Agdal',
    arNeighborhood: 'أكدال',
    category: 'Events & Audio',
    photo: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'DJI Mini 4 Pro Drone Combo',
    frTitle: 'Combo Drone DJI Mini 4 Pro',
    arTitle: 'درون DJI Mini 4 Pro كومبو',
    price: 210,
    quality: 98,
    points: 160,
    rating: '5.0',
    city: 'Tangier',
    frCity: 'Tanger',
    arCity: 'طنجة',
    neighborhood: 'Malabata',
    frNeighborhood: 'Malabata',
    arNeighborhood: 'ملاباطا',
    category: 'Photography & Tech',
    photo: 'https://images.unsplash.com/photo-1473968512647-3e447244af8f?auto=format&fit=crop&w=900&q=80',
  },
];

export function OrbitalHero() {
  const { lang, tr } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ORBIT_STEPS.length);
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const current = HERO_SHOWCASE_ITEMS[activeIndex % HERO_SHOWCASE_ITEMS.length];

  return (
    <div className="relative w-full max-w-lg mx-auto py-4 sm:py-6 px-2 sm:px-0">
      {/* Subtle Ambient Coral-Amber Mesh Glow */}
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-full bg-gradient-to-tr from-[#E84393]/15 via-[#F97316]/12 to-emerald-500/10 blur-3xl pointer-events-none"
      />

      {/* Mobile (< sm): Clean non-overlapping wrapping step pills above the card */}
      <div className="relative z-20 flex flex-wrap items-center justify-center gap-1.5 mb-4 sm:hidden">
        {ORBIT_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isActive = idx === activeIndex;
          return (
            <button
              key={`mob-${step.id}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-all border ${
                isActive
                  ? 'bg-[#171A23] text-white border-[#E84393]/60 shadow-glow'
                  : 'bg-white/90 dark:bg-[#171A23]/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${step.color}`} />
              <span>{lang === 'ar' ? step.arLabel : lang === 'fr' ? step.frLabel : step.label}</span>
            </button>
          );
        })}
      </div>

      {/* Orbital Ring + Animated Nodes (circular orbit on sm+, clean showcase on < sm) */}
      <div className="relative mx-auto w-full max-w-[280px] sm:max-w-none sm:w-[440px] sm:h-[440px] flex items-center justify-center">
        <svg viewBox="0 0 400 400" className="hidden sm:block absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <linearGradient id="orbitStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E84393" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#F97316" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="none"
            stroke="url(#orbitStroke)"
            strokeWidth="1.5"
            strokeDasharray="6 8"
          />
          <motion.circle
            cx="200"
            cy="200"
            r="176"
            fill="none"
            stroke="url(#orbitStroke)"
            strokeWidth="2.5"
            strokeDasharray="120 940"
            strokeLinecap="round"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}
            style={{ transformOrigin: '200px 200px' }}
          />
        </svg>

        {/* Orbiting Step Pills (sm+ only so they never collide with CTA on 375px mobile) */}
        {ORBIT_STEPS.map((step, idx) => {
          const angle = ((idx * 360) / ORBIT_STEPS.length - 90) * (Math.PI / 180);
          const radius = 45;
          const left = `${50 + Math.cos(angle) * radius}%`;
          const top = `${50 + Math.sin(angle) * radius}%`;
          const Icon = step.icon;
          const isActive = idx === activeIndex;

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              style={{ left, top }}
              className={`hidden sm:flex absolute -translate-x-1/2 -translate-y-1/2 z-20 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-300 backdrop-blur-xl border ${
                isActive
                  ? 'bg-[#171A23] text-white border-[#E84393]/60 shadow-glow scale-105'
                  : 'bg-white/90 dark:bg-[#171A23]/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:scale-105'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${step.color}`} />
              <span>{lang === 'ar' ? step.arLabel : lang === 'fr' ? step.frLabel : step.label}</span>
            </button>
          );
        })}

        {/* Floating Rotating Curated Moroccan Showcase Card */}
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut' }}
          className="relative z-10 w-full max-w-[240px] sm:w-[214px] sm:max-w-none rounded-[24px] sm:rounded-[26px] glass-panel p-2.5 sm:p-3 shadow-2xl"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current.title}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.25 }}
            >
              <div className="relative rounded-2xl overflow-hidden bg-[#F6F4EE] aspect-[4/3]">
                <img
                  src={current.photo}
                  alt={current.title}
                  loading="eager"
                  fetchpriority="high"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 start-2 rounded-full bg-[#090B10]/80 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-mono text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> {tr('Escrow Protected', 'Sous Séquestre', 'محمي بالضمان')}
                </div>
                <div className="absolute bottom-2 end-2 rounded-full bg-[#090B10]/85 backdrop-blur-md px-2 py-0.5 text-[10px] font-mono font-semibold text-white">
                  {current.quality}/100
                </div>
              </div>

              <div className="mt-2.5 px-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {lang === 'ar' ? current.arCity : lang === 'fr' ? current.frCity : current.city} •{' '}
                    {lang === 'ar' ? current.arNeighborhood : lang === 'fr' ? current.frNeighborhood : current.neighborhood}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-400 font-medium shrink-0">
                    <Star className="w-3 h-3 fill-amber-400" /> {current.rating}
                  </span>
                </div>
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate mt-0.5">
                  {lang === 'ar' ? current.arTitle : lang === 'fr' ? current.frTitle : current.title}
                </h3>
                <div className="mt-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
                      {current.price} {tr('MAD', 'MAD', 'درهم')}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{tr('/day', '/jour', '/يوم')}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-500">
                    +{current.points} {tr('PTS', 'PTS', 'نقطة')}
                  </span>
                </div>
                <Link
                  to={`/marketplace?category=${encodeURIComponent(current.category)}`}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-loop-gradient py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === 'ar'
                    ? ORBIT_STEPS[activeIndex].arDesc
                    : lang === 'fr'
                      ? ORBIT_STEPS[activeIndex].frDesc
                      : ORBIT_STEPS[activeIndex].desc}
                </Link>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
