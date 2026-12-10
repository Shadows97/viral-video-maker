import { z } from 'zod';

export const CharacterSheetModeEnum = z.enum([
  'UNIFIED_SHEET',
  'INDIVIDUAL_PORTRAITS',
  // Legacy aliases kept for backwards compatibility with existing DB rows
  'SHEET_FRUITS_3D',
  'SHEET_PIXAR_3D',
  'CUSTOM_SHEET',
]);

export type CharacterSheetMode = z.infer<typeof CharacterSheetModeEnum>;

export const CharacterStyleIdEnum = z.enum([
  'FRUITS_SOCIAL_COUNTER',
  'CRYSTAL_GEMS_3D',
  'ELEMENTAL_ROYAL_3D',
  'FRUITS_STEAMPUNK_SKY',
  'FRUITS_GATSBY_1920',
  'FRUITS_DARK_FANTASY',
  'FRUITS_ATLANTIS_OCEAN',
  'FRUITS_ICE_KINGDOM',
  'FRUITS_PIXAR_CUTE',
  'PIXAR_HUMANS_3D',
  'CINEMATIC_REALISM',
  'ANIME_CINEMATIC',
  'CUSTOM_STYLE',
]);

export type CharacterStyleId = z.infer<typeof CharacterStyleIdEnum>;

export interface CharacterStylePreset {
  id: CharacterStyleId;
  name: string;
  category: 'Fruits & Objets 3D' | 'Styles Classiques' | 'Libre';
  badge: string;
  description: string;
  previewImage?: string;
  accentGradient: string;
  artDirectionEn: string;
  rules: string[];
  sheetBackgroundEn: string;
}

export interface ViralFormulaPreset {
  id: 'CLASSIC_DRAMA' | 'FOREHEAD_COUNTER' | 'COMPLEX_TRANSFORMATION' | 'ENCHANTED_ROYAL_TEST' | 'ADVENTURE_SURVIVAL';
  name: string;
  badge: string;
  description: string;
  recommendedStyleId: CharacterStyleId;
  scriptDirectiveFr: string;
}

export const VIRAL_FORMULA_PRESETS: ViralFormulaPreset[] = [
  {
    id: 'CLASSIC_DRAMA',
    name: 'Drame / Karma & Rédemption',
    badge: 'Classique',
    description: 'Humiliation initiale, acte de bonté concret, retournement par objet/geste déjà montré et question finale.',
    recommendedStyleId: 'FRUITS_PIXAR_CUTE',
    scriptDirectiveFr:
      'Drame. Le plan 1 est une humiliation visible. Un geste sincère est montré, pas raconté. Le retournement vient de ce geste. La dernière réplique est une question, pas la morale.',
  },
  {
    id: 'FOREHEAD_COUNTER',
    name: 'Compteur Social LED sur le Front',
    badge: 'Ultra-Viral',
    description: 'Badge LED noir et chiffres dorés sur le front (fortune €, score) dont la valeur bascule au retournement.',
    recommendedStyleId: 'FRUITS_SOCIAL_COUNTER',
    scriptDirectiveFr:
      'Compteur. Badge LED noir, chiffres dorés, valeur citée dans chaque image. Quand elle change, la nouvelle valeur est répétée sur tous les plans suivants. Ces chiffres sont les seuls glyphes. Le saut de valeur est le retournement, préparé par un geste déjà vu.',
  },
  {
    id: 'COMPLEX_TRANSFORMATION',
    name: 'Complexe Physique, Opération & Partie 2',
    badge: 'Série Partie 1/2',
    description: 'Trait moqué dès le plan 1, deux rejets concrets, opération en fondu au noir, réveil sous bandages en Partie 1.',
    recommendedStyleId: 'CRYSTAL_GEMS_3D',
    scriptDirectiveFr:
      'Transformation. Le trait moqué est visible dès le plan 1. Deux rejets concrets. L’opération est un fondu au noir (FADE_BLACK). Les bandages restent décrits sur tous les plans d’après. La partie 1 s’arrête avant de les retirer, sur une question. Les larmes seulement là.',
  },
  {
    id: 'ENCHANTED_ROYAL_TEST',
    name: 'Conte Royal & Objet Enchanté',
    badge: 'Conte Épique',
    description: 'Un artefact merveilleux rejette l’arrogant et choisit l’humble artisan après avoir été montré tôt.',
    recommendedStyleId: 'ELEMENTAL_ROYAL_3D',
    scriptDirectiveFr:
      'Conte. L’artefact est le seul prodige. On le voit rejeter l’arrogant avant de choisir l’autre. Il est montré avant de servir.',
  },
  {
    id: 'ADVENTURE_SURVIVAL',
    name: 'Aventure, Survie & Parcours',
    badge: 'Action 3D',
    description:
      'Héros avec accessoire signature, danger dès la seconde 0, 3 à 4 zones d’obstacles croissants, faux espoir puis rebondissement choc.',
    recommendedStyleId: 'PIXAR_HUMANS_3D',
    scriptDirectiveFr:
      'Aventure/Survie. Seconde 0 : danger physique immédiat (chute, poursuite, cri). Un héros unique avec un accessoire reconnaissable présent dans chaque plan. Progression à travers 3 à 4 zones reliées du même monde spectaculaire (grande verticalité, contraste lumières chaudes sur fond froid, éléments en mouvement). Escalade d’obstacles -> moment de faux espoir -> rebondissement visuel choc -> gros plan de visage sidéré -> question finale / appel Partie 2 uniquement après ce visage.',
  },
];

export const NicheIdEnum = z.enum([
  'FRUITS_DRAMA',
  'CATS_DRAMA',
  'ANIMALS_DRAMA',
  'BABIES_3D',
  'CREATURES_ORIGINAL',
  'SWEETS_FOOD',
  'HUMAN_AVATAR',
  'CARTOON_2D',
  'SURVIVAL_STORY',
  'CONSTRUCTION_TIME',
  'ORIGINAL_GAME',
  'CUSTOM_NICHE',
]);

export type NicheId = z.infer<typeof NicheIdEnum>;

export interface NichePreset {
  id: NicheId;
  labelFr: string;
  badge: string;
  shortDescFr: string;
  defaultStyleId: CharacterStyleId;
  promptInjectionFr: string;
  safetyGuardEn: string;
}

export const NICHE_PRESETS: NichePreset[] = [
  {
    id: 'FRUITS_DRAMA',
    labelFr: 'Histoires de Fruits',
    badge: 'Top Viral',
    shortDescFr: 'Fruits et légumes expressifs aux corps humains 3D — le format le plus rentable.',
    defaultStyleId: 'FRUITS_PIXAR_CUTE',
    promptInjectionFr: 'Univers de fruits et légumes anthropomorphes très reconnaissables (peau organique texturée, feuille/tige visible).',
    safetyGuardEn: 'Original invented fruit characters only. Zero real people, zero brand logos, zero copyrighted mascots.',
  },
  {
    id: 'CATS_DRAMA',
    labelFr: 'Chats & Félins',
    badge: 'Émotion',
    shortDescFr: 'Drames familiaux et sauvetages avec des chats aux robes et marques bien distinctes.',
    defaultStyleId: 'PIXAR_HUMANS_3D',
    promptInjectionFr: 'Personnages chats 3D expressifs habillés avec soin, pelages très distincts, posture bipède ou réaliste constante.',
    safetyGuardEn: 'Invented animated cats only. No real person likeness, no trademarked cartoon cats.',
  },
  {
    id: 'ANIMALS_DRAMA',
    labelFr: 'Animaux',
    badge: 'Famille',
    shortDescFr: 'Récits touchants avec chiens, loups, renards ou espèces de la forêt.',
    defaultStyleId: 'PIXAR_HUMANS_3D',
    promptInjectionFr: 'Personnages animaux expressifs 3D, parent et enfant de la même espèce, vêtements ou accessoires nets.',
    safetyGuardEn: 'Original animated animal characters only. No copyrighted Disney/Pixar character designs.',
  },
  {
    id: 'BABIES_3D',
    labelFr: 'Bébés & Enfants 3D',
    badge: 'Tendresse',
    shortDescFr: 'Contes stylisés 3D avec tout-petits fictifs (style 100 % animation, jamais réaliste).',
    defaultStyleId: 'PIXAR_HUMANS_3D',
    promptInjectionFr: 'Personnages stylisés 3D façon dessin animé évident (jamais photoréaliste), grands yeux expressifs, décors chaleureux.',
    safetyGuardEn: 'CRITICAL: Strictly stylized non-photorealistic 3D animation. NEVER depict any real child or real person likeness.',
  },
  {
    id: 'CREATURES_ORIGINAL',
    labelFr: 'Créatures & Monstres',
    badge: 'Original',
    shortDescFr: 'Créatures originales (cristaux, éléments, monstres doux) 100 % inventées.',
    defaultStyleId: 'CRYSTAL_GEMS_3D',
    promptInjectionFr: 'Créatures 100 % originales aux silhouettes et matières inédites, facilement identifiables en miniature.',
    safetyGuardEn: '100% original invented creatures. Zero Pokemon, zero Brainrot/trademarked mascots.',
  },
  {
    id: 'SWEETS_FOOD',
    labelFr: 'Gourmandises & Objets',
    badge: 'Croquant',
    shortDescFr: 'Pâtisseries, macarons, croissants ou tasses vivantes dans une boulangerie.',
    defaultStyleId: 'FRUITS_PIXAR_CUTE',
    promptInjectionFr: 'Pâtisseries ou aliments vivants 3D appétissants avec visages très expressifs et bras/jambes proportionnés.',
    safetyGuardEn: 'Original animated food characters. No brand logos, no branded wrappers or labels.',
  },
  {
    id: 'HUMAN_AVATAR',
    labelFr: 'Avatars Humains 3D',
    badge: 'Moderne',
    shortDescFr: 'Personnages humains stylisés 3D (jamais de vraie personnalité existante).',
    defaultStyleId: 'PIXAR_HUMANS_3D',
    promptInjectionFr: 'Humains 3D stylisés originaux aux visages distincts et tenues contemporaines nettes.',
    safetyGuardEn: 'Strictly fictional 3D stylized humans. Never depict real celebrities, influencers, or living individuals.',
  },
  {
    id: 'CARTOON_2D',
    labelFr: 'Dessin Animé / Anime',
    badge: '2D Cinéma',
    shortDescFr: 'Récits stylisés 2D façon film d’animation ou anime dramatique.',
    defaultStyleId: 'ANIME_CINEMATIC',
    promptInjectionFr: 'Animation 2D/anime à fort contraste dramatique, silhouettes claires, aucun texte dessiné.',
    safetyGuardEn: 'Original anime characters only. Zero Naruto/Ghibli/Disney copyrighted characters.',
  },
  {
    id: 'SURVIVAL_STORY',
    labelFr: 'Survie & Sauvetage',
    badge: 'Tension',
    shortDescFr: 'Froid extrême, tempête, abri à réparer : un geste concret sauve l’essentiel.',
    defaultStyleId: 'CINEMATIC_REALISM',
    promptInjectionFr: 'Récit de survie concret avec objets visibles (corde, feu, abri, clef), enjeu vital immédiat dès la scène 1.',
    safetyGuardEn: 'Fictional invented characters only. No real person likeness or real brand logos.',
  },
  {
    id: 'CONSTRUCTION_TIME',
    labelFr: 'Construction & Avant/Après',
    badge: 'Visuel',
    shortDescFr: 'Transformation concrète d’un lieu ou d’un atelier rejeté qui devient une merveille.',
    defaultStyleId: 'FRUITS_STEAMPUNK_SKY',
    promptInjectionFr: 'Progression visuelle étape par étape d’une construction ou réparation concrète avec outils et matériaux visibles.',
    safetyGuardEn: 'Invented characters and original workshop/tools without trademarked brand logos.',
  },
  {
    id: 'ORIGINAL_GAME',
    labelFr: 'Univers Jeu Vidéo Inventé',
    badge: 'Gaming 3D',
    shortDescFr: 'Héros de quête originaux sans jamais copier un vrai jeu protégé.',
    defaultStyleId: 'FRUITS_DARK_FANTASY',
    promptInjectionFr: 'Univers de jeu vidéo original inventé (armure, artefact, niveau) avec personnages 100 % inédits.',
    safetyGuardEn: '100% original invented game world. NEVER copy Mario, Minecraft, GTA, Roblox, or copyrighted game characters.',
  },
  {
    id: 'CUSTOM_NICHE',
    labelFr: 'Autre thème (libre)',
    badge: 'Sur mesure',
    shortDescFr: 'Décrivez librement votre univers en une phrase dans « Un détail à vous ».',
    defaultStyleId: 'CUSTOM_STYLE',
    promptInjectionFr: 'Suivre librement la niche décrite par l’utilisateur tout en gardant un seul lieu et des personnages lisibles.',
    safetyGuardEn: 'Original fictional characters only. No real people without consent, no brand logos, no copyrighted IP.',
  },
];

export function getNichePreset(id?: string | null): NichePreset {
  return NICHE_PRESETS.find((n) => n.id === id) || NICHE_PRESETS[0];
}

export const CHARACTER_STYLE_PRESETS: CharacterStylePreset[] = [
  {
    id: 'FRUITS_SOCIAL_COUNTER',
    name: 'Fruits Humains + Compteur Social LED',
    category: 'Fruits & Objets 3D',
    badge: '@dramafruit Viral',
    description:
      'Corps humains adultes habillés + têtes fruits/légumes ultra-expressives avec petit compteur numérique LED noir/or sur le front (fortune €, score).',
    accentGradient: 'from-amber-500/35 to-purple-700/35',
    artDirectionEn:
      'High-end 3D Pixar/Illumination animated drama series style (@dramafruit aesthetic), full-height proportional adult human bodies with realistic shoulders, hands, and contemporary French urban fashion (tailored coats, floral cardigans, waiter vests, business suits), topped with expressive anthropomorphic fruit and vegetable heads (grape cluster hair, glossy plum head, bell pepper, carrot with leafy top, lettuce curls) featuring a sleek small black digital LED badge on the forehead displaying glowing gold numbers/euros, cinematic warm Parisian/Lyon street & interior lighting, crisp 8K 3D textures.',
    rules: [
      'Corps humains adultes 1:1 complets et habillés + tête/peau de fruit ou légume ultra-expressive.',
      'Petit écran numérique LED noir à chiffres dorés net sur le front de chaque personnage.',
      'Prénoms signatures mémorables (Raisina, Prunito, Poivrona, Carottin, Dattino, Laitina).',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'CRYSTAL_GEMS_3D',
    name: 'Humains Cristaux & Pierres Précieuses',
    category: 'Fruits & Objets 3D',
    badge: 'Cristal 3D',
    description:
      'Personnages 3D à peau de cristal facetté translucide (topaze ambré, saphir bleu, émeraude, améthyste, opale irisée, grenat) dans des décors réalistes.',
    accentGradient: 'from-amber-400/35 to-blue-600/35',
    artDirectionEn:
      'High-budget 3D Pixar/Disney animated cinema style, stylized human characters whose entire skin and facial structure are sculpted from translucent faceted gemstones and crystals (warm amber topaz, deep royal blue sapphire, emerald green crystal with crystalline braids, purple amethyst, glossy red garnet, iridescent pearl opal) with subsurface light refraction, wearing crisp contemporary human outfits (barber apron, trench coat, doctor lab coat, casual shirt), expressive eyes and eyebrows, warm cinematic lighting.',
    rules: [
      'Peau 100 % minérale/cristalline facettée et translucide propre à chaque personnage (topaze, saphir, émeraude, améthyste, opale).',
      'Corps et vêtements humains contemporains impeccablement coupés, proportions adultes 1:1.',
      'Prénoms-cristaux mémorables (Topazito, Saphirella, Emeraudo, Amethyste).',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'ELEMENTAL_ROYAL_3D',
    name: 'Conte Royal Éléments, Métaux & Magie',
    category: 'Fruits & Objets 3D',
    badge: 'Conte 3D',
    description:
      'Héros élémentaires féeriques : artisan de cuivre, prince de lave et flammes, reine de marbre doré kintsugi, dame de nuit étoilée et enfant d’eau.',
    accentGradient: 'from-orange-500/35 to-indigo-700/35',
    artDirectionEn:
      'Enchanted 3D Disney/DreamWorks fairy-tale cinema style, full-proportioned stylized characters made of living elements and precious materials (warm brushed metallic copper artisan skin, cracked black volcanic obsidian skin with glowing magma veins and living fire hair, ivory porcelain-marble royal skin with golden kintsugi veins, deep starry night-sky cosmic blue skin with glowing constellations, translucent turquoise water skin), dressed in detailed royal tunics, capes, and artisan vests, magical moonlight & warm lantern glow.',
    rules: [
      'Chaque personnage incarne un élément/matériau distinct (cuivre, lave/feu, marbre doré, cosmos étoilé, eau translucide).',
      'Proportions humaines royales/artisanes élancées, costumes de conte riches en détails.',
      'Prénoms signatures féeriques (Cuivrino, Bresandro, Lunela, Aquarella).',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'FRUITS_STEAMPUNK_SKY',
    name: 'Fruits Steampunk & Îles Célestes',
    category: 'Fruits & Objets 3D',
    badge: 'Aventure 3D',
    description:
      'Personnages fruits hyper-détaillés (pamplemousse aviatrice, kiwi mécano, pirate avocat, sage agrume) en tenues cuir steampunk sous un ciel doré.',
    previewImage: '/styles/fruits-steampunk.jpg',
    accentGradient: 'from-amber-500/30 to-rose-600/30',
    artDirectionEn:
      'Ultra-detailed 3D animated fantasy cinema style (DreamWorks/Pixar realism), anthropomorphic fruit characters preserving each character’s fruit species from the script (or distinct fruits like grapefruit, fuzzy kiwi, bumpy avocado, citrus if unspecified) with hyper-realistic organic fruit-textured skin, expressive humanized faces (eyes, eyebrows, nose, mouth), intricate steampunk leather explorer/aviator/pirate outfits with brass goggles, embroidered botanical cloaks and belts, warm golden sky lighting, crisp textures, no text.',
    rules: [
      'Peau organique texturée comme le fruit (ex. peau de kiwi poilue, agrume brillant, avocat bosselé, pêche veloutée) avec visage expressif obligatoire.',
      'Costumes steampunk / aventuriers détaillés (cuir usé, lunettes en laiton, capes brodées de feuilles, outils).',
      'Silhouettes très variées (tailles, accessoires signatures) et noms ASCII sans accents.',
    ],
    sheetBackgroundEn: 'plain light grey studio background (or warm sky-island backdrop if scenic lineup)',
  },
  {
    id: 'FRUITS_GATSBY_1920',
    name: 'Fruits Années Folles / Cabaret 1920',
    category: 'Fruits & Objets 3D',
    badge: 'Glamour 3D',
    description:
      'Personnages fruits élégants en style Gatsby / cabaret parisien (robes pailletées, smokings, costumes rayés, plumes, velours rouge et lustres dorés).',
    previewImage: '/styles/fruits-gatsby.jpg',
    accentGradient: 'from-yellow-500/30 to-red-700/30',
    artDirectionEn:
      'Lavish 3D Pixar/Illumination animated cinema style, glamorous anthropomorphic fruit characters preserving each character’s fruit species from the script (or distinct glossy fruits like cherry, pear, green apple, orange, strawberry if unspecified) and charismatic expressive faces, dressed in 1920s Art Deco Gatsby haute couture (beaded gold flapper dresses, feather headbands, tailored tuxedos, pinstripe suits, red velvet uniforms), opulent warm chandelier lighting, rich gold and crimson palette, no text.',
    rules: [
      'Peau et tête clairement identifiables au fruit du personnage avec tige/feuille signature.',
      'Tenues Années Folles ultra-chic : paillettes dorées, smoking, chapeau/plumes, costume rayé.',
      'Éclairage chaud de gala / cabaret, expressions charismatiques et dramatiques, aucun texte.',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'FRUITS_DARK_FANTASY',
    name: 'Fruits Dark Fantasy Médiévale',
    category: 'Fruits & Objets 3D',
    badge: 'Épique Sombre',
    description:
      'Héros fruits en armures médiévales gravées, capes gothiques et bâtons magiques (guerrier grenade, elfe myrtille, colosse durian, mage figue).',
    previewImage: '/styles/fruits-dark-fantasy.jpg',
    accentGradient: 'from-purple-700/35 to-amber-700/30',
    artDirectionEn:
      'Hyper-detailed dark fantasy 3D CGI cinematic style, epic anthropomorphic fruit warriors, archers, mages and squires preserving each character’s fruit species from the script (or distinct fruits with pomegranate ruby seeds, spiky durian armor-skin, deep blueberry skin, wrinkled fig texture if unspecified), ornate weathered steel medieval armor, embroidered velvet cloaks, botanical staffs and weapons, moody warm candlelight chiaroscuro, dramatic expressive faces, no text.',
    rules: [
      'Textures de fruits intégrées de façon épique à l’anatomie du personnage.',
      'Armures médiévales gravées, capes brodées, accessoires de quête (épée, arc, bâton magique).',
      'Contraste dramatique à la bougie, silhouettes imposantes et distinctes, aucun texte.',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'FRUITS_ATLANTIS_OCEAN',
    name: 'Fruits Royaume Sous-Marin / Atlantis',
    category: 'Fruits & Objets 3D',
    badge: 'Aquatique 3D',
    description:
      'Créatures fruits royales bioluminescentes (mangoustan nacré, corail/litchi, pitaya rose, carambole, ramboutan) en armures de nacre et perles.',
    previewImage: '/styles/fruits-atlantis.jpg',
    accentGradient: 'from-cyan-500/30 to-fuchsia-600/30',
    artDirectionEn:
      'Luminous 3D fantasy cinema style, regal underwater anthropomorphic fruit characters preserving each character’s fruit species from the script (or exotic bioluminescent fruits like mangosteen, lychee, magenta dragonfruit, starfruit, rambutan if unspecified) with iridescent fruit-textured skin, pearlescent seashell armor, flowing translucent silk fins and pearl jewelry, bioluminescent turquoise and magenta aquatic light rays, ultra-crisp 3D rendering, no text.',
    rules: [
      'Peaux de fruits lumineuses et texturées fidèles à chaque personnage.',
      'Armures de nacre, perles, coraux et voiles translucides irisés.',
      'Palette turquoise bioluminescente + touches rose/or, visages expressifs nets, aucun texte.',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'FRUITS_ICE_KINGDOM',
    name: 'Fruits Royaume de Glace & Aurores',
    category: 'Fruits & Objets 3D',
    badge: 'Hivernal 3D',
    description:
      'Noblesse fruitée hivernale (canneberge royale, garde mûre givré, impératrice cristal, prince grenade, enfant myrtille) en capes de fourrure et cristal.',
    previewImage: '/styles/fruits-ice-kingdom.jpg',
    accentGradient: 'from-sky-400/30 to-indigo-700/30',
    artDirectionEn:
      'High-budget 3D Disney/Pixar winter fantasy cinema style, royal frosted anthropomorphic fruit characters preserving each character’s fruit species from the script (or winter fruits like frosted berries, blackberry, crystalline snow-fruit, pomegranate, blueberry if unspecified) with frosted sparkling fruit skin, fur-trimmed velvet robes, crystalline silver armor and snowflake crowns, glacier blue and aurora emerald lighting with warm crimson/amber accents, no text.',
    rules: [
      'Peaux fruitées givrées ou cristallines fidèles à l’espèce de chaque personnage.',
      'Manteaux brodés bordés de fourrure, armures de glace argentée, couronnes de givre, bonnets en laine.',
      'Palette bleu glacier / blanc givré avec accent chaud ciblé sur le protagoniste, aucun texte.',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'FRUITS_PIXAR_CUTE',
    name: 'Fruits 3D Pixar Mignon (Drame / Humour)',
    category: 'Fruits & Objets 3D',
    badge: 'Viral Rapide',
    description:
      'Style Pixar 3D mignon et très expressif (façon Les Fruits du Drame / Livraison) : grands yeux, textures fruitées nettes, 1 couleur d’accent chaude.',
    accentGradient: 'from-pink-500/30 to-orange-500/30',
    artDirectionEn:
      'Pixar-style 3D animation, cute and highly expressive anthropomorphic fruit and food characters preserving each character’s exact fruit species, bumpy/fuzzy/glossy organic fruit skin (never human skin, never bald), big expressive eyes and eyebrows, charming everyday or story-matched outfits and distinctive signature accessories, clean studio lighting with one warm accent color reserved for the focal protagonist, sharp vibrant rendering, no text.',
    rules: [
      '3 à 5 personnages maximum, silhouette et accessoire distinctifs chacun.',
      'Visage très expressif (yeux, sourcils, bouche), peau texturée fruit (jamais de peau humaine).',
      'Une seule couleur d’accent chaude réservée au personnage déclencheur, noms ASCII sans accents.',
    ],
    sheetBackgroundEn: 'plain light grey background',
  },
  {
    id: 'PIXAR_HUMANS_3D',
    name: 'Animation 3D Pixar (Humains & Héros)',
    category: 'Styles Classiques',
    badge: 'Pixar 3D',
    description:
      'Personnages humains ou créatures stylisés façon film Pixar/Disney, visages chaleureux très expressifs, tenues signatures mémorables.',
    accentGradient: 'from-violet-500/30 to-amber-500/30',
    artDirectionEn:
      'High-end Pixar/Disney 3D animated feature film style, endearing stylized human/creature characters with large expressive eyes, rich fabric and hair textures, memorable signature outfits and recurring props, warm cinematic three-point lighting, crisp 8K 3D render, no text.',
    rules: [
      'Personnages humains/créatures stylisés aux silhouettes immédiatement reconnaissables.',
      'Tenues signatures colorées et cohérentes d’un plan à l’autre.',
      'Éclairage chaleureux cinématographique, aucun texte.',
    ],
    sheetBackgroundEn: 'plain light grey studio background',
  },
  {
    id: 'CINEMATIC_REALISM',
    name: 'Cinématique Photoréaliste Sombre',
    category: 'Styles Classiques',
    badge: 'Thriller / Docu',
    description:
      'Rendu cinéma réaliste 35 mm, éclairage dramatique clair-obscur — idéal pour mystères, faits réels, histoire et récits psychologiques.',
    accentGradient: 'from-slate-600/40 to-zinc-800/40',
    artDirectionEn:
      'Photorealistic 35mm cinema still, ultra-detailed realistic human characters, moody dramatic chiaroscuro lighting, rich film grain, authentic period or modern costumes, intense emotional facial expressions, shallow depth of field, no text.',
    rules: [
      'Rendu film réaliste cohérent, visages détaillés et tenues crédibles.',
      'Éclairage cinématographique contrasté, aucun texte ni watermark.',
    ],
    sheetBackgroundEn: 'neutral dark grey studio backdrop',
  },
  {
    id: 'ANIME_CINEMATIC',
    name: 'Anime Cinématographique (Ghibli / Shinkai)',
    category: 'Styles Classiques',
    badge: 'Anime 2D',
    description:
      'Animation japonaise haut de gamme, traits fins, couleurs lumineuses, tenues détaillées et forte intensité dramatique.',
    accentGradient: 'from-indigo-500/30 to-rose-500/30',
    artDirectionEn:
      'High-budget Japanese theatrical anime film art style (Makoto Shinkai / Studio Ghibli quality), finely drawn expressive anime characters with crisp linework, vibrant cel-shaded colors, glowing rim lighting, distinct hairstyles and iconic outfits, no text.',
    rules: [
      'Coiffures, yeux et tenues très distincts par personnage pour une reconnaissance instantanée.',
      'Trait net, colorimétrie cinéma anime, aucun texte.',
    ],
    sheetBackgroundEn: 'clean light grey reference sheet background',
  },
  {
    id: 'CUSTOM_STYLE',
    name: 'Style 100 % Personnalisé (Prompt Libre)',
    category: 'Libre',
    badge: 'Sur mesure',
    description:
      'Décrivez librement votre propre univers visuel, matières, époque et règles de personnages — appliqué aussi bien en planche qu’en portraits individuels.',
    accentGradient: 'from-emerald-500/25 to-teal-600/25',
    artDirectionEn: '',
    rules: [
      'Décrivez le style graphique, les textures des personnages, les tenues et la palette de couleurs.',
      'Votre directive personnalisée sera appliquée à la Planche Personnages ou à chaque Portrait individuel.',
    ],
    sheetBackgroundEn: 'plain light grey background',
  },
];

export function getCharacterStylePreset(id?: string | null): CharacterStylePreset {
  return (
    CHARACTER_STYLE_PRESETS.find((p) => p.id === id) ||
    CHARACTER_STYLE_PRESETS.find((p) => p.id === 'FRUITS_PIXAR_CUTE')!
  );
}

export function isUnifiedSheetMode(mode?: string | null): boolean {
  return mode !== 'INDIVIDUAL_PORTRAITS';
}

export function stripFrenchAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Espèces fruits/légumes telles qu'elles sont écrites dans les prompts d'images (« Pomo the red apple »). */
const FRUIT_SPECIES =
  /\b(?:apple|banana|mango|pear|kiwi|strawberry|blueberry|raspberry|blackberry|cranberry|lemon|lime|grape|pineapple|cherry|peach|melon|watermelon|fig|pomegranate|durian|avocado|coconut|papaya|lychee|plum|apricot|tomato|carrot|chili pepper|anthropomorphic (?:orange|fruit)|orange (?:peel|rind|skin))\b/i;

/** L'histoire est écrite avec des personnages-fruits (au moins un plan sur deux en nomme un). */
export function isFruitStory(scenePrompts: Array<string | null | undefined>): boolean {
  const prompts = scenePrompts.filter((p): p is string => Boolean(p?.trim()));
  return prompts.length > 0 && prompts.filter((p) => FRUIT_SPECIES.test(p)).length * 2 >= prompts.length;
}

/** Un style non fruit effacerait les fruits de l'histoire (humains en cristal, humains Pixar…). */
export function styleConflictsWithStory(
  styleId: string | null | undefined,
  scenePrompts: Array<string | null | undefined>,
): boolean {
  if (!styleId || styleId === 'CUSTOM_STYLE' || styleId.startsWith('FRUITS_')) return false;
  return isFruitStory(scenePrompts);
}

/** Style réellement appliqué aux images : jamais un style qui contredit l'histoire écrite. */
export function effectiveStyleId(
  styleId: string | null | undefined,
  scenePrompts: Array<string | null | undefined>,
): CharacterStyleId {
  if (!styleId || styleConflictsWithStory(styleId, scenePrompts)) return 'FRUITS_PIXAR_CUTE';
  return styleId as CharacterStyleId;
}
