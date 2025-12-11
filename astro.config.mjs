import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
    vite: {
        plugins: [tailwindcss()],
        define: {
            'import.meta.env.PUBLIC_VOICE_AGENT_ENABLED': JSON.stringify(
                process.env.VOICE_AGENT_ENABLED === 'true'
            ),
        },
    },
    integrations: [react()],
    adapter: netlify({
        devFeatures: {
            environmentVariables: true
        }
    })
});
