import { describe, expect, it } from 'vitest'
import { parseNotification, readNotification, type AutoTransaction } from './parser'
import { looksLikeBankSender, packagesFor, SENDERS } from './senders'

const PHONEPE = 'com.phonepe.app'
const GPAY = 'com.google.android.apps.nbu.paisa.user'
const PAYTM = 'net.one97.paytm'
const HDFC_APP = 'com.snapwork.hdfc'
const MESSAGES = 'com.google.android.apps.messaging'
// 12 December 2026, 14:30 local time.
const AT = new Date(2026, 11, 12, 14, 30).getTime()

const read = (packageName: string, title: string, text = '') => readNotification({ packageName, title, text, postedAt: AT })
const parse = (packageName: string, title: string, text = ''): AutoTransaction | null => parseNotification({ packageName, title, text, postedAt: AT })
const sms = (sender: string, text: string) => parse(MESSAGES, sender, text)

describe('UPI apps', () => {
  it('reads a payment from the title', () => {
    expect(parse(PHONEPE, 'Paid ₹250 to Swiggy', 'Payment successful')).toMatchObject({ kind: 'expense', amountMinor: 25000, currency: 'INR', merchant: 'Swiggy', merchantKnown: true, paymentMethod: 'Online', category: 'Food & Dining', date: '2026-12-12' })
  })
  it('reads a payment with paise and a thousands comma', () => {
    expect(parse(PHONEPE, 'Payment successful', '₹1,250.50 paid to Big Bazaar')).toMatchObject({ amountMinor: 125050, merchant: 'Big Bazaar' })
  })
  it('reads Google Pay: you paid', () => {
    expect(parse(GPAY, 'You paid ₹120', 'to Ravi Kumar')).toMatchObject({ kind: 'expense', amountMinor: 12000, merchant: 'Ravi Kumar' })
  })
  it('reads Google Pay: someone paid you as money in', () => {
    expect(parse(GPAY, 'Ravi Kumar paid you ₹500')).toMatchObject({ kind: 'income', amountMinor: 50000, merchant: 'Ravi Kumar', category: 'Income' })
  })
  it('reads Paytm: received', () => {
    expect(parse(PAYTM, 'Received ₹500', 'from RAVI KUMAR in your Paytm wallet')).toMatchObject({ kind: 'income', merchant: 'Ravi Kumar' })
  })
  it('cuts a name before "on", "via", a reference and the next sentence', () => {
    expect(parse(PHONEPE, 'Paid ₹80 to Chai Point on 12 Dec via UPI. Ref 123456789012')).toMatchObject({ merchant: 'Chai Point', ref: '123456789012' })
  })
  it('turns a UPI address into a name', () => {
    expect(parse(PHONEPE, 'Paid ₹99 to swiggy@okaxis')).toMatchObject({ merchant: 'Swiggy' })
    expect(parse(PHONEPE, 'Paid ₹99 to 9876543210@ybl')).toMatchObject({ merchant: 'UPI ••3210', merchantKnown: true })
  })
  it('does not name a QR code number', () => {
    expect(parse(PAYTM, 'Paid ₹40 to paytmqr281005050101abc@paytm')).toMatchObject({ merchant: 'UPI payment', merchantKnown: false })
  })
  it('uses a plain label when no name is given', () => {
    expect(parse(PHONEPE, 'Payment successful', 'Paid ₹300')).toMatchObject({ merchant: 'UPI payment', merchantKnown: false, category: 'Other' })
  })
  it('accepts a bare "payment successful" as money out from a payment app only', () => {
    expect(parse(PHONEPE, 'Payment successful of ₹75')).toMatchObject({ kind: 'expense', amountMinor: 7500 })
  })
})

describe('bank text messages', () => {
  it('reads an HDFC UPI debit', () => {
    const tx = sms('VM-HDFCBK', 'Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On 12/12/26 Ref 634512987654 Not You? Call 18002586161')
    expect(tx).toMatchObject({ kind: 'expense', amountMinor: 25000, merchant: 'Swiggy', last4: '1234', ref: '634512987654', date: '2026-12-12', paymentMethod: 'Online' })
  })
  it('reads an SBI debit with a VPA', () => {
    const tx = sms('AX-SBIUPI', 'Dear UPI user A/C X1234 debited by 450.0 on date 12Dec26 trf to ZOMATO Refno 634512987655. If not u? call 1800111109')
    expect(tx).toMatchObject({ kind: 'expense', merchant: 'Zomato', last4: '1234', date: '2026-12-12' })
  })
  it('reads an ICICI debit and its UPI line', () => {
    const tx = sms('JD-ICICIT-S', 'ICICI Bank Acct XX123 debited for Rs 1,200.00 on 12-Dec-26; UPI/P2M/634512987656/UBER INDIA. Call 18002662 for dispute.')
    expect(tx).toMatchObject({ kind: 'expense', amountMinor: 120000, merchant: 'Uber India', category: 'Transport', ref: '634512987656' })
  })
  it('reads a credit card spend', () => {
    const tx = sms('AD-HDFCBK', 'Rs.1,250.00 spent on HDFC Bank Card XX4321 at AMAZON on 12-12-2026. Avl Lmt Rs.98,750.00')
    expect(tx).toMatchObject({ kind: 'expense', amountMinor: 125000, merchant: 'Amazon', last4: '4321', paymentMethod: 'Card', category: 'Shopping' })
  })
  it('does not take the available limit for the amount', () => {
    const tx = sms('AD-HDFCBK', 'Avl Lmt Rs.98,750.00. Rs.300.00 spent on Card XX4321 at BIGBASKET on 12-12-2026')
    expect(tx).toMatchObject({ amountMinor: 30000 })
  })
  it('does not take the balance for the amount', () => {
    const tx = sms('VK-AXISBK', 'INR 750.00 debited from A/c no. XX9988 on 12-12-26 towards Netflix. Avl Bal INR 10,500.25')
    expect(tx).toMatchObject({ amountMinor: 75000, last4: '9988' })
  })
  it('reads a credit with a sender name', () => {
    const tx = sms('VM-KOTAKB', 'Rs 5,000.00 credited to your A/c XX7766 on 12-Dec-26 by UPI from RAVI KUMAR (UPI Ref 634512987657).')
    expect(tx).toMatchObject({ kind: 'income', amountMinor: 500000, merchant: 'Ravi Kumar', last4: '7766', category: 'Income' })
  })
  it('files a salary credit under Salary', () => {
    const tx = sms('VM-HDFCBK', 'Rs. 85,000.00 credited to a/c XX1234 on 12-12-26 towards SALARY for Dec. Avl bal Rs. 1,02,000')
    expect(tx).toMatchObject({ kind: 'income', amountMinor: 8500000, category: 'Salary' })
  })
  it('reads an ATM withdrawal as cash', () => {
    const tx = sms('AX-SBIINB', 'Rs 2,000 withdrawn from A/c XX1234 at ATM on 12-12-26. Avl Bal Rs 10,000')
    expect(tx).toMatchObject({ kind: 'expense', amountMinor: 200000, merchant: 'ATM withdrawal', paymentMethod: 'Cash' })
  })
  it('reads a foreign card spend in its own currency', () => {
    const tx = sms('AD-HDFCBK', 'USD 12.50 spent on HDFC Bank Card XX4321 at OPENAI on 12-12-2026')
    expect(tx).toMatchObject({ amountMinor: 1250, currency: 'USD', merchant: 'Openai' })
  })
  it('reads a refund as money in', () => {
    expect(sms('VM-HDFCBK', 'Refund of Rs.499.00 credited to your Card XX4321 on 12-12-26 for AMAZON')).toMatchObject({ kind: 'income', amountMinor: 49900 })
  })
  it('reads a verified business shown by name', () => {
    expect(sms('HDFC Bank', 'Rs.250.00 debited from A/c XX1234 on 12-12-26 to VPA swiggy@okaxis (UPI Ref 634512987658)')).toMatchObject({ merchant: 'Swiggy' })
  })
  it('uses the day in the message if it is a believable one, else the day it arrived', () => {
    expect(sms('VM-HDFCBK', 'Rs.100.00 debited from A/c XX1234 on 10-12-26 to VPA tea@ybl')).toMatchObject({ date: '2026-12-10' })
    expect(sms('VM-HDFCBK', 'Rs.100.00 debited from A/c XX1234 on 10-01-25 to VPA tea@ybl')).toMatchObject({ date: '2026-12-12' })
    expect(sms('VM-HDFCBK', 'Rs.100.00 debited from A/c XX1234 on 31-02-26 to VPA tea@ybl')).toMatchObject({ date: '2026-12-12' })
  })
})

describe('bank apps', () => {
  it('reads a bank app alert that names an account', () => {
    expect(parse(HDFC_APP, 'Transaction alert', 'Rs.320.00 debited from A/c XX1234 to VPA cafe@okicici')).toMatchObject({ amountMinor: 32000, merchant: 'Cafe' })
  })
  it('ignores a bank app offer even with an amount in it', () => {
    expect(read(HDFC_APP, 'Instant loan', 'Get a personal loan of Rs 5,00,000 at 10.5%').ignored).toBeDefined()
  })
  it('needs a bank cue in a bank app', () => {
    expect(read(HDFC_APP, 'Hello', 'You paid ₹250 for lunch').ignored).toBe('no-bank-cue')
  })
})

describe('what is ignored', () => {
  it.each([
    ['OTP', 'VM-HDFCBK', '123456 is your OTP for transaction of Rs.500.00 at AMAZON. Do not share it with anyone.', 'code'],
    ['OTP with the words the other way', 'AX-SBIINB', 'OTP 482913 to pay Rs 1,000 on card XX1234. Never share.', 'code'],
    ['a failed payment', 'VM-HDFCBK', 'Your UPI payment of Rs.250.00 to SWIGGY failed. A/c XX1234 not debited.', 'failed-or-pending'],
    ['a declined card', 'AD-HDFCBK', 'Transaction of Rs.1,250.00 on Card XX4321 at AMAZON was declined due to insufficient funds', 'failed-or-pending'],
    ['a pending payment', 'VM-HDFCBK', 'Rs 500 payment pending for A/c XX1234', 'failed-or-pending'],
    ['a collect request', 'VM-HDFCBK', 'Ravi has requested Rs 500 from you on UPI. Approve in your app.', 'offer-or-reminder'],
    ['a bill reminder', 'AD-HDFCBK', 'Your credit card bill of Rs.12,345.00 is due on 20-Dec-26. Pay now to avoid late fee. Card XX4321', 'offer-or-reminder'],
    ['an auto-debit notice for later', 'VM-HDFCBK', 'Rs.649.00 will be debited from A/c XX1234 on 15-12-26 for Netflix e-mandate', 'offer-or-reminder'],
    ['a promo', 'VM-HDFCBK', 'Congratulations! You are eligible for a pre-approved loan up to Rs.5,00,000. Apply now', 'offer-or-reminder'],
    ['a cashback offer', 'JM-PAYTMB', 'Get cashback up to Rs 100 when you pay using UPI. Offer ends soon', 'offer-or-reminder'],
    ['a balance alert', 'VM-HDFCBK', 'Your A/c XX1234 balance is Rs.12,345.67 as on 12-Dec-26', 'balance-only'],
    ['a card bill payment received', 'AD-HDFCBK', 'Payment of Rs.12,345.00 received towards your HDFC Bank Credit Card ending 4321. Thank you', 'card-bill-payment'],
    ['a chat with an amount', 'Ravi', 'I paid ₹500 for the cab, send me your half', 'not-a-bank-message'],
    ['a message with no amount', 'VM-HDFCBK', 'Your A/c XX1234 has been debited. Please check app', 'no-amount'],
    ['an amount with no direction', 'VM-HDFCBK', 'Your request for a statement for A/c XX1234 limit Rs 50,000 is noted', 'offer-or-reminder'],
  ])('%s', (_name, sender, text, reason) => {
    expect(read(MESSAGES, sender, text).ignored).toBe(reason)
  })

  it('ignores an app that is not in the list', () => {
    expect(read('com.example.chat', 'Paid ₹250 to Swiggy').ignored).toBe('unknown-app')
  })
  it('ignores a UPI app promotion', () => {
    expect(parse(PHONEPE, 'Win up to ₹500 cashback', 'Pay your electricity bill now')).toBeNull()
    expect(parse(PHONEPE, 'Your bill of ₹1,200 is due', 'Pay now')).toBeNull()
  })
  it('ignores a request in a UPI app', () => {
    expect(parse(GPAY, 'Ravi requested ₹500', 'Pay or decline')).toBeNull()
  })
  it('ignores a figure of zero or an absurd one', () => {
    expect(parse(PHONEPE, 'Paid ₹0 to Swiggy')).toBeNull()
    expect(parse(PHONEPE, 'Paid ₹99,99,99,99,999 to Swiggy')).toBeNull()
  })
  it('never fails on odd input', () => {
    for (const text of ['', ' ', '₹', 'Rs.', '₹₹₹', 'Paid ₹ to', '\u0000\u0000', 'a'.repeat(5000), '₹'.repeat(2000) + '5']) {
      expect(() => parse(PHONEPE, text, text)).not.toThrow()
    }
  })
})

describe('kept short and private', () => {
  it('returns only fields, none of the original words', () => {
    const tx = parse(PHONEPE, 'Paid ₹250 to Swiggy', 'Payment successful. Order 99887766 secret words here')!
    expect(JSON.stringify(tx)).not.toMatch(/secret|99887766|Payment successful/)
  })
})

describe('senders', () => {
  it('has one entry per package', () => {
    const packages = SENDERS.map((s) => s.package)
    expect(new Set(packages).size).toBe(packages.length)
  })
  it('hands over only the groups that are on', () => {
    const only = packagesFor({ upi: true, bank: false, sms: false })
    expect(only.every((p) => !p.sms)).toBe(true)
    expect(only.map((p) => p.package)).toContain(PHONEPE)
    expect(only.map((p) => p.package)).not.toContain(MESSAGES)
    expect(packagesFor({ upi: false, bank: false, sms: true }).every((p) => p.sms)).toBe(true)
  })
  it('tells a bank sender from a person', () => {
    expect(looksLikeBankSender('VM-HDFCBK', 'hello')).toBe(true)
    expect(looksLikeBankSender('AX-SBIUPI', 'hello')).toBe(true)
    expect(looksLikeBankSender('JD-ICICIT-S', 'hello')).toBe(true)
    expect(looksLikeBankSender('Ravi', 'I paid ₹500 for the cab')).toBe(false)
    expect(looksLikeBankSender('+91 98765 43210', 'Rs 500 debited, send it back')).toBe(false)
    expect(looksLikeBankSender('Mom', 'lunch?')).toBe(false)
  })
})

describe('card spends over UPI and promos (from a real reading log)', () => {
  const card = 'Txn Rs.170.00 On HDFC Bank Card 0157 At *8287@ybl by UPI 672413154724 On 24-12 Not You? Call 18002586161/SMS BLOCK CC 0157 to 7308080808'
  it('reads "Txn Rs." on a card as money out, on the card, with the UPI reference', () => {
    expect(sms('AD-HDFCBK-S', card)).toMatchObject({ kind: 'expense', amountMinor: 17000, paymentMethod: 'Card', last4: '0157', ref: '672413154724', merchantKnown: false })
  })
  it('does not take "NA" or a masked address for a name', () => {
    expect(sms('VM-HDFCBK-S', card.replace('*8287@ybl', 'NA'))?.merchantKnown).toBe(false)
  })
  it('drops cashback and points promos instead of logging income', () => {
    expect(read('com.dreamplug.androidapp', 'claim ₹50 assured cashback', 'add ₹15,000 or more to your CRED wallet via credit card. claim assured ₹50 cashback.').ignored).toBe('offer-or-reminder')
    expect(read(GPAY, 'Flat ₹10 cashback for you 💸', 'Check your latest CIBIL score for free & get flat cashback').ignored).toBe('offer-or-reminder')
    expect(read(MESSAGES, 'AX-VISHMM-P', 'Shop for Free @Vishal Mega Mart 600 Bonus Points = Rs300 credited to your Loyalty account Valid till Tomorrow! T&C').ignored).toBe('offer-or-reminder')
  })
  it('keeps an amount with no direction as a candidate to settle by hand', () => {
    const r = read(MESSAGES, 'VM-HDFCBK-S', 'Rs.500.00 at *1234@ybl ref 672413154724 on HDFC Bank Card 0157')
    expect(r.ignored).toBe('unclear-direction')
    expect(r.candidate).toMatchObject({ amountMinor: 50000, last4: '0157' })
  })
})

describe('a spend on a card is not a card bill payment', () => {
  it('is labelled as a purchase on the card, never "Card payment"', () => {
    const t = sms('AD-HDFCBK-S', 'Txn Rs.170.00 On HDFC Bank Card 0157 At NA by UPI 672413154724 On 24-12 Not You? Call 18002586161/SMS BLOCK CC 0157 to 7308080808')
    expect(t).toMatchObject({ kind: 'expense', category: 'Other', merchant: 'Card ••0157' })
    expect(t?.merchant).not.toMatch(/payment/i)
  })
  it('keeps a named shop and its own category', () => {
    expect(sms('AD-HDFCBK-S', 'Rs.450.00 spent on HDFC Bank Card x0157 at SWIGGY on 24-12-26')).toMatchObject({ merchant: 'Swiggy', category: 'Food & Dining', paymentMethod: 'Card' })
  })
})
