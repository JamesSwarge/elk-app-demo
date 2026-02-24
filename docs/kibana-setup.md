# Kibana Setup Guide

## Prerequisites
- Stack is running: `docker compose up -d`
- Elasticsearch is healthy: `curl http://localhost:9200/_cluster/health`
- ILM setup completed: `bash elk/elasticsearch/setup-ilm.sh`
- Generate some logs by hitting the demo endpoints a few times

## 1. Create Index Patterns

1. Open **Kibana**: http://localhost:5601
2. Go to **Stack Management** → **Data Views** (or Index Patterns)
3. Create the following data views:

| Data View Name | Index Pattern | Time Field |
|---|---|---|
| SMS Logs | `sms-service-logs-*` | `@timestamp` |
| WhatsApp Logs | `whatsapp-service-logs-*` | `@timestamp` |
| Transaction Logs | `transaction-service-logs-*` | `@timestamp` |
| Notification Logs | `notification-aggregator-logs-*` | `@timestamp` |
| APISIX Logs | `apisix-gateway-logs-*` | `@timestamp` |
| Keycloak Logs | `keycloak-auth-logs-*` | `@timestamp` |
| All Services | `*-logs-*` | `@timestamp` |

## 2. Useful Filters in Discover

### Filter by service
```
service.name: "sms-service"
```

### Filter by log level
```
log.level: "error"
```

### Failed transactions
```
transaction.status: "failed"
```

### Circuit breaker events
```
circuit: * AND state: "OPEN"
```

### Rate limit violations
```
rate_limit: true
```

### Slow requests (> 1 second)
```
response_time_ms > 1000
```

## 3. Create Dashboards

### Dashboard: SMS Error Logs
1. **Discover** → Select `sms-service-logs-*`
2. Add filter: `log.level: "error"`
3. Save search as "SMS Error Logs"
4. **Dashboard** → Create → Add saved search

### Dashboard: Failed Transactions
1. **Discover** → Select `transaction-service-logs-*`
2. Add filter: `transaction.status: "failed"`
3. Save as "Failed Transactions"

### Dashboard: API Latency Trends
1. **Dashboard** → Create new
2. Add **Lens** visualization:
   - Type: Line chart
   - Index: `*-logs-*`
   - Y-axis: Average of `response_time_ms`
   - X-axis: `@timestamp` (date histogram)
   - Break down by: `service.name`

## 4. Visualizations

### Success Rate Percentage
- **Type**: Metric
- **Index**: `*-logs-*`
- **Metric**: Count where `http.status_code < 400` / Total Count × 100
- Use **TSVB** or **Lens** with filter ratio

### Average Response Time per Service
- **Type**: Bar chart (vertical)
- **Index**: `*-logs-*`
- **Y-axis**: Average `response_time_ms`
- **X-axis**: Terms `service.name`

### Error Distribution
- **Type**: Pie chart
- **Index**: `*-logs-*`
- **Slice by**: Terms `error.code`
- **Filter**: `log.level: "error"`

### Circuit Breaker Open Events
- **Type**: Timeline / Event chart
- **Index**: `*-logs-*`
- **Filter**: `state: "OPEN"`
- **Y-axis**: Count
- **X-axis**: `@timestamp`
- **Split**: `circuit` (service name)

### Rate Limit Violations Over Time
- **Type**: Area chart
- **Index**: `*-logs-*`
- **Filter**: `rate_limit: true`
- **Y-axis**: Count
- **X-axis**: `@timestamp`
- **Split**: `client_ip`

### Retry Attempt Trends
- **Type**: Line chart
- **Index**: `*-logs-*`
- **Filter**: `retry_attempt: *`
- **Y-axis**: Max of `retry_attempt`
- **X-axis**: `@timestamp`
- **Split**: `operation`

## 5. APM Setup

1. Go to **Observability** → **APM**
2. Services should auto-appear: `sms-service`, `whatsapp-service`, `transaction-service`, `notification-aggregator`
3. View per service:
   - **Latency** (avg, p95, p99)
   - **Throughput** (requests/min)
   - **Error rate** (%)
   - **Dependencies** (Redis, inter-service calls)

## 6. Verify ILM

1. **Stack Management** → **Index Lifecycle Policies**
2. Find `microservices-ilm-policy`
3. Verify phases: Hot (7d) → Warm (shrink, forcemerge) → Delete (30d)
4. Check index assignment: **Stack Management** → **Index Management** → filter by `*-logs-*`
