# LOOPA — Brief Design Print & Décisions UX (Step 1)

## 1. Analyse du site live & parcours utilisateur
Source inspectée : `https://loopa-henna-ten.vercel.app` (+ code source local `HomePage.jsx`, `loopaLogic.js`, `LoopaLogo.jsx`, `ZelligePattern.jsx`).
- **Parcours principal** : Chercher / Publier → Choisir les dates (Smart Calendar ou groupe) → Remise vérifiée (photos avant/après + code OTP à 4 chiffres) → Retour, libération du séquestre (escrow) & gains en points (`8 Pts = 1 MAD`).
- **Remarque technique live** : après le rendu initial de la page d’accueil, le site bascule actuellement sur un écran *Scheduled Maintenance* affichant `loopa.ma • Casablanca, Morocco` et un lien WhatsApp (`wa.me/2126350116133`, 11 chiffres — à vérifier avant impression).

## 2. Persona cible
**Étudiants & jeunes actifs (18–30 ans) au Maroc** (Casablanca en priorité : Maarif, Gauthier, Anfa, puis Rabat, Marrakech, Tanger). Temps d’attention dans la rue : **≤ 3 secondes**. Deux intentions : **louer moins cher** (caméra, perceuse, tente, sono) ou **monétiser du matériel qui dort** chez eux.

## 3. Top 3 propositions de valeur & freins utilisateurs
| Frein utilisateur (Pain Point) | Proposition de valeur LOOPA |
|---|---|
| **Prix d’achat élevé** (étudiants / projets ponctuels) | **Économisez jusqu’à 80 %** vs. l’achat neuf (dès 55–180 MAD/jour ou packs dès 79 MAD/mois). |
| **Manque de confiance & risque de casse** | **Sécurité fintech** : vérification CIN KYC, paiement en séquestre (escrow), photos d’état + code OTP 4 chiffres. |
| **Espace de stockage limité / matériel qui dort** | **Zéro encombrement & revenus** : louez à la demande ou gagnez **85 %** de chaque location (commission 15 % + `8 Pts = 1 MAD`). |

## 4. Ce qui fonctionne sur les affiches marketplace / location
- **Un seul message + un seul CTA** : le QR code est le héros d’action (sans formulaire, sans surcharge d’infos de contact sur les affiches de rue).
- **Hiérarchie visuelle en 3 secondes** : (1) Accroche courte (≤ 6–8 mots) lisible à 3 m → (2) Visuel produit/usage fort → (3) Bloc QR contrasté + URL courte de secours → (4) 3 preuves max → (5) Logo discret.
- **Test A/B rue** : 3 angles distincts pour mesurer quel déclencheur convertit le mieux via UTM : *économies* (`v1`), *revenus propriétaires* (`v2`), *confiance & lifestyle campus* (`v3`).

## 5. Direction artistique & architecture
- **Système de marque strict** : fond `#0B0D14`, surfaces `#131622`, accent corail `#FF5A5F` (+ fallback CMYK `#E05258`), dégradé rose→orange, zellige géométrique marocain extrait de `ZelligePattern.jsx` en bordure uniquement (**jamais derrière le texte**).
- **Logo réel** : icône LOOPA extraite à l’identique de `LoopaLogo.jsx`.
- **Typographie bilingue** : `Syne` (titres géométriques) + `Plus Jakarta Sans` (texte latin) + `Cairo` (arabe RTL correctement formé). Français principal, Arabe secondaire (RTL), Anglais uniquement pour le slogan `"Don’t buy it. Loop it."`.
- **Accessibilité** : contraste ≥ 4.5:1 partout, taille minimale **14 pt** sur A3 et **8 pt** sur A5, zone de sécurité **≥ 8 mm** à l’intérieur du trait de coupe (+3 mm de fond perdu et repères de coupe sur PDF).
