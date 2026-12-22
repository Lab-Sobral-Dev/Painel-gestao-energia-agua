import { z } from 'zod';

const ano = z.coerce.number().int().min(2000).max(2100);

export const anoSchema = z.object({ ano });

export const consultaSchema = z.object({
  ano,
  tipo: z.enum(['energia', 'agua']),
});
