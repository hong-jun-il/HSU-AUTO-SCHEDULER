import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { Curriculum } from './candidates';

/** 트랙의 편성표와 졸업요건. 졸업요건을 판정하는 계산 서버에 있는 것을 그대로 받는다 */
@Injectable()
export class CurriculumService {
  constructor(private readonly http: HttpService) {}

  async of(admissionYear: number, tracks: string[]): Promise<Curriculum> {
    if (tracks.length === 0) return {};
    return this.get<Curriculum>('curriculum', admissionYear, tracks);
  }

  /** 졸업요건 안내: 꼭 들어야 하는 과목과 졸업 인증 기준. 화면에 그대로 넘긴다 */
  requirements(admissionYear: number, tracks: string[]): Promise<unknown> {
    return this.get('requirements', admissionYear, tracks);
  }

  private async get<T>(
    path: 'curriculum' | 'requirements',
    admissionYear: number,
    tracks: string[],
  ): Promise<T> {
    const { data } = await firstValueFrom(
      this.http.get<T>(`${process.env.FAST_API_BASE_URL}/student/${path}`, {
        params: { admission_year: admissionYear, tracks },
        // tracks=웹공학트랙&tracks=빅데이터트랙
        paramsSerializer: { indexes: null },
      }),
    );
    return data;
  }
}
