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

export const CHARACTER_STYLE_PRESETS: CharacterStylePreset[] = [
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
