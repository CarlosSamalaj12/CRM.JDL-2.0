import { z } from 'zod';

const optionalStr = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === null ? '' : String(v).trim()));

export const userIdParamSchema = z.object({
  id: z.string().trim().min(1, 'id requerido'),
});

export const updateUserEquipoSchema = z.object({
  equipo_id: z.union([z.number(), z.string(), z.null()]).optional(),
});

export const createUserBodySchema = z
  .object({
    id: optionalStr,
    nombre: optionalStr,
    name: optionalStr,
    fullName: optionalStr,
    username: optionalStr,
    email: optionalStr,
    phone: optionalStr,
    password: z.string().optional().nullable(),
    rol: optionalStr,
    role: optionalStr,
    active: z.boolean().optional(),
    activo: z.union([z.boolean(), z.number()]).optional(),
    teamId: z.union([z.number(), z.string(), z.null()]).optional(),
    equipo_id: z.union([z.number(), z.string(), z.null()]).optional(),
    canAuthorizeDiscount: z.boolean().optional(),
    canUseChecklist: z.boolean().optional(),
    salesTargetEnabled: z.boolean().optional(),
    goalTiers: z.any().optional(),
    avatarDataUrl: z.string().optional().nullable(),
    signatureDataUrl: z.string().optional().nullable(),
  })
  .passthrough()
  .refine(
    (u) => Boolean(u.fullName || u.name || u.nombre),
    'Nombre requerido para crear el usuario.'
  );

export const updateUserBodySchema = z
  .object({
    nombre: optionalStr,
    name: optionalStr,
    fullName: optionalStr,
    username: optionalStr,
    email: optionalStr,
    phone: optionalStr,
    password: z.string().optional().nullable(),
    rol: optionalStr,
    role: optionalStr,
    active: z.boolean().optional(),
    activo: z.union([z.boolean(), z.number()]).optional(),
    teamId: z.union([z.number(), z.string(), z.null()]).optional(),
    equipo_id: z.union([z.number(), z.string(), z.null()]).optional(),
    canAuthorizeDiscount: z.boolean().optional(),
    canUseChecklist: z.boolean().optional(),
    salesTargetEnabled: z.boolean().optional(),
    goalTiers: z.any().optional(),
    avatarDataUrl: z.string().optional().nullable(),
    signatureDataUrl: z.string().optional().nullable(),
  })
  .passthrough();
