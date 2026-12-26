import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { Curriculum } from './candidates';

/** 트랙의 편성표. 졸업요건을 판정하는 계산 서버에 있는 것을 그대로 받는다 */
@Injectable()
export class CurriculumService {
  constructor(private readonly http: HttpService) {}

  async of(admissionYear: number, tracks: string[]): Promise<Curriculum> {
    if (tracks.length === 0) return {};
    const { data } = await firstValueFrom(
      this.http.get<Curriculum>(
        `${process.env.FAST_API_BASE_URL}/student/curriculum`,
        {
          params: { admission_year: admissionYear, tracks },
          // tracks=웹공학트랙&tracks=빅데이터트랙
          paramsSerializer: { indexes: null },
        },
      ),
    );
    return data;
  }
}
