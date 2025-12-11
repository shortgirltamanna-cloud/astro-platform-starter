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

const normalizeOffer = (rawOffer: unknown) => {
    if (typeof rawOffer === 'string') {
        return JSON.parse(rawOffer) as RTCSessionDescriptionInit;
    }

    if (typeof rawOffer === 'object' && rawOffer !== null) {
        return rawOffer as RTCSessionDescriptionInit;
    }

    throw new Error('Offer must be a valid RTCSessionDescriptionInit');
};

const isValidOffer = (offer: RTCSessionDescriptionInit) =>
    typeof offer.sdp === 'string' && typeof offer.type === 'string';

export const POST: APIRoute = async ({ request }) => {
    const body = await parseBody<{ sessionId?: string; offer?: unknown }>(request);
    if (!body?.sessionId) {
        return jsonResponse({ error: 'Missing sessionId' }, { status: 400 });
    }

    if (typeof body.offer === 'undefined') {
        return jsonResponse({ error: 'Missing offer' }, { status: 400 });
    }

    let offer: RTCSessionDescriptionInit;
    try {
        offer = normalizeOffer(body.offer);
    } catch (error) {
        return jsonResponse(
            {
                error: 'Invalid offer payload',
                detail: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 400 }
        );
    }

    if (!isValidOffer(offer)) {
        return jsonResponse({ error: 'Offer must include type and sdp' }, { status: 400 });
    }

    const session = sessionManager.getSession(body.sessionId);
    if (!session) {
        return jsonResponse({ error: 'Session not found' }, { status: 404 });
    }

    try {
        const answer = await session.acceptOffer(offer);
        return jsonResponse({ answer });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        const status = message.includes('closed') ? 410 : 500;
        return jsonResponse(
            {
                error: 'Failed to process offer',
                detail: message
            },
            { status }
        );
    }
};
