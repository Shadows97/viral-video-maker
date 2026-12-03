FROM node:22-bookworm-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pip \
    fonts-dejavu-core \
    fonts-liberation \
    curl \
    openssl \
    ca-certificates \
    && mkdir -p /usr/share/fonts/truetype/anton \
    && (curl -fsSL "https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf" -o /usr/share/fonts/truetype/anton/Anton-Regular.ttf || true) \
    && pip3 install --no-cache-dir --break-system-packages edge-tts \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/

RUN npm install --workspace=@virale/shared --workspace=@virale/worker

COPY packages/shared ./packages/shared
COPY apps/api/prisma ./apps/api/prisma
COPY apps/worker ./apps/worker

RUN npm run build --workspace=@virale/shared
RUN npm run build --workspace=@virale/worker

WORKDIR /app/apps/worker
CMD ["node", "dist/index.js"]
