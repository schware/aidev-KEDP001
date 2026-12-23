// 수집 이슈(40.api 5.12)의 이유를 글로 바꾼다. DB에는 오류 메시지가 없고 코드만 있다.
import type { AdminIssue } from './api.ts'

/** Go와 Rust가 정한 코드(b-go-end/internal/collect, b-proto/README.md). */
const commonCodes: Record<string, string> = {
  INVALID_INDICATOR: '지표 설정으로 수집할 기간을 정할 수 없음',
  NO_API_KEY: '서버에 API 키가 없음',
  FETCH_FAILED: '제공처에서 응답을 받지 못함(시간 초과, 연결 실패)',
  RESPONSE_HAS_KEY: '응답에 API 키가 들어 있어 처리하지 않음',
  PROCESSOR_FAILED: 'Rust 처리 서버가 결과를 주지 못함',
  INVALID_RESPONSE: '응답을 읽을 수 없음(모양, 기간, 값이 예상과 다름)',
}

/** 제공처 코드. samples/와 명세에서 확인한 것만 적는다. 같은 코드도 제공처마다 뜻이 다르다(예: 30). */
const sourceCodes: Record<AdminIssue['source'], Record<string, string>> = {
  ecos: { 'INFO-100': '인증키가 유효하지 않음', 'INFO-200': '해당하는 데이터가 없음' },
  kosis: { '11': '인증키가 유효하지 않음', '30': '데이터가 없음' },
  'data-go-kr': { '30': '등록되지 않은 서비스키', '00': '정상 응답이지만 데이터가 없음' },
  reb: { 'ERROR-290': '인증키 오류', 'INFO-200': '데이터가 없음' },
}

/** 코드의 뜻과 코드. 모르는 코드는 코드만 보인다. */
export function codeText(source: AdminIssue['source'], code: string): string {
  const http = /^HTTP_(\d{3})$/.exec(code)
  const text = http ? `제공처가 HTTP ${http[1]}로 답함` : (sourceCodes[source]?.[code] ?? commonCodes[code])
  return text ? `${text} (${code})` : `코드 ${code}`
}

/** 이유 한 줄. 예: "수집 오류, 관측값 없음: 인증키가 유효하지 않음 (INFO-100)" */
export function issueReason(i: AdminIssue): string {
  const kinds = [i.failed && '수집 오류', i.no_value && '관측값 없음'].filter(Boolean).join(', ')
  return i.error_code ? `${kinds}: ${codeText(i.source, i.error_code)}` : kinds
}
