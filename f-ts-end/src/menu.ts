// 메인 화면의 버튼 7개와 항목 화면(KEDP001-D028, 50.web 2장). React와 상관없이 시험할 수 있게 따로 둔다.
import type { Card } from './api.ts'

export interface Menu {
  /** 항목 화면의 주소 이름(/category/{path}) */
  path: string
  name: string
  /** 이 버튼에 들어가는 DB의 구분(category.code) */
  categories: readonly string[]
  /** 버튼에 값을 보일 대표 지표 id */
  featured: string
}

/** 버튼 순서대로다. DB의 구분 9개 중 부채·대외경제·금융시장만 화면에서 하나로 묶는다. */
export const menus: readonly Menu[] = [
  { path: 'growth', name: '성장·경기', categories: ['growth'], featured: 'ecos-gdp-growth-qoq' },
  { path: 'price', name: '물가', categories: ['price'], featured: 'kosis-cpi-yoy' },
  { path: 'labor', name: '고용·소득', categories: ['labor'], featured: 'kosis-employment-rate' },
  { path: 'money', name: '금리·통화', categories: ['money'], featured: 'ecos-base-rate' },
  {
    path: 'finance',
    name: '부채·대외경제·금융시장',
    categories: ['credit', 'external', 'market'],
    featured: 'ecos-usd-krw',
  },
  { path: 'population', name: '인구', categories: ['population'], featured: 'kosis-births' },
  { path: 'housing', name: '주택', categories: ['housing'], featured: 'reb-sale-seoul-w' },
]

/** 주소 이름으로 찾는다. 없는 이름이면 undefined다. */
export function menuByPath(path: string): Menu | undefined {
  return menus.find((m) => m.path === path)
}

/** 구분이 들어 있는 항목 화면의 주소. 어느 버튼에도 없는 구분이면 메인 화면이다. */
export function categoryPath(categoryCode: string): string {
  const menu = menus.find((m) => m.categories.includes(categoryCode))
  return menu ? `/category/${menu.path}` : '/'
}

/** 버튼에 들어가는 카드. 받은 순서 그대로다. */
export function cardsOf(menu: Menu, cards: Card[]): Card[] {
  return cards.filter((c) => menu.categories.includes(c.category.code))
}

/**
 * 주택 카드를 지수(한국부동산원, id가 reb-로 시작)와 그 밖(미분양 주택 등)으로 나눈다.
 * 지수는 매매·전세 짝이 이어서 오므로 한 줄에 4개씩 놓는다. 순서는 받은 그대로다.
 */
export function splitHousing(cards: Card[]): { index: Card[]; rest: Card[] } {
  const isIndex = (c: Card) => c.id.startsWith('reb-')
  return { index: cards.filter(isIndex), rest: cards.filter((c) => !isIndex(c)) }
}

/**
 * 주간·월간 짝의 id(50.web 3장). id의 끝 글자(-w, -m)만 다른 지표가 관련 지표에 있을 때만 있다.
 * 짝이 없으면 null이다.
 */
export function cyclePair(id: string, related: { id: string }[]): { weekly: string; monthly: string } | null {
  const m = /^(.+)-([wm])$/.exec(id)
  if (!m) {
    return null
  }
  const pair = { weekly: `${m[1]}-w`, monthly: `${m[1]}-m` }
  const other = m[2] === 'w' ? pair.monthly : pair.weekly
  return related.some((r) => r.id === other) ? pair : null
}
