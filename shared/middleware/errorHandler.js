'use strict';

/**
 * Global Express error handler middleware.
 * Logs structured error data and returns a JSON error response.
 *
 * @param {pino.Logger} logger - Shared Pino logger instance
 */
function errorHandlerMiddleware(logger) {
    // eslint-disable-next-line no-unused-vars
    return (err, req, res, _next) => {
        const statusCode = err.statusCode || 500;

        logger.logError(err, {
            correlation_id: req.correlationId,
            request_id: req.requestId,
            'http.method': req.method,
            'http.path': req.originalUrl,
            'http.status_code': statusCode,
        });

        res.status(statusCode).json({
            error: {
                code: err.code || 'INTERNAL_ERROR',
                message: err.message || 'An unexpected error occurred',
                correlation_id: req.correlationId,
                request_id: req.requestId,
            },
        });
    };
}

module.exports = { errorHandlerMiddleware };
