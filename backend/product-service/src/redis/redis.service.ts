import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly redis: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),

      // Thời gian tối đa thiết lập kết nối
      connectTimeout: 2000,

      // Thời gian tối đa thực hiện một lệnh
      commandTimeout: 1000,

      // Giới hạn số lần thử lại của mỗi request
      maxRetriesPerRequest: 1,

      // Không xếp hàng request khi Redis chưa sẵn sàng
      enableOfflineQueue: false,

      // Tự động kết nối lại khi mất kết nối
      retryStrategy: (times) => {
        return Math.min(times * 200, 5000);
      },
    });

    // REDIS READY
    this.redis.on('ready', () => {
      this.logger.log('[REDIS CONNECTED]');
    });

    // REDIS ERROR
    this.redis.on('error', (error) => {
      this.logger.error(`[REDIS ERROR] ${error.message}`);
    });

    // REDIS DISCONNECTED
    this.redis.on('close', () => {
      this.logger.warn('[REDIS DISCONNECTED]');
    });

    // REDIS RECONNECTING
    this.redis.on('reconnecting', (delay: number) => {
      this.logger.warn(
        `[REDIS RECONNECTING] Retry after ${delay}ms`,
      );
    });
  }

  // SET
  async set(
    key: string,
    value: string,
    ttl?: number,
  ): Promise<void> {
    if (ttl) {
      await this.redis.set(key, value, 'EX', ttl);
      return;
    }

    await this.redis.set(key, value);
  }

  // GET
  async get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  // DELETE
  async delete(key: string): Promise<void> {
    await this.redis.del(key);
  }

  // EXISTS
  async exists(key: string): Promise<boolean> {
    const result = await this.redis.exists(key);
    return result === 1;
  }

  // EXPIRE
  async expire(key: string, seconds: number): Promise<void> {
    await this.redis.expire(key, seconds);
  }

  // SET IF NOT EXISTS
  async setIfNotExists(
    key: string,
    value: string,
    ttl: number,
  ): Promise<boolean> {
    const result = await this.redis.set(
      key,
      value,
      'EX',
      ttl,
      'NX',
    );

    return result === 'OK';
  }

  // DISCONNECT
  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}