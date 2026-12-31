-- 이수내역을 불러온 학생. 이름과 이수 과목은 여기 두지 않고 Redis에 7일만 둔다. 비밀번호는 어디에도 두지 않는다.
CREATE TABLE IF NOT EXISTS student (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_no VARCHAR(10) NOT NULL,
    admission_year INT NOT NULL,
    department VARCHAR(100) NOT NULL,
    grade TINYINT NOT NULL,
    term TINYINT NOT NULL,
    day_or_night ENUM('DAY', 'NIGHT') NOT NULL,
    track1 VARCHAR(100),
    track2 VARCHAR(100),
    consented_at DATETIME NOT NULL,
    imported_at DATETIME NOT NULL,
    CONSTRAINT uk_student_no UNIQUE(student_no)
);
