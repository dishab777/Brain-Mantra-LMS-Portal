import { z } from "zod";

export const handle = z.string().trim().toLowerCase().regex(/^bm[a-f0-9]{12}$/);
export const password = z.string().min(15).max(72)
  .refine(value => new TextEncoder().encode(value).length <= 72 && new Set(value).size >= 6 && !value.includes("\0"));
export const setup = z.object({ password, confirmation: z.string() })
  .refine(data => data.password === data.confirmation);
