# Makefile for Astro Voice Stack

.PHONY: help up down restart logs health shell ssl-setup clean rebuild pull-models check-services

# Default target
help: ## Show this help message
	@echo "Astro Voice Stack - Docker Management Commands"
	@echo "=============================================="
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-15s %s\n", $$1, $$2}'

up: ## Start all services
	@echo "🚀 Starting Astro Voice Stack..."
	docker compose up -d
	@echo "⏳ Waiting for services to be healthy..."
	sleep 10
	@make health

down: ## Stop all services
	@echo "🛑 Stopping Astro Voice Stack..."
	docker compose down

restart: ## Restart all services
	@echo "🔄 Restarting Astro Voice Stack..."
	docker compose restart

logs: ## Show logs from all services
	docker compose logs -f

logs-%: ## Show logs from specific service (use: make logs-frontend)
	docker compose logs -f $*

health: ## Check health of all services
	@echo "🏥 Checking service health..."
	./scripts/check-health.sh

shell: ## Open shell in voice-server container
	docker compose exec voice-server /bin/sh

shell-%: ## Open shell in specific container (use: make shell-nginx)
	docker compose exec $* /bin/sh

ssl-setup: ## Setup SSL certificates with Let's Encrypt
	@echo "🔒 Setting up SSL certificates..."
	@if [ -z "$(DOMAIN)" ]; then \
		echo "❌ Please set DOMAIN variable: make ssl-setup DOMAIN=your-domain.com"; \
		exit 1; \
	fi
	docker compose --profile ssl up -d certbot
	docker compose run --rm certbot certonly --webroot --webroot-path=/var/www/certbot --email $(EMAIL) --agree-tos --no-eff-email -d $(DOMAIN)
	@echo "✅ SSL certificates configured for $(DOMAIN)"

pull-models: ## Manually pull AI models
	@echo "🤖 Pulling AI models..."
	docker exec ollama ollama pull mistral:7b
	docker exec ollama ollama pull llama2:7b
	docker exec ollama ollama pull codellama:7b
	@echo "✅ Models downloaded"

check-services: ## Check status of all containers
	@echo "📊 Container Status:"
	docker compose ps

clean: ## Remove all containers and volumes
	@echo "🧹 Cleaning up containers and volumes..."
	docker compose down -v
	docker system prune -f

rebuild: ## Rebuild all images and restart
	@echo "🔨 Rebuilding containers..."
	docker compose build --no-cache
	@make up

dev: ## Start in development mode
	@echo "🛠️ Starting in development mode..."
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d

status: ## Show detailed service status
	@echo "📈 Detailed Service Status:"
	@docker compose ps
	@echo ""
	@echo "🏥 Health Check:"
	@make health

backup: ## Backup important data
	@echo "💾 Backing up data..."
	mkdir -p backup/$(shell date +%Y%m%d_%H%M%S)
	docker run --rm -v astro-voice-stack_ollama_models:/source -v $(PWD)/backup/$(shell date +%Y%m%d_%H%M%S):/backup alpine tar czf /backup/ollama-models.tar.gz -C /source .
	docker run --rm -v astro-voice-stack_call_recordings:/source -v $(PWD)/backup/$(shell date +%Y%m%d_%H%M%S):/backup alpine tar czf /backup/calls.tar.gz -C /source .
	@echo "✅ Backup completed in backup/$(shell date +%Y%m%d_%H%M%S)"

monitor: ## Monitor resource usage
	@echo "📊 Resource Usage:"
	docker stats --no-stream

update: ## Update all container images
	@echo "⬆️ Updating container images..."
	docker compose pull
	@make rebuild

# Development helpers
install: ## Install dependencies locally
	npm install

build: ## Build Astro frontend locally
	npm run build

dev-local: ## Run Astro in development mode locally
	npm run dev

# Testing
test-health: ## Test specific health endpoints
	@echo "🧪 Testing health endpoints..."
	@curl -f http://localhost/healthz || echo "❌ Nginx health check failed"
	@curl -f http://localhost/api/status || echo "❌ API health check failed"

test-websocket: ## Test WebSocket connection
	@echo "🔌 Testing WebSocket connection..."
	@if command -v wscat > /dev/null; then \
		wscat -c ws://localhost/ws; \
	else \
		echo "❌ wscat not installed. Install with: npm install -g wscat"; \
	fi