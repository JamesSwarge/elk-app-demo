# Production Hardening Guide

## 1. Security

### Enable Elasticsearch security
```yaml
# docker-compose.yml — elasticsearch
environment:
  - xpack.security.enabled=true
  - xpack.security.http.ssl.enabled=true
  - xpack.security.transport.ssl.enabled=true
```

### Enable APISIX authentication
- Add `key-auth` or `jwt-auth` plugin to routes
- Integrate with Keycloak for OAuth2/OIDC

### Secrets management
- Replace `.env` with Docker secrets or HashiCorp Vault
- Never commit credentials to version control
- Use environment-specific config files

### Network policies
- Restrict service-to-service communication
- Only APISIX should be publicly accessible
- ES/Kibana/APM should not be exposed externally

## 2. TLS/SSL
- Terminate TLS at APISIX (port 9443)
- Enable inter-node TLS for Elasticsearch
- Use cert-manager in Kubernetes for auto-renewal

## 3. Resource Limits

Add to every service in `docker-compose.yml`:
```yaml
deploy:
  resources:
    limits:
      cpus: '1.0'
      memory: 512M
    reservations:
      cpus: '0.25'
      memory: 128M
```

## 4. Logging Hardening
- Set `LOG_LEVEL=warn` in production (reduce volume)
- Enable `flushBytes: 5000` and `flushInterval: 10000` for batch efficiency
- Use dedicated Logstash instances for high-volume services
- Consider sampling for extremely high-traffic services

## 5. Monitoring
- Set up Elasticsearch cluster health alerts
- Monitor disk space (ES can fill up fast)
- Set up APM alerting for error rate > threshold
- Monitor Redis memory usage

## 6. Backup
- Snapshot Elasticsearch indices to S3/Azure Blob
- Export Kibana saved objects regularly
- Version control all configuration files

## 7. CI/CD
- Build Docker images in CI pipeline
- Tag images with git commit SHA
- Run health checks post-deploy
- Implement canary or blue-green deployment at APISIX layer

## 8. Performance
- Enable HTTP/2 in APISIX
- Use Redis connection pooling
- Enable gzip compression in APISIX
- Pre-warm Elasticsearch indices
- Use index templates with appropriate shard counts
