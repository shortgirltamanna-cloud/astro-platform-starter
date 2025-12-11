/**
 * Voice Agent Configuration
 * Handles reading and validating environment variables for the Nourian voice sales agent
 * Server-side configuration enforces required variables and exposes safe PUBLIC_* flags to the client
 */

// Server-side configuration (only available in .astro files and API routes)
export function getVoiceAgentServerConfig() {
    const ollamaBaseUrl = process.env.OLLAMA_BASE_URL;
    const whisperTranscribeUrl = process.env.WHISPER_TRANSCRIBE_URL;
    const piperTtsUrl = process.env.PIPER_TTS_URL;
    const piperVoice = process.env.PIPER_VOICE;
    const voiceAgentEnabled = process.env.VOICE_AGENT_ENABLED === 'true';

    // Validate required environment variables when voice agent is enabled
    if (voiceAgentEnabled) {
        const requiredVars = {
            OLLAMA_BASE_URL: ollamaBaseUrl,
            WHISPER_TRANSCRIBE_URL: whisperTranscribeUrl,
            PIPER_TTS_URL: piperTtsUrl,
            PIPER_VOICE: piperVoice,
        };

        const missing = Object.entries(requiredVars)
            .filter(([, value]) => !value)
            .map(([key]) => key);

        if (missing.length > 0) {
            throw new Error(
                `Missing required voice agent environment variables: ${missing.join(', ')}. ` +
                    `Please set these in your .env file or environment.`
            );
        }
    }

    return {
        ollamaBaseUrl,
        whisperTranscribeUrl,
        piperTtsUrl,
        piperVoice,
        voiceAgentEnabled,
    };
}

// Client-safe configuration (exported as PUBLIC_* to be available in the browser)
export function getVoiceAgentClientConfig() {
    return {
        voiceAgentEnabled: import.meta.env.PUBLIC_VOICE_AGENT_ENABLED === true,
    };
}
