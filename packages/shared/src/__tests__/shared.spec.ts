import { effectiveStyleId, styleConflictsWithStory } from '../constants/character-templates';
import { describe, it, expect } from 'vitest';
import {
  CHARACTER_STYLE_PRESETS,
  countFrenchWords,
  DecisionSheetSchema,
  decryptSecret,
  encryptSecret,
  estimateCostUsd,
  getCharacterStylePreset,
  getNichePreset,
  isStageUnlocked,
  maskApiKey,
  NICHE_PRESETS,
  PipelineRoutingConfigSchema,
  PROMPT_ENGINE_VERSION,
  stripFrenchAccents,
  StructuredStoryboardSchema,
  SubtitleStyleSchema,
  VIRAL_FORMULA_PRESETS,
  ViralFormulaEnum,
} from '../index';

const TEST_MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('@virale/shared crypto AES-256-GCM', () => {
  it('encrypts and decrypts API keys faithfully', () => {
    const raw = 'xai-super-secret-api-key-9876543210';
    const enc = encryptSecret(raw, TEST_MASTER_KEY);
    expect(enc.ciphertext).not.toContain(raw);
    expect(decryptSecret(enc, TEST_MASTER_KEY)).toBe(raw);
  });

  it('rejects tampered ciphertext', () => {
    const enc = encryptSecret('xai-key-1234567890', TEST_MASTER_KEY);
    const tampered = { ...enc, ciphertext: Buffer.from('tampered').toString('base64') };
    expect(() => decryptSecret(tampered, TEST_MASTER_KEY)).toThrow();
  });

  it('masks API keys cleanly', () => {
    expect(maskApiKey('xai-abcde1234567890')).toBe('xai-****7890');
    expect(maskApiKey('sk-proj-abcdef9999')).toBe('sk-****9999');
  });
});

describe('@virale/shared storyboard, routing & stage gates', () => {
  it('validates default routing config', () => {
    const cfg = PipelineRoutingConfigSchema.parse({});
    expect(cfg.research.provider).toBe('xai');
    expect(cfg.video.fallback).toBe('ffmpeg-ken-burns');
    expect(cfg.tts.provider).toBe('edge-tts');
  });

  it('counts French words accurately with apostrophes', () => {
    const text = "L'histoire que personne n'a osé raconter sur l'océan.";
    expect(countFrenchWords(text)).toBe(11);
  });

  it('enforces step-by-step stage validation gates', () => {
    expect(isStageUnlocked('TOPIC', [])).toBe(true);
    expect(isStageUnlocked('SCRIPT', [])).toBe(false);
    expect(isStageUnlocked('SCRIPT', ['TOPIC'])).toBe(true);
    expect(isStageUnlocked('VIDEOS', ['TOPIC', 'SCRIPT', 'CHARACTERS'])).toBe(false);
    expect(isStageUnlocked('VIDEOS', ['TOPIC', 'SCRIPT', 'CHARACTERS', 'SCENES'])).toBe(true);
  });

  it('validates a complete structured storyboard', () => {
    const sample = {
      title_fr: 'Le mystère du phare abandonné',
      full_voiceover_fr: 'Un texte complet de narration suffisamment long pour passer la validation de base.',
      word_count: 165,
      visual_bible_en: {
        art_style: 'Dark cinematic realism',
        color_palette: 'Deep teal and amber glow',
        lighting: 'Moody chiaroscuro storm light',
        character_sheet: 'Weathered 40yo lighthouse keeper in yellow oilskin coat',
        environment_rules: 'Rocky North Atlantic island at dusk',
      },
      scenes: Array.from({ length: 16 }, (_, i) => ({
        index: i + 1,
        beat: i === 0 ? 'HOOK' : 'TENSION',
        narration_fr: `Phrase de narration numéro ${i + 1} pour la scène.`,
        estimated_duration: 3.8,
        image_prompt_en: `Cinematic vertical shot of stormy lighthouse scene ${i + 1}, moody fog`,
        motion_prompt_en: 'Slow cinematic camera push-in through mist',
      })),
    };
    const parsed = StructuredStoryboardSchema.parse(sample);
    expect(parsed.scenes).toHaveLength(16);
  });

  it('estimates model cost accurately', () => {
    expect(estimateCostUsd({ model: 'grok-imagine-image-2.0', imagesCount: 10 })).toBeCloseTo(0.4, 4);
    expect(estimateCostUsd({ model: 'ken-burns-30fps', videoSeconds: 60 })).toBe(0);
  });

  it('validates an ANIMATED_SHORT dialogue storyboard with multi-character continuity and CTA', () => {
    const shortBoard = {
      title_fr: 'Livraison au 99e étage',
      full_voiceover_fr: 'Ne lâche pas ! Madame, sauvez le gâteau d’abord !',
      word_count: 11,
      signature_prop_en: 'Small pink pastry box tied with silk ribbon',
      ending_cta_fr: 'ABONNE-TOI POUR LA SUITE',
      visual_bible_en: {
        art_style: 'Pixar 3D stylized animation, rich warm textures',
        color_palette: 'Warm golden amber, forest green, soft pink',
        lighting: 'Warm magical sunlit interior lanterns',
        character_sheet: 'Energetic delivery girl in red apple cap and yellow jacket',
        environment_rules: 'Giant wooden hotel built inside an ancient hollow tree',
      },
      scenes: Array.from({ length: 8 }, (_, i) => ({
        index: i + 1,
        beat: i === 0 ? 'HOOK' : i === 6 ? 'ESCALATION' : i === 7 ? 'CLIFFHANGER' : 'TENSION',
        narration_fr: `Réplique dynamique scène ${i + 1}`,
        estimated_duration: 5,
        image_prompt_en: `Pixar 3D vertical shot inside giant tree hotel scene ${i + 1}`,
        motion_prompt_en: 'Expressive facial animation and dynamic camera push',
        characters_in_scene: i % 2 === 0 ? ['Léa', 'Brocoli'] : ['Léa', 'Ananas'],
        dialogues: [
          { speaker: 'Léa', line_fr: 'Ne lâche pas !', emotion: 'panicked' },
          { speaker: 'Brocoli', line_fr: 'Sauvez le gâteau d’abord.', emotion: 'calm' },
        ],
        sfx_en: 'Rope creaking, brass bell ding',
        continue_from_previous: i > 0 && i % 2 === 1,
      })),
    };
    const parsed = StructuredStoryboardSchema.parse(shortBoard);
    expect(parsed.ending_cta_fr).toBe('ABONNE-TOI POUR LA SUITE');
    expect(parsed.scenes[1].continue_from_previous).toBe(true);
    expect(parsed.scenes[0].dialogues).toHaveLength(2);
  });

  it('strips French accents for English character sheet prompts and exposes style presets', () => {
    expect(stripFrenchAccents('Maître Glaçon & Cédric — Éloïse')).toBe('Maitre Glacon & Cedric — Eloise');
    expect(CHARACTER_STYLE_PRESETS.length).toBeGreaterThanOrEqual(13);
    expect(getCharacterStylePreset('FRUITS_SOCIAL_COUNTER').badge).toContain('dramafruit');
    expect(getCharacterStylePreset('CRYSTAL_GEMS_3D').artDirectionEn).toContain('topaz');
    expect(getCharacterStylePreset('FRUITS_STEAMPUNK_SKY').previewImage).toBe('/styles/fruits-steampunk.jpg');
    expect(getCharacterStylePreset('FRUITS_DARK_FANTASY').artDirectionEn).toContain('durian');
  });

  it('lints storyboards deterministically for inverted speakers, missing characters and forbidden camera moves', async () => {
    const { lintStoryboard } = await import('../validation/storyboard-lint');
    const faulty = StructuredStoryboardSchema.parse({
      title_fr: 'Test Lint',
      visual_bible_en: {
        art_style: '3D Pixar',
        color_palette: 'Warm',
        lighting: 'Cinematic',
        character_sheet: 'Clara and Victor',
        environment_rules: 'Bakery',
      },
      scenes: [
        {
          index: 1,
          beat: 'HOOK',
          shot_type: 'MCU_SPEAKER',
          narration_fr: 'Victor, tu as perdu !',
          estimated_duration: 4,
          image_prompt_en: 'Medium shot of Victor',
          motion_prompt_en: 'Fast whip pan to door',
          characters_in_scene: ['Clara'],
          dialogues: [{ speaker: 'Victor', line_fr: 'Victor, tu as perdu !', emotion: 'angry' }],
        },
        {
          index: 2,
          beat: 'OPEN_LOOP',
          narration_fr: 'Je vais tout expliquer.',
          estimated_duration: 4,
          image_prompt_en: 'Medium shot of Clara',
          characters_in_scene: ['Clara'],
          dialogues: [{ speaker: 'Clara', line_fr: 'Je vais tout expliquer.', emotion: 'calm' }],
        },
        {
          index: 3,
          beat: 'TENSION',
          narration_fr: 'Regarde ce contrat.',
          estimated_duration: 4,
          image_prompt_en: 'Medium shot of Clara',
          characters_in_scene: ['Clara'],
          dialogues: [{ speaker: 'Clara', line_fr: 'Regarde ce contrat.', emotion: 'serious' }],
        },
        {
          index: 4,
          beat: 'CLIFFHANGER',
          narration_fr: 'Ce n’est que le début !',
          estimated_duration: 4,
          image_prompt_en: 'Medium shot of Clara',
          characters_in_scene: ['Clara'],
          dialogues: [{ speaker: 'Clara', line_fr: 'Ce n’est que le début !', emotion: 'intense' }],
        },
      ],
    });
    const issues = lintStoryboard(faulty);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('SPEAKER_NOT_IN_SCENE');
    expect(codes).toContain('INVERTED_SPEAKER_OR_SELF_THIRD_PERSON');
    expect(codes).toContain('FORBIDDEN_CAMERA_MOVE');
    expect(codes).toContain('REPEATED_SHOT_TYPE');
    expect(codes).toContain('MISSING_FINAL_QUESTION');
  });

  it('validates v4 DecisionSheetSchema, 12 NICHE_PRESETS, and publish metadata', () => {
    expect(NICHE_PRESETS).toHaveLength(12);
    expect(getNichePreset('CATS_DRAMA').safetyGuardEn).toContain('Invented');

    const sheet = DecisionSheetSchema.parse({
      title_options: ['Elle ferme la porte', 'Le tiroir verrouillé', 'Pas de place ici'],
      selected_title: 'Le tiroir verrouillé',
      summary_fr: 'Une mère pomme enferme le journal de sa fille avant la fête du village.',
      engine_fr: 'Pommina veut récupérer sa clé contre sa mère Pommera.',
      obstacle_rule_fr: 'Seul le gagnant du marché garde la clé du cellier.',
      twist_fr: 'La clé ouvre la boîte de biscuits déjà posée sur la table au plan 2.',
      visible_mark_fr: 'Feuille fendue sur la joue gauche.',
      single_location_en: 'Sunlit stone bakery courtyard in a small French village',
      cast: [
        { name: 'Pommina', material_or_type: 'Pomme', age: '19 ans', role: 'Celui qui encaisse' },
        { name: 'Pommera', material_or_type: 'Pomme', age: '45 ans', role: 'Celui qui fait mal' },
        { name: 'Citronin', material_or_type: 'Citron', age: '60 ans', role: 'Celui qui regarde' },
      ],
      beats_outline: ['Scène 1 : Clé confisquée', 'Scène 2 : Alors marché', 'Scène 3 : Mais boîte ouverte'],
      opening_line_options: ['Minuit Pommina, ta valise reste dehors !'],
      selected_opening_line: 'Minuit Pommina, ta valise reste dehors !',
    });
    expect(sheet.selected_title).toBe('Le tiroir verrouillé');
    expect(sheet.cast).toHaveLength(3);
  });

  it('supports v4.1-cinematic-dynamics ADVENTURE_SURVIVAL, SMART_PHRASE subtitles, and reaction/motion lints', async () => {
    const { lintStoryboard } = await import('../validation/storyboard-lint');
    expect(PROMPT_ENGINE_VERSION).toBe('v4.2-kinetic-cinema');
    expect(ViralFormulaEnum.parse('ADVENTURE_SURVIVAL')).toBe('ADVENTURE_SURVIVAL');
    expect(VIRAL_FORMULA_PRESETS).toHaveLength(5);
    const advPreset = VIRAL_FORMULA_PRESETS.find((f) => f.id === 'ADVENTURE_SURVIVAL');
    expect(advPreset?.recommendedStyleId).toBe('PIXAR_HUMANS_3D');

    const defaultSub = SubtitleStyleSchema.parse({});
    expect(defaultSub.groupingMode).toBe('FIXED');
    expect(defaultSub.keywordHighlight).toBe(false);
    const smartSub = SubtitleStyleSchema.parse({
      wordsPerGroup: 4,
      marginV: 420,
      groupingMode: 'SMART_PHRASE',
      keywordHighlight: true,
    });
    expect(smartSub.groupingMode).toBe('SMART_PHRASE');
    expect(smartSub.keywordHighlight).toBe(true);

    const sheetWithMetric = DecisionSheetSchema.parse({
      title_options: ['Le pont glacé'],
      selected_title: 'Le pont glacé',
      summary_fr: 'Un messager doit traverser un pont avant zéro heure.',
      engine_fr: 'Léo veut passer avant la fermeture contre le gardien.',
      obstacle_rule_fr: 'Le cadenas gèle toutes les dix secondes.',
      twist_fr: 'La clef était déjà dans sa poche au plan 2.',
      on_screen_metric_rule_fr: 'Chronomètre passant de 10 s à 0 s.',
      single_location_en: 'Frozen canyon bridge over steaming chasm',
      cast: [{ name: 'Léo', role: 'Celui qui encaisse' }],
      beats_outline: ['Scène 1 : Danger', 'Scène 2 : Alors course', 'Scène 3 : Mais clef'],
      opening_line_options: ['Plus que dix secondes avant que ça casse !'],
      selected_opening_line: 'Plus que dix secondes avant que ça casse !',
    });
    expect(sheetWithMetric.on_screen_metric_rule_fr).toContain('Chronomètre');

    const staticBoard = StructuredStoryboardSchema.parse({
      title_fr: 'Le pont glacé',
      visual_bible_en: {
        art_style: '3D Pixar',
        color_palette: 'Warm lantern vs cold ice',
        lighting: 'Warm key vs cool background',
        character_sheet: 'Léo with red backpack',
        environment_rules: 'Frozen bridge',
      },
      scenes: Array.from({ length: 10 }, (_, i) => ({
        index: i + 1,
        beat: i === 7 ? 'REHOOK_TWIST' : i === 9 ? 'CLIFFHANGER' : 'TENSION',
        shot_type: 'TWO_SHOT',
        narration_fr: i === 9 ? 'Qui va me sauver maintenant ?' : 'Regarde devant toi vite !',
        estimated_duration: 6,
        image_prompt_en: `Frozen bridge scene ${i + 1} with lanterns`,
        motion_prompt_en: i === 0 ? 'Empty' : 'Slow camera push-in while hero runs forward',
        characters_in_scene: ['Léo'],
        dialogues: [
          {
            speaker: 'Léo',
            line_fr: i === 9 ? 'Qui va me sauver maintenant ?' : 'Regarde devant toi vite !',
            emotion: 'urgent',
          },
        ],
      })),
    });

    const issues = lintStoryboard(staticBoard);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('STATIC_MOTION_PROMPT');
    expect(codes).toContain('MISSING_REACTION_SHOT');

    const v42Faulty = StructuredStoryboardSchema.parse({
      title_fr: 'Le pont',
      visual_bible_en: {
        art_style: '3D Pixar',
        color_palette: 'Warm vs cool',
        lighting: 'Cinematic',
        character_sheet: 'Lio and Kael',
        environment_rules: 'Frozen bridge',
      },
      cast_plan: [
        {
          name: 'Lio',
          role: 'Hero',
          visual_description_en: 'Boy with coat',
          portrait_prompt_en: 'Portrait',
          consistency_tokens_en: 'blue coat',
        },
      ],
      scenes: [
        {
          index: 1,
          beat: 'HOOK',
          shot_type: 'WIDE_ESTABLISHING',
          narration_fr: 'Alors je saute sur le pont !',
          estimated_duration: 4.2,
          image_prompt_en: 'Lio jumping',
          motion_prompt_en: 'Dynamic tracking shot as planks crack',
          characters_in_scene: ['Lio'],
          dialogues: [{ speaker: 'Lio', line_fr: 'Alors je saute sur le pont !', emotion: 'urgent' }],
        },
        {
          index: 2,
          beat: 'TENSION',
          shot_type: 'ACTION_INSERT',
          narration_fr: '',
          estimated_duration: 4.2,
          image_prompt_en: 'Empty planks snapping',
          motion_prompt_en: 'Dynamic camera follows snapping planks',
          characters_in_scene: ['Lio'],
          dialogues: [],
        },
        {
          index: 3,
          beat: 'CLIMAX',
          shot_type: 'MCU_SPEAKER',
          narration_fr: 'Tu viens avec moi ?',
          estimated_duration: 4.2,
          image_prompt_en: 'Lio shocked face',
          motion_prompt_en: 'Urgent push-in on shocked face',
          characters_in_scene: ['Lio'],
          dialogues: [{ speaker: 'Lio', line_fr: 'Tu viens avec moi ?', emotion: 'shocked' }],
        },
        {
          index: 4,
          beat: 'CLIFFHANGER',
          shot_type: 'TWO_SHOT',
          narration_fr: 'Va-t-il tenir ?',
          estimated_duration: 4.2,
          image_prompt_en: 'Bridge collapsing behind them',
          motion_prompt_en: 'Dramatic pull-back as bridge collapses',
          characters_in_scene: ['Lio'],
          dialogues: [{ speaker: 'Lio', line_fr: 'Va-t-il tenir ?', emotion: 'shocked' }],
        },
      ],
    });
    const v42Codes = lintStoryboard(v42Faulty).map((i) => i.code);
    expect(v42Codes).toContain('TOO_FEW_SCENES_FOR_PACING');
    expect(v42Codes).toContain('ROBOTIC_NARRATION_DIALOGUE');
    expect(v42Codes).toContain('EMPTY_DIALOGUE_SCENE');
  });
});

describe('style et histoire', () => {
  const fruits = ['Close-up on Pomo the red apple pointing at Bano the banana', 'Oran the orange smirking'];
  const humans = ['Close-up on a tired father in an orange shirt', 'The son stands near a fruit stall'];

  it('ne laisse pas un style effacer les fruits de l’histoire', () => {
    expect(styleConflictsWithStory('CRYSTAL_GEMS_3D', fruits)).toBe(true);
    expect(effectiveStyleId('CRYSTAL_GEMS_3D', fruits)).toBe('FRUITS_PIXAR_CUTE');
    expect(effectiveStyleId('FRUITS_DARK_FANTASY', fruits)).toBe('FRUITS_DARK_FANTASY');
    expect(effectiveStyleId('CUSTOM_STYLE', fruits)).toBe('CUSTOM_STYLE');
    expect(effectiveStyleId('CRYSTAL_GEMS_3D', humans)).toBe('CRYSTAL_GEMS_3D');
    expect(effectiveStyleId(null, humans)).toBe('FRUITS_PIXAR_CUTE');
  });
});
