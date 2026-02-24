'use strict';

/**
 * Retry an async function with exponential backoff and jitter.
 *
 * @param {Function} fn - The async function to retry
 * @param {Object} opts
 * @param {number} [opts.maxRetries=3] - Maximum retry attempts
 * @param {number} [opts.baseDelay=500] - Base delay in ms
 * @param {number} [opts.maxDelay=10000] - Maximum delay cap in ms
 * @param {pino.Logger} [opts.logger] - Logger instance
 * @param {string} [opts.operationName='operation'] - For log messages
 * @param {Object} [opts.context={}] - Additional context for logs
 * @returns {Promise<*>} - Result of the function
 */
async function retryWithBackoff(fn, {
    maxRetries = 3,
    baseDelay = 500,
    maxDelay = 10000,
    logger,
    operationName = 'operation',
    context = {},
} = {}) {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        try {
            const result = await fn();
            if (attempt > 1 && logger) {
                logger.info(
                    { retry_attempt: attempt - 1, operation: operationName, ...context },
                    `${operationName} succeeded after ${attempt - 1} retries`,
                );
            }
            return result;
        } catch (error) {
            lastError = error;

            if (attempt > maxRetries) {
                if (logger) {
                    logger.error(
                        {
                            retry_attempt: attempt - 1,
                            max_retries: maxRetries,
                            operation: operationName,
                            'error.message': error.message,
                            ...context,
                        },
                        `${operationName} failed after ${maxRetries} retries`,
                    );
                }
                throw error;
            }

            // Exponential backoff with jitter
            const exponentialDelay = baseDelay * Math.pow(2, attempt - 1);
            const jitter = Math.random() * baseDelay;
            const delay = Math.min(exponentialDelay + jitter, maxDelay);

            if (logger) {
                logger.warn(
                    {
                        retry_attempt: attempt,
                        max_retries: maxRetries,
                        next_delay_ms: Math.round(delay),
                        operation: operationName,
                        'error.message': error.message,
                        ...context,
                    },
                    `${operationName} failed, retrying in ${Math.round(delay)}ms (attempt ${attempt}/${maxRetries})`,
                );
            }

            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }

    throw lastError;
}

module.exports = { retryWithBackoff };
