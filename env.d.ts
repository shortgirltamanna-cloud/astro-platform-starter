/// <reference types="astro/client" />

interface ImportMetaEnv {
    readonly PUBLIC_VOICE_AGENT_ENABLED: boolean;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
