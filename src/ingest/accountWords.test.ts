import { describe, expect, it } from 'vitest'
import type { Account } from '../db/schema'
import { pullAccount } from './accountWords'

const account = (id: number, name: string, over: Partial<Account> = {}): Account => ({ id, name, openingMinor: null, ...over })
const accounts = [
  account(1, 'HDFC 7723'),
  account(2, 'HDFC Rupay', { type: 'credit' }),
  account(3, 'Kotak'),
  account(4, 'Cash'),
  account(5, 'Old bank', { archived: true }),
]

describe('pullAccount', () => {
  it('finds the account named after "on" and takes those words out of the line', () => {
    expect(pullAccount('zomato 450 on rupay', accounts)).toEqual({ text: 'zomato 450', accountId: 2 })
  })

  it('knows "by", "via", "with", "using" and "from" too, and "my"', () => {
    expect(pullAccount('bmtc 20 by kotak', accounts).accountId).toBe(3)
    expect(pullAccount('lunch 150 via hdfc 7723', accounts).accountId).toBe(1)
    expect(pullAccount('coffee 80 with my kotak', accounts).accountId).toBe(3)
    expect(pullAccount('milk 30 using cash', accounts).accountId).toBe(4)
    expect(pullAccount('rent 6000 from kotak', accounts).accountId).toBe(3)
  })

  it('finds it in the middle of the line, and leaves what follows', () => {
    expect(pullAccount('450 on rupay lunch at cafe', accounts)).toEqual({ text: '450 lunch at cafe', accountId: 2 })
    expect(pullAccount('zomato 450 on rupay yesterday', accounts)).toEqual({ text: 'zomato 450 yesterday', accountId: 2 })
  })

  it('takes "by card" as the credit card when there is only one', () => {
    expect(pullAccount('kfc 950 by card', accounts)).toEqual({ text: 'kfc 950', accountId: 2 })
    expect(pullAccount('kfc 950 on my credit card', accounts)).toEqual({ text: 'kfc 950', accountId: 2 })
  })

  it('leaves "by card" alone when there are two cards, since it cannot tell which', () => {
    const two = [...accounts, account(6, 'Diners Club', { type: 'credit' })]
    expect(pullAccount('kfc 950 by card', two)).toEqual({ text: 'kfc 950 by card', accountId: null })
  })

  it('does nothing when a name fits more than one account', () => {
    expect(pullAccount('bmtc 20 on hdfc', accounts)).toEqual({ text: 'bmtc 20 on hdfc', accountId: null })
  })

  it('leaves payment methods and places alone: "by upi", "at cafe", "with shweta"', () => {
    expect(pullAccount('bmtc 20 by upi', accounts)).toEqual({ text: 'bmtc 20 by upi', accountId: null })
    expect(pullAccount('lunch 150 with shweta', accounts)).toEqual({ text: 'lunch 150 with shweta', accountId: null })
    expect(pullAccount('450 lunch at cafe', accounts)).toEqual({ text: '450 lunch at cafe', accountId: null })
  })

  it('does not offer an archived account, and does nothing with fewer than two accounts', () => {
    expect(pullAccount('lunch 150 on old bank', accounts).accountId).toBeNull()
    expect(pullAccount('lunch 150 on kotak', [account(3, 'Kotak')])).toEqual({ text: 'lunch 150 on kotak', accountId: null })
  })
})
