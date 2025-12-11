# Astro on Netlify Platform Starter

[Live Demo](https://astro-platform-starter.netlify.app/)

A modern starter based on Astro.js, Tailwind, and [Netlify Core Primitives](https://docs.netlify.com/core/overview/#develop) (Edge Functions, Image CDN, Blobs).

## Astro Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## Deploying to Netlify

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/netlify-templates/astro-platform-starter)

## Developing Locally

| Prerequisites                                                                |
| :--------------------------------------------------------------------------- |
| [Node.js](https://nodejs.org/) v18.20.8+.                                    |
| (optional) [nvm](https://github.com/nvm-sh/nvm) for Node version management. |

1. Clone this repository, then run `npm install` in its root directory.

2. Recommended: link your local repository to a Netlify project. This will ensure you're using the same runtime version for both local development and your deployed project.

```
netlify link
```

3. (Optional) Set up local services for the voice agent feature. Create a `.env` file based on `.env.example` and configure the following local services:

   **Ollama (LLM Service):**
   ```bash
   # Install Ollama from https://ollama.ai
   # Pull a model (e.g., Mistral or Llama2)
   ollama pull mistral
   # Start Ollama in the background
   ollama serve
   # Ollama will be available at http://localhost:11434
   ```

   **Whisper (Speech-to-Text):**
   Set up a local Whisper transcription service pointing to `WHISPER_TRANSCRIBE_URL`.

   **Piper (Text-to-Speech):**
   ```bash
   # Clone and set up Piper from https://github.com/rhasspy/piper
   # Start the Piper server locally (typically on port 8300)
   # Update PIPER_TTS_URL and PIPER_VOICE in your .env
   ```

   Once all services are running locally, set `VOICE_AGENT_ENABLED=true` in your `.env` file to enable the voice agent feature.

4. Run the Astro.js development server:

```
npm run dev
```

**Note for Netlify deployments:** The voice agent feature requires access to external LLM and TTS services. When deploying to Netlify, ensure that:
- The `VOICE_AGENT_ENABLED` environment variable is set appropriately in your Netlify site settings.
- If using local services, they must be accessible from Netlify's environment (typically not recommended for production; consider managed services instead).
- The `PUBLIC_VOICE_AGENT_ENABLED` flag will be automatically derived from `VOICE_AGENT_ENABLED` and made available to the client.
