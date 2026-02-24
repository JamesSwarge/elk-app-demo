# Architecture Overview

## System Diagram

```
                        ┌─────────────────────┐
                        │   Next.js Frontend   │ :3000
                        │   (Demo Dashboard)   │
                        └──────────┬──────────┘
                                   │
                        ┌──────────▼──────────┐
                        │   APISIX Gateway     │ :9080
                        │   (Rate Limiting,    │
                        │    CORS, Routing)    │
                        └──────────┬──────────┘
                                   │
            ┌──────────────────────┼──────────────────────┐
            │                      │                      │
  ┌─────────▼─────────┐ ┌─────────▼─────────┐ ┌─────────▼─────────┐
  │   SMS Service      │ │ WhatsApp Service   │ │Transaction Service│
  │   :3001            │ │ :3002              │ │ :3003             │
  │                    │ │                    │ │  ┌─Circuit Breaker│
  │  • Structured Log  │ │  • Structured Log  │ │  ├─Retry Logic    │
  │  • APM Agent       │ │  • APM Agent       │ │  └─Calls SMS+WA  │
  │  • Rate Limiting   │ │  • Rate Limiting   │ │  • APM Agent      │
  └────────┬───────────┘ └────────┬───────────┘ └────────┬──────────┘
           │                      │                      │
           └──────────────────────┼──────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
┌─────────▼─────────┐  ┌─────────▼─────────┐  ┌─────────▼─────────┐
│      Redis         │  │   Elasticsearch    │  │    APM Server     │
│  (Rate Limiting,   │  │ (Log Storage,      │  │  (Performance     │
│   Caching)  :6379  │  │  Search)    :9200  │  │   Monitoring)     │
└────────────────────┘  └─────────┬──────────┘  │            :8200  │
                                  │              └───────────────────┘
                        ┌─────────▼──────────┐
                        │      Kibana         │
                        │  (Dashboards, APM   │
                        │   UI)       :5601   │
                        └─────────────────────┘

     ┌────────────────────────────────────────────────────┐
     │  Filebeat → Logstash → Elasticsearch               │
     │  (APISIX & Keycloak container logs)                │
     └────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Purpose | Port |
|-----------|---------|------|
| **Frontend** | Demo dashboard — trigger APIs, view responses | 3000 |
| **APISIX** | API Gateway — routing, rate limiting, CORS | 9080 |
| **Keycloak** | Identity provider (dev mode) | 8180 |
| **SMS Service** | Simulated SMS sending with structured logging | 3001 |
| **WhatsApp Service** | Simulated WhatsApp delivery with structured logging | 3002 |
| **Transaction Service** | Transaction processing with circuit breaker + retry | 3003 |
| **Notification Aggregator** | Health check aggregation across services | 3004 |
| **Redis** | Distributed rate limiting (sliding window) | 6379 |
| **Elasticsearch** | Log storage, search, analytics | 9200 |
| **Kibana** | Visualization, dashboards, APM UI | 5601 |
| **Logstash** | Log pipeline — parsing, routing to per-service indices | 5000/5044 |
| **APM Server** | Application performance monitoring collection | 8200 |
| **Filebeat** | Ships APISIX & Keycloak container logs to Logstash | — |

## Resilience Patterns

### Circuit Breaker (opossum)
- **Closed**: Normal operation, requests pass through
- **Open**: After error threshold exceeded, requests fail-fast for `resetTimeout` ms
- **Half-Open**: Single test request allowed to check recovery
- All state transitions logged to Elasticsearch

### Retry (Exponential Backoff)
- Base delay × 2^attempt + random jitter
- Max 3 retries by default
- Each attempt logged with operation name and context

### Rate Limiting (Redis Sliding Window)
- Lua script for atomic check-and-increment
- Per-IP tracking with configurable window
- Fail-open if Redis is unavailable
- 429 responses with `Retry-After` header

## Data Flow

1. **Request** → APISIX Gateway (rate limit, route)
2. **Service** → Process with artificial delay + 20% failure simulation
3. **Logging** → Pino async transport → Elasticsearch (per-service index)
4. **APM** → Elastic APM agent → APM Server → Elasticsearch
5. **Visualization** → Kibana dashboards and APM UI
