'use strict';

const apm = require('elastic-apm-node').start({
    serviceName: 'notification-aggregator',
    serviceVersion: '1.0.0',
    serverUrl: process.env.APM_SERVER_URL || 'http://apm-server:8200',
    environment: process.env.NODE_ENV || 'development',
    captureBody: 'all',
    captureHeaders: true,
    transactionSampleRate: 1.0,
    active: process.env.APM_ACTIVE !== 'false',
});

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { createLogger } = require('/app/shared/logger');
const { correlationMiddleware } = require('/app/shared/middleware/correlationId');
const { requestLoggerMiddleware } = require('/app/shared/middleware/requestLogger');
const { errorHandlerMiddleware } = require('/app/shared/middleware/errorHandler');
const { createCircuitBreaker } = require('/app/shared/circuit-breaker');

const SERVICE_NAME = 'notification-aggregator';
const PORT = process.env.PORT || 3004;

const logger = createLogger({
    serviceName: SERVICE_NAME,
    serviceVersion: '1.0.0',
});

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(correlationMiddleware);
app.use(requestLoggerMiddleware(logger));

// ───── Downstream health check helpers ─────
function checkServiceHealth(host, port) {
    return new Promise((resolve, reject) => {
        const req = http.get(`http://${host}:${port}/health`, { timeout: 3000 }, (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch {
                    reject(new Error('Invalid health response'));
                }
            });
        });
        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Health check timeout'));
        });
    });
}

const smsHealthCircuit = createCircuitBreaker(
    () => checkServiceHealth('sms-service', 3001),
    { name: 'sms-health', logger, timeout: 3000, resetTimeout: 10000 },
);

const whatsappHealthCircuit = createCircuitBreaker(
    () => checkServiceHealth('whatsapp-service', 3002),
    { name: 'whatsapp-health', logger, timeout: 3000, resetTimeout: 10000 },
);

const transactionHealthCircuit = createCircuitBreaker(
    () => checkServiceHealth('transaction-service', 3003),
    { name: 'transaction-health', logger, timeout: 3000, resetTimeout: 10000 },
);

// ───── Health Check ─────
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: SERVICE_NAME,
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
    });
});

// ───── Notification Status Aggregation ─────
app.get('/notifications/status', async (req, res) => {
    const results = {};

    const checks = [
        { name: 'sms-service', circuit: smsHealthCircuit },
        { name: 'whatsapp-service', circuit: whatsappHealthCircuit },
        { name: 'transaction-service', circuit: transactionHealthCircuit },
    ];

    for (const check of checks) {
        try {
            const health = await check.circuit.fire();
            results[check.name] = { status: 'healthy', ...health };
        } catch (err) {
            results[check.name] = { status: 'unhealthy', error: err.message };
            logger.warn(
                {
                    correlation_id: req.correlationId,
                    downstream_service: check.name,
                    'error.message': err.message,
                },
                `${check.name} health check failed`,
            );
        }
    }

    const allHealthy = Object.values(results).every((r) => r.status === 'healthy');

    logger.logBusiness('notification.status.check', {
        correlation_id: req.correlationId,
        request_id: req.requestId,
        all_healthy: allHealthy,
        services: Object.keys(results),
    });

    res.json({
        overall_status: allHealthy ? 'healthy' : 'degraded',
        services: results,
        timestamp: new Date().toISOString(),
        correlation_id: req.correlationId,
    });
});

app.use(errorHandlerMiddleware(logger));

app.listen(PORT, () => {
    logger.info({ port: PORT }, `${SERVICE_NAME} started on port ${PORT}`);
});

module.exports = app;
