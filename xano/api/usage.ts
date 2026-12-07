import { apiGroup, query, input, s, ref, inp, c, expect, resp } from "@xano/sdk";
import { users } from "../tables.js";
import { mockedMeterGuard, type MeterGuardMock } from "./meter_guard.js";
import { meterUsage } from "../functions/meter_usage.js";

export const usageApi = apiGroup({ name: "usage", canonical: "usage" });

const ownMeter: MeterGuardMock = { me: { id: 1, household_id: 1 }, meter: { id: 3, household_id: 1, rollover_digits: 5 } };
const range = { meter_id: c.int(3), from: c.text("2026-01-01"), to: c.text("2026-01-31") };

export const getUsage = query({
  name: "meters/{meter_id}/usage",
  verb: "GET",
  apiGroup: usageApi,
  auth: users,
  input: {
    meter_id: input.int({ required: true }),
    from: input.date({ required: true }),
    to: input.date({ required: true }),
  },
  stack: [
    ...mockedMeterGuard({
      "returns usage": ownMeter,
      "other household is not found": { ...ownMeter, meter: { id: 3, household_id: 2 } },
    }),
    s.function.run({
      fn: meterUsage,
      input: {
        meter_id: inp("meter_id"),
        rollover_digits: ref("meter.rollover_digits"),
        from: inp("from"),
        to: inp("to"),
      },
      as: "usage",
      mock: { "returns usage": c.array([{ date: "2026-01-01", usage: 12.5, cost: 3.1 }]) },
    }),
  ],
  response: ref("usage"),
  tests: [
    {
      name: "returns usage",
      input: range,
      expect: [expect.to_equal(resp("0.usage"), c.decimal(12.5))],
    },
    { name: "other household is not found", input: range, expect: [expect.to_throw(c.text("Meter not found."))] },
  ],
});
