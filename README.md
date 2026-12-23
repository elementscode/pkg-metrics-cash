# @elements/metrics-cash

Cash burn, runway and run rate for a company, with one page that shows them.
The package has no table and imports no other catalog package. The app passes
two functions that return the months, and every number is worked out from
those rows.

## Definitions

- **Cash** is what the bank and cash accounts hold less what the cards owe.
- **Net burn** of a month is cash out less cash in. Below zero, cash grew by
  that much.
- **Gross burn** of a month is cash out.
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
        requireFinance();
    }
  },
  cashByMonth,
  incomeByMonth,
});
```

Options, from the app's `config.jsoc`:

| Option | Type | Default | What it sets |
|---|---|---|---|
| `path` | `string` | `"/metrics/runway"` | Where the app routes the runway page. |
| `monthPath` | `string` | `""` | The start of the link to one month's statements. The month, `2026-08`, is added to its end. Empty, a month is plain text. |
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

Hooks:

| Hook | Type | What it does |
|---|---|---|
| `authorize` | `(action: MetricsCashAction) => unknown` | Throws to refuse. With none passed, the page refuses. The package waits for it, so it can read roles from the database. |
| `cashByMonth` | `() => CashMonth[] \| Promise<CashMonth[]>` | Each month up to the running one: `{ month, endingCents, inCents, outCents }`. Money moved between two of the company's own accounts is neither cash in nor cash out. |
| `incomeByMonth` | `() => IncomeMonth[] \| Promise<IncomeMonth[]>` | Each month's `{ month, revenueCents, expensesCents }`. |

| `MetricsCashAction` | Guards |
|---|---|
| `Read` | The runway page's `load`. |

## Functions

Server functions, which call the hooks:

| Function | Returns |
|---|---|
| `cashSummary(asOf?)` | `CashSummary`: every number below, for a day. |
| `runway(asOf?)` | `Runway \| null`: the runway on a day. |
| `today()` | Today as a UTC day. |

Pure functions, which take rows:

| Function | Returns |
|---|---|
| `netBurnOf(month)` | Cash out less cash in, in cents. |
| `grossBurnOf(month)` | Cash out, in cents. |
| `burnByMonthOf(cash, asOf)` | `BurnMonth[]`: starting cash, cash in, cash out, net burn and ending cash of each month. |
| `averageBurnOf(months, count?)` | The average net burn of the last complete months, or null. |
| `runwayOf(cashCents, averageBurnCents, asOf)` | `Runway`: `Burning` with `months` and `runsOutOn`, or `NotBurning`. |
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
| `pages/runway` | `<Runway>` | `RunwayData` | `<path>` | `MetricsCashAction.Read` |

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
