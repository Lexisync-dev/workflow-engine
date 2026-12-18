#!/bin/sh
set -eu

case "${WORKFLOW_ENV:-}" in
  local)
    export GF_AUTH_ANONYMOUS_ENABLED=true
    export GF_AUTH_DISABLE_LOGIN_FORM=true
    export GF_SECURITY_DISABLE_INITIAL_ADMIN_CREATION=true
    ;;
  production)
    password=${GRAFANA_ADMIN_PASSWORD:-}
    if [ "${#password}" -lt 32 ]; then
      echo "Production Grafana requires a separate GRAFANA_ADMIN_PASSWORD of at least 32 characters." >&2
      exit 1
    fi
    # Keep production accounts separate from the local anonymous viewer database.
    export GF_DATABASE_PATH=/var/lib/grafana/production.db
    export GF_AUTH_ANONYMOUS_ENABLED=false
    export GF_AUTH_DISABLE_LOGIN_FORM=false
    export GF_SECURITY_DISABLE_INITIAL_ADMIN_CREATION=false
    export GF_SECURITY_ADMIN_PASSWORD="$password"
    ;;
  *) echo "Invalid WORKFLOW_ENV" >&2; exit 1 ;;
esac
unset GRAFANA_ADMIN_PASSWORD
exec /run.sh "$@"
