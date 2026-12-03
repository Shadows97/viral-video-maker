import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    this.bucket = process.env.S3_BUCKET || 'virale-media';
    this.client = new S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT || 'http://minio:9000',
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
        secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin_secret',
      },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.ensureBucketExists();
  }

  async ensureBucketExists(): Promise<void> {
    for (let attempt = 1; attempt <= 10; attempt++) {
      try {
        await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`S3 bucket "${this.bucket}" is ready.`);
        return;
      } catch {
        try {
          await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
          this.logger.log(`Created S3 bucket "${this.bucket}".`);
          return;
        } catch (err) {
          this.logger.warn(
            `Waiting for S3 endpoint (attempt ${attempt}/10): ${err instanceof Error ? err.message : err}`,
          );
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
  }

  async uploadBuffer(key: string, body: Buffer, contentType: string): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return key;
  }

  async headObject(key: string): Promise<{
    contentType: string;
    contentLength?: number;
  }> {
    const response = await this.client.send(
      new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    return {
      contentType: response.ContentType || 'application/octet-stream',
      contentLength: response.ContentLength,
    };
  }

  async getObjectStream(
    key: string,
    range?: string,
  ): Promise<{
    stream: Readable;
    contentType: string;
    contentLength?: number;
  }> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ...(range ? { Range: range } : {}),
      }),
    );
    return {
      stream: response.Body as Readable,
      contentType: response.ContentType || 'application/octet-stream',
      contentLength: response.ContentLength,
    };
  }

  async deletePrefix(prefix: string): Promise<number> {
    const listed = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: prefix,
      }),
    );
    const contents = listed.Contents || [];
    for (const item of contents) {
      if (item.Key) {
        await this.client.send(
          new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: item.Key,
          }),
        );
      }
    }
    this.logger.log(`Deleted ${contents.length} objects with prefix ${prefix}`);
    return contents.length;
  }
}
