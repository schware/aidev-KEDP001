import { Link } from 'react-router'
import { cardsPath, type Card, type CardList } from '../api.ts'
import { Message } from '../components/Layout.tsx'
import { formatPeriod, formatValue } from '../format.ts'
import { cardsOf, menus, type Menu } from '../menu.ts'
import { useApi } from '../useApi.ts'

/**
 * 메인 화면: 큰 버튼 7개(KEDP001-D028, 50.web 2장). 누르면 항목 화면으로 간다.
 * 휴대폰 1열, 그보다 넓으면 2열이고 마지막 버튼(주택)은 한 줄을 다 쓴다.
 */
export function Home() {
  const state = useApi<CardList>(cardsPath)

  return (
    <>
      <title>KEDP</title>
      <h1 className="mb-6 text-center text-lg font-semibold sm:text-xl">대한민국 주요 경제지표</h1>
      {state.status === 'loading' && <Message>불러오는 중…</Message>}
      {(state.status === 'error' || state.status === 'not-found') && (
        <Message>데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.</Message>
      )}
      {state.status === 'ok' && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {menus.map((m) => (
            <li key={m.path} className="sm:last:col-span-2">
              <MenuButton menu={m} cards={state.data.indicators} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function MenuButton({ menu, cards }: { menu: Menu; cards: Card[] }) {
  // 대표 지표가 노출되지 않으면 이름과 개수만 보인다.
  const featured = cards.find((c) => c.id === menu.featured)
  return (
    <Link
      to={`/category/${menu.path}`}
      className="group flex h-full min-h-36 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-blue-500 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-bold group-hover:text-blue-700">{menu.name}</h2>
        <span className="shrink-0 text-sm text-slate-500">지표 {cardsOf(menu, cards).length}개</span>
      </div>
      {featured && (
        <div className="mt-auto pt-4">
          <p className="text-sm text-slate-600">{featured.name}</p>
          {featured.latest ? (
            <>
              <p className="mt-1 break-all">
                <span className="text-3xl font-bold tracking-tight tabular-nums">
                  {formatValue(featured.latest.value, featured.decimals)}
                </span>
                {featured.unit && <span className="ml-1 text-base text-slate-500">{featured.unit}</span>}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatPeriod(featured.latest.period, featured.cycle)} 기준
              </p>
            </>
          ) : (
            <p className="mt-1 text-slate-400">아직 데이터가 없습니다</p>
          )}
        </div>
      )}
    </Link>
  )
}
