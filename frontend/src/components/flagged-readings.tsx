import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Camera, Check, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ReadingPhoto } from "@/components/reading-photo";
import {
  deleteReadingRequest,
  dismissReadingRequest,
  fetchFlaggedReadings,
  type FlaggedReading,
} from "@/lib/api";
import { formatAmount, meterName } from "@/lib/format";
import { useEnteredBy } from "@/lib/members";
import { navigate } from "@/lib/route";

const message = (err: unknown) => (err instanceof Error ? err.message : "Request failed");

export function FlaggedReadings() {
  const [readings, setReadings] = useState<FlaggedReading[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const enteredBy = useEnteredBy();

  const load = useCallback(async () => {
    try {
      setReadings(await fetchFlaggedReadings());
    } catch (err) {
      setError(message(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(reading: FlaggedReading, fn: () => Promise<unknown>) {
    setError(null);
    setBusy(reading.id);
    try {
      await fn();
      setReadings((rows) => rows?.filter((r) => r.id !== reading.id) ?? null);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  }

  function remove(reading: FlaggedReading) {
    if (!window.confirm(`Delete the reading of ${formatAmount(reading.value)}?`)) return;
    void run(reading, () => deleteReadingRequest(reading.meter_id, reading.id));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => navigate("/")} aria-label="Back to meters">
          <ArrowLeft />
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Flagged readings</h1>
      </div>
      <p className="text-muted-foreground text-sm">
        Keep a reading that is correct, or delete one that was entered wrong. Kept readings are not flagged again.
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
      {readings?.length === 0 && <p className="text-muted-foreground text-sm">Nothing flagged.</p>}
      {readings?.map((r) => (
        <div key={r.id} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-baseline justify-between gap-4">
                <a href={`#/meters/${r.meter_id}`} className="hover:underline">
                  {meterName(r.meter_name, r.meter_kind)}
                </a>
                <span className="tabular-nums">
                  {formatAmount(r.value)} {String(r.meter_unit)}
                </span>
              </CardTitle>
              <CardDescription>
                {new Date(r.read_at).toLocaleString()}
                {enteredBy(r.entered_by) && ` \u00b7 ${enteredBy(r.entered_by)}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-4">
              <p className="text-destructive text-sm">{r.flag_reason}</p>
              <div className="flex gap-2">
                {r.photo?.path && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setViewing(viewing === r.id ? null : r.id)}
                    aria-label="View photo"
                    aria-pressed={viewing === r.id}
                  >
                    <Camera />
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy === r.id}
                  onClick={() => void run(r, () => dismissReadingRequest(r.meter_id, r.id))}
                >
                  <Check />
                  Keep
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy === r.id}
                  onClick={() => remove(r)}
                  aria-label="Delete reading"
                >
                  <Trash2 />
                </Button>
              </div>
            </CardContent>
          </Card>
          {viewing === r.id && (
            <ReadingPhoto
              meterId={r.meter_id}
              reading={r}
              unit={String(r.meter_unit)}
              onClose={() => setViewing(null)}
              onRemoved={() => {
                setViewing(null);
                void load();
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
}
