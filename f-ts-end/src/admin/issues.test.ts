import { describe, expect, it } from 'vitest'
import type { AdminIssue } from './api.ts'
import { codeText, issueReason } from './issues.ts'

const issue: AdminIssue = {
  id: 'a',
  name: '금리',
  source: 'ecos',
  source_name: 'ECOS',
  failed: true,
  no_value: false,
  error_code: 'INFO-100',
  since: '2026-10-25T06:00:03+09:00',
}

describe('codeText', () => {
  it('같은 코드도 제공처마다 뜻이 다르다', () => {
    expect(codeText('kosis', '30')).toBe('데이터가 없음 (30)')
    expect(codeText('data-go-kr', '30')).toBe('등록되지 않은 서비스키 (30)')
  })

  it('Go·Rust 코드와 HTTP 상태', () => {
    expect(codeText('reb', 'NO_API_KEY')).toBe('서버에 API 키가 없음 (NO_API_KEY)')
    expect(codeText('ecos', 'HTTP_502')).toBe('제공처가 HTTP 502로 답함 (HTTP_502)')
  })

  it('모르는 코드는 코드만 보인다', () => {
    expect(codeText('ecos', 'ERROR-999')).toBe('코드 ERROR-999')
  })
})

describe('issueReason', () => {
  it('오류, 값 없음, 둘 다', () => {
    expect(issueReason(issue)).toBe('수집 오류: 인증키가 유효하지 않음 (INFO-100)')
    expect(issueReason({ ...issue, failed: false, no_value: true, error_code: null })).toBe('관측값 없음')
    expect(issueReason({ ...issue, no_value: true, error_code: 'FETCH_FAILED' })).toBe(
      '수집 오류, 관측값 없음: 제공처에서 응답을 받지 못함(시간 초과, 연결 실패) (FETCH_FAILED)',
    )
  })
})
