import { describe, expect, it } from 'vitest'
import type { Card } from './api.ts'
import { cardsOf, categoryPath, cyclePair, menuByPath, menus, splitHousing } from './menu.ts'

function card(id: string, code: string): Card {
  return { id, name: id, category: { code, name: code }, cycle: 'M', unit: null, decimals: null, latest: null, previous: null, change: null }
}

describe('menus', () => {
  it('버튼 7개가 정해진 순서이고, DB의 구분 9개가 한 번씩 들어간다', () => {
    expect(menus.map((m) => m.path)).toEqual(['growth', 'price', 'labor', 'money', 'finance', 'population', 'housing'])
    expect(menus.flatMap((m) => m.categories).sort()).toEqual(
      ['growth', 'price', 'labor', 'money', 'credit', 'external', 'housing', 'population', 'market'].sort(),
    )
  })

  it('주소 이름으로 찾고, 없는 이름은 없다', () => {
    expect(menuByPath('finance')?.name).toBe('부채·대외경제·금융시장')
    // credit은 DB의 구분이지 주소 이름이 아니다.
    for (const path of ['credit', 'none', '', 'constructor']) expect(menuByPath(path)).toBeUndefined()
  })

  it('구분에서 항목 화면 주소를 찾는다', () => {
    expect(categoryPath('housing')).toBe('/category/housing')
    for (const code of ['credit', 'external', 'market']) expect(categoryPath(code)).toBe('/category/finance')
    expect(categoryPath('unknown')).toBe('/')
  })
})

describe('cardsOf', () => {
  it('버튼의 구분만 받은 순서대로 고른다', () => {
    const cards = [card('a', 'money'), card('b', 'credit'), card('c', 'external'), card('d', 'housing'), card('e', 'market')]
    expect(cardsOf(menuByPath('finance')!, cards).map((c) => c.id)).toEqual(['b', 'c', 'e'])
    expect(cardsOf(menuByPath('growth')!, cards)).toEqual([])
  })
})

describe('splitHousing', () => {
  it('부동산원 지수와 그 밖을 나누고 순서는 그대로다', () => {
    const cards = ['kosis-unsold-housing', 'reb-sale-kr-w', 'reb-jeonse-kr-w'].map((id) => card(id, 'housing'))
    const { index, rest } = splitHousing(cards)
    expect(index.map((c) => c.id)).toEqual(['reb-sale-kr-w', 'reb-jeonse-kr-w'])
    expect(rest.map((c) => c.id)).toEqual(['kosis-unsold-housing'])
  })
})

describe('cyclePair', () => {
  const pair = { weekly: 'reb-sale-kr-w', monthly: 'reb-sale-kr-m' }

  it('끝 글자만 다른 짝이 관련 지표에 있으면 양쪽에서 같은 짝이다', () => {
    expect(cyclePair('reb-sale-kr-w', [{ id: 'x' }, { id: 'reb-sale-kr-m' }])).toEqual(pair)
    expect(cyclePair('reb-sale-kr-m', [{ id: 'reb-sale-kr-w' }])).toEqual(pair)
  })

  it('짝이 관련 지표에 없거나 id가 -w, -m으로 끝나지 않으면 없다', () => {
    expect(cyclePair('reb-sale-kr-w', [])).toBeNull()
    expect(cyclePair('reb-sale-kr-w', [{ id: 'reb-jeonse-kr-m' }, { id: 'reb-sale-kr-w' }])).toBeNull()
    expect(cyclePair('ecos-base-rate', [{ id: 'ecos-base-rate-m' }])).toBeNull()
  })
})
