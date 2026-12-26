import { DayOrNightEnum } from 'src/common/enums/day_or_night.enum';
import { DeliveryMethodEnum } from 'src/common/enums/delivery_method.enum';
import { RequirementTypeEnum } from 'src/common/enums/requirement_type.enum';
import { WeekdayEnum } from 'src/common/enums/weekday.enum';
import { RecommendDto } from '../dto/recommend.dto';
import {
  CourseLink,
  OpenLecture,
  pickCandidates,
} from '../recommend/candidates';

const WEB = '10';
const DATA = '20';

const link = (more: Partial<CourseLink> = {}): CourseLink => ({
  major_id: WEB,
  general: false,
  type: RequirementTypeEnum.MAJOR_ELECTIVE,
  grade: 2,
  grade_limit: null,
  ...more,
});
const general = (type = RequirementTypeEnum.REQUIRED_GENERAL_ELECTIVE) =>
  link({ major_id: '99', general: true, type, grade: 0 });

const lecture = (
  id: string,
  code: string,
  more: Partial<OpenLecture> = {},
): OpenLecture => ({
  id,
  code,
  name: `과목 ${code}`,
  section: 'A',
  credit: 3,
  links: [link()],
  delivery_method: DeliveryMethodEnum.FACE_TO_FACE,
  day_or_night: DayOrNightEnum.DAY,
  remark: null,
  offline_schedules: [{ day: WeekdayEnum.MON, start_time: 540, end_time: 720 }],
  ...more,
});

const request = (more: Partial<RecommendDto> = {}): RecommendDto => ({
  semester_id: '2026-2',
  grade: 2,
  day_or_night: DayOrNightEnum.DAY,
  max_credit: 18,
  daily_lecture_limit: 3,
  include_online: true,
  fills: [{ kind: 'ELECTIVE', credit: 6, major_id: WEB }],
  must_lecture_ids: [],
  must_codes: [],
  blocked: [],
  ...more,
});

const codes = (lectures: OpenLecture[], more: Partial<RecommendDto> = {}) =>
  Object.keys(pickCandidates(lectures, request(more)).eligible).sort();

describe('pickCandidates', () => {
  it('고른 트랙의 과목만, 구분에 맞는 줄에 넣는다', () => {
    const required = RequirementTypeEnum.MAJOR_REQUIRED;
    const picked = pickCandidates(
      [
        lecture('1', 'A'),
        lecture('2', 'B', { links: [link({ type: required })] }),
        lecture('3', 'C', { links: [link({ major_id: DATA })] }),
        lecture('4', 'D', {
          links: [link({ type: required }), link({ major_id: DATA })],
        }),
      ],
      request({
        fills: [
          { kind: 'REQUIRED', credit: 3, major_id: WEB },
          { kind: 'ELECTIVE', credit: 0, major_id: WEB },
          { kind: 'ELECTIVE', credit: 6, major_id: DATA },
        ],
      }),
    );
    // 0학점인 줄은 뺀다. 두 트랙에 걸친 과목은 두 줄 가운데 하나를 채울 수 있다
    expect(picked.lines.map((line) => line.credit)).toEqual([3, 6]);
    expect(picked.eligible).toEqual({ B: [0], C: [1], D: [0, 1] });
    expect(picked.lines[0].weight).toBeGreaterThan(picked.lines[1].weight);
  });

  it('이수내역이 없으면 내 학년과 전학년만, 있으면 놓친 아래 학년도 넣는다', () => {
    const lectures = [0, 1, 2, 3].map((grade) =>
      lecture(String(grade), `G${grade}`, { links: [link({ grade })] }),
    );
    expect(codes(lectures)).toEqual(['G0', 'G2']);
    expect(codes(lectures, { taken: [] })).toEqual(['G0', 'G1', 'G2']);
  });

  it('들은 과목은 코드가 바뀌었어도 이름으로 뺀다', () => {
    const lectures = [
      lecture('1', 'A'),
      lecture('2', 'NEW', { name: '웹 프로그래밍' }),
      lecture('3', 'C'),
    ];
    const taken = [
      { code: 'A', name: '다른 이름' },
      { code: 'OLD', name: '웹프로그래밍' },
    ];
    expect(codes(lectures, { taken })).toEqual(['C']);
  });

  it('주야가 다르거나, 뺀 시간과 겹치거나, 신청이 제한된 분반은 넣지 않는다', () => {
    const lectures = [
      lecture('1', 'NIGHT', { day_or_night: DayOrNightEnum.NIGHT }),
      lecture('2', 'BOTH', { day_or_night: DayOrNightEnum.BOTH }),
      lecture('3', 'APPLY', { remark: '학과신청' }),
      lecture('4', 'IPP', { name: '현장실습(IPP)' }),
      lecture('5', 'NOTIME', { offline_schedules: [] }),
    ];
    expect(codes(lectures)).toEqual(['BOTH']);
    const blocked = [{ day: WeekdayEnum.MON, start_time: 660, end_time: 780 }];
    expect(codes(lectures, { blocked })).toEqual([]);
    const after = [{ day: WeekdayEnum.MON, start_time: 720, end_time: 780 }];
    expect(codes(lectures, { blocked: after })).toEqual(['BOTH']);
  });

  it('여름에 듣는 상상더학기 분반은 빼고, 같은 과목의 정규 분반은 넣는다', () => {
    const summer = { name: '과학기술과 인간사회(상상더학기)' };
    const lectures = [
      lecture('1', 'SUMMER', { ...summer, section: 'Z' }),
      lecture('2', 'BOTH', { ...summer, section: 'Z' }),
      lecture('3', 'BOTH', { ...summer, section: '7' }),
      lecture('4', 'REGULAR', { name: 'AI와 SW 기초', section: 'Z' }),
    ];
    const picked = pickCandidates(lectures, request());
    expect(picked.lectures.map((item) => item.id)).toEqual(['3', '4']);
    // 과목으로 고르면 정규 분반만 쓰고, 분반을 직접 담아 두었으면 그대로 둔다
    const must = pickCandidates(lectures, request({ must_codes: ['BOTH'] }));
    expect(must.lectures.map((item) => item.id)).toEqual(['3', '4']);
    const kept = pickCandidates(lectures, request({ must_lecture_ids: ['1'] }));
    expect(kept.lectures.map((item) => item.id)).toContain('1');
  });

  it('재수강하는 과목은 넣되, 부족한 학점을 채우는 것으로 치지 않는다', () => {
    const lectures = [
      lecture('1', 'AGAIN'),
      lecture('2', 'RENAMED', { name: '웹 프로그래밍' }),
      lecture('3', 'NEW'),
    ];
    const taken = [
      { code: 'AGAIN', name: '과목 AGAIN' },
      { code: 'OLD', name: '웹프로그래밍' },
    ];
    const picked = pickCandidates(
      lectures,
      request({ taken, must_lecture_ids: ['1'], must_codes: ['RENAMED'] }),
    );
    expect(picked.lectures.map((item) => item.id)).toEqual(['1', '2', '3']);
    expect(picked.eligible).toEqual({ NEW: [0] });
  });

  it('온라인 강의는 켰을 때만 넣는다', () => {
    const online = lecture('1', 'ON', {
      delivery_method: DeliveryMethodEnum.ONLINE,
      offline_schedules: [],
    });
    expect(codes([online])).toEqual(['ON']);
    expect(codes([online], { include_online: false })).toEqual([]);
  });

  it('교양은 한국어로 하는 것만, 교양필수는 정해진 과목만 넣는다', () => {
    const named = (id: string, name: string, type?: RequirementTypeEnum) =>
      lecture(id, `C${id}`, { name, links: [general(type)] });
    const lectures = [
      named('1', '철학의 이해'),
      named('2', 'Academic Essay Writing'),
      named('3', '한국어 작문'),
      named('4', 'AI와 SW 기초', RequirementTypeEnum.GENERAL_REQUIRED),
      named('5', '사고와 표현', RequirementTypeEnum.GENERAL_REQUIRED),
    ];
    expect(
      codes(lectures, { fills: [{ kind: 'GENERAL', credit: 3 }] }),
    ).toEqual(['C1']);
    const fills = [
      { kind: 'GENERAL_REQUIRED' as const, credit: 3, names: ['AI와 SW기초'] },
    ];
    expect(codes(lectures, { fills })).toEqual(['C4']);
  });

  it('꼭 넣을 과목은 제한된 강의여도 넣고, 그 과목은 다른 분반을 고르지 않는다', () => {
    const lectures = [
      lecture('1', 'A', { remark: '학과신청' }),
      lecture('2', 'A'),
      lecture('3', 'B', { links: [link({ major_id: '77' })] }),
      lecture('4', 'B', { day_or_night: DayOrNightEnum.NIGHT }),
    ];
    const picked = pickCandidates(
      lectures,
      request({ must_lecture_ids: ['1'], must_codes: ['B'] }),
    );
    expect(picked.reason).toBeNull();
    expect(picked.lectures.map((item) => item.id)).toEqual(['1', '3']);
  });

  it('꼭 넣을 과목 때문에 추천할 수 없으면 까닭을 알려 준다', () => {
    const night = lecture('1', 'A', { day_or_night: DayOrNightEnum.NIGHT });
    expect(
      pickCandidates([night], request({ must_codes: ['A'] })),
    ).toMatchObject({ reason: 'MUST_UNAVAILABLE', names: ['과목 A'] });
    expect(
      pickCandidates([night], request({ must_lecture_ids: ['9'] })).reason,
    ).toBe('MUST_UNAVAILABLE');
    expect(
      pickCandidates(
        [night],
        request({ must_lecture_ids: ['1'], max_credit: 2 }),
      ).reason,
    ).toBe('MUST_OVER_CREDIT');
    expect(pickCandidates([night], request()).reason).toBe('NO_COURSE');
  });
});
