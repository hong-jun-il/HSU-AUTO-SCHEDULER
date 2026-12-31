-- 졸업요건 자료. 계산 서버(ortools-scheduler)가 1분마다 다시 읽는다. 여기를 고치면 배포하지 않아도 바뀐다.
-- 트랙은 ortools-scheduler/app/student/data/units.json에 있는 이름으로 적는다.

-- 트랙마다의 편성표. 같은 과목이 여러 학기에 열리면 학기마다 한 줄이다
CREATE TABLE graduation_course (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    track VARCHAR(100) NOT NULL,
    code VARCHAR(20) COMMENT '과목코드. 아직 없으면 NULL',
    name VARCHAR(100) NOT NULL,
    category ENUM('MAJOR_BASIC', 'MAJOR_REQUIRED', 'MAJOR_ELECTIVE') NOT NULL,
    grade TINYINT COMMENT '듣는 학년. 정해지지 않았으면 NULL',
    term TINYINT COMMENT '듣는 학기. 모르면 NULL',
    cohort_from INT COMMENT '이 학번부터. NULL이면 처음부터',
    cohort_to INT COMMENT '이 학번까지. NULL이면 끝까지',
    KEY ix_graduation_course_track (track)
) DEFAULT CHARSET = utf8mb4;

-- 트랙마다의 졸업 인증 기준
CREATE TABLE graduation_certification (
    track VARCHAR(100) PRIMARY KEY,
    min_count TINYINT COMMENT 'options 가운데 몇 개 이상 채워야 하는지. 학교 자료에 없으면 NULL',
    options JSON NOT NULL COMMENT '["기준", ...]',
    also JSON COMMENT 'options와 따로 꼭 채워야 하는 것. ["기준", ...]',
    source VARCHAR(255) COMMENT '기준을 옮겨 온 곳'
) DEFAULT CHARSET = utf8mb4;

-- 졸업 기준. common은 졸업학점·포인트·평점, program_은 이수 유형마다의 전공 학점,
-- liberal_은 학번마다의 교양 기준(cohort_from부터 cohort_to까지, 끝이 없으면 null)이다.
-- 예) 24학번의 교양 학점을 32로:
--   UPDATE graduation_rule SET value = JSON_SET(value, '$.total', 32) WHERE name = 'liberal_2024';
CREATE TABLE graduation_rule (
    name VARCHAR(50) PRIMARY KEY,
    value JSON NOT NULL
) DEFAULT CHARSET = utf8mb4;
