import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import wrtc from 'wrtc';

type IceServer = {
    urls: string | string[];
    username?: string;
    credential?: string;
};

type PeerConnectionConfig = {
    iceServers?: IceServer[];
};

const ICE_SERVERS: IceServer[] = [
    {
        urls: 'stun:stun.l.google.com:19302'
    }
];

const DEFAULT_SESSION_TTL_MS = 5 * 60 * 1000;
const MIN_SESSION_TTL_MS = 15 * 1000;
const MAX_SESSION_TTL_MS = 30 * 60 * 1000;

const { RTCPeerConnection, MediaStream, nonstandard } = wrtc as any;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export type SessionPCMFrame = {
    samples: Int16Array;
    sampleRate: number;
    bitsPerSample: number;
    channelCount: number;
    numberOfFrames: number;
    timestamp?: number;
};

export type VoiceSessionCloseReason = 'timeout' | 'ended' | 'connection-failed' | 'remote-closed' | 'error';

export interface VoiceSessionCloseEvent {
    reason: VoiceSessionCloseReason;
    error?: Error;
}

const ensureAudioPrimitives = () => {
    if (!nonstandard?.RTCAudioSink || !nonstandard?.RTCAudioSource) {
        throw new Error('node-webrtc audio primitives are not available in this runtime.');
    }
};

export class VoiceSession extends EventEmitter {
    public readonly id: string;
    public readonly createdAt = Date.now();
    public readonly expiresAt: number;
    private readonly ttlHandle: NodeJS.Timeout;
    private readonly peerConnection: RTCPeerConnection;
    private readonly audioSource: InstanceType<typeof nonstandard.RTCAudioSource>;
    private readonly outboundTrack: MediaStreamTrack;
    private audioSink?: InstanceType<typeof nonstandard.RTCAudioSink>;
    private closed = false;

    constructor(id: string, ttlMs: number, rtcConfig: PeerConnectionConfig) {
        super();
        ensureAudioPrimitives();
        this.id = id;
        this.expiresAt = this.createdAt + ttlMs;
        this.peerConnection = new RTCPeerConnection(rtcConfig);
        this.audioSource = new nonstandard.RTCAudioSource();
        this.outboundTrack = this.audioSource.createTrack();

        const outboundStream = new MediaStream();
        outboundStream.addTrack(this.outboundTrack);
        this.peerConnection.addTrack(this.outboundTrack, outboundStream);

        this.peerConnection.ontrack = (event: any) => {
            this.handleIncomingTrack(event.track);
            event.streams?.forEach((stream: MediaStream) => {
                stream.getTracks().forEach((track: MediaStreamTrack) => this.handleIncomingTrack(track));
            });
        };

        this.peerConnection.onconnectionstatechange = () => {
            const state = this.peerConnection.connectionState;
            if (state === 'failed') {
                this.end('connection-failed');
            } else if (state === 'disconnected') {
                this.end('remote-closed');
            } else if (state === 'closed') {
                this.end('ended');
            }
        };

        this.peerConnection.oniceconnectionstatechange = () => {
            if (this.peerConnection.iceConnectionState === 'failed') {
                this.end('connection-failed');
            }
        };

        this.ttlHandle = setTimeout(() => this.end('timeout'), ttlMs) as NodeJS.Timeout;
        if (typeof this.ttlHandle.unref === 'function') {
            this.ttlHandle.unref();
        }
    }

    private handleIncomingTrack(track: MediaStreamTrack) {
        if (track.kind !== 'audio' || this.audioSink) {
            return;
        }

        const sink = new nonstandard.RTCAudioSink(track);
        this.audioSink = sink;
        sink.ondata = (frame: SessionPCMFrame) => {
            this.emit('audio:inbound', frame);
        };

        const cleanup = () => {
            sink.stop();
            if (this.audioSink === sink) {
                this.audioSink = undefined;
            }
        };

        if (typeof track.addEventListener === 'function') {
            track.addEventListener('ended', cleanup);
        } else {
            track.onended = cleanup;
        }
    }

    public async acceptOffer(offer: RTCSessionDescriptionInit) {
        if (this.closed) {
            throw new Error('Session already closed.');
        }

        await this.peerConnection.setRemoteDescription(offer);
        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);
        return this.peerConnection.localDescription ?? answer;
    }

    public sendAudio(frame: SessionPCMFrame) {
        if (this.closed) {
            throw new Error('Cannot send audio to a closed session.');
        }

        this.audioSource.onData(frame);
    }

    public end(reason: VoiceSessionCloseReason = 'ended', error?: Error) {
        if (this.closed) {
            return;
        }

        this.closed = true;
        clearTimeout(this.ttlHandle);
        this.audioSink?.stop();
        this.peerConnection.getSenders().forEach((sender) => sender.track?.stop());
        this.peerConnection.getReceivers().forEach((receiver) => receiver.track?.stop());
        this.outboundTrack.stop();
        this.peerConnection.close();
        this.emit('close', { reason, error } as VoiceSessionCloseEvent);
    }
}

interface CreateSessionOptions {
    ttlMs?: number;
}

export interface SessionCreatedEvent {
    sessionId: string;
    expiresAt: number;
}

export interface SessionClosedEvent {
    sessionId: string;
    reason: VoiceSessionCloseReason;
    error?: Error;
}

export interface InboundAudioEvent {
    sessionId: string;
    frame: SessionPCMFrame;
}

class SessionManager extends EventEmitter {
    private readonly sessions = new Map<string, VoiceSession>();
    private readonly rtcConfig: PeerConnectionConfig = {
        iceServers: ICE_SERVERS
    };

    public createSession(options: CreateSessionOptions = {}) {
        const ttlMs = clamp(options.ttlMs ?? DEFAULT_SESSION_TTL_MS, MIN_SESSION_TTL_MS, MAX_SESSION_TTL_MS);
        const session = new VoiceSession(randomUUID(), ttlMs, this.rtcConfig);
        const { id } = session;

        const handleAudio = (frame: SessionPCMFrame) => {
            this.emit('audio:inbound', { sessionId: id, frame } as InboundAudioEvent);
        };

        session.on('audio:inbound', handleAudio);
        session.once('close', ({ reason, error }: VoiceSessionCloseEvent) => {
            session.off('audio:inbound', handleAudio);
            this.sessions.delete(id);
            this.emit('session:closed', { sessionId: id, reason, error } as SessionClosedEvent);
        });

        this.sessions.set(id, session);
        this.emit('session:created', { sessionId: id, expiresAt: session.expiresAt } as SessionCreatedEvent);
        return session;
    }

    public getSession(sessionId: string) {
        return this.sessions.get(sessionId) ?? null;
    }

    public endSession(sessionId: string, reason: VoiceSessionCloseReason = 'ended') {
        const session = this.sessions.get(sessionId);
        if (!session) {
            return false;
        }

        session.end(reason);
        return true;
    }

    public async acceptOffer(sessionId: string, offer: RTCSessionDescriptionInit) {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error(`Session ${sessionId} not found.`);
        }

        return session.acceptOffer(offer);
    }

    public sendAudio(sessionId: string, frame: SessionPCMFrame) {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error(`Session ${sessionId} not found.`);
        }

        session.sendAudio(frame);
    }
}

export const sessionManager = new SessionManager();
