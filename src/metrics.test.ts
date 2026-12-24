import { test, equal } from "@elements/app";
import {
  addDays,
  addMonths,
  addMonthsToDay,
  averageBurnOf,
  burnByMonthOf,
  cashByMonthOf,
  cashFlowPositiveOf,
  cashSummaryOf,
  dayOf,
  expenseRunRateOf,
  netBurnOf,
  revenueRunRateOf,
  runwayOf,
  runwayTextOf,
} from "./metrics";
import { CashFlowState, CashMonth, IncomeMonth, RunwayState } from "./models";

/* A month of cash in whole dollars, so a test reads as the numbers it checks. */
function month(name: string, endingDollars: number, inDollars: number, outDollars: number): CashMonth {
  return { month: name, endingCents: endingDollars * 100, inCents: inDollars * 100, outCents: outDollars * 100 };
}

/*
 * A company that burns $100,000 a month: $20,000 comes in and $120,000 goes
 * out in each of three months, from $900,000 down to $600,000 at the end of
 * June. July is running.
 */
const BURNING: CashMonth[] = [
  month("2026-04", 800000, 20000, 120000),
  month("2026-05", 700000, 20000, 120000),
  month("2026-06", 600000, 20000, 120000),
  month("2026-07", 600000, 0, 0),
];

/*
 * A company that burned until June and has grown since: cash fell by
 * $30,000 and $10,000, then grew by $20,000, $40,000 and $60,000.
 * December is running and has grown by $5,000 so far.
 */
const GROWING: CashMonth[] = [
  month("2026-07", 470000, 90000, 120000),
  month("2026-08", 460000, 110000, 120000),
  month("2026-09", 480000, 140000, 120000),
  month("2026-10", 520000, 160000, 120000),
  month("2026-11", 580000, 180000, 120000),
  month("2026-12", 585000, 45000, 40000),
];

test("the day of a time is the day on the server's clock", () => {
  // Half past eleven at night on the server's clock is still that day,
  // in whatever time zone the server runs.
  equal(dayOf(new Date(2026, 11, 23, 23, 30)), "2026-12-23");
  equal(dayOf(new Date(2026, 11, 24, 0, 30)), "2026-12-24");
});

test("the day and month arithmetic follows the calendar", () => {
  equal(addMonths("2026-11", 2), "2027-01");
  equal(addMonths("2026-01", -1), "2025-12");
  equal(addMonthsToDay("2026-01-31", 1), "2026-02-28");
  equal(addMonthsToDay("2026-06-30", 6), "2026-12-30");
  equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("an opening balance is cash the company holds and is no month's cash in", () => {
  // The books begin on March 10 with $500,000 in the bank. In March
  // $20,000 came in and $120,000 went out, and April had no movement.
  const months = cashByMonthOf(
    {
      openings: [{ day: "2026-03-10", cents: 50000000 }],
      movements: [
        { day: "2026-03-12", cents: 2000000 },
        { day: "2026-03-28", cents: -12000000 },
      ],
    },
    "2026-04",
  );

  equal(months, [
    { month: "2026-03", endingCents: 40000000, inCents: 2000000, outCents: 12000000 },
    { month: "2026-04", endingCents: 40000000, inCents: 0, outCents: 0 },
  ]);

  // March burned $100,000, not less the $500,000 it opened with, and it started with the opening balance.
  const burn = burnByMonthOf(months, "2026-05-02");

  equal(burn[0].netBurnCents, 10000000);
  equal(burn[0].startingCents, 50000000);
  equal(averageBurnOf(burn), 5000000);
});

test("money owners put in later adds to cash and is not cash in", () => {
  const months = cashByMonthOf(
    {
      openings: [
        { day: "2026-01-05", cents: 10000000 },
        { day: "2026-03-02", cents: 90000000 },
      ],
      movements: [{ day: "2026-02-15", cents: -4000000 }],
    },
    "2026-03",
  );

  equal(months.map((each) => [each.month, each.endingCents, each.inCents, each.outCents]), [
    ["2026-01", 10000000, 0, 0],
    ["2026-02", 6000000, 0, 4000000],
    ["2026-03", 96000000, 0, 0],
  ]);
});

test("a history with no opening and no movement has no month", () => {
  equal(cashByMonthOf({ openings: [], movements: [] }, "2026-04"), []);
});

test("net burn is cash out less cash in", () => {
  equal(netBurnOf(month("2026-04", 800000, 20000, 120000)), 10000000);

  // Cash grew by $60,000, so the net burn is below zero.
  equal(netBurnOf(month("2026-11", 580000, 180000, 120000)), -6000000);
});

test("each month's starting cash is its ending cash less cash in plus cash out", () => {
  const months = burnByMonthOf(BURNING, "2026-07-10");

  equal(months.map((each) => each.startingCents), [90000000, 80000000, 70000000, 60000000]);
  equal(months.map((each) => each.netBurnCents), [10000000, 10000000, 10000000, 0]);

  // The month of the "as of" day is still running.
  equal(months.map((each) => each.complete), [true, true, true, false]);
});

test("the months are put in order, the oldest first", () => {
  const months = burnByMonthOf([BURNING[2], BURNING[0], BURNING[1]], "2026-07-10");

  equal(months.map((each) => each.month), ["2026-04", "2026-05", "2026-06"]);
});

test("the average burn counts the last three complete months and not the running one", () => {
  // July to November: 30,000, 10,000, -20,000, -40,000, -60,000. The
  // last three average -40,000. December is running and is left out.
  equal(averageBurnOf(burnByMonthOf(GROWING, "2026-12-22")), -4000000);
  equal(averageBurnOf(burnByMonthOf(GROWING, "2026-12-22"), 5), -1600000);
  equal(averageBurnOf(burnByMonthOf(BURNING, "2026-07-10")), 10000000);
});

test("the average burn of no complete month is null", () => {
  equal(averageBurnOf(burnByMonthOf([month("2026-07", 600000, 0, 0)], "2026-07-10")), null);
  equal(averageBurnOf([]), null);
});

test("a burning company has a runway in months and the day cash runs out", () => {
  // $600,000 at $100,000 a month is six months. Six months after
  // June 30 is December 30.
  equal(runwayOf(60000000, 10000000, "2026-06-30"), {
    state: RunwayState.Burning,
    averageBurnCents: 10000000,
    months: 6,
    runsOutOn: "2026-12-30",
    isShort: false,
  });

  // $250,000 at $100,000 a month is two and a half months: two months
  // after January 31 is March 31, and half a month is fifteen days more.
  equal(runwayOf(25000000, 10000000, "2026-01-31"), {
    state: RunwayState.Burning,
    averageBurnCents: 10000000,
    months: 2.5,
    runsOutOn: "2026-04-15",
    isShort: true,
  });
});

test("a company with no cash left runs out on the day itself", () => {
  equal(runwayOf(0, 10000000, "2026-06-30"), {
    state: RunwayState.Burning,
    averageBurnCents: 10000000,
    months: 0,
    runsOutOn: "2026-06-30",
    isShort: true,
  });
});

test("a company whose cash grows is not burning and has no number of months", () => {
  const growing = runwayOf(58500000, -4000000, "2026-12-22");

  equal(growing, { state: RunwayState.NotBurning, averageBurnCents: -4000000 });
  equal("months" in growing, false);
  equal("runsOutOn" in growing, false);

  // Level cash does not run out either.
  equal(runwayOf(58500000, 0, "2026-12-22"), { state: RunwayState.NotBurning, averageBurnCents: 0 });
});

test("a runway in words has its months, the day cash runs out and a bad tone when it is short", () => {
  equal(runwayTextOf(runwayOf(60000000, 10000000, "2026-06-30")), {
    value: "6 months",
    detail: "Cash runs out on Dec 30, 2026",
    tone: "neutral",
  });

  equal(runwayTextOf(runwayOf(25000000, 10000000, "2026-01-31")).tone, "bad");
  equal(runwayTextOf(runwayOf(10000000, 10000000, "2026-01-31")).value, "1 month");
});

test("a runway in words says that growing or level cash does not run out", () => {
  equal(runwayTextOf(runwayOf(58500000, -4000000, "2026-12-22"), "USD"), {
    value: "Not burning",
    detail: "Cash grows $40,000 a month, so it does not run out",
    tone: "good",
  });

  equal(runwayTextOf(runwayOf(58500000, 0, "2026-12-22")).detail, "Cash is level, so it does not run out");
});

test("a runway that is not known says so and names no number of months", () => {
  equal(runwayTextOf(null), {
    value: "No month yet",
    detail: "Runway is known when a month ends",
    tone: "neutral",
  });
});

test("the run rates are the last complete month times 12", () => {
  const income: IncomeMonth[] = [
    { month: "2026-10", revenueCents: 14000000, expensesCents: 12500000 },
    { month: "2026-11", revenueCents: 15000000, expensesCents: 13000000 },
    { month: "2026-12", revenueCents: 9000000, expensesCents: 4000000 },
  ];

  equal(revenueRunRateOf(income, "2026-12-22"), 180000000);
  equal(expenseRunRateOf(income, "2026-12-22"), 156000000);

  // No row for the month before the "as of" day.
  equal(revenueRunRateOf(income, "2027-02-10"), null);
  equal(expenseRunRateOf([], "2026-12-22"), null);
});

test("the company became cash-flow positive in the first month of its run of growth", () => {
  equal(cashFlowPositiveOf(burnByMonthOf(GROWING, "2026-12-22")), {
    state: CashFlowState.Positive,
    since: "2026-09",
  });
});

test("a company whose burn is falling will be cash-flow positive in a month to come", () => {
  // The burn fell from $90,000 to $50,000 over two months, $20,000 a
  // month. $50,000 takes three more months to reach zero: September.
  const falling = [
    month("2026-04", 810000, 30000, 120000),
    month("2026-05", 740000, 50000, 120000),
    month("2026-06", 690000, 70000, 120000),
    month("2026-07", 690000, 0, 0),
  ];

  equal(cashFlowPositiveOf(burnByMonthOf(falling, "2026-07-10")), {
    state: CashFlowState.Projected,
    month: "2026-09",
  });
});

test("a steady burn, or too few months, shows no cash-flow positive month", () => {
  equal(cashFlowPositiveOf(burnByMonthOf(BURNING, "2026-07-10")), { state: CashFlowState.Unknown });
  equal(cashFlowPositiveOf(burnByMonthOf(BURNING.slice(2), "2026-07-10")), { state: CashFlowState.Unknown });
  equal(cashFlowPositiveOf([]), { state: CashFlowState.Unknown });
});

test("the summary of a burning company has its runway and the day cash runs out", () => {
  const income: IncomeMonth[] = [{ month: "2026-06", revenueCents: 2000000, expensesCents: 12000000 }];
  const summary = cashSummaryOf(BURNING, income, "2026-07-10");

  equal(summary.cashCents, 60000000);
  equal(summary.lastMonth?.month, "2026-06");
  equal(summary.averagedMonths, ["2026-04", "2026-05", "2026-06"]);
  equal(summary.averageBurnCents, 10000000);

  // Six months after July 10.
  equal(summary.runway, {
    state: RunwayState.Burning,
    averageBurnCents: 10000000,
    months: 6,
    runsOutOn: "2027-01-10",
    isShort: false,
  });

  equal(summary.revenueRunRateCents, 24000000);
  equal(summary.lastMonthRevenueCents, 2000000);
  equal(summary.expenseRunRateCents, 144000000);
  equal(summary.cashFlowPositive, { state: CashFlowState.Unknown });
});

test("the summary of a growing company is not burning", () => {
  const summary = cashSummaryOf(GROWING, [], "2026-12-22");

  equal(summary.cashCents, 58500000);
  equal(summary.lastMonth?.netBurnCents, -6000000);
  equal(summary.runway, { state: RunwayState.NotBurning, averageBurnCents: -4000000 });
  equal(summary.revenueRunRateCents, null);
  equal(summary.cashFlowPositive, { state: CashFlowState.Positive, since: "2026-09" });
});

test("the summary of no months has no runway", () => {
  const summary = cashSummaryOf([], [], "2026-12-22");

  equal(summary.cashCents, 0);
  equal(summary.lastMonth, null);
  equal(summary.runway, null);
});
