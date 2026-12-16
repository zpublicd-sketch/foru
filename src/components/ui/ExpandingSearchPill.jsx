import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Search, X } from 'lucide-react';
import { getCitySelectOptions } from '../../utils/loopaLogic';
import { useLanguage } from '../../context/LanguageContext';
import { ModernSelect } from './ModernSelect';
import { ModernDatePicker } from './ModernDatePicker';

export function ExpandingSearchPill({ className = '' }) {
  const navigate = useNavigate();
  const { lang, t, tr } = useLanguage();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('Casablanca');
  const [date, setDate] = useState('');
  const todayIso = new Date().toISOString().split('T')[0];

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (city) params.set('city', city);
    if (date) params.set('date', date);
    navigate(`/marketplace?${params.toString()}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`glass-pill rounded-3xl sm:rounded-full p-0 overflow-hidden shadow-xl flex flex-col sm:flex-row items-stretch gap-0 sm:gap-1.5 w-full lg:max-w-3xl transition-all duration-200 focus-within:border-[#E84393]/70 focus-within:ring-4 focus-within:ring-[#E84393]/15 ${className}`}
    >
      <div className="group flex-1 min-w-[175px] flex items-center gap-2.5 px-4 sm:ps-5 sm:pe-3 py-3 bg-transparent border-b border-slate-200/70 dark:border-white/[0.08] sm:border-b-0">
        <Search className="w-4 h-4 text-[#E84393] group-focus-within:text-[#F97316] transition-colors shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="hidden sm:block self-center w-px h-6 bg-slate-200/80 dark:bg-white/10 shrink-0" />

      <div className="grid grid-cols-2 sm:flex items-center divide-x divide-slate-200/70 dark:divide-white/[0.08] sm:divide-x-0 sm:gap-1 px-1 sm:px-0 py-1 sm:py-0 border-b border-slate-200/70 dark:border-white/[0.08] sm:border-b-0 shrink-0">
        <div className="min-w-[126px] shrink-0">
          <ModernSelect
            variant="inline"
            icon={MapPin}
            ariaLabel="Select city in Morocco"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
            options={[
              { value: 'All', label: t('allMorocco') },
              ...getCitySelectOptions(lang),
            ]}
          />
        </div>

        <div className="hidden sm:block self-center w-px h-6 bg-slate-200/80 dark:bg-white/10 shrink-0" />

        <div className="min-w-[132px] shrink-0">
          <ModernDatePicker
            variant="inline"
            value={date}
            min={todayIso}
            onChange={(e) => setDate(e.target.value)}
            placeholder={tr('Pick date', 'Date', 'التاريخ')}
            ariaLabel="Start date"
          />
        </div>
      </div>

      <button
        type="submit"
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-loop-gradient px-6 py-3 sm:px-7 text-sm font-semibold text-white hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] active:brightness-95 transition-all duration-200 whitespace-nowrap shrink-0 rounded-none sm:rounded-s-none sm:rounded-e-full"
      >
        <Search className="w-4 h-4" />
        <span>{t('loopIt')}</span>
      </button>
    </form>
  );
}
