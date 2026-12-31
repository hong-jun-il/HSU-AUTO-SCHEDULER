-- 분반마다 시간표에 담은 사람 수. 누가 담았는지는 timetable_lecture에 있어 따로 저장하지 않고 센다.
-- 로그인한 학생만 센다. 아무도 담지 않은 분반은 나오지 않는다.
-- 한 사람은 한 과목에 분반 하나만 담으므로, 과목마다의 수는 분반의 수를 더하면 된다.
CREATE OR REPLACE VIEW lecture_pick_count AS
SELECT
    l.semester_id,
    c.code,
    c.name,
    l.section,
    l.id AS lecture_id,
    COUNT(*) AS people
FROM timetable_lecture tl
JOIN lecture l ON l.id = tl.lecture_id
JOIN course c ON c.id = l.course_id
GROUP BY l.semester_id, c.code, c.name, l.section, l.id;
