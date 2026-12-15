import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { loadFont as loadPlusJakartaSans } from '@remotion/google-fonts/PlusJakartaSans';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';

const syne = loadSyne('normal', {
  weights: ['700', '800'],
  subsets: ['latin'],
});

const plusJakarta = loadPlusJakartaSans('normal', {
  weights: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
});

const jetbrainsMono = loadJetBrainsMono('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

export const BRAND = {
  name: 'LOOPA',
  url: 'https://loopa.ma',
  displayUrl: 'loopa.ma',
  headlineLead: "DON'T BUY IT.",
  headlineAccent: 'LOOP IT.',
  tagline: 'Use what you need without buying it.',
  motto: 'Share More. Waste Less.',
  location: 'Casablanca • Rabat • Marrakech • Tangier',
  colors: {
    obsidian: '#090B10',
    elevated: '#11141D',
    glass: '#171A23',
    ivory: '#F6F4EE',
    alabaster: '#FAFAFA',
    rose: '#E84393',
    amber: '#F97316',
    eco: '#10B981',
    ecoLight: '#34D399',
    gold: '#F59E0B',
    slate200: '#E2E8F0',
    slate300: '#CBD5E1',
    slate400: '#94A3B8',
    slate500: '#64748B',
    white: '#FFFFFF',
  },
  gradients: {
    loop: 'linear-gradient(135deg, #E84393 0%, #F97316 100%)',
    loopText: 'linear-gradient(135deg, #E84393 0%, #F97316 100%)',
    eco: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
    card: 'linear-gradient(135deg, #1A1F2C 0%, #0D1017 50%, #171A23 100%)',
  },
  fonts: {
    display: `${syne.fontFamily}, ${plusJakarta.fontFamily}, sans-serif`,
    sans: `${plusJakarta.fontFamily}, system-ui, sans-serif`,
    mono: `${jetbrainsMono.fontFamily}, monospace`,
  },
} as const;

export const SHOWCASE_ITEMS = [
  {
    title: 'Sony A7 III Creator Kit',
    category: 'Photography & Tech',
    city: 'Casablanca • Maarif',
    price: 150,
    retailSaving: 'Save 82%',
    rating: '4.9',
    quality: 98,
    points: 120,
    accent: '#E84393',
  },
  {
    title: 'Bosch 18V Hammer Drill Kit',
    category: 'Home & DIY',
    city: 'Casablanca • Anfa',
    price: 65,
    retailSaving: 'Save 78%',
    rating: '4.8',
    quality: 96,
    points: 60,
    accent: '#F97316',
  },
  {
    title: 'Atlas 4-Season Geodesic Tent',
    category: 'Leisure & Trip',
    city: 'Marrakech • Gueliz',
    price: 110,
    retailSaving: 'Save 80%',
    rating: '5.0',
    quality: 97,
    points: 90,
    accent: '#10B981',
  },
  {
    title: 'JBL PartyBox 310 Audio Kit',
    category: 'Events & Audio',
    city: 'Rabat • Agdal',
    price: 180,
    retailSaving: 'Save 85%',
    rating: '4.9',
    quality: 99,
    points: 140,
    accent: '#F59E0B',
  },
] as const;
