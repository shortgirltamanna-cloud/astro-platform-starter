#!/bin/bash
# Health check script for Docker Compose stack

set -e

echo "=== Docker Stack Health Check ==="
echo "Date: $(date)"
echo ""

# Function to check service health
check_service() {
    local service_name=$1
    local container_name=$2
    local health_url=$3
    
    echo "Checking $service_name..."
    
    if docker ps --filter "name=$container_name" --filter "health=healthy" | grep -q "$container_name"; then
        echo "✓ $service_name is healthy"
        return 0
    elif docker ps --filter "name=$container_name" --filter "health=starting" | grep -q "$container_name"; then
        echo "⚠ $service_name is starting"
        return 1
    elif docker ps --filter "name=$container_name" --filter "health=unhealthy" | grep -q "$container_name"; then
        echo "✗ $service_name is unhealthy"
        return 2
    else
        echo "✗ $service_name container not found or not running"
        return 3
    fi
}

# Function to check HTTP endpoint
check_http() {
    local service_name=$1
    local url=$2
    local expected_status=${3:-200}
    
    echo "  Testing HTTP endpoint: $url"
    status_code=$(curl -s -o /dev/null -w "%{http_code}" "$url" || echo "000")
    
    if [ "$status_code" = "$expected_status" ]; then
        echo "  ✓ $service_name HTTP endpoint OK ($status_code)"
        return 0
    else
        echo "  ✗ $service_name HTTP endpoint FAILED (got $status_code, expected $expected_status)"
        return 1
    fi
}

# Check all services
services=(
    "Frontend:astro-frontend:http://localhost:4321/health"
    "Voice Server:voice-server:http://localhost:3000/healthz"
    "Ollama:ollama:http://localhost:11434/api/list"
    "Whisper:whispercpp:http://localhost:9000/health"
    "Piper:piper:http://localhost:5000/health"
    "Nginx:nginx:http://localhost/healthz"
)

all_healthy=true

for service in "${services[@]}"; do
    IFS=':' read -r service_name container_name health_url <<< "$service"
    
    if check_service "$service_name" "$container_name" "$health_url"; then
        # Only check HTTP if container is healthy
        check_http "$service_name" "$health_url" || all_healthy=false
    else
        all_healthy=false
    fi
    echo ""
done

# Check volumes
echo "=== Volume Status ==="
volumes=$(docker volume ls --filter "name=astro-" --format "{{.Name}}" | grep -v "project_.*_data")
if [ -n "$volumes" ]; then
    echo "Data volumes:"
    for volume in $volumes; do
        if docker volume inspect "$volume" > /dev/null 2>&1; then
            echo "  ✓ $volume exists"
        else
            echo "  ✗ $volume missing"
            all_healthy=false
        fi
    done
else
    echo "⚠ No data volumes found"
fi

echo ""

# Check network
echo "=== Network Status ==="
if docker network ls | grep -q "app-network"; then
    echo "✓ app-network exists"
else
    echo "✗ app-network missing"
    all_healthy=false
fi

echo ""

# Overall status
if [ "$all_healthy" = true ]; then
    echo "🎉 All services are healthy!"
    exit 0
else
    echo "⚠ Some services are not healthy. Check the logs above."
    exit 1
fi