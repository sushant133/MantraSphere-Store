"use client";

import { useEffect, useState } from "react";

type Opt = { name: string; wards: number | null };

async function fetchLocations(type: string, parent?: string): Promise<Opt[]> {
  const qs = new URLSearchParams({ type, ...(parent ? { parent } : {}) });
  const res = await fetch(`/api/locations?${qs}`);
  return res.ok ? res.json() : [];
}

/** Fetches options for a parent key; results are cached per key and derived during render. */
function useOptions(type: string, parent: string | undefined, enabled: boolean): Opt[] {
  const [cache, setCache] = useState<Record<string, Opt[]>>({});
  const key = `${type}:${parent ?? ""}`;
  useEffect(() => {
    if (!enabled || cache[key]) return;
    let alive = true;
    fetchLocations(type, parent).then((list) => {
      if (alive) setCache((c) => ({ ...c, [key]: list }));
    });
    return () => {
      alive = false;
    };
  }, [type, parent, enabled, key, cache]);
  return enabled ? (cache[key] ?? []) : [];
}

/** Cascading Nepal province → district → municipality options from the Location collection. */
export function useNepalLocations(province?: string, district?: string) {
  const provinces = useOptions("province", undefined, true);
  const districts = useOptions("district", province, !!province);
  const municipalities = useOptions("municipality", district, !!district);
  return { provinces, districts, municipalities };
}
