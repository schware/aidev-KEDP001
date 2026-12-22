-- 한국부동산원(R-ONE) 제공처, 주간 주기 W, 매매·전세 가격지수 16개를 넣는다(KEDP001-D027, Issue #104).
-- 근거: specification/10.indicators/README.md "한국부동산원"
-- 0008_rust_source_unit.up.sql 뒤에 적용한다.
-- Go, Rust image를 #104가 들어간 것으로 바꾸기 전에 적용한다. 이전 image는 reb 지표를 수집하지 못한다.
--
-- 0005~0007과 같은 방식이다: 한 transaction이고, 같은 id가 이미 있으면 멈춘다.
-- 노출: 주간 8개는 켜고 월간 8개는 끈다(끈 지표도 수집한다). 순서: 지금 지표 뒤.

BEGIN;

INSERT INTO source (code, name) VALUES ('reb', '한국부동산원');

-- 주간 W. 기간 시작일은 그 주의 월요일이다(date_trunc('week')는 월요일이다).
ALTER TABLE indicator DROP CONSTRAINT indicator_cycle_check;
ALTER TABLE indicator ADD CONSTRAINT indicator_cycle_check CHECK (cycle IN ('D', 'W', 'M', 'Q', 'A'));
ALTER TABLE observation DROP CONSTRAINT observation_cycle_check;
ALTER TABLE observation ADD CONSTRAINT observation_cycle_check CHECK (cycle IN ('D', 'W', 'M', 'Q', 'A'));
ALTER TABLE observation DROP CONSTRAINT observation_period_start_check;
ALTER TABLE observation ADD CONSTRAINT observation_period_start_check CHECK (
    CASE cycle
        WHEN 'W' THEN period_start::timestamp = date_trunc('week', period_start::timestamp)
        WHEN 'M' THEN period_start::timestamp = date_trunc('month', period_start::timestamp)
        WHEN 'Q' THEN period_start::timestamp = date_trunc('quarter', period_start::timestamp)
        WHEN 'A' THEN period_start::timestamp = date_trunc('year', period_start::timestamp)
        ELSE true
    END
);

-- 부동산원 지표는 STATBL_ID(stat_code), ITM_ID(item_code), CLS_ID(classes 하나)가 모두 있어야 한다.
ALTER TABLE indicator ADD CONSTRAINT indicator_reb_check
    CHECK (source_code <> 'reb' OR (item_code IS NOT NULL AND cardinality(classes) = 1));

-- n은 화면 순서다: 주간 → 월간, 지역(전국, 서울, 서대문구, 강남구), 매매 → 전세
CREATE TEMP TABLE reb_indicator (
    n integer PRIMARY KEY,
    id text NOT NULL,
    pair_id text NOT NULL,
    name text NOT NULL,
    stat_code text NOT NULL,
    item_code text NOT NULL,
    cls_id text NOT NULL,
    cycle text NOT NULL
) ON COMMIT DROP;

INSERT INTO reb_indicator (n, id, pair_id, name, stat_code, item_code, cls_id, cycle) VALUES
    (1, 'reb-sale-kr-w', 'reb-sale-kr-m', '전국 매매가격지수(주간)', 'T244183132827305', '10001', '50001', 'W'),
    (2, 'reb-jeonse-kr-w', 'reb-jeonse-kr-m', '전국 전세가격지수(주간)', 'T247713133046872', '10001', '50001', 'W'),
    (3, 'reb-sale-seoul-w', 'reb-sale-seoul-m', '서울 매매가격지수(주간)', 'T244183132827305', '10001', '50008', 'W'),
    (4, 'reb-jeonse-seoul-w', 'reb-jeonse-seoul-m', '서울 전세가격지수(주간)', 'T247713133046872', '10001', '50008', 'W'),
    (5, 'reb-sale-seodaemun-w', 'reb-sale-seodaemun-m', '서대문구 매매가격지수(주간)', 'T244183132827305', '10001', '50057', 'W'),
    (6, 'reb-jeonse-seodaemun-w', 'reb-jeonse-seodaemun-m', '서대문구 전세가격지수(주간)', 'T247713133046872', '10001', '50057', 'W'),
    (7, 'reb-sale-gangnam-w', 'reb-sale-gangnam-m', '강남구 매매가격지수(주간)', 'T244183132827305', '10001', '50068', 'W'),
    (8, 'reb-jeonse-gangnam-w', 'reb-jeonse-gangnam-m', '강남구 전세가격지수(주간)', 'T247713133046872', '10001', '50068', 'W'),
    (9, 'reb-sale-kr-m', 'reb-sale-kr-w', '전국 매매가격지수(월간)', 'A_2024_00016', '100001', '500001', 'M'),
    (10, 'reb-jeonse-kr-m', 'reb-jeonse-kr-w', '전국 전세가격지수(월간)', 'A_2024_00019', '100001', '500001', 'M'),
    (11, 'reb-sale-seoul-m', 'reb-sale-seoul-w', '서울 매매가격지수(월간)', 'A_2024_00016', '100001', '500008', 'M'),
    (12, 'reb-jeonse-seoul-m', 'reb-jeonse-seoul-w', '서울 전세가격지수(월간)', 'A_2024_00019', '100001', '500008', 'M'),
    (13, 'reb-sale-seodaemun-m', 'reb-sale-seodaemun-w', '서대문구 매매가격지수(월간)', 'A_2024_00016', '100001', '530025', 'M'),
    (14, 'reb-jeonse-seodaemun-m', 'reb-jeonse-seodaemun-w', '서대문구 전세가격지수(월간)', 'A_2024_00019', '100001', '530025', 'M'),
    (15, 'reb-sale-gangnam-m', 'reb-sale-gangnam-w', '강남구 매매가격지수(월간)', 'A_2024_00016', '100001', '530038', 'M'),
    (16, 'reb-jeonse-gangnam-m', 'reb-jeonse-gangnam-w', '강남구 전세가격지수(월간)', 'A_2024_00019', '100001', '530038', 'M');

INSERT INTO indicator (id, name, category_code, source_code, stat_code, item_code, classes, cycle)
SELECT id, name, 'housing', 'reb', stat_code, item_code, ARRAY[cls_id], cycle
FROM reb_indicator;

INSERT INTO indicator_display (indicator_id, is_visible, sort_order, chart_period, number_format, notice)
SELECT id, cycle = 'W',
       (SELECT coalesce(max(sort_order), 0) FROM indicator_display) + n,
       CASE cycle WHEN 'W' THEN interval '5 years' ELSE interval '20 years' END,
       '{"decimals": 2}',
       '기준 시점을 100으로 둔 지수입니다. 가격이 아니며, 지역끼리 어디가 더 비싼지 비교하는 값이 아닙니다.'
FROM reb_indicator;

-- 주간과 월간을 서로 연결한다. 화면이 이것으로 짝을 찾는다.
INSERT INTO indicator_relation (indicator_id, related_indicator_id, sort_order)
SELECT id, pair_id, 1 FROM reb_indicator;

COMMIT;
