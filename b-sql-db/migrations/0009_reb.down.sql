-- 0009_reb.up.sql을 되돌린다. 부동산원 지표, 제공처, 주간 주기를 없앤다.
-- 관리자 화면에서 더한 부동산원 지표도 함께 지운다(제공처가 없어지므로 남길 수 없다).
-- 0005~0007 down과 다르게 부동산원의 수집 기록과 원본 응답도 지운다(collection_run.source_code가 제공처를 가리킨다).
-- 다른 제공처 지표가 주기 W를 쓰고 있으면 멈추고 아무것도 바꾸지 않는다.

BEGIN;

DELETE FROM observation_history WHERE indicator_id IN (SELECT id FROM indicator WHERE source_code = 'reb');
DELETE FROM observation WHERE indicator_id IN (SELECT id FROM indicator WHERE source_code = 'reb');
DELETE FROM raw_response WHERE run_id IN (SELECT id FROM collection_run WHERE source_code = 'reb');
DELETE FROM collection_run WHERE source_code = 'reb';
DELETE FROM indicator WHERE source_code = 'reb';
DELETE FROM source WHERE code = 'reb';

ALTER TABLE indicator DROP CONSTRAINT indicator_reb_check;
ALTER TABLE indicator DROP CONSTRAINT indicator_cycle_check;
ALTER TABLE indicator ADD CONSTRAINT indicator_cycle_check CHECK (cycle IN ('D', 'M', 'Q', 'A'));
ALTER TABLE observation DROP CONSTRAINT observation_cycle_check;
ALTER TABLE observation ADD CONSTRAINT observation_cycle_check CHECK (cycle IN ('D', 'M', 'Q', 'A'));
ALTER TABLE observation DROP CONSTRAINT observation_period_start_check;
ALTER TABLE observation ADD CONSTRAINT observation_period_start_check CHECK (
    CASE cycle
        WHEN 'M' THEN period_start::timestamp = date_trunc('month', period_start::timestamp)
        WHEN 'Q' THEN period_start::timestamp = date_trunc('quarter', period_start::timestamp)
        WHEN 'A' THEN period_start::timestamp = date_trunc('year', period_start::timestamp)
        ELSE true
    END
);

COMMIT;
