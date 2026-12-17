import { z } from "zod";

// Shared zod schemas. Always re-validate on the server, even if a client form uses them too.

/** A single review score: whole number from 1 to 5. */
export const scoreSchema = z.coerce.number().int().min(1).max(5);
