import {
  Body,
  Controller,
  Get,
  HttpCode,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ScheduleService } from './services/schedule.service';
import { FilterDto } from './dto/filter.dto';
import { ConstraintsDto } from './dto/constraints.dto';
import { CPSATFilterDto } from './dto/cpsat-filter.dto';
import { CurriculumDto } from './dto/curriculum.dto';
import { RecommendDto } from './dto/recommend.dto';
import { CurriculumService } from './recommend/curriculum.service';
import { RecommendService } from './recommend/recommend.service';

@Controller('schedule')
export class ScheduleController {
  constructor(
    private readonly scheduleService: ScheduleService,
    private readonly recommendService: RecommendService,
    private readonly curriculumService: CurriculumService,
  ) {}

  @Get('get-semesters')
  getSemesters() {
    return this.scheduleService.getSemesters();
  }

  @Get('get-majors')
  getMajors(@Query('semesterId') semesterId: string) {
    return this.scheduleService.getMajors(semesterId);
  }

  /** 트랙마다의 편성표. 화면이 담은 과목이 내 전필인지 전선인지 셀 때 쓴다 */
  @Get('get-curriculum')
  async getCurriculum(@Query() { admissionYear, tracks }: CurriculumDto) {
    return { data: await this.curriculumService.of(admissionYear, tracks) };
  }

  // 분반마다 시간표에 담은 사람 수
  @Get('get-pick-counts')
  async getPickCounts(@Query('semesterId') semesterId: string) {
    return { data: await this.scheduleService.getPickCounts(semesterId) };
  }

  // 그 학번과 트랙들의 졸업요건
  @Get('get-requirements')
  async getRequirements(@Query() { admissionYear, tracks }: CurriculumDto) {
    return {
      data: await this.curriculumService.requirements(admissionYear, tracks),
    };
  }

  // 필터가 너무 많으므로 POST로 바꿈
  // currentPage·pagePerLimit 을 빼고 보내면 조건에 맞는 강의를 전부 돌려준다.
  // 둘 다 보내면 예전처럼 그 페이지만 돌려준다(배포 중 이전 프론트 호환용)
  @Post('get-courses')
  getCourses(
    @Body('currentPage', new ParseIntPipe({ optional: true }))
    currentPage: number | undefined,
    @Body('pagePerLimit', new ParseIntPipe({ optional: true }))
    pagePerLimit: number | undefined,
    @Body('filters') filters: FilterDto,
  ) {
    return this.scheduleService.getCourses(currentPage, pagePerLimit, filters);
  }

  @Post('get-cpsat')
  handleScheduleConstaraints(
    @Body('currentPage', ParseIntPipe)
    currentPage: number,
    @Body('pagePerLimit', ParseIntPipe)
    pagePerLimit: number,
    @Body('filters')
    filters: CPSATFilterDto,
    @Body('constraints')
    constraints: ConstraintsDto,
  ) {
    return this.scheduleService.getCPSATResult(
      currentPage,
      pagePerLimit,
      filters,
      constraints,
    );
  }
  // 채울 학점에 맞춰 추천한다. get-cpsat은 예전 화면이 쓴다
  @Post('recommend')
  @HttpCode(200)
  recommend(@Body() body: RecommendDto) {
    return this.recommendService.recommend(body);
  }
}
