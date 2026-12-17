"use client";

import { RouteError } from "@/components/route-error";

export default function ReviewError({ retry }: { error: unknown; retry: () => void }) {
  return <RouteError title="Couldn't load this review" retry={retry} />;
}
