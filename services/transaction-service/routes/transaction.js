'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const http = require('http');
const { createCircuitBreaker } = require('/app/shared/circuit-breaker');
const { retryWithBackoff } = require('/app/shared/retry');

/**
 * Makes an HTTP POST request to a downstream service.
 */
function httpPost(url, body, correlationId) {
    return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        const postData = JSON.stringify(body);

        const options = {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.pathname,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData),
                'x-correlation-id': correlationId,
            },
            timeout: 5000,
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    if (res.statusCode >= 500) {
                        reject(new Error(parsed.error?.message || `HTTP ${res.statusCode}`));
                    } else {
                        resolve(parsed);
                    }
                } catch {
                    reject(new Error(`Invalid JSON response from ${url}`));
                }
            });
        });

        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error(`Request to ${url} timed out`));
        });

        req.write(postData);
        req.end();
    });
}

module.exports = function transactionRoutes(logger) {
    const router = express.Router();

    // Create circuit breakers for downstream services
    const smsCircuit = createCircuitBreaker(
        (body, correlationId) =>
            httpPost(
                `http://${process.env.SMS_SERVICE_HOST || 'sms-service'}:3001/send-sms`,
                body,
                correlationId,
            ),
        { name: 'sms-service', logger, timeout: 5000, resetTimeout: 15000 },
    );

    const whatsappCircuit = createCircuitBreaker(
        (body, correlationId) =>
            httpPost(
                `http://${process.env.WHATSAPP_SERVICE_HOST || 'whatsapp-service'}:3002/send-whatsapp`,
                body,
                correlationId,
            ),
        { name: 'whatsapp-service', logger, timeout: 5000, resetTimeout: 15000 },
    );

    /**
     * POST /create-transaction
     * Creates a transaction, then notifies via SMS + WhatsApp with
     * circuit breaker protection and retry logic.
     */
    router.post('/create-transaction', async (req, res) => {
        const { amount, currency, recipient } = req.body;
        const transactionId = uuidv4();
        const startTime = Date.now();

        logger.info(
            {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                'transaction.id': transactionId,
                amount,
                currency,
                recipient,
            },
            'Transaction creation started',
        );

        // Simulate transaction processing delay (100-1500ms)
        const processingDelay = Math.floor(Math.random() * 1400) + 100;
        await new Promise((resolve) => setTimeout(resolve, processingDelay));

        // 20% transaction failure
        if (Math.random() < 0.2) {
            const responseTime = Date.now() - startTime;

            logger.logBusiness('transaction.failed', {
                correlation_id: req.correlationId,
                request_id: req.requestId,
                'transaction.id': transactionId,
                'transaction.status': 'failed',
                amount,
                currency,
                response_time_ms: responseTime,
                'error.code': 'INSUFFICIENT_FUNDS',
                'error.message': 'Insufficient funds in account',
            });

            return res.status(400).json({
                success: false,
                transaction_id: transactionId,
                status: 'failed',
                error: 'Insufficient funds',
                response_time_ms: responseTime,
                correlation_id: req.correlationId,
            });
        }

        // Transaction succeeded — send notifications with circuit breaker + retry
        const notificationBody = {
            to: recipient,
            message: `Transaction ${transactionId}: ${currency} ${amount} processed successfully`,
        };

        const notifications = {};

        // SMS notification with retry
        try {
            notifications.sms = await retryWithBackoff(
                () => smsCircuit.fire(notificationBody, req.correlationId),
                {
                    maxRetries: 2,
                    baseDelay: 300,
                    logger,
                    operationName: 'sms-notification',
                    context: { 'transaction.id': transactionId, correlation_id: req.correlationId },
                },
            );
        } catch (err) {
            notifications.sms = { success: false, error: err.message };
            logger.warn(
                {
                    correlation_id: req.correlationId,
                    'transaction.id': transactionId,
                    'error.message': err.message,
                },
                'SMS notification failed after retries',
            );
        }

        // WhatsApp notification with retry
        try {
            notifications.whatsapp = await retryWithBackoff(
                () => whatsappCircuit.fire(notificationBody, req.correlationId),
                {
                    maxRetries: 2,
                    baseDelay: 300,
                    logger,
                    operationName: 'whatsapp-notification',
                    context: { 'transaction.id': transactionId, correlation_id: req.correlationId },
                },
            );
        } catch (err) {
            notifications.whatsapp = { success: false, error: err.message };
            logger.warn(
                {
                    correlation_id: req.correlationId,
                    'transaction.id': transactionId,
                    'error.message': err.message,
                },
                'WhatsApp notification failed after retries',
            );
        }

        const responseTime = Date.now() - startTime;

        logger.logBusiness('transaction.success', {
            correlation_id: req.correlationId,
            request_id: req.requestId,
            'transaction.id': transactionId,
            'transaction.status': 'success',
            amount,
            currency,
            response_time_ms: responseTime,
        });

        res.json({
            success: true,
            transaction_id: transactionId,
            status: 'success',
            amount,
            currency,
            recipient,
            notifications,
            response_time_ms: responseTime,
            correlation_id: req.correlationId,
        });
    });

    return router;
};
