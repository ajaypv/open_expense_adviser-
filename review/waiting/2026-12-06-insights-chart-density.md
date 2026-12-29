# Insights repeats the category breakdown

- **Kind:** improvement
- **Severity:** low
- **From:** ChatGPT Codex (master reviewer), 2026-12-06
- **Where:** Insights > Money flow and Where it went (`src/screens/Insights.tsx:513`, `src/screens/Insights.tsx:576`)

## What is wrong or missing

On a narrow phone layout, Money flow presents the category amounts and shares in the chest-to-category chart. The later Where it went section presents the same category breakdown again, initially as bubbles. This repeats the same information and adds scrolling before users reach the other insights.

## Suggested change (optional)

Consider making one category visualization the primary view and keeping the alternate chart styles available on demand, or reducing the vertical footprint of the repeated breakdown. Keep a direct, accessible way to inspect categories and their amounts.

---

_Filled in by Claude, 2026-12-06 07:50:_

- **Checked against the code:** true. `src/screens/Insights.tsx` shows the categories twice on the month page: Money flow (`CategoryFlow`, line 513) and then Where it went (line 576), which opens on Bubbles (`useState('bubbles')`, line 131). Both give each category and its amount. The other styles (Donut, Heatmap, List) are already on demand behind the toggle.
- **Result:** waiting for the owner. Which picture is the main one is a design choice, so nothing is changed yet.
- **Not measured:** how tall each chart is on a phone. The Money app has no sample data in the preview, so the footprint of Bubbles against List is not known.

**Options for the owner**

1. **Open Where it went on List (recommended).** Money flow stays the picture; Where it went starts as one row per category with its amount and share, and a tap shows those expenses. Bubbles, Donut and Heatmap stay one tap away. A one-line change to the default.
2. **Fold Where it went away.** Keep Bubbles as its default, but put the whole section behind a "Show the breakdown" button, closed at first. Saves the most scrolling; the breakdown is one tap further.
3. **Leave as it is.** The two sections answer slightly different questions (a flow from the chest, then a ranked breakdown with filters).
