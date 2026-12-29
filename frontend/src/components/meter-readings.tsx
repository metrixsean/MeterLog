import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, ImagePlus, Pencil, Trash2, TriangleAlert, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReadingPhoto, ReadingThumbnail } from "@/components/reading-photo";
import {
  createReadingRequest,
  deleteReadingRequest,
  fetchReadingPhotoUrls,
  fetchReadings,
  updateReadingRequest,
  uploadReadingPhotoRequest,
  type Meter,
  type Reading,
} from "@/lib/api";
import { useEnteredBy } from "@/lib/members";

const THUMBNAIL_REFRESH_MS = 8 * 60 * 1000;

const failed = (err: unknown) => (err instanceof Error ? err.message : "Request failed");

function toLocalInput(ms: number) {
  const d = new Date(ms);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function MeterReadings({ meter, onSaved }: { meter: Pick<Meter, "id" | "unit">; onSaved: () => void }) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [thumbnails, setThumbnails] = useState<Map<number, string>>(new Map());
  const enteredBy = useEnteredBy();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: number; value: string; read_at: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [attaching, setAttaching] = useState<number | null>(null);
  const attachInput = useRef<HTMLInputElement>(null);
  const attachTo = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await fetchReadings(meter.id);
      setReadings(rows);
      const photos = rows.some((r) => r.photo?.path) ? await fetchReadingPhotoUrls(meter.id).catch(() => []) : [];
      setThumbnails(new Map(photos.map((p) => [p.reading_id, p.url])));
    } catch (err) {
      setError(failed(err));
    }
  }, [meter.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const hasPhotos = readings.some((r) => r.photo?.path);
  useEffect(() => {
    if (!hasPhotos) return;
    const timer = window.setInterval(() => {
      fetchReadingPhotoUrls(meter.id)
        .then((photos) => setThumbnails(new Map(photos.map((p) => [p.reading_id, p.url]))))
        .catch(() => {});
    }, THUMBNAIL_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [hasPhotos, meter.id, thumbnails]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const photo = data.get("photo");
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const reading = await createReadingRequest({
        meter_id: meter.id,
        value: Number(data.get("value")),
        read_at: new Date(String(data.get("read_at"))).getTime(),
      });
      if (reading.flagged) setNotice(`Saved, but flagged: ${reading.flag_reason}`);
      form.reset();
      onSaved();
      if (photo instanceof File && photo.size > 0) {
        try {
          await uploadReadingPhotoRequest(meter.id, reading.id, photo);
        } catch (err) {
          setError(`Reading saved, but the photo did not upload: ${failed(err)}`);
        }
      }
      await load();
    } catch (err) {
      setError(failed(err));
    } finally {
      setSaving(false);
    }
  }

  function pickPhoto(readingId: number) {
    attachTo.current = readingId;
    attachInput.current?.click();
  }

  async function attach(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const readingId = attachTo.current;
    e.target.value = "";
    if (!file || readingId === null) return;
    setError(null);
    setNotice(null);
    setAttaching(readingId);
    try {
      await uploadReadingPhotoRequest(meter.id, readingId, file);
      await load();
      setViewing(readingId);
    } catch (err) {
      setError(failed(err));
    } finally {
      setAttaching(null);
    }
  }

  const viewed = readings.find((r) => r.id === viewing);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    setError(null);
    setNotice(null);
    try {
      const reading = await updateReadingRequest(meter.id, editing.id, {
        value: Number(editing.value),
        read_at: new Date(editing.read_at).getTime(),
      });
      if (reading.flagged) setNotice(`Saved, but flagged: ${reading.flag_reason}`);
      setEditing(null);
      onSaved();
      await load();
    } catch (err) {
      setError(failed(err));
    }
  }

  async function remove(reading: Reading) {
    if (!window.confirm(`Delete the reading of ${reading.value} ${meter.unit}?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteReadingRequest(meter.id, reading.id);
      onSaved();
      await load();
    } catch (err) {
      setError(failed(err));
    }
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-destructive text-sm">{error}</p>}
      {notice && <p className="text-muted-foreground text-sm">{notice}</p>}
      <Card>
        <CardHeader>
          <CardTitle>Add a reading</CardTitle>
          <CardDescription>The value shown on the dial.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="value">Value ({meter.unit})</Label>
              <Input id="value" name="value" type="number" step="any" min={0} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="read_at">Read at</Label>
              <Input
                id="read_at"
                name="read_at"
                type="datetime-local"
                defaultValue={toLocalInput(Date.now())}
                required
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="photo">Photo of the dial (optional)</Label>
              <Input id="photo" name="photo" type="file" accept="image/*" />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save reading"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <h2 className="text-lg font-semibold tracking-tight">Readings</h2>
      {viewed && (
        <ReadingPhoto
          meterId={meter.id}
          reading={viewed}
          unit={meter.unit}
          onClose={() => setViewing(null)}
          onRemoved={() => {
            setViewing(null);
            void load();
          }}
        />
      )}
      <table className="w-full text-sm">
        <thead className="text-muted-foreground text-left">
          <tr>
            <th className="py-2 font-medium">Read at</th>
            <th className="py-2 text-right font-medium">Value</th>
            <th className="py-2 pl-4 font-medium">Entered by</th>
            <th className="py-2 pl-4 font-medium">Status</th>
            <th className="py-2 pl-4 font-medium">Photo</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {readings.map((r) =>
            editing?.id === r.id ? (
              <tr key={r.id} className="border-t">
                <td className="py-2">
                  <Input
                    form="edit-reading"
                    type="datetime-local"
                    aria-label="Read at"
                    value={editing.read_at}
                    onChange={(e) => setEditing({ ...editing, read_at: e.target.value })}
                    required
                  />
                </td>
                <td className="py-2 pl-2">
                  <Input
                    form="edit-reading"
                    type="number"
                    step="any"
                    min={0}
                    aria-label={`Value (${meter.unit})`}
                    className="text-right"
                    value={editing.value}
                    onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                    required
                  />
                </td>
                <td className="text-muted-foreground py-2 pl-4">{enteredBy(r.entered_by)}</td>
                <td className="py-2 pl-4" />
                <td className="py-2 pl-4" />
                <td className="py-2 text-right whitespace-nowrap">
                  <Button form="edit-reading" type="submit" variant="ghost" size="icon" aria-label="Save reading">
                    <Check />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setEditing(null)} aria-label="Cancel edit">
                    <X />
                  </Button>
                </td>
              </tr>
            ) : (
              <tr key={r.id} className="border-t">
                <td className="py-2">{r.read_at ? new Date(r.read_at).toLocaleString() : ""}</td>
                <td className="py-2 text-right tabular-nums">{r.value}</td>
                <td className={`py-2 pl-4 ${r.entered_by ? "" : "text-muted-foreground italic"}`}>
                  {enteredBy(r.entered_by)}
                </td>
                <td className="py-2 pl-4">
                  {r.flagged && (
                    <span className="text-destructive inline-flex items-center gap-1">
                      <TriangleAlert className="size-4" />
                      {r.flag_reason}
                    </span>
                  )}
                </td>
                <td className="py-2 pl-4">
                  {r.photo?.path ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-10 p-1"
                      onClick={() => setViewing(viewing === r.id ? null : r.id)}
                      aria-label="View photo"
                      aria-pressed={viewing === r.id}
                    >
                      <ReadingThumbnail url={thumbnails.get(r.id)} />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => pickPhoto(r.id)}
                      disabled={attaching !== null}
                      aria-label="Attach photo"
                    >
                      <ImagePlus className={attaching === r.id ? "animate-pulse" : undefined} />
                    </Button>
                  )}
                </td>
                <td className="py-2 text-right whitespace-nowrap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setEditing({ id: r.id, value: String(r.value), read_at: toLocalInput(Number(r.read_at)) })
                    }
                    aria-label="Edit reading"
                  >
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(r)} aria-label="Delete reading">
                    <Trash2 />
                  </Button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      <form id="edit-reading" onSubmit={save} />
      <input ref={attachInput} type="file" accept="image/*" hidden onChange={attach} />
      {readings.length === 0 && <p className="text-muted-foreground text-sm">No readings yet.</p>}
    </div>
  );
}
