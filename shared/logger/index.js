'use strict';

const pino = require('pino');

/**
 * Creates a structured Pino logger with async Elasticsearch transport.
 * All logs follow the standardized schema and are sent non-blocking.
 *
 * @param {Object} opts
 * @param {string} opts.serviceName - e.g. 'sms-service'
 * @param {string} opts.serviceVersion - e.g. '1.0.0'
 * @param {string} [opts.environment] - defaults to NODE_ENV
 * @param {string} [opts.logLevel] - defaults to 'info'
 * @param {string} [opts.elasticsearchUrl] - ES node URL
 * @returns {pino.Logger}
 */
function createLogger({
    serviceName,
    serviceVersion = '1.0.0',
    environment = process.env.NODE_ENV || 'development',
    logLevel = process.env.LOG_LEVEL || 'info',
    elasticsearchUrl = process.env.ELASTICSEARCH_URL || 'http://elasticsearch:9200',
} = {}) {
    const targets = [
        // Console transport (always on)
        {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
            level: logLevel,
        },
        // Elasticsearch async transport
        {
            target: 'pino-elasticsearch',
            options: {
                index: `${serviceName}-logs`,
                node: elasticsearchUrl,
                esVersion: 8,
                flushBytes: 1000,
                flushInterval: 5000,
                opType: 'create',
                // Connection resilience
                Connection: 'http',
                auth: undefined,
            },
            level: logLevel,
        },
    ];

    const transport = pino.transport({ targets });

    const logger = pino(
        {
            level: logLevel,
            base: {
                'service.name': serviceName,
                'service.version': serviceVersion,
                environment,
            },
            timestamp: pino.stdTimeFunctions.isoTime,
            formatters: {
                level(label) {
                    return { 'log.level': label };
                },
            },
            serializers: {
                err: pino.stdSerializers.err,
                req: pino.stdSerializers.req,
                res: pino.stdSerializers.res,
            },
        },
        transport,
    );

    // Structured log helpers
    logger.logRequest = function (req, res, responseTimeMs, extra = {}) {
        const logData = {
            correlation_id: req.correlationId,
            request_id: req.requestId,
            'http.method': req.method,
            'http.path': req.originalUrl || req.url,
            'http.status_code': res.statusCode,
            response_time_ms: responseTimeMs,
            'user.id': req.userId || null,
            ...extra,
        };

        if (res.statusCode >= 500) {
            this.error(logData, `${req.method} ${req.originalUrl} ${res.statusCode}`);
        } else if (res.statusCode >= 400) {
            this.warn(logData, `${req.method} ${req.originalUrl} ${res.statusCode}`);
        } else {
            this.info(logData, `${req.method} ${req.originalUrl} ${res.statusCode}`);
        }
    };

    logger.logBusiness = function (event, data = {}) {
        this.info({ business_event: event, ...data }, event);
    };

    logger.logError = function (error, context = {}) {
        this.error(
            {
                'error.code': error.code || 'UNKNOWN',
                'error.message': error.message,
                'error.stack': error.stack,
                ...context,
            },
            error.message,
        );
    };

    return logger;
}

module.exports = { createLogger };
