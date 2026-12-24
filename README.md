# @elements/metrics-cash

Cash burn, runway and run rate for a company, with one page that shows them.
The package has no table and imports no other catalog package. The app passes
two hooks that return the months, and the package computes every number from
those rows. Money is an integer number of cents, a month is written
`"2026-08"` and a day `"2026-08-31"`.

## Integration

### Install

```bash Terminal
elements install @elements/metrics-cash
```

### Config Keys

No key must be set. The one option, `currency`, has a working default, listed
under "Configuration".

### Setup

```ts setup/packages.ts
import { session } from "@elements/app";
import * as metricsCash from "@elements/metrics-cash";

metricsCash.configure({}, {
  authorize: () => session.isLoggedIn(),
  cashByMonth: () => [],
  incomeByMonth: () => [],
});
```

The page refuses every request without `authorize`, and throws an `Error`
that names the hook without `cashByMonth` or `incomeByMonth`. With the two
empty lists the page says "No cash yet." The package stores nothing and
reads no bank account: it calls both hooks on each page load, and every
number comes from their rows.

### Routes

This one page works by itself: the runway page.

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
import "#app/shared/styles/page.css";
import type { RunwayData } from "@elements/metrics-cash/pages/runway";
import { Runway } from "@elements/metrics-cash/pages/runway/template";

<html lang="en" (
  data: RunwayData,
)>
  <head>
    <title>{data.title}</title>
  </head>
  <body>
    <Runway {data} links={{ month: null }} />
  </body>
</html>
```

`month` is the app's page for one month, such as the month's statements. With
`null` a month of the table is text with no link and a click on a month of a
chart opens nothing. An app that routes the statements page of
`@elements/accounting-ledger` at `/books/statements` passes
``month: (month: string) => `/books/statements?span=month&period=${month}` ``
in place of the `null`. The function is given the month as `"2026-08"`.

### Menu

- Path: `/metrics/runway`
- Label: "Runway"
- Icon: `calendar`

### Hooks

`cashByMonth` and `incomeByMonth` are the two hooks the package cannot work
without. An app with no ledger returns `[]` from both, as in "Setup". An app
with `@elements/accounting-ledger` returns the ledger's months, and passes
the two functions below in place of the two `() => []`.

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
cash out. The scaffold's function also leaves out a transfer between two cash
accounts and counts money the owners paid in as an opening.

The services scaffold shows this package in a full app:
`apps/services/setup/packages.ts`, `apps/services/app/shared/metrics/cash.ts`
and `apps/services/app/pages/metrics/runway/template.ehtml`.

## Exports

Each function is exported from `@elements/metrics-cash`, and each type and
enum also from `@elements/metrics-cash/models`. `cashSummary` and `today`
have the `@server` build tag and call the hooks. The other functions compute
from their arguments.

| Function | Returns |
|---|---|
| `cashSummary(asOf?)` | `CashSummary`: every number of the runway page, for a day. Its members are `asOf`, `months` (`BurnMonth[]`), `cashCents`, `lastMonth`, `averagedMonths`, `averageBurnCents`, `runway`, `revenueRunRateCents`, `lastMonthRevenueCents`, `expenseRunRateCents` and `cashFlowPositive`. `lastMonth`, `averageBurnCents`, `runway` and the three members about revenue and expenses are null when no month is complete. |
| `today()` | Today on the app server's clock, as its local day. |
| `netBurnOf(month)` | Cash out less cash in, in cents. Below zero, cash grew by that much. |
| `cashByMonthOf(history, lastMonth)` | `CashMonth[]` from a `CashHistory`, which is `{ openings, movements }`, each a list of `{ day, cents }`. A movement is cash in or cash out of its month. An opening is the balance an account held when the books began, or money the owners put in: it adds to the month's ending cash and is no month's cash in. |
| `burnByMonthOf(cash, asOf)` | `BurnMonth[]`: `{ month, startingCents, inCents, outCents, netBurnCents, endingCents, complete }` for each month. `complete` is false for the running month. |
| `averageBurnOf(months, count?)` | The average net burn of the last three complete months, or null. The running month is not counted. |
| `runwayOf(cashCents, averageBurnCents, asOf)` | `Runway`: cash divided by the average burn. `RunwayState.Burning` with `months`, `runsOutOn` and `isShort`, or `RunwayState.NotBurning` when the average burn is zero or below. `isShort` is true for fewer than `SHORT_RUNWAY_MONTHS` (6) months. |
| `runwayTextOf(runway, currency?)` | `RunwayText`: `{ value, detail, tone }`. `value` is `"14.2 months"`, `"Not burning"`, or `"No month yet"` for a runway of null. `detail` is the sentence under the number, such as `"Cash runs out on Feb 22, 2028"`. `tone` is `"good"`, `"bad"` for a short runway, or `"neutral"`. |
| `revenueRunRateOf(income, asOf)` | The last complete month's revenue times 12, or null. |
| `expenseRunRateOf(income, asOf)` | The last complete month's expenses times 12, or null. |
| `cashFlowPositiveOf(months)` | `CashFlowPositive`. `Positive` with `since`: the first month of the run of complete months, up to the last one, in which cash did not go down. `Projected` with `month`: cash still goes down, the burn fell over the last three complete months, and it reaches zero in that month at the same rate. Otherwise `Unknown`. |
| `cashSummaryOf(cash, income, asOf)` | `CashSummary`, from rows. |
| `addMonths`, `addMonthsToDay`, `addDays`, `dayOf`, `monthOf` | Calendar arithmetic on months and days. `dayOf` gives the day of a time on the app server's clock. |

`ABOUT` holds one or two sentences on each of the four numbers of the runway
page: `ABOUT.cash`, `ABOUT.netBurn`, `ABOUT.runway` and
`ABOUT.revenueRunRate`. The page shows each sentence behind the info button
of the number's card, and an app's own page passes one to the `info`
attribute of a `StatCard` of `@elements/ui`.

| Template | Import | Attributes |
|---|---|---|
| `<CashChart>` | `@elements/metrics-cash/templates/cash-chart` | `months`, `onMonth`, `currency` |
| `<BurnChart>` | `@elements/metrics-cash/templates/burn-chart` | `months`, `onMonth`, `currency` |

`months` is the `months` of a `CashSummary`: `<CashChart>` reads `month` and
`endingCents` of each row, and `<BurnChart>` reads `month` and
`netBurnCents`. `onMonth: (month: string) => unknown` is called with the
month a person clicks.

## Hooks

The package waits for each hook, so a hook can be `async`.

| Hook | Type | Returns |
|---|---|---|
| `authorize` | `(action: MetricsCashAction) => boolean \| Promise<boolean>` | `true` to allow the action. Any other value refuses with a `ForbiddenError`, and so does no hook. An error the hook throws, such as an `AuthError`, is thrown on unchanged. |
| `cashByMonth` | `() => CashMonth[] \| Promise<CashMonth[]>` | Each month up to the running one: `{ month, endingCents, inCents, outCents }`. Money moved between two of the company's own accounts is neither cash in nor cash out, and neither is an opening balance. |
| `incomeByMonth` | `() => IncomeMonth[] \| Promise<IncomeMonth[]>` | Each month's `{ month, revenueCents, expensesCents }`. |

## Pages

| Folder | Tag | Data type | Links type | `load` checks |
|---|---|---|---|---|
| `pages/runway` | `<Runway>` | `RunwayData` | `RunwayLinks` | `MetricsCashAction.Read` |

`RunwayLinks` is `{ month: ((month: string) => string) | null }`. The page's
`<h1>` is `data.title`, which `load` sets to `"Runway"`.

## Configuration

`configure(opts?: MetricsCashOptions, hooks?: MetricsCashHooks): void`

| Option | Type | Default | Meaning |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Permissions

| `MetricsCashAction` | Functions that pass it |
|---|---|
| `Read` | The runway page's `load`. |

## Tests

`src/test.ts` checks the `authorize` hook and the runway page.
`src/metrics.test.ts` checks each function that computes from its arguments,
over rows written in the file.
