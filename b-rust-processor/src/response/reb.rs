//! 한국부동산원 R-ONE SttsApiTblData 응답 (KEDP001-D027)
//!
//! - 정상: `{"SttsApiTblData":[{"head":[{"list_total_count":N},{"RESULT":{"CODE":"INFO-000",…}}]},{"row":[{…}]}]}`
//! - 오류·데이터 없음: `{"RESULT":{"CODE":"ERROR-290","MESSAGE":"…"}}`. `INFO-200`은 데이터 없음이다.
//!
//! 행: `WRTTIME_IDTFR_ID`(기간 원문), `WRTTIME_DESC`(주간이면 시작일 `2026-11-30`), `CLS_ID`(지역), `ITM_ID`(항목), `DTA_VAL`(숫자, null 있음), `UI_NM`(단위)
//! 오류 응답의 모양은 아직 실제 샘플로 확인하지 못했다. RESULT가 맨 위에 와도 head 안에 와도 읽는다.

use serde_json::Value;

use super::{Answer, Indicator, Row, read_rows, text};
use crate::period::{Cycle, week_start};

const OK_CODE: &str = "INFO-000";
const NO_DATA_CODE: &str = "INFO-200";

pub(super) fn read(ind: &Indicator, json: &Value) -> Result<Answer, String> {
    if let Some(answer) = json.get("RESULT").map(result).transpose()?.flatten() {
        return Ok(answer);
    }
    let parts = json
        .get("SttsApiTblData")
        .and_then(Value::as_array)
        .ok_or("response has neither SttsApiTblData nor RESULT")?;
    let head_result = parts
        .iter()
        .filter_map(|part| part.get("head")?.as_array())
        .flatten()
        .find_map(|h| h.get("RESULT"));
    if let Some(answer) = head_result.map(result).transpose()?.flatten() {
        return Ok(answer);
    }
    let rows = parts
        .iter()
        .find_map(|part| part.get("row"))
        .and_then(Value::as_array)
        .ok_or("SttsApiTblData has no row")?;
    if ind.cycle != Cycle::W {
        return read_rows(rows, |row| read_row(ind, row));
    }
    // 주간 번호는 ISO 주가 아니므로 응답의 날짜를 기간 시작일로 쓴다(Issue #110).
    // 발표가 없어 빠진 주는 행이 없을 뿐이고 오류가 아니다.
    rows.iter()
        .enumerate()
        .map(|(i, row)| {
            let start = text(row, "WRTTIME_DESC")
                .and_then(|desc| week_start(&desc.ok_or("WRTTIME_DESC is null")?));
            start
                .and_then(|start| Ok((start, read_row(ind, row)?)))
                .map_err(|m| format!("row {}: {m}", i + 1))
        })
        .collect::<Result<Vec<_>, _>>()
        .map(Answer::DatedRows)
}

/// RESULT를 읽는다. 정상 코드(INFO-000)면 None이다.
fn result(result: &Value) -> Result<Option<Answer>, String> {
    let code = required_scalar(result, "CODE")?;
    if code == OK_CODE {
        return Ok(None);
    }
    let message = text(result, "MESSAGE")?.unwrap_or_default();
    Ok(Some(if code == NO_DATA_CODE {
        Answer::NoData { code, message }
    } else {
        Answer::Error { code, message }
    }))
}

fn read_row(ind: &Indicator, row: &Value) -> Result<Row, String> {
    // 지표 정의와 같은 계열인지 확인한다. 지역은 classes의 첫째(하나뿐)다.
    let [cls_id] = ind.classes.as_slice() else {
        return Err("indicator must have one class (CLS_ID)".to_string());
    };
    expect_scalar(row, "ITM_ID", ind.item_code.as_deref().unwrap_or_default())?;
    expect_scalar(row, "CLS_ID", cls_id)?;
    // 통계표와 주기는 행에 있을 때만 확인한다.
    let cycle = match ind.cycle {
        Cycle::W => "WK",
        Cycle::M => "MM",
        other => return Err(format!("reb has no {} cycle", other.code())),
    };
    for (key, want) in [
        ("STATBL_ID", ind.stat_code.as_str()),
        ("DTACYCLE_CD", cycle),
    ] {
        if row.get(key).is_some() {
            expect_scalar(row, key, want)?;
        }
    }
    Ok(Row {
        period: required_scalar(row, "WRTTIME_IDTFR_ID")?,
        value: scalar(row, "DTA_VAL")?,
        source_changed_at: None,
        // 응답 단위(UI_NM "지수")는 저장하지 않는다. 지표 이름에 이미 있다(Issue #104).
        unit: None,
    })
}

/// 문자열이나 숫자 칸을 읽는다. 숫자는 응답에 적힌 글자 그대로다(serde_json arbitrary_precision).
/// null이면 None이다. 칸이 없거나 다른 모양이면 Err다.
fn scalar(obj: &Value, key: &str) -> Result<Option<String>, String> {
    match obj.get(key) {
        Some(Value::Number(n)) => Ok(Some(n.to_string())),
        _ => text(obj, key),
    }
}

fn required_scalar(obj: &Value, key: &str) -> Result<String, String> {
    scalar(obj, key)?.ok_or_else(|| format!("{key} is null"))
}

fn expect_scalar(obj: &Value, key: &str, want: &str) -> Result<(), String> {
    let got = required_scalar(obj, key)?;
    if got == want {
        Ok(())
    } else {
        Err(format!("{key} is {got:?}, indicator has {want:?}"))
    }
}
