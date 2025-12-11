import fs from 'fs';
import path from 'path';

interface CallMetadata {
  callId: string;
  clientId: string;
  startTime: string;
  endTime?: string;
  status: 'active' | 'completed' | 'failed';
  crmHandoffStatus?: 'pending' | 'completed' | 'failed';
  duration?: number;
  transcriptSummary?: string;
}

interface CallRecord {
  metadata: CallMetadata;
  transcript: any[];
  audioFile?: string;
}

interface CallPersistenceOptions {
  dataDir: string;
  logger: any;
}

export class CallPersistence {
  private dataDir: string;
  private logger: any;

  constructor(options: CallPersistenceOptions) {
    this.dataDir = options.dataDir;
    this.logger = options.logger;
  }

  private getCallDir(callId: string): string {
    return path.join(this.dataDir, 'calls', callId);
  }

  async saveCall(callId: string, data: Partial<CallRecord>): Promise<void> {
    try {
      const callDir = this.getCallDir(callId);
      fs.mkdirSync(callDir, { recursive: true });

      // Save metadata
      if (data.metadata) {
        await this.saveMetadata(callId, data.metadata);
      }

      // Save transcript
      if (data.transcript) {
        await this.saveTranscript(callId, data.transcript);
      }
    } catch (error) {
      this.logger.error({ error, callId }, 'Error saving call data');
      throw error;
    }
  }

  async saveMetadata(callId: string, metadata: CallMetadata): Promise<void> {
    const filePath = path.join(this.getCallDir(callId), 'metadata.json');
    await fs.promises.writeFile(filePath, JSON.stringify(metadata, null, 2));
  }

  async saveTranscript(callId: string, transcript: any[]): Promise<void> {
    const filePath = path.join(this.getCallDir(callId), 'transcript.json');
    await fs.promises.writeFile(filePath, JSON.stringify(transcript, null, 2));
  }

  async updateCallStatus(callId: string, status: CallMetadata['status']): Promise<void> {
    try {
      const metadata = await this.getMetadata(callId);
      if (metadata) {
        metadata.status = status;
        if (status === 'completed' || status === 'failed') {
          metadata.endTime = new Date().toISOString();
          if (metadata.startTime) {
            const startTime = new Date(metadata.startTime);
            const endTime = new Date(metadata.endTime);
            metadata.duration = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);
          }
        }
        await this.saveMetadata(callId, metadata);
      }
    } catch (error) {
      this.logger.error({ error, callId }, 'Error updating call status');
      throw error;
    }
  }

  async getCall(callId: string): Promise<CallRecord | null> {
    try {
      const callDir = this.getCallDir(callId);
      
      if (!fs.existsSync(callDir)) {
        return null;
      }

      const metadata = await this.getMetadata(callId);
      const transcript = await this.getTranscript(callId);

      if (!metadata) {
        return null;
      }

      return {
        metadata,
        transcript,
        audioFile: fs.existsSync(path.join(callDir, 'audio.webm')) ? 'audio.webm' : undefined
      };
    } catch (error) {
      this.logger.error({ error, callId }, 'Error retrieving call data');
      throw error;
    }
  }

  async getMetadata(callId: string): Promise<CallMetadata | null> {
    try {
      const filePath = path.join(this.getCallDir(callId), 'metadata.json');
      if (!fs.existsSync(filePath)) {
        return null;
      }
      
      const data = await fs.promises.readFile(filePath, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      this.logger.error({ error, callId }, 'Error reading metadata');
      return null;
    }
  }

  async getTranscript(callId: string): Promise<any[]> {
    try {
      const filePath = path.join(this.getCallDir(callId), 'transcript.json');
      if (!fs.existsSync(filePath)) {
        return [];
      }
      
      const data = await fs.promises.readFile(filePath, 'utf-8');
      return JSON.parse(data);
    } catch (error) {
      this.logger.error({ error, callId }, 'Error reading transcript');
      return [];
    }
  }

  async getAllCalls(): Promise<CallRecord[]> {
    try {
      const callsDir = path.join(this.dataDir, 'calls');
      if (!fs.existsSync(callsDir)) {
        return [];
      }

      const callIds = await fs.promises.readdir(callsDir);
      const calls: CallRecord[] = [];

      for (const callId of callIds) {
        const callDir = path.join(callsDir, callId);
        const stats = await fs.promises.stat(callDir);
        
        if (stats.isDirectory()) {
          try {
            const callData = await this.getCall(callId);
            if (callData) {
              calls.push(callData);
            }
          } catch (error) {
            this.logger.warn({ error, callId }, 'Error loading call data');
          }
        }
      }

      return calls.sort((a, b) => {
        const aTime = a.metadata.startTime ? new Date(a.metadata.startTime).getTime() : 0;
        const bTime = b.metadata.startTime ? new Date(b.metadata.startTime).getTime() : 0;
        return bTime - aTime; // Sort by start time, newest first
      });
    } catch (error) {
      this.logger.error(error, 'Error retrieving all calls');
      throw error;
    }
  }

  async deleteCall(callId: string): Promise<void> {
    try {
      const callDir = this.getCallDir(callId);
      if (fs.existsSync(callDir)) {
        await fs.promises.rm(callDir, { recursive: true, force: true });
        this.logger.info({ callId }, 'Call data deleted');
      }
    } catch (error) {
      this.logger.error({ error, callId }, 'Error deleting call data');
      throw error;
    }
  }

  getAudioFilePath(callId: string): string {
    return path.join(this.getCallDir(callId), 'audio.webm');
  }

  async saveAudioFile(callId: string, audioBuffer: Buffer): Promise<void> {
    try {
      const filePath = this.getAudioFilePath(callId);
      await fs.promises.writeFile(filePath, audioBuffer);
      this.logger.info({ callId }, 'Audio file saved');
    } catch (error) {
      this.logger.error({ error, callId }, 'Error saving audio file');
      throw error;
    }
  }
}
