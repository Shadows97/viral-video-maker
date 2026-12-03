import {
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Observable } from 'rxjs';
import { projectEventsChannel } from '@virale/shared';
import { QueueService } from '../queue/queue.service';
import { ProjectsService } from './projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly queue: QueueService,
  ) {}

  @Get()
  list() {
    return this.projects.listProjects();
  }

  @Post()
  create(@Body() body: Parameters<ProjectsService['createProject']>[0]) {
    return this.projects.createProject(body);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.projects.getProject(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: Parameters<ProjectsService['updateProjectConfig']>[1]) {
    return this.projects.updateProjectConfig(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.projects.deleteProject(id);
  }

  @Post(':id/reset-status')
  resetStatus(@Param('id') id: string) {
    return this.projects.resetProjectStatus(id);
  }

  @Post(':id/validate-stage')
  validateStage(@Param('id') id: string, @Body() body: { stage: string }) {
    return this.projects.validateStage(id, body.stage);
  }

  // Étape 2 : Scénario
  @Post(':id/generate-decision-sheet')
  generateDecisionSheet(@Param('id') id: string) {
    return this.projects.triggerGenerateDecisionSheet(id);
  }

  @Post(':id/generate-script')
  generateScript(@Param('id') id: string) {
    return this.projects.triggerGenerateScript(id);
  }

  @Patch(':id/scenes/:sceneId')
  updateScene(
    @Param('id') id: string,
    @Param('sceneId') sceneId: string,
    @Body() body: Parameters<ProjectsService['updateScene']>[2],
  ) {
    return this.projects.updateScene(id, sceneId, body);
  }

  @Post(':id/scenes/video-mode')
  setAllVideoMode(@Param('id') id: string, @Body() body: { videoMode: 'AI' | 'KEN_BURNS' }) {
    return this.projects.setAllScenesVideoMode(id, body.videoMode);
  }

  // Étape 3 : Personnages
  @Post(':id/propose-characters')
  proposeCharacters(
    @Param('id') id: string,
    @Body() body?: { characterStyleId?: string; customStylePrompt?: string },
  ) {
    return this.projects.triggerProposeCharacters(id, body);
  }

  @Post(':id/characters')
  addCharacter(
    @Param('id') id: string,
    @Body() body: Parameters<ProjectsService['addCharacter']>[1],
  ) {
    return this.projects.addCharacter(id, body);
  }

  @Patch(':id/characters/:charId')
  updateCharacter(
    @Param('id') id: string,
    @Param('charId') charId: string,
    @Body() body: Parameters<ProjectsService['updateCharacter']>[2],
  ) {
    return this.projects.updateCharacter(id, charId, body);
  }

  @Post(':id/characters/:charId/toggle')
  toggleCharacter(@Param('id') id: string, @Param('charId') charId: string) {
    return this.projects.toggleCharacterInCast(id, charId);
  }

  @Post(':id/characters/:charId/regenerate')
  regenerateCharacter(@Param('id') id: string, @Param('charId') charId: string) {
    return this.projects.regenerateCharacterPortrait(id, charId);
  }

  @Post(':id/characters/:charId/select')
  selectCharacter(@Param('id') id: string, @Param('charId') charId: string) {
    return this.projects.selectCharacter(id, charId);
  }

  @Post(':id/characters/:charId/voice-sample')
  @UseInterceptors(FileInterceptor('file'))
  uploadCharacterVoiceSample(
    @Param('id') id: string,
    @Param('charId') charId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.projects.uploadCharacterVoiceSample(id, charId, file);
  }

  @Post(':id/characters/:charId/preview-voice')
  previewCharacterVoice(
    @Param('id') id: string,
    @Param('charId') charId: string,
    @Body() body?: { sampleText?: string },
  ) {
    return this.projects.triggerPreviewCharacterVoice(id, charId, body?.sampleText);
  }

  @Post(':id/create-sequel')
  createSequel(
    @Param('id') id: string,
    @Body() body?: { newHookConcept?: string; title?: string },
  ) {
    return this.projects.createSequelProject(id, body);
  }

  @Post(':id/characters/skip')
  skipCharacter(@Param('id') id: string) {
    return this.projects.skipCharacterSelection(id);
  }

  @Post(':id/character-sheet/draft-prompt')
  draftCharacterSheetPrompt(
    @Param('id') id: string,
    @Body()
    body?: {
      mode?: string;
      characterStyleId?: string;
      customStylePrompt?: string;
      scenicBackdrop?: boolean;
    },
  ) {
    return this.projects.draftCharacterSheetPrompt(id, body);
  }

  @Post(':id/character-sheet/generate')
  generateCharacterSheet(
    @Param('id') id: string,
    @Body() body?: { prompt?: string; mode?: string },
  ) {
    return this.projects.generateCharacterSheet(id, body?.prompt, body?.mode);
  }

  @Post(':id/scenes/apply-closed-loop')
  applyClosedLoop(@Param('id') id: string) {
    return this.projects.applyClosedLoop(id);
  }

  // Étape 4 : Images & Prévisualisation
  @Post(':id/generate-images')
  generateImages(@Param('id') id: string, @Query('force') force?: string) {
    return this.projects.triggerGenerateImages(id, force === 'true');
  }

  @Post(':id/scenes/:sceneId/regenerate-image')
  regenerateImage(@Param('id') id: string, @Param('sceneId') sceneId: string) {
    return this.projects.regenerateSingleSceneImage(id, sceneId);
  }

  @Post(':id/generate-audio-preview')
  generateAudioPreview(@Param('id') id: string) {
    return this.projects.triggerAudioPreview(id);
  }

  // Étape 5 : Vidéos
  @Post(':id/generate-videos')
  generateVideos(@Param('id') id: string, @Query('force') force?: string) {
    return this.projects.triggerGenerateVideos(id, force === 'true');
  }

  @Post(':id/scenes/:sceneId/regenerate-video')
  regenerateVideo(
    @Param('id') id: string,
    @Param('sceneId') sceneId: string,
    @Body() body?: { videoMode?: 'AI' | 'KEN_BURNS' },
  ) {
    return this.projects.regenerateSingleSceneVideo(id, sceneId, body?.videoMode);
  }

  // Étape 6 : Rendu MP4 & Miniatures
  @Post(':id/render')
  render(@Param('id') id: string) {
    return this.projects.triggerRender(id);
  }

  @Post(':id/generate-thumbnails')
  generateThumbnails(@Param('id') id: string) {
    return this.projects.triggerGenerateThumbnails(id);
  }

  @Post(':id/thumbnails/from-scene1')
  createScene1Thumbnail(
    @Param('id') id: string,
    @Body() body: { titleText?: string; partBadgeText?: string; sceneOrder?: number },
  ) {
    return this.projects.createScene1Thumbnail(id, body);
  }

  @Patch(':id/thumbnails/:thumbId')
  updateThumbnail(
    @Param('id') id: string,
    @Param('thumbId') thumbId: string,
    @Body() body: Parameters<ProjectsService['updateThumbnail']>[2],
  ) {
    return this.projects.updateThumbnail(id, thumbId, body);
  }

  @Post(':id/thumbnails/:thumbId/regenerate')
  regenerateThumbnail(@Param('id') id: string, @Param('thumbId') thumbId: string) {
    return this.projects.regenerateThumbnail(id, thumbId);
  }

  @Post(':id/thumbnails/:thumbId/select')
  selectThumbnail(@Param('id') id: string, @Param('thumbId') thumbId: string) {
    return this.projects.selectThumbnail(id, thumbId);
  }

  @Get(':id/logs')
  logs(@Param('id') id: string) {
    return this.projects.getJobLogs(id);
  }

  @Sse(':id/events')
  streamEvents(@Param('id') id: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const redisSub = this.queue.createSubscriber();
      const channel = projectEventsChannel(id);

      const heartbeat = setInterval(() => {
        subscriber.next({ data: JSON.stringify({ type: 'HEARTBEAT', timestamp: new Date().toISOString() }) });
      }, 20000);

      redisSub.subscribe(channel).catch(() => undefined);
      redisSub.on('message', (_ch, message) => {
        subscriber.next({ data: message });
      });

      return () => {
        clearInterval(heartbeat);
        redisSub.unsubscribe(channel).catch(() => undefined);
        redisSub.quit().catch(() => undefined);
      };
    });
  }
}
