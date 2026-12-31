import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentEntity } from 'src/common/entities/08_student.entity';
import { SessionStore } from './session-store';
import { StudentController } from './student.controller';
import { StudentService } from './student.service';
import { TimetableService } from './timetable.service';

@Module({
  imports: [HttpModule, TypeOrmModule.forFeature([StudentEntity])],
  controllers: [StudentController],
  providers: [StudentService, TimetableService, SessionStore],
})
export class StudentModule {}
