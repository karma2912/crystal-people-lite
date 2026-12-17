"use client";

import { RouteError } from "@/components/route-error";

export default function ManagerError({ retry }: { error: unknown; retry: () => void }) {
  return <RouteError title="Couldn't load the team dashboard" retry={retry} />;
}
