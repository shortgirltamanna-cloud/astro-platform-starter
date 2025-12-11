import type { APIRoute } from 'astro';

export const GET: APIRoute = async () => {
  try {
    const voiceServerUrl = process.env.VOICE_SERVER_URL || 'http://localhost:3001';
    
    const healthResponse = await fetch(`${voiceServerUrl}/healthz`);
    const healthData = await healthResponse.json();
    
    return new Response(JSON.stringify({
      status: 'ok',
      voiceServer: healthData,
      timestamp: new Date().toISOString()
    }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    return new Response(JSON.stringify({
      status: 'error',
      error: 'Voice server unavailable',
      timestamp: new Date().toISOString()
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
