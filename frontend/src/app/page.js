'use client';

import { useState, useEffect, useCallback } from 'react';

const API_BASE = typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:9080`
    : 'http://localhost:9080';

export default function Dashboard() {
    // ── Form State ──
    const [smsForm, setSmsForm] = useState({ to: '+1234567890', message: 'Hello from ELK Demo!' });
    const [whatsappForm, setWhatsappForm] = useState({ to: '+1234567890', message: 'Hello from ELK Demo!' });
    const [txForm, setTxForm] = useState({ amount: '100', currency: 'USD', recipient: '+1234567890' });

    // ── Response State ──
    const [smsRes, setSmsRes] = useState(null);
    const [whatsappRes, setWhatsappRes] = useState(null);
    const [txRes, setTxRes] = useState(null);

    // ── Loading State ──
    const [smsLoading, setSmsLoading] = useState(false);
    const [whatsappLoading, setWhatsappLoading] = useState(false);
    const [txLoading, setTxLoading] = useState(false);

    // ── Service Status ──
    const [serviceStatus, setServiceStatus] = useState({});

    // ── API Call Helper ──
    const callApi = useCallback(async (path, body, setRes, setLoading) => {
        setLoading(true);
        setRes(null);
        try {
            const res = await fetch(`${API_BASE}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();
            setRes({ success: res.ok, data, status: res.status });
        } catch (err) {
            setRes({ success: false, data: { error: err.message }, status: 0 });
        } finally {
            setLoading(false);
        }
    }, []);

    // ── Health Checks ──
    const checkHealth = useCallback(async () => {
        const services = [
            { name: 'SMS Service', url: 'http://localhost:3001/health' },
            { name: 'WhatsApp Service', url: 'http://localhost:3002/health' },
            { name: 'Transaction Service', url: 'http://localhost:3003/health' },
            { name: 'Notification Aggregator', url: 'http://localhost:3004/health' },
        ];

        const statuses = {};
        for (const svc of services) {
            try {
                const res = await fetch(svc.url, { signal: AbortSignal.timeout(3000) });
                statuses[svc.name] = res.ok ? 'healthy' : 'unhealthy';
            } catch {
                statuses[svc.name] = 'unknown';
            }
        }
        setServiceStatus(statuses);
    }, []);

    useEffect(() => {
        checkHealth();
        const interval = setInterval(checkHealth, 30000);
        return () => clearInterval(interval);
    }, [checkHealth]);

    return (
        <div className="dashboard">
            {/* ── Header ── */}
            <header className="dashboard-header">
                <h1>⚡ ELK Microservices Dashboard</h1>
                <p>Production-grade microservices with centralized logging, APM, and resilience patterns</p>
            </header>

            {/* ── Service Cards ── */}
            <div className="service-grid">
                {/* SMS Card */}
                <div className="service-card" id="sms-card">
                    <div className="service-card-header">
                        <div className="service-icon sms">📱</div>
                        <div>
                            <h3>SMS Service</h3>
                            <span>POST /api/sms/send-sms</span>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Recipient</label>
                        <input
                            id="sms-to"
                            value={smsForm.to}
                            onChange={(e) => setSmsForm({ ...smsForm, to: e.target.value })}
                            placeholder="+1234567890"
                        />
                    </div>
                    <div className="form-group">
                        <label>Message</label>
                        <input
                            id="sms-message"
                            value={smsForm.message}
                            onChange={(e) => setSmsForm({ ...smsForm, message: e.target.value })}
                            placeholder="Your message..."
                        />
                    </div>

                    <button
                        id="send-sms-btn"
                        className="btn btn-sms"
                        disabled={smsLoading}
                        onClick={() => callApi('/api/sms/send-sms', smsForm, setSmsRes, setSmsLoading)}
                    >
                        {smsLoading ? <><span className="spinner"></span>Sending...</> : '📤 Send SMS'}
                    </button>

                    {smsRes && <ResponsePanel response={smsRes} />}
                </div>

                {/* WhatsApp Card */}
                <div className="service-card" id="whatsapp-card">
                    <div className="service-card-header">
                        <div className="service-icon whatsapp">💬</div>
                        <div>
                            <h3>WhatsApp Service</h3>
                            <span>POST /api/whatsapp/send-whatsapp</span>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Recipient</label>
                        <input
                            id="whatsapp-to"
                            value={whatsappForm.to}
                            onChange={(e) => setWhatsappForm({ ...whatsappForm, to: e.target.value })}
                            placeholder="+1234567890"
                        />
                    </div>
                    <div className="form-group">
                        <label>Message</label>
                        <input
                            id="whatsapp-message"
                            value={whatsappForm.message}
                            onChange={(e) => setWhatsappForm({ ...whatsappForm, message: e.target.value })}
                            placeholder="Your message..."
                        />
                    </div>

                    <button
                        id="send-whatsapp-btn"
                        className="btn btn-whatsapp"
                        disabled={whatsappLoading}
                        onClick={() => callApi('/api/whatsapp/send-whatsapp', whatsappForm, setWhatsappRes, setWhatsappLoading)}
                    >
                        {whatsappLoading ? <><span className="spinner"></span>Sending...</> : '💬 Send WhatsApp'}
                    </button>

                    {whatsappRes && <ResponsePanel response={whatsappRes} />}
                </div>

                {/* Transaction Card */}
                <div className="service-card" id="transaction-card">
                    <div className="service-card-header">
                        <div className="service-icon transaction">💸</div>
                        <div>
                            <h3>Transaction Service</h3>
                            <span>POST /api/transaction/create-transaction</span>
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label>Amount</label>
                            <input
                                id="tx-amount"
                                type="number"
                                value={txForm.amount}
                                onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                                placeholder="100"
                            />
                        </div>
                        <div className="form-group">
                            <label>Currency</label>
                            <input
                                id="tx-currency"
                                value={txForm.currency}
                                onChange={(e) => setTxForm({ ...txForm, currency: e.target.value })}
                                placeholder="USD"
                            />
                        </div>
                    </div>
                    <div className="form-group">
                        <label>Recipient</label>
                        <input
                            id="tx-recipient"
                            value={txForm.recipient}
                            onChange={(e) => setTxForm({ ...txForm, recipient: e.target.value })}
                            placeholder="+1234567890"
                        />
                    </div>

                    <button
                        id="create-transaction-btn"
                        className="btn btn-transaction"
                        disabled={txLoading}
                        onClick={() =>
                            callApi('/api/transaction/create-transaction', {
                                amount: parseFloat(txForm.amount),
                                currency: txForm.currency,
                                recipient: txForm.recipient,
                            }, setTxRes, setTxLoading)
                        }
                    >
                        {txLoading ? <><span className="spinner"></span>Processing...</> : '💸 Create Transaction'}
                    </button>

                    {txRes && <ResponsePanel response={txRes} />}
                </div>
            </div>

            {/* ── Service Status ── */}
            <div className="status-section">
                <h2>🔍 Service Health</h2>
                <div className="status-grid">
                    {Object.entries(serviceStatus).map(([name, status]) => (
                        <div className="status-card" key={name}>
                            <div className={`status-indicator ${status}`}></div>
                            <h4>{name}</h4>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Quick Links ── */}
            <div className="quick-links">
                <a href="http://localhost:5601" target="_blank" rel="noopener" className="quick-link">
                    📊 Kibana Dashboard
                </a>
                <a href="http://localhost:5601/app/apm" target="_blank" rel="noopener" className="quick-link">
                    ⚡ APM Monitoring
                </a>
                <a href="http://localhost:9200/_cat/indices?v" target="_blank" rel="noopener" className="quick-link">
                    🗃️ ES Indices
                </a>
                <a href="http://localhost:8180" target="_blank" rel="noopener" className="quick-link">
                    🔐 Keycloak Admin
                </a>
                <a href="http://localhost:9080/apisix/status" target="_blank" rel="noopener" className="quick-link">
                    🌐 APISIX Status
                </a>
            </div>
        </div>
    );
}

function ResponsePanel({ response }) {
    const { success, data, status } = response;
    return (
        <div className="response-panel">
            <div className={`response-header ${success ? 'success' : 'error'}`}>
                <span>{success ? '✅ Success' : '❌ Error'}</span>
                <span>HTTP {status}</span>
            </div>
            <div className="response-body">
                {JSON.stringify(data, null, 2)}
            </div>
        </div>
    );
}
