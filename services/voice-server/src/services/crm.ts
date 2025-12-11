import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

interface CRMServicesOptions {
  webhookUrl?: string;
  token?: string;
  dataDir: string;
  logger: any;
}

export class CRMServices {
  private webhookUrl?: string;
  private token?: string;
  private dataDir: string;
  private logger: any;

  constructor(options: CRMServicesOptions) {
    this.webhookUrl = options.webhookUrl;
    this.token = options.token;
    this.dataDir = options.dataDir;
    this.logger = options.logger;
  }

  async handleCallback(callbackData: any): Promise<void> {
    try {
      this.logger.info({ callbackData }, 'Handling CRM callback');
      
      // Process the callback data
      const processedData = await this.processCallback(callbackData);
      
      // If webhook URL is configured, send to CRM
      if (this.webhookUrl) {
        await this.sendToCRM(processedData);
      } else {
        this.logger.warn('No CRM webhook URL configured, skipping external send');
      }
      
      // Update call status in our system
      if (processedData.callId) {
        // This would update the call manager with CRM handoff status
        this.logger.info({ callId: processedData.callId }, 'CRM handoff completed');
      }
    } catch (error) {
      this.logger.error({ error, callbackData }, 'Error handling CRM callback');
      
      // Save to dead letter queue if external send fails
      if (this.webhookUrl) {
        await this.saveToDeadLetter(callbackData, error);
      }
      
      throw error;
    }
  }

  private async processCallback(callbackData: any): Promise<any> {
    // Process and enrich callback data
    return {
      ...callbackData,
      processedAt: new Date().toISOString(),
      source: 'voice-server'
    };
  }

  private async sendToCRM(data: any): Promise<void> {
    if (!this.webhookUrl) {
      throw new Error('CRM webhook URL not configured');
    }

    const headers: any = {
      'Content-Type': 'application/json'
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    // Add retry logic with exponential backoff
    const maxRetries = 3;
    let lastError: any;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        this.logger.info({ attempt, url: this.webhookUrl }, 'Sending to CRM');
        
        const response = await axios.post(this.webhookUrl, data, {
          headers,
          timeout: 10000 // 10 second timeout
        });

        this.logger.info({ 
          status: response.status, 
          statusText: response.statusText 
        }, 'CRM webhook sent successfully');
        
        return;
      } catch (error: any) {
        lastError = error;
        this.logger.warn({ 
          attempt, 
          error: error.message 
        }, `CRM webhook attempt ${attempt} failed`);

        if (attempt < maxRetries) {
          // Exponential backoff: 1s, 2s, 4s
          const delay = Math.pow(2, attempt - 1) * 1000;
          await this.sleep(delay);
        }
      }
    }

    // All retries failed
    throw new Error(`Failed to send to CRM after ${maxRetries} attempts: ${lastError.message}`);
  }

  private async saveToDeadLetter(data: any, error: any): Promise<void> {
    try {
      const deadLetterDir = path.join(this.dataDir, 'dead-letter');
      fs.mkdirSync(deadLetterDir, { recursive: true });

      const fileName = `${uuidv4()}_${Date.now()}.json`;
      const filePath = path.join(deadLetterDir, fileName);

      const payload = {
        originalData: data,
        error: {
          message: error.message,
          stack: error.stack,
          timestamp: new Date().toISOString()
        },
        retryCount: 0,
        nextRetryAt: new Date(Date.now() + 5 * 60 * 1000).toISOString() // 5 minutes
      };

      await fs.promises.writeFile(filePath, JSON.stringify(payload, null, 2));
      this.logger.info({ filePath }, 'Callback saved to dead letter queue');
    } catch (dlError) {
      this.logger.error({ dlError }, 'Failed to save to dead letter queue');
    }
  }

  async processDeadLetterQueue(): Promise<void> {
    try {
      const deadLetterDir = path.join(this.dataDir, 'dead-letter');
      
      if (!fs.existsSync(deadLetterDir)) {
        return;
      }

      const files = await fs.promises.readdir(deadLetterDir);
      const now = new Date();

      for (const fileName of files) {
        if (!fileName.endsWith('.json')) continue;

        try {
          const filePath = path.join(deadLetterDir, fileName);
          const content = await fs.promises.readFile(filePath, 'utf-8');
          const payload = JSON.parse(content);

          // Check if it's time to retry
          const nextRetryAt = new Date(payload.nextRetryAt);
          
          if (now >= nextRetryAt && payload.retryCount < 5) {
            this.logger.info({ fileName }, 'Processing dead letter queue item');
            
            try {
              await this.sendToCRM(payload.originalData);
              
              // If successful, remove from dead letter queue
              await fs.promises.unlink(filePath);
              this.logger.info({ fileName }, 'Dead letter item processed successfully');
            } catch (error: any) {
              payload.retryCount++;
              payload.nextRetryAt = new Date(Date.now() + Math.pow(2, payload.retryCount) * 5 * 60 * 1000).toISOString();
              
              // Update the file with new retry info
              await fs.promises.writeFile(filePath, JSON.stringify(payload, null, 2));
              
              this.logger.warn({ fileName, retryCount: payload.retryCount }, 'Dead letter retry failed');
            }
          }
        } catch (error) {
          this.logger.error({ fileName, error }, 'Error processing dead letter item');
        }
      }
    } catch (error) {
      this.logger.error(error, 'Error processing dead letter queue');
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Helper method to create CRM data from call info
  createCRMData(callInfo: any): any {
    return {
      callId: callInfo.callId,
      clientId: callInfo.clientId,
      startTime: callInfo.startTime,
      endTime: callInfo.endTime,
      duration: callInfo.duration,
      status: callInfo.status,
      transcript: callInfo.transcript,
      summary: callInfo.transcriptSummary,
      timestamp: new Date().toISOString(),
      source: 'voice-server'
    };
  }
}
