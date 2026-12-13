import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { LoopaLogo } from './LoopaLogo';
import { ZelligePattern } from './ZelligePattern';
import { POINTS_PER_MAD } from '../../utils/loopaLogic';
import { useLanguage } from '../../context/LanguageContext';

export function MetallicCard({
  fullName = 'LOOPA Member',
  city = 'Casablanca',
  tier = 'plus',
  verifiedOwner = false,
  points = 0,
  userId = 'LP-0000',
  className = 'max-w-md mx-auto',
}) {
  const { tr } = useLanguage();
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rotateX: (0.5 - y) * 16,
      rotateY: (x - 0.5) * 18,
      glareX: x * 100,
      glareY: y * 100,
    });
  };

  const resetTilt = () => setTilt({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 });

  const madValue = Math.floor((Number(points) || 0) / POINTS_PER_MAD);
  const shortCode = String(userId).slice(0, 8).toUpperCase();

  return (
    <div style={{ perspective: 1100 }} className={`w-full ${className}`}>
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={resetTilt}
        animate={{ rotateX: tilt.rotateX, rotateY: tilt.rotateY }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="relative min-h-[245px] sm:min-h-[260px] rounded-[28px] p-6 sm:p-7 overflow-hidden border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.55)] bg-gradient-to-br from-[#1A1F2C] via-[#0D1017] to-[#171A23] text-white select-none flex flex-col"
      >
        {/* Dynamic metallic glare */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.22), rgba(232,67,147,0.08) 35%, transparent 65%)`,
          }}
        />
        <ZelligePattern position="top-right" opacity={0.09} className="w-48 h-48 text-white" />

        <div className="relative z-10 flex-1 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between">
            <div>
              <LoopaLogo size={30} showWordmark wordmarkClassName="text-white" />
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-400">
                  {tier === 'none' ? 'STANDARD LOOP' : `LOOPA ${tier.toUpperCase()} METAL`}
                </span>
                {verifiedOwner && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                    <ShieldCheck className="w-3 h-3" /> {tr('Verified Owner', 'Propriétaire Vérifié', 'مالك موثق')}
                  </span>
                )}
              </div>
            </div>

            {/* Minimal QR Handover Matrix SVG */}
            <div className="p-1.5 rounded-xl bg-white/95 text-[#090B10] shadow-md" title="QR Handover Pass">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor" aria-label="Handover QR">
                <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm10-2h2v2h-2v-2zm4 0h2v4h-2v-4zm-4 4h2v4h-2v-4zm2 2h4v2h-4v-2z" />
              </svg>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {tr('LOOPA Points Balance', 'Solde Points LOOPA', 'رصيد نقاط LOOPA')}
              </p>
              <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
                <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-amber-400">
                  {Number(points || 0).toLocaleString()}
                </span>
                <span className="text-xs font-mono text-slate-300 whitespace-nowrap">
                  {tr('PTS', 'PTS', 'نقطة')} (≈ {madValue} {tr('MAD', 'MAD', 'درهم')})
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2.5 text-xs text-slate-300">
                <span className="font-semibold text-white truncate max-w-[180px]">{fullName}</span>
                <span className="text-white/30">•</span>
                <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">{city}</span>
              </div>
            </div>

            <div className="text-end shrink-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300/90 whitespace-nowrap">
                <Sparkles className="w-3 h-3 shrink-0" /> {tr('8 PTS = 1 MAD', '8 PTS = 1 MAD', '8 نقاط = 1 درهم')}
              </span>
              <p dir="ltr" className="font-mono text-[11px] text-slate-400 mt-1 whitespace-nowrap">ID {shortCode}</p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
