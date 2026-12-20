# LOOPA — Guide Imprimeur & Checklist Print (Step 3)

## 1. Spécifications des fichiers fournis (`/print/exports/`)
| Pièce | Format fini (Trim) | Format avec fond perdu (+3 mm) | Zone de sécurité | QR Code (UTM) |
|---|---|---|---|---|
| **Poster A3 principal** | 297 × 420 mm | **303 × 426 mm** | ≥ 8 mm du trim | **58 mm** (`?utm_source=poster_a3`) |
| **Poster A3 v1 (Économies)** | 297 × 420 mm | **303 × 426 mm** | ≥ 8 mm du trim | **56 mm** (`?utm_source=poster_a3_v1`) |
| **Poster A3 v2 (Revenus)** | 297 × 420 mm | **303 × 426 mm** | ≥ 8 mm du trim | **56 mm** (`?utm_source=poster_a3_v2`) |
| **Poster A3 v3 (Lifestyle)** | 297 × 420 mm | **303 × 426 mm** | ≥ 8 mm du trim | **56 mm** (`?utm_source=poster_a3_v3`) |
| **Flyer A5 recto-verso** | 148 × 210 mm | **154 × 216 mm** | ≥ 8 mm du trim | **34 mm** (`?utm_source=flyer_a5`) |

- **Repères de coupe** : tracés vectoriels `0.25 pt` placés dans les 3 mm de fond perdu à chaque coin du format fini.
- **Résolution cible 300 DPI** : A3 = `3508 × 4961 px` (trim) | A5 = `1748 × 2480 px` (trim). Logo, zellige, icônes et QR codes sont en **vectoriel SVG pur** (netteté infinie).
- **Polices** : `Syne`, `Plus Jakarta Sans`, `Cairo` (intégrées dans le PDF par Chromium/Edge). Si votre imprimeur exige des tracés vectoriels (*outline*), convertissez via Ghostscript ou Acrobat Preflight.

## 2. Conversion RGB → CMYK (Avertissement couleur)
Les navigateurs exportent les PDF en **RGB**.  
⚠️ **Attention** : le corail néon `#FF5A5F` et le dégradé rose→orange seront **légèrement plus doux / moins fluorescents** en quadrichromie CMYK (normal sur papier couché).

- **Corail écran (RGB)** : `#FF5A5F` (`R:255 G:90 B:95`)
- **Corail CMYK-safe recommandé** : **`#E05258`** → **`C:0 M:74 Y:58 K:0`** (proche famille Pantone 178 C/U)
- **Fond sombre print-safe** : `#0B0D14` → éviter le noir 400 % ; utiliser noir profond **`C:65 M:55 Y:45 K:90`** (TAC ~255 %) ou laisser le profil ICC convertir proprement.

### Commande Ghostscript (si installé sur votre poste / chez l’imprimeur)
```bash
gs -dSAFER -dBATCH -dNOPAUSE \
  -sDEVICE=pdfwrite \
  -sColorConversionStrategy=CMYK \
  -dProcessColorModel=/DeviceCMYK \
  -sOutputICCProfile=ISOcoated_v2_300_eci.icc \
  -dPDFSETTINGS=/prepress \
  -dNoOutputFonts \
  -sOutputFile=poster-a3-CMYK.pdf \
  poster-a3-print.pdf
```
Alternative sans CLI : **Adobe Acrobat Pro → Preflight → Convert to PDF/X-4 (CMYK Coated FOGRA39)** ou **Scribus** (Import PDF → Profil CMYK `ISO Coated v2`).

## 3. Checklist papier, finition & quantités (Casablanca)
- **A3 Poster** : couché **170 g satiné (silk)** (ou 200 g pour affichage vitrine), finition **mat doux** anti-reflet (préserve la lisibilité du QR sous les néons/soleil). Quantité test A/B conseillée : **25 ex. par variante (100 au total)** avant réimpression du gagnant.
- **A5 Flyer recto-verso** : couché **135–170 g satiné ou mat**, impression recto-verso **tête-bêche désactivée (bord long)**. Quantité lancement campus : **500–1 000 ex.**
- **Test avant tirage** : imprimer 1 épreuve test de chaque pièce, scanner chaque QR à **1 m (A3)** et **25 cm (A5)** avec iOS et Android, puis valider la découpe sur les repères.
- **À vérifier avant tirage final** : remplacer les placeholders entre crochets sur le verso du Flyer A5 (`[+212 6XX XX XX XX]`, `[@loopa.ma]`, `[hello@loopa.ma]`) et confirmer le domaine final (`loopa-henna-ten.vercel.app` vs `loopa.ma`).
