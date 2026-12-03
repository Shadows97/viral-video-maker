import { Body, Controller, Post } from '@nestjs/common';
import { ResearchService, SearchTrendingInput } from './research.service';

@Controller('research')
export class ResearchController {
  constructor(private readonly research: ResearchService) {}

  @Post('search')
  search(@Body() body: SearchTrendingInput) {
    return this.research.searchTrending(body);
  }
}
