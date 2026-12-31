import { describe, expect, it } from "vitest";
import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { DeliveryMethodEnum } from "@/enums/delivery_method.enum";
import { RequirementTypeEnum } from "@/enums/requirement_type.enum";
import { WeekdayEnum } from "@/enums/weekday.enum";
import {
  blocksOf,
  busyOf,
  clashOf,
  creditsByType,
  groupCourses,
  inSummer,
  isUntimed,
  crossOf,
  onDays,
  Section,
  sessions,
  timeLine,
  timeLines,
} from "./lectures";

const time = (day: WeekdayEnum, start: number, end: number) => ({
  id: `${day}${start}`,
  day,
  start_time: start * 60,
  end_time: end * 60,
  place: "공학관",
});
const section = (over: Partial<Section>): Section => ({
  id: "1",
  course_id: "1",
  code: "V1",
  name: "알고리즘",
  credit: 3,
  professors: "교수",
  requirement_types: [RequirementTypeEnum.MAJOR_ELECTIVE],
  delivery_method: DeliveryMethodEnum.FACE_TO_FACE,
  day_or_night: DayOrNightEnum.DAY,
  section: "A",
  grades: [2],
  grade_limits: [],
  online_hour: 0,
  plan_code: null,
  remark: null,
  offline_schedules: [],
  ...over,
});

describe("시간", () => {
  it("이어진 수업은 한 줄로 붙이고 요일 순서로 놓는다", () => {
    const lines = sessions([
      time(WeekdayEnum.WED, 13, 14),
      time(WeekdayEnum.MON, 10.5, 12),
      time(WeekdayEnum.WED, 14, 15.5),
    ]).map(timeLine);
    expect(lines).toEqual(["월 10:30~12:00", "수 13:00~15:30"]);
  });

  it("끝나는 시각에 시작하는 수업은 겹치지 않는다", () => {
    const busy = busyOf(
      [section({ offline_schedules: [time(WeekdayEnum.MON, 9, 10)] })],
      [],
    );
    expect(clashOf([time(WeekdayEnum.MON, 10, 11)], busy)).toBeUndefined();
    expect(clashOf([time(WeekdayEnum.TUE, 9, 10)], busy)).toBeUndefined();
    expect(clashOf([time(WeekdayEnum.MON, 9.5, 11)], busy)?.name).toBe(
      "알고리즘",
    );
  });
});

describe("온라인 강의의 시험 시간", () => {
  const exam = { ...time(WeekdayEnum.WED, 10.5, 12), place: "시험시간" };
  const online = section({ offline_schedules: [exam] });

  it("시간표에 칸으로 그리지 않고 시험이라고 적는다", () => {
    expect(blocksOf(online, 0)).toEqual([]);
    expect(isUntimed(online)).toBe(true);
    expect(timeLine(exam)).toBe("시험 수 10:30~12:00");
  });

  it("분반의 시간에는 온라인인 것도 함께 적는다", () => {
    const delivery_method = DeliveryMethodEnum.ONLINE;
    expect(timeLines({ ...online, delivery_method })).toEqual([
      "온라인 · 시험 수 10:30~12:00",
    ]);
    expect(timeLines(section({ delivery_method }))).toEqual(["온라인"]);
    expect(timeLines(section({}))).toEqual(["시간 없음"]);
    expect(
      timeLines(section({ offline_schedules: [time(WeekdayEnum.MON, 9, 10)] })),
    ).toEqual(["월 9:00~10:00"]);
  });

  it("같은 시간의 수업과는 겹친다", () => {
    const clash = clashOf(
      [time(WeekdayEnum.WED, 11, 13)],
      busyOf([online], []),
    );
    expect(clash?.id).toBe(online.id);
  });

  it("이어지는 수업과 한 줄로 붙이지 않는다", () => {
    const mixed = section({
      offline_schedules: [exam, time(WeekdayEnum.WED, 12, 13)],
    });
    expect(sessions(mixed.offline_schedules)).toHaveLength(2);
    expect(blocksOf(mixed, 0)).toHaveLength(1);
    expect(isUntimed(mixed)).toBe(false);
  });
});

describe("학점", () => {
  const { MAJOR_REQUIRED, MAJOR_ELECTIVE, MAJOR_BASIC, GENERAL_ELECTIVE } =
    RequirementTypeEnum;
  const both = [MAJOR_ELECTIVE, MAJOR_REQUIRED];
  const mine = [
    section({ code: "V1", requirement_types: both }),
    section({ code: "V2", requirement_types: [MAJOR_ELECTIVE] }),
    section({ code: "V3", requirement_types: [MAJOR_ELECTIVE] }),
    section({ code: "G1", requirement_types: [GENERAL_ELECTIVE], credit: 2 }),
    section({ code: "G2", requirement_types: [GENERAL_ELECTIVE], credit: 0 }),
  ];

  it("내 트랙의 이수구분으로 세고, 내 트랙에 없는 전공은 따로 둔다", () => {
    const track1 = [
      section({ code: "V1", requirement_types: [MAJOR_REQUIRED] }),
      section({ code: "V2", requirement_types: [MAJOR_ELECTIVE] }),
    ];
    // 두 트랙에 모두 있는 V2는 전기로 한 번만 센다
    const track2 = [section({ code: "V2", requirement_types: [MAJOR_BASIC] })];
    const tracks = [track1, track2].map((lectures) => ({
      curriculum: [],
      lectures,
    }));
    expect(creditsByType(mine, tracks)).toEqual([
      { label: "전기", credit: 3 },
      { label: "전필", credit: 3 },
      { label: "일교", credit: 2 },
      { label: "타 트랙", credit: 3 },
    ]);
  });

  it("강의시간표의 구분보다 편성표를 먼저 본다", () => {
    const curriculum = [
      { code: "V1", name: "옛 이름", type: MAJOR_ELECTIVE },
      { code: "V9", name: "알고 리즘", type: MAJOR_REQUIRED },
    ];
    const lectures = [
      section({ code: "V1", requirement_types: [MAJOR_BASIC] }),
    ];
    const taken = [
      section({ code: "V1" }),
      // 다른 트랙의 이름으로 열렸지만 이름이 내 편성표에 있다
      section({ code: "X1", name: "알고리즘" }),
      section({ code: "X2", name: "남의 전공" }),
    ];
    expect(creditsByType(taken, [{ curriculum, lectures }])).toEqual([
      { label: "전필", credit: 3 },
      { label: "전선", credit: 3 },
      { label: "타 트랙", credit: 3 },
    ]);
  });

  it("내 트랙을 모르면 과목에 적힌 이수구분을 그대로 쓴다", () => {
    expect(creditsByType(mine, [])).toEqual([
      { label: "전필·전선", credit: 3 },
      { label: "전선", credit: 6 },
      { label: "일교", credit: 2 },
    ]);
  });
});

describe("분반", () => {
  it("주야가 다르면 교차라고 알리고, 합반이나 과정을 모를 때는 알리지 않는다", () => {
    const night = section({ day_or_night: DayOrNightEnum.NIGHT });
    const both = section({ day_or_night: DayOrNightEnum.BOTH });
    expect(crossOf(night, DayOrNightEnum.DAY)).toBe("야간");
    expect(crossOf(section({}), DayOrNightEnum.NIGHT)).toBe("주간");
    expect(crossOf(both, DayOrNightEnum.DAY)).toBeNull();
    expect(crossOf(night, undefined)).toBeNull();
  });

  it("상상더학기는 이름과 Z분반을 함께 보고 가린다", () => {
    const name = "과학기술과 인간사회(상상더학기)";
    expect(inSummer(section({ name, section: "Z" }))).toBe(true);
    expect(inSummer(section({ name, section: "7" }))).toBe(false);
    expect(inSummer(section({ section: "Z" }))).toBe(false);
  });

  it("과목으로 묶고 분반은 글자, 숫자 순서로 놓는다", () => {
    const [first, second] = groupCourses(
      [
        section({ id: "1", section: "7" }),
        section({ id: "2", section: "B" }),
        section({ id: "3", section: "A" }),
        section({
          id: "4",
          code: "V2",
          name: "하드웨어",
          requirement_types: [RequirementTypeEnum.MAJOR_REQUIRED],
        }),
      ],
      true,
    );
    expect(first.name).toBe("하드웨어"); // 전필이 전선보다 앞이다
    expect(second.sections.map((item) => item.section)).toEqual([
      "A",
      "B",
      "7",
    ]);
  });
});

describe("요일로 찾기", () => {
  const exam = { ...time(WeekdayEnum.WED, 10, 12), place: "시험시간" };
  const courses = groupCourses(
    [
      section({
        id: "a",
        section: "A",
        offline_schedules: [time(WeekdayEnum.MON, 9, 12)],
      }),
      section({
        id: "b",
        section: "B",
        offline_schedules: [
          time(WeekdayEnum.TUE, 9, 10),
          time(WeekdayEnum.THU, 9, 10),
        ],
      }),
      section({ id: "c", code: "V2", offline_schedules: [exam] }),
      section({ id: "d", code: "V3", offline_schedules: [] }),
    ],
    false,
  );
  const idsOn = (...days: WeekdayEnum[]) =>
    onDays(courses, days).flatMap((course) =>
      course.sections.map((item) => item.id),
    );

  it("고른 요일에 수업이 있는 분반만 남긴다", () => {
    expect(idsOn(WeekdayEnum.MON)).toEqual(["a"]);
    expect(idsOn(WeekdayEnum.MON, WeekdayEnum.THU)).toEqual(["a", "b"]);
    expect(idsOn(WeekdayEnum.FRI)).toEqual([]);
  });

  it("시험 시간만 있는 요일은 수업으로 치지 않는다", () => {
    expect(idsOn(WeekdayEnum.WED)).toEqual([]);
  });

  it("요일을 고르지 않으면 모두 남긴다", () => {
    expect(onDays(courses, [])).toBe(courses);
  });
});
