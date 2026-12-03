import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { StorageService } from './storage.service';

@Controller('media')
export class MediaController {
  constructor(private readonly storage: StorageService) {}

  @Get('*path')
  async serveMedia(
    @Param('path') pathParam: string | string[],
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const key = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
    if (!key || key.includes('..')) {
      throw new NotFoundException('Invalid media key');
    }

    try {
      const { stream, contentType, contentLength } = await this.storage.getObjectStream(key);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      if (contentLength !== undefined) {
        res.setHeader('Content-Length', String(contentLength));
      }
      if (download) {
        const filename = download === '1' || download === 'true' ? key.split('/').pop() || 'media' : download;
        res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
      }
      stream.pipe(res);
    } catch {
      throw new NotFoundException(`Media object not found: ${key}`);
    }
  }
}
