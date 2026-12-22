import { useParams } from 'react-router'
import { cardsPath, type Card, type CardList } from '../api.ts'
import { groupByCategory } from '../category.ts'
import { BackLink } from '../components/BackLink.tsx'
import { IndicatorCard } from '../components/IndicatorCard.tsx'
import { Message, NotFound } from '../components/Layout.tsx'
import { cardsOf, menuByPath, splitHousing, type Menu } from '../menu.ts'
import { useApi } from '../useApi.ts'

/** 항목 화면: 버튼 하나에 들어가는 지표 카드(50.web 2장). 카드 순서는 API가 준 순서 그대로다. */
export function CategoryPage() {
  const { name = '' } = useParams()
  const menu = menuByPath(name)
  return menu ? <MenuCards menu={menu} /> : <NotFound />
}

function MenuCards({ menu }: { menu: Menu }) {
  const state = useApi<CardList>(cardsPath)
  const cards = state.status === 'ok' ? cardsOf(menu, state.data.indicators) : []

  return (
    <>
      <title>{`${menu.name} - KEDP`}</title>
      <BackLink to="/" top />
      <h1 className="mt-4 mb-6 text-2xl font-bold sm:text-3xl">{menu.name}</h1>
      {state.status === 'loading' && <Message>불러오는 중…</Message>}
      {(state.status === 'error' || state.status === 'not-found') && (
        <Message>데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.</Message>
      )}
      {state.status === 'ok' &&
        (cards.length === 0 ? (
          <Message>보여줄 지표가 없습니다.</Message>
        ) : menu.path === 'housing' ? (
          <Housing cards={cards} />
        ) : menu.categories.length > 1 ? (
          <Sections cards={cards} />
        ) : (
          <CardGrid cards={cards} className={threeColumns} />
        ))}
    </>
  )
}

const threeColumns = 'sm:grid-cols-2 lg:grid-cols-3'

function CardGrid({ cards, className }: { cards: Card[]; className: string }) {
  return (
    <ul className={`grid flex-1 auto-rows-fr grid-cols-1 gap-4 ${className}`}>
      {cards.map((c) => (
        <li key={c.id}>
          <IndicatorCard card={c} />
        </li>
      ))}
    </ul>
  )
}

/** 주택: 지수 카드는 PC에서 한 줄에 4개(지역 둘의 매매·전세 짝), 태블릿 2개. 그 밖의 카드는 그다음이다. */
function Housing({ cards }: { cards: Card[] }) {
  const { index, rest } = splitHousing(cards)
  return (
    <div className="space-y-4">
      {index.length > 0 && <CardGrid cards={index} className="sm:grid-cols-2 lg:grid-cols-4" />}
      {rest.length > 0 && <CardGrid cards={rest} className={threeColumns} />}
    </div>
  )
}

/**
 * 여러 구분을 묶은 항목: 구분마다 소제목을 둔다. 카드가 없는 구분은 소제목도 없다.
 * 카드가 적은 구분은 옆 구분과 한 줄에 놓아 오른쪽이 비지 않게 한다.
 */
function Sections({ cards }: { cards: Card[] }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {groupByCategory(cards).map(({ category, cards }) => {
        const layout = sectionLayout(cards.length)
        return (
          <section
            key={category.code}
            aria-labelledby={`category-${category.code}`}
            className={`flex flex-col ${layout.section}`}
          >
            <h2
              id={`category-${category.code}`}
              className="mb-3 border-b border-slate-200 pb-1 font-semibold text-slate-700"
            >
              {category.name}
            </h2>
            <CardGrid cards={cards} className={layout.list} />
          </section>
        )
      })}
    </div>
  )
}

/**
 * 구분 하나가 차지하는 칸 수와 그 안의 열 수. 카드 수만큼 칸을 쓴다(태블릿 2칸, PC 3칸까지).
 * Tailwind가 class 이름을 찾을 수 있게 글 전체를 적는다.
 */
function sectionLayout(count: number): { section: string; list: string } {
  if (count >= 3) {
    return { section: 'sm:col-span-2 lg:col-span-3', list: 'sm:grid-cols-2 lg:grid-cols-3' }
  }
  if (count === 2) {
    return { section: 'sm:col-span-2', list: 'sm:grid-cols-2' }
  }
  return { section: '', list: '' }
}
