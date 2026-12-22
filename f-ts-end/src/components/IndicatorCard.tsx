import { Link } from 'react-router'
import type { Card } from '../api.ts'
import { sendEvent } from '../events.ts'
import { formatPeriod, formatValue } from '../format.ts'
import { ChangeLine } from './ChangeLine.tsx'

/** 지표 카드 하나(50.web 2장 카드 구성). 누르면 상세 화면으로 간다. */
export function IndicatorCard({ card }: { card: Card }) {
  return (
    <Link
      to={`/indicator/${encodeURIComponent(card.id)}`}
      onClick={() => sendEvent({ event: 'ui.card_open', indicator: card.id })}
      className="group flex h-full min-h-44 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-blue-500 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
    >
      <h3 className="font-medium break-keep text-slate-700 group-hover:text-blue-700">{card.name}</h3>
      {card.latest ? (
        <>
          <p className="mt-3 break-all">
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {formatValue(card.latest.value, card.decimals)}
            </span>
            {card.unit && <span className="ml-1 text-base text-slate-500">{card.unit}</span>}
          </p>
          <p className="mt-1 text-xs text-slate-500">{formatPeriod(card.latest.period, card.cycle)} 기준</p>
          <ChangeLine
            cycle={card.cycle}
            previous={card.previous}
            change={card.change}
            unit={card.unit}
            decimals={card.decimals}
            className="mt-2"
          />
        </>
      ) : (
        <p className="mt-3 text-slate-400">아직 데이터가 없습니다</p>
      )}
      <span className="mt-auto pt-4 text-sm text-blue-600 group-hover:underline">상세보기 &gt;</span>
    </Link>
  )
}
