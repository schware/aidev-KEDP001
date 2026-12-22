import { Link } from 'react-router'

/** 뒤로가기. 한 단계 위 화면(to)으로 간다. top이면 화면 위쪽의 작은 글 단추다(50.web 3장). */
export function BackLink({ to, top = false }: { to: string; top?: boolean }) {
  return (
    <Link
      to={to}
      className={
        top
          ? 'inline-flex items-center text-sm text-slate-600 hover:text-blue-700 hover:underline'
          : 'inline-block rounded-md border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-100'
      }
    >
      {top ? '← 뒤로가기' : '뒤로가기'}
    </Link>
  )
}
