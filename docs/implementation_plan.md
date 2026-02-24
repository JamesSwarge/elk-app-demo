# Production-Grade Microservices Architecture with ELK Stack

Build a complete enterprise microservices platform at `d:\apps\ELK-demo` with centralized ELK logging, Elastic APM, resilience patterns, and blue-green deployment readiness.

## User Review Required

> [!IMPORTANT]
> **APISIX & Keycloak**: These are used as pre-built Docker images with declarative config — no custom code. APISIX routes traffic to backend services; Keycloak provides auth. Is this acceptable, or do you want a custom gateway/auth implementation?

> [!WARNING]
> **Resource requirements**: The full stack (Elasticsearch, Kibana, Logstash, APM Server, Redis, APISIX, Keycloak, 4 microservices, Next.js frontend) requires **~10-12 GB RAM**. Ensure Docker Desktop is configured accordingly.

> [!IMPORTANT]
> **Next.js frontend**: Will be a lightweight demo dashboard for triggering the 3 demo endpoints and viewing responses. Not a full production UI. Is this sufficient?

---

## Proposed Folder Structure

```
ELK-demo/
├── docker-compose.yml                  # Main infrastructure
├── docker-compose.blue-green.yml       # Blue-green override
├── .env                                # Environment variables
├── shared/                             # Shared Node.js libraries
│   ├── logger/                         # Pino logger + ELK transport
│   ├── middleware/                      # Correlation ID, request ID, error handler
│   ├── circuit-breaker/                # Opossum wrapper
│   ├── retry/                          # Exponential backoff
│   ├── rate-limiter/                   # Redis-based rate limiter
│   └── package.json
├── services/
│   ├── sms-service/                    # SMS microservice
│   ├── whatsapp-service/               # WhatsApp microservice
│   ├── transaction-service/            # Transaction microservice
│   └── notification-aggregator/        # Aggregator service
├── gateway/                            # APISIX config
│   └── apisix.yaml
├── keycloak/                           # Keycloak realm config
├── elk/
│   ├── elasticsearch/
│   │   └── ilm-policy.json             # ILM lifecycle policies
│   ├── logstash/
│   │   ├── logstash.conf               # Pipeline config
│   │   └── pipelines.yml
│   ├── kibana/
│   │   └── export.ndjson               # Saved objects (dashboards, index patterns)
│   └── apm/
│       └── apm-server.yml
├── frontend/                           # Next.js demo dashboard
│   ├── src/app/
│   └── package.json
└── docs/
    ├── architecture.md
    ├── kibana-setup.md
    ├── scaling-guide.md
    └── production-hardening.md
```

---

## Proposed Changes

### Shared Libraries (`shared/`)

Reusable Node.js packages consumed by all microservices via Docker volume mount.

#### [NEW] [package.json](file:///d:/apps/ELK-demo/shared/package.json)
Dependencies: `pino`, `pino-elasticsearch`, `opossum`, `ioredis`, `uuid`, `elastic-apm-node`

#### [NEW] [logger/index.js](file:///d:/apps/ELK-demo/shared/logger/index.js)
- Pino logger with structured JSON output matching the required schema
- Async transport to Elasticsearch via `pino-elasticsearch`
- Auto-injects `service.name`, `service.version`, `environment`, `timestamp`
- Separate index per service (`sms-service-logs`, etc.)
- Non-blocking — logs sent asynchronously

#### [NEW] [middleware/correlationId.js](file:///d:/apps/ELK-demo/shared/middleware/correlationId.js)
- Express middleware: reads `x-correlation-id` header or generates UUID
- Attaches `correlationId` and `requestId` to `req` and logger context

#### [NEW] [middleware/errorHandler.js](file:///d:/apps/ELK-demo/shared/middleware/errorHandler.js)
- Global Express error handler with structured error logging

#### [NEW] [middleware/requestLogger.js](file:///d:/apps/ELK-demo/shared/middleware/requestLogger.js)
- Logs every request/response with timing, status, path, method

#### [NEW] [circuit-breaker/index.js](file:///d:/apps/ELK-demo/shared/circuit-breaker/index.js)
- Wraps `opossum` circuit breaker
- Configurable thresholds (open/half-open/closed)
- Logs state transitions via shared logger

#### [NEW] [retry/index.js](file:///d:/apps/ELK-demo/shared/retry/index.js)
- Exponential backoff with jitter
- Configurable max retries (default: 3)
- Logs each retry attempt

#### [NEW] [rate-limiter/index.js](file:///d:/apps/ELK-demo/shared/rate-limiter/index.js)
- Redis-based sliding window rate limiter
- Per-IP limiting (configurable window + max requests)
- Logs violations with 429 response

---

### Backend Microservices

Each service follows identical structure. All use shared libraries.

#### [NEW] SMS Service (`services/sms-service/`)
- `server.js` — Express app with APM agent init
- `routes/sms.js` — `POST /send-sms` endpoint
- `Dockerfile` — Node 20 Alpine
- `package.json`
- Simulates: 100-1500ms delay, 20% failure rate
- Logs: `sms.status = sent | failed`

#### [NEW] WhatsApp Service (`services/whatsapp-service/`)
- Same structure as SMS
- `POST /send-whatsapp`
- Logs: `whatsapp.status = delivered | failed`

#### [NEW] Transaction Service (`services/transaction-service/`)
- Same structure
- `POST /create-transaction`
- Calls SMS + WhatsApp services (demonstrates inter-service calls, circuit breaker, retry)
- Logs: `transaction.status = success | failed`, `transaction.id`

#### [NEW] Notification Aggregator (`services/notification-aggregator/`)
- Aggregates notification status from SMS + WhatsApp
- `GET /notifications/status`
- Demonstrates circuit breaker on downstream calls

---

### Infrastructure Configuration

#### [NEW] [docker-compose.yml](file:///d:/apps/ELK-demo/docker-compose.yml)

| Service | Image | Ports |
|---------|-------|-------|
| Elasticsearch | `elasticsearch:8.12.0` | 9200 |
| Kibana | `kibana:8.12.0` | 5601 |
| Logstash | `logstash:8.12.0` | 5044, 5000 |
| APM Server | `elastic/apm-server:8.12.0` | 8200 |
| Redis | `redis:7-alpine` | 6379 |
| APISIX | `apache/apisix:3.8.0-debian` | 9080 |
| Keycloak | `quay.io/keycloak/keycloak:23.0` | 8180 |
| SMS Service | Custom build | 3001 |
| WhatsApp Service | Custom build | 3002 |
| Transaction Service | Custom build | 3003 |
| Notification Aggregator | Custom build | 3004 |
| Frontend | Custom build | 3000 |

- All services on shared `elk-network` bridge network
- Health checks on all containers
- Resource limits on ELK services
- Named volumes for Elasticsearch data

#### [NEW] [.env](file:///d:/apps/ELK-demo/.env)
All configurable values: ES host, Redis host, APM URL, service versions, log levels

#### [NEW] [docker-compose.blue-green.yml](file:///d:/apps/ELK-demo/docker-compose.blue-green.yml)
- Override file demonstrating blue/green deployment
- Duplicate service definitions with `-blue` / `-green` suffixes
- APISIX routes switch between versions
- `docker compose -f docker-compose.yml -f docker-compose.blue-green.yml up`

---

### ELK Configuration

#### [NEW] [elk/logstash/logstash.conf](file:///d:/apps/ELK-demo/elk/logstash/logstash.conf)
- TCP input on port 5000 (JSON codec)
- Filters: parse `service.name`, add `@timestamp`
- Output: route to per-service indices (`sms-service-logs-*`, etc.)
- Apply ILM policy on index creation

#### [NEW] [elk/elasticsearch/ilm-policy.json](file:///d:/apps/ELK-demo/elk/elasticsearch/ilm-policy.json)
- Hot phase: 7 days, rollover at 50GB
- Warm phase: 30 days, force merge, shrink
- Delete phase: after 30 days
- One policy per service index pattern

#### [NEW] [elk/apm/apm-server.yml](file:///d:/apps/ELK-demo/elk/apm/apm-server.yml)
- Output to Elasticsearch
- RUM enabled for frontend

---

### API Gateway (APISIX)

#### [NEW] [gateway/apisix.yaml](file:///d:/apps/ELK-demo/gateway/apisix.yaml)
- Routes: `/api/sms/*` → sms-service, `/api/whatsapp/*` → whatsapp-service, `/api/transaction/*` → transaction-service, `/api/notifications/*` → notification-aggregator
- Rate limiting plugin enabled
- CORS plugin enabled

---

### Frontend (Next.js)

#### [NEW] `frontend/` directory
- Next.js 15 app with demo dashboard
- 3 action buttons: Send SMS, Send WhatsApp, Create Transaction
- Response viewer showing success/failure/circuit breaker states
- Simple, functional UI — not production frontend

---

### Documentation

#### [NEW] [docs/architecture.md](file:///d:/apps/ELK-demo/docs/architecture.md)
Architecture overview with component diagram

#### [NEW] [docs/kibana-setup.md](file:///d:/apps/ELK-demo/docs/kibana-setup.md)
Step-by-step: index patterns, dashboards, visualizations, filters

#### [NEW] [docs/scaling-guide.md](file:///d:/apps/ELK-demo/docs/scaling-guide.md)
Horizontal scaling via replicas, Kubernetes migration path

#### [NEW] [docs/production-hardening.md](file:///d:/apps/ELK-demo/docs/production-hardening.md)
Security, TLS, secrets management, resource limits, backup

---

## Verification Plan

### Automated Tests

1. **Docker Compose build & start**
   ```bash
   cd d:\apps\ELK-demo
   docker compose build --no-cache
   docker compose up -d
   ```
   All containers should reach healthy state within 2 minutes.

2. **Health check validation**
   ```bash
   curl http://localhost:3001/health   # SMS
   curl http://localhost:3002/health   # WhatsApp
   curl http://localhost:3003/health   # Transaction
   curl http://localhost:3004/health   # Notification Aggregator
   ```
   All should return `200 OK` with `{ "status": "ok", "service": "..." }`.

3. **Endpoint smoke tests**
   ```bash
   # Send SMS
   curl -X POST http://localhost:9080/api/sms/send-sms -H "Content-Type: application/json" -d '{"to":"+1234567890","message":"test"}'

   # Send WhatsApp
   curl -X POST http://localhost:9080/api/whatsapp/send-whatsapp -H "Content-Type: application/json" -d '{"to":"+1234567890","message":"test"}'

   # Create Transaction
   curl -X POST http://localhost:9080/api/transaction/create-transaction -H "Content-Type: application/json" -d '{"amount":100,"currency":"USD","recipient":"+1234567890"}'
   ```
   Should return success or simulated failure responses.

4. **Elasticsearch index verification**
   ```bash
   curl http://localhost:9200/_cat/indices?v
   ```
   Should show indices: `sms-service-logs-*`, `whatsapp-service-logs-*`, `transaction-service-logs-*`, `auth-service-logs-*`.

### Manual Verification

1. **Kibana**: Open `http://localhost:5601` → Discover → verify logs appear with all structured fields
2. **APM**: Kibana → APM → verify services appear with latency/throughput/error metrics
3. **Circuit Breaker**: Send 10+ rapid requests to trigger failures → verify circuit breaker opens → check logs for state transition
4. **Rate Limiting**: Send burst of requests → verify 429 responses → check logs for rate-limit violation entries
5. **Scaling**: `docker compose up -d --scale sms-service=3` → verify 3 instances serve traffic
