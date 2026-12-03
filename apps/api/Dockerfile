FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@virale/shared --workspace=@virale/api

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@virale/shared
RUN npm run build --workspace=@virale/api

WORKDIR /app/apps/api
EXPOSE 4000

CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/main.js"]
