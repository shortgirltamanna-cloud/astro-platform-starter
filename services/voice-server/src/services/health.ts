import { CallManager } from './callManager.js';

interface HealthEndpointsOptions {
  callManager: CallManager;
  logger: any;
}

export class HealthEndpoints {
  private callManager: CallManager;
  private logger: any;
  private startTime: Date;

  constructor(options: HealthEndpointsOptions) {
    this.callManager = options.callManager;
    this.logger = options.logger;
    this.startTime = new Date();
  }

  getHealth() {
    const uptime = Date.now() - this.startTime.getTime();
    const memoryUsage = process.memoryUsage();
    
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime,
      memory: {
        rss: memoryUsage.rss,
        heapTotal: memoryUsage.heapTotal,
        heapUsed: memoryUsage.heapUsed,
        external: memoryUsage.external,
        arrayBuffers: memoryUsage.arrayBuffers
      },
      calls: {
        active: this.callManager.getActiveCallCount(),
        total: this.callManager.getTotalCallCount()
      }
    };
  }

  getReadiness() {
    // Check if external services are available
    const checks = {
      ready: true,
      checks: {
        whisper: 'unknown',
        ollama: 'unknown',
        piper: 'unknown'
      }
    };

    // Mock readiness checks - in real implementation, would ping each service
    try {
      // These would be actual health checks to external services
      checks.checks.whisper = 'available';
      checks.checks.ollama = 'available';
      checks.checks.piper = 'available';
    } catch (error) {
      checks.ready = false;
      checks.checks.whisper = 'unavailable';
    }

    return {
      ready: checks.ready,
      timestamp: new Date().toISOString(),
      checks: checks.checks
    };
  }
}
