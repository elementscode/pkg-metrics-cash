# @elements/metrics-cash

Cash burn, runway and run rate for a company, with one page that shows them.
The package has no table and imports no other catalog package. The app passes
two functions that return the months, and every number is worked out from
those rows.

## Definitions

- **Cash** is the balance of the cash accounts in the app's books, as the
  `cashByMonth` hook returns it.
- **Net burn** of a month is cash out less cash in. Below zero, cash grew by
  that much.
- **Average burn** is the average net burn of the last three complete months.
  The month that is running is not counted.
- **Runway** is cash divided by the average burn, with the day cash reaches
  zero. When the average burn is zero or below, the result is the
  `NotBurning` state, which has no number of months and no day.
- **Revenue run rate** is the revenue of the last complete month times 12.
- **Cash-flow positive** is the first month of the run of complete months, up
  to the last one, in which cash did not go down. When cash still goes down
  and the burn fell over the last three complete months, the month it reaches
  zero at the same rate is returned as `Projected`.

## Configure

```ts
// setup/packages.ts
import * as metricsCash from "@elements/metrics-cash";

metricsCash.configure(config.metricsCash, {
  authorize: (action) => {
    switch (action) {
      case metricsCash.MetricsCashAction.Read:
        return isFinance();
    }
  },
  cashByMonth,
  incomeByMonth,
});
```

Options, from the app's `config.jsoc`:

| Option | Type | Default | What it sets |
|---|---|---|---|
| `monthPath` | `string` | `""` | The start of the link to one month's statements. The month, `2026-08`, is added to its end. Empty, a month is plain text. |
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

Hooks:

| Hook | Type | What it does |
|---|---|---|
| `authorize` | `(action: MetricsCashAction) => boolean \| Promise<boolean>` | Returns `true` to allow the action. `false`, no return value or a throw refuses. With none passed, the page refuses. The package waits for it, so it can read roles from the database. A hook may throw `AuthError` so a person who is not signed in is sent to sign in. |
| `cashByMonth` | `() => CashMonth[] \| Promise<CashMonth[]>` | Each month up to the running one: `{ month, endingCents, inCents, outCents }`. Money moved between two of the company's own accounts is neither cash in nor cash out, and neither is an opening balance. `cashByMonthOf` builds the rows from openings and movements and keeps that rule. |
| `incomeByMonth` | `() => IncomeMonth[] \| Promise<IncomeMonth[]>` | Each month's `{ month, revenueCents, expensesCents }`. |

| `MetricsCashAction` | Guards |
|---|---|
| `Read` | The runway page's `load`. |

## Functions

Server functions, which call the hooks:

| Function | Returns |
|---|---|
| `cashSummary(asOf?)` | `CashSummary`: every number below, for a day. |
| `today()` | Today as a UTC day. |

Pure functions, which take rows:

| Function | Returns |
|---|---|
| `netBurnOf(month)` | Cash out less cash in, in cents. |
| `cashByMonthOf(history, lastMonth)` | `CashMonth[]` from a `CashHistory`, which is `{ openings, movements }`, each a list of `{ day, cents }`. A movement is cash in or cash out of its month. An opening is the balance an account held when the books began, or money the owners put in: it adds to the month's ending cash and is no month's cash in, so it never lowers a burn. |
| `burnByMonthOf(cash, asOf)` | `BurnMonth[]`: starting cash, cash in, cash out, net burn and ending cash of each month. |
| `averageBurnOf(months, count?)` | The average net burn of the last complete months, or null. |
| `runwayOf(cashCents, averageBurnCents, asOf)` | `Runway`: `Burning` with `months`, `runsOutOn` and `isShort`, or `NotBurning`. `isShort` is true for fewer than `SHORT_RUNWAY_MONTHS` (6) months. |
| `runwayTextOf(runway, currency?)` | `RunwayText`: `{ value, detail, tone }`, the runway in words. `value` is `"14.2 months"`, `"Not burning"`, or `"No month yet"` for a runway of `null`. `detail` is the sentence under the number, such as `"Cash runs out on Feb 22, 2028"`. `tone` is `"good"` for cash that is not going down, `"bad"` for a short runway and `"neutral"` otherwise. The runway page calls it. An app passes its result to any other page that shows the runway, so the words of a runway are written in this one function. |
| `revenueRunRateOf(income, asOf)` | The last complete month's revenue times 12, or null. |
| `expenseRunRateOf(income, asOf)` | The last complete month's expenses times 12, or null. |
| `cashFlowPositiveOf(months)` | `CashFlowPositive`: `Positive` with `since`, `Projected` with `month`, or `Unknown`. |
| `cashSummaryOf(cash, income, asOf)` | `CashSummary`, from rows. |
| `addMonths`, `addMonthsToDay`, `addDays`, `dayOf`, `monthOf` | Calendar arithmetic on `"2026-12"` and `"2026-12-22"`. |

## Templates

| Import | Tag | Attributes |
|---|---|---|
| `@elements/metrics-cash/templates/cash-chart` | `<CashChart>` | `months`, `onMonth`, `currency` |
| `@elements/metrics-cash/templates/burn-chart` | `<BurnChart>` | `months`, `onMonth`, `currency` |

## Pages

| Folder | Tag | Data type | Route in an app | `load` checks |
|---|---|---|---|---|
| `pages/runway` | `<Runway>` | `RunwayData` | A path the app chooses, such as `/metrics/runway` | `MetricsCashAction.Read` |

The page's `<h1>` is the `title` its `load` returns, which is `"Runway"`. An
app that names the page differently in its menu sets `data.title` in its
route before it renders the template.

```ts
// app/pages/metrics/runway/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-cash/pages/runway";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({ data: load(req, res) });
}
```

```ehtml
// app/pages/metrics/runway/template.ehtml
import "./style.css";
import type { RunwayData } from "@elements/metrics-cash/pages/runway";
import { Runway } from "@elements/metrics-cash/pages/runway/template";

<html lang="en" (data: RunwayData)>
  <head>
    <title>{data.title}</title>
  </head>
  <body>
    <Runway {data} />
  </body>
</html>
```
