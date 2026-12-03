# Cahier des Charges — Plateforme de Création Automatisée de Vidéos Virales (Faceless IA)

## 1. Contexte et Objectifs du Projet

### 1.1 Vision produit
Développer une application web permettant d'automatiser la production de vidéos courtes verticales (9:16, format TikTok / Reels / Shorts, durée cible > 60 secondes pour la monétisation) à partir de tendances virales internationales ou d'idées brutes.

Le système orchestre un **pipeline en 5 étapes** :
1. **Recherche & veille virale** (détection de sujets/scripts performants dans d'autres langues).
2. **Scénarisation & découpage** (adaptation en français optimisée pour la rétention + génération des prompts visuels).
3. **Génération d'images** (cohérence visuelle des personnages et décors).
4. **Animation des scènes** (transformation image-to-video).
5. **Voix off, sous-titrage & montage final** (export MP4 1080×1920 prêt à publier).

### 1.2 Contrainte structurante (V1 vs V2)
* **Version 1 (MVP) :** Fonctionnement **100 % basé sur une clé API xAI (Grok)** pour l'ensemble des briques IA (recherche web/X, rédaction de script, génération d'images, génération vidéo), complété par des briques open-source/locales pour le montage (**FFmpeg**) et la voix off si besoin.
* **Évolutivité native (V2+) :** L'architecture doit être strictement **agnostique vis-à-vis des fournisseurs IA**. L'utilisateur (ou l'administrateur) doit pouvoir brancher de nouveaux providers (OpenAI GPT, Anthropic Claude, Google Gemini/Veo, Flux, Kling, ElevenLabs, etc.) et **choisir dynamiquement quel modèle gère chaque étape du pipeline** sans modifier la logique métier.

---

## 2. Architecture Modulaire « Multi-Provider » (Exigence Clé)

C'est la pièce maîtresse du projet. Le développeur doit implémenter un **pattern Strategy / Adapter** découplant totalement l'orchestrateur de pipeline des API externes.

### 2.1 Interfaces standardisées par capacité (`Provider Interfaces`)
Chaque étape du pipeline appelle une interface abstraite unique :

| Capacité (Stage) | Interface attendue | Implémentation V1 | Exemples d'extensions V2 |
| :--- | :--- | :--- | :--- |
| **1. Recherche (`IResearchProvider`)** | `searchTrending(topic, lang, timeframe) → ResearchResult[]` | **Grok API** (avec *Live Search* Web + X) | Perplexity API, Apify/TikTok Scraper, Tavily |
| **2. Scénario (`IScriptProvider`)** | `generateScript(source, config) → StructuredStoryboard` | **Grok LLM** (sortie JSON structurée) | Claude (Anthropic), GPT (OpenAI), Gemini |
| **3. Images (`IImageProvider`)** | `generateImage(prompt, refSheet, ratio) → MediaAsset` | **Grok Image API** (`grok-2-image` / Imagine) | OpenAI `gpt-image-1`, Flux (fal.ai/Replicate), Midjourney |
| **4. Scènes Vidéo (`IVideoProvider`)** | `animateScene(imageUrl, motionPrompt, duration) → MediaAsset` | **Grok Video API** (ou fallback Ken Burns FFmpeg si quota atteint) | Kling AI, Runway, Google Veo, Seedance |
| **5. Voix Off (`ITTSProvider`)** | `synthesizeSpeech(text, voiceConfig) → AudioAsset + Timestamps` | **Edge-TTS** / **Kokoro** (gratuit, local) ou audio natif | ElevenLabs, OpenAI TTS, Cartesia |
| **6. Montage (`IRenderProvider`)** | `renderTimeline(scenes, audio, subtitles, music) → Mp4File` | **FFmpeg** (worker local/serveur) | Remotion, Creatomate, Shotstack |

> **Point d'attention technique V1 (Voix off & Vidéo) :** L'API Grok ne couvrant pas nativement le montage vidéo ni un TTS francophone avec timestamps mot-à-mot pour les sous-titres synchronisés, l'utilisation de **FFmpeg** (montage) et d'un moteur TTS léger/gratuit (ex. `edge-tts` ou Whisper pour l'alignement des sous-titres) garantit un MVP 100 % fonctionnel sans abonnement payant supplémentaire.

### 2.2 Matrice de routage configurable (`PipelineRoutingConfig`)
L'application doit permettre de définir une configuration par défaut **et** de la surcharger par projet :

```json
{
  "routing": {
    "research": { "provider": "xai", "model": "grok-3", "fallback": null },
    "script":   { "provider": "xai", "model": "grok-3", "fallback": null },
    "image":    { "provider": "xai", "model": "grok-2-image", "fallback": null },
    "video":    { "provider": "xai", "model": "grok-imagine-video", "fallback": "ffmpeg-ken-burns" },
    "tts":      { "provider": "edge-tts", "voice": "fr-FR-HenriNeural" },
    "render":   { "provider": "ffmpeg-local", "preset": "tiktok-1080p" }
  }
}
```

L'ajout d'un nouveau fournisseur (ex. Claude pour le scénario) ne doit nécessiter que :
1. La création d'une classe implémentant `IScriptProvider`.
2. Son enregistrement dans le registre des providers (`ProviderRegistry`).
3. La saisie de la clé API dans l'écran Paramètres.

---

## 3. Spécifications Fonctionnelles Détaillées

### Module 1 — Veille & Recherche de Sujets Viraux
* **Entrées :** Niche/thématique, langues sources (ex. EN, ES, PT), fenêtre temporelle (24h, 7j), ou import manuel d'un texte/lien/transcription.
* **Traitement :** Interrogation du provider de recherche pour remonter 5 à 10 idées ou histoires virales récentes avec leur angle, source et résumé.
* **Sortie :** Liste sélectionnable permettant de lancer directement la création d'un projet vidéo en 1 clic.

### Module 2 — Génération du Scénario & Storyboard Structuré
* **Contraintes métier intégrées au prompt système :**
  * Durée cible paramétrable (défaut : **65 secondes / 155 à 175 mots** pour dépasser le seuil de 60 s de monétisation TikTok).
  * Structure de rétention obligatoire : *Hook (0–3 s) → Verrou / Open loop (3–8 s) → Montée en tension (8–25 s) → Re-Hook + Twist (25–45 s) → Climax (45–58 s) → Chute (58–65 s)*.
  * Génération simultanée d'une **Fiche de cohérence visuelle** (*Visual Style* + *Character Sheet* en anglais) réinjectée dans chaque prompt de scène.
  * Découpage automatique en **16 à 20 scènes** (3–4 secondes par plan).
* **Sortie JSON stricte (validée par schéma Zod/Pydantic) :**
  * `full_voiceover_fr`, `word_count`, `visual_bible_en`, `scenes[]` (`index`, `narration_fr`, `estimated_duration`, `image_prompt_en`, `motion_prompt_en`).
* **Édition humaine :** L'utilisateur doit pouvoir modifier le texte d'une scène ou son prompt avant de lancer la génération visuelle.

### Module 3 — Génération d'Images (Scène par Scène)
* Génération asynchrone en parallèle (avec limite de concurrence configurable pour respecter les *rate limits* API).
* Format strict **9:16** (vertical).
* **Régénération unitaire obligatoire :** Si la scène n°7 a un défaut visuel, l'utilisateur peut éditer son prompt et régénérer **uniquement la scène 7** sans relancer les 15 autres.

### Module 4 — Animation Vidéo (Image-to-Video)
* Envoi de chaque image validée + `motion_prompt_en` au provider vidéo configuré.
* Gestion du polling asynchrone (les générations vidéo prennent souvent 30 s à 2 min par clip).
* **Mode dégradé / économique :** Possibilité de basculer une scène ou tout un projet sur un effet de mouvement caméra FFmpeg (*zoom/pan Ken Burns*) si l'utilisateur veut économiser ses crédits vidéo.

### Module 5 — Voix Off, Sous-titres & Montage Final
* Génération de la piste voix off globale (ou par scène) et calcul des timestamps exacts (via métadonnées TTS ou alignement Whisper).
* **Assemblage automatisé via FFmpeg :**
  * Synchronisation de la durée de chaque clip vidéo sur la durée réelle de sa phrase voix off (ajustement léger de vitesse ou trim).
  * Transitions fluides (cut sec ou fondu court 0.2 s selon preset).
  * Piste musicale de fond libre de droits (avec *audio ducking* automatique à -18 dB sous la voix).
  * Incrustation de **sous-titres dynamiques** (style TikTok, 2 à 4 mots par bloc, centrés au tiers supérieur/milieu hors zone UI TikTok, surlignage du mot actif).
* **Export :** MP4 (H.264 / AAC), 1080×1920, 30 fps, téléchargeable directement.

---

## 4. Architecture Technique & Stack Recommandée

### 4.1 Stack cible (moderne, typée et maintenable)
* **Frontend :** Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui).
* **Backend & Orchestration :** NestJS (TypeScript) ou FastAPI (Python) — NestJS est recommandé pour partager les schémas TypeScript/Zod avec le front.
* **File d'attente & Workers asynchrones :** Redis + Bull (ou BullMQ) — **indispensable** pour orchestrer les générations longues (images, vidéos, rendu FFmpeg) sans timeout HTTP et suivre la progression en temps réel (WebSockets ou SSE).
* **Base de données :** PostgreSQL (via Prisma ou TypeORM).
* **Stockage des médias :** Stockage objet compatible S3 (Cloudflare R2, AWS S3 ou MinIO en local) pour stocker images, clips intermédiaires, audio et exports MP4.
* **Moteur de montage :** Worker dédié embarquant **FFmpeg** dans un conteneur Docker.
* **Déploiement :** Docker Compose (front, API, worker FFmpeg, PostgreSQL, Redis) déployable sur un VPS unique pour le MVP.

### 4.2 Modèle de données simplifié (Entités principales)
* `ProviderCredential` : `id`, `providerName` (`xai`, `openai`, `anthropic`...), `encryptedApiKey` (AES-256-GCM), `isActive`, `defaultModels`.
* `PipelinePreset` : `id`, `name`, `routingConfig` (JSON), `systemPromptTemplate`, `subtitleStyle`, `musicAssetId`.
* `Project` : `id`, `title`, `sourceContent`, `status` (`DRAFT`, `SCRIPTING`, `GENERATING_MEDIA`, `RENDERING`, `COMPLETED`, `FAILED`), `routingOverride` (JSON), `visualBible`, `fullScript`, `finalVideoUrl`, `estimatedCostUsd`.
* `Scene` : `id`, `projectId`, `order`, `narrationText`, `imagePrompt`, `motionPrompt`, `imageUrl`, `videoUrl`, `audioDurationMs`, `status`, `errorLog`.
* `JobLog` : `id`, `projectId`, `stage`, `providerUsed`, `modelUsed`, `tokensOrUnits`, `costUsd`, `durationMs`, `createdAt`.

---

## 5. Interfaces Utilisateur Attendues (Écrans MVP)

1. **Dashboard Projets :** Liste des vidéos (statut, miniature, durée, coût API estimé, bouton télécharger).
2. **Module Veille / Nouveau Projet :** Recherche de sujets viraux via Grok ou collage direct d'un script étranger + choix du style visuel et du preset de routage.
3. **Studio de Production (Écran principal) :**
   * Barre d'avancement des 5 étapes en temps réel.
   * Éditeur du script global avec compteur de mots en direct (alerte visuelle si < 155 mots / < 60 s).
   * Grille des scènes (storyboard) : pour chaque scène, aperçu de l'image, lecteur du clip animé, édition des prompts, et boutons **« Régénérer l'image »** / **« Régénérer la vidéo »**.
   * Prévisualisation du rendu final et téléchargement MP4.
4. **Paramètres & Routage IA :**
   * Gestion sécurisée des clés API (ajout/test de connexion).
   * Sélecteurs déroulants par étape : *Qui fait la recherche ? Qui écrit le scénario ? Qui génère les images ? Qui anime les scènes ? Qui fait la voix ?*
   * Éditeur de prompts système (pour affiner les règles de scripting sans redéployer le code).

---

## 6. Exigences Non-Fonctionnelles & Sécurité

* **Sécurité des clés API :** Chiffrement en base de données (AES-256) ; les clés ne sont jamais renvoyées en clair au frontend (affichage masqué `xai-****1234`).
* **Résilience & Reprise sur erreur :** Retry automatique avec *exponential backoff* sur les erreurs 429 (rate limit) et 5xx des API IA. Si le pipeline échoue à la scène 14, la relance reprend uniquement à la scène 14 (idempotence).
* **Suivi des coûts :** Enregistrement systématique de l'usage (tokens / nombre d'images / secondes de vidéo) par projet pour connaître le coût réel de production d'une vidéo.
* **Nettoyage du stockage :** Politique de rétention configurable pour purger les fichiers temporaires après X jours.

---

## 7. Découpage en Jalons (Roadmap de Développement)

| Jalon | Périmètre livré | Critère d'acceptation |
| :--- | :--- | :--- |
| **M1 — Socle & Architecture Multi-Provider** | Setup repo Docker, BDD PostgreSQL, Redis/Queue, gestion chiffrée des clés API, `ProviderRegistry` + écrans Paramètres/Routage. | On peut enregistrer une clé API Grok, tester la connexion et sauvegarder un routage par étape. |
| **M2 — Recherche & Storyboard (Grok)** | Implémentation `GrokResearchProvider` et `GrokScriptProvider`, éditeur de script + validation JSON des 16–20 scènes. | À partir d'un thème ou script étranger, l'outil génère un storyboard complet éditable de ~165 mots. |
| **M3 — Médias IA (Images & Vidéos)** | Implémentation `GrokImageProvider` + `GrokVideoProvider`, exécution asynchrone avec suivi temps réel et régénération unitaire par scène. | Toutes les scènes génèrent leurs visuels 9:16 et clips animés sans bloquer l'interface. |
| **M4 — Audio, Sous-titres & Rendu FFmpeg** | Intégration TTS, alignement sous-titres dynamiques, worker FFmpeg (assemblage + musique + export 1080p). | Export d'une vidéo MP4 9:16 > 60 s complète, synchronisée et publiable sur TikTok. |
| **M5 — Ouverture Multi-Modèles (V2)** | Ajout des adaptateurs OpenAI (GPT), Anthropic (Claude), ElevenLabs et d'un second générateur vidéo (ex. Kling/Veo). | Possibilité de mixer librement (ex. Recherche Grok + Scénario Claude + Images GPT + Vidéo Grok). |

---

## 8. Livrables Attendus du Développeur

1. Code source complet versionné sur Git (avec `README.md`, `.env.example` et `docker-compose.yml`).
2. Documentation technique courte expliquant **comment ajouter un nouveau provider IA** (exemple concret d'implémentation d'une interface).
3. Environnement de test déployé et fonctionnel avec une vidéo complète générée de bout en bout via la clé API Grok.