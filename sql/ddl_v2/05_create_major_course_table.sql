CREATE TABLE major_course (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- 이수구분·학년과, 어느 전공에 열리는지는 학기마다 달라진다
    semester_id VARCHAR(20) NOT NULL,
    requirement_type ENUM(
        'MAJOR_REQUIRED',      
        'MAJOR_ELECTIVE',      
        'MAJOR_BASIC',         
        'GENERAL_REQUIRED',   
        'REQUIRED_GENERAL_ELECTIVE',    
        'GENERAL_ELECTIVE',    
        'FREE_ELECTIVE',       
        'MD_MAJOR_ELECTIVE',
        'DOUBLE_MAJOR_ELECTIVE'
    ) NOT NULL,
    grade INT NOT NULL,
    grade_limit INT,
    major_id BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    CONSTRAINT fk_major_course_semester_id FOREIGN KEY (semester_id) REFERENCES semester(id) ON DELETE CASCADE,
    CONSTRAINT fk_major_course_major_id FOREIGN KEY (major_id) REFERENCES major(id) ON DELETE CASCADE,
    CONSTRAINT fk_major_course_course_id FOREIGN KEY (course_id) REFERENCES course(id) ON DELETE CASCADE,
    CONSTRAINT uk_major_course UNIQUE(semester_id, major_id, course_id)
);  