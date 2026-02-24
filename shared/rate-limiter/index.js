'use strict';

const Redis = require('ioredis');

/**
 * Creates a Redis-based sliding window rate limiter middleware.
 *
 * @param {Object} opts
 * @param {pino.Logger} opts.logger
 * @param {string} [opts.redisUrl] - Redis connection string
 * @param {number} [opts.windowMs=60000] - Time window in ms (default: 1 minute)
 * @param {number} [opts.maxRequests=100] - Max requests per window
 * @param {string} [opts.keyPrefix='rl:'] - Redis key prefix
 * @returns {Function} Express middleware
 */
function createRateLimiter({
    logger,
    redisUrl = process.env.REDIS_URL || 'redis://redis:6379',
    windowMs = 60000,
    maxRequests = 100,
    keyPrefix = 'rl:',
} = {}) {
    const redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 200,
        lazyConnect: true,
        enableReadyCheck: false,
    });

    redis.on('error', (err) => {
        if (logger) {
            logger.error({ 'error.message': err.message }, 'Redis rate limiter connection error');
        }
    });

    redis.connect().catch(() => {
        // Connection will be retried automatically
    });

    // Sliding window rate limiter using sorted sets
    const luaScript = `
    local key = KEYS[1]
    local now = tonumber(ARGV[1])
    local window = tonumber(ARGV[2])
    local limit = tonumber(ARGV[3])

    -- Remove expired entries
    redis.call('ZREMRANGEBYSCORE', key, 0, now - window)

    -- Count current entries
    local count = redis.call('ZCARD', key)

    if count < limit then
      -- Add current request
      redis.call('ZADD', key, now, now .. '-' .. math.random(100000))
      redis.call('PEXPIRE', key, window)
      return {0, limit - count - 1}
    else
      return {1, 0}
    end
  `;

    return async (req, res, next) => {
        try {
            const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
            const key = `${keyPrefix}${clientIp}`;
            const now = Date.now();

            const result = await redis.eval(luaScript, 1, key, now, windowMs, maxRequests);
            const [isLimited, remaining] = result;

            // Set rate limit headers
            res.setHeader('X-RateLimit-Limit', maxRequests);
            res.setHeader('X-RateLimit-Remaining', remaining);
            res.setHeader('X-RateLimit-Reset', Math.ceil((now + windowMs) / 1000));

            if (isLimited) {
                if (logger) {
                    logger.warn(
                        {
                            rate_limit: true,
                            client_ip: clientIp,
                            'http.method': req.method,
                            'http.path': req.originalUrl,
                            correlation_id: req.correlationId,
                        },
                        `Rate limit exceeded for ${clientIp}`,
                    );
                }

                return res.status(429).json({
                    error: {
                        code: 'RATE_LIMIT_EXCEEDED',
                        message: `Too many requests. Limit: ${maxRequests} per ${windowMs / 1000}s`,
                        retry_after: Math.ceil(windowMs / 1000),
                    },
                });
            }

            next();
        } catch (err) {
            // If Redis is down, let the request through (fail-open)
            if (logger) {
                logger.error(
                    { 'error.message': err.message },
                    'Rate limiter error — failing open',
                );
            }
            next();
        }
    };
}

module.exports = { createRateLimiter };
