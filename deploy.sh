#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ViraleVideoApp â€” DÃ©ploiement Production 1 commande (Traefik / traefik-public)
# Usage :
#   ./deploy.sh          # Build + dÃ©ploie (gÃ©nÃ¨re .env.prod si absent)
#   ./deploy.sh --pull   # git pull + build + dÃ©ploie
# ==============================================================================

COMPOSE_FILE="docker-compose.prod.yml"
ENV_FILE=".env.prod"

echo "==> [1/5] VÃ©rification des prÃ©requis Docker..."
if ! command -v docker >/dev/null 2>&1; then
  echo "ERREUR: Docker n'est pas installÃ©." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "ERREUR: Docker Compose v2 n'est pas disponible." >&2
  exit 1
fi

if ! docker network inspect traefik-public >/dev/null 2>&1; then
  echo "ERREUR: Le rÃ©seau externe 'traefik-public' n'existe pas sur ce serveur." >&2
  echo "CrÃ©ez-le (ou vÃ©rifiez votre stack Traefik) : docker network create traefik-public" >&2
  exit 1
fi

if [[ "${1:-}" == "--pull" ]]; then
  echo "==> Mise Ã  jour Git (git pull --ff-only)..."
  git pull --ff-only
fi

echo "==> [2/5] VÃ©rification / gÃ©nÃ©ration de ${ENV_FILE}..."
if [[ ! -f "${ENV_FILE}" ]]; then
  cp .env.prod.example "${ENV_FILE}"

  gen_hex() {
    if command -v openssl >/dev/null 2>&1; then
      openssl rand -hex "$1"
    else
      head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'
    fi
  }

  PG_PASS="$(gen_hex 20)"
  MINIO_PASS="$(gen_hex 20)"
  AES_KEY="$(gen_hex 32)"
  APP_PASS="$(gen_hex 16)"

  sed -i "s|CHANGE_ME_POSTGRES_PASSWORD|${PG_PASS}|g" "${ENV_FILE}"
  sed -i "s|CHANGE_ME_MINIO_PASSWORD|${MINIO_PASS}|g" "${ENV_FILE}"
  sed -i "s|CHANGE_ME_64_HEX_AES_KEY|${AES_KEY}|g" "${ENV_FILE}"
  sed -i "s|CHANGE_ME_APP_PASSWORD|${APP_PASS}|g" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"

  echo "   âœ” ${ENV_FILE} gÃ©nÃ©rÃ© avec des secrets forts (AES-256-GCM + Postgres + MinIO)."
  echo "   â„¹ VÃ©rifiez TRAEFIK_CERTRESOLVER dans ${ENV_FILE} si votre Traefik n'utilise pas 'letsencrypt'."
fi

# Un .env.prod antérieur à l'authentification n'a pas de mot de passe : on en ajoute un.
if ! grep -q '^APP_PASSWORD=' "${ENV_FILE}"; then
  printf '\nAPP_PASSWORD=%s\n' "$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')" >> "${ENV_FILE}"
  echo "   Mot de passe du studio ajoute dans ${ENV_FILE} (ligne APP_PASSWORD)."
fi

# Charger les domaines pour l'affichage final
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

echo "==> [3/5] Validation de la configuration ${COMPOSE_FILE}..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" config --quiet

echo "==> [4/5] Build et dÃ©ploiement des conteneurs..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d --build --remove-orphans

echo "==> [5/5] VÃ©rification de l'Ã©tat des services..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" ps

echo ""
echo "=============================================================================="
echo " âœ” ViraleVideoApp dÃ©ployÃ© avec succÃ¨s !"
echo "------------------------------------------------------------------------------"
echo " Studio Web  : https://${WEB_DOMAIN:-viral-video-maker.derrick-dev.dev}"
echo " Mot de passe : ligne APP_PASSWORD de ${ENV_FILE}"
echo " API Health  : https://${API_DOMAIN:-viral-video-api.derrick-dev.dev}/api/health"
echo " MinIO UI    : https://${MINIO_DOMAIN:-viral-video-minio.derrick-dev.dev}"
echo "   (Identifiants MinIO stockÃ©s dans ${ENV_FILE})"
echo "------------------------------------------------------------------------------"
echo " Logs temps rÃ©el : docker compose --env-file ${ENV_FILE} -f ${COMPOSE_FILE} logs -f api worker web"
echo "=============================================================================="
