import { Request, Response, session, test, equal } from "@elements/app";
import { MetricsCashHooks, MetricsCashOptions, configure as setHooks } from "./configure";
import { dayOf, addMonths, monthOf } from "./metrics";
import { CashMonth, IncomeMonth, MetricsCashAction, RunwayState } from "./models";
import load from "./pages/runway";
import { Runway as RunwayPage } from "./pages/runway/template";
import { cashSummary } from "./services";

/* A page's load function is given a request and a response. The runway page uses neither. */
const REQ = {} as Request;
const RES = {} as Response;

/*
 * Sets the package up as an app does and signs a user in, because the
 * package refuses a request with no user before it asks a hook. A test
 * starts with nobody signed in. signed-out.test.ts tests that refusal.
 */
function configure(opts?: MetricsCashOptions, fns?: MetricsCashHooks): void {
  session.login("019b0000-0000-7000-8000-0000000000a1");
  setHooks(opts, fns);
}

/* The runway page's links, as an app's wrapper template passes them. */
const LINKS = { month: (month: string) => `/books/statements?span=month&period=${month}` };

/* The month a number of months before this one. The load reads today's date. */
function monthsAgo(count: number): string {
  return addMonths(monthOf(dayOf(new Date())), -count);
}

/* Three complete months that each burn $100,000, down to $600,000, and this month with no movement. */
function burningCash(): CashMonth[] {
  return [
    { month: monthsAgo(3), endingCents: 80000000, inCents: 2000000, outCents: 12000000 },
    { month: monthsAgo(2), endingCents: 70000000, inCents: 2000000, outCents: 12000000 },
    { month: monthsAgo(1), endingCents: 60000000, inCents: 2000000, outCents: 12000000 },
    { month: monthsAgo(0), endingCents: 60000000, inCents: 0, outCents: 0 },
  ];
}

/* Three complete months that each add $40,000, up to $600,000. */
function growingCash(): CashMonth[] {
  return [
    { month: monthsAgo(3), endingCents: 52000000, inCents: 16000000, outCents: 12000000 },
    { month: monthsAgo(2), endingCents: 56000000, inCents: 16000000, outCents: 12000000 },
    { month: monthsAgo(1), endingCents: 60000000, inCents: 16000000, outCents: 12000000 },
    { month: monthsAgo(0), endingCents: 60000000, inCents: 0, outCents: 0 },
  ];
}

function income(): IncomeMonth[] {
  return [{ month: monthsAgo(1), revenueCents: 15000000, expensesCents: 13000000 }];
}

/* The tests are nested in one block so they run one after another: they
   share the hooks that configure() sets. */
test("metrics-cash", () => {
  test("the runway page's load refuses when the app passed no authorize hook", () => {
    configure();

    let message = "";

    try {
      load(REQ, RES);
    } catch (error) {
      message = (error as Error).message;
    }

    equal(message.includes("pass an authorize function"), true);
  });

  test("the runway page's load passes MetricsCashAction.Read and stops when the hook throws", () => {
    const asked: MetricsCashAction[] = [];
    let read = false;

    configure({}, {
      authorize: (action) => {
        asked.push(action);

        throw new Error("refused");
      },
      cashByMonth: () => {
        read = true;

        return [];
      },
      incomeByMonth: () => [],
    });

    let message = "";

    try {
      load(REQ, RES);
    } catch (error) {
      message = (error as Error).message;
    }

    equal(message, "refused");
    equal(asked, [MetricsCashAction.Read]);
    equal(read, false);
  });

  test("an async authorize hook that refuses stops the load before the months are read", async () => {
    let read = false;

    configure({}, {
      authorize: async () => {
        await Promise.resolve();

        throw new Error("refused after a wait");
      },
      cashByMonth: () => {
        read = true;

        return [];
      },
      incomeByMonth: () => [],
    });

    let message = "";

    try {
      await load(REQ, RES);
    } catch (error) {
      message = (error as Error).message;
    }

    equal(message, "refused after a wait");
    equal(read, false);
  });

  test("the months of async hooks are waited for", async () => {
    configure({}, {
      authorize: async () => true,
      cashByMonth: async () => burningCash(),
      incomeByMonth: async () => income(),
    });

    const data = await load(REQ, RES);

    equal(data.summary.cashCents, 60000000);
    equal(data.summary.revenueRunRateCents, 180000000);
  });

  test("a summary with no cashByMonth or incomeByMonth hook says which one to pass", () => {
    configure({}, { authorize: () => true });

    let message = "";

    try {
      cashSummary();
    } catch (error) {
      message = (error as Error).message;
    }

    equal(message.includes("pass a cashByMonth function"), true);

    configure({}, { authorize: () => true, cashByMonth: () => [] });

    try {
      cashSummary();
    } catch (error) {
      message = (error as Error).message;
    }

    equal(message.includes("pass an incomeByMonth function"), true);
  });

  test("the services read the months from the app's hooks", () => {
    configure({}, { cashByMonth: burningCash, incomeByMonth: income });

    const summary = cashSummary();

    equal(summary.cashCents, 60000000);
    equal(summary.averageBurnCents, 10000000);
    equal(summary.revenueRunRateCents, 180000000);

    const found = summary.runway;

    equal(found?.state, RunwayState.Burning);
    equal(found?.state === RunwayState.Burning && found.months, 6);
    equal(found?.state === RunwayState.Burning && found.isShort, false);
  });

  /* The name of what the runway page's load throws, or "" when it returns. */
  async function loadErrorName(): Promise<string> {
    try {
      await load(REQ, RES);
    } catch (error) {
      return (error as Error).name;
    }

    return "";
  }

  test("an authorize hook that returns nothing is refused", async () => {
    configure({}, {
      authorize: (() => {}) as unknown as () => boolean,
      cashByMonth: burningCash,
      incomeByMonth: income,
    });

    equal(await loadErrorName(), "ForbiddenError");
  });

  test("an async authorize hook that returns true is allowed", async () => {
    configure({}, {
      authorize: async () => {
        await Promise.resolve();

        return true;
      },
      cashByMonth: burningCash,
      incomeByMonth: income,
    });

    equal(await loadErrorName(), "");
  });

  test("an async authorize hook that returns false is refused", async () => {
    configure({}, {
      authorize: async () => {
        await Promise.resolve();

        return false;
      },
      cashByMonth: burningCash,
      incomeByMonth: income,
    });

    equal(await loadErrorName(), "ForbiddenError");
  });

  test("the runway page of a burning company says how many months are left and the day", () => {
    configure({}, { authorize: () => true, cashByMonth: burningCash, incomeByMonth: income });

    const data = load(REQ, RES);

    equal(data.title, "Runway");
    equal(data.summary.months.length, 4);

    const page = new RunwayPage({ data, links: LINKS }).toHtml();

    equal(page.includes(">Runway</h1>"), true);
    equal(page.includes("The balance of the cash accounts in the books"), true);
    equal(page.includes("$600,000"), true);
    equal(page.includes("6 months"), true);
    equal(page.includes("Cash runs out on"), true);
    equal(page.includes("Cash fell by $100,000"), true);
    equal(page.includes("$1,800,000"), true);
    equal(page.includes(`/books/statements?span=month&amp;period=${monthsAgo(1)}`), true);
    equal(page.includes("Not burning"), false);

    // Every link of the page is a month's link, which the app's links give.
    const hrefs = [...page.matchAll(/href=(['"])(.*?)\1/g)].map((found) => found[2]);

    equal(hrefs.length, 4);
    equal(hrefs.every((href) => href.startsWith("/books/statements?span=month&amp;period=")), true);
    equal(hrefs[0], `/books/statements?span=month&amp;period=${monthsAgo(0)}`);

    // With no link to a month's page each month of the table is written with no link.
    const plain = new RunwayPage({ data, links: { month: null } }).toHtml();
    const written = [...plain.matchAll(/<span>([A-Z][a-z]+ \d{4})<\/span>/g)].map((found) => found[1]);

    equal(plain.includes("href="), false);
    equal(written.length, 4);
    equal(page.includes(`>${written[0]}</a>`), true);
  });

  test("the runway page of a growing company says it is not burning, with no months and no day", () => {
    configure({}, { authorize: () => true, cashByMonth: growingCash, incomeByMonth: income });

    const data = load(REQ, RES);

    equal(data.summary.runway, { state: RunwayState.NotBurning, averageBurnCents: -4000000 });

    const page = new RunwayPage({ data, links: LINKS }).toHtml();

    equal(page.includes("Not burning"), true);
    equal(page.includes("Cash grows $40,000 a month, so it does not run out"), true);
    equal(page.includes("Cash runs out on"), false);
    equal(page.includes("Cash-flow positive since"), true);
  });

  test("the runway page shows the last twelve months", () => {
    const cash: CashMonth[] = [];

    for (let back = 15; back >= 0; back -= 1) {
      cash.push({ month: monthsAgo(back), endingCents: 60000000, inCents: 100, outCents: 100 });
    }

    configure({}, { authorize: () => true, cashByMonth: () => cash, incomeByMonth: () => [] });

    const data = load(REQ, RES);

    equal(data.summary.months.length, 12);
    equal(data.summary.months[0].month, monthsAgo(11));
    equal(data.summary.months[11].month, monthsAgo(0));
  });

  test("the runway page of a company with no months says so", () => {
    configure({}, { authorize: () => true, cashByMonth: () => [], incomeByMonth: () => [] });

    const page = new RunwayPage({ data: load(REQ, RES), links: LINKS }).toHtml();

    equal(page.includes("No cash yet."), true);
    equal(page.includes("No month yet"), true);
  });
});
