# 📅 HSU-AUTO-SCHEDULER

## 사이트 URL(서버 중단): https://hsu-auto-scheduler.vercel.app/
1차 배포: 2025-08-18 ~ 2025-08-27

2차 배포: 2026-02-01 ~ 2026-02-20

사용자의 제약 조건을 기반으로,
최적의 대학 시간표 조합을 추천하는 웹 서비스입니다.

<p>
  <img src="docs/demo/desktop.gif" width="76%" alt="데스크톱 데모: 웹공학트랙 2학년 조건으로 시간표를 추천받아 적용하는 과정" />
  <img src="docs/demo/mobile.gif" width="22%" alt="모바일 데모: 강의를 담고 시간표를 추천받아 적용하는 과정" />
</p>

## 🛠 Tech Stack
 ### Front-End

   - Next.js (App Router), TypeScript

   - TanStack Query – 서버 상태 관리

   - Zustand (Persist) – 클라이언트 전역 상태 및 세션 유지

   - React-hook-form – 복잡한 조건 입력 폼 관리

   - Tailwind CSS, Framer Motion

### Back-End & Data

- NestJS – 메인 API 서버

- FastAPI – 시간표 추천 엔진

- Google OR-Tools (CP-SAT Solver) – 최적화 문제 해결

- MySQL (TypeORM)

### Infra

- Docker

- AWS EC2

## 📘 Related Posts

Velog: https://velog.io/@grt1022rt/hsu-auto-scheduler-prologue

## 📁 Project Structure

| 폴더 | 설명 |
| --- | --- |
| `hsu-auto-scheduler-fe` | Next.js 프론트엔드 |
| `hsu-auto-scheduler-be` | NestJS 메인 API 서버 |
| `ortools-scheduler` | FastAPI + OR-Tools 시간표 추천 엔진 |
| `hsu-auto-scheduler-scraper` | 종정시 시간표를 매일 수집해 서버로 보냄 (직접 돌릴 때는 `npm run sync`) ([사용법](hsu-auto-scheduler-scraper/README.md)) |
| `sql` | DB 초기화 스크립트(`init.sql`), DDL, 마이그레이션 |
| `nginx` | 리버스 프록시 설정 |

## 💾 저장하는 학생 정보

종정시 비밀번호는 로그인할 때만 쓰고 저장하지 않습니다. 성적도 저장하지 않습니다.

| 어디에 | 무엇을 | 언제까지 |
| --- | --- | --- |
| MySQL | 학번, 소속, 입학 연도, 학년·학기, 주야, 트랙, 학기별 시간표와 내 일정 | 학생이 지울 때까지 |
| Redis | 로그인 토큰(해시), 이름, 이수내역 | 로그아웃하거나 7일 동안 쓰지 않을 때까지 (`SESSION_DAYS`) |

이미 운영 중인 서버에 처음 올릴 때는 `.env`에 `REDIS_PASSWORD`를 넣고, 새 백엔드를 띄우기 전에 아래 파일을 차례로 한 번씩 실행합니다. DB를 새로 만들 때는 자동으로 실행됩니다.

1. `sql/ddl_v2/08_student_table.sql`
2. `sql/ddl_v2/09_timetable_table.sql`
3. `sql/ddl_v2/10_major_course_by_semester.sql` (이수구분을 학기별로 나눔. 먼저 DB를 백업하세요)
4. `sql/ddl_v2/11_graduation_table.sql` (졸업요건 표)
5. `sql/ddl_v2/12_graduation_data.sql` (졸업요건의 첫 값)
6. `sql/ddl_v2/13_lecture_pick_count_view.sql` (분반마다 담은 사람 수)

## 🎓 졸업요건 자료 고치기

졸업요건은 MySQL의 표 세 개에 있습니다. 고치면 1분 안에 바뀌고, 배포하지 않아도 됩니다. 잘못 적어 읽지 못하면 마지막으로 읽은 값을 쓰고 계산 서버 로그에 까닭을 남깁니다. 그대로 서버를 다시 켜면 읽어 둔 값이 없어 졸업요건과 이수내역 불러오기가 멈추니, 고친 뒤에는 로그를 확인하세요.

| 표 | 무엇을 |
| --- | --- |
| `graduation_course` | 트랙마다의 편성표 (이수구분, 듣는 학년·학기, 적용 학번) |
| `graduation_certification` | 트랙마다의 졸업 인증 기준 |
| `graduation_rule` | 졸업학점·포인트·평점, 이수 유형별 전공 학점, 학번별 교양 기준 |

이미 이수내역을 불러온 학생의 남은 학점은 다시 불러와야 바뀝니다. 트랙을 새로 만들 때는 `ortools-scheduler/app/student/data/units.json`에도 이름을 넣고 배포해야 합니다.

## 🤝 Commit Convention

커밋 메시지는 반드시 아래 접두어 중 하나로 시작합니다.

```
<접두어>: <변경 내용 요약>
```

| 접두어 | 용도 |
| --- | --- |
| `feat` | 새 기능 |
| `fix` | 버그 수정 |
| `refactor` | 동작 변경 없는 코드 구조 개선 |
| `chore` | 설정, 빌드, 의존성, 파일 이동 등 |
| `docs` | 문서 수정 |
| `style` | 포맷팅 등 로직과 무관한 변경 |
| `test` | 테스트 추가·수정 |

예: `feat: 이수구분 복전선 추가`, `fix: nginx ssl 인증서 경로 수정`

브랜치는 `main`에서 `<접두어>/<작업명>` 형태로 만들어 작업합니다. (예: `feat/merge-scraper`)
