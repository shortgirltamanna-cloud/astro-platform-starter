import type { APIRoute } from 'astro';
import { sessionManager } from '../../../server/nourian-agent/sessionManager';

export const prerender = false;

const jsonResponse = (body: unknown, init?: ResponseInit) =>
    new Response(JSON.stringify(body), {
        status: init?.status ?? 200,
        headers: {
            'content-type': 'application/json',
            ...(init?.headers ?? {})
        }
    });

const parseBody = async <T>(request: Request) => {
    try {
        return (await request.json()) as T;
    } catch {
        return null;
    }
};

export const POST: APIRoute = async ({ request }) => {
    try {
        const body = (await parseBody<{ ttlSeconds?: number }>(request)) ?? {};
        const ttlMs =
            typeof body.ttlSeconds === 'number' && Number.isFinite(body.ttlSeconds)
                ? body.ttlSeconds * 1000
                : undefined;
        const session = sessionManager.createSession({ ttlMs });

        return jsonResponse(
            {
                sessionId: session.id,
                expiresAt: session.expiresAt
            },
            { status: 201 }
        );
    } catch (error) {
        return jsonResponse(
            {
                error: 'Failed to create voice session',
                detail: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
};

export const DELETE: APIRoute = async ({ request }) => {
    const body = await parseBody<{ sessionId?: string }>(request);
    const url = new URL(request.url);
    const sessionId = body?.sessionId ?? url.searchParams.get('sessionId');

    if (!sessionId) {
        return jsonResponse({ error: 'Missing sessionId' }, { status: 400 });
    }

    try {
        const ended = sessionManager.endSession(sessionId);
        if (!ended) {
            return jsonResponse({ error: 'Session not found' }, { status: 404 });
        }

        return jsonResponse({ ok: true });
    } catch (error) {
        return jsonResponse(
            {
                error: 'Failed to end voice session',
                detail: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
};
