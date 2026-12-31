import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { Session } from './session-store';
import { ImportRecordDto, SaveTimetableDto } from './student.dto';
import { CurrentSession, StudentGuard } from './student.guard';
import { StudentService } from './student.service';
import { TimetableService } from './timetable.service';

@Controller('student')
export class StudentController {
  constructor(
    private readonly studentService: StudentService,
    private readonly timetableService: TimetableService,
  ) {}

  @Post('import')
  @HttpCode(200)
  importRecord(@Body() body: ImportRecordDto) {
    return this.studentService.importRecord(body);
  }

  @Get('me')
  @UseGuards(StudentGuard)
  me(@CurrentSession() session: Session) {
    return this.studentService.me(session);
  }

  @Delete('me')
  @UseGuards(StudentGuard)
  remove(@CurrentSession() session: Session) {
    return this.studentService.remove(session);
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(StudentGuard)
  logout(@CurrentSession() session: Session) {
    return this.studentService.logout(session);
  }

  @Put('timetables/:semesterId')
  @UseGuards(StudentGuard)
  async saveTimetable(
    @CurrentSession() session: Session,
    @Param('semesterId') semesterId: string,
    @Body() body: SaveTimetableDto,
  ) {
    return {
      data: await this.timetableService.save(
        session.studentId,
        semesterId,
        body,
      ),
    };
  }
}
