# Voice Server Pipeline

A Node.js/TypeScript service that provides WebRTC signaling and AI-powered voice call management with Whisper, Ollama, and Piper integration.

## Features

- **WebRTC Signaling**: REST endpoints and WebSocket connections for peer-to-peer voice calls
- **Audio Processing**: Integration with Whisper for speech-to-text transcription
- **AI Conversations**: Ollama integration for intelligent responses
- **Speech Synthesis**: Piper integration for text-to-speech responses
- **Call Persistence**: Complete call recording, transcript storage, and metadata management
- **CRM Integration**: Webhook-based CRM handoff with retry logic and dead letter queue
- **Health Monitoring**: `/healthz` and `/readyz` endpoints for monitoring and deployment

## Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Optional: Docker containers for Whisper, Ollama, and Piper

### Installation

```bash
# From project root
npm install
cd services/voice-server
npm install
```

### Development

```bash
# Start voice server in development mode with hot reload
npm run voice-server

# Or from project root
npm run voice-server
```

### Production

```bash
# Build the TypeScript code
npm run voice-server:build

# Start the compiled server
npm run voice-server:start
```

## Configuration

Copy the example environment file and customize:

```bash
cp .env.example .env
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `VOICE_SERVER_PORT` | `3001` | HTTP/WebSocket server port |
| `DATA_DIR` | `./data` | Directory for call recordings and data |
| `LOG_LEVEL` | `info` | Logging level (debug, info, warn, error) |
| `WHISPER_URL` | `http://localhost:9000` | Whisper service URL |
| `OLLAMA_URL` | `http://localhost:11434` | Ollama service URL |
| `PIPER_URL` | `http://localhost:5000` | Piper service URL |
| `CRM_WEBHOOK_URL` | - | External CRM webhook URL |
| `CRM_TOKEN` | - | Authentication token for CRM |
| `CORS_ORIGIN` | `*` | CORS origin for web clients |
| `SYSTEM_PROMPT` | - | AI system prompt for conversations |
| `OLLAMA_MODEL` | `mistral` | Ollama model to use |

## API Endpoints

### Signaling

- `POST /signaling/offer` - Process WebRTC offer and return answer
- `WS /ws/signaling` - WebSocket signaling channel

### Call Management

- `GET /api/calls` - List all calls
- `GET /api/calls/:callId` - Get call details
- `GET /api/calls/:callId/audio` - Download call recording

### Health & Monitoring

- `GET /healthz` - Liveness probe
- `GET /readyz` - Readiness probe

### CRM Integration

- `POST /api/crm/callback` - CRM webhook callback

## Usage Example

### Starting a Call

1. **WebRTC Offer**:
```javascript
const response = await fetch('/signaling/offer', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    offer: offerSdp,
    clientId: 'client-123'
  })
});
const { callId, answer } = await response.json();
```

2. **WebSocket Connection**:
```javascript
const ws = new WebSocket('ws://localhost:3001/ws/signaling');
ws.send(JSON.stringify({
  type: 'ice-candidate',
  candidate: iceCandidate,
  callId
}));
```

### Call Lifecycle

1. **Offer/Answer Exchange**: Browser creates WebRTC offer, server responds with answer
2. **ICE Candidate Exchange**: Real-time ICE candidate communication via WebSocket
3. **Audio Stream Processing**: Audio frames captured, sent to Whisper for transcription
4. **AI Response**: Transcripts sent to Ollama for intelligent responses
5. **Speech Synthesis**: AI responses converted to audio via Piper
6. **Call Termination**: Graceful cleanup with recording persistence

## Architecture

### Services

- **SignalingServer**: WebSocket signaling and message routing
- **CallManager**: WebRTC session management and AI pipeline integration
- **CallPersistence**: File-based call storage and retrieval
- **HealthEndpoints**: Health check and monitoring endpoints
- **CRMServices**: External CRM integration with retry logic

### Data Structure

```
data/
├── calls/
│   └── {callId}/
│       ├── metadata.json      # Call metadata
│       ├── transcript.json    # Conversation transcript
│       └── audio.webm         # Call recording
└── dead-letter/
    └── {timestamp}.json       # Failed CRM webhooks
```

## External Services

### Whisper (Speech-to-Text)
- Local container for real-time audio transcription
- Returns text with timestamps and confidence scores

### Ollama (AI Conversations)
- Local LLM service (Mistral/Llama2)
- Configurable system prompts and sales playbooks
- Returns contextual AI responses

### Piper (Text-to-Speech)
- Local TTS service for voice synthesis
- Converts AI responses to PCM audio
- Streams audio back through WebRTC

## Mock Implementation

The current implementation includes comprehensive mocks for:
- WebRTC peer connection management
- Whisper transcription processing  
- Ollama AI response generation
- Piper speech synthesis
- Health check validations

This allows development and testing without external dependencies.

## Production Deployment

### Docker Integration

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY services/voice-server/package*.json ./
RUN npm ci --only=production
COPY services/voice-server/dist ./dist
EXPOSE 3001
CMD ["node", "dist/index.js"]
```

### Health Checks

Configure your orchestrator to use:
- Liveness: `GET /healthz`
- Readiness: `GET /readyz`

### Monitoring

- Structured logging with Pino
- Metrics exposed via health endpoints
- Call volume and duration tracking
- External service availability monitoring

## Development Notes

- Service gracefully degrades when external services are unavailable
- Dead letter queue prevents data loss during CRM failures  
- Comprehensive error handling and logging
- TypeScript for type safety and better development experience
- Modular architecture for easy testing and maintenance

## Troubleshooting

### Common Issues

1. **Port Already in Use**: Change `VOICE_SERVER_PORT` in `.env`
2. **CORS Errors**: Update `CORS_ORIGIN` to match your client domain
3. **External Service Unavailable**: Services will use mock implementations
4. **Permission Errors**: Ensure write access to `DATA_DIR`

### Debugging

Enable debug logging:
```bash
LOG_LEVEL=debug npm run voice-server
```

Check service health:
```bash
curl http://localhost:3001/healthz
curl http://localhost:3001/readyz
```
