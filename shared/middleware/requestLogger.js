'use strict';

/**
 * Express middleware that logs every request/response with structured fields.
 * Captures response time, status code, method, path.
 *
 * @param {pino.Logger} logger - Shared Pino logger instance
 */
function requestLoggerMiddleware(logger) {
    return (req, res, next) => {
        const startTime = process.hrtime.bigint();

        // Hook into response finish
        res.on('finish', () => {
            const endTime = process.hrtime.bigint();
            const responseTimeMs = Number(endTime - startTime) / 1e6;

            logger.logRequest(req, res, Math.round(responseTimeMs * 100) / 100);
        });

        next();
    };
}

module.exports = { requestLoggerMiddleware };
