![The runway page: cash on hand, net burn, runway and revenue run rate, with charts of ending cash and net burn by month.](.github/metrics-cash.png)

# @elements/metrics-cash

Cash burn, runway and run rate for a company, with one page that shows them.
The app passes two hooks that return the months of cash and income from its
books, and the package calls them on each page load. Money is an integer
number of cents, a month is `"2026-08"` and a day `"2026-08-31"`.

Install [Elements](https://elements.dev), then add this package to your app:

```bash Terminal
elements install @elements/metrics-cash
```

Or tell your agent to add `@elements/metrics-cash` to your app.

## Integration

### Install

```bash Terminal
elements install @elements/metrics-cash
```

### Config Keys

No key must be set. The one option, `currency`, has a default: see
Configuration.

### Setup

```ts setup/packages.ts
import * as auth from "@elements/auth";
import * as metricsCash from "@elements/metrics-cash";
import { MetricsCashAction } from "@elements/metrics-cash/models";

/** @server */
export function authorizeMetricsCash(action: MetricsCashAction): boolean {
  switch (action) {
    case MetricsCashAction.Read:
      auth.requireRoles(["finance"]);

      return true;

    default:
      return false;
  }
}

metricsCash.configure({}, {
  authorize: authorizeMetricsCash,
  cashByMonth: () => [],
  incomeByMonth: () => [],
});
```

All three hooks are required: the page throws without one. This `authorize`
allows the runway page to a user with the `finance` role of
`@elements/auth`, which reads the user's roles from its tables. With the two
empty lists the page says "No cash yet."

### Routes

```ts index.ts
import metricsRunway from "#app/pages/metrics/runway";

app.route("/metrics/runway", metricsRunway);
```

```ts app/pages/metrics/runway/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-cash/pages/runway";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    data: load(req, res),
  });
}
```

```ehtml app/pages/metrics/runway/template.ehtml
import "./style.css";
import type { RunwayData } from "@elements/metrics-cash/pages/runway";
import { Runway } from "@elements/metrics-cash/pages/runway/template";

<html lang="en" (
  data: RunwayData,
)>
  <head><title>{data.title}</title></head>
  <body>
    <Runway {data} links={{ month: null }} />
  </body>
</html>
```

```css app/pages/metrics/runway/style.css
@import "#app/shared/styles/page.css";
```

`month` is the app's page for one month. With `null` a month is text with no
link. An app that routes the statements page of
`@elements/accounting-ledger` at `/books/statements` passes
``month: (month: string) => `/books/statements?span=month&period=${month}` ``.

### Menu

| Path | Label | Icon |
|---|---|---|
| `/metrics/runway` | Runway | `calendar` |

### Hooks

An app with `@elements/accounting-ledger` passes these two functions in
place of the two `() => []`.

```ts app/shared/metrics/cash.ts
import * as ledger from "@elements/accounting-ledger";
import * as metricsCash from "@elements/metrics-cash";
import type { CashMonth, IncomeMonth } from "@elements/metrics-cash/models";

/** @server */
export function cashByMonth(): CashMonth[] {
  const cash = new Set(ledger.cashAccounts().map((account) => account.id));

  const movements = ledger
    .journalEntries()
    .filter((line) => cash.has(line.accountId))
    .map((line) => ({ day: ledger.toDay(line.postedOn), cents: line.debitCents - line.creditCents }));

  return metricsCash.cashByMonthOf({ openings: [], movements }, new Date().toISOString().slice(0, 7));
}

/** @server */
export function incomeByMonth(): IncomeMonth[] {
  return ledger.incomeByMonth(ledger.listAccounts(), ledger.journalEntries()).map((each) => {
    return { month: each.month, revenueCents: each.revenueCents, expensesCents: each.costCents };
  });
}
```

This `cashByMonth` counts every journal line of a cash account as cash in or
cash out, a transfer between two cash accounts included.
`elements scaffold show services` describes an app with
`@elements/metrics-cash`.

## Hooks

`configure(opts?: MetricsCashOptions, hooks?: MetricsCashHooks): void`. The
package awaits each hook.

| Hook | Type | Returns |
|---|---|---|
| `authorize` | `(action: MetricsCashAction) => boolean \| Promise<boolean>` | `true` to allow the action. Any other value, and no hook, is a `ForbiddenError`. An error the hook throws is thrown on unchanged. With nobody signed in the package throws `AuthError`, which an app's guard sends to sign in, and does not call the hook. The one action is `MetricsCashAction.Read`, which the runway page's `load` passes. |
| `cashByMonth` | `() => CashMonth[] \| Promise<CashMonth[]>` | Each month up to the running one: `{ month, endingCents, inCents, outCents }`. Money moved between two of the company's own accounts is neither cash in nor cash out, and neither is an opening balance. |
| `incomeByMonth` | `() => IncomeMonth[] \| Promise<IncomeMonth[]>` | Each month's `{ month, revenueCents, expensesCents }`. |

## Configuration

| Option | Type | Default | Meaning |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## API

Each function is imported from `@elements/metrics-cash`, and each type and
enum also from `@elements/metrics-cash/models`. `cashSummary` and `today`
have the `@server` build tag and call the hooks. The other functions compute
from their arguments.

| Function | Returns |
|---|---|
| `cashSummary(asOf?)`, `cashSummaryOf(cash, income, asOf)` | `CashSummary`, every number of the runway page for a day: `asOf`, `months` (`BurnMonth[]`), `cashCents`, `averagedMonths`, `cashFlowPositive`, and six members that are null when no month is complete: `lastMonth`, `averageBurnCents`, `runway`, `revenueRunRateCents`, `lastMonthRevenueCents` and `expenseRunRateCents`. |
| `today()` | Today on the app server's clock, as its local day. |
| `netBurnOf(month)` | Cash out less cash in, in cents. Below zero, cash grew by that much. |
| `cashByMonthOf(history, lastMonth)` | `CashMonth[]` from `{ openings, movements }`, each a list of `{ day, cents }`. A movement is cash in or cash out of its month. An opening is the balance an account held when the books began, or money the owners put in: it adds to the month's ending cash and is no month's cash in. |
| `burnByMonthOf(cash, asOf)` | `BurnMonth[]`: `{ month, startingCents, inCents, outCents, netBurnCents, endingCents, complete }`. `complete` is false for the running month. |
| `averageBurnOf(months, count?)` | The average net burn of the last three complete months, or null. |
| `runwayOf(cashCents, averageBurnCents, asOf)` | `Runway`: cash divided by the average burn. `RunwayState.Burning` with `months`, `runsOutOn` and `isShort`, or `RunwayState.NotBurning` when the average burn is zero or below. `isShort` is true for fewer than `SHORT_RUNWAY_MONTHS` (6) months. The maximum of `months` is 1,200, which is 100 years: a longer runway is given as 1,200. |
| `runwayTextOf(runway, currency?)` | `{ value, detail, tone }`: `"14.2 months"`, `"Cash runs out on Feb 22, 2028"`, and `"good"`, `"bad"` for a short runway, or `"neutral"`. |
| `revenueRunRateOf(income, asOf)`, `expenseRunRateOf(income, asOf)` | The last complete month's revenue or expenses times 12, or null. |
| `cashFlowPositiveOf(months)` | `Positive` with `since`, the first of the latest complete months in a row in which cash did not go down. `Projected` with `month` when the burn fell over the last three complete months and reaches zero in that month at the same rate, at most 1,200 months after the last complete month. Otherwise `Unknown`. |
| `addMonths`, `addMonthsToDay`, `addDays`, `dayOf`, `monthOf` | Calendar arithmetic on months and days. |

`ABOUT.cash`, `ABOUT.netBurn`, `ABOUT.runway` and `ABOUT.revenueRunRate`
each explain one number, for the `info` attribute of a `StatCard` of
`@elements/ui`.

`<CashChart>` from `@elements/metrics-cash/templates/cash-chart` and
`<BurnChart>` from `.../templates/burn-chart` take `months` (the `months` of
a `CashSummary`), `onMonth: (month: string) => unknown`, called with the
month a person clicks, and `currency`.

## Tests

`elements test` runs them. `src/metrics.test.ts` checks each function that
computes from its arguments.
