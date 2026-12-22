-- DB 테스트(tests/db.rs)용 지표와 수집 기록. scripts/db-test.sh가 시험 DB(kedp_rust_check)에 superuser로 넣는다.
-- kedp_rust는 indicator, collection_run에 쓰지 못하므로 여기서 미리 넣는다.
-- 테스트끼리 서로 영향을 주지 않도록 테스트마다 지표와 run_id를 따로 쓴다.

BEGIN;

-- 구분은 Rust가 읽지 않는다. 아래 지표마다 적지 않도록 시험 DB에서만 기본값을 둔다.
ALTER TABLE indicator ALTER COLUMN category_code SET DEFAULT 'growth';

INSERT INTO indicator (id, name, source_code, org_id, stat_code, item_code, classes, value_field, cycle) VALUES
    ('ecos-base-rate', '한국은행 기준금리', 'ecos', NULL, '722Y001', '0101000', '{}', NULL, 'M'),
    ('ecos-empty', '빈 값 시험', 'ecos', NULL, '722Y001', '0101000', '{}', NULL, 'M'),
    ('ecos-invalid', '잘못된 값 시험', 'ecos', NULL, '722Y001', '0101000', '{}', NULL, 'M'),
    ('kosis-employment-rate', '고용률', 'kosis', '101', 'DT_1DA7001S', 'T90', '{0}', NULL, 'M'),
    ('kosis-births', '출생아 수', 'kosis', '101', 'INH_1B8000F_01', 'T1', '{11}', NULL, 'A'),
    ('data-go-kr-kodex-200', 'KODEX 200', 'data-go-kr', NULL, '069500', NULL, '{}', 'clpr', 'D');

-- 응답 단위(source_unit, Issue #76) 시험용. ecos-unit은 관리자 단위가 있고, kosis-births-unit은 응답 단위가 이미 있다.
INSERT INTO indicator (id, name, source_code, org_id, stat_code, item_code, classes, value_field, cycle, unit, source_unit) VALUES
    ('ecos-unit', '단위 시험(ECOS)', 'ecos', NULL, '722Y001', '0101000', '{}', NULL, 'M', '관리자 단위', NULL),
    ('kosis-unit', '단위 시험(KOSIS)', 'kosis', '101', 'DT_1DA7001S', 'T90', '{0}', NULL, 'M', NULL, NULL),
    ('kosis-births-unit', '단위 시험(단위 없는 응답)', 'kosis', '101', 'INH_1B8000F_01', 'T1', '{11}', NULL, 'A', NULL, '명'),
    ('data-go-kr-unit', '단위 시험(공공데이터포털)', 'data-go-kr', NULL, '069500', NULL, '{}', 'clpr', 'D', NULL, NULL);

-- run_id를 테스트에서 바로 쓰려고 id를 정해서 넣는다.
INSERT INTO collection_run (id, source_code, indicator_id, status, trigger) OVERRIDING SYSTEM VALUE VALUES
    (1, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (2, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (3, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (4, 'kosis', 'kosis-employment-rate', 'running', 'manual'),
    (5, 'kosis', 'kosis-births', 'running', 'manual'),
    (6, 'data-go-kr', 'data-go-kr-kodex-200', 'running', 'manual'),
    (7, 'ecos', 'ecos-empty', 'running', 'manual'),
    (8, 'ecos', 'ecos-invalid', 'running', 'manual'),
    (9, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (10, 'kosis', 'kosis-employment-rate', 'running', 'manual'),
    (11, 'data-go-kr', 'data-go-kr-kodex-200', 'running', 'manual'),
    (12, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (13, 'ecos', 'ecos-base-rate', 'running', 'manual'),
    (14, 'ecos', 'ecos-unit', 'running', 'manual'),
    (15, 'ecos', 'ecos-unit', 'running', 'manual'),
    (16, 'ecos', 'ecos-unit', 'running', 'manual'),
    (17, 'ecos', 'ecos-unit', 'running', 'manual'),
    (18, 'kosis', 'kosis-unit', 'running', 'manual'),
    (19, 'kosis', 'kosis-births-unit', 'running', 'manual'),
    (20, 'data-go-kr', 'data-go-kr-unit', 'running', 'manual'),
    -- 부동산원 지표는 0009 migration이 넣은 것을 그대로 쓴다
    (21, 'reb', 'reb-sale-seodaemun-w', 'running', 'manual'),
    (22, 'reb', 'reb-sale-seodaemun-w', 'running', 'manual'),
    (23, 'reb', 'reb-jeonse-kr-m', 'running', 'manual');

COMMIT;
