-- 이미 있는 DB를 학기별 이수구분으로 옮긴다. 한 번만 실행한다 (새로 만드는 DB는 05번에 들어 있다)
-- 지금 있는 짝을, 그 과목이 열린 학기마다 하나씩 나눠 가진다
ALTER TABLE major_course
    ADD COLUMN semester_id VARCHAR(20) NULL AFTER id,
    ADD KEY fk_major_course_major_id (major_id),
    DROP INDEX uk_major_course;

INSERT INTO major_course (semester_id, requirement_type, grade, grade_limit, major_id, course_id)
SELECT opened.semester_id, mc.requirement_type, mc.grade, mc.grade_limit, mc.major_id, mc.course_id
FROM major_course mc
JOIN (SELECT DISTINCT semester_id, course_id FROM lecture) opened ON opened.course_id = mc.course_id;

DELETE FROM major_course WHERE semester_id IS NULL;

ALTER TABLE major_course
    MODIFY semester_id VARCHAR(20) NOT NULL,
    ADD CONSTRAINT uk_major_course UNIQUE (semester_id, major_id, course_id),
    ADD CONSTRAINT fk_major_course_semester_id FOREIGN KEY (semester_id) REFERENCES semester(id) ON DELETE CASCADE;
