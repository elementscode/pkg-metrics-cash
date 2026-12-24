import { Request, Response, equal, session, test } from "@elements/app";
import { configure } from "./configure";
import { LONGEST_MONTHS, addMonths, cashFlowPositiveOf, cashSummaryOf, dayOf, monthOf, runwayOf } from "./metrics";
import { CashFlowState, CashMonth, RunwayState } from "./models";
import load from "./pages/runway";
import { Runway as RunwayPage } from "./pages/runway/template";

const REQ = { params: {}, query: {} } as unknown as Request;
const RES = {} as Response;

/* The month a number of months before this one. */
function monthsAgo(count: number): string {
  return addMonths(monthOf(dayOf(new Date())), -count);
}

/*
 * A company with $100,000,000,000 that burns one cent a month: its cash
 * lasts ten trillion months, and no calendar has the day that ends on.
 */
function oneCentAMonth(): CashMonth[] {
  return [
    { month: monthsAgo(3), endingCents: 10000000000002, inCents: 0, outCents: 1 },
    { month: monthsAgo(2), endingCents: 10000000000001, inCents: 0, outCents: 1 },
    { month: monthsAgo(1), endingCents: 10000000000000, inCents: 0, outCents: 1 },
    { month: monthsAgo(0), endingCents: 10000000000000, inCents: 0, outCents: 0 },
  ];
}

/*
 * A company whose burn falls by half a cent a month from $1,000,000: at
 * that rate it reaches zero in two hundred million months.
 */
function burnFallingByACent(): CashMonth[] {
  return [
    { month: monthsAgo(3), endingCents: 900000000, inCents: 0, outCents: 100000001 },
    { month: monthsAgo(2), endingCents: 800000000, inCents: 0, outCents: 100000000 },
    { month: monthsAgo(1), endingCents: 700000000, inCents: 0, outCents: 100000000 },
    { month: monthsAgo(0), endingCents: 700000000, inCents: 0, outCents: 0 },
  ];
}

test("a runway longer than a calendar", () => {
  test("runwayOf gives a runway of millions of months as 1,200 months, with a day", () => {
    equal(LONGEST_MONTHS, 1200);

    const runway = runwayOf(10000000000000, 1, "2026-12-24");

    equal(runway.state, RunwayState.Burning);
    equal(runway.state === RunwayState.Burning && runway.months, 1200);
    equal(runway.state === RunwayState.Burning && runway.runsOutOn, "2126-12-24");
    equal(runway.state === RunwayState.Burning && runway.isShort, false);

    // A runway of exactly the longest, and one a month shorter, are as they were.
    const longest = runwayOf(120000, 100, "2026-12-24");
    const shorter = runwayOf(119900, 100, "2026-12-24");

    equal(longest.state === RunwayState.Burning && longest.months, 1200);
    equal(shorter.state === RunwayState.Burning && shorter.months, 1199);
    equal(shorter.state === RunwayState.Burning && shorter.runsOutOn, "2126-11-24");
  });

  test("a burn that would reach zero in millions of months has no cash-flow positive month", () => {
    const summary = cashSummaryOf(burnFallingByACent(), [], dayOf(new Date()));

    equal(summary.cashFlowPositive, { state: CashFlowState.Unknown });
    equal(cashFlowPositiveOf(summary.months), { state: CashFlowState.Unknown });
  });

  test("the runway page loads and draws for both companies", async () => {
    session.login("019b0000-0000-7000-8000-0000000000a1");

    for (const cash of [oneCentAMonth(), burnFallingByACent()]) {
      configure({}, { authorize: () => true, cashByMonth: () => cash, incomeByMonth: () => [] });

      const data = await load(REQ, RES);
      const page = new RunwayPage({ data, links: { month: null } }).toHtml();

      equal(data.summary.runway?.state, RunwayState.Burning);
      equal(page.includes("Cash runs out on"), true);
    }
  });
});
