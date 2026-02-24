#!/bin/bash
# ═══════════════════════════════════════════
# ILM Policy & Index Template Setup Script
# Run after Elasticsearch is healthy
# ═══════════════════════════════════════════

ES_HOST="${ELASTICSEARCH_URL:-http://localhost:9200}"

echo "⏳ Waiting for Elasticsearch..."
until curl -s "$ES_HOST/_cluster/health" | grep -q '"status":"green"\|"status":"yellow"'; do
  sleep 5
done
echo "✅ Elasticsearch is ready"

# ── Create ILM Policy ──
echo "📋 Creating ILM policy: microservices-ilm-policy"
curl -s -X PUT "$ES_HOST/_ilm/policy/microservices-ilm-policy" \
  -H "Content-Type: application/json" \
  -d @/setup/ilm-policy.json
echo ""

# ── Create Index Templates for each service ──
SERVICES=("sms-service" "whatsapp-service" "transaction-service" "notification-aggregator" "auth-service" "apisix-gateway" "keycloak-auth")

for SERVICE in "${SERVICES[@]}"; do
  echo "📋 Creating index template for: ${SERVICE}-logs"
  curl -s -X PUT "$ES_HOST/_index_template/${SERVICE}-logs-template" \
    -H "Content-Type: application/json" \
    -d "{
      \"index_patterns\": [\"${SERVICE}-logs-*\"],
      \"template\": {
        \"settings\": {
          \"number_of_shards\": 1,
          \"number_of_replicas\": 0,
          \"index.lifecycle.name\": \"microservices-ilm-policy\",
          \"index.lifecycle.rollover_alias\": \"${SERVICE}-logs\"
        },
        \"mappings\": {
          \"properties\": {
            \"timestamp\": { \"type\": \"date\" },
            \"service.name\": { \"type\": \"keyword\" },
            \"service.version\": { \"type\": \"keyword\" },
            \"environment\": { \"type\": \"keyword\" },
            \"correlation_id\": { \"type\": \"keyword\" },
            \"request_id\": { \"type\": \"keyword\" },
            \"log.level\": { \"type\": \"keyword\" },
            \"message\": { \"type\": \"text\" },
            \"http.method\": { \"type\": \"keyword\" },
            \"http.path\": { \"type\": \"keyword\" },
            \"http.status_code\": { \"type\": \"integer\" },
            \"response_time_ms\": { \"type\": \"float\" },
            \"user.id\": { \"type\": \"keyword\" },
            \"transaction.id\": { \"type\": \"keyword\" },
            \"transaction.status\": { \"type\": \"keyword\" },
            \"sms.status\": { \"type\": \"keyword\" },
            \"whatsapp.status\": { \"type\": \"keyword\" },
            \"error.code\": { \"type\": \"keyword\" },
            \"error.message\": { \"type\": \"text\" },
            \"circuit\": { \"type\": \"keyword\" },
            \"state\": { \"type\": \"keyword\" },
            \"retry_attempt\": { \"type\": \"integer\" },
            \"rate_limit\": { \"type\": \"boolean\" },
            \"client_ip\": { \"type\": \"ip\" }
          }
        }
      },
      \"priority\": 200
    }"
  echo ""
done

# ── Bootstrap initial indices with rollover aliases ──
for SERVICE in "${SERVICES[@]}"; do
  echo "📋 Bootstrapping index: ${SERVICE}-logs-000001"
  curl -s -X PUT "$ES_HOST/${SERVICE}-logs-000001" \
    -H "Content-Type: application/json" \
    -d "{
      \"aliases\": {
        \"${SERVICE}-logs\": {
          \"is_write_index\": true
        }
      }
    }"
  echo ""
done

echo ""
echo "✅ ILM setup complete!"
echo "📊 Verify at: $ES_HOST/_ilm/policy/microservices-ilm-policy"
echo "📊 Verify indices: $ES_HOST/_cat/indices?v"
