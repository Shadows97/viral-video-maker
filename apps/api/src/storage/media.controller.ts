import { Controller, Get, NotFoundException, Param, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { StorageService } from './storage.service';

@Controller('media')
export class MediaController {
  constructor(private readonly storage: StorageService) {}

  @Get('*path')
  async serveMedia(
    @Param('path') pathParam: string | string[],
    @Query('download') download: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const key = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
    if (!key || key.includes('..')) {
      throw new NotFoundException('Invalid media key');
    }

    try {
      const rangeHeader = req.headers.range;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=300');
      // Un fichier envoyé par l'utilisateur ne doit jamais être interprété comme une page.
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; media-src 'self'; img-src 'self'; sandbox");

      if (download) {
        const filename = download === '1' || download === 'true' ? key.split('/').pop() || 'media' : download;
        res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
      }

      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader.trim()) && !download) {
        const meta = await this.storage.headObject(key);
        const total = meta.contentLength;
        if (total && total > 0) {
          const [startStr, endStr] = rangeHeader.replace(/bytes=/, '').trim().split('-');
          let start = startStr ? parseInt(startStr, 10) : 0;
          let end = endStr ? parseInt(endStr, 10) : total - 1;
          if (Number.isNaN(start) || start < 0) start = 0;
          if (Number.isNaN(end) || end >= total) end = total - 1;

          if (start > end || start >= total) {
            res.status(416);
            res.setHeader('Content-Range', `bytes */${total}`);
            res.end();
            return;
          }

          const s3Range = `bytes=${start}-${end}`;
          const { stream, contentType } = await this.storage.getObjectStream(key, s3Range);
          res.status(206);
          res.setHeader('Content-Type', contentType || meta.contentType);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          stream.pipe(res);
          return;
        }
      }

      const { stream, contentType, contentLength } = await this.storage.getObjectStream(key);
      res.status(200);
      res.setHeader('Content-Type', contentType);
      if (contentLength !== undefined) {
        res.setHeader('Content-Length', String(contentLength));
      }
      stream.pipe(res);
    } catch {
      throw new NotFoundException(`Media object not found: ${key}`);
    }
  }
}
