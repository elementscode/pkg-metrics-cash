import { ForbiddenError, Request, Response, equal, session, test } from "@elements/app";
import { authorize, configure } from "./configure";
import * as api from "./index";
import { MetricsCashAction } from "./models";
import loadRunway from "./pages/runway";

const REQ = { params: {}, query: {} } as unknown as Request;
const RES = {} as Response;

/* How many times the hooks that return the months were called. */
let reads = 0;

/* An app whose authorize hook allows everything, with hooks that count each read. */
function allowEverything(): void {
  reads = 0;

  configure({}, {
    authorize: () => true,
    cashByMonth: () => {
      reads += 1;

      return [];
    },
    incomeByMonth: () => {
      reads += 1;

      return [];
    },
  });
}

/* Whether the call throws a ForbiddenError. */
async function refuses(call: () => unknown): Promise<boolean> {
  try {
    await call();
  } catch (error) {
    return error instanceof ForbiddenError;
  }

  return false;
}

/*
 * Every page of the package by its folder under src/pages, with its load.
 * Each one refuses a request with no signed-in user. A new page is added
 * here by hand: a test cannot list a folder.
 */
const PAGES: Record<string, () => unknown> = {
  runway: () => loadRunway(REQ, RES),
};

/*
 * Every function the package exports, by name: a call of the function when
 * the function checks access, and `false` for a function that reads no
 * session and checks nothing, where the caller authorizes, as the README's
 * Exports table says. `authorize` is the one export the list of the
 * module's functions leaves out, because the build sends its calls to
 * authorizeAsync, so the test calls it by itself.
 */
const EXPORTS: Record<string, false | (() => unknown)> = {
  configure: false,
  addDays: false,
  addMonths: false,
  addMonthsToDay: false,
  averageBurnOf: false,
  burnByMonthOf: false,
  cashByMonthOf: false,
  cashFlowPositiveOf: false,
  cashSummary: false,
  cashSummaryOf: false,
  dayOf: false,
  expenseRunRateOf: false,
  monthOf: false,
  netBurnOf: false,
  revenueRunRateOf: false,
  runwayOf: false,
  runwayTextOf: false,
  today: false,
};

/* The names of the functions a module exports, in name order. */
function functionsOf(module: Record<string, unknown>): string[] {
  return Object.keys(module)
    .filter((name) => typeof module[name] === "function")
    .sort();
}

test("signed out, with a hook that allows everything", () => {
  test("the table names every exported function of the package", () => {
    equal(Object.keys(EXPORTS).sort().join(" "), functionsOf(api).join(" "));
  });

  test("every page and every function that checks access refuses, and no hook is asked for a month", async () => {
    allowEverything();

    equal(session.isLoggedIn(), false);

    for (const [name, load] of Object.entries(PAGES)) {
      equal([name, await refuses(load)], [name, true]);
    }

    equal(await refuses(() => authorize(MetricsCashAction.Read)), true);

    for (const [name, call] of Object.entries(EXPORTS)) {
      if (call !== false) {
        equal([name, await refuses(call)], [name, true]);
      }
    }

    equal(reads, 0);
  });

  test("the authorize hook is not called for a request with no user", async () => {
    let asked = 0;

    configure({}, {
      authorize: () => {
        asked += 1;

        return true;
      },
      cashByMonth: () => [],
      incomeByMonth: () => [],
    });

    equal(await refuses(() => loadRunway(REQ, RES)), true);
    equal(asked, 0);

    session.login("019b0000-0000-7000-8000-0000000000a1");

    equal(await refuses(() => loadRunway(REQ, RES)), false);
    equal(asked, 1);
  });
});
