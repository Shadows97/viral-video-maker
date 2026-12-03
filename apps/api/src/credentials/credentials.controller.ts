import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { CredentialsService } from './credentials.service';

@Controller('credentials')
export class CredentialsController {
  constructor(private readonly credentials: CredentialsService) {}

  @Get()
  list() {
    return this.credentials.listMasked();
  }

  @Put(':provider')
  upsert(
    @Param('provider') provider: string,
    @Body() body: { apiKey: string; defaultModels?: Record<string, string> },
  ) {
    return this.credentials.upsertCredential(provider, body.apiKey, body.defaultModels);
  }

  @Delete(':provider')
  remove(@Param('provider') provider: string) {
    return this.credentials.deleteCredential(provider);
  }

  @Post(':provider/test')
  test(@Param('provider') provider: string, @Body() body?: { apiKey?: string }) {
    return this.credentials.testConnection(provider, body?.apiKey);
  }
}
