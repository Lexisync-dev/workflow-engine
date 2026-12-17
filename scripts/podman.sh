#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

# Keep the socket selection local to this project, including the Compose provider.
systemctl --user start podman.socket
export CONTAINER_HOST="unix://${XDG_RUNTIME_DIR:?Log in as a regular Linux user}/podman/podman.sock"
export DOCKER_HOST="$CONTAINER_HOST"
unset DOCKER_CONTEXT
export PODMAN_COMPOSE_WARNING_LOGS=false

compose() {
  podman --remote compose "$@"
}

build_images() {
  for target in api worker web; do
    podman --remote build --layers -f "infrastructure/containers/$target.Dockerfile" --target "$target" -t "localhost/workflow-engine-$target:latest" .
  done
}

backup_database() {
  umask 077
  mkdir -p backups
  dump="backups/workflow-$(date -u +%Y%m%dT%H%M%SZ).dump"
  compose exec -T postgres sh -ec 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$dump.partial"
  compose exec -T postgres pg_restore --list < "$dump.partial" > /dev/null
  mv "$dump.partial" "$dump"
  printf 'Saved PostgreSQL backup to %s\n' "$dump"
}

case "${1:-launch}" in
  launch)
    compose config -q
    build_images
    compose up -d --no-build --wait --wait-timeout 120
    compose ps
    ;;
  build) build_images ;;
  backup) backup_database ;;
  *) compose "$@" ;;
esac
