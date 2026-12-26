# hsu-auto-scheduler-scraper

한성대 종합정보시스템(종정시) 시간표를 받아 백엔드 DB와 맞춥니다.

```bash
npm run sync                        # 이번 학기를 받아서 DB와 맞춤 (운영에서는 크론이 매일 부름)
npm run sync -- 2026-2 --dry-run    # 받아서 data/ 에 저장만 함
npm run sync -- 2025-1 --saved      # data/ 에 저장해 둔 것을 보냄
```

## 매일 자동 수집

`docker-compose.prod.yml`의 `collector`가 매일 새벽 5시(한국 시간)에 `sync`를 부릅니다. 서버의 `.env`에 `CRAWLER_TOKEN`을 넣으면 `nestjs`와 `collector`가 같은 값을 씁니다. (`openssl rand -hex 32`로 만들면 됩니다)

1. 종정시의 공개 강의시간표에서 전공 목록과 강의를 받습니다. 요청 사이에 2초씩 쉬어 4~5분 걸립니다.
2. 강의를 DB 형식으로 바꿉니다. 읽지 못한 분반이 1%를 넘으면 화면 구조가 바뀐 것으로 보고 보내지 않습니다.
3. 학기 전체를 `POST /crawler/sync-semester` 한 번으로 보냅니다. 서버는 새 분반을 더하고, 바뀐 분반을 고치고, 사라진 분반을 지웁니다. 중간에 실패하면 아무것도 바뀌지 않습니다.
4. 분반이 10% 넘게 줄었거나, 어떤 전공이 통째로 비었거나, 시간·교수가 한꺼번에 사라졌으면 서버가 거절합니다. 정말 맞는 변경이면 `--force`로 다시 보냅니다.

학기는 1~6월이면 1학기, 7~12월이면 2학기입니다. 시간표가 아직 나오지 않은 학기면 아무것도 하지 않고 끝납니다.
종정시가 요청을 막으면 다시 시도하지 않고 멈춥니다.

| 환경변수 | |
| --- | --- |
| `BASE_URL` | 백엔드 주소 (필수) |
| `CRAWLER_TOKEN` | 백엔드와 같은 토큰 (필수) |
| `CRON_SCHEDULE` | 컨테이너의 실행 시각. 기본 `0 5 * * *` |
| `ALERT_WEBHOOK_URL` | 실패했을 때 알릴 디스코드·슬랙 웹훅 |
| `CRAWL_USER_AGENT` | 기본 `timetable-sync/1.0` |

바로 한 번 돌리려면:

```bash
docker compose -f docker-compose.prod.yml exec collector node dist/scripts/sync.js
```

## 지난 학기 넣기

지난 학기는 바뀌지 않으므로 한 번만 넣으면 됩니다. 2023년 1학기부터 확인했습니다.

```bash
npm run sync -- 2025-1 --dry-run    # 받아서 data/ 에 저장 (한 학기에 4~5분)
npm run sync -- 2025-1 --saved      # 저장한 것을 보냄
```

- 이수구분·학년과 어느 전공에 열리는지는 학기마다 따로 저장합니다. 지난 학기를 넣어도 이번 학기는 바뀌지 않습니다.
- 과목 이름과 학점은 과목마다 하나입니다. 도중에 바뀐 과목은 지난 학기에서도 가장 최근 값으로 보입니다. (한 학기에 많아야 18과목, 그중 학점이 다른 것은 8과목)
- `npm run send`는 지난 학기에 쓰지 마세요. 과목 이름·학점을 옛 값으로 덮어씁니다.

## Chrome으로 받기

자동 수집이 막혔을 때 쓰는 예전 방법입니다.

```bash
npm run scrape -- 2026-2            # Chrome으로 받아서 바로 전송
npm run scrape -- 2026-2 --dry-run  # 받아서 변환 결과만 확인 (전송 안 함)
npm run send -- 2026-2              # 이미 받은 data/hsuinfo-2026-2.json 을 다시 전송
```

학기는 `년도-학기`로 씁니다. 1·2학기는 `-1`·`-2`, 여름학기는 `-3`, 겨울학기는 `-4`입니다.

### 처음 한 번만 할 설정

1. Chrome에 [Tampermonkey](https://www.tampermonkey.net/) 확장 프로그램을 설치합니다.
2. Chrome 주소창에 `chrome://extensions`를 열고 오른쪽 위 **개발자 모드**를 켭니다. (Tampermonkey 스크립트 실행에 필요)
3. Tampermonkey 대시보드 → **새 스크립트**에서 기본 내용을 모두 지우고 [`console/hsuinfo-export.user.js`](console/hsuinfo-export.user.js) 내용을 붙여넣어 저장합니다.
   - 터미널에서 `pbcopy < console/hsuinfo-export.user.js`로 복사하면 빠짐없이 복사됩니다.
4. Chrome 설정 → 다운로드에서 **다운로드 전에 각 파일의 저장 위치 확인**을 끕니다.
5. 이 폴더에서 `npm ci`, 그리고 `.env`에 `BASE_URL=<백엔드 주소>`와 `CRAWLER_TOKEN=<백엔드와 같은 토큰>`을 넣습니다.

### 동작

1. `npm run scrape -- 2026-2`가 Chrome으로 종정시 시간표 페이지를 `#export=2026-2`를 붙여 엽니다.
2. Tampermonkey 스크립트가 그 학기의 전공 목록과 강의를 받습니다. 진행 상황은 페이지 오른쪽 아래에 보입니다. (3~5분, 요청 사이 1.5~2.5초 대기)
3. `hsuinfo-2026-2.json`이 다운로드 폴더에 저장되면 명령이 2~4초 안에 `data/`로 옮깁니다.
4. 강의를 DB 형식으로 변환하고, 문제가 없으면 학기 → 전공 → 전공별 강의 순으로 백엔드에 보냅니다.
   - 변환 실패가 하나라도 있으면 아무것도 보내지 않습니다.
   - 요청한 학기와 파일 안의 학기가 다르면 보내지 않습니다.
   - 한 전공 전송이 실패해도 나머지는 계속 보내고, 실패 목록을 마지막에 보여줍니다.

환경변수: `BASE_URL`·`CRAWLER_TOKEN`(필수), `DOWNLOAD_DIR`(기본 `~/Downloads`), `SCRAPE_TIMEOUT_MIN`(기본 15분)

### 수동으로 받기

- Tampermonkey가 켜진 상태로 종정시 시간표 페이지를 열면 오른쪽 아래에 **선택한 학기 내보내기** 버튼이 생깁니다. 페이지 드롭다운에서 학기를 고르고 누르면 됩니다.
- Tampermonkey 없이 `console/hsuinfo-export.user.js` 내용을 개발자도구 콘솔에 붙여넣어도 같은 버튼이 생깁니다.
- 이렇게 받은 파일은 다운로드 폴더에 남으니 경로를 지정해 보냅니다: `npm run send -- ~/Downloads/hsuinfo-2026-2.json`

## 폴더 구조

| 경로 | 역할 |
| --- | --- |
| `scripts/sync.ts` | `npm run sync`: 받기 → 변환 → 백엔드와 맞추기 |
| `utils/crawl.ts` | 종정시 공개 시간표에서 한 학기 받기 |
| `utils/buildAll.ts` | 한 학기 전체를 변환. 읽지 못한 분반은 따로 모음 |
| `Dockerfile`, `docker-entrypoint.sh` | 매일 `sync`를 부르는 컨테이너 |
| `console/hsuinfo-export.user.js` | Tampermonkey 스크립트. 종정시에서 학기 데이터를 받아 JSON으로 저장 |
| `scripts/scrape.ts` | `npm run scrape`: Chrome 열기 → 다운로드 대기 → `data/`로 이동 → 전송 |
| `scripts/send.ts` | `npm run send`: 변환 후 백엔드 전송 |
| `utils/parseClassroom.ts` | 강의실·교시 문자열 → 요일/시작/끝/장소. 교시 → 시각 규칙은 파일 주석 참고 |
| `utils/buildCourse.ts` | 종정시 강의 한 줄 → 백엔드 강의 형식 |
| `api/post/` | 백엔드 학기·전공·강의 저장 API 호출 |
| `constants/MAP_OBJ.ts` | 한글 값(전필, BL, 주 …) → enum 매핑 |
| `type/` | 내보내기 파일 형식, 백엔드 전송 형식, enum |

## 참고

- 예전에는 종정시가 자동화 도구(curl, Node)의 요청을 막아 Chrome에서만 받았습니다. 2026.12.25에 Node로 한 학기 전체(113개 전공)를 막힘없이 받았습니다.
- 에브리타임·Playwright 기반의 예전 수집 코드는 제거했습니다. 필요하면 git 기록에서 찾을 수 있습니다.
