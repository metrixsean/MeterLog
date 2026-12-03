import { useEffect, useState } from "react";
import { Camera, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { deleteReadingPhotoRequest, fetchReadingPhotoUrl, type Reading } from "@/lib/api";

export function ReadingPhoto({
  meterId,
  reading,
  unit,
  onClose,
  onRemoved,
}: {
  meterId: number;
  reading: Pick<Reading, "id" | "value" | "read_at">;
  unit: string;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    let current = true;
    setUrl(null);
    setError(null);
    fetchReadingPhotoUrl(meterId, reading.id)
      .then((res) => current && setUrl(String(res.url)))
      .catch((err) => current && setError(err instanceof Error ? err.message : "Request failed"));
    return () => {
      current = false;
    };
  }, [meterId, reading.id]);

  async function remove() {
    if (!window.confirm("Remove the photo from this reading?")) return;
    setRemoving(true);
    setError(null);
    try {
      await deleteReadingPhotoRequest(meterId, reading.id);
      onRemoved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setRemoving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Photo</CardTitle>
        <CardDescription>
          {reading.value} {unit} on {new Date(reading.read_at).toLocaleString()}
        </CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close photo">
            <X />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-destructive text-sm">{error}</p>}
        {url ? (
          <img
            src={url}
            alt={`Meter dial reading ${reading.value} ${unit}`}
            className="bg-muted max-h-[28rem] w-full rounded-md object-contain"
          />
        ) : (
          !error && <p className="text-muted-foreground text-sm">Loading photo...</p>
        )}
        <Button variant="outline" onClick={remove} disabled={removing}>
          <Trash2 />
          Remove photo
        </Button>
      </CardContent>
    </Card>
  );
}

export function ReadingThumbnail({ meterId, readingId }: { meterId: number; readingId: number }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    fetchReadingPhotoUrl(meterId, readingId)
      .then((res) => current && setUrl(String(res.url)))
      .catch(() => current && setUrl(null));
    return () => {
      current = false;
    };
  }, [meterId, readingId]);

  return url ? (
    <img src={url} alt="" className="bg-muted size-8 rounded object-cover" />
  ) : (
    <Camera className="size-4" />
  );
}
