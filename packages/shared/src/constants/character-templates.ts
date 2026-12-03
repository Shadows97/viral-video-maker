import { z } from 'zod';

export const CharacterSheetModeEnum = z.enum([
  'SHEET_FRUITS_3D',
  'SHEET_PIXAR_3D',
  'CUSTOM_SHEET',
  'INDIVIDUAL_PORTRAITS',
]);

export type CharacterSheetMode = z.infer<typeof CharacterSheetModeEnum>;

export const FRUITS_DRAMA_EXAMPLE_PROMPT = `Create an image: a character reference sheet, vertical 9:16, plain light grey background, Pixar-style 3D, cute but expressive, full-body front view, 5 characters in two rows with equal proportions, no text. (1) Framboise: a young woman raspberry fruit character, red bumpy raspberry skin, white knitted bonnet with a pompom, midnight-blue winter coat, fur-lined boots, big determined eyes. (2) Piment: a polite red chili pepper man, slightly steaming, tight black suit with a bow tie, small orange glow around his hands, shy smile. (3) Cedric: a smug coconut man, brown hairy coconut head, white tuxedo, smirk. (4) Perle: a bride pear made of translucent ice crystal, pale green-blue, crystal wedding dress and tiara, kind eyes. (5) Maitre Glacon: a stiff butler made of clear ice cubes, silver livery, white gloves, stern face. Same characters must be reusable, clear distinct silhouettes, ice palace colour palette (glacier blue and white) with a warm orange accent only on Piment.`;

export interface CharacterSheetTemplateMeta {
  id: CharacterSheetMode;
  title: string;
  badge: string;
  description: string;
  rules: string[];
  reusablePattern: string;
  examplePrompt?: string;
}

export const CHARACTER_SHEET_TEMPLATES: Record<CharacterSheetMode, CharacterSheetTemplateMeta> = {
  SHEET_FRUITS_3D: {
    id: 'SHEET_FRUITS_3D',
    title: 'Planche 3D Fruits / Objets',
    badge: 'Recommandé Viral',
    description:
      '1 seule planche 9:16 ultra-cohérente (style Les Fruits du Drame / Livraison) sur fond gris clair uni, 3 à 5 personnages en pied.',
    rules: [
      '3 à 5 personnages maximum par planche, silhouette et accessoire distinctifs chacun.',
      'Visage expressif obligatoire (yeux, sourcils, nez, bouche), peau texturée comme le fruit/objet ; jamais de peau humaine, jamais chauve.',
      'Une seule couleur d’accent chaude réservée au personnage déclencheur / source de tension.',
      'Fond gris clair uni, full-body front view, proportions égales, aucun texte sur l’image.',
      'Noms sans accents (ASCII) dans le prompt anglais pour éviter tout artefact de rendu.',
    ],
    reusablePattern:
      'Create an image: a character reference sheet, vertical 9:16, plain light grey background, Pixar-style 3D, cute but expressive, full-body front view, [N] characters in [one/two] rows with equal proportions, no text. (1) [Name]: [adjective + fruit/object character], [fruit skin color & texture], [distinctive accessory], [outfit], [eye expression]. (2) [Name]: ... Same characters must be reusable, clear distinct silhouettes, [setting] colour palette ([2 dominant colours]) with a warm [accent colour] accent only on [key character].',
    examplePrompt: FRUITS_DRAMA_EXAMPLE_PROMPT,
  },
  SHEET_PIXAR_3D: {
    id: 'SHEET_PIXAR_3D',
    title: 'Planche 3D Pixar Classique',
    badge: '1 image · $0.04',
    description:
      '1 seule planche 9:16 sur fond gris clair uni pour 3 à 5 personnages humains ou fantastiques en style animation 3D Pixar.',
    rules: [
      '3 à 5 personnages maximum en pied (full-body front view) à proportions cohérentes.',
      'Tenues signatures très reconnaissables (couleurs, coiffures, accessoires uniques).',
      '1 couleur d’accent chaude réservée au personnage clé ou à l’objet fil rouge.',
      'Fond gris clair uni, aucun texte ni label sur la planche.',
    ],
    reusablePattern:
      'Create an image: a character reference sheet, vertical 9:16, plain light grey background, Pixar-style 3D animated movie quality, expressive faces, full-body front view, [N] characters in [one/two] rows with equal proportions, no text. (1) [Name]: [age & silhouette], [distinctive hair & face], [signature outfit & accessory], [expression]. (2) [Name]: ... Same characters must be reusable, clear distinct silhouettes, [universe] colour palette ([2 dominant colours]) with a warm [accent colour] accent only on [key character].',
  },
  CUSTOM_SHEET: {
    id: 'CUSTOM_SHEET',
    title: 'Prompt Personnalisé (Libre)',
    badge: '100 % Libre',
    description:
      'Écrivez ou collez directement votre propre prompt de planche personnages (ou partez d’un exemple et ajustez-le à votre guise).',
    rules: [
      'Précisez vertical 9:16, plain light grey background, full-body front view, no text.',
      'Numérotez vos personnages (1) Name: ... (2) Name: ... sans accents dans les noms.',
      'Toutes les scènes de l’étape 4 réutiliseront cette planche unique comme référence <IMAGE_0>.',
    ],
    reusablePattern: '',
    examplePrompt: FRUITS_DRAMA_EXAMPLE_PROMPT,
  },
  INDIVIDUAL_PORTRAITS: {
    id: 'INDIVIDUAL_PORTRAITS',
    title: 'Portraits Individuels',
    badge: 'Classique',
    description:
      'Génère un portrait vertical 9:16 séparé par personnage (utile pour tester 3 variantes d’un seul héros en mode Faceless).',
    rules: [
      'Génère 1 image par personnage (3 à 4 images).',
      'Idéal pour choisir entre 3 styles différents d’un héros unique.',
    ],
    reusablePattern: '',
  },
};

export function stripFrenchAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
