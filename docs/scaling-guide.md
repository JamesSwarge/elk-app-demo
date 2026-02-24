# Scaling Guide

## Horizontal Scaling with Docker Compose

### Scale individual services
```bash
# Scale SMS service to 3 replicas
docker compose up -d --scale sms-service=3

# Scale WhatsApp service to 5 replicas
docker compose up -d --scale whatsapp-service=5

# Scale multiple services
docker compose up -d --scale sms-service=3 --scale whatsapp-service=3 --scale transaction-service=2
```

> **Note**: When scaling, remove `container_name` from docker-compose.yml (it enforces uniqueness). APISIX round-robin will automatically load balance across replicas via Docker DNS.

### Verify scaling
```bash
docker compose ps
# Should show multiple instances of the scaled service

curl http://localhost:9080/api/sms/send-sms -X POST \
  -H "Content-Type: application/json" \
  -d '{"to":"+1","message":"test"}'
# Different container IDs in logs show load balancing working
```

## Log Ingestion at Scale

The architecture separates log ingestion from business logic:

1. **Pino async transport** — Logs are buffered and sent non-blocking. Business logic never waits for log delivery.
2. **Logstash pipeline** — Acts as a buffer/queue between services and Elasticsearch. Can handle burst traffic.
3. **Elasticsearch ILM** — Automatic rollover prevents index sizes from becoming unmanageable.

### If log volume becomes a bottleneck:
- Scale Logstash: `docker compose up -d --scale logstash=3`
- Add Kafka/RabbitMQ between services and Logstash for higher throughput
- Increase `flushInterval`/`flushBytes` in the Pino ES transport to batch more

## Kubernetes Migration Path

This Docker Compose architecture maps directly to Kubernetes:

| Docker Compose | Kubernetes |
|---|---|
| Service definition | Deployment + Service |
| `docker compose scale` | `kubectl scale` / HPA |
| Named volumes | PersistentVolumeClaims |
| `elk-network` | Kubernetes namespace + Service DNS |
| `.env` file | ConfigMap + Secret |
| Health checks | Liveness + Readiness probes |
| `deploy.resources.limits` | Resource requests/limits |
| Container labels | Pod labels + annotations |
| APISIX | Kubernetes Ingress + APISIX Ingress Controller |

### Key Kubernetes additions:
1. **HPA (Horizontal Pod Autoscaler)** — Auto-scale based on CPU/memory/custom metrics
2. **PDB (Pod Disruption Budget)** — Ensure minimum replicas during updates
3. **Network Policies** — Restrict inter-service communication
4. **Helm charts** — Package and version each service independently
5. **ECK (Elastic Cloud on Kubernetes)** — Operator for managing ES/Kibana/APM

### Example HPA
```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: sms-service-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: sms-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
```

## Elasticsearch Scaling

For production ES clusters:
1. **Multi-node**: Change `discovery.type` from `single-node` to cluster discovery
2. **Dedicated roles**: Separate master, data, and ingest nodes
3. **Hot-warm-cold**: Use ILM to tier data across different node types
4. **Cross-cluster search**: For multi-region deployments
