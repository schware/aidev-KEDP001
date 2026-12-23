import { useState } from 'react'
import { formatDateTime } from '../format.ts'
import { issuesPath, type AdminIssue, type IssueList } from './api.ts'
import { Dialog } from './IndicatorDialogs.tsx'
import { issueReason } from './issues.ts'
import { buttonClass, LoadError } from './ui.tsx'
import { useAdminGet } from './useAdminGet.ts'

/**
 * 모든 관리자 화면 위쪽의 수집 이슈 표시(50.web 4장). 없으면 회색 "이슈 없음", 있으면 빨간색 "이슈 N".
 * 누르면 다시 읽고 목록을 연다.
 */
export function IssueBadge() {
  const [state, reload] = useAdminGet<IssueList>(issuesPath)
  const [open, setOpen] = useState(false)
  const count = state.status === 'ok' ? state.data.issues.length : 0
  const label =
    state.status === 'loading' ? '이슈 확인 중' : state.status === 'error' ? '이슈 확인 실패' : count > 0 ? `이슈 ${count}` : '이슈 없음'

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={`rounded-full px-3 py-1 text-sm font-medium ${
          count > 0 ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
        }`}
        onClick={() => {
          reload()
          setOpen(true)
        }}
      >
        {label}
      </button>
      {open && (
        <Dialog title="수집 이슈" onClose={() => setOpen(false)}>
          {state.status === 'loading' && <p className="text-slate-500">불러오는 중…</p>}
          {state.status === 'error' && <LoadError onRetry={reload} />}
          {state.status === 'ok' && (count > 0 ? <IssueTable issues={state.data.issues} /> : <p>이슈가 없습니다.</p>)}
          <div className="flex justify-end pt-4">
            <button type="button" autoFocus className={buttonClass} onClick={() => setOpen(false)}>
              닫기
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

function IssueTable({ issues }: { issues: AdminIssue[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-slate-500">
          <tr>
            <th className="py-2 pr-4 font-medium">지표</th>
            <th className="py-2 pr-4 font-medium">제공처</th>
            <th className="py-2 pr-4 font-medium">언제부터</th>
            <th className="py-2 font-medium">이유</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((i) => (
            <tr key={i.id} className="border-b border-slate-100 align-top">
              <td className="py-2 pr-4">{i.name}</td>
              <td className="py-2 pr-4 whitespace-nowrap">{i.source_name}</td>
              <td className="py-2 pr-4 whitespace-nowrap">{i.since ? formatDateTime(i.since) : '수집한 적 없음'}</td>
              <td className="py-2">{issueReason(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
