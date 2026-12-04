import type { AppConfig } from '../config/env';
import { HealthRepository } from '../repositories/health-repository';
import type { HealthStatusData } from '../types/api';

export class HealthService {
  constructor(
    private readonly healthRepository: HealthRepository,
    private readonly config: AppConfig
  ) {}

  async getHealthStatus(): Promise<HealthStatusData> {
    const dbStatus = await this.healthRepository.checkConnectivity();
    const isHealthy = dbStatus.connected && dbStatus.schemaReady;

    return {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'my-dairy-api',
      appName: this.config.appName,
      environment: this.config.environment,
      timezone: this.config.timezone,
      currency: 'INR',
      database: {
        connected: dbStatus.connected,
        schemaReady: dbStatus.schemaReady,
      },
      mobileApp: {
        latestVersion: this.config.mobileLatestVersion,
        latestVersionCode: this.config.mobileLatestVersionCode,
        otaChannel: 'production',
        apkUrl: this.config.mobileApkUrl,
      },
    };
  }
}
