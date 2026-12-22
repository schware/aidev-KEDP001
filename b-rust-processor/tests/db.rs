//! 시험 DB(kedp_rust_check) 테스트. kedp_rust 계정으로 접속해 실제로 쓴다.
//! scripts/db-test.sh가 시험 DB를 만들고(migration + tests/fixtures.sql) 이 테스트를 돌린 뒤 지운다.
//! 기본 `cargo test`에서는 돌지 않는다(#[ignore]).

use std::path::Path;

use deadpool_postgres::Pool;
use kedp_processor::config::Config;
use kedp_processor::db;
use kedp_processor::pb::processor_service_server::ProcessorService;
use kedp_processor::pb::{CheckRequest, ProcessPageRequest, ProcessPageResponse, ProcessStatus};
use kedp_processor::service::Processor;
use tonic::{Code, Request};

const TEST_DB: &str = "kedp_rust_check";

async fn setup() -> (Processor, Pool) {
    let env = Path::new(env!("CARGO_MANIFEST_DIR")).join("../.env");
    let cfg = Config::load(&env).expect("config");
    // kedp DB에 쓰지 않도록 시험 DB에서만 돌린다.
    assert_eq!(
        cfg.db.name, TEST_DB,
        "DB 테스트는 시험 DB에서만 돌린다(scripts/db-test.sh)"
    );
    let pool = db::connect(&cfg.db).expect("pool");
    (Processor::new(pool.clone()), pool)
}

fn sample(path: &str) -> Vec<u8> {
    let full = format!("{}/../samples/{path}", env!("CARGO_MANIFEST_DIR"));
    std::fs::read(&full).unwrap_or_else(|e| panic!("{full}: {e}"))
}

/// ECOS 기준금리 샘플(33행)의 202401 값(3.5)을 바꾼 본문
fn ecos_with_first_value(value: &str) -> Vec<u8> {
    let body = String::from_utf8(sample("ecos/722Y001-0101000-M-202401-202609.json")).unwrap();
    let from = r#""TIME":"202401","DATA_VALUE":"3.5""#;
    assert!(body.contains(from));
    body.replacen(from, &format!(r#""TIME":"202401","DATA_VALUE":{value}"#), 1)
        .into_bytes()
}

fn request(run_id: i64, indicator_id: &str, http_status: i32, body: Vec<u8>) -> ProcessPageRequest {
    ProcessPageRequest {
        run_id,
        indicator_id: indicator_id.into(),
        page: 1,
        // 2026-10-27 03:00:00 UTC
        received_at: Some(prost_types::Timestamp {
            seconds: 1_793_070_000,
            nanos: 0,
        }),
        http_status,
        request_masked: "https://example.test/api/***/".into(),
        body,
    }
}

async fn process(p: &Processor, req: ProcessPageRequest) -> ProcessPageResponse {
    p.process_page(Request::new(req))
        .await
        .expect("process_page")
        .into_inner()
}

/// (결과, 새로 넣은 행, 덮어쓴 행, 같은 행, 빈 값)
fn counts(r: &ProcessPageResponse) -> (ProcessStatus, i32, i32, i32, i32) {
    (
        r.status(),
        r.inserted_count,
        r.updated_count,
        r.unchanged_count,
        r.skipped_empty_count,
    )
}

/// run_id로 쓴 원본 응답. JSON이면(body) true, 아니면(body_text) false
async fn raw_responses(pool: &Pool, run_id: i64) -> Vec<bool> {
    let client = pool.get().await.unwrap();
    client
        .query(
            "SELECT body IS NOT NULL FROM raw_response WHERE run_id = $1 ORDER BY id",
            &[&run_id],
        )
        .await
        .unwrap()
        .iter()
        .map(|row| row.get(0))
        .collect()
}

async fn observation_count(pool: &Pool, indicator_id: &str) -> i64 {
    let client = pool.get().await.unwrap();
    client
        .query_one(
            "SELECT count(*) FROM observation WHERE indicator_id = $1",
            &[&indicator_id],
        )
        .await
        .unwrap()
        .get(0)
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn check_ok() {
    let (p, _) = setup().await;
    p.check(Request::new(CheckRequest {})).await.expect("check");
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn ecos_insert_unchanged_updated() {
    let (p, pool) = setup().await;

    // run 1: 처음이라 33행을 모두 새로 넣는다.
    let r = process(
        &p,
        request(1, "ecos-base-rate", 200, ecos_with_first_value(r#""3.5""#)),
    )
    .await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 33, 0, 0, 0));
    assert_eq!((r.error_code.as_str(), r.error_message.as_str()), ("", ""));

    // run 2: 202401을 3.50으로 받았다. 숫자로는 같으므로 33행 모두 같은 값이다(이력 없음).
    let r = process(
        &p,
        request(2, "ecos-base-rate", 200, ecos_with_first_value(r#""3.50""#)),
    )
    .await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 0, 0, 33, 0));

    // run 3: 202401이 3.25로 바뀌었다. 1행만 덮어쓰고, 이력은 트리거가 남긴다(tests/check_history.sql에서 확인).
    let r = process(
        &p,
        request(3, "ecos-base-rate", 200, ecos_with_first_value(r#""3.25""#)),
    )
    .await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 0, 1, 32, 0));

    let client = pool.get().await.unwrap();
    let row = client
        .query_one(
            "SELECT value::text, value_raw, period_raw, run_id, collected_at = to_timestamp(1793070000)
             FROM observation WHERE indicator_id = 'ecos-base-rate' AND cycle = 'M' AND period_start = '2024-01-01'",
            &[],
        )
        .await
        .unwrap();
    let got: (String, String, String, i64, bool) =
        (row.get(0), row.get(1), row.get(2), row.get(3), row.get(4));
    assert_eq!(
        got,
        ("3.25".into(), "3.25".into(), "202401".into(), 3, true)
    );
    assert_eq!(observation_count(&pool, "ecos-base-rate").await, 33);

    // 원본 응답은 실행마다 1행, JSON이라 body에 들어간다.
    for run in 1..=3 {
        assert_eq!(raw_responses(&pool, run).await, vec![true], "run {run}");
    }
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn kosis_and_data_go_kr() {
    let (p, pool) = setup().await;
    let client = pool.get().await.unwrap();

    // KOSIS 월: LST_CHN_DE가 source_changed_at에 들어간다.
    let body = sample("kosis/DT_1DA7001S-T90-0-M-202401-202609.json");
    let r = process(&p, request(4, "kosis-employment-rate", 200, body)).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 33, 0, 0, 0));
    let changed: Option<chrono::NaiveDate> = client
        .query_one(
            "SELECT source_changed_at FROM observation
             WHERE indicator_id = 'kosis-employment-rate' AND cycle = 'M' AND period_start = '2024-01-01'",
            &[],
        )
        .await
        .unwrap()
        .get(0);
    assert_eq!(changed, chrono::NaiveDate::from_ymd_opt(2024, 2, 1));

    // KOSIS 연: 주기 A, 기간 시작일은 1월 1일
    let body = sample("kosis/INH_1B8000F_01-T1-11-Y-2015-2025.json");
    let r = process(&p, request(5, "kosis-births", 200, body)).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 11, 0, 0, 0));
    let value: String = client
        .query_one(
            "SELECT value::text FROM observation
             WHERE indicator_id = 'kosis-births' AND cycle = 'A' AND period_start = '2015-01-01'",
            &[],
        )
        .await
        .unwrap()
        .get(0);
    assert_eq!(value, "438420");

    // 공공데이터포털 일: 값은 clpr
    let body = sample("data-go-kr/069500-D-20260901-20261022.json");
    let r = process(&p, request(6, "data-go-kr-kodex-200", 200, body)).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 34, 0, 0, 0));
    let value: String = client
        .query_one(
            "SELECT value::text FROM observation
             WHERE indicator_id = 'data-go-kr-kodex-200' AND cycle = 'D' AND period_start = '2026-10-22'",
            &[],
        )
        .await
        .unwrap()
        .get(0);
    assert_eq!(value, "86525");
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn skips_empty_values() {
    let (p, pool) = setup().await;
    // 202401은 null, 202402는 빈 문자열이다.
    let body = String::from_utf8(ecos_with_first_value("null")).unwrap();
    let body = body.replacen(
        r#""TIME":"202402","DATA_VALUE":"3.5""#,
        r#""TIME":"202402","DATA_VALUE":"""#,
        1,
    );
    let r = process(&p, request(7, "ecos-empty", 200, body.into_bytes())).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 31, 0, 0, 2));
    assert_eq!(observation_count(&pool, "ecos-empty").await, 31);
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn invalid_value_writes_no_observation() {
    let (p, pool) = setup().await;
    let r = process(
        &p,
        request(8, "ecos-invalid", 200, ecos_with_first_value(r#""-""#)),
    )
    .await;
    assert_eq!(counts(&r), (ProcessStatus::Error, 0, 0, 0, 0));
    assert_eq!(r.error_code, "INVALID_RESPONSE");
    assert!(
        r.error_message.starts_with("page 1: row 1: "),
        "{}",
        r.error_message
    );
    // 원본 응답만 남고 관측값은 하나도 쓰지 않는다.
    assert_eq!(observation_count(&pool, "ecos-invalid").await, 0);
    assert_eq!(raw_responses(&pool, 8).await, vec![true]);
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn no_data_and_errors_keep_raw_response() {
    let (p, pool) = setup().await;
    let html = b"<html><body>502 Bad Gateway</body></html>".to_vec();
    let cases = [
        (
            9,
            "ecos-base-rate",
            200,
            sample("ecos/error-INFO-200.json"),
            ProcessStatus::NoData,
            "INFO-200",
            true,
        ),
        (
            10,
            "kosis-employment-rate",
            200,
            sample("kosis/error-11.json"),
            ProcessStatus::Error,
            "11",
            true,
        ),
        (
            11,
            "data-go-kr-kodex-200",
            403,
            sample("data-go-kr/error-30.json"),
            ProcessStatus::Error,
            "30",
            true,
        ),
        // JSON이 아닌 응답은 body_text에 들어간다.
        (
            12,
            "ecos-base-rate",
            502,
            html,
            ProcessStatus::Error,
            "HTTP_502",
            false,
        ),
    ];
    for (run, indicator, http_status, body, status, code, json) in cases {
        let r = process(&p, request(run, indicator, http_status, body)).await;
        assert_eq!(counts(&r), (status, 0, 0, 0, 0), "run {run}");
        assert_eq!(r.error_code, code, "run {run}");
        assert_eq!(raw_responses(&pool, run).await, vec![json], "run {run}");
    }
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn grpc_errors_write_nothing() {
    let (p, pool) = setup().await;
    let ok = || {
        request(
            13,
            "ecos-base-rate",
            200,
            sample("ecos/error-INFO-200.json"),
        )
    };
    let cases = [
        (
            ProcessPageRequest {
                request_masked: "https://example.test/api/KEY/".into(),
                ..ok()
            },
            Code::InvalidArgument,
        ),
        (
            ProcessPageRequest { page: 0, ..ok() },
            Code::InvalidArgument,
        ),
        (
            ProcessPageRequest {
                received_at: None,
                ..ok()
            },
            Code::InvalidArgument,
        ),
        (
            ProcessPageRequest {
                indicator_id: "no-such-indicator".into(),
                ..ok()
            },
            Code::NotFound,
        ),
        (
            ProcessPageRequest {
                run_id: 999,
                ..ok()
            },
            Code::NotFound,
        ),
    ];
    for (req, code) in cases {
        let status = p
            .process_page(Request::new(req))
            .await
            .expect_err("grpc error");
        assert_eq!(status.code(), code, "{}", status.message());
    }
    assert_eq!(raw_responses(&pool, 13).await, Vec::<bool>::new());
    assert_eq!(raw_responses(&pool, 999).await, Vec::<bool>::new());
}

/// (관리자 단위 unit, 응답 단위 source_unit)
async fn units(pool: &Pool, indicator_id: &str) -> (Option<String>, Option<String>) {
    let client = pool.get().await.unwrap();
    let row = client
        .query_one(
            "SELECT unit, source_unit FROM indicator WHERE id = $1",
            &[&indicator_id],
        )
        .await
        .unwrap();
    (row.get(0), row.get(1))
}

fn some(s: &str) -> Option<String> {
    Some(s.to_string())
}

#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn source_unit() {
    let (p, pool) = setup().await;
    let ecos = sample("ecos/722Y001-0101000-M-202401-202609.json");

    // ECOS: 비어 있던 source_unit을 응답 단위(UNIT_NAME)로 채운다. 관리자 단위는 그대로다.
    let r = process(&p, request(14, "ecos-unit", 200, ecos.clone())).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 33, 0, 0, 0));
    assert_eq!(
        units(&pool, "ecos-unit").await,
        (some("관리자 단위"), some("연%"))
    );

    // 같은 단위면 그대로다.
    let r = process(&p, request(15, "ecos-unit", 200, ecos.clone())).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 0, 0, 33, 0));
    assert_eq!(
        units(&pool, "ecos-unit").await,
        (some("관리자 단위"), some("연%"))
    );

    // 단위가 바뀌면(예: 기준연도 개편) 새 단위로 바꾼다. 관측값은 같다.
    let changed = String::from_utf8(ecos.clone())
        .unwrap()
        .replace(r#""UNIT_NAME":"연%""#, r#""UNIT_NAME":"%""#);
    let r = process(&p, request(16, "ecos-unit", 200, changed.into_bytes())).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 0, 0, 33, 0));
    assert_eq!(
        units(&pool, "ecos-unit").await,
        (some("관리자 단위"), some("%"))
    );

    // 데이터 없음 응답은 단위를 건드리지 않는다.
    let r = process(
        &p,
        request(17, "ecos-unit", 200, sample("ecos/error-INFO-200.json")),
    )
    .await;
    assert_eq!(r.status(), ProcessStatus::NoData);
    assert_eq!(
        units(&pool, "ecos-unit").await,
        (some("관리자 단위"), some("%"))
    );

    // KOSIS: UNIT_NM
    let body = sample("kosis/DT_1DA7001S-T90-0-M-202401-202609.json");
    let r = process(&p, request(18, "kosis-unit", 200, body)).await;
    assert_eq!(r.status(), ProcessStatus::Success);
    assert_eq!(units(&pool, "kosis-unit").await, (None, some("%")));

    // 단위가 없는 응답(출생아 수 표: UNIT_NM이 없고 C1_NM에 단위가 있다)은 지금 값을 null로 덮지 않는다.
    let body = sample("kosis/INH_1B8000F_01-T1-11-Y-2015-2025.json");
    let r = process(&p, request(19, "kosis-births-unit", 200, body)).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 11, 0, 0, 0));
    assert_eq!(units(&pool, "kosis-births-unit").await, (None, some("명")));

    // 공공데이터포털은 단위가 없어 비어 있는 그대로다.
    let body = sample("data-go-kr/069500-D-20260901-20261022.json");
    let r = process(&p, request(20, "data-go-kr-unit", 200, body)).await;
    assert_eq!(r.status(), ProcessStatus::Success);
    assert_eq!(units(&pool, "data-go-kr-unit").await, (None, None));
}

/// 부동산원 응답. 실제 샘플을 받기 전이라 Issue #104에 적힌 칸으로 만든 가짜 응답이다.
fn reb_body(stat: &str, cls: &str, itm: &str, rows: &[(&str, &str, &str)]) -> Vec<u8> {
    let rows: Vec<String> = rows
        .iter()
        .map(|(period, desc, value)| {
            format!(
                r#"{{"STATBL_ID":"{stat}","CLS_ID":{cls},"ITM_ID":{itm},"WRTTIME_IDTFR_ID":"{period}","WRTTIME_DESC":"{desc}","DTA_VAL":{value},"UI_NM":"지수"}}"#
            )
        })
        .collect();
    format!(
        r#"{{"SttsApiTblData":[{{"head":[{{"list_total_count":{}}},{{"RESULT":{{"CODE":"INFO-000","MESSAGE":"정상"}}}}]}},{{"row":[{}]}}]}}"#,
        rows.len(),
        rows.join(",")
    )
    .into_bytes()
}

// 지수의 기준 시점이 바뀌어 과거 값이 모두 달라진 경우(KEDP001-D027).
#[tokio::test]
#[ignore = "시험 DB가 필요하다(scripts/db-test.sh)"]
async fn reb_rebased_index() {
    let (p, pool) = setup().await;
    let id = "reb-sale-seodaemun-w";
    let week = |rows: &[(&str, &str, &str)]| reb_body("T244183132827305", "50057", "10001", rows);

    // run 21: 연말·연초를 지나는 네 주. 값이 null인 주는 건너뛴다.
    let old = [
        ("202452", "2024-12-23", "104.10"),
        ("202501", "2024-12-30", "104.25"),
        ("202502", "2025-01-06", "null"),
        ("202503", "2025-01-13", "104.40"),
    ];
    let r = process(&p, request(21, id, 200, week(&old))).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 3, 0, 0, 1));

    // run 22: 새 기준으로 전체를 다시 받았다. 과거 값이 모두 바뀌고 옛 기준 값은 남지 않는다.
    let new = [
        ("202452", "2024-12-23", "99.71"),
        ("202501", "2024-12-30", "99.86"),
        ("202502", "2025-01-06", "null"),
        ("202503", "2025-01-13", "100.00"),
        ("202504", "2025-01-20", "100.12"),
    ];
    let r = process(&p, request(22, id, 200, week(&new))).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 1, 3, 0, 1));

    let client = pool.get().await.unwrap();
    let rows: Vec<(String, String, String)> = client
        .query(
            "SELECT period_start::text, value_raw, cycle FROM observation WHERE indicator_id = $1 ORDER BY period_start",
            &[&id],
        )
        .await
        .unwrap()
        .iter()
        .map(|row| (row.get(0), row.get(1), row.get(2)))
        .collect();
    let want = [
        ("2024-12-23", "99.71"),
        ("2024-12-30", "99.86"),
        ("2025-01-13", "100.00"),
        ("2025-01-20", "100.12"),
    ]
    .map(|(d, v)| (d.to_string(), v.to_string(), "W".to_string()));
    assert_eq!(rows, want);

    // 월간. 응답 단위 "지수"는 저장하지 않는다.
    let body = reb_body(
        "A_2024_00019",
        "500001",
        "100001",
        &[("202611", "2026년 11월", "100.5")],
    );
    let r = process(&p, request(23, "reb-jeonse-kr-m", 200, body)).await;
    assert_eq!(counts(&r), (ProcessStatus::Success, 1, 0, 0, 0));
    let units: i64 = client
        .query_one(
            "SELECT count(*) FROM indicator WHERE source_code = 'reb' AND source_unit IS NOT NULL",
            &[],
        )
        .await
        .unwrap()
        .get(0);
    assert_eq!(units, 0);
}
