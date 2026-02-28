#!/bin/sh
# Create the default Temporal namespace after the server is up.
# Used when running temporalio/server (no auto-setup); run once per environment.
# See: https://github.com/temporalio/samples-server/tree/main/compose
set -eu

NAMESPACE=${DEFAULT_NAMESPACE:-default}
TEMPORAL_ADDRESS=${TEMPORAL_ADDRESS:-temporal:7233}

echo "Waiting for Temporal server at $TEMPORAL_ADDRESS..."
host=$(echo "$TEMPORAL_ADDRESS" | cut -d: -f1)
port=$(echo "$TEMPORAL_ADDRESS" | cut -d: -f2)
nc -z -w 30 "$host" "$port" || { echo "Temporal server not reachable"; exit 1; }
echo "Temporal server port is available."

echo "Waiting for Temporal server to be healthy..."
max_attempts=12
attempt=0
until temporal operator cluster health --address "$TEMPORAL_ADDRESS" 2>/dev/null; do
  attempt=$((attempt + 1))
  if [ $attempt -ge $max_attempts ]; then
    echo "Server did not become healthy after $max_attempts attempts."
    exit 1
  fi
  echo "Server not ready yet (attempt $attempt/$max_attempts)..."
  sleep 5
done

echo "Creating namespace '$NAMESPACE'..."
if temporal operator namespace describe -n "$NAMESPACE" --address "$TEMPORAL_ADDRESS" 2>/dev/null; then
  echo "Namespace '$NAMESPACE' already exists."
else
  temporal operator namespace create -n "$NAMESPACE" --address "$TEMPORAL_ADDRESS"
  echo "Namespace '$NAMESPACE' created."
fi
