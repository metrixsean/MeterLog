// The one contract: endpoint paths and request types come from the generated
// route manifest, and response *types* from your xanosdk query defs. Never
// hand-type a URL or a request body: change a def and everything here follows.
//
// Keep the backend out of the browser bundle:
//   • Paths and verbs: `routePath()` / `ROUTES` from xano/routes.gen.ts, plain data
//     generated from the defs (`npm run xano:routes`; dev, build and typecheck
//     regenerate it). Never import a def as a VALUE for its getPath()/verb:
//     its s.*/c.* factory calls run at module load, so one import pulls in the
//     backend graph it references and the SDK runtime that builds it.
//   • Request types: `RouteInputs["<VERB> <name>"]` from the same file
//     (`ChannelInputs` / `MessageInputs` for realtime), types only. For
//     runtime validation, `npx xanosdk marketplace install zod` adds zod
//     schemas under the same keys.
//   • Response types: `import type` the def. InferResponse erases to nothing.
//
// Nothing here imports the manifest yet — an add-on's endpoints may already be
// in it. Wire an endpoint (one in xano/, or an add-on's) like:
//
//   import type { InferResponse } from "@xano/sdk";
//   import type { createNoteQuery } from "../../../xano/api/create-note.js";
//   import { ROUTES, routePath, type RouteInputs } from "../../../xano/routes.gen.js";
//
//   export type CreateNoteBody = RouteInputs["POST create_note"];
//   export type Note = InferResponse<typeof createNoteQuery>;
//
//   export async function createNote(body: CreateNoteBody): Promise<Note> {
//     const res = await fetch(XANO_HOST + routePath("POST create_note"), {
//       method: ROUTES["POST create_note"].verb,
//       headers: { "content-type": "application/json" },
//       body: JSON.stringify(body),
//     });
//     if (!res.ok) throw new Error(await res.text());
//     return res.json();
//   }
//
// Keys are "<VERB> <query name>"; path params are passed by name, e.g.
// routePath("GET notes/{id}", { id }). A renamed endpoint is a compile error.

// Types the global the deploy injects, for every file in the project: the
// documented `window.XANO_HOST` reads compile anywhere. `undefined` in dev.
declare global {
  interface Window {
    XANO_HOST?: string;
  }
}

/**
 * The deployed Xano backend's base URL. Injected as `window.XANO_HOST` by
 * `npx xanosdk deploy <entry> --static <dir>`, or read from `VITE_XANO_HOST` in dev.
 * Empty string when neither is set (the UI runs with no backend).
 */
export const XANO_HOST: string =
  (typeof window !== "undefined" && window.XANO_HOST) ||
  import.meta.env.VITE_XANO_HOST ||
  "";

import type { InferResponse } from "@xano/sdk";
import type { signup, login, invite, changePassword } from "../../../xano/api/auth.js";
import type { getHousehold, removeMember, renameHousehold } from "../../../xano/api/household.js";
import type { getMeter, listMeters, updateMeter } from "../../../xano/api/meters.js";
import type {
  createReading,
  deleteReadingPhoto,
  dismissReading,
  getReadingPhoto,
  listFlaggedReadings,
  listReadingPhotos,
  listReadings,
  updateReading,
  uploadReadingPhoto,
} from "../../../xano/api/readings.js";
import type { createTariff, listTariffs, updateTariff } from "../../../xano/api/tariffs.js";
import type { getUsage } from "../../../xano/api/usage.js";
import type {
  createBillingPeriod,
  getPeriodSummary,
  listBillingPeriods,
  updateBillingPeriod,
} from "../../../xano/api/billing_periods.js";
import { ROUTES, routePath, type RouteInputs, type RouteName } from "../../../xano/routes.gen.js";

export type SignupBody = RouteInputs["POST signup"];
export type LoginBody = RouteInputs["POST login"];
export type CreateMeterBody = RouteInputs["POST create_meter"];
export type Session = InferResponse<typeof login>;
export type InviteBody = RouteInputs["POST invite"];
export type InvitedMember = InferResponse<typeof invite>;
export type ChangePasswordBody = RouteInputs["POST change_password"];
export type ChangedPassword = InferResponse<typeof changePassword>;
export type RenameHouseholdBody = RouteInputs["PATCH household"];
export type Household = InferResponse<typeof getHousehold>;
export type Member = Household["members"][number];
export type RenamedHousehold = InferResponse<typeof renameHousehold>;
export type RemovedMember = InferResponse<typeof removeMember>;
export type SignupSession = InferResponse<typeof signup>;
export type Meter = InferResponse<typeof listMeters>[number];
export type MeterRow = InferResponse<typeof getMeter>;
export type UpdateMeterBody = Omit<RouteInputs["PATCH meters/{meter_id}"], "meter_id">;
export type UpdatedMeter = InferResponse<typeof updateMeter>;
export type CreateReadingBody = RouteInputs["POST create_reading"];
export type Reading = InferResponse<typeof listReadings>[number];
export type NewReading = InferResponse<typeof createReading>;
export type FlaggedReading = InferResponse<typeof listFlaggedReadings>[number];
export type DismissedReading = InferResponse<typeof dismissReading>;
export type UpdateReadingBody = Omit<RouteInputs["PATCH meters/{meter_id}/readings/{reading_id}"], "meter_id" | "reading_id">;
export type UpdatedReading = InferResponse<typeof updateReading>;
type UploadPhotoBody = RouteInputs["POST meters/{meter_id}/readings/{reading_id}/photo"];
export type ReadingWithPhoto = InferResponse<typeof uploadReadingPhoto>;
export type ReadingPhotoUrl = InferResponse<typeof getReadingPhoto>;
export type ReadingPhotoUrls = InferResponse<typeof listReadingPhotos>;
export type ReadingWithoutPhoto = InferResponse<typeof deleteReadingPhoto>;
export type UsageQuery = Omit<RouteInputs["GET meters/{meter_id}/usage"], "meter_id">;
export type Usage = InferResponse<typeof getUsage>;
export type CreateTariffBody = RouteInputs["POST create_tariff"];
export type UpdateTariffBody = Omit<RouteInputs["PATCH tariffs/{tariff_id}"], "tariff_id">;
export type Tariff = InferResponse<typeof listTariffs>[number];
export type NewTariff = InferResponse<typeof createTariff>;
export type UpdatedTariff = InferResponse<typeof updateTariff>;
export type CreateBillingPeriodBody = RouteInputs["POST create_billing_period"];
export type UpdateBillingPeriodBody = Omit<RouteInputs["PATCH billing_periods/{period_id}"], "period_id">;
export type BillingPeriod = InferResponse<typeof listBillingPeriods>[number];
export type NewBillingPeriod = InferResponse<typeof createBillingPeriod>;
export type UpdatedBillingPeriod = InferResponse<typeof updateBillingPeriod>;
export type PeriodSummary = InferResponse<typeof getPeriodSummary>;

const TOKEN_KEY = "meterlog.token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

const signedOut = new Set<() => void>();

export function onSignedOut(fn: () => void) {
  signedOut.add(fn);
  return () => void signedOut.delete(fn);
}

async function call<T>(
  name: RouteName,
  body?: unknown,
  params?: Record<string, string | number>,
): Promise<T> {
  const token = getToken();
  const multipart = body instanceof FormData;
  const headers: Record<string, string> = multipart ? {} : { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const verb = ROUTES[name].verb;
  let url = XANO_HOST + routePath(name as never, params as never);
  if (verb === "GET" && body !== undefined) {
    url += "?" + new URLSearchParams(body as Record<string, string>);
  }
  const res = await fetch(url, {
    method: verb,
    headers,
    body: verb === "GET" || body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });
  if (res.status === 401 && token) {
    setToken(null);
    signedOut.forEach((fn) => fn());
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export const signupRequest = (body: SignupBody) => call<SignupSession>("POST signup", body);
export const loginRequest = (body: LoginBody) => call<Session>("POST login", body);
export const fetchHousehold = () => call<Household>("GET household");
export const renameHouseholdRequest = (body: RenameHouseholdBody) =>
  call<RenamedHousehold>("PATCH household", body);
export const inviteRequest = (body: InviteBody) => call<InvitedMember>("POST invite", body);
export const changePasswordRequest = (body: ChangePasswordBody) =>
  call<ChangedPassword>("POST change_password", body);
export const removeMemberRequest = (userId: number) =>
  call<RemovedMember>("DELETE household/members/{user_id}", undefined, { user_id: userId });
export const fetchMeters = () => call<Meter[]>("GET list_meters");
export const createMeter = (body: CreateMeterBody) => call<Meter>("POST create_meter", body);
export const fetchMeter = (meterId: number) =>
  call<MeterRow>("GET meters/{meter_id}", undefined, { meter_id: meterId });
export const updateMeterRequest = (meterId: number, body: UpdateMeterBody) =>
  call<UpdatedMeter>("PATCH meters/{meter_id}", body, { meter_id: meterId });
export const deleteMeterRequest = (meterId: number) =>
  call<unknown>("DELETE meters/{meter_id}", undefined, { meter_id: meterId });
export const fetchReadings = (meterId: number) =>
  call<Reading[]>("GET meters/{meter_id}/readings", undefined, { meter_id: meterId });
export const createReadingRequest = (body: CreateReadingBody) =>
  call<NewReading>("POST create_reading", body);
export const fetchFlaggedReadings = () => call<FlaggedReading[]>("GET flagged_readings");
export const dismissReadingRequest = (meterId: number, readingId: number) =>
  call<DismissedReading>("POST meters/{meter_id}/readings/{reading_id}/dismiss", undefined, {
    meter_id: meterId,
    reading_id: readingId,
  });
export const updateReadingRequest = (meterId: number, readingId: number, body: UpdateReadingBody) =>
  call<UpdatedReading>("PATCH meters/{meter_id}/readings/{reading_id}", body, {
    meter_id: meterId,
    reading_id: readingId,
  });
export const deleteReadingRequest = (meterId: number, readingId: number) =>
  call<unknown>("DELETE meters/{meter_id}/readings/{reading_id}", undefined, {
    meter_id: meterId,
    reading_id: readingId,
  });
export function uploadReadingPhotoRequest(meterId: number, readingId: number, photo: File) {
  const field: keyof UploadPhotoBody = "photo";
  const form = new FormData();
  form.append(field, photo);
  return call<ReadingWithPhoto>("POST meters/{meter_id}/readings/{reading_id}/photo", form, {
    meter_id: meterId,
    reading_id: readingId,
  });
}
export const fetchReadingPhotoUrl = (meterId: number, readingId: number) =>
  call<ReadingPhotoUrl>("GET meters/{meter_id}/readings/{reading_id}/photo", undefined, {
    meter_id: meterId,
    reading_id: readingId,
  });
export const fetchReadingPhotoUrls = (meterId: number) =>
  call<ReadingPhotoUrls>("GET meters/{meter_id}/photos", undefined, { meter_id: meterId });
export const deleteReadingPhotoRequest = (meterId: number, readingId: number) =>
  call<ReadingWithoutPhoto>("DELETE meters/{meter_id}/readings/{reading_id}/photo", undefined, {
    meter_id: meterId,
    reading_id: readingId,
  });
export const fetchUsage = (meterId: number, query: UsageQuery) =>
  call<Usage>("GET meters/{meter_id}/usage", query, { meter_id: meterId });
export const fetchTariffs = (meterId: number) =>
  call<Tariff[]>("GET meters/{meter_id}/tariffs", undefined, { meter_id: meterId });
export const createTariffRequest = (body: CreateTariffBody) => call<NewTariff>("POST create_tariff", body);
export const updateTariffRequest = (tariffId: number, body: UpdateTariffBody) =>
  call<UpdatedTariff>("PATCH tariffs/{tariff_id}", body, { tariff_id: tariffId });
export const deleteTariffRequest = (tariffId: number) =>
  call<unknown>("DELETE tariffs/{tariff_id}", undefined, { tariff_id: tariffId });
export const fetchBillingPeriods = (meterId: number) =>
  call<BillingPeriod[]>("GET meters/{meter_id}/billing_periods", undefined, { meter_id: meterId });
export const createBillingPeriodRequest = (body: CreateBillingPeriodBody) =>
  call<NewBillingPeriod>("POST create_billing_period", body);
export const updateBillingPeriodRequest = (periodId: number, body: UpdateBillingPeriodBody) =>
  call<UpdatedBillingPeriod>("PATCH billing_periods/{period_id}", body, { period_id: periodId });
export const deleteBillingPeriodRequest = (periodId: number) =>
  call<unknown>("DELETE billing_periods/{period_id}", undefined, { period_id: periodId });
export const fetchPeriodSummary = (periodId: number) =>
  call<PeriodSummary>("GET billing_periods/{period_id}/summary", undefined, { period_id: periodId });
