import { useEffect, useState } from "react";

import { fetchHousehold } from "@/lib/api";

export function useEnteredBy() {
  const [members, setMembers] = useState<Map<number, string>>(new Map());

  useEffect(() => {
    fetchHousehold()
      .then((h) => setMembers(new Map(h.members.map((m) => [m.id, m.email]))))
      .catch(() => {});
  }, []);

  return (id: number | null | undefined) => (id ? (members.get(id) ?? "") : "Removed member");
}
