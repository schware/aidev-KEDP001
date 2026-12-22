-- 0010_cpi_2025.up.sql을 되돌린다. 물가 지표 4개의 코드를 옛 표로 돌리고 refetch 칸을 없앤다.
-- 옛 표(DT_1J22042)는 KOSIS에서 삭제되어, 되돌리면 이 지표 4개는 수집되지 않는다(오류 21).
-- 이미 새 표의 값으로 바뀐 관측값과 이력은 그대로 둔다. #113이 들어간 Go는 refetch 칸이 필요하므로, 되돌리기 전에 Go를 이전 image로 바꾼다.

BEGIN;

UPDATE indicator
SET stat_code = 'DT_1J22042', item_code = 'T03', updated_at = now()
WHERE id IN ('kosis-cpi-yoy', 'kosis-living-cpi-yoy', 'kosis-fresh-food-cpi-yoy', 'kosis-core-cpi-yoy')
  AND stat_code = 'DT_1M25042' AND item_code = 'A';

ALTER TABLE indicator DROP COLUMN refetch;

COMMIT;
