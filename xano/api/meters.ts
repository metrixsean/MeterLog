import { apiGroup, query, input, s, ref, inp, auth, c, col, cmp, expr, annotate, expect, resp, guard, statements, fl } from "@xano/sdk";
import { billingPeriods, meters, readings, tariffs, users } from "../tables.js";
import { mockedMeterGuard, type MeterGuardMock } from "./meter_guard.js";

export const metersApi = apiGroup({ name: "meters", canonical: "meters" });

export const listMeters = query({
  name: "list_meters",
  verb: "GET",
  apiGroup: metersApi,
  auth: users,
  stack: [
    s.db.get({ table: users, fieldName: "id", fieldValue: auth("id"), as: "me" }),
    s.db.query({
      table: meters,
      where: expr(col("household_id"), "=", ref("me.household_id")),
      sort: [{ sortBy: "name", dir: "asc" }],
      as: "rows",
    }),
  ],
  response: ref("rows"),
});

const nameInput = () => input.text({ required: true, methods: ["trim", "min:1", "max:60"] });

const nameFree = (where: ReturnType<typeof cmp>[], mock: Record<string, boolean>) =>
  statements(
    s.set_var("name_pattern", inp("name"), {
      asFilters: [fl.string_replace("\\", "\\\\"), fl.string_replace("%", "\\%"), fl.string_replace("_", "\\_")],
    }),
    s.db.query({
      table: meters,
      where: [expr(col("household_id"), "=", ref("me.household_id")), cmp(col("name"), "ilike", ref("name_pattern")), ...where],
      returnType: "exists",
      as: "name_taken",
      mock: Object.fromEntries(Object.entries(mock).map(([test, taken]) => [test, c.bool(taken)])),
    }),
    guard.require(expr(ref("name_taken"), "=", c.bool(false)), {
      errorType: "badrequest",
      message: "Another meter already has that name.",
    }),
  );

const METER = { id: 3, household_id: 1, name: "Kitchen", kind: "electric", unit: "kWh", serial: "A1", rollover_digits: 5 };
const ME = { id: 1, household_id: 1 };
const newMeter = {
  name: c.text("Kitchen"),
  kind: c.text("electric"),
  unit: c.text("kWh"),
  serial: c.text("A1"),
  rollover_digits: c.int(5),
};

export const createMeter = query({
  name: "create_meter",
  verb: "POST",
  apiGroup: metersApi,
  auth: users,
  input: {
    name: nameInput(),
    kind: input.enum(["electric", "gas", "water"], { required: true }),
    unit: input.text({ required: true }),
    serial: input.text(),
    rollover_digits: input.int({ required: true, min: 1, max: 12 }),
  },
  stack: [
    s.db.get({
      table: users,
      fieldName: "id",
      fieldValue: auth("id"),
      as: "me",
      mock: { "creates named meter": c.obj(ME), "rejects duplicate name": c.obj(ME) },
    }),
    ...nameFree([], { "creates named meter": false, "rejects duplicate name": true }),
    s.db.add({
      table: meters,
      row: {
        household_id: ref("me.household_id"),
        name: inp("name"),
        kind: inp("kind"),
        unit: inp("unit"),
        serial: inp("serial"),
        rollover_digits: inp("rollover_digits"),
      },
      as: "meter",
      mock: { "creates named meter": c.obj(METER) },
    }),
  ],
  response: ref("meter"),
  tests: [
    {
      name: "creates named meter",
      input: newMeter,
      expect: [expect.to_equal(resp("name"), c.text("Kitchen"))],
    },
    {
      name: "rejects duplicate name",
      input: newMeter,
      expect: [expect.to_throw(c.text("already has that name"))],
    },
  ],
});

const ownMeter: MeterGuardMock = { me: ME, meter: METER };
const otherHousehold: MeterGuardMock = { ...ownMeter, meter: { ...METER, household_id: 2 } };

export const getMeter = query({
  name: "meters/{meter_id}",
  verb: "GET",
  apiGroup: metersApi,
  auth: users,
  input: { meter_id: input.int({ required: true }) },
  stack: [
    ...mockedMeterGuard({
      "returns own meter": ownMeter,
      "other household is not found": otherHousehold,
      "missing meter is not found": { me: ME, meter: null },
    }),
  ],
  response: ref("meter"),
  tests: [
    {
      name: "returns own meter",
      input: { meter_id: c.int(3) },
      expect: [expect.to_equal(resp("name"), c.text("Kitchen"))],
    },
    {
      name: "other household is not found",
      input: { meter_id: c.int(3) },
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
    {
      name: "missing meter is not found",
      input: { meter_id: c.int(99) },
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

const editInput = {
  meter_id: c.int(3),
  name: c.text("Garage"),
  unit: c.text("kWh"),
  serial: c.text("B2"),
  rollover_digits: c.int(6),
};

export const updateMeter = query({
  name: "meters/{meter_id}",
  verb: "PATCH",
  apiGroup: metersApi,
  auth: users,
  input: {
    meter_id: input.int({ required: true }),
    name: nameInput(),
    unit: input.text({ required: true }),
    serial: input.text(),
    rollover_digits: input.int({ required: true, min: 1, max: 12 }),
  },
  stack: [
    ...mockedMeterGuard({
      "updates own meter": ownMeter,
      "rejects duplicate name": ownMeter,
      "other household is not found": otherHousehold,
    }),
    ...nameFree([expr(col("id"), "!=", inp("meter_id"))], {
      "updates own meter": false,
      "rejects duplicate name": true,
    }),
    s.db.edit({
      table: meters,
      fieldValue: inp("meter_id"),
      row: {
        name: inp("name"),
        unit: inp("unit"),
        serial: inp("serial"),
        rollover_digits: inp("rollover_digits"),
      },
      as: "updated",
      mock: { "updates own meter": c.obj({ ...METER, name: "Garage", serial: "B2", rollover_digits: 6 }) },
    }),
  ],
  response: ref("updated"),
  tests: [
    {
      name: "updates own meter",
      input: editInput,
      expect: [
        expect.to_equal(resp("name"), c.text("Garage")),
        expect.to_equal(resp("rollover_digits"), c.int(6)),
        expect.to_equal(resp("serial"), c.text("B2")),
      ],
    },
    {
      name: "rejects duplicate name",
      input: editInput,
      expect: [expect.to_throw(c.text("already has that name"))],
    },
    {
      name: "other household is not found",
      input: editInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

const deletesOwn = { "deletes own meter": c.int(0), "deletes reading photos": c.int(0) };

export const deleteMeter = query({
  name: "meters/{meter_id}",
  verb: "DELETE",
  apiGroup: metersApi,
  auth: users,
  input: { meter_id: input.int({ required: true }) },
  stack: [
    ...mockedMeterGuard({
      "deletes own meter": ownMeter,
      "deletes reading photos": ownMeter,
      "other household is not found": otherHousehold,
    }),
    s.db.query({
      table: readings,
      where: [expr(col("meter_id"), "=", inp("meter_id")), expr(col("photo.path"), "!=", c.null())],
      output: ["photo"],
      as: "photos",
      mock: {
        "deletes own meter": c.array([]),
        "deletes reading photos": c.array([{ photo: { path: "/vault/abc/dial.jpg" } }]),
      },
    }),
    s.db.transaction({
      body: [
        s.db.bulk.delete({ table: readings, where: expr(col("meter_id"), "=", inp("meter_id")), mock: deletesOwn }),
        s.db.bulk.delete({ table: tariffs, where: expr(col("meter_id"), "=", inp("meter_id")), mock: deletesOwn }),
        s.db.bulk.delete({
          table: billingPeriods,
          where: expr(col("meter_id"), "=", inp("meter_id")),
          mock: deletesOwn,
        }),
        s.db.del({
          table: meters,
          fieldValue: inp("meter_id"),
          mock: { "deletes own meter": c.null(), "deletes reading photos": c.null() },
        }),
      ],
    }),
    s.foreach({
      list: ref("photos"),
      as: "row",
      body: [
        annotate(s.storage.delete_file({ pathname: ref("row.photo.path") }), {
          mock: { "deletes reading photos": c.null() },
        }),
      ],
    }),
  ],
  response: ref("meter"),
  tests: [
    {
      name: "deletes own meter",
      input: { meter_id: c.int(3) },
      expect: [expect.to_equal(resp("id"), c.int(3))],
    },
    {
      name: "deletes reading photos",
      input: { meter_id: c.int(3) },
      expect: [expect.to_equal(resp("id"), c.int(3))],
    },
    {
      name: "other household is not found",
      input: { meter_id: c.int(3) },
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});
