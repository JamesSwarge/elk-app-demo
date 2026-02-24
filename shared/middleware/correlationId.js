'use strict';

const { v4: uuidv4 } = require('uuid');

/**
 * Express middleware that extracts or generates correlation ID and request ID.
 * These IDs are attached to the request object and set as response headers.
 */
function correlationMiddleware(req, res, next) {
    // Correlation ID: propagated across services via header
    req.correlationId = req.headers['x-correlation-id'] || uuidv4();
    // Request ID: unique per individual request
    req.requestId = uuidv4();

    // Set on response headers for traceability
    res.setHeader('x-correlation-id', req.correlationId);
    res.setHeader('x-request-id', req.requestId);

    next();
}

module.exports = { correlationMiddleware };
