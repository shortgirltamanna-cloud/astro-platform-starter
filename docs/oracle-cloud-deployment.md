# Oracle Cloud Always Free Deployment Guide

Deploy the voice agent stack on Oracle Cloud's Always Free tier with zero external API dependencies. This guide covers setting up a complete voice service with Ollama (LLM), Whisper.cpp (speech-to-text), Piper (text-to-speech), and a Node.js voice server, all running behind an Nginx reverse proxy with automatic HTTPS.

## Table of Contents

- [Prerequisites & Architecture](#prerequisites--architecture)
- [Step 1: Oracle Cloud Setup](#step-1-oracle-cloud-setup)
- [Step 2: VM Configuration & Network](#step-2-vm-configuration--network)
- [Step 3: Install Docker & Docker Compose](#step-3-install-docker--docker-compose)
- [Step 4: Clone Repository & Prepare Environment](#step-4-clone-repository--prepare-environment)
- [Step 5: Configure Domain & TLS](#step-5-configure-domain--tls)
- [Step 6: Deploy with Docker Compose](#step-6-deploy-with-docker-compose)
- [Step 7: Enable Auto-Start on Reboot](#step-7-enable-auto-start-on-reboot)
- [Step 8: Monitoring & Health Checks](#step-8-monitoring--health-checks)
- [Troubleshooting](#troubleshooting)
- [Log Rotation & Maintenance](#log-rotation--maintenance)

## Prerequisites & Architecture

### Free Tier Eligibility
- Oracle Cloud Always Free account (creates 2 vCPU/12 GB VM for up to 3 years)
- No credit card required for Always Free resources
- Alternative: Paid flexible shape for higher performance

### Resource Requirements
The deployment uses:
- **2 vCPU, 12 GB RAM** (Ampere A1 compute instance, always free)
- **50 GB block storage** (for models and data, always free tier provides 200 GB)
- **Persistent volumes** for:
  - Ollama models (~5-10 GB depending on model selection)
  - Whisper.cpp models (~1-3 GB)
  - Piper TTS voices (~500 MB)
  - Call recordings and logs

### Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                  Oracle Cloud VM                         │
│  (Ampere A1, 2 vCPU, 12 GB RAM, Block Storage)          │
├─────────────────────────────────────────────────────────┤
│                                                           │
│  ┌────────────────────────────────────────────────────┐ │
│  │         Nginx (Reverse Proxy + ACME)               │ │
│  │  Ports: 80 (HTTP), 443 (HTTPS), 3478 (SIP)         │ │
│  └────────────────────────────────────────────────────┘ │
│           ↓              ↓              ↓                │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │  Frontend   │  │ Voice Server │  │ WebRTC SIP   │    │
│  │  (Astro)    │  │  (Node.js)   │  │              │    │
│  │  Port 4321  │  │  Port 3000   │  │  Port 3478   │    │
│  └─────────────┘  └──────────────┘  └──────────────┘    │
│           ↓              ↓                                │
│  ┌──────────────────────────────────────────────────┐   │
│  │  Microservices (Internal Docker Network)         │   │
│  │  ┌──────────────┐  ┌──────────┐  ┌──────────┐   │   │
│  │  │   Ollama     │  │ Whisper  │  │  Piper   │   │   │
│  │  │   (LLM)      │  │  (STT)   │  │   (TTS)  │   │   │
│  │  │ Port 11434   │  │ Port 9000│  │Port 5000 │   │   │
│  │  └──────────────┘  └──────────┘  └──────────┘   │   │
│  └──────────────────────────────────────────────────┘   │
│                                                           │
│  ┌────────────────────────────────────────────────────┐ │
│  │  Persistent Volumes                                │ │
│  │  • /data - Block storage for models, logs, calls   │ │
│  │  • Docker volumes for container state              │ │
│  └────────────────────────────────────────────────────┘ │
│                                                           │
└─────────────────────────────────────────────────────────┘
        ↓
   ┌────────────────────┐
   │  DuckDNS/FreeDomain│
   │  DNS Routing       │
   │  (Free DDNS)       │
   └────────────────────┘
```

### Zero External API Dependencies
✅ **No external APIs required**
- LLM inference: Ollama (local)
- Speech-to-text: Whisper.cpp (local)
- Text-to-speech: Piper (local)
- DNS: Free DuckDNS or FreeDomain dynamic DNS
- TLS certificates: Let's Encrypt (automated via Certbot + ACME)

---

## Step 1: Oracle Cloud Setup

### 1.1 Create an Oracle Cloud Free Tier Account

1. Go to [oracle.com/cloud/free](https://www.oracle.com/cloud/free/)
2. Click **"Start for free"** and provide:
   - Email address
   - Country
   - Payment method (required but not charged for always free resources)
3. Complete account setup and email verification
4. Log in to [Oracle Cloud Console](https://console.oracle.com/)

### 1.2 Create a Compartment (Optional but Recommended)

1. From the **Console** home, click **Compartments** under **Identity & Security**
2. Click **Create Compartment**
3. Name: `voice-agent`
4. Description: `Resources for voice agent deployment`
5. Click **Create Compartment**

---

## Step 2: VM Configuration & Network

### 2.1 Create an Ampere A1 Compute Instance (Always Free)

1. From **Console** home, click **Instances** under **Compute**
2. Click **Create instance**
3. **Image and Shape:**
   - **Image OS**: Ubuntu 22.04 (or latest LTS)
   - **Shape**: Always Free eligible, Ampere (ARM64)
     - `VM.Standard.A1.Flex`
     - Recommended: 2 vCPU, 12 GB RAM (maximum for free tier)
4. **Networking:**
   - Virtual Cloud Network: Select or create a new one
   - Subnet: Create in public subnet
   - Assign public IPv4 address: **Yes**
   - Use network security groups: **Yes**
5. **Boot Volume:**
   - Use in-transit encryption: **Yes**
   - Boot volume size: 50 GB (free tier allows up to 200 GB total)
6. **SSH Key:**
   - Generate SSH key pair and download both files (private key `.key` and public key `.pub`)
7. Click **Create** and wait for instance to reach "RUNNING" state

**Save these details:**
```
Instance Name: <your-instance-name>
Public IP: <your-public-ip>
Private Key: <path-to-ssh-key.key>
```

### 2.2 Attach a Block Volume for Persistent Data

This ensures models and data persist across reboots.

```bash
# In Oracle Cloud Console:
# 1. Navigate to Compute → Block Storage → Block Volumes
# 2. Click "Create Block Volume"
# 3. Set:
#    - Name: voice-agent-data
#    - Availability Domain: Same as your instance
#    - Size: 100 GB (free tier allows more)
#    - Backup policy: Bronze (or higher for production)
#
# 4. After creation, attach to instance:
#    - Select volume
#    - Click "Attach to Instance"
#    - Select your instance
#    - Device path: /dev/oracleoci/oraclevdb
#    - Click "Attach"
```

### 2.3 Configure Firewall Rules (Network Security Group)

1. From **Networking** → **Virtual Cloud Networks**
2. Click your VCN
3. Under **Security**, click **Network Security Groups**
4. Select or create a security group for your instance
5. Add **Ingress Rules** (incoming traffic):

```
Allow TCP 22 (SSH)
  - CIDR: 0.0.0.0/0 (allow from anywhere, or restrict to your IP)
  - Stateless: No

Allow TCP 80 (HTTP)
  - CIDR: 0.0.0.0/0
  - Stateless: No

Allow TCP 443 (HTTPS)
  - CIDR: 0.0.0.0/0
  - Stateless: No

Allow UDP 3478 (WebRTC/SIP)
  - CIDR: 0.0.0.0/0
  - Stateless: No

Allow TCP 3478 (WebRTC/SIP)
  - CIDR: 0.0.0.0/0
  - Stateless: No
```

6. Add **Egress Rules** (outgoing traffic):

```
Allow all traffic
  - Protocol: All
  - CIDR: 0.0.0.0/0
  - Stateless: No
```

---

## Step 3: Install Docker & Docker Compose

### 3.1 Connect to Your Instance

```bash
# From your local machine
ssh -i /path/to/your-key.key ubuntu@<your-public-ip>

# For troubleshooting, use OCI Console → Compute → Instances → 
# Your Instance → Oracle Cloud Agent → Serial Console
```

### 3.2 Update System and Install Prerequisites

```bash
# Update system packages
sudo apt-get update
sudo apt-get upgrade -y

# Install required packages
sudo apt-get install -y \
  apt-transport-https \
  ca-certificates \
  curl \
  gnupg \
  lsb-release \
  git \
  htop \
  iotop \
  build-essential
```

### 3.3 Install Docker (ARM64/Ampere Compatible)

```bash
# Add Docker's official GPG key
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

# Set up Docker repository for ARM64
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker Engine
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Add your user to docker group (avoid using sudo)
sudo usermod -aG docker $USER
newgrp docker

# Verify installation
docker run hello-world
```

### 3.4 Install Docker Compose (Standalone)

```bash
# Install Docker Compose (latest version)
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose

# Make executable
sudo chmod +x /usr/local/bin/docker-compose

# Verify installation
docker-compose --version
```

### 3.5 Format and Mount Block Volume

```bash
# List block devices
lsblk

# Format the new block volume (usually /dev/sdb or /dev/oracleoci/oraclevdb)
# WARNING: Replace sdX with the correct device name!
sudo mkfs.ext4 /dev/sdb

# Create mount point
sudo mkdir -p /data

# Mount the volume
sudo mount /dev/sdb /data

# Make mount permanent by adding to /etc/fstab
# Get the UUID
sudo blkid /dev/sdb

# Edit fstab
sudo nano /etc/fstab
# Add this line (replace UUID with the actual UUID):
# UUID=<your-uuid> /data ext4 defaults,nofail 0 2

# Verify mount
mount | grep /data

# Set permissions for docker to use the volume
sudo chown $USER:$USER /data
```

### 3.6 Enable Swap (For Low-Memory Scenarios)

If you plan to run multiple large models, add swap:

```bash
# Create a 4 GB swap file
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# Make permanent
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Verify
free -h
```

---

## Step 4: Clone Repository & Prepare Environment

### 4.1 Clone the Repository

```bash
# Navigate to /data for persistence across reboots
cd /data

# Clone the repository
git clone https://github.com/your-org/voice-agent.git
cd voice-agent

# Or if deploying from this Astro project:
git clone https://github.com/yourusername/astro-voice-stack.git
cd astro-voice-stack
```

### 4.2 Create `.env` File

```bash
# Copy the example environment file
cp .env.example .env

# Edit with your configuration
nano .env
```

**Populate the `.env` file with these values:**

```env
# ===== DOMAIN & NETWORK CONFIGURATION =====
# Your domain name (from DuckDNS or FreeDomain)
DOMAIN=your-subdomain.duckdns.org
# OR for FreeDomain:
# DOMAIN=your-domain.freenom.com

# Your email for Let's Encrypt certificate renewal alerts
EMAIL=your-email@example.com

# ===== FREE DYNAMIC DNS (Choose one) =====

# DuckDNS Configuration
DUCKDNS_TOKEN=your-duckdns-token
DUCKDNS_SUBDOMAIN=your-subdomain

# OR FreeDomain Configuration (if using FreeDomain)
# FREEDOMAIN_USERNAME=your-username
# FREEDOMAIN_PASSWORD=your-password
# FREEDOMAIN_DOMAIN=your-domain.freenom.com

# ===== SERVICE ENDPOINTS (Internal Docker Network) =====
OLLAMA_HOST=ollama
OLLAMA_PORT=11434

WHISPER_HOST=whispercpp
WHISPER_PORT=9000

PIPER_HOST=piper
PIPER_PORT=5000

VOICE_SERVER_HOST=voice-server
VOICE_SERVER_PORT=3000

FRONTEND_HOST=frontend
FRONTEND_PORT=4321

# ===== MODEL CONFIGURATION =====
# Comma-separated list of Ollama models to preload
# Recommended models for 12 GB RAM:
# - mistral:7b (7B parameters, fast, good quality)
# - neural-chat:7b (optimized chat model)
# - dolphin-mixtral:8x7b (8 experts, requires more RAM)
OLLAMA_MODELS=mistral:7b,neural-chat:7b

# Whisper model size (options: tiny, base, small, medium, large)
# base = ~140 MB, good balance of speed vs accuracy
WHISPER_MODEL=base

# Piper TTS voice (format: language_COUNTRY-speaker-quality)
# Examples:
# - en_US-lessac-medium (American English, male)
# - en_US-jenny-medium (American English, female)
# - en_GB-alba-medium (British English, female)
PIPER_VOICE=en_US-lessac-medium

# ===== SECURITY & TLS =====
# Strong secret for production (generate with: openssl rand -hex 32)
SECRET_KEY=$(openssl rand -hex 32)

# SSL certificate paths (managed by Certbot automatically)
SSL_CERT_PATH=/etc/letsencrypt/live/${DOMAIN}/fullchain.pem
SSL_KEY_PATH=/etc/letsencrypt/live/${DOMAIN}/privkey.pem

# ===== LOGGING & MONITORING =====
LOG_LEVEL=info
# Options: debug, info, warn, error

DEBUG=false
# Set to true only for development/troubleshooting

# ===== RESOURCE LIMITS =====
# Memory limits for containers (total 12 GB available)
OLLAMA_MEMORY_LIMIT=6g
WHISPERCPP_MEMORY_LIMIT=2g
PIPER_MEMORY_LIMIT=1g
VOICE_SERVER_MEMORY_LIMIT=1g
FRONTEND_MEMORY_LIMIT=512m
NGINX_MEMORY_LIMIT=256m

# ===== DOCKER COMPOSE CONFIGURATION =====
COMPOSE_PROJECT_NAME=voice-agent
REQUEST_TIMEOUT=30s

# ===== BACKUP & ROTATION (Optional) =====
# Backup schedule (cron format): 2 AM daily
BACKUP_SCHEDULE=0 2 * * *
# Retention days for backups
BACKUP_RETENTION_DAYS=30

# ===== RUNTIME CONFIGURATION =====
NODE_ENV=production
```

### 4.3 Verify Environment File

```bash
# Check that all required variables are set
grep -E '^[A-Z]' .env | sort

# The critical ones that must be set:
# - DOMAIN
# - EMAIL
# - DUCKDNS_TOKEN (if using DuckDNS)
```

---

## Step 5: Configure Domain & TLS

### 5.1 Set Up Free Dynamic DNS

#### Option A: Using DuckDNS (Recommended)

1. Go to [duckdns.org](https://www.duckdns.org/)
2. Sign in with Google/GitHub account
3. Create a subdomain (e.g., `my-voice-agent`)
4. Add your VM's public IP to the domain
5. Token is shown in your dashboard
6. Copy the token to `.env` as `DUCKDNS_TOKEN`

**To keep DNS updated automatically:**

```bash
# Add to crontab to refresh IP every 5 minutes
crontab -e

# Add this line:
*/5 * * * * curl "https://www.duckdns.org/update?domains=your-subdomain&token=your-token&ip=" > /dev/null 2>&1
```

#### Option B: Using FreeDomain

1. Go to [freenom.com](https://www.freenom.com/)
2. Register a free domain (e.g., `my-voice-agent.tk`, `.ml`, `.ga`, or `.cf`)
3. Set up DNS pointing to your VM's public IP
4. Use a script to update IP dynamically:

```bash
# Create a script to update FreeDomain DNS
cat > /usr/local/bin/update-freedomain-dns.sh << 'EOF'
#!/bin/bash
IP=$(curl -s https://api.ipify.org)
curl -X GET "https://freedns.afraid.org/api/?action=getdns&username=YOUR_USERNAME&password=YOUR_PASSWORD&style=json" \
  -o /tmp/freedomain.json
# Parse JSON and update domain (requires manual setup with FreeDomain API)
EOF

chmod +x /usr/local/bin/update-freedomain-dns.sh

# Add to crontab
crontab -e
# Add: */5 * * * * /usr/local/bin/update-freedomain-dns.sh
```

### 5.2 Verify DNS Resolution

Before starting Docker Compose, ensure your domain resolves to your VM:

```bash
# From your VM
nslookup your-subdomain.duckdns.org
dig your-subdomain.duckdns.org

# Should return your public IP
# Or from your local machine:
ping your-subdomain.duckdns.org
```

### 5.3 TLS Certificate Setup (Automatic via Certbot)

The Docker Compose configuration includes a Certbot service that automatically:
- Obtains initial Let's Encrypt certificate
- Renews certificates before expiration
- Uses ACME HTTP-01 challenge for validation

**Prerequisites:**
- Your domain must resolve to your VM's IP
- Ports 80 and 443 must be open (configured in firewall)
- Email must be valid (for certificate renewal notifications)

**No manual action required** — the deployment will handle certificate provisioning on first run.

---

## Step 6: Deploy with Docker Compose

### 6.1 Prepare Docker Compose Files

Ensure your `.env` file is in the project root and run:

```bash
cd /data/voice-agent  # or your cloned directory

# Check that docker-compose.yml exists
ls -la docker-compose.yml

# Validate the Docker Compose configuration
docker-compose config

# This will output the effective configuration (with variables substituted)
# Look for any errors or warnings
```

### 6.2 Pull Models (Optional Pre-download)

To avoid long wait times on first run, pre-download models:

```bash
# Start only Ollama service to pull models
docker-compose up -d ollama

# Wait for Ollama to start (about 30 seconds)
sleep 60

# Pull models in background
docker exec ollama ollama pull mistral:7b
docker exec ollama ollama pull neural-chat:7b

# Check status
docker exec ollama ollama list

# You can monitor progress in another terminal
docker logs -f ollama

# Stop when done (optional, docker-compose up will start all services)
# docker-compose stop ollama
```

### 6.3 Start All Services

```bash
# Start all containers in the background
docker-compose up -d

# Watch the startup process (Ctrl+C to exit)
docker-compose logs -f

# Key startup checks:
# - Frontend healthcheck should pass (60 seconds)
# - Voice server healthcheck should pass (60 seconds)
# - Ollama should complete model pull
# - Certbot should obtain initial certificate (may take 2-5 minutes)
```

### 6.4 Verify All Services Are Running

```bash
# Check container status
docker-compose ps

# All containers should show "Up" status
# Healthy healthchecks should show "(healthy)" next to service name

# Check logs for each service
docker logs ollama
docker logs whispercpp
docker logs piper
docker logs voice-server
docker logs frontend
docker logs nginx
docker logs certbot
```

### 6.5 Test the Deployment

```bash
# From your VM
# Test HTTP (should redirect to HTTPS)
curl -I http://localhost:80

# Test HTTPS endpoint (once certificate is obtained)
curl -I https://your-subdomain.duckdns.org

# Test frontend
curl https://your-subdomain.duckdns.org -k  # -k skips cert verification during testing

# Test voice server health
curl -s http://localhost:3000/healthz | jq .

# Test Ollama
curl http://localhost:11434/api/list -s | jq .

# Test Whisper
curl http://localhost:9000/health -s

# Test Piper
curl http://localhost:5000/health -s
```

### 6.6 Access the Application

Once all services are healthy and DNS is resolving:

```
https://your-subdomain.duckdns.org
```

Open this URL in your browser. You should see the voice agent frontend.

---

## Step 7: Enable Auto-Start on Reboot

Ensure the application restarts automatically if the VM reboots.

### 7.1 Create Systemd Service Unit

```bash
# Create systemd service file
sudo tee /etc/systemd/system/docker-voice-agent.service << 'EOF'
[Unit]
Description=Voice Agent Docker Stack
After=docker.service network.target
Requires=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/data/voice-agent
User=ubuntu

# Start containers
ExecStart=/usr/local/bin/docker-compose up -d

# Stop containers on shutdown
ExecStop=/usr/local/bin/docker-compose down

# Restart policy
Restart=on-failure
RestartSec=10

# Environment
Environment="HOME=/home/ubuntu"

[Install]
WantedBy=multi-user.target
EOF

# Ensure full path to docker-compose is used (find it with 'which docker-compose')
# Update ExecStart and ExecStop paths if different
```

### 7.2 Enable and Test the Service

```bash
# Reload systemd daemon
sudo systemctl daemon-reload

# Enable service to start on boot
sudo systemctl enable docker-voice-agent.service

# Start the service (should be running already, but ensure it is)
sudo systemctl start docker-voice-agent.service

# Check status
sudo systemctl status docker-voice-agent.service

# View logs
sudo journalctl -u docker-voice-agent.service -n 50 -f

# Test by rebooting the VM
# sudo reboot
# Then verify services started automatically after reboot
```

### 7.3 Optional: Add Update & Maintenance

```bash
# Create a daily maintenance script
sudo tee /usr/local/bin/voice-agent-maintain.sh << 'EOF'
#!/bin/bash
cd /data/voice-agent

# Pull latest images (if repo is updated)
docker-compose pull

# Remove dangling images (cleanup)
docker image prune -f

# Check disk space
echo "Disk usage:"
du -sh /data/*
df -h /data

# Tail recent logs
echo "Recent container logs:"
docker-compose logs --tail=20 nginx
EOF

sudo chmod +x /usr/local/bin/voice-agent-maintain.sh

# Add to crontab to run daily at 3 AM
sudo tee /etc/cron.d/voice-agent-maintain << 'EOF'
0 3 * * * root /usr/local/bin/voice-agent-maintain.sh >> /var/log/voice-agent-maintain.log 2>&1
EOF
```

---

## Step 8: Monitoring & Health Checks

### 8.1 Container Health Endpoints

Each service exposes a health check endpoint:

```bash
# Frontend health
curl -I http://localhost:4321/health

# Voice server health
curl -s http://localhost:3000/healthz | jq .

# Ollama health (list models)
curl http://localhost:11434/api/list -s | jq .

# Whisper health
curl http://localhost:9000/health -s

# Piper health (text-to-speech)
curl http://localhost:5000/health -s

# Nginx status (if configured)
curl -s http://localhost/nginx_status
```

### 8.2 Monitor with Docker Commands

```bash
# Real-time container stats
docker stats

# Live logs from all services
docker-compose logs -f

# Logs from a specific service
docker-compose logs -f voice-server
docker-compose logs -f ollama

# Tail last 50 lines
docker-compose logs --tail=50 nginx
```

### 8.3 Monitor System Resources

```bash
# CPU and memory usage
top -p $(docker ps -q | xargs docker inspect --format='{{.State.Pid}}' | paste -sd, -)

# Or simpler:
htop  # Install with: sudo apt-get install htop

# Disk I/O monitoring
iotop  # Install with: sudo apt-get install iotop

# Disk usage
df -h /data
du -sh /data/*

# Check volumes
docker volume ls
docker volume inspect <volume-name>
```

### 8.4 External Uptime Monitoring (Optional)

For peace of mind, set up free uptime monitoring:

**Using Uptime Robot:**
1. Go to [uptimerobot.com](https://uptimerobot.com/)
2. Create free account
3. Add monitor:
   - URL: `https://your-subdomain.duckdns.org`
   - Check interval: Every 5 minutes
   - Notification: Email on downtime
4. Set up webhook callback for custom actions (optional)

**Using Healthchecks.io:**
1. Go to [healthchecks.io](https://healthchecks.io/)
2. Create free account
3. Add check for your service
4. Call the endpoint periodically from a cron job on your VM:

```bash
# Add to crontab
crontab -e

# Every 5 minutes, ping healthchecks.io
*/5 * * * * curl -m 10 https://hc-ping.com/your-check-uuid > /dev/null 2>&1
```

---

## Troubleshooting

### Issue: ARM vs x86 Images

**Problem:** Services fail with "no matching manifest for linux/arm64 in the manifest list"

**Solution:**
```bash
# Verify your system architecture
uname -m  # Should output: aarch64

# Use ARM-compatible images:
# - ollama/ollama:latest (supports ARM)
# - onerahmet/openai-whisper-asr-webservice:latest (supports ARM)
# - rhasspy/piper:latest (supports ARM)

# Modify docker-compose.yml if needed to specify platform
services:
  ollama:
    image: ollama/ollama:latest
    platform: linux/arm64  # Explicitly specify ARM
```

### Issue: Limited Storage (Ampere Instance)

**Problem:** "No space left on device" errors when pulling models

**Solution:**
```bash
# Check disk usage
df -h /data
du -sh /data/*

# Remove unused Docker images
docker image prune -a -f

# Remove unused volumes
docker volume prune -f

# Remove container logs
docker exec <container-id> sh -c 'truncate -s 0 /var/log/app.log'

# If using block volume, increase its size:
# 1. In Oracle Console, expand the block volume
# 2. Resize the filesystem:
sudo resize2fs /dev/sdb
```

### Issue: High Memory Usage & Swap

**Problem:** Ollama or Whisper consume too much memory, causing OOM kills

**Solution:**
```bash
# Monitor memory
free -h
docker stats --no-stream

# Reduce model size in .env:
# Change from OLLAMA_MODELS=mistral:7b,neural-chat:7b
# To: OLLAMA_MODELS=mistral:7b  (single model)

# Or use smaller models:
OLLAMA_MODELS=neural-chat:7b  # 4B parameters, lighter

# Check Whisper model
WHISPER_MODEL=tiny  # Much faster, less RAM

# Restart services
docker-compose down
docker-compose up -d

# Add swap if needed (see Step 3.6)
free -h  # Verify swap is available
```

### Issue: Certbot Certificate Not Obtained

**Problem:** `docker logs certbot` shows certificate request failures

**Solution:**
```bash
# Check if DNS is resolving
nslookup your-subdomain.duckdns.org
ping your-subdomain.duckdns.org

# Verify firewall ports are open
netstat -tlnp | grep -E ':(80|443)'

# Check Nginx logs
docker logs nginx

# Manually test certificate request
docker exec certbot certbot certonly \
  --webroot \
  --webroot-path=/var/www/certbot \
  --email your-email@example.com \
  -d your-subdomain.duckdns.org \
  --agree-tos

# If successful, restart Nginx
docker-compose restart nginx
```

### Issue: Voice Server Crashes or Hangs

**Problem:** Voice service becomes unresponsive or frequently restarts

**Solution:**
```bash
# Check logs
docker logs voice-server

# Verify Ollama, Whisper, Piper are healthy
docker-compose ps

# Test connectivity between services
docker exec voice-server curl -s http://ollama:11434/api/list
docker exec voice-server curl -s http://whispercpp:9000/health

# Increase timeout values in .env
REQUEST_TIMEOUT=60s

# Restart services
docker-compose restart

# Check resource limits are appropriate
docker stats voice-server
```

### Issue: Nginx Returns 502 Bad Gateway

**Problem:** Nginx can't reach frontend or voice-server

**Solution:**
```bash
# Check if backend services are running
docker-compose ps

# Check Nginx logs
docker logs nginx

# Ensure service names match in docker-compose.yml
# Verify .env FRONTEND_HOST and VOICE_SERVER_HOST are correct

# Restart Nginx
docker-compose restart nginx

# Test directly to backend
docker exec nginx curl -I http://frontend:4321
docker exec nginx curl -I http://voice-server:3000
```

### Issue: Models Not Downloading (Ollama/Whisper Stuck)

**Problem:** Model pull hangs or shows no progress

**Solution:**
```bash
# Monitor network
docker logs -f ollama

# If stuck, stop and restart
docker-compose stop ollama
docker-compose start ollama

# Try pulling models manually
docker exec ollama ollama pull mistral:7b

# Or retry with timeout
timeout 300 docker exec ollama ollama pull neural-chat:7b

# Check available disk space
df -h /data

# If low on space, use smaller models
# Edit .env: OLLAMA_MODELS=mistral:7b (remove neural-chat)
```

### Issue: Recording/Logs Directory Permissions

**Problem:** Permission denied errors when accessing `/data/calls` or logs

**Solution:**
```bash
# Check current ownership
ls -la /data/

# Set correct ownership
sudo chown $USER:$USER /data/calls
sudo chown $USER:$USER /data/logs

# Or grant permissions to Docker user
sudo chown 1000:1000 /data/calls  # Ubuntu user UID

# Verify
ls -la /data/
```

### Issue: High CPU Usage from Whisper or Ollama

**Problem:** Excessive CPU consumption, VM becomes sluggish

**Solution:**
```bash
# Check which process is consuming CPU
top -p $(docker inspect -f '{{.State.Pid}}' whispercpp)

# Whisper: Use smaller or quantized models
WHISPER_MODEL=tiny  # Instead of base

# Ollama: Use quantized 4-bit models
OLLAMA_MODELS=mistral:7b-q4_0  # Quantized version

# Or limit CPU allocation in docker-compose.yml
services:
  ollama:
    cpus: '1.5'  # Max 1.5 cores
  whispercpp:
    cpus: '1'    # Max 1 core
```

---

## Log Rotation & Maintenance

### 10.1 Configure Docker Log Rotation

Docker containers can generate large log files. Set rotation to prevent disk space issues:

```bash
# Create or edit daemon.json
sudo nano /etc/docker/daemon.json

# Add or modify logging section:
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3",
    "labels": "com.example.info=true"
  }
}

# Restart Docker daemon
sudo systemctl restart docker

# Verify
docker info | grep -A 5 "Logging Driver"
```

### 10.2 Clear Old Container Logs

```bash
# Remove all stopped containers and their logs
docker container prune -f

# Remove dangling images
docker image prune -f

# Clean up old volumes (use with caution!)
docker volume prune -f

# Cleanup script to run periodically
cat > /usr/local/bin/docker-cleanup.sh << 'EOF'
#!/bin/bash
echo "Cleaning Docker system..."
docker container prune -f
docker image prune -f
docker volume prune -f
echo "Docker cleanup complete"
df -h /data
EOF

sudo chmod +x /usr/local/bin/docker-cleanup.sh

# Add to weekly cron
sudo tee /etc/cron.d/docker-cleanup << 'EOF'
0 4 * * 0 root /usr/local/bin/docker-cleanup.sh >> /var/log/docker-cleanup.log 2>&1
EOF
```

### 10.3 Rotate Application Logs

```bash
# Setup logrotate for application logs
sudo tee /etc/logrotate.d/voice-agent << 'EOF'
/data/voice-agent/logs/*.log {
    daily
    rotate 7
    compress
    delaycompress
    notifempty
    create 0640 ubuntu ubuntu
    missingok
}
EOF

# Test logrotate
sudo logrotate -d /etc/logrotate.d/voice-agent

# Run logrotate
sudo logrotate -f /etc/logrotate.d/voice-agent
```

### 10.4 Monitor Disk Usage

```bash
# Create a monitoring script
cat > /usr/local/bin/check-disk-usage.sh << 'EOF'
#!/bin/bash
THRESHOLD=80
USAGE=$(df /data | awk 'NR==2 {print $5}' | sed 's/%//')

if [ $USAGE -gt $THRESHOLD ]; then
    echo "Warning: /data disk usage is ${USAGE}%" | \
    mail -s "Disk usage alert on $(hostname)" your-email@example.com
fi

echo "Disk usage: ${USAGE}%"
df -h /data
du -sh /data/*
EOF

sudo chmod +x /usr/local/bin/check-disk-usage.sh

# Run daily
sudo tee /etc/cron.d/check-disk-usage << 'EOF'
0 2 * * * root /usr/local/bin/check-disk-usage.sh >> /var/log/check-disk-usage.log 2>&1
EOF
```

### 10.5 Regular Backups

For important configurations and data:

```bash
# Backup environment and configuration
mkdir -p /data/backups
tar czf /data/backups/voice-agent-config-$(date +%Y%m%d).tar.gz \
  /data/voice-agent/.env \
  /data/voice-agent/docker-compose.yml \
  /data/voice-agent/nginx/

# Backup Docker volumes (optional, for voice logs/recordings)
docker run --rm \
  -v voice_logs:/volume \
  -v /data/backups:/backups \
  ubuntu tar czf /backups/voice-logs-$(date +%Y%m%d).tar.gz -C /volume .

# Add to daily cron
sudo tee /etc/cron.d/voice-agent-backup << 'EOF'
0 1 * * * ubuntu /bin/bash -c 'tar czf /data/backups/voice-agent-config-$(date +\%Y\%m\%d).tar.gz /data/voice-agent/.env /data/voice-agent/docker-compose.yml 2>/dev/null' >> /var/log/voice-agent-backup.log 2>&1
EOF

# Cleanup old backups (keep 30 days)
find /data/backups -name '*.tar.gz' -mtime +30 -delete
```

---

## Verification Checklist

Before considering your deployment complete, verify:

- [ ] VM is running (Oracle Console shows RUNNING)
- [ ] Can SSH into VM: `ssh -i key.key ubuntu@<IP>`
- [ ] Block volume is mounted: `mount | grep /data`
- [ ] Docker is installed: `docker --version`
- [ ] Docker Compose is installed: `docker-compose --version`
- [ ] `.env` file is configured with domain, email, DuckDNS token
- [ ] DNS resolves to VM IP: `nslookup your-domain.duckdns.org`
- [ ] `docker-compose ps` shows all containers as Up
- [ ] Health check endpoints respond: `curl http://localhost:3000/healthz`
- [ ] HTTPS certificate obtained: `curl -I https://your-domain.duckdns.org`
- [ ] Systemd service is enabled: `sudo systemctl status docker-voice-agent.service`
- [ ] Application is accessible: `https://your-domain.duckdns.org`

---

## Additional Resources

- **Docker Documentation**: https://docs.docker.com/
- **Docker Compose**: https://docs.docker.com/compose/
- **Oracle Cloud Docs**: https://docs.oracle.com/en-us/iaas/
- **Let's Encrypt / Certbot**: https://certbot.eff.org/
- **DuckDNS**: https://www.duckdns.org/
- **Ollama Models**: https://ollama.ai/library
- **Whisper.cpp**: https://github.com/openai/whisper.cpp
- **Piper TTS**: https://github.com/rhasspy/piper

---

## Support & Troubleshooting

If you encounter issues:

1. **Check logs first**: `docker-compose logs -f <service-name>`
2. **Verify environment**: `grep -E '^[A-Z]' .env | sort`
3. **Test connectivity**: `docker exec <service> curl -s http://other-service:port/health`
4. **Consult troubleshooting section** above for specific issues
5. **Check system resources**: `free -h`, `df -h`, `docker stats`

---

**Last Updated:** December 2024

This guide provides everything needed to deploy a fully functional voice agent on Oracle Cloud's Always Free tier with zero external API dependencies.
