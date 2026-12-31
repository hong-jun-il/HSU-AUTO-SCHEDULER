-- 학생의 학기별 시간표. 저장할 때마다 version이 1씩 늘어, 다른 기기에서 바뀐 것을 안다.
CREATE TABLE IF NOT EXISTS timetable (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    semester_id VARCHAR(20) NOT NULL,
    personal_schedules JSON NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    CONSTRAINT fk_timetable_student_id FOREIGN KEY (student_id) REFERENCES student(id) ON DELETE CASCADE,
    CONSTRAINT fk_timetable_semester_id FOREIGN KEY (semester_id) REFERENCES semester(id) ON DELETE CASCADE,
    CONSTRAINT uk_timetable UNIQUE(student_id, semester_id)
);

CREATE TABLE IF NOT EXISTS timetable_lecture (
    timetable_id BIGINT UNSIGNED NOT NULL,
    lecture_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (timetable_id, lecture_id),
    CONSTRAINT fk_timetable_lecture_timetable_id FOREIGN KEY (timetable_id) REFERENCES timetable(id) ON DELETE CASCADE,
    CONSTRAINT fk_timetable_lecture_lecture_id FOREIGN KEY (lecture_id) REFERENCES lecture(id) ON DELETE CASCADE
);
