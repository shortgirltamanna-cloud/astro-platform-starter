#!/bin/bash
# Simple health check for Astro application

set -e

# Check if the server is responding
response=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:4321/ || echo "000")

if [ "$response" = "200" ] || [ "$response" = "304" ]; then
    echo "healthy"
    exit 0
else
    echo "unhealthy (HTTP $response)"
    exit 1
fi