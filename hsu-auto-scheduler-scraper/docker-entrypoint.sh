#!/bin/sh
set -eu

# 뜰 때 확인한다. 그러지 않으면 다음 새벽에야 설정이 빠진 것을 알게 된다
: "${BASE_URL:?BASE_URL을 정해 주세요}"
: "${CRAWLER_TOKEN:?CRAWLER_TOKEN을 정해 주세요}"

# 크론이 부른 명령의 출력은 버려지므로, docker logs에 보이도록 1번 프로세스의 출력으로 보낸다
echo "$CRON_SCHEDULE cd /app && node dist/scripts/sync.js >/proc/1/fd/1 2>&1" | crontab -
echo "강의 수집 예약: $CRON_SCHEDULE ($TZ)"
exec crond -f -l 8
