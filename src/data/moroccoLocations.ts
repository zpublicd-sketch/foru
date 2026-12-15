export type SupportedLang = 'en' | 'fr' | 'ar';

export interface LocalizedNeighborhood {
  id: string;
  name_en: string;
  name_fr: string;
  name_ar: string;
  center_lat: number;
  center_lng: number;
}

export interface LocalizedCity {
  id: string;
  name_en: string;
  name_fr: string;
  name_ar: string;
  center_lat: number;
  center_lng: number;
  neighborhoods: LocalizedNeighborhood[];
}

function slugifyId(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// Comprehensive Arabic & French translations for Moroccan neighborhoods
const NEIGHBORHOOD_AR_MAP: Record<string, string> = {
  Maarif: 'المعاريف',
  Anfa: 'أنفا',
  Gauthier: 'غوتيي',
  'Ain Diab': 'عين الذئاب',
  Bourgogne: 'بوركون',
  'Twin Center': 'توين سنتر',
  'Sidi Maarouf': 'سيدي معروف',
  Racine: 'راسين',
  California: 'كاليفورنيا',
  Oasis: 'الوازيس',
  'Hay Hassani': 'الحي الحسني',
  '2 Mars': '2 مارس',
  Habous: 'الحبوس',
  Belvedere: 'بلفدير',
  'Ain Sebaa': 'عين السبع',
  'Sidi Moumen': 'سيدي مومن',
  'Sidi Othmane': 'سيدي عثمان',
  Bernoussi: 'البرنوصي',
  Oulfa: 'الألفة',
  Bouskoura: 'بوسكورة',
  'Dar Bouazza': 'دار بوعزة',
  'Mers Sultan': 'مرس السلطان',
  'C.I.L': 'سي إ إل',
  Palmier: 'بالميي',
  Agdal: 'أكدال',
  Hassan: 'حسان',
  'Hay Riad': 'حي الرياض',
  Souissi: 'السويسي',
  Ocean: 'المحيط',
  Medina: 'المدينة القديمة',
  'Les Orangers': 'الليمون',
  'Hay Nahda': 'حي النهضة',
  'Yacoub El Mansour': 'يعقوب المنصور',
  Akkari: 'العكاري',
  Aviation: 'الطيران',
  Takaddoum: 'التقدم',
  'Sala Al Jadida': 'سلا الجديدة',
  Tabriquet: 'تابريكت',
  Bettana: 'بطانة',
  'Hay Karima': 'حي كريمة',
  Laayayda: 'العيايدة',
  'Marina Bouregreg': 'مارينا أبي رقراق',
  Harhoura: 'الهرهورة',
  Wifak: 'الوفاق',
  Massira: 'المسيرة',
  'Centre Ville': 'وسط المدينة',
  'Ain Atiq': 'عين عتيق',
  'Skhirat Plage': 'شاطئ الصخيرات',
  Gueliz: 'جليز',
  Hivernage: 'إيفرناج',
  Palmeraie: 'النخيل',
  Targa: 'تاركة',
  'Sidi Ghanem': 'سيدي غانم',
  Daoudiate: 'الداوديات',
  Semlalia: 'السملالية',
  Mhamid: 'المحاميد',
  Amelkis: 'أملكيس',
  Ourika: 'أوريكا',
  Malabata: 'ملاباطا',
  Iberia: 'إيبيريا',
  Marshan: 'مرشان',
  Boukhalef: 'بوخالف',
  'Val Fleuri': 'فال فلوري',
  Castilla: 'كاستيا',
  Mesnana: 'مسنانة',
  'Beni Makada': 'بني مكادة',
  Gzenaya: 'كزناية',
  'Cap Spartel': 'رأس سبارطيل',
  'Ville Nouvelle': 'المدينة الجديدة',
  Narjiss: 'النرجس',
  'Route Immouzer': 'طريق إيموزار',
  'Fes El Bali': 'فاس البالي',
  Saiss: 'سايس',
  Atlas: 'الأطلس',
  Bensouda: 'بنسودة',
  'Mont Fleuri': 'مون فلوري',
  'Oued Fes': 'وادي فاس',
  Talborjt: 'تالبرجت',
  Founty: 'فونتي',
  Sonaba: 'صونابا',
  Marina: 'المارينا',
  'Hay Mohammadi': 'الحي المحمدي',
  Salam: 'السلام',
  Dakhla: 'الداخلة',
  Anza: 'أنزا',
  Bensergao: 'بنسركاو',
  Tilila: 'تليلا',
  Taghazout: 'تاغازوت',
  Hamria: 'حمرية',
  Marjane: 'مرجان',
  Zitoune: 'الزيتون',
  Bassatine: 'البساتين',
  'Belle Vue': 'بيل في',
  Toulal: 'تولال',
  Mehdia: 'المهدية',
  'Ouled Oujih': 'أولاد أوجيه',
  Mimosa: 'ميموزا',
  'Ville Haute': 'المدينة العليا',
  'Bir Rami': 'بئر الرامي',
  Saknia: 'الساكنية',
  Parc: 'المنتزه',
  Monica: 'مونيكا',
  Alia: 'العالية',
  Kasbah: 'القصبة',
  'El Mansouria': 'المنصورية',
  Lazaret: 'لازاري',
  'Hay Al Qods': 'حي القدس',
  'Sidi Yahya': 'سيدي يحيى',
  Angad: 'أنكاد',
  'Boulevard Mohammed V': 'شارع محمد الخامس',
  Ensanche: 'إنسانتشي',
  Martil: 'مارتيل',
  Mdiq: 'المضيق',
  'Cabo Negro': 'كابو نيغرو',
  Touilaa: 'طويلعة',
  Wilaya: 'الولاية',
  Corniche: 'الكورنيش',
  'Al Aaroui': 'العروي',
  Selouane: 'سلوان',
  'Beni Ansar': 'بني أنصار',
  'Hay Al Matar': 'حي المطار',
  'Sidi Bouzid': 'سيدي بوزيد',
  Mazagan: 'مازاغان',
  Plateau: 'الهضبة',
  Haouzia: 'الحوزية',
  Biada: 'بياضة',
  'Azib Derai': 'عزيب الدرعي',
  'Ain Asserdoun': 'عين أسردون',
  'Hay Atlas': 'حي الأطلس',
  Mghila: 'مغيلة',
  'Ouled Hamdane': 'أولاد حمدان',
  'Hay Essalam': 'حي السلام',
  'Moulay Youssef': 'مولاي يوسف',
  'Hay Ennasr': 'حي النصر',
  'Hay Al Amal': 'حي الأمل',
  Mimosas: 'الميموزا',
  Kamel: 'كامل',
  'Al Mansouria': 'المنصورية',
  Diabat: 'ديابات',
  'Sidi Kaouki': 'سيدي كاوكي',
  Borj: 'البرج',
  'Ras El Ma': 'رأس الماء',
  'Outa El Hammam': 'وطاء الحمام',
  'Ain Haouzi': 'عين حوزي',
  Quemado: 'كيمادو',
  Calabonita: 'كالابونيتا',
  Mirador: 'ميرادور',
  'Sidi Abid': 'سيدي عابد',
  Lixus: 'ليكسوس',
  'Balcon Atlantique': 'الشرفة الأطلسية',
  'Hay Al Jadid': 'الحي الجديد',
  'Sidi Gharib': 'سيدي غريب',
  'Hay Al Massira': 'حي المسيرة',
  'Al Akhawayn': 'الأخوين',
  Michlifen: 'ميشليفن',
  Azrou: 'أزرو',
  'Taza Basse': 'تازة السفلى',
  'Taza Haute': 'تازة العليا',
  'Al Qods': 'القدس',
  Saidia: 'السعيدية',
  Bayo: 'بايو',
  'Hay Al Mohammadi': 'الحي المحمدي',
  Tabounte: 'تابونت',
  Tassoumaat: 'تاسومات',
  'Ait Benhaddou': 'آيت بن حدو',
  Boutalamine: 'بوتالمين',
  Erfoud: 'أرفود',
  Merzouga: 'مرزوكة',
  Lastah: 'الأسطاح',
  'Bab Zorgan': 'باب الزركان',
  Aglou: 'أكلو',
  'Bab Sahara': 'باب الصحراء',
  Abaynou: 'أباينو',
  Maatallah: 'معطى الله',
  Colomina: 'كولومينا',
  'Foum El Oued': 'فم الواد',
  'Oum El Banine': 'أم البنين',
  'Hay Al Salam': 'حي السلام',
};

const NEIGHBORHOOD_FR_MAP: Record<string, string> = {
  Maarif: 'Maârif',
  'Ain Diab': 'Aïn Diab',
  'Ain Sebaa': 'Aïn Sebaâ',
  Belvedere: 'Belvédère',
  Ocean: 'Océan',
  Medina: 'Médina',
  Gueliz: 'Guéliz',
  'Fes El Bali': 'Fès El Bali',
  Saiss: 'Saïss',
  Mdiq: "M'diq",
  'Ain Asserdoun': 'Aïn Asserdoun',
  'Ras El Ma': 'Ras El Ma',
  'Ain Haouzi': 'Aïn Haouzi',
  Saidia: 'Saïdia',
};

const EXACT_NEIGHBORHOOD_COORDS: Record<string, [number, number]> = {
  'casablanca:maarif': [33.5844, -7.6327],
  'casablanca:anfa': [33.5919, -7.6615],
  'casablanca:gauthier': [33.5897, -7.6248],
  'casablanca:ain_diab': [33.5965, -7.6745],
  'casablanca:bourgogne': [33.5989, -7.6382],
  'casablanca:twin_center': [33.5867, -7.6321],
  'casablanca:sidi_maarouf': [33.5326, -7.6416],
  'casablanca:racine': [33.5891, -7.6382],
  'casablanca:california': [33.5482, -7.6258],
  'casablanca:oasis': [33.5625, -7.6311],
  'casablanca:hay_hassani': [33.5558, -7.6656],
  'casablanca:2_mars': [33.5745, -7.6132],
  'casablanca:habous': [33.5784, -7.6054],
  'casablanca:belvedere': [33.5914, -7.5947],
  'casablanca:ain_sebaa': [33.6122, -7.5356],
  'casablanca:sidi_moumen': [33.5886, -7.5236],
  'casablanca:sidi_othmane': [33.5539, -7.5622],
  'casablanca:bernoussi': [33.6114, -7.5082],
  'casablanca:oulfa': [33.5535, -7.6742],
  'casablanca:bouskoura': [33.4489, -7.6486],
  'casablanca:dar_bouazza': [33.5249, -7.8226],
  'casablanca:mers_sultan': [33.5818, -7.6097],
  'casablanca:c_i_l': [33.5681, -7.6494],
  'casablanca:palmier': [33.5809, -7.6248],
  'rabat:agdal': [34.0007, -6.848],
  'rabat:hassan': [34.0229, -6.8266],
  'rabat:hay_riad': [33.9625, -6.8685],
  'rabat:souissi': [33.9781, -6.8292],
  'rabat:ocean': [34.0226, -6.8492],
  'rabat:hay_nahda': [33.9806, -6.8228],
  'sale:sala_al_jadida': [33.9985, -6.7376],
  'temara:harhoura': [33.9372, -6.9422],
  'marrakech:gueliz': [31.6347, -8.0089],
  'marrakech:hivernage': [31.6225, -8.0061],
  'marrakech:medina': [31.6295, -7.9811],
  'marrakech:palmeraie': [31.6708, -7.9589],
  'marrakech:targa': [31.6461, -8.0462],
  'marrakech:sidi_ghanem': [31.6756, -8.0274],
  'tangier:malabata': [35.7768, -5.774],
  'tangier:centre_ville': [35.7806, -5.8136],
  'tangier:iberia': [35.7834, -5.8211],
  'tangier:marshan': [35.7903, -5.8224],
  'tangier:boukhalef': [35.7364, -5.8938],
  'tangier:val_fleuri': [35.7685, -5.8068],
  'fes:ville_nouvelle': [34.0331, -5.0003],
  'fes:narjiss': [34.0082, -4.9835],
  'fes:route_immouzer': [33.9978, -5.0056],
  'fes:fes_el_bali': [34.0617, -4.9778],
  'agadir:talborjt': [30.4222, -9.5936],
  'agadir:founty': [30.4024, -9.5964],
  'agadir:sonaba': [30.4046, -9.5912],
  'agadir:marina': [30.4296, -9.6122],
  'agadir:taghazout': [30.5426, -9.7112],
  'el_jadida:sidi_bouzid': [33.2292, -8.5453],
  'el_jadida:mazagan': [33.2446, -8.4426],
  'tetouan:martil': [35.6166, -5.2752],
  'tetouan:mdiq': [35.6858, -5.3253],
  'chefchaouen:ras_el_ma': [35.1699, -5.2572],
};

function makeNeighborhood(
  cityId: string,
  nameEn: string,
  cityLat: number,
  cityLng: number,
  idx: number
): LocalizedNeighborhood {
  const nId = slugifyId(nameEn);
  const exact = EXACT_NEIGHBORHOOD_COORDS[`${cityId}:${nId}`];
  // Deterministic gentle offset around city center for secondary neighborhoods
  const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
  const dist = 0.008 + (idx % 4) * 0.004;
  return {
    id: nId,
    name_en: nameEn,
    name_fr: NEIGHBORHOOD_FR_MAP[nameEn] || nameEn,
    name_ar: NEIGHBORHOOD_AR_MAP[nameEn] || nameEn,
    center_lat: exact ? exact[0] : Number((cityLat + Math.cos(angle) * dist).toFixed(4)),
    center_lng: exact ? exact[1] : Number((cityLng + Math.sin(angle) * dist).toFixed(4)),
  };
}

function buildCity(
  name_en: string,
  name_fr: string,
  name_ar: string,
  center_lat: number,
  center_lng: number,
  neighborhoodsEn: string[]
): LocalizedCity {
  const id = slugifyId(name_en);
  return {
    id,
    name_en,
    name_fr,
    name_ar,
    center_lat,
    center_lng,
    neighborhoods: neighborhoodsEn.map((n, idx) =>
      makeNeighborhood(id, n, center_lat, center_lng, idx)
    ),
  };
}

export const MOROCCO_LOCATIONS: LocalizedCity[] = [
  buildCity('Casablanca', 'Casablanca', 'الدار البيضاء', 33.5731, -7.5898, [
    'Maarif', 'Anfa', 'Gauthier', 'Ain Diab', 'Bourgogne', 'Twin Center', 'Sidi Maarouf',
    'Racine', 'California', 'Oasis', 'Hay Hassani', '2 Mars', 'Habous', 'Belvedere',
    'Ain Sebaa', 'Sidi Moumen', 'Sidi Othmane', 'Bernoussi', 'Oulfa', 'Bouskoura',
    'Dar Bouazza', 'Mers Sultan', 'C.I.L', 'Palmier',
  ]),
  buildCity('Rabat', 'Rabat', 'الرباط', 34.0209, -6.8416, [
    'Agdal', 'Hassan', 'Hay Riad', 'Souissi', 'Ocean', 'Medina', 'Les Orangers',
    'Hay Nahda', 'Yacoub El Mansour', 'Akkari', 'Aviation', 'Takaddoum',
  ]),
  buildCity('Sale', 'Salé', 'سلا', 34.0531, -6.7985, [
    'Sala Al Jadida', 'Tabriquet', 'Bettana', 'Hay Karima', 'Laayayda', 'Marina Bouregreg', 'Medina',
  ]),
  buildCity('Temara', 'Témara', 'تمارة', 33.9287, -6.9066, [
    'Harhoura', 'Wifak', 'Massira', 'Centre Ville', 'Ain Atiq', 'Skhirat Plage',
  ]),
  buildCity('Marrakech', 'Marrakech', 'مراكش', 31.6295, -7.9811, [
    'Gueliz', 'Hivernage', 'Medina', 'Palmeraie', 'Targa', 'Sidi Ghanem',
    'Daoudiate', 'Semlalia', 'Agdal', 'Mhamid', 'Massira', 'Amelkis', 'Ourika',
  ]),
  buildCity('Tangier', 'Tanger', 'طنجة', 35.7595, -5.834, [
    'Malabata', 'Centre Ville', 'Iberia', 'Marshan', 'Boukhalef', 'Medina',
    'Val Fleuri', 'Castilla', 'Mesnana', 'Beni Makada', 'Gzenaya', 'Cap Spartel',
  ]),
  buildCity('Fes', 'Fès', 'فاس', 34.0181, -5.0078, [
    'Ville Nouvelle', 'Agdal', 'Narjiss', 'Route Immouzer', 'Fes El Bali',
    'Saiss', 'Atlas', 'Bensouda', 'Mont Fleuri', 'Oued Fes',
  ]),
  buildCity('Agadir', 'Agadir', 'أكادير', 30.4278, -9.5981, [
    'Talborjt', 'Founty', 'Sonaba', 'Marina', 'Hay Mohammadi', 'Salam',
    'Dakhla', 'Anza', 'Bensergao', 'Tilila', 'Taghazout',
  ]),
  buildCity('Meknes', 'Meknès', 'مكناس', 33.8935, -5.5473, [
    'Hamria', 'Marjane', 'Zitoune', 'Ville Nouvelle', 'Medina', 'Bassatine', 'Belle Vue', 'Toulal',
  ]),
  buildCity('Kenitra', 'Kénitra', 'القنيطرة', 34.261, -6.5802, [
    'Centre Ville', 'Mehdia', 'Ouled Oujih', 'Mimosa', 'Ville Haute', 'Bir Rami', 'Saknia',
  ]),
  buildCity('Mohammedia', 'Mohammédia', 'المحمدية', 33.6861, -7.383, [
    'Parc', 'Monica', 'Alia', 'Kasbah', 'El Mansouria', 'Centre Ville', 'Mimosa',
  ]),
  buildCity('Oujda', 'Oujda', 'وجدة', 34.6814, -1.9086, [
    'Centre Ville', 'Lazaret', 'Hay Al Qods', 'Sidi Yahya', 'Angad', 'Boulevard Mohammed V',
  ]),
  buildCity('Tetouan', 'Tétouan', 'تطوان', 35.5889, -5.3626, [
    'Centre Ville', 'Ensanche', 'Martil', 'Mdiq', 'Cabo Negro', 'Medina', 'Touilaa', 'Wilaya',
  ]),
  buildCity('Nador', 'Nador', 'الناظور', 35.1681, -2.9335, [
    'Corniche', 'Centre Ville', 'Al Aaroui', 'Selouane', 'Beni Ansar', 'Hay Al Matar',
  ]),
  buildCity('El Jadida', 'El Jadida', 'الجديدة', 33.2316, -8.5007, [
    'Centre Ville', 'Sidi Bouzid', 'Mazagan', 'Medina', 'Plateau', 'Haouzia',
  ]),
  buildCity('Safi', 'Safi', 'آسفي', 32.2994, -9.2372, [
    'Centre Ville', 'Plateau', 'Sidi Bouzid', 'Medina', 'Biada', 'Azib Derai',
  ]),
  buildCity('Beni Mellal', 'Béni Mellal', 'بني ملال', 32.3373, -6.3498, [
    'Centre Ville', 'Ain Asserdoun', 'Hay Atlas', 'Takaddoum', 'Mghila', 'Ouled Hamdane',
  ]),
  buildCity('Khouribga', 'Khouribga', 'خريبكة', 32.8811, -6.9063, [
    'Centre Ville', 'Hay Al Qods', 'Hay Essalam', 'Moulay Youssef', 'Hay Ennasr',
  ]),
  buildCity('Settat', 'Settat', 'سطات', 33.001, -7.6166, [
    'Centre Ville', 'Hay Al Amal', 'Mimosas', 'Hay Essalam', 'Kamel',
  ]),
  buildCity('Berrechid', 'Berrechid', 'برشيد', 33.2655, -7.5875, [
    'Centre Ville', 'Hay Hassani', 'Hay Riad', 'Al Mansouria',
  ]),
  buildCity('Essaouira', 'Essaouira', 'الصويرة', 31.5085, -9.7595, [
    'Medina', 'Corniche', 'Diabat', 'Sidi Kaouki', 'Borj',
  ]),
  buildCity('Chefchaouen', 'Chefchaouen', 'شفشاون', 35.1688, -5.2636, [
    'Medina', 'Ras El Ma', 'Outa El Hammam', 'Centre Ville', 'Ain Haouzi',
  ]),
  buildCity('Al Hoceima', 'Al Hoceïma', 'الحسيمة', 35.2517, -3.9372, [
    'Centre Ville', 'Quemado', 'Calabonita', 'Mirador', 'Sidi Abid',
  ]),
  buildCity('Larache', 'Larache', 'العرائش', 35.1932, -6.1557, [
    'Centre Ville', 'Medina', 'Lixus', 'Balcon Atlantique', 'Hay Al Jadid',
  ]),
  buildCity('Khemisset', 'Khémisset', 'الخميسات', 33.824, -6.0663, [
    'Centre Ville', 'Hay Al Amal', 'Sidi Gharib', 'Hay Al Massira',
  ]),
  buildCity('Ifrane', 'Ifrane', 'إفران', 33.5228, -5.111, [
    'Centre Ville', 'Al Akhawayn', 'Michlifen', 'Azrou',
  ]),
  buildCity('Taza', 'Taza', 'تازة', 34.21, -4.01, [
    'Taza Basse', 'Taza Haute', 'Al Qods', 'Massira',
  ]),
  buildCity('Berkane', 'Berkane', 'بركان', 34.92, -2.32, [
    'Centre Ville', 'Saidia', 'Bayo', 'Hay Al Mohammadi',
  ]),
  buildCity('Ouarzazate', 'Ouarzazate', 'ورزازات', 30.9335, -6.937, [
    'Centre Ville', 'Tabounte', 'Tassoumaat', 'Ait Benhaddou', 'Hay Al Mohammadi',
  ]),
  buildCity('Errachidia', 'Errachidia', 'الرشيدية', 31.9314, -4.4266, [
    'Centre Ville', 'Targa', 'Boutalamine', 'Erfoud', 'Merzouga',
  ]),
  buildCity('Taroudant', 'Taroudant', 'تارودانت', 30.4703, -8.877, [
    'Medina', 'Lastah', 'Hay Mohammadi', 'Bab Zorgan',
  ]),
  buildCity('Tiznit', 'Tiznit', 'تيزنيت', 29.6974, -9.7316, [
    'Centre Ville', 'Medina', 'Aglou', 'Hay Al Massira',
  ]),
  buildCity('Guelmim', 'Guelmim', 'كلميم', 28.987, -10.0574, [
    'Centre Ville', 'Hay Al Qods', 'Bab Sahara', 'Abaynou',
  ]),
  buildCity('Laayoune', 'Laâyoune', 'العيون', 27.1253, -13.1625, [
    'Centre Ville', 'Maatallah', 'Colomina', 'Foum El Oued', 'Hay Al Qods',
  ]),
  buildCity('Dakhla', 'Dakhla', 'الداخلة', 23.6848, -15.957, [
    'Centre Ville', 'Corniche', 'Oum El Banine', 'Hay Al Salam',
  ]),
];

export function findCityByNameOrId(cityNameOrId: string): LocalizedCity {
  const needle = slugifyId(cityNameOrId || '');
  return (
    MOROCCO_LOCATIONS.find(
      (c) =>
        c.id === needle ||
        slugifyId(c.name_en) === needle ||
        slugifyId(c.name_fr) === needle ||
        c.name_ar === cityNameOrId
    ) || MOROCCO_LOCATIONS[0]
  );
}

export function findNeighborhood(city: LocalizedCity, neighborhoodNameOrId: string): LocalizedNeighborhood {
  const needle = slugifyId(neighborhoodNameOrId || '');
  return (
    city.neighborhoods.find(
      (n) =>
        n.id === needle ||
        slugifyId(n.name_en) === needle ||
        slugifyId(n.name_fr) === needle ||
        n.name_ar === neighborhoodNameOrId
    ) || city.neighborhoods[0]
  );
}

export function getLocalizedCityName(city: LocalizedCity, lang: SupportedLang): string {
  return lang === 'ar' ? city.name_ar : lang === 'fr' ? city.name_fr : city.name_en;
}

export function getLocalizedNeighborhoodName(n: LocalizedNeighborhood, lang: SupportedLang): string {
  return lang === 'ar' ? n.name_ar : lang === 'fr' ? n.name_fr : n.name_en;
}
