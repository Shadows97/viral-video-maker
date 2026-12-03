import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createWriteStream, readFileSync } from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

export class WorkerStorage {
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

  async uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return key;
  }

  async uploadFile(key: string, filePath: string, contentType: string): Promise<string> {
    const buffer = readFileSync(filePath);
    return this.uploadBuffer(key, buffer, contentType);
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    const stream = res.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async downloadToFile(key: string, destPath: string): Promise<void> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    await pipeline(res.Body as Readable, createWriteStream(destPath));
  }

  async purgeTempOlderThan(days: number): Promise<number> {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const listed = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.bucket,
        Prefix: 'projects/',
      }),
    );
    let deleted = 0;
    for (const obj of listed.Contents || []) {
      if (!obj.Key || !obj.LastModified) continue;
      // Never purge final exported videos or selected thumbnails
      if (obj.Key.includes('/final/') || obj.Key.includes('/thumbnails/')) continue;
      if (obj.LastModified.getTime() < cutoff) {
        await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: obj.Key }));
        deleted++;
      }
    }
    return deleted;
  }
}
