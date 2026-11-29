# Expense tracker: test cases

Version 0.3.0. This lists what to check, how, and what is already checked by the automated tests.

## How to read this

- **Auto** says where a case is already checked by a test that runs on every change (`npm test`). A case marked **Auto** still deserves one look on a real phone if it says **Also on device**.
- **Device** means only a real phone or browser can check it: how it looks, how it feels under a thumb, and anything the phone itself does (install, notifications, the share sheet, the keyboard).
- Each case gives the steps and the result you should see. A case passes only if every result matches.

**Test on at least:** an Android phone with the app installed from Chrome, an iPhone with the app added to the Home Screen, and a desktop browser. Use a 360 px wide screen at least once, and check both light and dark themes.

**Start from a clean install** (clear site data) for the first-launch cases. For the rest, use an install with about three months of mixed entries.

## Automated coverage

| | |
|---|---|
| Test files | 80 |
| Tests | 1072 |
| Statements covered | 94.4% |
| Lines covered | 95.9% |

Two kinds of test:

- **Logic tests** (money, dates, suggestions, trends, recurring, reminders, backup file reading, migrations) run on plain data.
- **Flow tests** open the real screens in a simulated browser with a real in-memory database. They type, tap, and then check what was saved and what is on screen. They are the `*.flow.test.tsx` files.

I checked that the tests can fail by planting ten bugs one at a time. All ten were caught, including the ones that matter most: saving the wrong amount, any PIN unlocking, restore creating duplicates, and "Hide amounts" rebuilding the screen.

**What the automated tests cannot see:** layout and spacing, colours and contrast, animations, swiping and scrolling by touch, the on-screen keyboard, installing, notifications arriving, the share sheet, the location permission prompt, offline use, and updates coming from the server. Those are the **Device** cases below.

---

## 1. Install and update

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| INS-1 | Install on Android | Open the site in Chrome, accept the install offer | An "Install" line shows at the top. After installing, the app opens without browser bars | Device |
| INS-2 | Install hint on iPhone | Open the site in Safari | A line says to tap Share, then Add to Home Screen | Auto: `parts.flow` (banner), `hooks.flow`. Also on device |
| INS-3 | Dismiss the install line | Tap "Not now" | The line goes away and doesn't come back until the next visit | Auto: `parts.flow` |
| INS-4 | Update waiting | Deploy a new version, reopen the installed app | "A new version is ready" with a Reload button that can't be dismissed | Auto: `parts.flow`, `hooks.flow`. Also on device |
| INS-5 | Reload applies the update | Tap Reload | The app reloads on the new version. Settings → App updates shows the new version | Device |
| INS-6 | Check for updates | Settings → Check for updates | Shows "Checking…", then "You're on the latest version." or "Update now" | Auto: `settings.flow`. Also on device |
| INS-7 | Check offline | Turn on airplane mode, tap Check for updates | "You're offline. Connect to the internet and try again." | Auto: `settings.flow` |
| INS-8 | What's new after an update | Update from an older version | "What's new in 0.3.0" shows once, then not again | Auto: `app.flow` |
| INS-9 | Data survives an update | Update with existing entries | Every entry, account, budget and goal is still there | Auto: `migration.test`, `goals.test` (upgrade). Also on device |
| INS-10 | Home-screen shortcuts | Long-press the app icon | "Add expense" and "Add received money" open the Add form on the right tab | Device |
| INS-11 | Works offline | Open once online, then go offline and reopen | The app opens and entries can be added | Device |

## 2. First launch

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| WEL-0 | The first screens | Open a fresh install in an isolated browser profile; repeat in the same tab, and with slow loading | On a ready cold launch, the centered logo reveals/holds for 1.1s, expands into a green full-bleed bloom over 950ms, and dissolves into the first screen over 450ms. No hard cut or flash of underlying onboarding; the bloom covers all corners in portrait and landscape. A slow startup holds the logo until ready. Repeat loads in the same tab use a 180ms fade. Startup errors expose the recovery screen. The first-run intro still has the app name, headline, privacy copy, theme choice and Continue button. Continue leads to notification setup only when permission is undecided; only its explicit consent action requests permission, and Skip requests nothing. Welcome questions follow, with keyboard focus restored after launch | Auto: `launchSplash`, `ErrorBoundary.flow`, `Intro.flow`, `app.flow`; Browser, Device |
| WEL-1 | Welcome shows once | Open on a clean install | After the first screens, a full page in the same theme asks three questions, one to a screen, with dots saying how far along (1 of 3): which currency, how much money you have today, a monthly budget; Continue goes on, the arrow goes back with what you typed kept, Enter goes on; the last button is Get started; nothing is saved until then | Auto: `Welcome.flow`, `app.flow` |
| WEL-2 | Skip | Tap Skip at the top, on any of the screens | The sheet closes, Home says "Nothing logged yet.", and it never comes back | Auto: `app.flow` |
| WEL-3 | Save the answers | Pick USD, Continue, enter 5,000, Continue, enter 30,000, tap Get started | Currency is USD, the account balance is 5,000, a 30,000 budget is set | Auto: `app.flow` |
| WEL-4 | Bad number | Enter "lots" as the balance, tap Continue | "Use numbers only. Leave a box empty to skip it." Nothing is saved | Auto: `app.flow` |
| WEL-5 | Existing user | Open with data already stored | No welcome; "What's new" shows instead | Auto: `app.flow`, `appState.test` |
| WEL-6 | Choose a currency inside the welcome | Tap Currency, pick one | The list closes but the **welcome stays open** | Auto: `app.flow`, `pickers.flow` |
| WEL-7 | Choose the theme on the first screen | On the first screen, look at the top; tap Dark, then System, then Light | A pill at the top has Light, Dark and System, the one in use filled; choosing one changes the whole screen (and the browser bar) at once and is remembered, so the questions after it and the app open in it; it does not leave the first screen | Auto: `Intro.flow`, `useTheme`; look by eye |
| WEL-8 | Light is the default | Open on a clean install, with the phone set to dark | The app opens light, whatever the phone is set to, and Settings → Mode shows Light chosen; System is a choice like the others and is remembered once picked | Auto: `useTheme`, `hooks.flow`; Device |
| WEL-9 | A quiet, responsive welcome | Enable reduced motion; try light/dark, a 320 px wide phone, landscape and desktop | Reduced motion replaces launch scaling/expansion with a short opacity fade; the welcome logo, glow and copy stay still. Enabling reduced motion during expansion shortens it immediately. Text and actions remain readable, with natural scrolling on short or enlarged-text screens and no overlap. The favicon, installed app icon and welcome use the same mark; maskable icons retain it inside the central safe circle | Auto: `launchSplash`, `Intro.flow`; Browser, Device |

## 3. Input bar

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| BAR-1 | Log a sentence | Type "450 lunch at Cafe", press Enter | An expense of ₹450 is added, a message says so, the bar clears | Auto: `app.flow` |
| BAR-2 | Several at once | Type "coffee 120, lunch 340" | Two expenses; "Added 2 entries, ₹460 sent" | Auto: `app.flow`, `localParser.test` |
| BAR-3 | Money received | Type "Salary 80,000" | Counted as received, not spent | Auto: `app.flow` |
| BAR-4 | Amount with commas | Type "1,200 rent" | One entry of ₹1,200, not two | Auto: `localParser.test` |
| BAR-5 | Undo | Tap Undo in the message | The entry goes to Recently deleted | Auto: `app.flow` |
| BAR-6 | No amount | Type "lunch at the cafe" | "No amount found…" and the text stays in the bar | Auto: `app.flow` |
| BAR-7 | Learns a category | Add "Chai Point" twice under Groceries, then type "60 Chai Point" | The new entry is filed under Groceries | Auto: `app.flow`, `learn.test` |
| BAR-8 | New line | Press Shift+Enter | A new line, nothing is sent | Auto: `parts.flow` |
| BAR-9 | Word being composed | On a phone keyboard that composes words (Japanese, Hindi), press Enter to accept a word | The word is accepted; nothing is sent | Auto: `parts.flow`. Also on device |
| BAR-10 | Send is off when empty | Open the app | The send button is dimmed until something is typed | Auto: `app.flow` |
| BAR-11 | Plus opens the quick add | Tap + | The quick Add expense sheet opens (see ADD-Q1 to ADD-Q8); its "More options" opens the full Add form | Auto: `app.flow`, `QuickAdd.flow` |
| BAR-12 | No glow | Tap into the bar | The edge gets firmer; there is no coloured or white glow | Device |
| BAR-13 | Keyboard | Tap the bar on a phone | The bar stays visible above the keyboard; suggestions above it hide while typing | Device |

## 4. Add form

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| ADD-1 | Save an expense | Type 1,250.50, pick Groceries, enter "Big Basket", tap Add expense | Saved as ₹1,250.50 under Groceries; the form closes | Auto: `AddSheet.flow` |
| ADD-2 | Default category | Enter only an amount | Filed under Other | Auto: `AddSheet.flow` |
| ADD-3 | Missing amount | Tap Add expense with nothing entered | "Enter an amount above 0.", the amount box shakes and is outlined in red, the cursor returns to it | Auto (message): `AddSheet.flow`. Also on device (shake) |
| ADD-4 | Error clears | Start typing an amount | The error disappears | Auto: `AddSheet.flow` |
| ADD-5 | Received | Choose Received, enter 80000 and "Employer" | Saved under Income | Auto: `AddSheet.flow` |
| ADD-6 | Large amount | Tap the amount box | The number is large and bold, grows no wider than the screen even with 10+ digits | Device |
| ADD-7 | Amount animation | Type digits | Each digit pops slightly. With "reduce motion" on, nothing moves | Device |
| ADD-8 | Pinned button | Scroll the form | "Add expense" stays at the bottom the whole time | Device |
| ADD-9 | Keyboard up | Tap the amount box on a phone | The button is still reachable | Device |
| ADD-10 | Categories row | Swipe the category chips | They scroll sideways; the chosen one is brought into view; the sheet itself does **not** slide sideways | Device |
| ADD-11 | More details | Tap More details | Date, Paid with, Note and Repeat appear. The closed row summarises, e.g. "Today, Card" | Auto: `AddSheet.flow` |
| ADD-12 | Payment method | Pick Cash, tap Cash again | The method is cleared | Auto: `AddSheet.flow` |
| ADD-13 | Date in the past | Pick an earlier date | Saved on that date; future dates can't be picked | Device |
| ADD-14 | Repeat monthly | Set Repeat to Every month, add "Rent" 18,000 | A recurring rule is created | Auto: `AddSheet.flow` |
| ADD-15 | Other currency | Tap the currency button, choose USD | "Recorded in USD…"; saved in USD | Auto: `AddSheet.flow` |
| ADD-16 | Search currencies | Open the currency list, type "franc" | Only the Swiss franc remains | Auto: `AddSheet.flow` |
| ADD-17 | Choosing in a list keeps the form open | In the Add form pick a currency, an account or a repeat option | Only the list closes; the form stays open with what you typed | Auto: `AddSheet.flow`, `pickers.flow` |
| ADD-18 | Transfer | With two accounts, choose Transfer, enter 2000 | Saved as a transfer; counts as neither spent nor received | Auto: `AddSheet.flow` |
| ADD-19 | Transfer to itself | Pick the same account twice | "Choose two different accounts." | Auto: `AddSheet.flow` |
| ADD-20 | One account only | With one account | There is no Transfer option | Auto: `AddSheet.flow` |
| ADD-21 | Edit | Tap a transaction, change the amount, Save changes | The change is saved, nothing duplicated | Auto: `AddSheet.flow` |
| ADD-22 | Delete | Edit, tap Delete | Moves to Recently deleted | Auto: `AddSheet.flow` |
| ADD-23 | Copy | Edit, tap Copy | A copy dated today | Auto: `AddSheet.flow` |
| ADD-24 | Close | Tap ×, tap the dark area, press Back (Android) | The form closes each way | Auto (×): `AddSheet.flow`, `parts.flow`. Also on device |
| ADD-25 | Short form fits | Open on a small phone | The amount, categories and merchant are reachable with little scrolling | Device |

## 5. Suggestions

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| SUG-1 | One-tap fill | Open the Add form with history, tap a suggestion | Amount, merchant, category and payment method fill in | Auto: `AddSheet.flow` |
| SUG-2 | From Home | Tap a suggestion on Home or above the bar | The form opens already filled | Auto: `AddSheet.flow` |
| SUG-3 | Tap a pill | Tap a pill under "Add again, one tap" on Home | It is saved at once: no form (SUG-6). The pill shows the merchant and the usual amount only; why it is suggested ("Usually on Wednesdays") is said by a screen reader. A transfer, or a pill with nothing to add it with, opens the form instead | Auto: `app.suggestions.flow`, `SuggestionList.flow` |
| SUG-4 | Ranking | Log a merchant on Mondays; check on a Monday | It ranks high with "Usually on Mondays" | Auto: `suggestions.test` |
| SUG-5 | Near here | With location on, revisit a place | Places you paid near here rank higher | Auto: `suggestions.test`. Also on device |
| SUG-6 | One tap adds | Tap a pill on Home | No form: it is saved straight away for today at the usual amount, category and way of paying; a message says "Added Cafe, ₹450" (or "Received ₹80,000 from Employer") with the category icon and Undo, and the pill shows a tick for a moment | Auto: `app.suggestions.flow`, `SuggestionList.flow`; look by eye |
| SUG-7 | Undo | Tap Undo in the message after adding with the plus | It is removed completely, not left in the trash | Auto: `app.suggestions.flow` |
| SUG-8 | Never twice | Tap a pill twice quickly, or again just after the tick appears | Only one is added, however fast; if saving fails the pill stays and can be tried again | Auto: `app.suggestions.flow`, `SuggestionList.flow` |
| SUG-9 | Which kinds there are | Look at Home, above the chat box and in the add form | Home has round pills that add at once; the slim chips above the chat box and in the full form still open the form; a transfer is never offered for one-tap adding | Auto: `SuggestionList.flow` |
| AHD-1 | Next EMI | Set up a regular payment of type Loan EMI, then open Home | In a row of cards under the summary, Plan ahead shows Next EMI with its name, date, how soon (in 8 days, tomorrow, today, overdue by 3 days) and amount | Auto: `ahead`, `PlanAhead.flow`, `Home` |
| AHD-2 | Biggest payment | Have two or more payments going out in the next 30 days | The biggest one is shown with its date and amount; if it is the EMI, the EMI row says "and your biggest payment" instead of listing it twice; one payment alone is not called the biggest | Auto: `ahead`, `PlanAhead.flow` |
| AHD-3 | Money coming in | Set up a salary or other regular income | A row shows when it next arrives and how much, with a + | Auto: `ahead`, `PlanAhead.flow` |
| AHD-4 | Save this much | Set a balance too low for what is due | A box says "Save ₹X more by <date>" with about how much a day gets you there, in a warning colour and with a warning icon | Auto: `ahead`, `PlanAhead.flow` |
| AHD-5 | No balance set | Have payments set up but no balance | A box says how much goes out in the next 30 days and about how much a day to keep aside, and to add the balance to check it | Auto: `ahead`, `PlanAhead.flow` |
| AHD-6 | Covered | Set a balance that covers everything due | No save box (the line under the heading already says it is covered) | Auto: `ahead`, `PlanAhead.flow` |
| AHD-7 | When it is not shown | Open a past month, or have no regular payments set up or all switched off | Plan ahead is not there | Auto: `Home`, `PlanAhead.flow` |
| AHD-8 | View | Look at Home with payments set up | Plan ahead is the only section for what is coming (there is no separate Coming up card): a View button at the right of its heading opens the Plan ahead page, and so does the last card when there are more payments than the six shown | Auto: `PlanAhead.flow`, `app.flow` |
| CAL-1 | The bills calendar | Set up a few regular payments (one late, some due later, one already added), open Plan ahead (the View button on Home), then press Calendar (or swipe the page to the left) | The Calendar page, on the right of the Overview, shows the month: the weekday names, six weeks of days, today ringed; a day with one payment shows its icon, a day with several its number, and under it a dot for each (blue still to come, red late, green paid); under the calendar a key "n upcoming, n overdue, n paid" for the month | Auto: `BillsCalendar.flow`, `bills.test`; look by eye |
| CAL-2 | Calendar: change month | Press the arrows beside the month name | The month before and the month after open (a month gone shows what was paid in it, a month ahead shows the regular payments coming round again); it goes back to the first payment (no more than two years) and ahead no more than a year, the arrow greyed at each end | Auto: `BillsCalendar.flow` |
| CAL-3 | Calendar: Upcoming, Overdue, Paid | Use the switch under the calendar | Upcoming is what is still to come in the month in view, Overdue is every late payment in whichever month (it opens there when something is late), Paid is what was added from a regular payment in the month; each row has its icon, name, kind and date, the amount, and how it stands (In 3 days, Overdue by 2 days, Paid); pressing a row opens its details (see CAL-7); each list says plainly when it is empty | Auto: `BillsCalendar.flow` |
| CAL-4 | Calendar: a day | Press a day that has a payment | The day fills in, the list shows what falls on that day with its date above, and All of November brings the month back; pressing the day again does the same; a screen reader hears the day and each payment with how it stands | Auto: `BillsCalendar.flow` |
| CAL-5 | Calendar: nothing yet | Open the Calendar page of Plan ahead with no regular payments | In place of the calendar a card says Nothing regular yet, and what to add, with a button to add a regular payment | Auto: `BillsCalendar.flow` |
| CAL-6 | Service logos | Set up regular payments called Netflix, Spotify, Google One, Airtel postpaid, Jio Fiber, YouTube Premium, iCloud+, Swiggy One, then look at the calendar, the lists, Settings and the Home cards | Each shows its own logo (from the Simple Icons library: the red N, the green Spotify mark, the coloured 1 for Google One, Microsoft's four squares, Adobe, LinkedIn, OpenAI, Amazon Prime, the Airtel mark, Jio, the YouTube play button, the cloud, Swiggy and more) in the brand's colour on a white round tile, in place of the icon for its kind; on the calendar a day with only that payment shows the logo; a payment of any other name (Disney+ Hotstar and others the libraries do not have), a loan (EMI) and money coming in keep their usual icon; the name is always written beside it | Auto: `PaymentBadge.test`, `BillsCalendar.flow`; look by eye |
| CAL-7 | Details and Edit | Press a payment in the list (to come, late or paid) | A sheet opens with its logo or icon, name and kind, the amount, and how it stands (In 4 days, Overdue by 3 days in red, Paid in green); then Due on (or Paid on) with the full date, how often it repeats (Every month, on day 8 / Every week, on Friday), what it is filed under, what it is paid from (only when there is more than one account), what it is paid with, when it last went through, and its note, each only when there is one; Edit closes the sheet and opens the payment to change it; Done closes it; a payment already paid is found again by its name, and one whose regular payment has been removed can only be read, with no Edit and a line saying so | Auto: `BillsCalendar.flow`; look by eye |
| CAL-8 | Plan ahead: Overview and Calendar | Open Plan ahead, then swipe the page to the left, and swipe it back to the right; press the tabs | Under the title are two tabs, Overview and Calendar; it opens on the Overview (the month, the days ahead, the balance, what is due, the lists); the Calendar is the page on the right of it, brought in by swiping to the left (or its tab), and the Overview comes back by swiping to the right; the page follows the finger and settles with a little spring; past either end it gives only a little; a faint soft edge of the other page shows in the margin; the page is as long as the one in view and starts at its top; Home is as it was, with only the Timeline and Overview; the calendar is only on Plan ahead | Auto: `PlanPager.flow`, `PlanAheadPage.flow`; Device |
| REEL-1 | The way in | Open Home, Activity and Insights, with some spending, then with none | At the top right of each, a round button with a tile and a play mark (Your year in reels) sits beside Settings, on its left, the same size and look; pressing it opens the reels; with no spending the button is not there, and Settings is alone as before; there is no card for it on Insights | Auto: `ScreenBar.test`, `HomeHeader.test`, `YearReels.flow`; look by eye |
| REEL-2 | Full-screen tiles | Press it, then scroll up the screen with a finger (or the arrows) | A full-screen page of tiles, each a deep colour of its own with a ghost of its icon, that snap one at a time, like reels; a row of marks at the top fills as you go (one for each tile) and the year and Close are on top; a round arrow at the foot of each tile (not the last) moves to the next; what is on a tile rises in, one thing after another, the figure counts up and the bars and columns grow, when it comes to the front, and plays again if you come back; with motion reduced it all shows at once | Auto: `YearReels.flow`; Device |
| REEL-3 | What the tiles say | Scroll through a year with phone bills, food and a big purchase | In order: the year and what it came to with the daily average (to the whole rupee); the category that took the biggest bite with its share and the biggest five; what went on phone bills (recharges, prepaid and postpaid by Jio, Airtel and others) with the payments and a month's average; the heaviest month with all twelve as columns and the lightest; the biggest single buy; the place paid most often (when more than once); the weekday that cost most with all seven; what went on EMIs and loans, and what went on credit card bills, a tile each; what bills as such came to (electricity, water, internet, insurance, the rest), part by part, apart from recharges, EMIs and cards; and the end, with money received against spent when some came in; a tile with nothing to say (no phone bills, no EMIs, no card bills, no place paid twice) is left out; every figure is also in words | Auto: `YearReels.flow`, `story.test` |
| REEL-4 | Other years | Choose another year in the corner | Shown only when more than one year has spending; the story is worked out again for that year and starts at the first tile; a year with the whole year behind it ends "That was your year", this year "And the year is not over" | Auto: `YearReels.flow` |
| AHD-9 | Compact cards, a good row | Look at Home with an EMI, a salary and a bill set up, then swipe the row | Under the heading, one sentence says what goes out and what comes in over the next 30 days, and one line whether the balance covers it. Then a row of compact cards, about 200 px wide and 145 px tall, soonest first with a late one first of all, up to six; each is washed in a pale tint of its category's colour (red when late) and has the date as a little calendar leaf with a small badge of what it is, the name, what kind it is (or why it is pointed out: Next EMI, Biggest payment ahead, Money coming in), the amount, a thin bar that fills as the day gets closer and the date with how soon in words. The amount to keep aside is a card too, first and in red when the balance will not cover what is due, otherwise last. With more than six, a last small card says how many more and opens the page. The row settles on a card (snap), always lets the next one show at the right, fades an edge only while there is more that way, shows a slim bar under it of how far along you are, and moves with the arrow keys when focused; it does not pass the swipe on to the screens behind | Auto: `PlanAhead.flow`; look by eye, and by touch |
| AHD-10 | The page | Tap View, or the last card | A page of its own opens, with Add and Close. First, the month: "Regular payments in <month>", what they come to in all, one bar split in two (what has already gone solid, what is still to go pale), and under it the two figures: Already paid (with how many payments) and Still to pay (with how many and the last day), a red line for how much of what is left is already late, and apart from it any salary received and still to come. Then 30, 60 and 90 days: what goes out and what comes in, whether the balance is enough, and a balance in two numbers (now and after these) with one bar and a plain sentence; when it goes out, a bar for overdue, this week, next week and later; what to put aside; and every payment in bands, each opening to change it, and a way to all the regular payments, paused ones too. There is no line chart | Auto: `PlanAheadPage.flow`, `monthPlan`, `app.flow`; look by eye |
| AHD-11 | No balance | Open the page with no balance set | It asks for the balance and shows no balance meter, and still says how much goes out and about how much a day to keep aside | Auto: `PlanAheadPage.flow` |
| AHD-12 | What has gone this month | Add a payment from the Due now card, then open the page | It counts as already paid (a payment counts once it has been added); entries typed by hand, imported ones and earlier months do not; a payment due today counts as still to pay until it is added, then as paid, never both; a weekly payment counts every time it falls in the days left | Auto: `monthPlan`, `PlanAheadPage.flow` |
| AHD-13 | The balance, in plain words | Open the page with a balance set, and try a big, a medium, a small and too small a balance | Under the two numbers one bar shows how much of the balance the payments use, and a sentence says how to feel: "Comfortable: these payments use only 21%" (up to half), "These payments use 62%", "Tight: these payments use 93%" (over 80%, in amber), "These payments are more than your balance." (in red, with the amount after in red); money coming in is added to what is left after | Auto: `PlanAheadPage.flow`; look by eye |
| AHD-14 | When it goes out | Open the page with payments in different weeks | A bar for each of overdue (red), this week, next week and later, as long as what goes out in it with its amount and how many payments, the biggest full length; money coming in is not in it | Auto: `PlanAheadPage.flow` |
| SET-1 | A short list | Open Settings | A title, a Backup and restore card (when it was last backed up, Back up now, and Restore from a backup, with the choice of what to restore shown inside it), an App update card (version, Check for updates or Update now, What is new), then four rows: Money, Automatic, Appearance, Privacy and data, each with a line saying what is on it | Auto: `Settings`, `settingsNav.flow` |
| SET-2 | A page of its own | Tap a row | That page slides in with its title and a back button, and holds only its own settings: Money (currency, accounts and balance, budget), Automatic (regular payments, reminders, suggestions), Appearance (the colour theme), Privacy and data (export, recently deleted, app lock, location) | Auto: `Settings`, `settingsNav.flow` |
| SET-3 | Back | On a page, tap the back button, or press the phone back button | Back to the list; pressing back again goes to Home; nothing is left behind in the history when closed with the button | Auto: `settingsNav.flow` |
| SET-4 | Straight to Money | Tap Set budget or Set balance on Home or Insights | Settings opens on the Money page; opening Settings from the round button at the top later shows the list again | Auto: `settingsNav.flow` |
| SET-5 | Backup and update at hand | Open Settings on a fresh install | Backup says Never backed up and the button works; an update that is waiting shows Update ready and Update now without opening anything | Auto: `Settings`, `settings.flow` |
| SET-5A | Mode, text and numbers on the page | Open Settings | Under the Backup and App update panel and above the rows is Mode, text and numbers: Mode (System, Light, Dark; a line says when the chosen colour theme is always dark), Text size, Hide amounts and Number format, each with a round icon, changed there with no page to open. Appearance holds only the colour theme | Auto: `Settings`, `settingsNav.flow`, `app.flow` |
| SET-6 | Settings still work | Change a setting on its page (hide amounts, a budget, a reminder) | It saves as before | Auto: `settingsNav.flow`, `settings.flow`, `app.flow` |
| AI-1 | Ways in | On Insights tap AI insights at the top; on Home tap AI summary on the Understand your spending card | The AI insights sheet opens on the month being shown; nothing is offered before anything has been spent | Auto: `aiNav.flow` |
| AI-2 | Closing | Tap Close, or press the phone back button | It closes and you are where you were; nothing is left in the history | Auto: `aiNav.flow` |
| AI-3 | The sentence to open on | Open AI insights in a month with spending | The page fills the screen. It opens on one sentence: where the month will probably end, and how far inside or over the budget (or what has been spent, or that the budget has been passed), then how that compares with last month and how much of it leaves on its own, with what has gone and what is still to come | Auto: `AiSheet.flow`; look by eye |
| AI-4 | The month as one bar | Look under that sentence | One bar for the whole month: spent so far, what has already left on its own (EMIs, autopay, subscriptions), what is still to leave, and what you are likely to spend on top; a line for the budget with anything past it struck through, and an empty outline for room left; every part named underneath with its amount; the segments draw left to right when scrolled to | Auto: `AiSheet.flow`, `ai`; look by eye |
| AI-5 | Where the rest went | Scroll to it | The biggest categories as one coloured bar and as a list with amount, share and how each moved against the same days last month | Auto: `AiSheet.flow` |
| AI-6 | Where it is leaking | Scroll to it | The biggest leaks first (a category above its usual, something bought again and again, weekends that cost more, many small purchases), each with the evidence, what stopping it keeps a month and a year, and a switch; the total, the year and where the month would end follow the switches as they change | Auto: `AiSheet.flow`, `ai` |
| AI-7 | What next month looks like | Scroll to it | What next month will probably cost, the range it will most likely land in, the part that leaves on its own and the everyday part, what a year of it comes to, and the last five months as columns | Auto: `AiSheet.flow`, `ai` |
| AI-8 | Plays as you scroll | Open it and scroll down slowly | The page itself holds still; each line, bar, dot and number inside a part draws or counts as that part reaches the screen, and not while it is off screen; closing and reopening plays them again | Auto: `AiSheet.flow` (observer faked); Device |
| AI-9 | Honest about what it is | Read the top and the foot | It says it is worked out on the phone from your entries and sent nowhere, and that the figures are estimates, not advice | Auto: `AiSheet.flow` |
| AI-10 | Less motion | Turn on reduce motion, then open it | Everything is already in place; numbers show their final figures; nothing draws, grows, rises or breathes | Auto: style sheet; Device |
| AI-11 | Regular payments in the forecast | Set up an EMI due later this month, then open AI insights | Where it is heading includes it in full on its due day: the line steps up there, the month-end figure is higher by that amount, and a line says how much of regular payments is still to leave | Auto: `ai`, `AiSheet.flow`; look by eye |
| AI-12 | Not a habit | Have an EMI added by the recurring feature (or typed by hand under the same name as a regular payment) | The everyday pace leaves it out, so a payment on the 5th does not inflate the rest of the month | Auto: `ai` |
| AI-13 | Regular payments and EMIs | Set up regular payments and an EMI | A small part with what regular payments cost a month, what EMIs cost, what is still due this month, the next EMI and its date, and what share of the income goes on them and what is left | Auto: `ai`, `AiSheet.flow` |
| AI-14 | Too much committed | Set an EMI above 40% of income, or regular payments above 60% | A finding says so, first, with the amounts; a late payment is counted as leaving tomorrow | Auto: `ai`, `AiSheet.flow` |
| AI-15 | Save by a date | Set a balance too low for the payments due | A finding says how much to save by which day and about how much a day, ahead of the others | Auto: `ai` |
| AI-16 | Budget and payments together | Set a budget the payments still due would take past | What can be spent a day is worked out after the payments still due; if they alone take what is left, a finding says so | Auto: `ai` |
| AI-17 | What leaves on its own | Set up an EMI and a subscription, let one leave, then open the page | A timeline of the month with each payment where it falls (filled once gone, a ring while to come, red if late; bigger for bigger amounts), then a list with each one’s kind, date and where it stands; what they come to in an average month, against the income; the next EMI | Auto: `AiSheet.flow`, `ai` |
| AI-18 | Deductions are in the estimate | Compare the month’s end with and without an EMI still to leave | The month ends higher by that EMI, on its day; the bar has it as a hatched part; an EMI added by the recurring feature is not spread over the month as everyday spending | Auto: `ai`, `AiSheet.flow` |
| AI-19 | Nothing set up | Open it with no regular payment set up | Under What leaves on its own, a line says nothing is set up and that adding EMIs, subscriptions and autopays will make the estimate count them | Auto: `AiSheet.flow` |
| AI-20 | Estimate with a range | Open it with a few months of entries | Next month is split into what leaves on its own and everything else, with a range from the months’ own ups and downs | Auto: `ai`, `AiSheet.flow` |
| AI-21 | Full screen, held still | Open it and scroll | It comes up from just below and covers the screen with the theme’s own backdrop; a header with Close stays at the top; the page does not slide its parts up: only lines, bars, dots and numbers draw, each when reached | Auto: `AiSheet.flow`; Device |
| AI-22 | Typography | Open AI insights in any theme | The sentence it opens on, the section headings and the big figures (leak total, next month) are in Newsreader, a serif, larger than the type around them, with the rupee sign and level, lining figures that do not jump as they count; lines break evenly; the small type, lists and labels stay in the theme’s own typeface, and so does the word beside a big figure (a month); offline it is the same, since the font is in the app | Auto: `AiSheet.flow`, `fonts`; look by eye |
| THM-1 | The picker | Settings, Appearance | Colour theme has two groups: Colours (Classic, Ocean, Forest, Sunset, Lavender, Rose) and Glass and futuristic (Liquid Glass, Pearl, Aurora, Neon, Obsidian); each card is a small page drawn in that theme’s own colours, glass and typeface with its name and a line; the three that are always dark say so; the chosen one has an outline and a tick; light or dark is below, under Mode | Auto: `DisplaySection.flow`, `Settings`; look by eye |
| THM-2 | A theme applies everywhere | Choose Ocean, then visit Home, Activity, Insights, Settings and the add form | The page, cards, lines, buttons, switches, the selected tab and the pop-up all take its colours; nothing is left in the old ones | Device; look by eye |
| THM-3 | Light and dark | With each theme, choose System, Light and Dark (and change the phone setting) | Every theme has a light and a dark version, each readable; light or dark and the colour theme are chosen separately and keep each other | Auto: `useTheme`, `palettes`; look by eye |
| THM-4 | Categories stay put | Switch themes while looking at categories on Home, Activity and Insights | Every category keeps its own colour in every theme; good, warning and critical colours keep their meaning; charts that are not a category use the theme accent | Auto: `palettes` (the themes never set them); look by eye |
| THM-5 | Remembered | Pick a theme, close the app, open it again | It opens in that theme with no flash of the classic colours first; the browser bar takes the page colour; choosing Classic forgets the choice | Auto: `useTheme`, `settingsNav.flow`; Device |
| THM-6 | Readable | Look at text, outlines, buttons, the pop-up and charts in each theme, in light and dark | Text is 4.5:1 or more on every surface, control outlines 3:1, button words 4.5:1, pop-up words 7:1, accent 3:1 on cards | Auto: `palettes` (every theme, both modes) |
| THM-7 | Storage blocked | Open in a private window with storage blocked | A choice still applies for that visit; it opens in the classic colours | Auto: `useTheme` |
| THM-8 | Glass look | Choose Liquid Glass, then visit Home, Activity, Insights, Settings | The page has soft colour behind it that stays put as you scroll; cards are translucent with a bright top edge and a fine rim; the tab bar, sheets and pop-ups are frosted over what is behind them; text stays easy to read on all of it | Device; look by eye |
| THM-9 | Typeface | Choose Liquid Glass, Aurora, Neon, then Obsidian | The whole app changes typeface: Plus Jakarta Sans, Space Grotesk, Exo 2, Manrope; amounts keep their ₹ and line up in columns; figures count up without jumping | Auto: `palettes`, `fonts`; Device |
| THM-10 | Always dark | Choose Aurora, Neon or Obsidian, then set Mode to Light | The app stays dark and a line under Mode says so; the browser bar is dark; native controls are dark | Auto: `palettes`, `DisplaySection.flow`; Device |
| THM-11 | Liquid Glass has both | Choose Liquid Glass and switch Mode between Light and Dark | A bright airy light version and a deep blue dark version, each with its own backdrop | Auto: `palettes`; look by eye |
| THM-12 | Neon | Choose Neon | Black with a faint grid, a cyan edge on the cards, and buttons that glow | Device; look by eye |
| THM-13 | No blur, or less transparency | Open on a browser without backdrop-filter, or turn on Reduce transparency | Cards and bars are solid in the theme’s own colours and every word is still readable; nothing is lost but the frosting | Auto: `palettes` (the rules are gated); Device |
| THM-14 | Glass is readable | Look at every kind of text and every category colour on the glass cards of each theme, over the strongest colour in its backdrop | Text is 4.5:1 or more, category colours and the accent 3:1 or more | Auto: `palettes` (checked over the worst of the art, for each theme and mode) |
| THM-15 | Fonts offline | Choose a glass theme, go offline, reload | The typeface still loads from the app, with the ₹ sign | Auto: `fonts`; Device |
| THM-16 | Pearl | Choose Pearl in light, then dark | Light: a pale pearl page with soft lavender at the top, cream at the bottom left and a hint of peach on the right; frosted white cards with a bright rim; thin, tightly spaced titles in Geist; dark neutral buttons with violet accents. Dark: deep violet-black with the same glow | Auto: `palettes`, `DisplaySection.flow`; look by eye |
| WGT-1 | Add the widget | On Windows 11, install the app from Edge, press Windows + W, choose the plus, find Expense Tracker, add Spending | A Spending widget appears in the Widgets Board showing: the month so far, what has been spent, where the month is heading (coloured good, warning or attention), against the budget or last month, what can be spent a day, the next payment that leaves on its own, and when it was last updated; it has an Open Expense Tracker button | Device (Windows 11 + Edge); `widget.test` checks the template, data and manifest |
| WGT-2 | Before any figures | Add the widget before opening the app | It shows a placeholder (Open the app to load this month) rather than nothing | Auto: `worker`; Device |
| WGT-3 | Kept current | Add an expense in the app with the widget on the board | Within a second or so the widget shows the new figures and a new Updated time; with the app closed it keeps what it last had and says when that was | Auto: `useWidgetSnapshot`, `publish`, `worker`; Device |
| WGT-4 | The button | Press Open Expense Tracker on the widget | The app comes forward, or opens | Device |
| WGT-5 | Hide amounts | Turn on Hide amounts, then look at the widget | Amounts on the widget are dots too | Auto: `widget.test`; Device |
| WGT-6 | Settings, on Windows with Edge | Settings, Automatic, Widget | Says it is available here, how to add it in three steps, and that it updates when the app is opened; Update the widget now brings it up to date and says so, or says what to do if it could not | Auto: `WidgetSection.flow` |
| WGT-7 | Settings, on a phone | Open the same place on Android or iPhone | Says it is not on this device and why (web apps cannot add home-screen widgets), points at the shortcuts on the app icon (Add expense, Add received money) and at where it can work; no button that cannot work | Auto: `WidgetSection.flow`; Device |
| WGT-8 | Nothing extra on a phone | Use the app on a phone | It does no widget work at all: nothing is worked out or left for a widget | Auto: `useWidgetSnapshot` |
| WGT-9 | Works offline | Add the widget, go offline, restart Windows or Edge | The widget still draws from what is stored: its template and placeholder are saved with the app | Auto: `widget.test` (json precached); Device |
| ICO-1 | A bill has its own icon | Add an expense in Bills & Utilities (e.g. BESCOM); look at its row and the pop-up | A receipt, not a lightning bolt (the bolt stays for electricity, water, internet and gas categories) | Auto: `categoryIcon.test`, `toastIcons.flow`; Device |
| ICO-2 | A mobile recharge has its own icon | Add "299 jio recharge", or any merchant such as Airtel, Prepaid, DTH | A phone with a plus, in the row, the list and the pop-up, and "299 jio recharge" is now filed under Recharge | Auto: `categoryIcon.test`, `toastIcons.flow`; Device |
| CAT-1 | EMI and Recharge are categories of their own | Open a new install, or an older one after the update; add "299 jio recharge"; add a regular payment of type Loan EMI | Categories include EMI and Recharge (own colours, not Bills & Utilities); the recharge goes to Recharge and a Loan EMI is filed under EMI; nothing already filed moves | Auto: `migration.test`, `toastIcons.flow`, `RuleSheet.flow`, `keywords.test` |
| CAT-2 | Credit Card is a category too, and Bills & Utilities is only bills | Update the app with payments already filed under Bills & Utilities (an EMI, a Jio recharge, a CRED card bill, BESCOM); open Home and Insights | EMI, Recharge and Credit Card are their own categories with their own colours; the EMI, the recharge and the card bill have moved there by name, BESCOM stays in Bills & Utilities; Home and the Insights category list show them apart, not as parts of Bills | Auto: `migration.test`, `billSplit.test`, `keywords.test` |
| CAT-3 | People is a category for money sent to people | Update the app with payments to a saved person filed under Other; type "@Shweta 500" with no other word; open the category list | People exists with its own colour and a person icon; the payments to the saved person move from Other to People, others stay; "@Shweta 500" is added under People, while "@Shweta 350 lunch" goes under Food & Dining | Auto: `migration.test`, `mention.test` |
| CAT-4 | Food always listed on Home | Spend mostly on other things, with a little on Food & Dining, then look at Where it went on Home | Food & Dining is in the list in its own place by size (after the top five), not hidden inside "Everything else", and there is no second row for it; Insights lists every category already | Auto: `CategoryBars.flow`; look by eye |
| CAT-5 | Everything else opens | On Home, with more than five categories, tap Everything else | A list opens under it with every category that is in it (icon, name, amount, share), each opening its own expenses; tap Everything else again to close it | Auto: `CategoryBars.flow`; look by eye |
| CAT-6 | Family and friends words | Type "500 to appa", "amma 2000", "sent sis 1500", "ama 300", "friends 400" | Each is filed under People (appa, amma, ama, anna, akka, sis, mom, dad, friend and more are known); a word that says what it was for wins: "lunch with friends" is Food & Dining, "appa medicine" is Health | Auto: `keywords` |
| ICO-3 | An EMI has its own icon | Add an expense whose merchant or category says EMI, loan or instalment; or a regular payment of type Loan EMI | A calendar of instalments, wherever it is shown | Auto: `categoryIcon.test`, `PaymentBadge.test`; Device |
| ICO-4 | Regular payments show their kind | Open Upcoming payments, Insights (Due next), AI insights (payments that leave on their own), Plan ahead | Each row has a round icon: calendar for EMI, receipt for a bill, phone for a recharge, circling arrow for UPI AutoPay, repeat for a subscription, arrow in for income; the type is still written beside it | Auto: `PaymentBadge.test`; Device |
| ICO-5 | Words only count at the start | A merchant such as Remit or Gemini | Not taken for EMI | Auto: `categoryIcon.test` |
| BIL-1 | Bills split | Insights, a month with an EMI, recharges, electricity, insurance and other bills | A section Bills says what went on bills (EMIs, recharges and credit cards are counted apart, as their own categories) and what share of the month; one bar is cut into parts, and each part is listed with its icon, payments, share of the bills, share of the month and amount, biggest first | Auto: `billSplit.test`, `Insights.bills.flow`; Device |
| BIL-2 | Filed anywhere | Add an EMI under Shopping, or a regular payment of type Loan EMI called anything | It counts as EMIs and loans, not as shopping; its category in the donut and bubbles is unchanged | Auto: `billSplit.test` |
| BIL-3 | Parts | Add BESCOM, Water bill, LIC, Health insurance, Society maintenance | Electricity, water, gas and internet; Insurance; and Other bills, each on its own line | Auto: `billSplit.test` |
| SET-CRED | Settings in the new style | Open Settings | A rounded panel at the top holds Backup and App update; below, quiet group titles (Your money, Make it work for you, Safe and private) over rows with a thin line icon, the page name, a one-line summary, the currency, regular-payment count or theme on the right, and a thin chevron; each page opens with a soft round back button; all in Plus Jakarta Sans | Auto: `Settings.test`; Device |
| SET-SUG | Suggestions has its own page | Open Settings | Suggestions is its own row (under Make it work for you, with where they show on its right); it opens a page with the three choices: On the Home screen, Above the input bar, Off; Automatic no longer holds it | Auto: `Settings.test` |
| TL-1 | Two pages on Home | Open Home | Two tabs at the top, Timeline on the left and Overview on the right; Overview is chosen; the rest of Home is as it was; the Overview is a sheet with a small handle on its left edge, in the margin, to say it can be pulled aside to the Timeline under it; no scraps of the Timeline show beside it | Auto: `HomePager.flow`, `homeTimeline.flow`; Device |
| TL-2 | Press the tab | Press Timeline | The overview is a sheet on top: it lifts, with a soft shadow on its edge, and slides away to the right with a little spring, while the timeline under it rises from a little smaller and dimmer to its full size and sticks in place, the tab marker sliding with it; about 5% of the overview sheet’s edge, with its handle, is left in the margin on the right (a clean edge, with no scraps of its cards or words); Overview slides the sheet back over it | Auto: `HomePager.flow`; Device |
| TL-3 | Swipe | Drag Home to the right with a finger (the timeline is on the left), and drag the timeline to the left | The overview follows the finger, and the timeline under it rises as the sheet moves away, a little less far than the sheet; letting go settles to the nearer page, or the way a quick flick was going; a short drag springs back and the timeline goes back under; past either end it gives only a little. A mouse drag does the same on a computer, without selecting the text it crosses. A swipe that starts on the spending card, or any card, opens the Timeline; a swipe along the month row (the arrows and the month name) changes the month instead, and does not open the Timeline | Auto: `HomePager.flow`; Device |
| TL-4 | Swipe does not steal | Drag across the month row (changes month), or a row that scrolls | Those keep their own gesture; the page does not move; up and down scrolling is unaffected | Auto: `HomePager.flow`; Device |
| TL-5 | The days | Open the timeline | It begins straight with the days (no last-7-days summary card): a key from Spent less to Spent more, then newest first, a dot for each day on a line; each dot is the date (weekday small over the number) in a ring coloured by how much was spent that day against your biggest: calm teal for little or none, amber, warm coral for the most; each day has its total, a bar as long as the day is against the biggest, split by category colour, and chips for the top categories | Auto: `Timeline.flow`, `homeTimeline.flow`, `timeline.test`; Device |
| TL-6 | Days with no spending | Look at a gap of days with nothing spent, and a month change | A day with no spending has its date in a green dot and says "No spending on that day" in one plain line with a small tick; a run of days folds into one line with a tick in the dot and Well done; today with nothing yet says A good start; a month heading appears where the month changes, with what that month came to, and the line goes on through it | Auto: `Timeline.flow`, `timeline.test` |
| TL-7 | Open a day | Press a day | It opens by growing: every category with its icon, share and amount, then each expense (an EMI or recharge by its icon), and a button to see that day in Activity; one day open at a time | Auto: `Timeline.flow`; Device |
| TL-8 | Earlier days | Scroll to the bottom | Show earlier days adds 30 more, until the first expense | Auto: `Timeline.flow` |
| TL-M1 | Money received | Receive money (a salary) on a day, then open the timeline | That day is a row of its own, not part of "no spending": a card with a round green arrow-down icon, the day, who it came from and **+₹85,000** in green; a day with spending and money in has a line under its chips, "Received · Employer  **+₹500**", and its label says "received ₹500"; money received is not in the bars, the scale or the month's "spent" | Auto: `timeline`, `Timeline.flow`; look by eye |
| TL-M2 | Same pattern as the other pages | Look at the timeline | The line between days takes the colour of the day it leaves and runs into the colour of the next (teal, amber, coral), its width following the money; the ring of each date has the colour of the day too; the category chips lead with a round icon of the category, not a dot; the figures (the number of expenses, the amounts, the month's total) are bold in the number face; the weekday in a date is 12 px; days with nothing spent are a plain line with a tick, with no band of colour and no praise | Auto: `Timeline.flow`; look by eye |
| TL-9 | The line | Scroll the timeline slowly down, then back up | One continuous line is drawn as you scroll, a little behind the finger so it flows: the coloured line fills in from the top down to about 60% of the way down the screen, from each day's colour into the next's, with a bead of light riding its leading edge; each date is dark and small until the line reaches it, then fills in its colour with a small spring; scrolling back up un-draws it; opening a day does not break it | Auto: `useLineScroll.flow`, `Timeline.flow` (style rules); Device |
| TL-10 | The line's shape | Look at the line between days | It runs straight down from one date to the next, never bending or crossing itself or a date; it is narrow after a quiet day and broad after a big one, easing from one width to the next, in one grey, only the rings of the dates being coloured; it carries on through a month heading | Auto: `river.test`, `Timeline.flow`; Device |
| TL-11 | Today's ring | Look at today's date | A thin ring gives out a ping now and then, small enough to stay in its own column: nothing is cut off on the left, and the card beside it does not cover it; with reduced motion it does not move | Auto: `Timeline.flow`, `HomePager.flow`; Device |
| TL-12 | Reduced motion | Turn on reduce motion, open the timeline | The whole line is drawn and every date lit at once; no bead, no ping, no spring; the pages swap without sliding | Auto: `useLineScroll.flow`, `Timeline.flow` |
| TL-13 | Today's water bar | Look at today's bar on the Timeline, then add an expense | Only today's bar is a little bottle of water (at least a third as long as the track, longer as the day is against your biggest): when it comes into view the water is poured in, rocks and settles; the surface has small waves and sways a little by itself. On a phone, tilt it left and right: the water stays level against the world and runs to the low end, keeping the same amount, and swings back and forth when you stop or shake the phone; on an iPhone the first tap asks to use the motion sensor. No icon on the bar; it ends on the colour of the category of the expense added last; every other day's bar is still and flat; with reduced motion the water is level and still, and no sensor is read | Auto: `Timeline.flow`, `waterSurface.test`, `useTilt.flow`; Device |
| TL-13A | The duck, when nothing is spent yet | Open the Timeline on a day with nothing spent yet (a new month, or before your first expense of the day) | Under Today and Nothing spent yet today. there is a little pond with a yellow duck: it drops in when it comes into view and lands with a splash. On a phone, tilt it left and right and the water stays level against the world and the duck slides to the low end, turning to face the way it goes and sitting along the waves; push the phone sideways and the water and the duck are thrown the other way; shake it and the duck hops and lands with a splash and bigger waves; tap the pond and it hops. With no sensor (a computer) it paddles about by itself. The pond is a picture hidden from a screen reader; with reduced motion the duck sits still, level on the water, and no sensor is read. As soon as something is spent today the pond is replaced by the usual bar | Auto: `Timeline.flow`, `DuckPond.flow`, `duckPhysics.test`; Device |
| TL-14 | The date sticks | Open Home, Timeline; scroll down through a day, best one you have opened so it is tall | The date (the round dot with weekday and number) stays at the top as the day is scrolled past, riding the line, and a pill opens out behind it with the date and weekday in words (like 18 Feb Wednesday); when the next day's date comes up it pushes the first one off the top and takes its place; scroll back and the pill closes; a run of quiet days sticks as a tick with the days it covers; the line and the lighting of the dates are as before | Auto: `Timeline.flow`, `useLineScroll.flow`; Device |
| PERF-1 | Dragging between Overview and Timeline stays smooth | Drag Home sideways slowly and quickly on a phone, and watch the page and the tab marker | Both follow the finger at the screen's full rate with no stutter, however long the page is; they glide to their place when let go; the page is not redrawn while the finger moves (only a transform is written) | Auto: `HomePager.flow` (no redraw per move, no custom property); Device (Chrome performance panel: no style recalculation per move) |
| PERF-2 | The page not in view costs nothing | Be on Overview, scroll; then be on Timeline, scroll | The page that is out of view is cut to the height of the one in view, so the screen is as long as the page you are on, and only a faded slice of its edge is drawn beside it (nothing in it animates: its rings and bars are paused); the timeline's line does no work at all while Overview is scrolled | Auto: `HomePager.flow` (style rules), `useLineScroll.flow` (out of sight) ; Device |
| PERF-3 | Opening the timeline does not stall | Open the app, wait a moment, press Timeline | It is built while the app is idle, so the slide starts at once instead of stalling to make thirty days of rows | Auto: `HomePager.flow` |
| PERF-4 | The line draws cheaply | Scroll the timeline | Where everything is is measured once (and again when the list changes size), not at every frame; a frame reads only the scroll position; only the stretches and dates that changed are written; it stops asking for frames when settled | Auto: `useLineScroll.flow` |
| PERF-5 | Opening a day redraws two rows | Open a day, then another | Only the day that opens and the one that shuts are redrawn, and the line's drawings are not made again; a new expense redraws only the stretches next to its day | Auto: `Timeline.flow` |
| BIL-4 | Nothing to split | A month with no bills | The section is not shown | Auto: `Insights.bills.flow` |
| BIL-5 | Bills divided in the charts | Insights, Where it went, in a month with an EMI, recharges and electricity as well as other categories | In Bubbles, Donut and List the one Bills and utilities bubble, segment or bar is replaced by EMIs, Recharges, Utilities (and Insurance, Other bills where there are some), each with its own icon, share and amount, in shades of the Bills colour; the line under the heading says bills are divided | Auto: `billSplit.test`, `Insights.bills.flow`; Device |
| BIL-6 | Tapping a part | Tap the EMIs bubble | Activity opens on the category most of it was filed under | Auto: `Insights.bills.flow` |
| BIL-7 | Nothing to divide | A month where bills are only one thing (say only electricity) | Bills and utilities stays as one bubble, as before | Auto: `Insights.bills.flow`, `billSplit.test` |
| SUG-6 | Today's entries last | Log a merchant, reopen the form | It shows "Added earlier today" and sits last | Auto: `suggestions.test` |
| SUG-7 | Placement | Settings → Suggestions → Home / Off | Moves to Home or disappears everywhere, including the form | Auto: `settings.flow`, `AddSheet.test` |
| SUG-8 | Swipe row | Swipe the row above the bar | It scrolls smoothly, snapping to each chip | Device |

## 6. Home

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| HOM-1 | Spending total | Look at the big number | Equals money sent this month; received money isn't included | Auto: `Home.test` |
| HOM-2 | Comparison | With last month's data | "x% more/less than September", or "the same days in" mid-month | Auto: `Home.test`, `aggregates` tests |
| HOM-3 | Budget bar | Set a budget | A bar shows used / left, with words, not colour alone | Auto: `Home.test` |
| HOM-4 | Hide amounts | Tap the eye icon | Every amount becomes ₹••••. Tap again to show | Auto: `app.flow` |
| HOM-5 | Balance stays hidden | Open Home | The estimated balance is hidden until "Show balance" is tapped | Auto: `Home.test`, `components.test` |
| HOM-6 | Per account | With two accounts, show the balance | Each account's balance is listed | Auto: `components.test` |
| HOM-7 | Backup reminder | With 10+ entries and no backup | A card offers "Back up now" or "Later" | Auto: `parts.flow` |
| HOM-8 | Due now | With a recurring rule due | A card with Add and Skip for each; Add all when several | Auto: `parts.flow` |
| HOM-9 | Log nudge | After the reminder time with nothing logged | "Nothing logged today yet" with an Add button | Auto: `parts.flow` |
| HOM-10 | Latest | Look at the Latest list | The five newest, with See all | Auto: `Home.test` |
| HOM-11 | Day chart / Where it went | Tap a category bar | Opens Activity filtered to that category | Auto: `Home.test` |
| HOM-12 | Empty state | On a clean install | "Nothing logged yet." with tappable examples | Auto: `app.flow`, `Home.test` |
| HOM-13 | Recent spending | Look under the big number on the current month | Three figures: Today, Yesterday and Last 7 days, counting money sent only | Auto: `Home.test`, `aggregates.test`, `app.flow` |
| HOM-14 | Updates at once | Log an expense | Today and Last 7 days change straight away | Auto: `app.flow` |
| HOM-15 | Only for now | Switch to a past month | The strip is gone, because these are measured from today | Auto: `Home.test` |
| HOM-16 | Fits | View at 360 px with large amounts | Figures stay on one line (shortened, such as ₹1.2L) and never overlap | Device |
| HOM-17 | Swipe the bottom bar | On Home, swipe right along the bottom bar, then left | Right shows the Timeline (which is on the left) and left shows the Overview, the same as the tabs at the top; a swipe towards a page that is not there changes nothing; the tab under the finger is not pressed | Auto: `BottomNav.swipe.flow`, `HomePager.flow`, `homeTimeline.flow`; Device |
| HOM-18 | Swipe from another screen | On Insights, Activity or Settings, swipe the bottom bar right, then left | Home opens on the Timeline (right swipe) or the Overview (left swipe); the bar never swipes to Activity, Insights, Goals or Settings, which are for tapping; Home opened any other way starts on the Overview | Auto: `homeTimeline.flow`, `HomePager.flow` |
| HOM-19 | The spending graph | On Home, Overview, press the headline of the spending card ("Spent so far in November" and the amount; a round graph icon at the right of the amount shows it can be opened) | A sheet called Spending opens on Week, with Week, Month and Category to choose from: the last 7 days as seven columns, the oldest at the left, each with its amount above it and its weekday and date below, today in the full accent colour and today's date filled; a dashed line marks the average day; a line says what the 7 days came to and about how much a day, and how that is more or less than the 7 days before; the day pressed lifts and is read out underneath (today first), with a "See them" button that closes the sheet and opens that day's expenses (none for a day with nothing spent). The arrows go back a week at a time as far as the first expense (and forward again), the range shown as dates instead of "Last 7 days"; in a month that is over it is that month's last 7 days. | Auto: `SpendingGraphSheet.flow`, `week.test`; look by eye |
| HOM-20 | The month graph | In that sheet, press Month, then Week | Month shows the month's day by day chart (its average, budget line, each day's categories, and the sentences about the pattern); it is the only place the days are drawn, since Home has no Day by day section; Week brings the week back. The hide amounts button on the card is not part of the headline button | Auto: `SpendingGraphSheet.flow`; look by eye |
| HOM-21 | The category graph | In that sheet, press Category | The month cut into what it went on, under "Where November went": a ring in the categories' colours and under it each category with its icon, share and amount; pressing a piece or a name closes the sheet and opens that category's expenses in Activity; with nothing spent the month it says "Nothing spent in November yet." and draws nothing; Week brings the week back | Auto: `SpendingGraphSheet.flow`, `CategoryDonut.flow`; look by eye |

## 7. Month picker

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| MON-1 | Open | Tap the month name | A "Choose a month" sheet with 12 months | Auto: `pickers.flow` |
| MON-2 | Pick | Tap March | The screen shows March and the sheet closes | Auto: `pickers.flow`, `app.flow` |
| MON-3 | Future months | Look at later months | Greyed out; tapping does nothing | Auto: `pickers.flow` |
| MON-4 | Years | Use the year arrows | Back as far as your first entry; never past this year | Auto: `pickers.flow` |
| MON-5 | Dots | Look at months with entries | A dot marks them (on Insights, months with expenses) | Auto: `pickers.flow`, `Home.test` |
| MON-6 | Back to now | From another month tap "This month" | Returns to the current month | Auto: `pickers.flow` |
| MON-7 | Arrows | Tap ‹ and › | Steps one month, across a year boundary; › is off at this month | Auto: `pickers.flow` |
| MON-8 | Looks and feels | Open on a phone | The grid is easy to tap and reads clearly in both themes | Device |

## 8. Goals

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| GOL-1 | First goal | Tap Goals in the bottom bar; with no goals, tap Set a goal | The goals page opens, then the New goal form on top of it | Auto: `goals.flow`, `app.flow` |
| GOL-2 | Make a goal | Enter "Goa trip", 25,000, saved 5,000, a date | Appears under Goals with "₹5,000 saved of ₹25,000", 20%, and "₹20,000 to go" | Auto: `goals.flow`, `app.flow` |
| GOL-3 | Ideas | Tap "Emergency fund" | The name fills in | Auto: `goals.flow` |
| GOL-4 | Validation | Leave the name or cost empty, or enter a negative saved amount | A plain message; nothing is saved | Auto: `goals.flow` |
| GOL-5 | Time left and pace | Set a date three months out | "Due 28 Jan, 3 months left" and "Save ₹x a month to get there on time". Under about two months it says a week | Auto: `goals.test`, `GoalsOverview.test` |
| GOL-6 | Overdue | Set a past date | "Overdue by n days, was due 28 Oct" in red with a warning icon, and no savings suggestion | Auto: `goals.test`, `GoalsOverview.test` |
| GOL-7 | Add money | Tap Add money, enter 5,000 | The bar and amount update; a message offers Undo | Auto: `goals.flow`, `app.flow` |
| GOL-8 | Take out | Choose Take out, enter more than saved | Goes to zero, never negative; message says what actually came out | Auto: `goals.flow` |
| GOL-9 | Fill the rest | Tap "Fill the rest" then Add | Reaches the goal; "Goal reached: …" | Auto: `goals.flow` |
| GOL-10 | Reached | Fill a goal | Shows "Goal reached"; Add money and "to go" disappear | Auto: `GoalsOverview.test` |
| GOL-11 | No effect on balance | Add money to a goal | No transaction is created and no balance changes | Auto: `goals.flow` |
| GOL-12 | Edit | Tap a goal, change cost, remove the date | Saved | Auto: `goals.flow` |
| GOL-13 | Delete and undo | Delete a goal, tap Undo | It returns as the same goal | Auto: `goals.flow` |
| GOL-14 | Order | Make several, fill one | Goals still being saved first (soonest date first, undated next), then reached goals under their own "Reached" heading. Every goal is shown | Auto: `goals.test`, `GoalsOverview.test` |
| GOL-15 | In backups | Back up, clear data, restore | Goals return with what was saved | Auto: `importBackup.test`, `data.flow` |
| GOL-16 | Progress for screen readers | Use a screen reader on a goal | Reads "₹5,000 of ₹25,000 saved, 20%" | Auto: `goals.flow` |
| GOL-17 | Looks | Open the goals page with and without goals | A page of its own with a header that stays at the top (the title Goals, how many goals and how many are reached, New goal and Close), as Plan ahead has; the total card, then "In progress" and "Reached" in the title face; comfortable spacing in both themes; the page scrolls when there are many goals | Auto: `GoalsOverview.test`; Device |
| GOL-18 | Total saved | Make two goals and add money to one | A card shows a ring that fills as the money is saved with the percentage in it, the amount saved large beside it with "saved of" what it will cost, and two soft tiles (Still to go, or All saved; and Reached, 0 of 2), with "2 goals" under the title (and "1 reached" once one is reached); the figures are bold in the number face. Money saved past a target doesn't inflate the total | Auto: `goals.test`, `GoalsOverview.test`, `app.flow` |
| GOL-19 | Goals in the bottom bar | Look at the bottom bar, and the top of Home | The bar has Home, Activity, Insights and Goals (a flag), in four equal columns; Goals opens the goals page over the screen and is never marked as the current tab. The top of Home has the greeting and date at the left and a round Settings button at the right, above the month switcher; there is no Goals button there | Auto: `app.flow`, `HomeHeader.test`, `GoalsButton.test`, `BottomNav.test`, `Home.test` |
| GOL-21 | The button is like the others | Look at the bottom bar, with and without goals | Goals has a plain flag icon the same size and in the same pill as the Home, Activity and Insights icons, with no ring or number on it; a screen reader is told how many goals there are and how much is saved, updating at once | Auto: `GoalsButton.test`, `app.flow`. Also on device |
| GOL-22 | Glow once | Open the app; then go to Settings and back to Home | The Goals button in the bar gives one soft glow a moment after the app opens, then stays calm, on every screen | Auto (plays once per open): `goals.flow`, `app.flow`. **Device** (how it looks) |
| GOL-23 | Reduced motion | Turn on "reduce motion", open the app | No glow at all | Device |
| GOL-24 | Header fits | View Home at 360 px and at the largest text size | The date shortens before the Settings button is ever pushed off the screen; the button stays 44 px tall | Device |
| GOL-25 | Settings at the top | Open Home, Activity and Insights | Each has its name in the title face at the left of a bar at the top (Home: the greeting and date) and a round Settings button at the right; the bar has no Settings place; pressing the button opens Settings on its list of pages, with no place of the bar marked; Back or Home returns | Auto: `app.flow`, `ScreenBar.test`, `HomeHeader.test`, `BottomNav.test`, `settingsNav.flow`; Device |
| GOL-26 | A goal row | Look at a goal on the goals page | A small ring round a flag (a tick once reached) at the left, the name and "₹5,000 saved of ₹25,000" with the figures bold, the percentage at the right, a bar under it, then "₹20,000 to go", when it is due, and "Save ₹x a month to get there on time" with the figure bold, and an Add money button with a plus | Auto: `GoalsOverview.test`; Device |
| GOL-25 | What goal money is | Open the goals sheet, with and without goals | A line under the title says money added to a goal is a note to yourself and does not change the balance or spending | Auto: `GoalsOverview.test` |
| GOL-26 | How it works | Open the goals sheet with no goals | Three short steps: name it and say what it costs, pick a date and see how much to save, add money as you set it aside. They are gone once a goal exists | Auto: `GoalsOverview.test` |
| GOL-27 | Total at a glance | Make two goals and add money to one | Under the bar: "24% saved" on the left and "₹65,000 to go" on the right; "All saved" instead once every goal is reached | Auto: `GoalsOverview.test`, `app.flow` |
| GOL-28 | Each goal says where it stands | Look at a goal with a date, one without, one overdue | Always: name, "saved of", the percentage, "₹x to go". With a date: "Due 8 Nov, 9 days left" and "Save ₹x a week to get there on time". A chevron shows the card opens | Auto: `GoalsOverview.test`, `goals.test`. **Device** (spacing, tap area) |
| GOL-20 | Before any entries | On a clean install, tap Goals at the top right | The "Saving for something?" prompt works even with nothing logged | Auto: `app.flow`, `Home.test` |

## 9. Activity

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| ACT-1 | Grouped by day | Open Activity | Days labelled Today / Yesterday / date, each with a total | Auto: `activity.flow` |
| ACT-2 | Search | Type a merchant, note or category | Only matches; shows "n transactions: ₹x sent" | Auto: `activity.flow` |
| ACT-3 | Nothing matches | Search for nonsense | "Nothing matches." with Clear filters | Auto: `activity.flow` |
| ACT-4 | Category chip | Tap a chip, tap it again | Filters, then clears | Auto: `activity.flow` |
| ACT-5 | Type filter | Filters → Received | Only money received; the button shows "1 on" | Auto: `activity.flow` |
| ACT-6 | Amount and date | Set Smallest/Largest and dates | Only matching rows | Auto: `activity.flow` |
| ACT-7 | Clear filters | Tap Clear filters | Everything returns | Auto: `activity.flow` |
| ACT-8 | Show more | With over 80 rows | The first 80, then "Show more" | Auto: `activity.flow` |
| ACT-9 | Select several | Select, tap rows | Rows tick instead of opening; the count updates | Auto: `activity.flow` |
| ACT-10 | Bulk delete | Select rows, Delete | Moved to trash; Undo restores | Auto: `activity.flow` |
| ACT-11 | Bulk move | Select, Move to…, pick a category | Only expenses move; received money is refused with a message | Auto: `activity.flow` |
| ACT-12 | Swipe a row | Swipe a row left | Copy and Delete appear; Copy makes today's copy; Delete trashes it; both offer Undo | Auto (buttons): `activity.flow`. **Device** (the swipe) |
| ACT-13 | No swipe while selecting | In select mode, swipe | Nothing is revealed | Auto: `activity.flow` |
| ACT-14 | Row look | View rows | Avatar, merchant, category, time, amount; transfers read "Main to Cash" with no plus sign | Auto: `components.test`. Also on device |
| ACT-15 | Other currency row | View a USD entry | Shows $10 with "≈ ₹835" beneath, or "No USD rate set" | Auto: `components.test` |
| ACT-16 | Month view | Open Activity, under the search choose Month (the other choice, Transactions, is the list as it always was) | The transactions are replaced by one row for each month that has any, the latest first: the month ("This month" on the current one), what was spent in it as a big figure with a bar, and under it a sum in plain lines: Carried in from last month (when there was any), Salary (money received under Salary), Other money in (every other kind of money received), Had to spend (their total), Spent, and then what carries on to the next month ("Left so far, carries on to December" on this month, "Carries on to December" on a past one, "Nothing left to carry on" when it is 0), or "Over by" in red with a red bar when more was spent than there was; a line that is 0 is left out; the quick dates and Select are left out while the months show, and choosing Transactions brings the list back exactly as it was, dates and all; with a search, a category, a type or an amount chosen a month is only what matched (salary and other money in, spent, and how many transactions) and no longer says what it carried in or has left; tapping a month opens the Transactions list narrowed to that month, its dates shown as a filter that can be taken off; the choice is not offered until something is logged | Auto: `activity.month.flow`; look by eye |
| ACT-17 | Timeline | Open Activity (Transactions), tap Timeline beside Select, scroll down through two months; try a search or a category; switch to Month | A month heading sticks to the top while that month's days scroll, with what was spent in the whole month ("₹3,233 spent") and what came in ("+₹60,000 received"); each purchase has a thin bar and a figure under it, what the month had added up to by then (the newest at the top holds the whole month, the first of the month the least, and it starts again from nothing in the month before); money received and transfers have no figure; a search, category or amount narrows what is added up; rows read out the total so far; Timeline is off to begin with, goes off when tapped again, and is not offered in the Month view | Auto: `activity.timeline.flow`; look by eye |

## 10. Insights

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| INSI-1 | Money in and out | Open Insights with a salary logged, just under Money flow | A big green figure for what was saved ("You saved so far" while the month is open) and "out of ₹x you had"; one bar split into what was spent and what was saved; lines for Salary, Other money in (when there is any), Spent and Saved, with their amounts and share of what you had, adding to 100%. With more spent than you had: "You spent more than you had" in red, the bar is everything spent with the uncovered part red, and the last line is "Over by" | Auto: `KeptBar.flow`, `more.test`, `Insights.more` |
| INSI-2 | Salary of one month pays for the next | Receive a salary in October, spend only part of it, then open November | November's card has a line "Left from October" (what was not spent, carried forward) counted as money you had; the saved figure and shares use it; a month that went over carries nothing on; spending from before the first income was logged does not count against it | Auto: `carry.test`, `KeptBar.flow`; look by eye |
| INSI-3 | No salary logged yet | Open Insights for a month with expenses and no money in | Money in and out still shows, saying "No salary logged for <month> yet." and to type "salary 80000" in the box | Auto: `Insights.more`, `more.test` |
| INSI-4 | What was left from last month, and how this month used it | Open Insights, Money in and out, with money left from last month | The card opens on only that: "Left from October, on 31 October" with the amount, a bar of how much this month has used (in date order) and how much is left, and two lines: "Used in November (so far)" and "Still left" (or "Used up" with the day it ran out); with nothing left from last month the card is the whole-month picture (saved figure, bar, lines) as before; "Full view" opens: All of November (money in, spent, saved), where the spending came from (last month's money, this month's, more than you had), what last month's money paid for, and a month-by-month table of came in (with what was left from before), spent and carried on; "Hide full view" closes it | Auto: `breakdown.test`, `SpentFrom.flow`; look by eye |
| SAL-1 | Salary category | Type "salary 80000" or "october payroll 75000", or add money coming in named Salary | It is filed under the Salary category (other money in, like a refund or cashback, stays under Income); Salary and Income are never offered for expenses; an existing database gets Salary added once, and received money already named like a salary moves to it | Auto: `salary.test`, `migration.test`, `RuleSheet.flow` |
| SAL-2 | Mark received money as a salary | Add or edit a Received transaction (More options, or open one in Activity) | Under the amount, "Counts as" offers Salary and Other money in; a name that says salary picks Salary on its own, anything else Other money in, and a tap changes it; an entry already saved under Income can be changed to Salary and the change is kept; changing it offers to move earlier entries with the same name too | Auto: `AddSheet.flow`; look by eye |
| INSI-2 | Spent more than received | Spend more than you received | "₹x more than came in so far" | Auto: `more.test` |
| INSI-3 | Category limits | Set a limit for Transport | A meter shows the limit with words | Auto: `more.test`, `trends` tests |
| INSI-4 | Bigger than usual | Log one very large purchase | It's listed with "n times the usual" | Auto: `more.test`, `logic.test` |
| INSI-5 | Trends | With two months of data | Trends by category and a 12-month view | Auto: `more.test` |
| INSI-6 | First month | With one month only | No empty charts | Auto: `more.test`, `Insights.test` |
| INSI-7 | Show as table | Open "Show as table" under a chart | The same numbers as a table | Auto: `Insights.test` |
| INSI-8 | Charts by touch | Drag across the pace chart | Reads each day; arrow keys work on desktop | Device |
| INSI-9 | Colour | View in light and dark | Charts stay readable; colour never carries meaning alone | Device |

## 11. Settings

### 11.1 Appearance

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| DSP-1 | Theme | Choose System / Light / Dark | The app changes immediately and remembers it | Auto: `settings.flow`, `hooks.flow`. Also on device |
| DSP-2 | Text size | Choose Largest, then Small | The whole app scales; remembered | Auto: `settings.flow` |
| DSP-3 | Hide amounts | Switch on Hide amounts | Every amount on every tab is masked. **The page stays where it was and open sections stay open** | Auto: `app.flow` |
| DSP-4 | Number grouping | Choose Indian, then International | ₹1,00,000 versus ₹100,000 | Auto: `settings.flow`, `money.test` |
| DSP-5 | Masked before first paint | Turn on Hide amounts, reload | Amounts are never visible, even for a moment | Device |
| DSP-6 | System theme | Set the phone to dark with System chosen | The app follows | Device |

### 11.2 Currency and exchange rates

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| CUR-1 | Main currency | Tap Main currency, search, pick one | Saved; list shows code with name | Auto: `settings.flow` |
| CUR-2 | Add a currency | Tap Add a currency, pick EUR | A row "1 EUR = ___ INR" appears | Auto: `settings.flow` |
| CUR-3 | Save a rate | Type 90.5 and leave the field | "EUR rate saved" | Auto: `settings.flow` |
| CUR-4 | Remove a rate | Empty the field and leave it | The rate is removed | Auto: `settings.flow` |
| CUR-5 | Bad rate | Enter abc, 0 or -3 | The field is marked; nothing saved | Auto: `settings.flow` |
| CUR-6 | Rate needed | Log a USD entry with no rate | "Rate needed" warning until you set one | Auto: `settings.flow` |
| CUR-7 | Totals convert | Set the rate | Totals and charts include the entry at that rate | Auto: `buildLedger.test` |

### 11.3 Budgets

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| BUD-1 | Overall budget | Enter 30,000, Save | "Budget saved"; status shows On | Auto: `settings.flow` |
| BUD-2 | Invalid | Enter nothing, 0, -5 or text | "Enter a budget above 0, or use Remove budget." | Auto: `settings.flow` |
| BUD-3 | Remove | Tap Remove budget | Cleared | Auto: `settings.flow` |
| BUD-4 | Category limit | Limits by category → type 2500 → leave field | "Groceries limit saved" | Auto: `settings.flow` |
| BUD-5 | Clear a limit | Empty it and leave | "limit removed" | Auto: `settings.flow` |

### 11.4 Accounts

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| ACC-1 | Add | Type "Cash", Add | Listed | Auto: `settings.flow` |
| ACC-2 | Blank name | Add with nothing | "Give the account a name" | Auto: `settings.flow` |
| ACC-3 | Balance | Edit Main, enter 5,000 | The estimate becomes 5,000, counting entries already logged | Auto: `settings.flow` |
| ACC-4 | Privacy | Reopen the account | The balance box is empty; only "Saved. For privacy it isn't shown here." | Auto: `settings.flow` |
| ACC-5 | Negative balance | Enter -250 | Accepted | Auto: `settings.flow` |
| ACC-6 | Rename / archive | Rename, then Archive | Saved; archived accounts leave the pickers | Auto: `settings.flow` |
| ACC-7 | Delete unused | Delete an account with no entries | Asks to confirm, then deletes | Auto: `settings.flow` |
| ACC-8 | Delete used | Delete an account with entries | Refused: "Archive it instead." | Auto: `settings.flow` |

### 11.5 Recurring

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| REC-1 | List and pause | View a rule; switch Active off | Shows "Paused" and stops appearing as due | Auto: `settings.flow` |
| REC-2 | Delete | Delete a rule | Asks to confirm; entries already added stay | Auto: `settings.flow` |
| REC-3 | Found in history | Log the same merchant and amount in 3 months in a row | "Found in your history" with Repeat monthly | Auto: `settings.flow`, `logic.test` |
| REC-4 | Due now | Let a rule come due | Home offers Add / Skip; Add makes the entry and moves the date on | Auto: `parts.flow`, `recurringOps.test` |
| REC-5 | Catch up | Leave a rule for three months | "(3 due)"; Add does one at a time, Add all does the rest | Auto: `parts.flow` |
| REC-6 | Undo | Undo an Add or Skip | The entry is removed and the due date restored | Auto: `parts.flow` |

### 11.6 Reminders

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| REM-1 | Switch on | Turn on "Remind me to log" | A time field appears | Auto: `settings.flow` |
| REM-2 | Set the time | Tap the time, choose 8, 30, Set time | The field shows 8:30 (or 20:30); nothing changes until Set time | Auto: `settings.flow`, `pickers.flow` |
| REM-3 | Time picker | Check midnight and noon | 12 AM is 00:00, 12 PM is 12:00; a 24-hour phone shows 00–23 | Auto: `pickers.flow`, `timeParts.test` |
| REM-4 | Close without setting | Open the picker, change, close | The time is unchanged | Auto: `pickers.flow` |
| REM-5 | Permission | Tap Allow notifications | The phone's prompt appears only now, after the tap | Auto (only on tap): `settings.flow`. **Device** (the prompt) |
| REM-6 | Reminder arrives (app open) | After the time, with nothing logged | The nudge card shows on Home; a notification if allowed; once a day | Auto: `parts.flow`. **Device** (the notification) |
| REM-7 | Reminder arrives (app closed) | Close the app on Android Chrome | A notification may arrive; the phone decides when | **Device**. iPhone does not wake the app |
| REM-8 | Badge | With something due | A number shows on the app icon where supported | Auto (calls): `parts.flow`. **Device** |
| REM-9 | Budget alerts | Cross 80%, then 100% | One message each, once per month per budget; none for spending already past when the app opened | Auto: `parts.flow`, `logic.test` |
| REM-10 | Tap a notification | Tap one | The app opens | Device |

### 11.7 Location

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| LOC-1 | Turn on | Switch on, allow in the prompt | "Location will be saved with new transactions" | Auto: `settings.flow`. **Device** (prompt) |
| LOC-2 | Blocked | Deny in the prompt | A clear message; it stays off | Auto: `settings.flow` |
| LOC-3 | Saved with entries | Add an entry | Edit it: "Added at this location" with View map and Remove | Auto: `location.test`. Also on device |
| LOC-4 | Remove all | Tap Remove location from n transactions | After confirming, places are removed | Auto: `settings.flow` |
| LOC-5 | Never slows saving | Add an entry with a slow GPS | The entry saves at once; the place is added when it arrives | Auto: `location.test` |
| LOC-6 | A fresh position | Move to a new place and add an entry (chat bar or the form) | The saved place is where you are now, never a position the phone worked out minutes ago | Auto: `location.test`. Check on device |
| LOC-7 | Only while entering | Open the app, switch to another app and back, open and close the add form | The position is read when an entry is saved and when the add form opens, and at no other time: not at launch, not on returning to the app, not when the form shuts | Auto: `useNearby.flow`. Check on device |
| LOC-8 | Nothing kept | Open the add form, close it, open it again | Nearby suggestions never use the last position: it is dropped when the form shuts and read again when it opens | Auto: `useNearby.flow` |

### 11.8 Updates

See INS-4 to INS-8.

## 12. Your data

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| DAT-1 | Back up | On the Settings page, tap Back up now | The phone's share sheet opens (Files, Drive, WhatsApp). The message says "Backup shared" | Auto (file contents): `data.flow`. **Device** (the share sheet) |
| DAT-2 | Closing the sheet | Close the share sheet | Not recorded as a backup | Auto: `data.flow` |
| DAT-3 | Download fallback | On desktop | The file downloads | Auto: `data.flow` |
| DAT-4 | File contents | Open the JSON | Version 2, entries (not trashed), accounts, categories, goals, rates | Auto: `data.flow`, `importBackup.test` |
| DAT-5 | Export | Export transactions | A CSV with a header and one row per entry | Auto: `data.flow`, `exporters.test` |
| DAT-6 | Both off when empty | With no entries | Back up now and Export are dimmed | Auto: `data.flow` |
| DAT-7 | Restore: preview | Choose a backup file | Shows the file name and "n transactions in this file, m new" before changing anything | Auto: `data.flow` |
| DAT-8 | Add what's missing | Tap it | Adds only missing entries; "Restored n transactions" | Auto: `data.flow` |
| DAT-9 | Restore twice | Restore the same file again | "none of them new"; nothing duplicated | Auto: `data.flow`, `importBackup.test` |
| DAT-10 | Replace everything | Tap Replace everything | Asks to confirm; then matches the file | Auto: `data.flow` |
| DAT-11 | Bad file | Choose a text file, a wrong-shaped file, a newer-version file | A plain message each; nothing changes | Auto: `data.flow`, `importBackup.test` |
| DAT-12 | Huge file | Choose a file over 25 MB | "That file is too large to be a backup." | Auto: `data.flow` |
| DAT-13 | Old backup | Restore a version-1 backup | Works; the old single balance goes to the first account | Auto: `importBackup.test` |
| DAT-14 | Recently deleted | Delete an entry | Listed with "n days left"; Restore brings it back | Auto: `data.flow`, `trash.test` |
| DAT-15 | Delete for good / empty | Delete one, then Empty the trash | Asks to confirm for emptying; non-deleted entries are untouched | Auto: `data.flow` |
| DAT-16 | 30 days | Leave a deleted entry for over 30 days | It is removed for good when the app opens | Auto: `trash.test` |
| DAT-17 | Last backup date | After a backup | Settings shows "Last backup today" | Auto: `data.flow` |
| DAT-18 | Backup reminder | See HOM-7 | Reappears after 30 days; "Later" waits 7 days | Auto: `backupState.test`, `parts.flow` |
| DAT-19 | Backup and restore only on the Settings page | Open Settings, then Privacy and data | Back up now and Restore from a backup are in the card at the top of Settings; Privacy and data has only the export and Recently deleted | Auto: `Settings`, `data.flow` |

## 13. App lock

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| LCK-1 | Turn on | Set a PIN of 4 to 8 digits twice | "App lock is on"; stays unlocked for now | Auto: `security.flow` |
| LCK-2 | Bad PIN | Too short, or two different | "Use 4 to 8 digits." / "The two PINs don't match." | Auto: `security.flow` |
| LCK-3 | Digits only | Type letters | Ignored | Auto: `security.flow` |
| LCK-4 | PIN keyboard | Tap the PIN box on a phone | A number keypad appears | **Device** |
| LCK-5 | Lock now | Tap Lock now | Only the PIN screen shows; nothing else is on screen | Auto: `security.flow`, `app.flow` |
| LCK-6 | Unlock | Type the PIN | Unlocks as soon as the last digit is typed | Auto: `security.flow`, `app.flow` |
| LCK-7 | Wrong PIN | Type a wrong PIN | "Wrong PIN. 4 tries left before a short wait." | Auto: `security.flow` |
| LCK-8 | Lockout | Five wrong tries | "Too many wrong tries. Try again in n seconds."; the box is off; even the right PIN is refused until the wait ends | Auto: `security.flow`, `lock.test` |
| LCK-9 | Locks on leaving | Switch to another app for longer than the chosen time | The lock screen shows on return | Auto (logic): `lock.test`. **Device** |
| LCK-10 | Timing option | Choose Right away / After 1 minute / After 5 minutes | Saved; behaves as chosen | Auto: `security.flow` |
| LCK-11 | Change PIN | Needs the current PIN | Wrong current PIN is refused; the new one works | Auto: `security.flow` |
| LCK-12 | Turn off | Needs the current PIN | Refused if wrong; works if right | Auto: `security.flow` |
| LCK-13 | Forgot PIN | Open "Forgot your PIN?" | Explains it can't be recovered; Erase all stays off until ERASE is typed | Auto: `security.flow`. **Device** (the erase itself) |
| LCK-14 | Not encryption | Read the Settings note | Says it keeps others out of the app but does not scramble stored data | Auto: `more.test` |
| LCK-15 | Locked at first paint | Lock the app, close it, reopen | The PIN screen shows straight away, with no flash of the app | Device |

## 14. Upgrade and storage

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| MIG-1 | v1 to now | Open a database from the first release | Categories merged, no entry lost | Auto: `migration.test` |
| MIG-2 | Accounts | Open a v3 database with a balance | It becomes the first account's balance | Auto: `migration.test` |
| MIG-3 | Goals | Open a v4 database | Everything intact; Goals empty | Auto: `goals.test` |
| MIG-4 | Storage kept | After heavy use | The browser doesn't clear the data (persistent storage requested) | Device |
| MIG-5 | iPhone separate storage | Use Safari, then the Home Screen app | They hold separate data; back up and restore to move | Device |

## 15. Accessibility

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| A11Y-1 | Screen reader names | Use TalkBack or VoiceOver on buttons and fields | Every control has a clear name (e.g. "Add money to Goa trip") | Auto: queries by name across all flow tests. Also on device |
| A11Y-2 | Keyboard | Tab through Home, the Add form and Settings on desktop | Every control is reachable; focus is visible; Escape closes sheets | Device |
| A11Y-3 | Touch size | Tap small controls | All tap targets are at least 44 px | Device |
| A11Y-4 | Colour | Check status with colour removed | Status is also stated in words and icons | Device |
| A11Y-5 | Reduce motion | Turn on "reduce motion" | Slides, pops and shakes are skipped | Device |
| A11Y-6 | Large text | Set the phone and the app text to largest | Nothing is cut off or overlaps | Device |
| A11Y-7 | Contrast | Check text on cards in both themes | Readable | Device |

## 16. Layout and feel

| ID | Check | Steps | Expected | Auto |
|---|---|---|---|---|
| VIS-1 | Safe areas | On a phone with a notch and home bar | Nothing sits under them; the bottom bar clears the home indicator | Device |
| VIS-2 | Tab slide | Switch tabs | A short directional slide (instant with reduce motion) | Device |
| VIS-3 | Sheets | Open and close the Add form and pickers | They rise from the bottom and the page behind doesn't scroll | Device |
| VIS-4 | No sideways scroll | Use every screen at 360 px, especially Settings | No screen scrolls, drifts or slides sideways, however you swipe | Auto (the rule that stops it): `app.flow`. **Device** (the feel) |
| VIS-8 | Four places | Look at the bottom bar at 360 px | Home, Activity, Insights and Goals fit with readable labels and 44 px tap targets | Auto: `BottomNav.test`. **Device** |
| VIS-9 | Numbers count up | Open the app; then log an expense; then switch month | The big number, Today / Yesterday / Last 7 days, Sent and Received count up to their value in under a second and land exactly on it. They count again only when the figure changes, not each time you return to Home. No decimals flicker while counting | Auto: `motion.flow`. **Device** (how it feels) |
| VIS-10 | Reduce motion | Turn on "reduce motion", open the app | Every figure shows its final value at once; the budget bar is simply there | Auto: `motion.flow`. Also on device |
| VIS-11 | Budget bar wipes in | Set a budget, open the app, go to Settings and back | The bar wipes in from the left once when the app opens, not when you come back to Home | Auto: `Meter.flow`. **Device** |
| VIS-12 | Typeface | Look at every screen, including the ₹ and other currency signs | Manrope everywhere, digits line up in columns, no missing-glyph boxes; the same with no network | Auto: `fonts.test`. **Device** |
| VIS-13 | Hidden amounts while counting | Turn on Hide amounts | Amounts stay hidden (₹••••); nothing counts up in view | Auto: `Home.test`, `app.flow` |
| VIS-5 | Dark and light | View every screen in both | No white flashes, no unreadable text | Device |
| VIS-6 | Rotate | Rotate the phone | Layout stays usable | Device |
| VIS-7 | Speed | Scroll Activity with 1,000+ entries | Smooth; typing in search stays responsive | Device |
| VIS-14 | Even card edges | In dark mode, open Activity and look at the edge of each day's card (top, sides, bottom, corners) | The same fine edge all the way round, with no brighter line along the top or corners only | Auto: `TxRow` (the edge is drawn inside the card, where the per-day clipping cannot cut it); look by eye |

---

## Not covered, on purpose

- **Notifications when the app is fully closed** need a server. Without one, an Android phone may wake the app now and then and an iPhone will not; the in-app nudge and the icon badge still work.
- **Translations:** the app is in English only.
- **Encryption of stored data:** the PIN lock is a screen lock, not encryption.

## Running the automated tests

```
npm test                       run everything (about 40 seconds)
npx vitest run --coverage      run with a coverage report
npx vitest run src/ui          run one folder
```

## Audit fixes

Cases added after the full review in [AUDIT.md](AUDIT.md). "Auto" names the test file that proves it.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| AUD-1 | Indian amounts | Type "2 lakh rent", "1.5 lakh", "10 lac", "1 crore", "2L", "1cr", "12,34,567 rent" | The full amount is saved, and the word is not left in the merchant | Auto: `localParser.more` |
| AUD-2 | Currency marks | Type "Rs.99 chai", "450/- lunch", "450rs lunch", "₹450lunch", "coffee .5" | Read correctly | Auto: `localParser.more` |
| AUD-3 | Dates in the sentence | Type "on 5th dinner 400", "coffee 120 on 28 oct", "12/03 dinner 800", "uber 230 mon", "18k rent last month" | Filed on that day; the date words are not in the merchant | Auto: `localParser.more` |
| AUD-4 | Several numbers | Type "2 coffees 100", "iphone 12 pro 79900", "dinner for 4 1200" | The price is the amount, not the quantity or model | Auto: `localParser.more` |
| AUD-5 | Two entries with "and" | Type "coffee 120 and lunch 340"; "coffee 120, lunch 340 yesterday" | Two entries; the trailing day covers both | Auto: `localParser.more` |
| AUD-6 | Money in or out | "got 500 from Ravi" is received; "maid salary 8000", "income tax 5000 paid" are spent | As described | Auto: `localParser.more` |
| AUD-7 | Currency typed | Type "$5 coffee" | Saved as 5 USD, and the message shows $5 | Auto: `localParser.more`, `app.flow` |
| AUD-8 | The message names the day | Type "Uber 230 yesterday" | "Added ₹230 to Transport, yesterday" | Auto: `app.flow`, `localParser.more` |
| AUD-9 | Too-large amounts | Type 99999999999999999999 | Refused; a backup can always be read back | Auto: `localParser.more`, `currencySetting` |
| AUD-10 | Damaged backup | Restore a file with a made-up currency, a day like 2026-13-45, a huge amount or a strange colour | Refused with a plain message, or the colour replaced; the app is never left unusable | Auto: `importBackup` |
| AUD-11 | Bad saved currency | A saved currency that is not a currency | The app falls back to rupees; if anything else breaks it shows "Something went wrong" with Reload, never a blank page | Auto: `currencySetting`, `useLedger.flow`, `ErrorBoundary.flow` |
| AUD-12 | Restore and the trash | Delete a transaction, restore the same backup (merge) | It comes back, not skipped; two identical lines in a file without times both count | Auto: `importBackup` |
| AUD-13 | Recurring added twice | Tap Add twice, or Add then Add all | One occurrence is added | Auto: `recurringOps` |
| AUD-14 | Rent on the 31st | A monthly rule made for the 31st, applied month after month | 31 Jan, 28 Feb, 31 Mar, 30 Apr, 31 May | Auto: `recurringOps` |
| AUD-15 | Double tap on Add | Tap Add twice in the same instant | Saved once | Auto: `AddSheet.flow` (fails without the guard) |
| AUD-16 | Undo of a chat entry | Add by typing, then Undo | Gone; not left in Recently deleted | Auto: `app.flow`, `trash` |
| AUD-17 | Bulk delete | Delete a selection that includes something already in the trash | Only the live rows are deleted, and Undo does not bring back the old one | Auto: `trash` |
| AUD-18 | Quick dates in Activity | On the row beside Filters and Select (it scrolls sideways when narrow), tap This month, Last month, Last 30 days, Any time | The list narrows to that range, and the chip shows pressed | Auto: `activity.flow`, `filters` |
| AUD-19 | Month carried from Home | Tap a category bar on Home while viewing a month | Activity opens on that category and that month; leaving and coming back starts fresh | Auto: `app.flow` |
| AUD-20 | Filters in use | Turn on any filter | A chip names it and removes it; "Clear search and filters" clears everything | Auto: `activity.flow` |
| AUD-21 | Day totals | More than 80 rows in one day | The day's total counts all of them; "Showing 80 of 85" says how many are out of view | Auto: `activity.flow` |
| AUD-22 | Search | Type words in any order, an amount, or an account name | Matches; "No transactions match “…”" names the search | Auto: `activity.flow`, `filters` |
| AUD-23 | Selection and filters | Select rows, then narrow the list | Only what is still showing counts and is deleted; Select all picks what is showing | Auto: `activity.flow` |
| AUD-24 | Move can be undone | Move a mix of spent and received to a category | Only spending moves, the message says what was left, and Undo puts the categories back | Auto: `activity.flow` |
| AUD-25 | Insights headline | Open Insights | "You spent ₹X in October", then what the biggest part was | Auto: `Insights.more` |
| AUD-26 | Empty month | Open a month with no expenses when others have some | "No expenses logged in October" and a button to the latest month with data | Auto: `Insights.more` |
| AUD-27 | Trends are fair | A person with two months of use | No "+400%"; the change appears only with two earlier months, and not at all while the month is in progress | Auto: `trends.more` |
| AUD-28 | Where it went, first | Open Insights | It sits right after the first numbers, and tapping a row opens those expenses for that month | Auto: `Insights.more`, `app.flow` |
| AUD-29 | Chart edges | View a 30-day month against a 31-day one | The grey line stays inside the chart | Auto: `PaceChart` |
| AUD-30 | Settings layout | Open Settings | Five headings (Your data and privacy, Money, Automatic, Appearance, More), a jump bar, and More folded away; it opens by itself when an update is waiting | Auto: `Settings` |
| AUD-31 | Currency change | Change the main currency with transactions present | A question first that says what will happen | Auto: `settings.flow` |
| AUD-32 | Message that waits | Hover or focus a message with Undo | It stays while you are on it, and leaves 3 seconds after; with an Undo it stays 9 seconds | Auto: `toast.flow` |
| AUD-33 | Screen titles | Switch tabs | The browser title names the screen | Auto: `app.flow` |
| AUD-34 | Loading | Open the app on slow storage | A grey outline of the page, never a blank page or "nothing here yet" | Auto: `ScreenSkeleton` |
| AUD-35 | Contrast | Every text, control edge, warning and category colour in light and dark | Text 4.5:1, edges and bars 3:1 | Auto: `contrast` |
| AUD-36 | Backup reminder | Say Later three times; look at an old month | A week, then a month, then three months; never shown on an old month | Auto: `backupSnooze`, `app.flow` |
| AUD-37 | Spreadsheet export | Export CSV and open it in Excel | ₹ and accented names read correctly | Auto: `exporters`. **Device** |
| AUD-38 | Looks | Look at the new Activity chips, Settings jump bar and skeleton at 360 px, both themes | Nothing clipped; readable | **Device** |
| AUD-39 | Tap a figure on Home | Tap Today, Yesterday or Last 7 days under the big number | Activity opens on the spending behind that figure for that day or week, with chips such as "Today" and "Spent" that take the filter off; a day with nothing spent is plain text, not a button; coming back later starts fresh | Auto: `app.flow`, `Home`, `activity.flow`, `filters` |

## Upcoming payments

Loans, UPI AutoPay, subscriptions, bills and salary: what is due, when, and whether the balance covers it.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| UPC-1 | Invitation | Open Home with nothing set up | One quiet line, "Track loans, auto-payments and salary", opens the upcoming payments. It is not shown while looking at an old month | Auto: `PlanAhead.flow`, `app.flow` |
| UPC-2 | Add a loan | From the sheet tap Add, name it "Home loan", amount 12,500, type Loan EMI, date | It is saved with its type, and the day of the month it keeps to; the sheet lists it "In 6 days" and Home shows it | Auto: `RuleSheet.flow`, `app.flow` |
| UPC-3 | Weekly and money in | Choose Every week; choose Coming in | Repeats weekly; money in is filed under Income with the type "Salary or income" | Auto: `RuleSheet.flow` |
| UPC-4 | Which account | With two accounts, choose HDFC | The payment is checked against HDFC. With one account there is no question | Auto: `RuleSheet.flow` |
| UPC-5 | Mistakes | Leave out the name, amount or date; type 12abc | A plain message beside a warning icon; nothing is saved | Auto: `RuleSheet.flow` |
| UPC-6 | Change, pause, delete | Open a payment, change its amount or date; pause it; delete it | Saved; a paused one is left out of what is coming and listed under Paused; delete asks first and a no keeps it | Auto: `RuleSheet.flow`, `UpcomingSheet.flow` |
| UPC-7 | The schedule | Open Upcoming payments with a loan, a UPI AutoPay and a salary | Date order; each row says its type, how many days away ("Today", "Tomorrow", "In 6 days"), and the amount, with money in marked + | Auto: `UpcomingSheet.flow`, `upcoming` |
| UPC-8 | Weekly and month-end | A weekly payment; a monthly one for the 31st | The weekly one repeats through the window; the 31st one returns to the 31st after a short month | Auto: `upcoming` |
| UPC-9 | Look ahead | Choose 30, 60 or 90 days | The list and the totals follow; a monthly payment appears again | Auto: `UpcomingSheet.flow` |
| UPC-10 | Late payments | A payment whose date has passed and was not added | Shown first as "Overdue by 2 days" with a warning icon, and counted from today | Auto: `UpcomingSheet.flow`, `upcoming` |
| UPC-11 | This month | Look at the summary | What is still to go out and come in this month, how many payments are left, or "Nothing else is due this month" | Auto: `UpcomingSheet.flow`, `upcoming` |
| UPC-12 | Is it enough? | Balance higher than what is coming; lower; salary arriving before the payment | "Your balance covers these payments" with how low it gets; or "short by ₹X from 5 Nov. Add at least ₹X"; a salary that arrives first counts | Auto: `UpcomingSheet.flow`, `UpcomingCard.flow`, `upcoming` |
| UPC-13 | Same day | A payment and money in on the same day | The payment is counted first, so a warning is never missed | Auto: `upcoming` |
| UPC-14 | Each account | Several accounts, each with a balance set | One line per account that has payments: enough, or short by how much; "move or add money" when one is short | Auto: `UpcomingSheet.flow`, `upcoming` |
| UPC-15 | No balance set | Open it before ever setting a balance | No claim of a shortage (the estimate would start at zero); it says to set the balance | Auto: `UpcomingSheet.flow`, `PlanAhead.flow` |
| UPC-16 | Another currency | A payment in USD with and without a rate | Converted when there is a rate; counted at face value with a plain warning when there is not | Auto: `UpcomingSheet.flow`, `upcoming` |
| UPC-17 | In a backup | Back up and restore | The type and the day of the month come back; an unknown type is refused; older files still load | Auto: `importBackup` |
| UPC-18 | From Settings | Settings, Automatic, Recurring | A button leads to the upcoming payments | Auto: `Settings` |
| UPC-19 | Looks | View the sheet and card at 360 px and the largest text, both themes | Nothing clipped; amounts stay on one line; the warning reads clearly | **Device** |

## Home redesign

Home answers four questions in order: where do I stand, am I doing okay, where did it go, what can I improve.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| HR-1 | The order | Open Home with a budget, a goal and a regular payment | Greeting, month, then one spending overview, then cash flow, what is coming up, suggestions, the day-by-day chart, recent transactions, where it went, one insight, and goals | Auto: `Home` |
| HR-2 | Greeting | Open Home in the morning, afternoon and evening | "Good morning" until noon, "Good afternoon" until five, "Good evening" after, with the full date beneath; a screen reader hears "Home" first | Auto: `HomeHeader`, `app.flow` |
| HR-3 | One headline number | Look at the overview | "Spent so far in October" and one number, 36 to 40 px, not larger; under it one short row, no sentences: a pill with the arrow and "12% vs Sep" (red if more, green if less; "Same as Sep" when equal; a screen reader is told "12% more than the same days in September") and, at the right, "₹453 a day". No count of expenses. | Auto: `SpendingOverview` |
| HR-4 | The budget | With and without a budget | Without: "Your budget. Set a monthly budget to see how much you have left." and a Set budget button, as its own block lower down, after the cash flow and the payments coming up, not inside the spending card. With: one bar under the amount and, on the line under it, where that leaves you ("₹29,320 left", "Over budget by ₹2,000") with a small flag and the budget (₹30,000) at the right, no sentence of its own | Auto: `SpendingOverview`, `Meter.flow` |
| HR-5 | Compact days | Look under the budget | Today, Yesterday and Last 7 days as one quiet row, divided by thin lines, that does not compete with the headline; each with something behind it opens those transactions; a day with nothing is plain text | Auto: `SpendingOverview`, `app.flow` |
| HR-5a | The summary card, plain | Open Home with a budget set, then with none | The card is the amount in big type; with a budget, one plain bar of how much is used (green, amber near the limit, red once over it) and where that leaves you in words (₹29,320 left, Close to the limit, Over budget by ₹400); one line under it, Budget ₹30,000 · 2 expenses · about ₹24 a day (without the Budget part when there is none); the comparison with last month; then the quiet row of recent days. No half circle, and no boxes. Plan ahead is a card of its own below | Auto: `SpendingOverview.test`, `Meter.flow` |
| HR-6 | Cash flow | Look below the overview | What was received (green) and the estimated balance side by side in one card; the balance stays hidden until Show balance | Auto: `WalletPanel`, `Home` |
| HR-7 | Recent transactions and the money flow | Scroll Home | There is no list of recent transactions and no ribbon of where the money flows on Home: under Goals are two icon buttons side by side, "Recent transactions" (the Activity icon) which opens Activity, and "Where the money flows" (the Insights icon) which opens Insights, whose first section is the money flow; they come after Where it went, which now sits right under the spending card ; the "Understand your spending" card is the very last thing on the page, under them | Auto: `Home`, `Home.test`, `app.flow` |
| HR-8 | One real insight | Look near the bottom | "Understand your spending" with a true statement from the month's transactions, such as the biggest category's share, and a button to Insights; nothing when nothing was spent | Auto: `InsightCard`, `app.flow` |
| HR-9 | Goals with context | Have a goal | A Goals block with the nearest goal, what is saved of what it costs, a progress bar in amber, what is left or how long, and how many more goals; the header button keeps its ring but not a bare percentage; no block when there are no goals | Auto: `GoalsSummary`, `GoalsButton`, `Home` |
| HR-10 | Soft dark theme | Use the app in dark mode at night | A charcoal page with lighter cards and off-white text, not black on bright white; every text, edge and colour still passes the contrast check | Auto: `contrast`. **Device** (how it feels) |

## The back button

On a phone, back moves back through the app instead of leaving it. It leaves the app only from Home with nothing open.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| BAK-1 | From a tab | Open Activity, Insights or Settings, then press back | You are on Home, not out of the app | Auto: `backButton.flow`. **Device** |
| BAK-2 | From Home | On Home with nothing open, press back | The phone leaves the app as it always did | Auto: `backButton.flow`. **Device** |
| BAK-3 | Tab to tab | Home, then Activity, then Insights; press back | One press goes to Home | Auto: `backButton.flow` |
| BAK-4 | A sheet | Open the goals, the add form, upcoming payments, a picker or the month list; press back | Only that closes; you stay where you were | Auto: `backButton.flow`, `backStack.flow` |
| BAK-5 | Sheet in a sheet | Open Goals, then New goal on top; press back twice | The first press closes New goal, the second closes Goals | Auto: `backButton.flow` |
| BAK-6 | A list in the form | Open the add form, then the Currency list; press back | The list closes and the form stays | Auto: `backButton.flow` |
| BAK-7 | In Activity | Open the filters, or select mode; press back | That closes first; a second press goes to Home | Auto: `backButton.flow` |
| BAK-8 | Closed another way | Close something with its Close button, Escape, or the tab bar | Nothing is left behind: the next back press is not wasted | Auto: `backStack.flow`, `backButton.flow` |
| BAK-9 | Many times | Open and close a sheet again and again | Back does not pile up or need extra presses | Auto: `backStack.flow`, `backButton.flow` |
| BAK-10 | After a reload | Reload the page while a sheet is open, then press back | The first press is not wasted | Auto: `backStack.flow`. **Device** |

## The pop-up

The message that confirms what was just done drops in from the top like an island, and shows which category the money went to.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| POP-1 | Where it went | Type "450 lunch at Cafe", "1200 groceries", "230 uber", "999 electricity", "600 pharmacy", "500 netflix", "1500 amazon", "20 something" | The pop-up shows that category's icon (fork and knife, cart, car, bolt, heart, ticket, bag, tag) and says "Added ₹… to …" | Auto: `toastIcons.flow`, `categoryIcon` |
| POP-2 | The category's colour | Add something to a category | The icon sits in a bubble tinted with that category's own colour | Auto: `toastIcons.flow`. **Device** |
| POP-3 | Money in, several, delete, copy | Type "Salary 80,000"; "coffee 120, lunch 340"; delete a transaction; copy one | An arrow in (green), a list, a bin, two sheets | Auto: `toastIcons.flow`, `AddSheet.toast.flow` |
| POP-4 | From the add form | Save a transaction from the form | The same icon and colour as typing it; a swap icon for a transfer; an arrow in for money received | Auto: `AddSheet.toast.flow` |
| POP-5 | Brief | Watch how long it stays | About 3 seconds; 4.5 with an Undo; it shrinks away rather than just vanishing | Auto: `toast.flow`. **Device** |
| POP-6 | Opening motion | Add something | It starts as just the icon, opens out to show the words, the icon pops in with a little bounce, and the words fade in a moment later | **Device** |
| POP-7 | Pausing | Hold a finger on it, or focus Undo | It stays while held and goes about 2 seconds after; a finger landing while it shrinks brings it back | Auto: `toast.flow` |
| POP-8 | Less motion | Turn on "reduce motion" | It just appears and disappears, with no opening, bounce or shrink | Auto: `toast.flow`, `contrast` |
| POP-9 | Readable | View it in light and dark | Text is easy to read on the pill; the pill stands out from the page | Auto: `contrast`. **Device** |
| POP-10 | Safe areas | On a phone with a notch | It sits below the notch, not under it | **Device** |

## Spending pace

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| PAC-1 | At rest: last month in full | Spend only at the end of one month, then open Insights early in the next | "November (so far)" beside "October (whole month)" with October's real total, never the zero of its first day, and a line such as "22% of what October came to in all" (or "₹X more than October came to in all", "Level with…", "October had no spending.") | Auto: `PaceChart.flow`, `PaceChart.previous` |
| PAC-2 | Pointing at a day | Touch, drag or use the arrow keys on the chart | It switches to the same day of both months ("Day 1", "October ₹0", "₹2,794 more than October") and still says "October came to ₹12,520 in all."; letting go returns to the whole-month view | Auto: `PaceChart.flow` |
| PAC-3 | The last day counts | Spend on the 31st of a 31-day month, then look at the next month (30 days) | Last month's line and total include the 31st; the chart is as wide as the longer month and this month stops where it is up to | Auto: `PaceChart.previous` |
| PAC-4 | First month | Open Insights in the first month of use | Nothing is said about a previous month | Auto: `PaceChart.flow`, `PaceChart.previous` |
| PAC-5 | The table | Tap Show as table | The last-month column is headed "October by then" (the running total up to that day), and the last row is "October, whole month" with what it really came to; neither appears in the first month of use | Auto: `PaceChart.previous`, `PaceChart` |
| PAC-6 | Scrolling through months | Open Insights with several months of spending; swipe along the strip of months above the chart and tap one | Each month shows what it came to (a dash when nothing was spent), the chosen one is highlighted and centred, the whole screen moves to it, and the chart is drawn afresh for that month | Auto: `MonthStrip`, `Insights.pace.flow` |
| PAC-7 | Comparing several months | With three earlier months of spending, choose Last 3 months | The chart adds a dashed line for each earlier month (each dashed differently), the legend lists every month with its whole-month total, and the sentence compares this month with the average of the three; pointing at a day reads every month at that day | Auto: `PaceChart.older.flow` |
| PAC-8 | Only real history | Look at a month whose earlier months include one with no spending, or the first months of use | The choice appears only for months that have history, offers "Last 2 months" when there are two, and stops at the first month with no spending, so there is never a hole | Auto: `Insights.pace.flow` |
| PAC-9 | Table with several months | Choose Last 3 months, then Show table | A column for each earlier month ("September by then"…) and a whole-month row for each; the table scrolls sideways instead of squeezing | Auto: `PaceChart.older.flow` |
| PAC-10 | Lines arriving | Change month, or open Insights | The lines are drawn from the first day to the last; with reduced motion they simply appear | Auto: `PaceChart.older.flow` (class only); look by eye |

## Keeps coming back

What the Insights screen says you keep paying for.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| REP-1 | A habit | In one month, pay the same name at least three times (any capital letters) | Insights shows "Keeps coming back" with the name, a badge such as "12×", how often ("almost every day", "about every week") and the usual amount, most often first | Auto: `repeats`, `Insights.repeats` |
| REP-2 | A monthly bill | Pay the same name once a month for three of the last four months, including the month in view | It is listed after the habits as "Every month, usually ₹6,000"; a name seen in only two of the four months, or not in the month in view, is not | Auto: `repeats` |
| REP-3 | The total | Look at the line under the list | "Together ₹X, N% of what you spent in October." using only what is listed | Auto: `Insights.repeats` |
| REP-4 | What is left out | Blank names, other months, trashed entries, money received and transfers | None of them is counted; with nothing repeating the whole section is missing | Auto: `repeats`, `Insights.repeats` |
| REP-5 | Following the month | Switch month | The list and its wording follow the month in view; a month that is over is judged on all of its days, the current one on the days so far | Auto: `repeats`, `Insights.repeats` |

## Regular payments in Insights

What regular payments cost and when they fall due, on the Insights screen (current month only).

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| REG-1 | The totals | Set up a few regular payments (monthly and weekly) and open Insights | "Regular payments" shows what they cost every month (a weekly one counts 52 weeks over 12 months) and in a year, what is still to pay this month, and the next 30 days | Auto: `regular`, `Insights.regular.flow`, `app.flow` |
| REG-2 | What is next | Look under the totals | "Next: Rent, ₹6,000 on …, in 3 days."; a list of the next five (money coming in marked with +); a bar list by kind of payment (Loan EMI, Bill…) when there are two or more kinds | Auto: `regular`, `Insights.regular.flow` |
| REG-3 | Share of income | Also set up a regular salary | "Regular payments take 24% of the ₹80,000 you expect each month." | Auto: `Insights.regular.flow` |
| REG-4 | Late and short | Leave a payment unadded past its date; set a low balance | "1 payment is late and has not been added."; with a balance set, either "covers all of it, with about ₹X left" or "would be short by ₹X from …"; nothing about the balance when none is set | Auto: `regular`, `Insights.regular.flow` |
| REG-5 | Not set up yet | Pay the same name for three months running without setting it up | "Looks regular, not set up yet" lists it with the amount and when it is next due, and what it would add a month; names already set up are not suggested | Auto: `Insights.regular.flow` |
| REG-6 | Nothing set up | Open Insights with none | An invitation and an Add regular payments button that opens the Upcoming list | Auto: `Insights.regular.flow`, `app.flow` |
| REG-7 | Looks ahead only | Look at an earlier month | The section is not there; it also shows before anything has been spent this month | Auto: `Insights.regular.flow` |
| REG-8 | Other currencies | Set up a payment in a currency with no exchange rate | It is counted at face value, and the section says which currency | Auto: `regular`, `Insights.regular.flow` |

## Home: Add again

"Add again" makes the usual spending one tap.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| HOM-D4 | Add again, one tap | Look under the balance, and tap a pill | See SUG-1, SUG-3 and SUG-6 | Auto: `SuggestionList.flow`, `app.suggestions.flow` |

## Add expense (quick)

The plus on the input bar opens a sheet built for one thumb; the full form is under "More options".

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| ADD-Q1 | The sheet | Tap + on the input bar | A full-screen sheet "New expense": a card with "Type it as you would say it", the amount large with a caret, a words box and chips for what was understood; a row of category chips; Today / Yesterday / Pick a day; a number pad of 12 keys; a button that says "Add" (and "Add ₹4,500" once there is an amount); "You can undo it right after."; and "More options" | Auto: `QuickAdd.flow`, `app.flow`; look by eye |
| ADD-Q2 | The number pad | Tap 4, 5, 0, 0, then . 5, then Delete | The amount follows as it is typed, grouped (₹4,500); one point, two places, nine digits before it; Delete goes back a key at a time; the button says what it will add; with no amount it does not add | Auto: `QuickAdd.flow` |
| ADD-Q3 | Say it in words | Type "450 lunch at Cafe yesterday" in the words box | The amount (₹450), what it was (Lunch Cafe), the category (Food & Dining) and the day (Yesterday) are filled in and shown as chips; words with no amount ("uber to office") are what it was, with Transport guessed; an amount from the pad beats one in the words | Auto: `QuickAdd.flow` |
| ADD-Q4 | The category | Look at the chips, then tap another | The likeliest is already chosen: what you chose for that name before, else what the words suggest, else Other; the ones you use most come first; a chip you tap beats any guess | Auto: `QuickAdd.flow` |
| ADD-Q5 | The day | Tap Yesterday, then Pick a day | Today is chosen to begin with; Pick a day opens a date, no later than today, and the day chosen is shown | Auto: `QuickAdd.flow` |
| ADD-Q6 | Adding | Tap Add | It is saved with the amount, what it was, the category and the day, in the month it belongs to (and that month is shown); the sheet closes; a message says "Added ₹450 to Food & Dining, yesterday" with Undo, which removes it completely; a failure leaves the sheet open with "It could not be added. Try again." and adds nothing twice however fast Add is tapped | Auto: `QuickAdd.flow`, `app.flow` |
| ADD-Q7 | More options | Tap More options | The quick sheet closes and the full Add form opens in its place; the back button then closes the form and not the sheet (the one back step is handed over) | Auto: `app.flow`, `backButton.flow`, `backStack.flow` |
| ADD-Q8 | Back and tap size | Press back; look at every control | Back closes the sheet; every key, chip, day button and the Add button is at least 44 px tall | Auto: `backButton.flow`, `QuickAdd.flow`; look by eye |

## Home type

How Home is set in type: Figtree (a Google font shipped with the app) for all the words, the greeting and section titles in bold, and the theme's own bold sans for the numbers.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| TYP-1 | Greeting and titles | Open Home | The greeting ("Good evening") and the title of every section (Plan ahead, Where it went, Goals, Understand your spending) are in Figtree, bold (words only), in one size that runs from 24 to 28 px with the screen, balanced across lines if one wraps; none is the old bold sans | Auto: `Home` (type); look by eye |
| TYP-2 | Numbers | Look at the summary, Plan ahead cards, the balance and received figures, a credit-card card and a suggestion | Every number is in the theme's sans, as before, not Figtree: the big amount bold at 36 to 40 px, the figures in cards bold at about 20 to 24 px, all tabular so they stand level and do not jump as they count; the words around them are small and in the same sans | Auto: `Home` (type), `SpendingOverview`; look by eye |
| TYP-3 | One sans | Look at Plan ahead beside the sections above and below it | Plan ahead is in the theme's sans like everything else, not a different one of its own; a theme with its own typeface (Exo 2, Space Grotesk, Plus Jakarta Sans, Geist) changes the small type, and the serif stays | Auto: `Home` (type); look by eye in each theme |
| TYP-4 | Reads at any size | Make the text larger (browser zoom to 200%, a large text size) and look at 320 px wide | Sizes are in rem, so they grow with it; nothing is cut off or runs off the side, and the big amount still fits on one line up to eleven characters at the default size | Look by eye |

## Home: figures, icons and tiles

The same pattern on every part of Home: a round icon says what a line is about, the figures in a sentence are bold (in the theme's bold sans) and the words around them are not, and groups of figures sit in soft tiles, not in a row split by lines.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| PAT-1 | Plan ahead line | Look under Plan ahead | One line: "Next **30** days" and two pills, ↑ **₹23,445** (blue-tinted) and ↓ **₹85,000** (green), with no words but the arrows to say which (a screen reader hears "goes out" and "comes in"); only the number 30 is bold; under it a few words: "Balance covers it", "Balance falls short" (red) or "Set your balance to check" | Auto: `PlanAhead.flow`; look by eye |
| PAT-2 | Summary card | Look at the card at the top of Home | A small round up-arrow before "Spent so far in November"; the amount with a graph icon; the budget bar with its status and a small flag with "₹80,000" at the right; one row with the comparison pill and "₹8,455 a day" (bold figure); Today, Yesterday and Last 7 days are three even soft tiles | Auto: `SpendingOverview`; look by eye |
| PAT-3 | Day by day | Press the spending card on Home, choose Month, and look at the chart | "₹450 over 13 days": the amount and the number are bold; in each line under the chart (Biggest day, days with nothing spent, weekends against weekdays) the figures are bold and the words are not | Auto: `Figures`, `days`, `DayChart.flow`; look by eye |
| PAT-4 | Where it went | Look at the list of categories | Each category has a round icon in a pale wash of its colour in place of the dot; the amount is bold; the bar is as it was | Auto: `categoryMotion.flow`; look by eye |
| PAT-5 | Understand your spending | Look at the card | A round icon of the top category leads the sentence, and the share ("100%") is bold | Auto: `InsightCard` |
| PAT-6 | Received and balance | Look under Plan ahead | Two soft tiles side by side, each with a round icon (an arrow down for what was received, a bank for the balance), not two columns split by a line | Auto: `WalletPanel`; look by eye |
| PAT-7 | Activity summary | Open Activity with some transactions, then search or filter | A line under the filters says how many and how much from the start: "2 transactions: **₹900** spent" (and ", **₹5,000** received" in green when money came in; "moved" for transfers only); the figures are bold; it follows every search and filter; with nothing to add up there is no line | Auto: `activity.flow`; look by eye |
| PAT-8 | Activity days and rows | Look at a day in the list | The day total in the heading is bold (spent in ink, received in green); a row has its round category icon and the category name once, with no coloured dot beside it | Auto: `activity.flow`, `TxRow`; look by eye |
| PAT-9 | Activity category chips | Look at the row of category chips | Each chip leads with a small round icon of its category in a pale wash of its colour, not a dot | Auto: `activity.flow`; look by eye |
| PAT-10 | Insights: the numbers under the headline | Open Insights with some spending | Daily average, Biggest expense and Expenses logged are three even soft tiles, not a row split by lines; the daily average is in whole rupees (₹959, not ₹959.1); Home's Day by day card gives its average in whole rupees too | Auto: `Insights.more`, `DayChart.flow`; look by eye |
| PAT-11 | Insights: money in and out, regular payments | Look at Money in and out and Regular payments | Money in and out is one card: the saved figure, a split bar and the lines Salary (round green arrow), Spent and Saved; the four figures of Regular payments are soft tiles; the figures in the sentences (the share of what you spend, the next payment, what is left, how many are late) are bold | Auto: `Insights.more`, `Insights.regular.flow`; look by eye |
| PAT-12 | Insights: icons | Look at Budgets by category, Places you spend most and Bigger than usual | Each category budget leads with the round icon of its category, not a dot; each place has the round icon of the category it was spent in; a purchase bigger than usual has its warning in a round amber-washed circle; every amount in these lists is in the bold number face | Auto: `Insights.more`; look by eye |
| PAT-13 | Insights: titles | Look at the section titles | Every section title, "Spending pace" included, is in the one title size | Auto: `Insights.more` |
| PAT-14 | Settings: the list | Open Settings | Each page row has a round icon, not a bare line icon; each group of pages is one card divided by hairlines; the summary may take two lines instead of being cut off; the title is in the one title size | Auto: `Settings`; look by eye |
| PAT-15 | Settings: titles and explanations | Open Money, Automatic, Appearance | Every section title is in the one title size; each is followed by one short line, and the longer explanation sits under a small "How this works" that opens when tapped; card titles ("Exchange rates", "Add a credit card") share one weight | Auto: `Settings`; look by eye |
| PAT-16 | Settings: regular payments and accounts | Open Automatic and Money | Each regular payment is a row like Plan ahead: round icon, name, rule, the amount in bold (income in green), then Next date, the switch and a quiet bin; each account has a round bank (or card) icon; what changed your balance has a soft tile and round icon per source, a round icon per entry, bold amounts | Auto: `settings.flow`, `BalanceTrail.flow`; look by eye |
| PAT-17 | Settings: Appearance | Open Appearance | Mode, Text size, Hide amounts and Number format each have a round icon | Auto: `Settings` |
| PAT-18 | AI insights: header and alerts | Open AI insights | The sparkle in the title is in a round icon; Close is a soft round button; each thing that needs attention is a soft tile with a round amber warning | Auto: `AiSheet.flow`; look by eye |
| PAT-19 | AI insights: tiles | Look at the month bar, Where it is leaking, What next month looks like | Each part of the month bar is a soft tile with its amount; each leak is a tile with the round icon of what it is about (the category's own, repeat, rate, weekend) and its switch and amounts on the right; the total of what stopping them keeps is a tile; next month's two parts are two tiles, not halves split by a line | Auto: `AiSheet.flow`; look by eye |
| PAT-20 | AI insights: figures and sizes | Read the sentences | The figures in the sentences are bold (the amounts, the percentages, the day), including both places a repeated amount stands; the amounts are in whole rupees, no paise; sentences are in the one size of the other pages; amounts in the lists are in the bold number face | Auto: `AiSheet.flow`, `Figures`; look by eye |
| PAT-21 | AI insights: where the money went | Open it when last month had no spending, then when it had | Each category has its round icon in its colour, not a dot; with nothing to compare against there are no "New" tags and no "against the same days" line; with something to compare, each shows New, Same or the change | Auto: `AiSheet.flow` |
| HUI-1 | HeroUI on Insights | Open Insights | The cards (Money in and out, Regular payments, Due next, Looks regular, Spending pace, Budgets, Keeps coming back, Bigger than usual, Trends, The last 12 months, Places) are HeroUI Cards: white, with the same thin ring and round corners as before; "Due next" shows when each is due as a HeroUI Chip, amber for soon, red for late, green for money arriving, grey otherwise | Auto: `Insights.more`; look by eye |
| HUI-2 | HeroUI on Insights: choices and buttons | Open Where it went; tap Donut, List, Bubbles; look at the buttons | The three ways to show the categories are a HeroUI toggle group (a radio group of three), the chosen one a solid black pill (white in dark); the buttons "See all regular payments", "Add regular payments", "Go to <month>", "Open settings" are HeroUI Buttons, full-width and round where they were | Auto: `Insights.bubbles.flow`, `Insights.bills.flow`, `Insights.moneyflow.flow`, `Insights.more`; look by eye |
| HUI-3 | HeroUI on Insights: the exchange rate note | Have an amount in a currency with no rate set, open Insights | A HeroUI Alert (amber) says some amounts are counted at face value, with a "Set exchange rates" Button that opens Settings | Auto: `Insights.more` |
| HUI-4 | HeroUI stays on Insights | Open Home, Activity, Settings, AI insights | Nothing outside Insights looks different: HeroUI is imported by the Insights page alone, its colours are set on its own components (never on :root), and the app's radii and colour names are untouched | Auto: `heroui.scope`; look by eye |

## Category bubbles

The Where it went section of Insights, shown as bubbles.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| BUB-1 | Bubbles by default | Open Insights in a month with spending | "Where it went" has a Bubbles / Donut / Heatmap / List choice with Bubbles chosen; each category is a glassy bubble with its icon, name and share to one decimal (32.8%) and, in the bigger ones, the amount (₹25.3K); the area of the bubble matches its share, and nothing else is drawn inside it | Auto: `bubblePack`, `CategoryBubbles.flow`, `Insights.bubbles.flow`; look by eye |
| BUB-2 | Tap to open | Tap a bubble | Activity opens on that category for the month, as the list rows do | Auto: `CategoryBubbles.flow`, `Insights.bubbles.flow` |
| BUB-3 | Small shares | Have a category with only a few percent among many | It still has a bubble of its own, however small (icon and share), so nothing is folded away; a bubble too small for its name keeps its icon and share | Auto: `CategoryBubbles.flow`; look by eye |
| BUB-4 | Many categories | Spend in more than eight categories | Every category is a bubble and a segment in the donut, with no grey Everything else; the List shows every one too | Auto: `CategoryBubbles.flow`, `CategoryDonut.flow` |
| BUB-5 | Nothing hidden | Switch to Donut or List, and use a screen reader on the bubbles | The list shows the same categories ranked with bars and amounts; each bubble is read as name, share and amount | Auto: `Insights.bubbles.flow`, `CategoryBubbles.flow` |
| BUB-6 | Looks right in both themes | View it in light and dark, at 360 px and on a wider screen | Bubbles keep their proportions and their text stays readable on every colour; they arrive one after another (at once with reduced motion) | Device |
| HEA-1 | Heatmap: size and colour | Insights, Where it went, choose Heatmap in a month with spending and a month before it | Each category is a tile that fills the map with no gaps, the biggest spend first and biggest (top left) and the rest in order; sizes are eased, not exact shares, so one large category does not take the map and the smallest still has room for its name, and the map is taller the more categories there are; the colour is how it moved against last month (over the same days while the month is not over): deep red up 25% or more, red up 10 to 25%, plain about the same, green down 10 to 25%, deep green down 25% or more; each tile says it in words too (an arrow and the percentage, "Same" or "New"), and a key and a sentence under the map name the colours and the biggest rise | Auto: `treemap`, `CategoryHeatmap.flow`; look by eye |
| HEA-2 | Heatmap: small tiles and tap | Spend in many categories, some only a little; tap a tile | Every category has a tile, none folded away, and every tile shows its category name in full (a long name wraps to a second line, in a smaller size on the narrow tiles; check Subscriptions, Personal Care, Gifts & Donations at 360 px); the amount and how it moved show where the tile has room, and a screen reader reads all of it (name, amount, share, how it moved); tapping a tile opens those expenses in Activity | Auto: `CategoryHeatmap.flow`; look by eye |
| HEA-3 | Heatmap: nothing to compare | Open a month whose month before has no spending (or the first month) | Every tile is plain and a sentence says there is no earlier spending to compare with yet; a category new this month says "New"; a part of Bills (such as EMIs) is plain | Auto: `CategoryHeatmap.flow` |
| HEA-4 | Heatmap: looks right | View it in light and dark, at 360 px and on a wider screen | Red and green tiles keep white text and plain tiles keep the theme text, all readable; the map is a little taller than wide and fills the width; tiles arrive one after another (at once with reduced motion) | Device |
| BUB-7 | Money flow, on its own at the top | Open Insights in a month with spending | A section called Money flow is the very first thing under the month picker, above the AI insights card, the headline ("You spent ... in <month>") and Spending pace; it is not one of the choices in "Where it went". A treasure chest sits at the top middle with "Spent in <month>" on its lid and the total on its front, glowing and sparkling; from it one smooth line runs to each category along the bottom, the left ones bending left, the middle one going straight down and the right ones bending right, each ending in a dot in its colour | Auto: `CategoryFlow.flow`, `Insights.moneyflow.flow`; look by eye |
| BUB-8 | Money flow, with icons | Look under the lines; tap one | Under each line is the category icon in a circle tinted in its colour, then the name in bold, the amount (₹66K) in the bold number face and the share to one decimal in a small pill; tapping it opens Activity on that category for the month; more than five categories show the biggest four and one grey Everything else (a circle saying how many are folded in, such as +3) that opens a list of them instead (see BUB-14); a big spend is a line only a little thicker than a small one, and a thin share is still a visible line; a month with no spending has no section | Auto: `CategoryFlow.flow`, `Insights.moneyflow.flow` |
| BUB-9 | Money flow, moving | Scroll Money flow into view | Each line is a single stroke (never several strands, never dotted): a wash of its category colour, paler at the chest and deeper where it lands, with a soft glow round it; the lines draw down from the chest one after another, the end dots fade in, and a soft light keeps travelling down each line; the chest glows and its sparkles twinkle; nothing moves until it is on screen, and with reduced motion it is still and complete | Look by eye (both themes, 360 px and wider) |
| BUB-10 | Money flow, with the phone | On a phone, open Insights and tilt it left and right, then forward and back; push it sideways; shake it | The lines hang from the chest like ropes: they swing the other way as it is rolled (gyroscope), their middles bend up and down as it is tipped forward and back, and a push (accelerometer) swings them back before they settle; the chest leans and drifts a little the same way and its glow the other way, as if at a different depth; the ends of the lines stay where they leave the chest and where they land, on their dots. A shake jolts the chest and flares its glow, then it settles; carrying the phone about is not a shake. It moves only while on screen | Auto: `CategoryFlow.sway.flow`, `useTilt.flow`; Device |
| BUB-11 | Money flow, without a sensor or with less motion | Open Insights on a computer; then turn on Reduce motion | With no sensor the lines sway gently by themselves; with Reduce motion they and the chest are still and the sensors are not listened to. On an iPhone the first tap anywhere asks to use the motion sensors, as the water in today's bar does | Auto: `CategoryFlow.sway.flow`; Device |
| BUB-12 | The chest is open from the start | Open Insights in a month with spending | The chest is already open: the lid lifted back and its inside lit; what the chest is of ("Spent in November") on its front above the total; there is no Open or Close button and tapping the chest does nothing; the intro does not say to tap it. With reduced motion the coins are simply there | Auto: `CategoryFlow.coins.flow`; look by eye |
| BUB-13 | Gold coins with real physics | Open the chest; tip, push and shake the phone; on a computer, drag through them | Gold coins, each with the currency sign, pour in one after another, fall, bounce, roll and turn as they roll (a coin rolling along turns exactly as fast as it travels), knock each other about and settle in a heap that spills over the front of the chest. Tip the phone and the heap slides down the way it tips; push it and the coins slosh the other way; shake it and they fly about and settle again; they never leave the chest. Each opening is a fresh pour. With reduced motion the chest opens on a settled heap and nothing moves | Auto: `coinPhysics`, `CategoryFlow.coins.flow`; Device |
| BUB-14 | More categories than columns | A month with more than five categories, on Insights | Every category has its own line from the chest, none folded into Everything else; the lines are thinner and uneven (a bigger spend is a clearly thicker line) and land side by side; under them every category is listed in the same order with its round icon, name, amount and share; each opens its expenses | Auto: `CategoryFlow.flow`; look by eye |
| BUB-15 | Icons and amounts under the lines | Look under the lines | Each category has a larger round icon with a ring in its colour; the name in bold; the amount in the bold number face; the share in a small pill; a long name wraps to two lines, never cut off | Auto: `CategoryFlow.coins.flow`; look by eye |

## Month bars, donut and status pills

The Insights look taken from the dark dashboard reference: hatched pill bars, a donut with a legend, and status pills.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| DSN-1 | Month bars | Open Insights and look at The last 12 months | A big total for the chosen month (the latest to begin with) with its change on the month before as an arrow, a percentage and words (▲ 12%, read as "Up 12% on September"), and "vs ₹5,000 in September"; hatched pill bars with a short cap line; the chosen bar solid with the change in a badge above it; a scale up the side and a label under every bar | Auto: `MonthColumns.flow`; look by eye |
| DSN-2 | Choosing a month | Tap a bar, drag a finger along them, hover with a mouse, or use the arrow keys | A tap or drag keeps its month until another is chosen; a mouse only looks and goes back when it leaves; the arrows stop at both ends | Auto: `MonthColumns.flow` |
| DSN-3 | A quiet month | Have a month with nothing spent | It is a thin flat bar, and the next month says "Nothing was spent in …" instead of a percentage | Auto: `MonthColumns.flow` |
| DSN-4 | Donut | In Where it went, choose Donut | A ring of rounded segments in the category colours with a gap between, the total in the middle, a legend of every category with share and amount, and a sentence such as "Most of it went on Groceries and Shopping, 70.0% together." | Auto: `CategoryDonut.flow`, `Insights.bubbles.flow`; look by eye |
| DSN-5 | Looking at one category | Tap a segment, or hover or focus a legend row | That segment gets thicker and the rest fade, and the middle shows its amount, name and share; tapping the segment again, or leaving the row, goes back to the total | Auto: `CategoryDonut.flow` |
| DSN-6 | Donut opens a category | Tap a legend row | Activity opens on that category; every category has a row, none folded | Auto: `CategoryDonut.flow` |
| DSN-7 | Status pills | Set up regular payments due soon, later, late, and a salary | In Due next each row has a pill with a dot and the words (In 2 days, Overdue by 3 days); the dot is amber within three days, red when late, green for money coming in | Auto: `Insights.regular.flow` |
| ANI-1 | Bubbles arrive | Open Where it went on Bubbles | The biggest bubble rises and pops in first and the others follow a beat apart; a band of light crosses the glass once, and each percentage counts up from 0 to its figure | Auto: `categoryMotion.flow`; look by eye |
| ANI-2 | Bubbles move | Change month while on Bubbles | A bubble that is in both months glides to its new place and size; one that is new pops in; pressing a bubble shrinks it a little | Auto: `categoryMotion.flow`; look by eye |
| ANI-3 | Donut draws | Choose Donut | The ring is drawn round, segment by segment in order, then the legend rows and the sentence rise in; the middle pops in | Auto: `categoryMotion.flow`; look by eye |
| ANI-4 | Donut responds | Tap a segment or hover a legend row | The middle pops in with the new reading; the ring is not drawn again | Auto: `categoryMotion.flow` |
| ANI-5 | List grows | Choose List, or open Places you spend most | Rows fade up one after another and each bar grows from the left; after ten rows the rest arrive together; a bar changes length smoothly when the figures change; pressing a row shrinks it a little | Auto: `categoryMotion.flow`; look by eye |
| ANI-6 | Less motion | Turn on reduce motion in the phone settings, then open all three views | Everything is already in place with nothing moving | Auto: style sheet check in `categoryMotion.flow`; Device |
| ANI-7 | Starts when seen | Open Insights and leave Where it went below the fold, then scroll down to it (try Bubbles, Donut and List) | Nothing plays while it is off screen; the animation starts from its first frame as it scrolls into view, and does not play again on scrolling away and back | Auto: `categoryMotion.flow` (observer faked); Device |
| DAY-1 | Columns | Open Home in a month with spending, press the headline of the spending card, choose Month | The Month graph (Home itself has no Day by day section any more; every DAY row below is about this graph) shows a column for each day of the month, as tall as the day was big; days that have not happened are thin ticks; weekend days sit on a light band; a dashed line marks the average day; the first of each week is labelled | Auto: `DayChart.flow`; look by eye |
| DAY-2 | Arrives when seen | Scroll Home down to the chart from the top | Nothing moves while it is off screen; as it comes into view the columns rise one after another, left to right, then the average line is drawn across | Auto: `DayChart.flow` (observer faked); Device |
| DAY-3 | Reading a day | Tap, drag a finger across, hover with a mouse, or use the arrow keys, Home and End | The chosen column lifts and the rest dim; its amount floats above it; below, the date, the amount and how it compares with the average (40% above, 2.3×, About your average, Nothing spent); a tap keeps it and a second tap puts it away; a mouse only looks; days that have not happened cannot be chosen | Auto: `DayChart.flow` |
| DAY-4 | What the day was | Choose a day with several expenses | The three biggest are listed with their category colour and amount, then "and N more"; Previous and Next day step through; See these opens Activity on that one day; Close puts it away | Auto: `DayChart.flow` |
| DAY-5 | What the days say | Look at the chart with no day chosen | Up to four short sentences: the biggest day (tap it to show that day), days above the daily budget, whether weekends or weekdays cost more, and quiet days or how long nothing has been spent | Auto: `days`, `DayChart.flow` |
| DAY-6 | Budget line | Set a monthly budget, then look | A red dashed line marks the daily share of the budget and any day above it wears a red cap; with no budget there is neither; the line is left out if every day is far below it | Auto: `DayChart.flow` |
| DAY-7 | By category | Choose By category | Each column becomes a stack in category colours, the same order every day, with a legend; the colours change smoothly, and the chosen day stays chosen | Auto: `DayChart.flow`; look by eye |
| DAY-8 | Another month | Change month on Home | The chart is drawn afresh for that month with no day chosen; a finished month counts every day and has no marker for today | Auto: `DayChart.flow`; look by eye |
| DAY-9 | Less motion | Turn on reduce motion, then open Home | The columns and lines are already in place; nothing rises or draws | Auto: style sheet; Device |
| DAY-10 | Same figures as a table | Choose Show as table under the chart | Every day with spending and its amount | Auto: `DayChart.flow` |
| DAY-11 | One huge day | Open Home in a month where one day is more than two and a half times any other (and three or more days have spending) | That day is cut short: its column runs to the top with a slanted break through it and its amount written above it, and a line under the chart says so; every other day is drawn against the second biggest, so none is a sliver; the average line is left out if it would be above the top; with a budget, its line stays when it is within the axis. Choosing the cut day shows its real amount in the usual tag. Where no day towers, nothing is cut. The sentences under the chart are small cards each with its own sign; a weekend-versus-weekday gap of three times or more reads "about 15× what weekdays do", not a percentage in the thousands | Auto: `DayChart.flow`, `days.test` |
| DAY-12 | Where the money flows | Open Home in a month with spending in several categories | Right under Day by day, a card with one ribbon cut into a piece for each category (the five biggest, then a grey Everything else) in the categories' colours, each as wide as its share, sliding out from the left when it comes into view; below it each category's name with its share to one decimal (72.8%). Tapping a name or a piece opens that category's expenses; Everything else opens nothing. A month with one category is one full ribbon at 100.0% | Auto: `ShareRibbon.flow`, `Home.test`; look by eye |
| SUG-1 | Add again | Open Home in the current month with some regular spending | Under Plan ahead and the balance, a small heading "Add again, one tap" and a row of round pills: the merchant in bold and the usual amount beside it (money received has a + and green); they come in one after another | Auto: `SuggestionList.flow`, `Home`; look by eye |
| SUG-2 | First tile in full | Look at the first tile at rest, then swipe along and back | The first tile sits clear of the left edge with its whole outline visible, lined up with the cards above, and returns there after a swipe | Auto: `SuggestionList` (scroll padding); Device |
| SUG-3b | Tap | See SUG-3 | The pill adds at once; the add form is for the slim chips | Auto: `app.suggestions.flow` |
| SUG-4 | Slim chips elsewhere | Look above the chat box and in the add form | They are still the slim one-line chips, with the same side clearance | Auto: `SuggestionList`; look by eye |
| SUG-5 | Budget below | Have no monthly budget set | The "Set a monthly budget" card sits below the suggestions (and with no suggestions, below what is coming up), above the day-by-day chart | Auto: `Home` |

## What changed your balance

Settings, Accounts and balance: a trail of what has been moving the balance.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| TRL-1 | The last week by source | Enter some entries by chat, with the form, from the Due now card and from an imported file, then open Settings, Accounts and balance | "What changed your balance" adds up the last 7 days by where entries came from (typed in the chat bar, added with the form, added from a regular payment, imported from a file), each with its total and how many entries | Auto: `balanceTrail`, `BalanceTrail.flow` |
| TRL-2 | The latest changes | Look under the weekly totals | The latest entries that moved the balance, newest entered first (by when they were entered, not the date they carry), each with its source, when it was entered and what it did (−₹6,000 or +₹80,000); transfers and trashed entries are not listed | Auto: `balanceTrail`, `BalanceTrail.flow` |
| TRL-3 | It says how the balance moves | Read the note | The balance only moves when an entry is added, edited, deleted or restored, when a file is imported, or when an exchange rate changes; regular payments never post by themselves | Auto: `BalanceTrail.flow` |
| TRL-4 | The balance stays private | Hide the balance on Home, then open the panel | The panel shows what changed, never the balance itself | Auto: `BalanceTrail.flow` |
| TRL-5 | Entries not typed by you | Add a payment from the Due now card; import a file | In Activity the row of a payment added from a regular payment carries a Recurring label (and a screen reader says so); an imported entry, or one saved with its location, shows nothing extra: no Imported label and no location pin; entries you typed carry none | Auto: `TxRow` |

## Where you spent

The map at the bottom of Insights.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| MAP-1 | Places listed | Turn on Save where I add transactions, add a few entries, open Insights | "Where you spent" is the last section, with the biggest places as a list (name, how many times, total) and a Show map button; fixes within about 75 m are one place | Auto: `places`, `PlacesMap.flow`, `Insights.places.flow` |
| MAP-2 | Nothing loads until asked | Open Insights without pressing Show map | No map code and no picture from OpenStreetMap is fetched; a note says showing the map tells OpenStreetMap roughly which area is being looked at | Auto: `PlacesMap.flow`, `Insights.places.flow`; check the network tab by eye |
| MAP-3 | The map | Press Show map | An OpenStreetMap appears with a pin for each place (bigger, with a count, for more visits, in the category colour), the OpenStreetMap credit is visible, and tapping a pin says what was spent there; the map shows again straight away for the rest of the visit | Auto: `leafletMap`, `PlacesMap.flow`; look by eye |
| MAP-4 | Scrolling past it | Drag a finger down the page over the map | The page scrolls (one finger); two fingers move and zoom the map; the mouse wheel does not zoom, the + and − buttons do | Look by eye on a phone |
| MAP-5 | Offline | Turn the connection off and press Show map | "The map needs an internet connection." instead of a grey box; the list still works | Auto: `PlacesMap.flow` |
| MAP-6 | Empty states | Look at a month with nothing recorded; look when no place has ever been recorded | "No places were recorded in October."; or an explanation of the setting with an Open settings button | Auto: `Insights.places.flow` |
| MAP-7 | Names are text | Give an entry a name such as <img src=x onerror=alert(1)> and open its pin | It is shown as written, never run | Auto: `leafletMap` |
| MAP-8 | The globe | Open Insights, Where you spent, with places recorded | A globe with a dot at each place (every place, not just the five listed), bigger where more was spent and in the category colour, starts turned to the biggest place and turns slowly by itself; it is drawn on the phone, so nothing is loaded and no request is made; it follows the light or dark theme | Auto: `PlacesGlobe.flow`; look by eye in both themes |
| MAP-9 | Turning the globe | Drag a finger sideways on the globe; drag down the page over it | Sideways turns it (to the right moves the surface right) and the turning stops by itself; up and down still scrolls the page; reduced motion stops the slow turning but dragging still works | Auto: `PlacesGlobe.flow`; look by eye |
| MAP-10 | Find a place on the globe | Tap a place in the list, then tap it again | The globe swings round the short way to that place, its dot grows and its name, how many times and the total are written under the globe; tapping again lets go and the globe turns by itself again | Auto: `PlacesGlobe.flow` |
| MAP-11 | No WebGL | Open Insights where WebGL is switched off | No globe and no gap or error; the list and Show map work as before | Auto: `PlacesGlobe.flow` |

## Swiping between months

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| SWP-1 | Back a month | On Home, swipe right along the month row (the arrows and the month name) | The previous month, with the figures sliding in from the left | Auto: `swipeMonths.flow`. **Device** |
| SWP-2 | Forward a month | After going back, swipe left along the month row | The next month, sliding in from the right | Auto: `swipeMonths.flow`. **Device** |
| SWP-3 | Nothing after now | In the month in progress, swipe left | Nothing happens | Auto: `swipeMonths.flow` |
| SWP-4 | Keep going | Swipe right several times | One month back for each swipe | Auto: `swipeMonths.flow` |
| SWP-5 | Not a swipe | Tap the eye or a day tile; slip a finger a little; scroll up and down from the month row | Nothing changes month, and the page still scrolls | Auto: `useSwipe.flow`, `swipeMonths.flow`. **Device** |
| SWP-6 | Only on the month row | Swipe on the spending card, the cash flow or the lists | The month does not change (a swipe to the right on the cards opens the Timeline) | Auto: `swipeMonths.flow` |
| SWP-7 | Other ways still work | Use the arrows or the month list at the top | They change the month as before | Auto: `swipeMonths.flow` |
| SWP-8 | Mouse and motion | Drag with a mouse; turn on reduce motion | The mouse is ignored (text can still be selected); the figures change without sliding | Auto: `useSwipe.flow`, `contrast` |

## Sending money to people

Money sent to a person is an ordinary expense (it counts in your spending), with their name as the merchant, who it went to, and whether they have it yet.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| PPL-1 | Switch on | In a new transaction on Spent, tick Sent to a person | The Merchant box becomes Sent to, with a Sent on date and Has it reached them? (Not received yet chosen); the switch is not there for Received or Transfer | Auto: `AddSheet.people.flow` |
| PPL-2 | Suggestions as you type | Tick it, then type the first letters of a name you sent money to before | The people who fit are listed under the box, names starting with the letters first; with nothing typed the people sent to most recently are shown; tapping one (or the arrow keys and Enter) fills the name in without saving | Auto: `AddSheet.people.flow`, `people.test` |
| PPL-3 | Save a payment | Choose Shweta, enter 500 and a past date, tap Add | Saved as ₹500 spent on that date, under Other unless another category is chosen, named Shweta, linked to her, Not received yet; the pop-up says Sent ₹500 to Shweta; a second quick tap does not save it twice | Auto: `AddSheet.people.flow` |
| PPL-4 | Already received | Choose Received by them before saving | It is saved as received, with when | Auto: `AddSheet.people.flow` |
| PPL-5 | A new name | Type a name nobody has, enter an amount, tap Add | They are remembered (once, whatever the case) and shown the next time as you type; a name that matches someone known, in any case, is that person | Auto: `AddSheet.people.flow` |
| PPL-6 | No name | Tick it, enter an amount, leave the name empty | "Enter who you sent it to.", nothing is saved | Auto: `AddSheet.people.flow` |
| PPL-7 | Edit | Open a payment to a person; change it to Received by them, back again; turn the switch off | It opens with the person, date and state; each change is saved (received also records when); with the switch off it is a plain purchase again and forgets the person | Auto: `AddSheet.people.flow` |
| PPL-8 | In the list | Look at Activity and the Timeline | A payment to a person has a person's icon and a chip: Not received yet (outlined) or Received (with a tick); a screen reader hears the state; ordinary purchases and received money are unchanged | Auto: `TxRow.people.flow` |
| PPL-9 | Choose from contacts | On Chrome for Android, tick it and tap Contacts | The phone's own contact picker opens; the one chosen fills in the name and is remembered with their number; closing it changes nothing; a refusal says so and keeps what was typed. On iPhone, desktop and Firefox the button is not shown | Auto: `AddSheet.people.flow`, `contacts.test`; Device (Android) |
| PPL-10 | People in Settings | Settings, Money, People | Each person with what was sent to them and what is not received yet (most recent first), a total waiting, and Add a person by name or Add from contacts (several at once, saying how many were new); the app never reads contacts on its own | Auto: `PeopleSection.flow`; Device (Android) |
| PPL-11 | Mark received | Open a person, press Mark received on a payment, or Mark all received | It is saved as received and the pop-up offers Undo; when all are in, it says so | Auto: `PeopleSection.flow` |
| PPL-12 | Remove a person | Open a person, Remove, and confirm | They are gone from the list; their payments stay in your history with the name | Auto: `PeopleSection.flow`, `people.test` |
| PPL-13 | Backup and restore | Export a backup and restore it (merge or replace) | People, who each payment went to and whether it was received come back; a person already here (by name) is not doubled; restoring twice adds nothing; older backups still restore; the spreadsheet has a delivery column | Auto: `importBackup.test`, `exporters.test` |
| PPL-14 | Upgrade | Open the app after updating | Everything already saved is untouched; the new People list starts empty | Auto: `people.test` (database upgrade) |
| PPL-15 | @ in the input bar | Type @ and a few letters of a name in the input bar (for example @shw) | The people who fit are listed above the bar (the most recent when only @ is typed); tapping one, or the arrow keys and Enter, fills in the whole name ("@Shweta Rao ") and leaves the caret ready for the amount; nothing is listed for an address, once the amount is being typed, or when nobody fits; Escape or leaving the bar closes it | Auto: `ChatBar.people.flow`, `mention.test` |
| PPL-16 | Log it from the input bar | Send "@Shweta Rao 500", "@ankit 350 lunch yesterday", "500 to shweta" or "@Kavya Nair 200" | Each is saved as money sent to that person, not received yet, on the day said, with the leftover words as a note; a new name is remembered once; the pop-up says Sent ₹500 to Shweta Rao and Undo removes it; a first name shared by two people is not guessed; "@Shweta paid me 500" is received money; ordinary lines are unchanged | Auto: `app.people.flow`, `mention.test` |

## Credit cards

A credit card is an account of its own: what is spent on it is owed, not gone, until the bill is paid, so it counts as spending the day it is charged but stays out of your cash balance. Paying the bill moves money from your bank to the card.

| ID | Case | Do | Expect | Covered by |
|---|---|---|---|---|
| CRD-1 | Add a credit card | Settings, Money, Accounts: under Add a credit card enter a name, a limit, what you owe now, a statement day and a due day, then Add card | A card is made as an account of its own; only the name is needed; a day outside 1 to 28, an empty name or words where numbers belong are refused with a plain message and nothing is saved | Auto: `cards.flow` (Settings), `cards.test` (db) |
| CRD-2 | A card in the list | Open a card under Accounts | It says Credit card, asks what you owe today (not a balance) and stores it so the estimate matches whatever was charged since; its limit and the two days are saved from Save card (empty takes one away; a day outside 1 to 28 is refused); other accounts are as before | Auto: `cards.flow` (Settings) |
| CRD-3 | Kept out of the balance | Spend on a card, then look at Estimated balance and Spent so far | The spending counts in the month's spending, charts and budget on the day it was charged, but not against your cash balance or its by-account list; the card's opening amount owed is not counted as the balance having been set; the balance trail and the payment forecast leave the card out | Auto: `app.cards.flow`, `cards.test` (db), `cards.flow` (Settings) |
| CRD-4 | The card on Home | Have a credit card and look under the balance on Home | A card shows what is owed across your cards (or the card's name) and the bill that falls due first, in red with a warning when it is within three days; it opens the cards; with no card nothing is drawn | Auto: `CardsSheet.flow`, `app.cards.flow` |
| CRD-5 | Where you stand | Open the cards | For the card: what you owe (In credit if overpaid), a bar for how much of the limit is used with the amount available (red and Over the limit past it; no bar without a limit), when the bill is due in days (or No due day set, or Nothing to pay), and what this statement holds, charged and paid | Auto: `CardsSheet.flow`, `cards.test` (insights) |
| CRD-6 | The log | Look at Log under a card | A statement at a time, newest first (by calendar month when no statement day is set), each with what was charged and paid in it; every purchase on the card and every payment of the bill (Transfer, from your bank) is a row, with refunds and cash taken out too; other accounts and the trash are left out; only the latest three statements show until Show earlier statements; tapping a row closes the cards and opens it to change | Auto: `CardsSheet.flow`, `cards.test` (insights) |
| CRD-7 | Pay the bill | Open Pay the bill, leave the amount empty (or type one and a day), choose the account to pay from, Record payment | Money moves from that account to the card, dated as chosen: what you owe goes down, your bank balance goes down, and it is not counted as spending; the pop-up offers Undo; a zero amount is refused; only bank and cash accounts are offered | Auto: `CardsSheet.flow`, `cards.test` (db) |
| CRD-8 | Several cards | Add two cards | The one owed most is shown first and a row of names switches between them, each with its own standing and log; Home adds up what is owed and names the card due first | Auto: `CardsSheet.flow` |
| CRD-9 | Backup and restore | Export a backup and restore it | Cards come back as cards with their limit and days, their purchases and bill payments linked to them; a card already here by name keeps what it has and gets what it lacks; older backups still restore | Auto: `importBackup.test` |
| CRD-10 | Spent on the card | Open the cards and look under Spent on this card | This week (Monday to today), This month and Last month, and the last six weeks one by one, each as what was charged to that card; paying the bill, refunds and other accounts are not in them, and these are the card spending the month totals already hold, so nothing is counted twice | Auto: `CardsSheet.flow`, `cards.test` (insights) |
| CRD-11 | Spent on the card, on Home | Look at the card on Home | Under what is owed it says what was spent on the cards this week and this month, all cards together | Auto: `CardsSheet.flow` |
| CRD-12 | Bill payment in the log | Look at a payment in a card log | It says it is a bill payment and not spending, since it was counted when you spent it | Auto: `CardsSheet.flow` |
| CRD-13 | The card, drawn | Open the credit cards from Home | At the top of the sheet is the card itself (the look of the Untitled UI credit card, MIT licence): its name top left, a contactless mark, "You owe" (or "In credit") and when the bill is due, the amount owed large at the bottom, and a chip where a network mark would be. No card network is claimed. Its colours are the theme's own accent for the brand looks, so it follows the colour theme. It is a picture, hidden from a screen reader, which is told the same in words below | Auto: `CreditCardArt`, `CardsSheet.flow`; look by eye |
| CRD-14 | The card on Home and in Settings | Look at the card on Home and the card's row in Settings, Accounts | Where the round icon was there is the same card in small, in its own look | Auto: `CardsSheet.flow`, `cards.flow` |
| CRD-15 | Choosing how a card looks | Settings, Money, Accounts: Edit a card, Card look | Ten looks are offered as small cards (the see-through ones are left out); the card's own is ringed; choosing one saves it and the card is drawn in it on Home, in the sheet and in Settings. A card with no choice yet has a look of its own, the same each time and a different one for each card. An ordinary account has no choice | Auto: `cards.flow`, `cardStyles` |
| CRD-16 | The look in a backup | Back up and restore with a card whose look was chosen | The look comes back with the card; a look this app does not know, or an older file without one, is left out and the card is still restored | Auto: `importBackup` |
| CRD-17 | Pay the bill, ready to go | Open the cards while a card owes something, then again when nothing is owed | While something is owed the "Pay the bill, ₹X" form is open to begin with (closed when nothing is owed); "Paid from" starts on the account the last payment of that card came from, else the first account | Auto: `CardsSheet.flow` |
| ACCT-1 | Which account, typed | With two or more accounts, type "zomato 450 on rupay", "bmtc 20 by kotak" or "kfc 950 by card" in the bar | The entry goes on that account and the words are not in the name; "by card" means the credit card when there is only one (with two it is left alone); a name that fits two accounts ("on hdfc"), "by upi" and "with shweta" do nothing; the pop-up says ", on HDFC Rupay" | Auto: `accountWords.test`, `app.accounts.flow` |
| ACCT-2 | Paid with chip | With two or more accounts, tap the bar | A chip "Paid with: automatic" shows above it while typing; tapping it lists Automatic and each account (cards marked); a chosen account is shown on the chip, and stays until changed (for this visit only) and every entry goes on it; with one account there is no chip and the pop-up does not name an account | Auto: `app.accounts.flow`, `ChatBar` |
| ACCT-3 | The account is learned | Log a name on the card a couple of times, then type it with nothing said | It goes on the account usually used for that name (newer choices count for more, an archived account is never used); a name never seen goes on the first account | Auto: `learnAccount.test`, `app.accounts.flow` |
| ACCT-4 | Change the account after logging | Log "milk 30" and tap Account on the pop-up | A list of accounts opens, choosing one moves the entry to it | Auto: `app.accounts.flow` |
| ACCT-5 | Card bill typed as spending | With a credit card set up, type "cred 15000" (or any card bill) | The pop-up offers Bill payment; tapping it turns the entry into a transfer from the bank to the card (with two cards, it asks which), it is no longer spending and the card owes less; Undo puts it back; with no credit card it is not offered | Auto: `app.accounts.flow` |
| ACCT-6 | Card bill in the form | In the add or edit form (Spent) put "card bill" in the name, or choose Credit Card, with a credit card set up | A note offers "Make it a bill payment"; tapping it switches to Transfer with the card as To; saving records a transfer to the card; it is not offered without a card or for an ordinary expense | Auto: `AddSheet.flow` |
