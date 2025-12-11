# Nourian Voice Sales Agent

A modern web application for managing AI-powered voice sales calls, built with Astro.js, React, and Tailwind CSS.

## Features

- **Live Call Management**: Monitor and manage active voice calls with prospects
- **Call Logs**: Review historical call records and performance metrics
- **System Health**: Monitor system components and health status
- **Real-time Voice Integration**: Powered by WebRTC signaling with Node.js adapter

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

## Environment Configuration

Copy `.env.example` to `.env.local` and configure the required environment variables:

```
PUBLIC_SIGNALING_ENDPOINT=wss://your-signaling-server.com
PUBLIC_CRM_WEBHOOK_ENABLED=false
PUBLIC_STORAGE_PATH=/var/lib/nourian/storage
PUBLIC_CRM_WEBHOOK_URL=https://your-crm.com/webhook
```

## Developing Locally

| Prerequisites                                                                |
| :--------------------------------------------------------------------------- |
| [Node.js](https://nodejs.org/) v18.20.8+.                                    |
| (optional) [nvm](https://github.com/nvm-sh/nvm) for Node version management. |

1. Clone this repository, then run `npm install` in its root directory.

2. Configure environment variables by copying `.env.example` to `.env.local`:

```
cp .env.example .env.local
```

3. Run the Astro.js development server:

```
npm run dev
```
