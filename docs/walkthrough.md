# ELK Microservices Architecture — Walkthrough

## What Was Built

A **complete production-grade microservices architecture** with 12 Docker containers, centralized ELK logging, Elastic APM, resilience patterns, and blue-green deployment readiness.

### Files Created (35+ files across 6 areas)

````carousel
### 📦 Shared Libraries (`shared/`)
| File | Purpose |
|---|---|
| `logger/index.js` | Pino logger with async Elasticsearch transport |
| `middleware/correlationId.js` | Correlation ID + request ID propagation |
| `middleware/requestLogger.js` | Structured request/response logging |
| `middleware/errorHandler.js` | Global error handler with structured output |
| `circuit-breaker/index.js` | Opossum wrapper with state transition logging |
| `retry/index.js` | Exponential backoff with jitter |
| `rate-limiter/index.js` | Redis sliding window (Lua script) |
<!-- slide -->
### 🔧 Microservices (`services/`)
| Service | Port | Key Feature |
|---|---|---|
| SMS Service | 3001 | Simulated sending, 20% failure |
| WhatsApp Service | 3002 | Simulated delivery, 20% failure |
| Transaction Service | 3003 | Circuit breaker + retry on downstream calls |
| Notification Aggregator | 3004 | Health check aggregation |
<!-- slide -->
### 🏗️ Infrastructure
| File | Purpose |
|---|---|
| `docker-compose.yml` | 12 services with health checks |
| `docker-compose.blue-green.yml` | Green deployment override |
| `.env` | Centralized config |
| `gateway/apisix.yaml` | API routes + rate limiting |
| `gateway/config.yaml` | APISIX standalone config |
| `elk/logstash/logstash.conf` | Per-service index routing |
| `elk/apm/apm-server.yml` | APM with RUM support |
| `elk/filebeat/filebeat.yml` | APISIX + Keycloak log shipping |
| `elk/elasticsearch/ilm-policy.json` | 7d hot → 30d warm → delete |
| `elk/elasticsearch/setup-ilm.sh` | ILM + index template setup |
````

## Architecture Highlights

- **Async logging**: Pino → Elasticsearch transport, never blocks request handling
- **Per-service indices**: `sms-service-logs`, `whatsapp-service-logs`, etc.
- **APISIX + Keycloak logs**: Extracted via Filebeat Docker autodiscovery → Logstash → ES
- **Circuit breaker**: Transaction service protects downstream SMS/WhatsApp calls
- **Retry**: Exponential backoff with jitter on inter-service calls
- **Rate limiting**: Redis sliding window with atomic Lua script
- **APM**: Full latency/throughput/error tracking via Elastic APM agents
- **ILM**: Automatic index lifecycle management with rollover

## How to Run

```bash
cd d:\apps\ELK-demo

# Build all images
docker compose build

# Start everything
docker compose up -d

# Wait for Elasticsearch to be healthy, then set up ILM
bash elk/elasticsearch/setup-ilm.sh

# Open the dashboard
# Frontend: http://localhost:9080
# Kibana:   http://localhost:5601
# Keycloak: http://localhost:8180
```

## Verification Checklist

| Check | Command |
|---|---|
| All containers up | `docker compose ps` |
| ES healthy | `curl http://localhost:9200/_cluster/health` |
| Indices created | `curl http://localhost:9200/_cat/indices?v` |
| SMS health | `curl http://localhost:3001/health` |
| Send SMS | `curl -X POST http://localhost:9080/api/sms/send-sms -H "Content-Type: application/json" -d '{"to":"+1","message":"test"}'` |
| APM data | Kibana → Observability → APM |
