#!/bin/bash
# Pull and cache AI models for production deployment

set -e

echo "Starting model download and setup..."

# Wait for Ollama to be ready
echo "Waiting for Ollama service..."
until curl -f http://ollama:11434/api/list > /dev/null 2>&1; do
    echo "Waiting for Ollama..."
    sleep 5
done

echo "Ollama is ready, downloading models..."

# Download Mistral 7B model
echo "Downloading Mistral 7B model..."
ollama pull mistral:7b

# Download Llama 2 7B model  
echo "Downloading Llama 2 7B model..."
ollama pull llama2:7b

# Download code-focused model
echo "Downloading Code Llama model..."
ollama pull codellama:7b

echo "Model download complete!"

# List installed models
echo "Installed models:"
ollama list

echo "Models ready for use!"