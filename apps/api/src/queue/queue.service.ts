import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { projectEventsChannel, ProjectEventPayload, QUEUE_NAMES } from '@virale/shared';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly connection: { host: string; port: number };
  private readonly pubRedis: Redis;
  private readonly queues: Map<string, Queue> = new Map();

  constructor() {
    this.connection = {
      host: process.env.REDIS_HOST || 'redis',
      port: Number(process.env.REDIS_PORT || 6379),
    };
    this.pubRedis = new Redis(this.connection);

    for (const queueName of Object.values(QUEUE_NAMES)) {
      this.queues.set(
        queueName,
        new Queue(queueName, {
          connection: this.connection,
          defaultJobOptions: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 3000 },
            removeOnComplete: 100,
            removeOnFail: 200,
          },
        }),
      );
    }
  }

  getQueue(name: string): Queue {
    const q = this.queues.get(name);
    if (!q) throw new Error(`Unknown queue: ${name}`);
    return q;
  }

  async enqueue<T extends Record<string, unknown>>(
    queueName: string,
    jobName: string,
    data: T,
  ): Promise<string> {
    const job = await this.getQueue(queueName).add(jobName, data);
    return job.id || '';
  }

  async publishProjectEvent(event: Omit<ProjectEventPayload, 'timestamp'>): Promise<void> {
    const payload: ProjectEventPayload = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    await this.pubRedis.publish(projectEventsChannel(event.projectId), JSON.stringify(payload));
  }

  createSubscriber(): Redis {
    return new Redis(this.connection);
  }

  async onModuleDestroy(): Promise<void> {
    for (const q of this.queues.values()) {
      await q.close();
    }
    await this.pubRedis.quit();
  }
}
