import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';
import { v4 as uuidv4 } from 'uuid';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { SignalingServer } from './services/signaling.js';
import { CallManager } from './services/callManager.js';
import { HealthEndpoints } from './services/health.js';
import { CallPersistence } from './services/callPersistence.js';
import { CRMServices } from './services/crm.js';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info'
});

const app = express();
const server = createServer(app);

// Configuration
const PORT = parseInt(process.env.VOICE_SERVER_PORT || '3001');
const DATA_DIR = process.env.DATA_DIR || './data';
const WHISPER_URL = process.env.WHISPER_URL || 'http://localhost:9000';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const PIPER_URL = process.env.PIPER_URL || 'http://localhost:5000';
const CRM_WEBHOOK_URL = process.env.CRM_WEBHOOK_URL;
const CRM_TOKEN = process.env.CRM_TOKEN;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure data directory exists
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'calls'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'dead-letter'), { recursive: true });

// Initialize services
const callManager = new CallManager({
  dataDir: DATA_DIR,
  whisperUrl: WHISPER_URL,
  ollamaUrl: OLLAMA_URL,
  piperUrl: PIPER_URL,
  logger
});

const callPersistence = new CallPersistence({
  dataDir: DATA_DIR,
  logger
});

const crmServices = new CRMServices({
  webhookUrl: CRM_WEBHOOK_URL,
  token: CRM_TOKEN,
  dataDir: DATA_DIR,
  logger
});

const signalingServer = new SignalingServer({
  server,
  callManager,
  logger
});

const healthEndpoints = new HealthEndpoints({
  callManager,
  logger
});

// Routes

// Signaling endpoints
app.post('/signaling/offer', (req, res) => {
  try {
    const { offer, clientId } = req.body;
    if (!offer || !clientId) {
      return res.status(400).json({ error: 'Offer and clientId are required' });
    }

    const callId = uuidv4();
    const answer = callManager.handleOffer(callId, offer, clientId);
    
    res.json({ callId, answer });
    logger.info({ callId, clientId }, 'Offer processed successfully');
  } catch (error) {
    logger.error(error, 'Error processing offer');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Call management endpoints
app.get('/api/calls', async (req, res) => {
  try {
    const calls = await callPersistence.getAllCalls();
    res.json(calls);
  } catch (error) {
    logger.error(error, 'Error fetching calls');
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/calls/:callId', async (req, res) => {
  try {
    const { callId } = req.params;
    const call = await callPersistence.getCall(callId);
    
    if (!call) {
      return res.status(404).json({ error: 'Call not found' });
    }
    
    res.json(call);
  } catch (error) {
    logger.error(error, 'Error fetching call');
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/calls/:callId/audio', async (req, res) => {
  try {
    const { callId } = req.params;
    const filePath = path.join(DATA_DIR, 'calls', callId, 'audio.webm');
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Audio file not found' });
    }
    
    res.setHeader('Content-Type', 'audio/webm');
    res.setHeader('Content-Disposition', `attachment; filename="${callId}.webm"`);
    
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (error) {
    logger.error(error, 'Error serving audio file');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// CRM callback endpoints
app.post('/api/crm/callback', async (req, res) => {
  try {
    await crmServices.handleCallback(req.body);
    res.json({ success: true });
  } catch (error) {
    logger.error(error, 'Error handling CRM callback');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Health endpoints
app.get('/healthz', (req, res) => {
  const health = healthEndpoints.getHealth();
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

app.get('/readyz', (req, res) => {
  const readiness = healthEndpoints.getReadiness();
  res.status(readiness.ready ? 200 : 503).json(readiness);
});

// Static file serving for recordings (optional secure route)
app.get('/recordings/:callId', async (req, res) => {
  // TODO: Add authentication/authorization
  const { callId } = req.params;
  const filePath = path.join(DATA_DIR, 'calls', callId);
  
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Recording not found' });
  }
  
  res.sendFile(filePath);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    process.exit(0);
  });
});

// Start server
server.listen(PORT, () => {
  logger.info(`Voice server started on port ${PORT}`);
  logger.info(`Data directory: ${DATA_DIR}`);
  logger.info(`Whisper URL: ${WHISPER_URL}`);
  logger.info(`Ollama URL: ${OLLAMA_URL}`);
  logger.info(`Piper URL: ${PIPER_URL}`);
});

export { app, server, callManager };
