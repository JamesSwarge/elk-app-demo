'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');

function simulateWhatsApp() {
    return new Promise((resolve, reject) => {
        const delay = Math.floor(Math.random() * 1400) + 100;
        setTimeout(() => {
            if (Math.random() < 0.2) {
                reject(new Error('WhatsApp API rate limit exceeded'));
            } else {
                resolve({ delivered: true, provider: 'whatsapp-business-api' });
            }
        }, delay);
    });
}

module.exports = function whatsappRoutes(logger) {
    const router = express.Router();

    router.post('/send-whatsapp', async (req, res) => {
        const { to, message } = req.body;
        const messageId = uuidv4();
        const startTime = Date.now();

        logger.info(
            {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                message_id: messageId,
                recipient: to,
            },
            'WhatsApp send request received',
        );

        try {
            const result = await simulateWhatsApp();
            const responseTime = Date.now() - startTime;

            logger.logBusiness('whatsapp.delivered', {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                message_id: messageId,
                'whatsapp.status': 'delivered',
                recipient: to,
                response_time_ms: responseTime,
                provider: result.provider,
            });

            res.json({
                success: true,
                message_id: messageId,
                status: 'delivered',
                to,
                response_time_ms: responseTime,
                correlation_id: req.correlationId,
            });
        } catch (error) {
            const responseTime = Date.now() - startTime;

            logger.logBusiness('whatsapp.failed', {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                message_id: messageId,
                'whatsapp.status': 'failed',
                recipient: to,
                response_time_ms: responseTime,
                'error.message': error.message,
            });

            res.status(503).json({
                success: false,
                message_id: messageId,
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
