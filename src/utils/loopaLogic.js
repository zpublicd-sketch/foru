export const POINTS_PER_MAD = 8;
export const COMMISSION_RATE = 0.15;
export const DEFAULT_DELIVERY_FEE_MAD = 15;

export const MOROCCAN_CITIES = [
  {
    name: 'Casablanca',
    frName: 'Casablanca',
    arName: 'الدار البيضاء',
    lat: 33.5731,
    lng: -7.5898,
    neighborhoods: [
      'Maarif',
      'Anfa',
      'Gauthier',
      'Ain Diab',
      'Bourgogne',
      'Twin Center',
      'Sidi Maarouf',
      'Racine',
      'California',
      'Oasis',
      'Hay Hassani',
      '2 Mars',
      'Habous',
      'Belvedere',
      'Ain Sebaa',
      'Sidi Moumen',
      'Sidi Othmane',
      'Bernoussi',
      'Oulfa',
      'Bouskoura',
      'Dar Bouazza',
      'Mers Sultan',
      'C.I.L',
      'Palmier',
    ],
  },
  {
    name: 'Rabat',
    frName: 'Rabat',
    arName: 'الرباط',
    lat: 34.0209,
    lng: -6.8416,
    neighborhoods: [
      'Agdal',
      'Hassan',
      'Hay Riad',
      'Souissi',
      'Ocean',
      'Medina',
      'Les Orangers',
      'Hay Nahda',
      'Yacoub El Mansour',
      'Akkari',
      'Aviation',
      'Takaddoum',
    ],
  },
  {
    name: 'Sale',
    frName: 'Salé',
    arName: 'سلا',
    lat: 34.0531,
    lng: -6.7985,
    neighborhoods: ['Sala Al Jadida', 'Tabriquet', 'Bettana', 'Hay Karima', 'Laayayda', 'Marina Bouregreg', 'Medina'],
  },
  {
    name: 'Temara',
    frName: 'Témara',
    arName: 'تمارة',
    lat: 33.9287,
    lng: -6.9066,
    neighborhoods: ['Harhoura', 'Wifak', 'Massira', 'Centre Ville', 'Ain Atiq', 'Skhirat Plage'],
  },
  {
    name: 'Marrakech',
    frName: 'Marrakech',
    arName: 'مراكش',
    lat: 31.6295,
    lng: -7.9811,
    neighborhoods: [
      'Gueliz',
      'Hivernage',
      'Medina',
      'Palmeraie',
      'Targa',
      'Sidi Ghanem',
      'Daoudiate',
      'Semlalia',
      'Agdal',
      'Mhamid',
      'Massira',
      'Amelkis',
      'Ourika',
    ],
  },
  {
    name: 'Tangier',
    frName: 'Tanger',
    arName: 'طنجة',
    lat: 35.7595,
    lng: -5.834,
    neighborhoods: [
      'Malabata',
      'Centre Ville',
      'Iberia',
      'Marshan',
      'Boukhalef',
      'Medina',
      'Val Fleuri',
      'Castilla',
      'Mesnana',
      'Beni Makada',
      'Gzenaya',
      'Cap Spartel',
    ],
  },
  {
    name: 'Fes',
    frName: 'Fès',
    arName: 'فاس',
    lat: 34.0181,
    lng: -5.0078,
    neighborhoods: [
      'Ville Nouvelle',
      'Agdal',
      'Narjiss',
      'Route Immouzer',
      'Fes El Bali',
      'Saiss',
      'Atlas',
      'Bensouda',
      'Mont Fleuri',
      'Oued Fes',
    ],
  },
  {
    name: 'Agadir',
    frName: 'Agadir',
    arName: 'أكادير',
    lat: 30.4278,
    lng: -9.5981,
    neighborhoods: [
      'Talborjt',
      'Founty',
      'Sonaba',
      'Marina',
      'Hay Mohammadi',
      'Salam',
      'Dakhla',
      'Anza',
      'Bensergao',
      'Tilila',
      'Taghazout',
    ],
  },
  {
    name: 'Meknes',
    frName: 'Meknès',
    arName: 'مكناس',
    lat: 33.8935,
    lng: -5.5473,
    neighborhoods: ['Hamria', 'Marjane', 'Zitoune', 'Ville Nouvelle', 'Medina', 'Bassatine', 'Belle Vue', 'Toulal'],
  },
  {
    name: 'Kenitra',
    frName: 'Kénitra',
    arName: 'القنيطرة',
    lat: 34.261,
    lng: -6.5802,
    neighborhoods: ['Centre Ville', 'Mehdia', 'Ouled Oujih', 'Mimosa', 'Ville Haute', 'Bir Rami', 'Saknia'],
  },
  {
    name: 'Mohammedia',
    frName: 'Mohammédia',
    arName: 'المحمدية',
    lat: 33.6861,
    lng: -7.383,
    neighborhoods: ['Parc', 'Monica', 'Alia', 'Kasbah', 'El Mansouria', 'Centre Ville', 'Mimosa'],
  },
  {
    name: 'Oujda',
    frName: 'Oujda',
    arName: 'وجدة',
    lat: 34.6814,
    lng: -1.9086,
    neighborhoods: ['Centre Ville', 'Lazaret', 'Hay Al Qods', 'Sidi Yahya', 'Angad', 'Boulevard Mohammed V'],
  },
  {
    name: 'Tetouan',
    frName: 'Tétouan',
    arName: 'تطوان',
    lat: 35.5889,
    lng: -5.3626,
    neighborhoods: ['Centre Ville', 'Ensanche', 'Martil', 'Mdiq', 'Cabo Negro', 'Medina', 'Touilaa', 'Wilaya'],
  },
  {
    name: 'Nador',
    frName: 'Nador',
    arName: 'الناظور',
    lat: 35.1681,
    lng: -2.9335,
    neighborhoods: ['Corniche', 'Centre Ville', 'Al Aaroui', 'Selouane', 'Beni Ansar', 'Hay Al Matar'],
  },
  {
    name: 'El Jadida',
    frName: 'El Jadida',
    arName: 'الجديدة',
    lat: 33.2316,
    lng: -8.5007,
    neighborhoods: ['Centre Ville', 'Sidi Bouzid', 'Mazagan', 'Medina', 'Plateau', 'Haouzia'],
  },
  {
    name: 'Safi',
    frName: 'Safi',
    arName: 'آسفي',
    lat: 32.2994,
    lng: -9.2372,
    neighborhoods: ['Centre Ville', 'Plateau', 'Sidi Bouzid', 'Medina', 'Biada', 'Azib Derai'],
  },
  {
    name: 'Beni Mellal',
    frName: 'Béni Mellal',
    arName: 'بني ملال',
    lat: 32.3373,
    lng: -6.3498,
    neighborhoods: ['Centre Ville', 'Ain Asserdoun', 'Hay Atlas', 'Takaddoum', 'Mghila', 'Ouled Hamdane'],
  },
  {
    name: 'Khouribga',
    frName: 'Khouribga',
    arName: 'خريبكة',
    lat: 32.8811,
    lng: -6.9063,
    neighborhoods: ['Centre Ville', 'Hay Al Qods', 'Hay Essalam', 'Moulay Youssef', 'Hay Ennasr'],
  },
  {
    name: 'Settat',
    frName: 'Settat',
    arName: 'سطات',
    lat: 33.001,
    lng: -7.6166,
    neighborhoods: ['Centre Ville', 'Hay Al Amal', 'Mimosas', 'Hay Essalam', 'Kamel'],
  },
  {
    name: 'Berrechid',
    frName: 'Berrechid',
    arName: 'برشيد',
    lat: 33.2655,
    lng: -7.5875,
    neighborhoods: ['Centre Ville', 'Hay Hassani', 'Hay Riad', 'Al Mansouria'],
  },
  {
    name: 'Essaouira',
    frName: 'Essaouira',
    arName: 'الصويرة',
    lat: 31.5085,
    lng: -9.7595,
    neighborhoods: ['Medina', 'Corniche', 'Diabat', 'Sidi Kaouki', 'Borj'],
  },
  {
    name: 'Chefchaouen',
    frName: 'Chefchaouen',
    arName: 'شفشاون',
    lat: 35.1688,
    lng: -5.2636,
    neighborhoods: ['Medina', 'Ras El Ma', 'Outa El Hammam', 'Centre Ville', 'Ain Haouzi'],
  },
  {
    name: 'Al Hoceima',
    frName: 'Al Hoceïma',
    arName: 'الحسيمة',
    lat: 35.2517,
    lng: -3.9372,
    neighborhoods: ['Centre Ville', 'Quemado', 'Calabonita', 'Mirador', 'Sidi Abid'],
  },
  {
    name: 'Larache',
    frName: 'Larache',
    arName: 'العرائش',
    lat: 35.1932,
    lng: -6.1557,
    neighborhoods: ['Centre Ville', 'Medina', 'Lixus', 'Balcon Atlantique', 'Hay Al Jadid'],
  },
  {
    name: 'Khemisset',
    frName: 'Khémisset',
    arName: 'الخميسات',
    lat: 33.824,
    lng: -6.0663,
    neighborhoods: ['Centre Ville', 'Hay Al Amal', 'Sidi Gharib', 'Hay Al Massira'],
  },
  {
    name: 'Ifrane',
    frName: 'Ifrane',
    arName: 'إفران',
    lat: 33.5228,
    lng: -5.111,
    neighborhoods: ['Centre Ville', 'Al Akhawayn', 'Michlifen', 'Azrou'],
  },
  {
    name: 'Taza',
    frName: 'Taza',
    arName: 'تازة',
    lat: 34.21,
    lng: -4.01,
    neighborhoods: ['Taza Basse', 'Taza Haute', 'Al Qods', 'Massira'],
  },
  {
    name: 'Berkane',
    frName: 'Berkane',
    arName: 'بركان',
    lat: 34.92,
    lng: -2.32,
    neighborhoods: ['Centre Ville', 'Saidia', 'Bayo', 'Hay Al Mohammadi'],
  },
  {
    name: 'Ouarzazate',
    frName: 'Ouarzazate',
    arName: 'ورزازات',
    lat: 30.9335,
    lng: -6.937,
    neighborhoods: ['Centre Ville', 'Tabounte', 'Tassoumaat', 'Ait Benhaddou', 'Hay Al Mohammadi'],
  },
  {
    name: 'Errachidia',
    frName: 'Errachidia',
    arName: 'الرشيدية',
    lat: 31.9314,
    lng: -4.4266,
    neighborhoods: ['Centre Ville', 'Targa', 'Boutalamine', 'Erfoud', 'Merzouga'],
  },
  {
    name: 'Taroudant',
    frName: 'Taroudant',
    arName: 'تارودانت',
    lat: 30.4703,
    lng: -8.877,
    neighborhoods: ['Medina', 'Lastah', 'Hay Mohammadi', 'Bab Zorgan'],
  },
  {
    name: 'Tiznit',
    frName: 'Tiznit',
    arName: 'تيزنيت',
    lat: 29.6974,
    lng: -9.7316,
    neighborhoods: ['Centre Ville', 'Medina', 'Aglou', 'Hay Al Massira'],
  },
  {
    name: 'Guelmim',
    frName: 'Guelmim',
    arName: 'كلميم',
    lat: 28.987,
    lng: -10.0574,
    neighborhoods: ['Centre Ville', 'Hay Al Qods', 'Bab Sahara', 'Abaynou'],
  },
  {
    name: 'Laayoune',
    frName: 'Laâyoune',
    arName: 'العيون',
    lat: 27.1253,
    lng: -13.1625,
    neighborhoods: ['Centre Ville', 'Maatallah', 'Colomina', 'Foum El Oued', 'Hay Al Qods'],
  },
  {
    name: 'Dakhla',
    frName: 'Dakhla',
    arName: 'الداخلة',
    lat: 23.6848,
    lng: -15.9579,
    neighborhoods: ['Centre Ville', 'Dragon Lagoon', 'Foum El Bouir', 'Oum El Bouir', 'Pointe du Dragon'],
  },
];

export function getCityDisplayName(cityOrName, lang = 'en') {
  if (!cityOrName) return '';
  const cityObj =
    typeof cityOrName === 'string'
      ? MOROCCAN_CITIES.find((c) => c.name.toLowerCase() === cityOrName.trim().toLowerCase())
      : cityOrName;
  if (!cityObj) return String(cityOrName);
  if (lang === 'ar') return cityObj.arName || cityObj.name;
  if (lang === 'fr') return cityObj.frName || cityObj.name;
  return cityObj.name;
}

export function getCitySelectOptions(lang = 'en') {
  return MOROCCAN_CITIES.map((c) => ({
    value: c.name,
    label: getCityDisplayName(c, lang),
    searchTerms: `${c.name} ${c.frName || ''} ${c.arName || ''} ${c.neighborhoods.join(' ')}`,
  }));
}

export const CATEGORIES = [
  {
    id: 'Home & DIY',
    label: 'Home & DIY',
    frLabel: 'Bricolage & Maison',
    arLabel: 'المنزل والأشغال اليدوية',
    tagline: 'Drills, pressure washers, ladders & tools',
    frTagline: 'Perceuses, nettoyeurs haute pression, échelles & outils',
    arTagline: 'مثاقب كهربائية، غسالات ضغط، سلالم ومعدات منزلية',
    demandMultiplier: 0.025,
    avgSavingsPct: 82,
    imageHint: 'Power tools & home hardware',
  },
  {
    id: 'Photography & Tech',
    label: 'Photography & Tech',
    frLabel: 'Photo & Tech',
    arLabel: 'التصوير والتكنولوجيا',
    tagline: 'Mirrorless cameras, drones, lenses & laptops',
    frTagline: 'Appareils hybrides, drones, objectifs & ordinateurs',
    arTagline: 'كاميرات احترافية، طائرات درون، عدسات وحواسيب',
    demandMultiplier: 0.032,
    avgSavingsPct: 80,
    imageHint: 'Sony A7 III, DJI & MacBook gear',
  },
  {
    id: 'Leisure & Trip',
    label: 'Leisure & Trip',
    frLabel: 'Loisirs & Voyage',
    arLabel: 'الترفيه والرحلات',
    tagline: 'Atlas camping tents, roof racks & surfboards',
    frTagline: 'Tentes de camping Atlas, barres de toit & planches de surf',
    arTagline: 'خيام التخييم بالأطلس، حقائب السفر وألواح ركوب الأمواج',
    demandMultiplier: 0.028,
    avgSavingsPct: 78,
    imageHint: 'Camping & travel kits',
  },
  {
    id: 'Events & Audio',
    label: 'Events & Audio',
    frLabel: 'Événements & Audio',
    arLabel: 'المناسبات والصوتيات',
    tagline: 'JBL party speakers, 4K projectors & lighting',
    frTagline: 'Enceintes JBL PartyBox, projecteurs 4K & éclairage',
    arTagline: 'مكبرات صوت للحفلات، أجهزة عرض 4K وإضاءة احترافية',
    demandMultiplier: 0.035,
    avgSavingsPct: 84,
    imageHint: 'Audio systems & event projectors',
  },
];

export const CONDITIONS = ['New', 'Mint', 'Good', 'Fair'];

export const SUBSCRIPTION_PACKS = [
  {
    id: 'student',
    name: 'Student Pack',
    frName: 'Pack Étudiant',
    arName: 'باقة الطالب',
    monthlyPriceMad: 79,
    badge: 'Campus Favorite',
    frBadge: 'Favori Campus',
    arBadge: 'مفضل للطلبة',
    description: 'Essential study tech, presentation projectors & weekend escape gear for university students.',
    frDescription: 'Matériel d’étude, projecteurs de soutenance et équipement week-end pour étudiants.',
    arDescription: 'معدات الدراسة، أجهزة عرض التقديم ومستلزمات عطلة نهاية الأسبوع لطلبة الجامعات.',
    perks: ['2 active rentals/month included', 'Free LOOPA Delivery in Casablanca & Rabat', 'Zero security deposit up to 3,000 MAD', '2x LOOPA Points on every loop'],
    frPerks: ['2 locations actives/mois incluses', 'Livraison LOOPA gratuite à Casablanca & Rabat', 'Zéro caution jusqu’à 3 000 MAD', '2x Points LOOPA sur chaque location'],
    arPerks: ['كراءان نشطان شهرياً مشمولان', 'توصيل LOOPA مجاني في الدار البيضاء والرباط', 'بدون مبلغ ضمان حتى 3,000 درهم', 'مضاعفة نقاط LOOPA مرتين على كل كراء'],
    items: ['HD Portable Projector', 'Studio Condenser Mic', 'Scientific Graphing Kit', '2-Person Weekend Tent'],
    frItems: ['Projecteur Portable HD', 'Micro Studio Condenseur', 'Kit Calcul Scientifique', 'Tente Week-end 2 Places'],
    arItems: ['جهاز عرض HD محمول', 'ميكروفون استوديو احترافي', 'عدة علمية للطلبة', 'خيمة لشخصين'],
  },
  {
    id: 'creator',
    name: 'Creator Pack',
    frName: 'Pack Créateur',
    arName: 'باقة صانع المحتوى',
    monthlyPriceMad: 199,
    badge: 'Most Popular',
    frBadge: 'Le Plus Populaire',
    arBadge: 'الأكثر طلباً',
    description: 'Pro mirrorless camera bodies, gimbals, wireless mics & LED panels on demand.',
    frDescription: 'Boîtiers hybrides pro, stabilisateurs, micros sans fil et panneaux LED à la demande.',
    arDescription: 'كاميرات احترافية، مثبتات حركة، ميكروفونات لاسلكية وإضاءة استوديو عند الطلب.',
    perks: ['3 pro shoots/month (up to 6 days total)', 'Priority Instant Booking', 'LOOPA Protection Pro coverage', '2.5x LOOPA Points multiplier'],
    frPerks: ['3 tournages pro/mois (jusqu’à 6 jours)', 'Réservation Instantanée Prioritaire', 'Couverture LOOPA Protection Pro', 'Multiplicateur 2.5x Points LOOPA'],
    arPerks: ['3 جلسات تصوير احترافية شهرياً (حتى 6 أيام)', 'أولوية الحجز الفوري', 'تغطية حماية LOOPA Pro', 'مضاعفة نقاط LOOPA بمقدار 2.5x'],
    items: ['Sony A7 III / 24-70mm Kit', 'DJI RS3 Gimbal', 'Rode Wireless GO II', 'Aputure Amaran 200d'],
    frItems: ['Kit Sony A7 III / 24-70mm', 'Stabilisateur DJI RS3', 'Rode Wireless GO II', 'Aputure Amaran 200d'],
    arItems: ['كاميرا Sony A7 III مع عدسة 24-70mm', 'مثبت DJI RS3', 'ميكروفون Rode Wireless GO II', 'إضاءة Aputure Amaran 200d'],
  },
  {
    id: 'camping',
    name: 'Camping Pack',
    frName: 'Pack Camping',
    arName: 'باقة التخييم',
    monthlyPriceMad: 129,
    badge: 'Atlas Ready',
    frBadge: 'Prêt pour l’Atlas',
    arBadge: 'جاهز للأطلس',
    description: 'Complete Atlas & Sahara adventure kit without cluttering your Casablanca apartment.',
    frDescription: 'Kit d’aventure complet Atlas & Sahara sans encombrer votre appartement.',
    arDescription: 'عدة مغامرات متكاملة للأطلس والصحراء دون شغل مساحة في شقتك.',
    perks: ['2 weekend expeditions/month', 'Curbside courier pickup & return', 'Weather-checked gear guarantee', '+400 Bonus Points monthly'],
    frPerks: ['2 expéditions week-end/mois', 'Collecte & retour coursier à domicile', 'Matériel vérifié tout-temps', '+400 Points Bonus mensuels'],
    arPerks: ['رحلتان في عطلة نهاية الأسبوع شهرياً', 'استلام وإرجاع عبر الموزع من باب المنزل', 'معدات مفحوصة ومضمونة للطقس', '+400 نقطة إضافية شهرياً'],
    items: ['4-Season Geodesic Tent', 'Portable Solar Power Station', 'Thermal Sleeping Bags (x2)', 'Camp Stove & Lantern Kit'],
    frItems: ['Tente Géodésique 4 Saisons', 'Station Solaire Portable', 'Sacs de Couchage Thermiques (x2)', 'Réchaud & Lanterne'],
    arItems: ['خيمة 4 فصول متينة', 'محطة طاقة شمسية محمولة', 'كيسا نوم حراريان (×2)', 'موقد ومصباح تخييم'],
  },
  {
    id: 'diy',
    name: 'DIY Pack',
    frName: 'Pack Bricolage',
    arName: 'باقة الأشغال المنزلية',
    monthlyPriceMad: 99,
    badge: 'Home Upgrade',
    frBadge: 'Rénovation Maison',
    arBadge: 'تطوير المنزل',
    description: 'Bosch cordless drills, laser levels, sanders & pressure washers whenever projects arise.',
    frDescription: 'Perceuses sans fil Bosch, niveaux laser, ponceuses et Karcher selon vos projets.',
    arDescription: 'مثاقب بوش اللاسلكية، ميزان الليزر وغسالات الضغط متى احتجتها لأشغال منزلك.',
    perks: ['4 tool rentals/month', 'Same-day Casablanca Maarif/Anfa courier', 'Consumables starter kit included', '10% off LOOPA Resell buys'],
    frPerks: ['4 locations d’outils/mois', 'Coursier le jour même Casablanca Maarif/Anfa', 'Kit consommables inclus', '10% de remise sur LOOPA Resell'],
    arPerks: ['4 كراءات معدات شهرياً', 'توصيل في نفس اليوم بالدار البيضاء', 'طقم مستلزمات أولية مشمول', 'خصم 10% على مشتريات LOOPA Resell'],
    items: ['Bosch 18V Hammer Drill', 'Karcher K5 Pressure Washer', 'Laser Level & Tripod', 'Orbital Sander Kit'],
    frItems: ['Perceuse Bosch 18V', 'Nettoyeur Karcher K5', 'Niveau Laser & Trépied', 'Ponceuse Orbitale'],
    arItems: ['مثقاب Bosch 18V', 'غسالة ضغط Karcher K5', 'ميزان ليزر وحامل ثلاثي', 'جهاز صنفرة كهربائي'],
  },
];

export const LOOPA_MEMBERSHIP = {
  id: 'membership_plus',
  name: 'LOOPA Membership Plus',
  frName: 'Abonnement LOOPA Plus',
  arName: 'عضوية LOOPA بلس',
  monthlyPriceMad: 39,
  perks: [
    '15% instant discount on all rental service fees',
    '2x LOOPA Points (16 Pts per 2 MAD equivalent)',
    '2 Free LOOPA Delivery door-to-door pickups monthly',
    'Priority Verified Instant Booking access',
  ],
  frPerks: [
    '15% de réduction immédiate sur tous les frais de service',
    '2x Points LOOPA (16 Pts par tranche de 2 MAD)',
    '2 Livraisons LOOPA porte-à-porte offertes par mois',
    'Accès prioritaire à la Réservation Instantanée Vérifiée',
  ],
  arPerks: [
    'خصم فوري 15% على جميع رسوم خدمة الكراء',
    'مضاعفة نقاط LOOPA مرتين (16 نقطة لكل 2 درهم)',
    'توصيلان مجانيان من الباب إلى الباب شهرياً',
    'أولوية الوصول للحجز الفوري الموثق',
  ],
};

export function getCategoryDisplay(cat, lang = 'en') {
  if (!cat) return { label: '', tagline: '' };
  if (lang === 'fr') return { label: cat.frLabel || cat.label, tagline: cat.frTagline || cat.tagline };
  if (lang === 'ar') return { label: cat.arLabel || cat.label, tagline: cat.arTagline || cat.tagline };
  return { label: cat.label, tagline: cat.tagline };
}

export function getPackDisplay(pack, lang = 'en') {
  if (!pack) return pack;
  if (lang === 'fr') {
    return {
      ...pack,
      displayName: pack.frName || pack.name,
      displayBadge: pack.frBadge || pack.badge,
      displayDescription: pack.frDescription || pack.description,
      displayPerks: pack.frPerks || pack.perks,
      displayItems: pack.frItems || pack.items,
    };
  }
  if (lang === 'ar') {
    return {
      ...pack,
      displayName: pack.arName || pack.name,
      displayBadge: pack.arBadge || pack.badge,
      displayDescription: pack.arDescription || pack.description,
      displayPerks: pack.arPerks || pack.perks,
      displayItems: pack.arItems || pack.items,
    };
  }
  return {
    ...pack,
    displayName: pack.name,
    displayBadge: pack.badge,
    displayDescription: pack.description,
    displayPerks: pack.perks,
    displayItems: pack.items,
  };
}

export function getMembershipDisplay(mem, lang = 'en') {
  if (lang === 'fr') {
    return { ...mem, displayName: mem.frName || mem.name, displayPerks: mem.frPerks || mem.perks };
  }
  if (lang === 'ar') {
    return { ...mem, displayName: mem.arName || mem.name, displayPerks: mem.arPerks || mem.perks };
  }
  return { ...mem, displayName: mem.name, displayPerks: mem.perks };
}

export function extractMoroccanLocalDigits(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('00212')) digits = digits.slice(5);
  else if (digits.startsWith('212')) digits = digits.slice(3);
  const maxLen = digits.startsWith('0') ? 10 : 9;
  return digits.slice(0, maxLen);
}

export function normalizeMoroccanPhone(phone) {
  const local = extractMoroccanLocalDigits(phone);
  if (!local) return '';
  const withoutLeadingZero = local.startsWith('0') ? local.slice(1) : local;
  return `+212${withoutLeadingZero}`;
}

export function validateMoroccanPhone(phone) {
  const normalized = normalizeMoroccanPhone(phone);
  return /^\+212(6|7)\d{8}$/.test(normalized);
}

export function formatMAD(amount) {
  const num = Number(amount || 0);
  return `${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} MAD`;
}

export function generateOtp4() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function generateBookingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'LP-';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function computeSmartPricing({ retailValueMad = 0, category = 'Photography & Tech', condition = 'Mint' }) {
  const retail = Math.max(100, Number(retailValueMad) || 0);
  const catObj = CATEGORIES.find((c) => c.id === category) || CATEGORIES[1];
  const conditionFactor =
    condition === 'New' ? 1.1 : condition === 'Mint' ? 1.0 : condition === 'Good' ? 0.88 : 0.75;

  const dailyPriceMad = Math.max(25, Math.round((retail * catObj.demandMultiplier * conditionFactor) / 5) * 5);
  const weekendPriceMad = Math.round((dailyPriceMad * 1.75) / 5) * 5;
  const depositMad = Math.max(100, Math.round((retail * 0.25) / 50) * 50);
  const qualityScore = condition === 'New' ? 99 : condition === 'Mint' ? 96 : condition === 'Good' ? 90 : 82;

  return {
    dailyPriceMad,
    weekendPriceMad,
    depositMad,
    qualityScore,
    estimatedMonthlyIncomeMad: Math.round(dailyPriceMad * 10 * (1 - COMMISSION_RATE)),
    savingsVsBuyingPct: Math.min(92, Math.max(65, Math.round((1 - (dailyPriceMad * 3) / retail) * 100))),
  };
}

export function calculateRentalBreakdown({
  dailyPriceMad = 0,
  daysCount = 1,
  lastMinuteDiscountPct = 0,
  deliveryRequested = false,
  deliveryFeeMad = DEFAULT_DELIVERY_FEE_MAD,
  depositMad = 0,
  membershipTier = 'none',
}) {
  const safeDays = Math.max(1, Number(daysCount) || 1);
  const baseAmountMad = Number(dailyPriceMad) * safeDays;
  const discountMad = Math.round(baseAmountMad * (Number(lastMinuteDiscountPct || 0) / 100));
  const afterDiscount = Math.max(0, baseAmountMad - discountMad);
  const platformCommissionMad = Math.round(afterDiscount * COMMISSION_RATE * 100) / 100;
  const effectiveDeliveryFee = deliveryRequested
    ? (membershipTier !== 'none' ? 0 : Number(deliveryFeeMad ?? DEFAULT_DELIVERY_FEE_MAD))
    : 0;
  const totalPaidMad = Math.round((afterDiscount + effectiveDeliveryFee + Number(depositMad || 0)) * 100) / 100;
  const ownerNetPayoutMad = Math.round((afterDiscount - platformCommissionMad) * 100) / 100;
  const multiplier = membershipTier !== 'none' ? 2 : 1;
  const pointsEarned = Math.max(20, Math.round((afterDiscount / 5) * multiplier) * 4);

  return {
    daysCount: safeDays,
    baseAmountMad,
    discountMad,
    afterDiscount,
    platformCommissionMad,
    deliveryFeeMad: effectiveDeliveryFee,
    depositMad: Number(depositMad || 0),
    totalPaidMad,
    ownerNetPayoutMad,
    pointsEarned,
  };
}

export function getCityCoordinates(cityName, neighborhoodName) {
  const normalizedCity = String(cityName || '').trim().toLowerCase();
  const city =
    MOROCCAN_CITIES.find((c) => c.name.toLowerCase() === normalizedCity) || MOROCCAN_CITIES[0];
  let nIdx = city.neighborhoods.findIndex(
    (n) => n.toLowerCase() === String(neighborhoodName || '').trim().toLowerCase()
  );
  if (nIdx < 0 && neighborhoodName) {
    let hash = 0;
    const str = String(neighborhoodName).trim().toLowerCase();
    for (let i = 0; i < str.length; i += 1) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    nIdx = Math.abs(hash) % 12;
  }
  if (nIdx < 0) nIdx = 0;
  const angle = (nIdx * 137.5 * Math.PI) / 180;
  const offset = 0.008 + nIdx * 0.0025;
  return {
    lat: city.lat + Math.sin(angle) * offset,
    lng: city.lng + Math.cos(angle) * offset,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toLocalIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoLocal() {
  return toLocalIsoDate(new Date());
}

function isoToUtcMs(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function enumerateDateRange(startDateStr, endDateStr, maxDays = 90) {
  if (!ISO_DATE_RE.test(startDateStr || '') || !ISO_DATE_RE.test(endDateStr || '')) return [];
  const dates = [];
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  while (cur <= end && dates.length < maxDays) {
    dates.push(toLocalIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

export function normalizeBlockedDates(dates) {
  if (!Array.isArray(dates)) return [];
  const set = new Set();
  for (const raw of dates) {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (ISO_DATE_RE.test(val)) set.add(val);
  }
  return Array.from(set).sort();
}

export function groupBlockedDatesIntoRanges(dates) {
  const sorted = normalizeBlockedDates(dates);
  if (sorted.length === 0) return [];
  const DAY_MS = 86400000;
  const ranges = [];
  let start = sorted[0];
  let end = sorted[0];
  let days = 1;

  for (let i = 1; i < sorted.length; i++) {
    const prevMs = isoToUtcMs(end);
    const curMs = isoToUtcMs(sorted[i]);
    if (curMs - prevMs === DAY_MS) {
      end = sorted[i];
      days += 1;
    } else {
      ranges.push({ start, end, days });
      start = sorted[i];
      end = sorted[i];
      days = 1;
    }
  }
  ranges.push({ start, end, days });
  return ranges;
}

export function mergeBlockedDatePeriod(existingDates, startDateStr, endDateStr) {
  if (!ISO_DATE_RE.test(startDateStr || '')) return normalizeBlockedDates(existingDates);
  const safeEnd = ISO_DATE_RE.test(endDateStr || '') && endDateStr >= startDateStr ? endDateStr : startDateStr;
  const expanded = enumerateDateRange(startDateStr, safeEnd, 365);
  return normalizeBlockedDates([...(Array.isArray(existingDates) ? existingDates : []), ...expanded]);
}

export function removeBlockedDateRange(existingDates, startDateStr, endDateStr) {
  const toRemove = new Set(enumerateDateRange(startDateStr, endDateStr || startDateStr, 365));
  return normalizeBlockedDates(existingDates).filter((d) => !toRemove.has(d));
}

export function normalizeItemStatus(status) {
  const raw = String(status || 'available').trim().toLowerCase();
  if (raw === 'pending_approval') return 'pending_review';
  return raw;
}

/**
 * Only route edits through Admin approval when the listing was reported,
 * is under review, was previously rejected/flagged, or is already pending approval.
 * Live AVAILABLE listings stay AVAILABLE immediately.
 */
export function requiresModerationReview(status, hasActiveReport = false) {
  if (hasActiveReport) return true;
  const norm = normalizeItemStatus(status);
  return ['reported', 'under_review', 'rejected', 'changes_requested', 'pending_review'].includes(norm);
}

export function getItemStatusMeta(status, tr = (en) => en) {
  const norm = normalizeItemStatus(status);
  switch (norm) {
    case 'available':
      return {
        key: norm,
        label: tr('Available', 'Disponible', 'متاح'),
        badgeClass: 'bg-emerald-500/15 text-emerald-400',
      };
    case 'pending_review':
      return {
        key: norm,
        label: tr('Pending Approval', 'En attente d’approbation', 'بانتظار الموافقة'),
        badgeClass: 'bg-amber-500/15 text-amber-400',
      };
    case 'pending_verification':
      return {
        key: norm,
        label: tr('Pending Verification', 'Vérification CIN requise', 'بانتظار توثيق الهوية'),
        badgeClass: 'bg-amber-500/15 text-amber-400',
      };
    case 'under_review':
      return {
        key: norm,
        label: tr('Under Review', 'En cours d’examen', 'قيد المراجعة'),
        badgeClass: 'bg-amber-500/15 text-amber-400',
      };
    case 'reported':
      return {
        key: norm,
        label: tr('Reported', 'Signalé', 'مُبلّغ عنه'),
        badgeClass: 'bg-rose-500/15 text-rose-400',
      };
    case 'rejected':
      return {
        key: norm,
        label: tr('Rejected', 'Refusé', 'مرفوض'),
        badgeClass: 'bg-rose-500/15 text-rose-400',
      };
    case 'changes_requested':
      return {
        key: norm,
        label: tr('Edits Requested', 'Modifications demandées', 'تعديلات مطلوبة'),
        badgeClass: 'bg-rose-500/15 text-rose-400',
      };
    case 'maintenance':
      return {
        key: norm,
        label: tr('Paused', 'En pause', 'متوقف مؤقتاً'),
        badgeClass: 'bg-slate-500/15 text-slate-400',
      };
    case 'rented':
      return {
        key: norm,
        label: tr('Rented', 'Loué', 'مؤجر'),
        badgeClass: 'bg-sky-500/15 text-sky-400',
      };
    case 'sold':
      return {
        key: norm,
        label: tr('Sold', 'Vendu', 'مُباع'),
        badgeClass: 'bg-amber-500/15 text-amber-400',
      };
    default:
      return {
        key: norm,
        label: tr('Available', 'Disponible', 'متاح'),
        badgeClass: 'bg-slate-500/15 text-slate-400',
      };
  }
}
