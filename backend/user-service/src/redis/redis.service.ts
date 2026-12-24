import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly redis: Redis;

  // constructor() {
  //   this.redis = new Redis({
  //     host: process.env.REDIS_HOST,
  //     port: Number(process.env.REDIS_PORT),
  //   });
  // }

  // constructor() {
  //   this.redis = new Redis({
  //     host: process.env.REDIS_HOST,
  //     port: Number(process.env.REDIS_PORT),

  //     // Không tự động kết nối lại khi Redis bị ngắt
  //     retryStrategy: () => null,
  //   });

  //   // Xử lý lỗi kết nối, không in lỗi mặc định
  //   this.redis.on('error', () => {
  //     console.log('Không thể kết nối đến Redis');
  //   });
  // }
  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT),

      // Kết nối lại sau mỗi 5 giây
      retryStrategy: () => 5000,
    });

    this.redis.on('error', (error) => {
      console.error('Redis connection error:', error.message);
    });

    this.redis.on('ready', () => {
      console.log('Redis connected successfully');
    });

    this.redis.on('reconnecting', () => {
      console.log('Redis will reconnect in 5 seconds...');
    });
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    if (ttl) {
      await this.redis.set(key, value, 'EX', ttl);
      return;
    }

    await this.redis.set(key, value);
  }

  async get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.redis.exists(key);
    return result === 1;
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.redis.expire(key, seconds);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }

  async setIfNotExists(key: string, value: string, ttl: number): Promise<boolean> {
    const result = await this.redis.set(key, value, 'EX', ttl, 'NX',);
    return result === 'OK';
  }
}


