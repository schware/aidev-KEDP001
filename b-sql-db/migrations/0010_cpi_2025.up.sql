-- 물가 지표 4개를 2025년 기준 새 통계표로 바꾸고, 차트 기간 전체를 한 번 다시 받게 한다(Issue #113).
-- KOSIS가 2026-12-18에 DT_1J22042를 삭제하고 DT_1M25042를 만들었다. 전년동월비 항목 코드는 T03에서 A로 바뀌었고 분류 코드는 같다.
-- 0009_reb.up.sql 뒤, #113이 들어간 Go image로 바꾸기 전에 적용한다. 새 Go는 refetch 칸이 없으면 수집을 시작하지 못한다.
-- 관측값과 이력은 지우지 않는다. 달라진 값은 다시 받을 때 덮어쓰고 이전 값은 observation_history에 남는다.

BEGIN;

-- 참이면 다음 수집에서 마지막 관측값부터가 아니라 차트 기간 전체를 받는다.
-- 수집에 성공하면 Go가 거짓으로 되돌린다. 실패하거나 자료가 없으면 그대로 두어 다음 수집에서 다시 한다.
-- kedp_go는 0002에서 indicator 테이블 전체의 UPDATE 권한을 받아 권한을 더 주지 않는다.
ALTER TABLE indicator ADD COLUMN refetch boolean NOT NULL DEFAULT false;

UPDATE indicator
SET stat_code = 'DT_1M25042', item_code = 'A', refetch = true, updated_at = now()
WHERE id IN ('kosis-cpi-yoy', 'kosis-living-cpi-yoy', 'kosis-fresh-food-cpi-yoy', 'kosis-core-cpi-yoy')
  AND org_id = '101' AND stat_code = 'DT_1J22042' AND item_code = 'T03';

-- 지표가 있는데 예상한 옛 코드가 아니어서 바뀌지 않았으면 멈춘다.
DO $$
DECLARE
    bad text;
BEGIN
    SELECT string_agg(id, ', ' ORDER BY id) INTO bad
    FROM indicator
    WHERE id IN ('kosis-cpi-yoy', 'kosis-living-cpi-yoy', 'kosis-fresh-food-cpi-yoy', 'kosis-core-cpi-yoy')
      AND (stat_code, item_code) IS DISTINCT FROM ('DT_1M25042', 'A');
    IF bad IS NOT NULL THEN
        RAISE EXCEPTION '0010: unexpected stat_code or item_code: %', bad;
    END IF;
END;
$$;

COMMIT;
