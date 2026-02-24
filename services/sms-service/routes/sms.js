'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');

/**
 * Simulates SMS sending with artificial delay and random failure.
 */
function simulateSms() {
    return new Promise((resolve, reject) => {
        // Random delay between 100-1500ms
        const delay = Math.floor(Math.random() * 1400) + 100;

        setTimeout(() => {
            // 20% failure rate
            if (Math.random() < 0.2) {
                reject(new Error('SMS gateway timeout'));
            } else {
                resolve({ delivered: true, gateway: 'twilio-sim' });
            }
        }, delay);
    });
}

module.exports = function smsRoutes(logger) {
    const router = express.Router();

    /**
     * POST /send-sms
     * Simulates sending an SMS with artificial delay and failure
     */
    router.post('/send-sms', async (req, res) => {
        const { to, message } = req.body;
        const smsId = uuidv4();
        const startTime = Date.now();

        logger.info(
            {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                sms_id: smsId,
                recipient: to,
            },
            'SMS send request received',
        );

        try {
            const result = await simulateSms();
            const responseTime = Date.now() - startTime;

            logger.logBusiness('sms.sent', {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                sms_id: smsId,
                'sms.status': 'sent',
                recipient: to,
                response_time_ms: responseTime,
                gateway: result.gateway,
            });

            res.json({
                success: true,
                sms_id: smsId,
                status: 'sent',
                to,
                response_time_ms: responseTime,
                correlation_id: req.correlationId,
            });
        } catch (error) {
            const responseTime = Date.now() - startTime;

            logger.logBusiness('sms.failed', {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                sms_id: smsId,
                'sms.status': 'failed',
                recipient: to,
                response_time_ms: responseTime,
                'error.message': error.message,
            });

            res.status(503).json({
                success: false,
                sms_id: smsId,
                status: 'failed',
                error: error.message,
                to,
                response_time_ms: responseTime,
                correlation_id: req.correlationId,
            });
        }
    });

    return router;
};
