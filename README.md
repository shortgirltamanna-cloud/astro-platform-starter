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

## Deployment Options

### Deploying to Netlify

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/netlify-templates/astro-platform-starter)

### Oracle Cloud Deployment

For a self-hosted deployment on Oracle Cloud's Always Free tier with Docker, see the comprehensive [Oracle Cloud Deployment Guide](./docs/oracle-cloud-deployment.md). This guide covers:

- Setting up an Ampere A1 compute instance (2 vCPU, 12 GB RAM, free tier)
- Installing Docker and Docker Compose
- Configuring a free domain (DuckDNS or FreeDomain)
- Obtaining TLS certificates automatically via Let's Encrypt
- Deploying the full voice agent stack (Ollama, Whisper.cpp, Piper, Nginx)
- Enabling auto-start on reboot via systemd
- Monitoring and troubleshooting

**Zero external API dependencies** — everything runs locally on your VM.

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

3. Run the Astro.js development server:

```
npm run dev
```
