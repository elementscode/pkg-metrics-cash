# @elements/metrics-cash

Cash burn, runway and run rate for a company, with one page that shows them.
The package has no table and imports no other catalog package. The app passes
two functions that return the months, and every number is worked out from
those rows.

## Integration

Each block below is copied from the `services` scaffold, where the
build type checks it.

### Install

```bash Terminal
elements install @elements/metrics-cash
```

The package has no table and reads cash, revenue and expenses through two
hooks, so the app also needs a package that keeps the books. The `services`
app installs `@elements/accounting-ledger`.

### Config Keys

```jsoc config.jsoc
metricsCash: {
  currency: "USD",
},
```

`currency` is the currency every amount is written in. The key works in
development with no value, because `currency` is then `"USD"`, and it needs
no other value in production. The section holds no path: the app's
`index.ts` routes the page, and the app's wrapper template passes the page
its links.

### Setup

The `configure` call goes in the app's `setup/packages.ts`, which the web
server, the job worker and the tests all run.

```ts setup/packages.ts
import config from "#config";
import * as metricsCash from "@elements/metrics-cash";
import { authorizeMetricsCash } from "#app/shared/guard";
import { cashByMonth, incomeByMonth } from "#app/shared/metrics/cash";

metricsCash.configure(config.metricsCash, {
  authorize: authorizeMetricsCash,
  cashByMonth: () => cashByMonth(),
  incomeByMonth,
});
```

### Routes

The package has one page and no router. The app routes the page in
`index.ts`, at a path the app chooses.

```ts index.ts
import metricsRunway from "#app/pages/metrics/runway";

app.route("/b/metrics/runway", metricsRunway);
```

The route is a wrapper page of the app: a folder with two files. `index.ts`
calls the package's `load(req, res)`, and `template.ehtml` holds `<html>`,
the app's layout and the package's template. `shellFor`, `Shell`,
`SiteLayout`, the favicon and `style.css` are the app's own files.

The wrapper template passes `<Runway>` its `links`. `links.month` is given a
month, such as `2026-08`, and returns the address of the app's page for that
month. A month of a chart and of the table opens that address. The example
returns the statements page of `@elements/accounting-ledger`, at the path
this app routes it.

```ts app/pages/metrics/runway/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-cash/pages/runway";
import { shellFor } from "#app/shared/shell";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    shell: shellFor(req),
    data: load(req, res),
  });
}
```

```ehtml app/pages/metrics/runway/template.ehtml
import "./style.css";
import favicon from "#app/shared/assets/favicons/favicon.svg";
import type { RunwayData } from "@elements/metrics-cash/pages/runway";
import { Runway } from "@elements/metrics-cash/pages/runway/template";
import { Shell } from "#app/shared/site";
import { SiteLayout } from "#app/shared/templates/site-layout";

<html lang="en" class="page-metrics-runway" (
  shell: Shell = { sidebarOpen: true, userName: "" },
  data: RunwayData,
)>
  <head>
    <title>{data.title}</title>
    <meta name="description" content="Cash, net burn, runway and revenue run rate, with cash and burn by month.">
    <link rel="icon" type="image/svg+xml" href={favicon} />
  </head>
  <body>
    <SiteLayout {shell} active="runway">
      <Runway
        {data}
        links={{
          month: (month) => `/b/books/statements?span=month&period=${month}`,
        }}
      />
    </SiteLayout>
  </body>
</html>
```

### Menu

The page has one menu entry, in the list of the app's menu file,
`app/shared/templates/site-layout/index.ehtml`. `audience` is a field of the
`services` scaffold's menu: the app shows the link to people with the finance
role.

```ts app/shared/templates/site-layout/index.ehtml
{ page: "runway", label: "Runway", href: "/b/metrics/runway", icon: "calendar", audience: "finance" },
```

### Hooks

The package has three hooks, and the `configure` call above passes all
three.

`cashByMonth` and `incomeByMonth` connect the package to
`@elements/accounting-ledger`. `cashByMonth` returns the cash at the end of
each month with the cash that came in and went out during the month, and
`incomeByMonth` returns each month's revenue and expenses. Without the two
hooks the page throws an `Error` that names the hook to pass. The two
functions below are from `app/shared/metrics/cash.ts` of the `services`
app. `journalCash`, `cashAccountIds` and `equityAccountIds` are functions of
the same file: `journalCash` returns, from the ledger's journal lines, one
amount for each transaction that changed cash, and the other two return the
ids of the ledger's cash accounts and equity accounts.

```ts app/shared/metrics/cash.ts
import * as ledger from "@elements/accounting-ledger";
import * as metricsCash from "@elements/metrics-cash";
import type { CashMonth, IncomeMonth } from "@elements/metrics-cash/models";

/** @server */
export function cashByMonth(asOf: string = new Date().toISOString().slice(0, 10)): CashMonth[] {
  const history = journalCash(ledger.journalEntries({ to: asOf }), cashAccountIds(), equityAccountIds());

  return metricsCash.cashByMonthOf(history, asOf.slice(0, 7));
}

/** @server */
export function incomeByMonth(): IncomeMonth[] {
  return ledger.incomeByMonth(ledger.listAccounts(), ledger.journalEntries()).map((each) => {
    return { month: each.month, revenueCents: each.revenueCents, expensesCents: each.costCents };
  });
}
```

`authorize` connects the package to the package that signs people in. The
package passes the hook a `MetricsCashAction` and allows the action only
when the hook returns `true`. The `services` scaffold keeps one row for each
action in `app/shared/guard.ts`, and `@elements/auth` checks the signed-in
user's roles. `FINANCE` is the app's list of role names,
`["staff", "finance"]`.

```ts app/shared/guard.ts
import * as auth from "@elements/auth";
import { MetricsCashAction } from "@elements/metrics-cash/models";
import { FINANCE } from "./access";

const METRICS_CASH: Record<MetricsCashAction, string[]> = {
  [MetricsCashAction.Read]: FINANCE,
};

/** @server */
export function authorizeMetricsCash(action: MetricsCashAction): boolean {
  auth.requireRoles(METRICS_CASH[action]);

  return true;
}
```

## Tables

The package has no table, no migration and no Postgres enum. It writes no
rows.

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

## Configuration

"Integration" above has the `configure` call as an app writes it. The
options come from the app's `config.jsoc`:

| Option | Type | Default | What it sets |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Hooks

| Hook | Type | What it does |
|---|---|---|
| `authorize` | `(action: MetricsCashAction) => boolean \| Promise<boolean>` | Returns `true` to allow the action. `false`, no return value or a throw refuses. With none passed, the page refuses. The package waits for it, so it can read roles from the database. A hook may throw `AuthError` so a person who is not signed in is sent to sign in. |
| `cashByMonth` | `() => CashMonth[] \| Promise<CashMonth[]>` | Each month up to the running one: `{ month, endingCents, inCents, outCents }`. Money moved between two of the company's own accounts is neither cash in nor cash out, and neither is an opening balance. `cashByMonthOf` builds the rows from openings and movements and keeps that rule. |
| `incomeByMonth` | `() => IncomeMonth[] \| Promise<IncomeMonth[]>` | Each month's `{ month, revenueCents, expensesCents }`. |

## Permissions

| `MetricsCashAction` | Guards |
|---|---|
| `Read` | The runway page's `load`. |

## Exports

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

## Pages

| Folder | Tag | Data type | Links type | Route in an app | `load` checks |
|---|---|---|---|---|---|
| `pages/runway` | `<Runway>` | `RunwayData` | `RunwayLinks` | A path the app chooses, such as `/metrics/runway` | `MetricsCashAction.Read` |

`<Runway>` takes two attributes, `data` and `links`, and both are required.
`RunwayLinks` is exported from `@elements/metrics-cash/pages/runway`:

```ts src/pages/runway/index.ts
export interface RunwayLinks {
  month: (month: string) => string;
}
```

The page's `<h1>` is the `title` its `load` returns, which is `"Runway"`. An
app that names the page differently in its menu sets `data.title` in its
route before it renders the template. "Routes" in "Integration" has the two
files of an app page.

## Templates

| Import | Tag | Attributes |
|---|---|---|
| `@elements/metrics-cash/templates/cash-chart` | `<CashChart>` | `months`, `onMonth`, `currency` |
| `@elements/metrics-cash/templates/burn-chart` | `<BurnChart>` | `months`, `onMonth`, `currency` |

## Tests

`src/test.ts` checks the `authorize` hook and the runway page.
`src/metrics.test.ts` checks each pure function over rows written in the
file.
