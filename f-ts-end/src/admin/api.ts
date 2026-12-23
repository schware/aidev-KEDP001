// Go 관리자 API의 요청·응답 형식이다. 기준: specification/40.api/README.md 5장
// session은 서버가 준 cookie(HttpOnly)만 쓴다. 비밀번호와 session을 브라우저 저장소에 두지 않는다.
import { ApiError, type Cycle, type ErrorBody } from '../api.ts'
import { apiError, apiNetworkError } from '../events.ts'

export type SourceCode = 'ecos' | 'kosis' | 'data-go-kr' | 'reb'

/** 로그인 상태(5.3). */
export interface Session {
  account: string
  expires_at: string
}

/** 관리자 지표 하나(5.4). */
export interface AdminIndicator {
  id: string
  name: string
  /** 구분 code(5.11). 이름은 GET /api/admin/categories에서 찾는다. */
  category: string
  source: SourceCode
  stat_code: string
  item_code: string | null
  classes: string[]
  org_id: string | null
  value_field: string | null
  cycle: Cycle
  unit: string | null
  source_unit: string | null
  visible: boolean
  /** 메인 화면 순서. 화면 설정이 없으면 null이다. */
  order: number | null
  chart_period: string | null
  decimals: number | null
  notice: string | null
  related: string[]
  /** 참이면 다음 수집에서 차트 기간 전체를 다시 받는다(읽기만). */
  refetch: boolean
}

export interface AdminIndicatorList {
  indicators: AdminIndicator[]
}

/** 추가와 수정에 같이 쓰는 화면 설정 칸. 모두 보낸다. */
export interface SettingsRequest {
  name: string
  category: string
  cycle: Cycle
  unit: string | null
  chart_period: string
  decimals: number | null
  notice: string | null
  related: string[]
}

/** 지표 수정 요청(5.6). 코드는 바뀐 칸만 보낸다. 빠진 코드는 서버가 그대로 둔다. */
export interface EditRequest extends SettingsRequest {
  stat_code?: string
  item_code?: string
  classes?: string[]
  org_id?: string
}

/** 지표 추가 요청(5.5). */
export interface AddRequest extends SettingsRequest {
  id: string
  source: SourceCode
  stat_code: string
  item_code: string | null
  classes: string[]
  org_id: string | null
  value_field: string | null
  visible: boolean
}

/** 노출과 순서 저장 요청(5.7). */
export interface DisplayOrderRequest {
  indicators: { id: string; visible: boolean; order: number }[]
}

/** 지표 구분 하나(5.11). order가 작은 것이 앞이다. */
export interface AdminCategory {
  code: string
  name: string
  order: number
}

export interface CategoryList {
  categories: AdminCategory[]
}

export interface CollectTime {
  collect_time: string
}

export type SourceStatus = 'connected' | 'error' | 'unchecked' | 'no_key'

/** 제공처 상태(5.9). */
export interface SourceInfo {
  code: SourceCode
  name: string
  key_set: boolean
  last_collected_at: string | null
  status: SourceStatus
}

export interface SourceList {
  sources: SourceInfo[]
}

/** 수집에 문제가 있는 지표 하나(5.12). failed와 no_value 중 하나 이상이 참이다. */
export interface AdminIssue {
  id: string
  name: string
  source: SourceCode
  source_name: string
  failed: boolean
  no_value: boolean
  error_code: string | null
  since: string | null
}

export interface IssueList {
  issues: AdminIssue[]
}

/** 하루의 방문자 수(40.api 6.4). day는 Asia/Seoul 날짜(YYYY-MM-DD)다. */
export interface VisitDay {
  day: string
  count: number
}

/** 관리자 방문자 수(40.api 6.4~6.6의 응답). days는 최근 30일, 오래된 날부터다. */
export interface AdminVisits {
  today: number
  total: number
  base: number
  days: VisitDay[]
}

const base = '/api/admin'
export const loginPath = `${base}/login`
export const logoutPath = `${base}/logout`
export const sessionPath = `${base}/session`
export const indicatorsPath = `${base}/indicators`
export const displayOrderPath = `${base}/display-order`
export const categoriesPath = `${base}/categories`
export const collectTimePath = `${base}/collect-time`
export const sourcesPath = `${base}/sources`
export const issuesPath = `${base}/issues`
export const visitsPath = `${base}/visits`
export const visitBasePath = `${base}/visits/base`
export const visitResetPath = `${base}/visits/reset`

export function indicatorPath(id: string): string {
  return `${indicatorsPath}/${encodeURIComponent(id)}`
}

/**
 * 관리자 API를 부른다. 200대가 아니면 ApiError를 던진다(400이면 fields가 붙는다).
 * POST, PUT은 Content-Type: application/json으로 보낸다(5.1). 204는 undefined다.
 * 실패하면 ui.error를 보낸다(40.api 7장). 로그인하지 않은 상태 확인(session 401)과 취소는 보내지 않는다.
 */
export async function adminRequest<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json'
  }
  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal,
    })
  } catch (err) {
    apiNetworkError(path, err)
    throw err
  }
  if (!res.ok) {
    apiError(path, res.status)
    let errBody: ErrorBody | undefined
    try {
      errBody = (await res.json()) as ErrorBody
    } catch {
      errBody = undefined
    }
    throw new ApiError(res.status, errBody)
  }
  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

/** 401이면 로그인 화면으로, 403이면 "허용된 주소가 아닙니다"로 간다. 그 밖의 오류는 null이다. */
export function authFailure(err: unknown): 'login' | 'forbidden' | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'login'
    if (err.status === 403) return 'forbidden'
  }
  return null
}

export type SessionCheck = { kind: 'ok'; session: Session } | { kind: 'login' } | { kind: 'forbidden' } | { kind: 'error' }

/** 관리자 화면에 들어올 때 로그인 상태를 확인한다(GET /api/admin/session). */
export async function checkSession(signal?: AbortSignal): Promise<SessionCheck> {
  try {
    const session = await adminRequest<Session>('GET', sessionPath, undefined, signal)
    return { kind: 'ok', session }
  } catch (err) {
    return { kind: authFailure(err) ?? 'error' }
  }
}
