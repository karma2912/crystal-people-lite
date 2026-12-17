"use client";

import { RouteError } from "@/components/route-error";

export default function EmployeeError({ retry }: { error: unknown; retry: () => void }) {
  return <RouteError title="Couldn't load your timeline" retry={retry} />;
}
