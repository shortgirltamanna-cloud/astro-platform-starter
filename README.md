# Astro Voice Stack

A production-ready Dockerized stack featuring Astro.js frontend with AI-powered voice processing capabilities including Ollama LLM inference, Whisper speech-to-text, and Piper text-to-speech.

[Live Demo](https://astro-platform-starter.netlify.app/)

## 🚀 Quick Start with Docker Compose

### Prerequisites

- [Docker](https://www.docker.com/get-started) and [Docker Compose](https://docs.docker.com/compose/)
- Minimum 8GB RAM (16GB recommended for AI models)
- 20GB+ free disk space

### 1. Environment Setup

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your configuration
nano .env
```

### 2. Start the Stack

```bash
# Start all services
docker compose up -d

# Check service health
./scripts/check-health.sh
```

### 3. SSL Setup (Optional but Recommended)

```bash
# Generate Let's Encrypt certificates
docker compose --profile ssl up -d certbot

# Configure certificates (replace with your domain)
docker compose run --rm certbot certonly --webroot --webroot-path=/var/www/certbot --email your-email@example.com --agree-tos --no-eff-email -d your-domain.com

# Restart with SSL
docker compose up -d
```

## 🏗️ Architecture

The stack includes:

- **Frontend**: Astro.js application serving the user interface
- **Voice Server**: WebSocket server handling real-time voice processing
- **Ollama**: LLM inference server with Mistral/Llama2 models
- **Whisper.cpp**: Speech-to-text conversion
- **Piper**: Text-to-speech synthesis
- **Nginx**: Reverse proxy with TLS termination and WebSocket support
- **DuckDNS**: Dynamic DNS updater (optional)
- **Watchtower**: Automatic container updates (optional)

## 🔧 Development

### Local Development (without Docker)

| Command | Action |
| :--- | :--- |
| `npm install` | Installs dependencies |
| `npm run dev` | Starts local dev server at `localhost:4321` |
| `npm run build` | Build your production site to `./dist/` |
| `npm run preview` | Preview your build locally, before deploying |
| `npm run astro ...` | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI |

### Deploying to Netlify

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/netlify-templates/astro-platform-starter)

## 🐳 Docker Commands

### Management

```bash
# Start services
docker compose up -d

# Stop services
docker compose down

# Restart services
docker compose restart

# View logs
docker compose logs -f [service-name]

# Scale services (if needed)
docker compose up -d --scale frontend=2
```

### Health Monitoring

```bash
# Check all service health
./scripts/check-health.sh

# Check specific service
docker compose ps

# View service logs
docker compose logs -f frontend
```

### Model Management

```bash
# Manually pull/update models (runs automatically on first start)
./scripts/pull-models.sh

# Check installed models
docker exec ollama ollama list

# Test voice processing
docker exec voice-server npm test
```

## 🔒 Security & SSL

The stack is configured with production security best practices:

- TLS 1.2/1.3 encryption
- Security headers (HSTS, CSP, X-Frame-Options)
- Rate limiting
- Non-root containers
- Health checks and restart policies
- WebRTC-compatible CORS headers

## 📁 Project Structure

```
├── astro.config.mjs          # Astro configuration
├── docker-compose.yml        # Docker orchestration
├── Dockerfile.frontend       # Frontend container
├── nginx/
│   ├── nginx.conf           # Nginx main config
│   └── default.conf         # Site configuration
├── voice-server/
│   ├── Dockerfile           # Voice server container
│   ├── server.js           # WebSocket server
│   └── package.json        # Dependencies
├── scripts/
│   ├── pull-models.sh      # Model download script
│   └── check-health.sh     # Health monitoring
├── src/                    # Astro source code
├── public/                 # Static assets
└── .env.example           # Environment template
```

## 🛠️ Configuration

### Environment Variables

Key configuration options in `.env`:

```bash
# Domain and SSL
DOMAIN=your-domain.com
EMAIL=your-email@example.com

# DuckDNS (optional)
DUCKDNS_TOKEN=your-token
DUCKDNS_SUBDOMAIN=your-subdomain

# AI Models
OLLAMA_MODELS=mistral:7b,llama2:7b,codellama:7b
WHISPER_MODEL=base
PIPER_VOICE=en_US-lessac-medium
```

### Profiles

The stack supports Docker Compose profiles for optional services:

```bash
# Enable SSL with certbot
docker compose --profile ssl up -d

# Enable DuckDNS updater
docker compose --profile dns-updater up -d

# Enable auto-heal with Watchtower
docker compose --profile auto-heal up -d

# Enable all optional services
docker compose --profile ssl,dns-updater,auto-heal up -d
```

## 🔍 Troubleshooting

### Common Issues

1. **Services not starting**: Check `docker compose logs [service-name]`
2. **Out of memory**: Increase Docker memory limit or reduce model sizes
3. **SSL certificate issues**: Ensure domain DNS points to server IP
4. **Models not loading**: Run `./scripts/pull-models.sh` manually

### Performance Tuning

- Monitor memory usage: `docker stats`
- Adjust model sizes based on available RAM
- Scale services: `docker compose up -d --scale voice-server=2`
- Monitor disk space for model storage

## 🧪 Testing

### Health Checks

Run comprehensive health checks:

```bash
./scripts/check-health.sh
```

### Manual Testing

```bash
# Test web interface
curl -k https://localhost

# Test API endpoint
curl -k https://localhost/api/status

# Test WebSocket
wscat -c wss://localhost/ws
```

## 🚦 Service Endpoints

- **Frontend**: https://localhost/ (Astro application)
- **API**: https://localhost/api/* (Voice processing)
- **WebSocket**: wss://localhost/ws (Real-time communication)
- **Health**: https://localhost/healthz (System health)

## 📝 License

This project builds upon the Astro Netlify Platform Starter template.
