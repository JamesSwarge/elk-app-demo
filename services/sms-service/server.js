'use strict';

// ───── Elastic APM (MUST be first require) ─────
const apm = require('elastic-apm-node').start({
    serviceName: 'sms-service',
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
const { createLogger } = require('/app/shared/logger');
const { correlationMiddleware } = require('/app/shared/middleware/correlationId');
const { requestLoggerMiddleware } = require('/app/shared/middleware/requestLogger');
const { errorHandlerMiddleware } = require('/app/shared/middleware/errorHandler');
const { createRateLimiter } = require('/app/shared/rate-limiter');
const smsRoutes = require('./routes/sms');

const SERVICE_NAME = 'sms-service';
const PORT = process.env.PORT || 3001;

// Create logger
const logger = createLogger({
    serviceName: SERVICE_NAME,
    serviceVersion: '1.0.0',
});

const app = express();

// ───── Middleware ─────
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(correlationMiddleware);
app.use(requestLoggerMiddleware(logger));
app.use(createRateLimiter({ logger, maxRequests: 50, windowMs: 60000 }));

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

// ───── Routes ─────
app.use('/', smsRoutes(logger));

// ───── Error Handler ─────
app.use(errorHandlerMiddleware(logger));

// ───── Start Server ─────
app.listen(PORT, () => {
    logger.info({ port: PORT }, `${SERVICE_NAME} started on port ${PORT}`);
});

module.exports = app;
