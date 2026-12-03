import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PROVIDER_CATALOG } from '@virale/shared';
import { SettingsService } from './settings.service';

@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('providers/catalog')
  getCatalog() {
    return PROVIDER_CATALOG;
  }

  @Get('settings')
  getSettings() {
    return this.settings.getSettings();
  }

  @Put('settings')
  updateSettings(@Body() body: Record<string, unknown>) {
    return this.settings.updateSettings(body as Parameters<SettingsService['updateSettings']>[0]);
  }

  @Get('presets')
  listPresets() {
    return this.settings.listPresets();
  }

  @Post('presets')
  createPreset(@Body() body: Parameters<SettingsService['createPreset']>[0]) {
    return this.settings.createPreset(body);
  }

  @Delete('presets/:id')
  deletePreset(@Param('id') id: string) {
    return this.settings.deletePreset(id);
  }

  @Get('music')
  listMusic() {
    return this.settings.listMusic();
  }

  @Post('music')
  @UseInterceptors(FileInterceptor('file'))
  uploadMusic(@UploadedFile() file: Express.Multer.File, @Body('name') name?: string) {
    return this.settings.uploadMusic(file, name);
  }

  @Delete('music/:id')
  deleteMusic(@Param('id') id: string) {
    return this.settings.deleteMusic(id);
  }
}
