# ViraleVideoApp — Studio Automatisé de Vidéos Virales 9:16 (Multi-Provider IA)

Plateforme web modulaire permettant de produire des vidéos courtes verticales (**9:16, 1080×1920, > 60 s**) selon un **flux guidé en 6 étapes avec validation humaine à chaque étape** :

1. **Veille & Sujet Viral** (Grok Live Search Web + X dans plusieurs langues, ou import manuel d'un script).
2. **Scénarisation & Découpage** (script français ~165 mots optimisé rétention 6 phases + `Visual Bible` + 16–20 scènes éditables).
3. **Proposition & Casting de Personnages** (3 propositions visuelles générées avec portraits de référence, édition/régénération, sélection ou mode sans personnage).
4. **Images 9:16 & Prévisualisation Complète des Scènes** (lecteur **Animatic 9:16** avec narration + pré-écoute voix off Edge-TTS gratuite, régénération unitaire scène par scène, choix IA vs Ken Burns **avant** toute dépense vidéo).
5. **Animation Vidéo** (Grok Video asynchrone avec fallback automatique FFmpeg Ken Burns, régénération unitaire).
6. **Montage MP4 1080×1920 & Générateur de Miniatures Virales** (voix off Edge-TTS, sous-titres dynamiques style TikTok en ASS, musique duckée `-18 dB`, + 3 propositions de miniatures 9:16 avec accroche incrustée téléchargeables en PNG).

---

## Démarrage Rapide (100 % Docker Compose)

### Prérequis
- **Docker Desktop** démarré (avec Docker Compose v2+)
- Une clé API **xAI (Grok)** pour le fonctionnement V1

### Lancer toute la stack
```bash
# 1. Copier la configuration d'environnement (si .env n'existe pas encore)
cp .env.example .env

# 2. (Recommandé en production) Générer votre propre clé maître AES-256-GCM :
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# -> Remplacer ENCRYPTION_MASTER_KEY dans .env

# 3. Construire et démarrer les 6 services (postgres, redis, minio, api, worker, web)
docker compose up --build -d

# 4. Vérifier l'état des conteneurs
docker compose ps
```

### Accès aux interfaces
- **Studio Web :** `http://localhost:3000`
- **API NestJS (Healthcheck) :** `http://localhost:4000/api/health`
- **Console MinIO (S3) :** `http://localhost:9001` (`minioadmin` / `minioadmin_secret`)

Le studio demande un mot de passe : la valeur de `APP_PASSWORD` dans `.env` (à défaut, celle de développement indiquée dans `.env.example`). En production, `./deploy.sh` en génère un dans `.env.prod`. En local, les ports ne sont ouverts que sur `127.0.0.1`.

### Premier essai guidé
1. Ouvrez `http://localhost:3000/settings`.
2. Saisissez votre clé API **xAI (Grok)** → cliquez sur **Enregistrer** (elle est chiffrée en AES-256-GCM en base et affichée masquée `xai-****1234`).
3. Cliquez sur **Tester la connexion** pour valider la clé et voir les modèles accessibles.
4. Rendez-vous sur `http://localhost:3000/new` pour lancer une veille virale ou coller un script, puis suivez les **6 étapes validées** dans le Studio !

---

## Architecture du Monorepo

```text
ViraleVideoApp/
├── docker-compose.yml               # Orchestration 100 % Docker (6 services + minio-init)
├── packages/
│   └── shared/                      # Schémas Zod, 6 interfaces Multi-Provider, AES-256-GCM, prompts, coûts
├── apps/
│   ├── api/                         # NestJS (REST, SSE temps réel, Prisma PostgreSQL, S3 MinIO, BullMQ)
│   ├── worker/                      # BullMQ Workers, ProviderRegistry, xAI Adapters, Edge-TTS, FFmpeg
│   └── web/                         # Next.js 15 App Router, Tailwind CSS, Studio 6 étapes & Paramètres
└── docs/
    └── ADDING_A_PROVIDER.md         # Guide d'extension V2 (OpenAI, Anthropic, ElevenLabs, Kling/Veo...)
```

---

## Scripts de Développement & Tests

```bash
npm install
npm run typecheck    # Vérification TypeScript sur tout le monorepo
npm run build        # Build shared, api, worker, web
npm test             # Tests unitaires (crypto, Zod, stage gates, registry, ASS) + intégration FFmpeg
```

## Arrêter la stack
```bash
docker compose down
# Pour supprimer aussi les volumes (BDD + médias) :
docker compose down -v
```

---

## Déploiement Production (Serveur avec Traefik sur `traefik-public`)

Le fichier [`docker-compose.prod.yml`](./docker-compose.prod.yml) expose automatiquement les 3 services derrière votre Traefik existant (réseau externe `traefik-public`, TLS automatique) :
- **Studio Web :** `https://viral-video-maker.derrick-dev.dev`
- **API NestJS (REST + SSE) :** `https://viral-video-api.derrick-dev.dev`
- **Console MinIO :** `https://viral-video-minio.derrick-dev.dev`

### Déploiement complet en 1 commande (première installation)
```bash
git clone git@github.com:Shadows97/viral-video-maker.git && cd viral-video-maker && ./deploy.sh
```
`deploy.sh` vérifie `traefik-public`, génère automatiquement `.env.prod` avec des secrets aléatoires forts (PostgreSQL, MinIO, clé maître AES-256-GCM 64 hex), valide le compose, construit et démarre toute la stack.

*(Si votre Traefik utilise un autre nom de `certresolver` que `letsencrypt`, ajustez `TRAEFIK_CERTRESOLVER` dans `.env.prod` puis relancez `./deploy.sh`.)*

### Mise à jour ultérieure en 1 commande
```bash
./deploy.sh --pull
```
