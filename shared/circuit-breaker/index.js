'use strict';

const CircuitBreaker = require('opossum');

/**
 * Creates an opossum circuit breaker wrapping an async function.
 * Logs state transitions (open / half-open / closed).
 *
 * @param {Function} asyncFn - The async function to protect
 * @param {Object} opts
 * @param {string} opts.name - Circuit name (for logging)
 * @param {pino.Logger} opts.logger - Pino logger
 * @param {number} [opts.timeout=3000] - Max execution time (ms)
 * @param {number} [opts.errorThresholdPercentage=50] - Error % to open
 * @param {number} [opts.resetTimeout=10000] - Time before half-open (ms)
 * @param {number} [opts.volumeThreshold=5] - Min requests before tripping
 * @returns {CircuitBreaker}
 */
function createCircuitBreaker(asyncFn, {
    name = 'default',
    logger,
    timeout = 3000,
    errorThresholdPercentage = 50,
    resetTimeout = 10000,
    volumeThreshold = 5,
} = {}) {
    const breaker = new CircuitBreaker(asyncFn, {
        timeout,
        errorThresholdPercentage,
        resetTimeout,
        volumeThreshold,
        name,
    });

    // Log state transitions
    breaker.on('open', () => {
        logger.warn(
            { circuit: name, state: 'OPEN' },
            `Circuit breaker [${name}] OPENED — requests will be short-circuited`,
        );
    });

    breaker.on('halfOpen', () => {
        logger.info(
            { circuit: name, state: 'HALF_OPEN' },
            `Circuit breaker [${name}] HALF-OPEN — testing next request`,
        );
    });

    breaker.on('close', () => {
        logger.info(
            { circuit: name, state: 'CLOSED' },
            `Circuit breaker [${name}] CLOSED — normal operation resumed`,
        );
    });

    breaker.on('fallback', () => {
        logger.warn(
            { circuit: name, event: 'FALLBACK' },
            `Circuit breaker [${name}] fallback invoked`,
        );
    });

    breaker.on('reject', () => {
        logger.error(
            { circuit: name, event: 'REJECT' },
            `Circuit breaker [${name}] rejected request (circuit is open)`,
        );
    });

    breaker.on('timeout', () => {
        logger.error(
            { circuit: name, event: 'TIMEOUT' },
            `Circuit breaker [${name}] timed out`,
        );
    });

    return breaker;
}

module.exports = { createCircuitBreaker };
