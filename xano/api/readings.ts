import {
  apiGroup,
  query,
  input,
  s,
  ref,
  inp,
  auth,
  c,
  col,
  expr,
  guard,
  statements,
  annotate,
  expect,
  resp,
  obj,
} from "@xano/sdk";
import { meters, readings, users } from "../tables.js";
import { mockedMeterGuard, type MeterGuardMock } from "./meter_guard.js";
import { checkReading } from "../functions/check_reading.js";

export const readingsApi = apiGroup({ name: "readings", canonical: "readings" });

const ownMeter: MeterGuardMock = { me: { id: 1, household_id: 1 }, meter: { id: 3, household_id: 1, rollover_digits: 5 } };

export const listReadings = query({
  name: "meters/{meter_id}/readings",
  verb: "GET",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }) },
  stack: [
    ...mockedMeterGuard({
      "lists own readings": ownMeter,
      "empty when no readings": ownMeter,
      "other household is not found": { ...ownMeter, meter: { id: 3, household_id: 2 } },
    }),
    s.db.query({
      table: readings,
      where: expr(col("meter_id"), "=", inp("meter_id")),
      sort: [{ sortBy: "read_at", dir: "desc" }],
      as: "rows",
      mock: {
        "lists own readings": c.array([
          { id: 10, meter_id: 3, value: 1250 },
          { id: 9, meter_id: 3, value: 1200 },
        ]),
        "empty when no readings": c.array([]),
      },
    }),
  ],
  response: ref("rows"),
  tests: [
    {
      name: "lists own readings",
      input: { meter_id: c.int(3) },
      expect: [expect.to_equal(resp("0.id"), c.int(10)), expect.to_equal(resp("1.value"), c.int(1200))],
    },
    { name: "empty when no readings", input: { meter_id: c.int(3) }, expect: [expect.to_be_empty(resp())] },
    {
      name: "other household is not found",
      input: { meter_id: c.int(3) },
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});
const newReading = { meter_id: c.int(3), value: c.decimal(1200), read_at: c.int(1767225600000) };

export const createReading = query({
  name: "create_reading",
  verb: "POST",
  apiGroup: readingsApi,
  auth: users,
  input: {
    meter_id: input.int({ required: true }),
    value: input.decimal({ required: true, min: 0 }),
    read_at: input.timestamp({ required: true }),
  },
  stack: [
    ...mockedMeterGuard({
      "adds reading": ownMeter,
      "keeps flag from check": ownMeter,
      "other household is not found": { ...ownMeter, meter: { id: 3, household_id: 2 } },
    }),
    s.function.run({
      fn: checkReading,
      input: {
        meter_id: inp("meter_id"),
        rollover_digits: ref("meter.rollover_digits"),
        value: inp("value"),
        read_at: inp("read_at"),
      },
      as: "check",
      mock: {
        "adds reading": c.obj({ flagged: false, flag_reason: null }),
        "keeps flag from check": c.obj({ flagged: true, flag_reason: "went backwards" }),
      },
    }),
    s.db.add({
      table: readings,
      row: {
        meter_id: inp("meter_id"),
        value: inp("value"),
        read_at: inp("read_at"),
        entered_by: auth("id"),
        flagged: ref("check.flagged"),
        flag_reason: ref("check.flag_reason"),
      },
      as: "reading",
      mock: {
        "adds reading": c.obj({ id: 9, meter_id: 3, value: 1200, flagged: false, flag_reason: null }),
        "keeps flag from check": c.obj({ id: 9, meter_id: 3, value: 1100, flagged: true, flag_reason: "went backwards" }),
      },
    }),
  ],
  response: ref("reading"),
  tests: [
    {
      name: "adds reading",
      input: newReading,
      expect: [expect.to_equal(resp("id"), c.int(9)), expect.to_equal(resp("flagged"), c.bool(false))],
    },
    {
      name: "keeps flag from check",
      input: newReading,
      expect: [expect.to_equal(resp("flagged"), c.bool(true))],
    },
    {
      name: "other household is not found",
      input: newReading,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

export const listFlaggedReadings = query({
  name: "flagged_readings",
  verb: "GET",
  apiGroup: readingsApi,
  auth: users,
  stack: [
    s.db.get({ table: users, fieldName: "id", fieldValue: auth("id"), as: "me" }),
    s.db.query({
      table: readings,
      bind: [{ table: meters, as: "meter_row", where: expr(col("meter_id"), "=", col("meter_row.id")) }],
      where: [
        expr(col("flagged"), "=", c.bool(true)),
        expr(col("meter_row.household_id"), "=", ref("me.household_id")),
      ],
      eval: [
        { name: "meter_row.name", as: "meter_name" },
        { name: "meter_row.kind", as: "meter_kind" },
        { name: "meter_row.unit", as: "meter_unit" },
      ],
      sort: [{ sortBy: "read_at", dir: "desc" }],
      as: "rows",
      mock: {
        "lists flagged readings": c.array([{ id: 9, meter_id: 3, flagged: true, meter_name: "Kitchen", meter_kind: "electric" }]),
        "empty when nothing flagged": c.array([]),
      },
    }),
  ],
  response: ref("rows"),
  tests: [
    {
      name: "lists flagged readings",
      expect: [
        expect.to_equal(resp("0.id"), c.int(9)),
        expect.to_equal(resp("0.meter_name"), c.text("Kitchen")),
        expect.to_equal(resp("0.meter_kind"), c.text("electric")),
      ],
    },
    { name: "empty when nothing flagged", expect: [expect.to_be_empty(resp())] },
  ],
});

type ReadingMock = MeterGuardMock & { reading: Record<string, unknown> };

const readingGuard = (mocks: Record<string, ReadingMock>) =>
  statements(
    ...mockedMeterGuard(Object.fromEntries(Object.entries(mocks).map(([name, m]) => [name, { me: m.me, meter: m.meter }]))),
    s.db.get({
      table: readings,
      fieldName: "id",
      fieldValue: inp("reading_id"),
      as: "reading",
      mock: Object.fromEntries(Object.entries(mocks).map(([name, m]) => [name, c.obj(m.reading)])),
    }),
    guard.require(expr(ref("reading.meter_id", { safe: true }), "=", inp("meter_id")), {
      errorType: "notfound",
      message: "Reading not found.",
    }),
  );

const READING = { id: 9, meter_id: 3, value: 1200 };
const ownReading: ReadingMock = { me: { id: 1, household_id: 1 }, meter: { id: 3, household_id: 1 }, reading: READING };
const otherMeter: ReadingMock = { ...ownReading, reading: { ...READING, meter_id: 4 } };
const otherHousehold: ReadingMock = { ...ownReading, meter: { id: 3, household_id: 2 } };
const readingInput = { meter_id: c.int(3), reading_id: c.int(9) };

const PHOTO = { path: "/vault/abc/dial.jpg", name: "dial.jpg", type: "image", access: "private" };
const withPhoto: ReadingMock = { ...ownReading, reading: { ...READING, photo: PHOTO } };

const deleteOldPhoto = (mock: Record<string, ReturnType<typeof c.null>>) =>
  statements(
    s.conditional({
      when: expr(ref("reading.photo.path", { safe: true }), "!=", c.null()),
      then: [annotate(s.storage.delete_file({ pathname: ref("reading.photo.path") }), { mock })],
    }),
  );

export const dismissReading = query({
  name: "meters/{meter_id}/readings/{reading_id}/dismiss",
  verb: "POST",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }), reading_id: input.int({ required: true }) },
  stack: [
    ...readingGuard({
      "dismisses own reading": ownReading,
      "reading on another meter is not found": otherMeter,
      "other household is not found": otherHousehold,
    }),
    s.db.edit({
      table: readings,
      fieldValue: inp("reading_id"),
      row: { flagged: c.bool(false), flag_reason: c.null(), dismissed: c.bool(true) },
      as: "updated",
      mock: { "dismisses own reading": c.obj({ ...READING, flagged: false, flag_reason: null, dismissed: true }) },
    }),
  ],
  response: ref("updated"),
  tests: [
    {
      name: "dismisses own reading",
      input: readingInput,
      expect: [expect.to_equal(resp("flagged"), c.bool(false)), expect.to_equal(resp("dismissed"), c.bool(true))],
    },
    {
      name: "reading on another meter is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Reading not found."))],
    },
    {
      name: "other household is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

const editInput = { ...readingInput, value: c.decimal(1250), read_at: c.int(1767225600000) };

export const updateReading = query({
  name: "meters/{meter_id}/readings/{reading_id}",
  verb: "PATCH",
  apiGroup: readingsApi,
  auth: users,
  input: {
    meter_id: input.int({ required: true }),
    reading_id: input.int({ required: true }),
    value: input.decimal({ required: true, min: 0 }),
    read_at: input.timestamp({ required: true }),
  },
  stack: [
    ...readingGuard({
      "updates own reading": { ...ownReading, meter: { ...ownReading.meter, rollover_digits: 5 } },
      "reading on another meter is not found": otherMeter,
      "other household is not found": otherHousehold,
    }),
    s.function.run({
      fn: checkReading,
      input: {
        meter_id: inp("meter_id"),
        rollover_digits: ref("meter.rollover_digits"),
        value: inp("value"),
        read_at: inp("read_at"),
        exclude_id: inp("reading_id"),
      },
      as: "check",
      mock: { "updates own reading": c.obj({ flagged: false, flag_reason: null }) },
    }),
    s.db.edit({
      table: readings,
      fieldValue: inp("reading_id"),
      row: {
        value: inp("value"),
        read_at: inp("read_at"),
        flagged: ref("check.flagged"),
        flag_reason: ref("check.flag_reason"),
        dismissed: c.bool(false),
      },
      as: "updated",
      mock: { "updates own reading": c.obj({ ...READING, value: 1250, flagged: false, flag_reason: null, dismissed: false }) },
    }),
  ],
  response: ref("updated"),
  tests: [
    {
      name: "updates own reading",
      input: editInput,
      expect: [expect.to_equal(resp("value"), c.int(1250)), expect.to_equal(resp("flagged"), c.bool(false))],
    },
    {
      name: "reading on another meter is not found",
      input: editInput,
      expect: [expect.to_throw(c.text("Reading not found."))],
    },
    {
      name: "other household is not found",
      input: editInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

export const deleteReading = query({
  name: "meters/{meter_id}/readings/{reading_id}",
  verb: "DELETE",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }), reading_id: input.int({ required: true }) },
  stack: [
    ...readingGuard({
      "deletes own reading": ownReading,
      "deletes photo with reading": withPhoto,
      "reading on another meter is not found": otherMeter,
      "other household is not found": otherHousehold,
    }),
    s.db.del({ table: readings, fieldValue: inp("reading_id"), mock: { "deletes own reading": c.null() } }),
    ...deleteOldPhoto({ "deletes photo with reading": c.null() }),
  ],
  response: ref("reading"),
  tests: [
    {
      name: "deletes own reading",
      input: readingInput,
      expect: [expect.to_equal(resp("id"), c.int(9))],
    },
    {
      name: "deletes photo with reading",
      input: readingInput,
      expect: [expect.to_equal(resp("photo.path"), c.text(PHOTO.path))],
    },
    {
      name: "reading on another meter is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Reading not found."))],
    },
    {
      name: "other household is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const photoInput = { ...readingInput, photo: c.text(TINY_PNG) };
const STORED = { ...PHOTO, name: "new.jpg", path: "/vault/def/new.jpg" };

export const uploadReadingPhoto = query({
  name: "meters/{meter_id}/readings/{reading_id}/photo",
  verb: "POST",
  apiGroup: readingsApi,
  auth: users,
  input: {
    meter_id: input.int({ required: true }),
    reading_id: input.int({ required: true }),
    photo: input.file({ required: true }),
  },
  stack: [
    ...readingGuard({
      "attaches photo": ownReading,
      "replaces old photo": withPhoto,
      "reading on another meter is not found": otherMeter,
      "other household is not found": otherHousehold,
    }),
    annotate(s.storage.create_image({ value: inp("photo"), access: "private", as: "image" }), {
      mock: { "attaches photo": c.obj(STORED), "replaces old photo": c.obj(STORED) },
    }),
    s.db.edit({
      table: readings,
      fieldValue: inp("reading_id"),
      row: { photo: ref("image") },
      as: "updated",
      mock: {
        "attaches photo": c.obj({ ...READING, photo: STORED }),
        "replaces old photo": c.obj({ ...READING, photo: STORED }),
      },
    }),
    ...deleteOldPhoto({ "replaces old photo": c.null() }),
  ],
  response: ref("updated"),
  tests: [
    {
      name: "attaches photo",
      input: photoInput,
      expect: [expect.to_equal(resp("photo.path"), c.text(STORED.path))],
    },
    {
      name: "replaces old photo",
      input: photoInput,
      expect: [expect.to_equal(resp("photo.name"), c.text(STORED.name))],
    },
    {
      name: "reading on another meter is not found",
      input: photoInput,
      expect: [expect.to_throw(c.text("Reading not found."))],
    },
    {
      name: "other household is not found",
      input: photoInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

const requirePhoto = guard.require(expr(ref("reading.photo.path", { safe: true }), "!=", c.null()), {
  errorType: "notfound",
  message: "Photo not found.",
});

export const getReadingPhoto = query({
  name: "meters/{meter_id}/readings/{reading_id}/photo",
  verb: "GET",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }), reading_id: input.int({ required: true }) },
  stack: [
    ...readingGuard({
      "signs photo url": withPhoto,
      "reading without photo is not found": ownReading,
      "other household is not found": otherHousehold,
    }),
    requirePhoto,
    annotate(s.storage.sign_private_url({ pathname: ref("reading.photo.path"), ttl: c.int(600), as: "url" }), {
      mock: { "signs photo url": c.text("https://files.example/dial.jpg?sig=1") },
    }),
  ],
  response: { url: ref("url") },
  responseShape: { url: "" as string },
  tests: [
    {
      name: "signs photo url",
      input: readingInput,
      expect: [expect.to_start_with(resp("url"), c.text("https://"))],
    },
    {
      name: "reading without photo is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Photo not found."))],
    },
    {
      name: "other household is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

export const listReadingPhotos = query({
  name: "meters/{meter_id}/photos",
  verb: "GET",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }) },
  stack: [
    ...mockedMeterGuard({
      "signs every photo": ownMeter,
      "empty when no photos": ownMeter,
      "other household is not found": { ...ownMeter, meter: { id: 3, household_id: 2 } },
    }),
    s.db.query({
      table: readings,
      where: [expr(col("meter_id"), "=", inp("meter_id")), expr(col("photo.path"), "!=", c.null())],
      output: ["id", "photo"],
      as: "rows",
      mock: {
        "signs every photo": c.array([
          { id: 10, photo: { ...PHOTO, path: "/vault/def/b.jpg" } },
          { id: 9, photo: PHOTO },
        ]),
        "empty when no photos": c.array([]),
      },
    }),
    s.set_var("photos", c.array([])),
    s.foreach({
      list: ref("rows"),
      as: "row",
      body: [
        annotate(s.storage.sign_private_url({ pathname: ref("row.photo.path"), ttl: c.int(600), as: "url" }), {
          mock: { "signs every photo": c.text("https://files.example/dial.jpg?sig=1") },
        }),
        s.array.push({ name: "photos", value: obj({ reading_id: ref("row.id"), url: ref("url") }) }),
      ],
    }),
  ],
  response: ref("photos"),
  responseShape: [] as { reading_id: number; url: string }[],
  tests: [
    {
      name: "signs every photo",
      input: { meter_id: c.int(3) },
      expect: [
        expect.to_equal(resp("1.reading_id"), c.int(9)),
        expect.to_start_with(resp("0.url"), c.text("https://")),
      ],
    },
    { name: "empty when no photos", input: { meter_id: c.int(3) }, expect: [expect.to_be_empty(resp())] },
    {
      name: "other household is not found",
      input: { meter_id: c.int(3) },
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});

export const deleteReadingPhoto = query({
  name: "meters/{meter_id}/readings/{reading_id}/photo",
  verb: "DELETE",
  apiGroup: readingsApi,
  auth: users,
  input: { meter_id: input.int({ required: true }), reading_id: input.int({ required: true }) },
  stack: [
    ...readingGuard({
      "removes photo": withPhoto,
      "reading without photo is not found": ownReading,
      "other household is not found": otherHousehold,
    }),
    requirePhoto,
    s.db.edit({
      table: readings,
      fieldValue: inp("reading_id"),
      row: { photo: c.null() },
      as: "updated",
      mock: { "removes photo": c.obj({ ...READING, photo: null }) },
    }),
    annotate(s.storage.delete_file({ pathname: ref("reading.photo.path") }), { mock: { "removes photo": c.null() } }),
  ],
  response: ref("updated"),
  tests: [
    {
      name: "removes photo",
      input: readingInput,
      expect: [expect.to_be_null(resp("photo"))],
    },
    {
      name: "reading without photo is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Photo not found."))],
    },
    {
      name: "other household is not found",
      input: readingInput,
      expect: [expect.to_throw(c.text("Meter not found."))],
    },
  ],
});
