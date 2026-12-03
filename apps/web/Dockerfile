FROM node:22-bookworm-slim AS base
WORKDIR /app

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install --workspace=@virale/shared --workspace=@virale/web

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN npm run build --workspace=@virale/shared
RUN npm run build --workspace=@virale/web

WORKDIR /app/apps/web
EXPOSE 3000
CMD ["npm", "run", "start"]
