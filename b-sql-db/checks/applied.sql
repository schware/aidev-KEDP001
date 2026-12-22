-- 어느 migration까지 적용했는지 본다. 읽기만 하고 아무것도 바꾸지 않는다.
-- 적용 기록 테이블이 없으므로, migration마다 그것이 만든 것(테이블, 지표, 권한)이 있는지로 판단한다.
-- 새 migration을 만들면 여기에 한 줄을 더한다(b-sql-db/README.md).
--
-- applied가 f인 줄이 빠진 migration이다. 번호 순서대로 적용한다.

SELECT m.migration, m.applied
FROM (VALUES
    ('0001_schema', to_regclass('public.indicator') IS NOT NULL),
    ('0002_roles', EXISTS (SELECT FROM pg_roles WHERE rolname = 'kedp_go')
               AND EXISTS (SELECT FROM pg_roles WHERE rolname = 'kedp_rust')),
    ('0003_visits', to_regclass('public.visit_daily') IS NOT NULL),
    ('0004_category', to_regclass('public.category') IS NOT NULL),
    ('0005_indicators_d024', EXISTS (SELECT FROM indicator WHERE id = 'ecos-gdp-nominal')),
    ('0006_indicators_d024_org', EXISTS (SELECT FROM indicator WHERE id = 'kosis-wage-nominal')),
    ('0007_indicator_facility_investment', EXISTS (SELECT FROM indicator WHERE id = 'kosis-facility-investment-sa')),
    ('0008_rust_source_unit', has_column_privilege('kedp_rust', 'indicator', 'source_unit', 'UPDATE')),
    ('0009_reb', EXISTS (SELECT FROM source WHERE code = 'reb')),
    ('0010_cpi_2025', EXISTS (SELECT FROM information_schema.columns
                              WHERE table_schema = 'public' AND table_name = 'indicator' AND column_name = 'refetch'))
) AS m (migration, applied)
ORDER BY m.migration;
