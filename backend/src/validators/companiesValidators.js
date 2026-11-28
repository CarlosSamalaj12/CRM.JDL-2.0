import { z } from 'zod';

export const companyIdParamSchema = z.object({
  id: z
    .string({ required_error: 'ID de empresa requerido.' })
    .trim()
    .min(1, 'ID de empresa requerido.')
    .max(200),
});

const managerInputSchema = z
  .object({
    id: z.string().optional().nullable(),
    name: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    email: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
  })
  .passthrough();

export const saveCompanySchema = z.object({
  company: z
    .object(
      {
        id: z.string().optional().nullable(),
        name: z
          .string({ required_error: 'El nombre de la empresa es obligatorio.' })
          .trim()
          .min(1, 'El nombre de la empresa es obligatorio.')
          .max(255),
        owner: z.string().optional().nullable(),
        email: z.string().optional().nullable(),
        nit: z.string().optional().nullable(),
        businessName: z.string().optional().nullable(),
        billTo: z.string().optional().nullable(),
        eventType: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        phone: z.string().optional().nullable(),
        notes: z.string().optional().nullable(),
        active: z.boolean().optional(),
        managers: z.array(managerInputSchema).optional(),
      },
      { required_error: 'Se requiere un objeto de empresa válido.' }
    )
    .passthrough(),
});

export const saveQuickManagerSchema = z.object({
  manager: z
    .object(
      {
        id: z.string().optional().nullable(),
        name: z
          .string({ required_error: 'ID de empresa y nombre de encargado requeridos.' })
          .trim()
          .min(1, 'ID de empresa y nombre de encargado requeridos.')
          .max(255),
        phone: z.string().optional().nullable(),
        email: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
      },
      { required_error: 'ID de empresa y nombre de encargado requeridos.' }
    )
    .passthrough(),
});

export const toggleCompanyStatusSchema = z.object({
  active: z.boolean({ required_error: 'El campo active (booleano) es obligatorio.' }),
});

export const bulkImportCompaniesSchema = z.object({
  companies: z
    .array(z.record(z.any()), { required_error: 'Se requiere un array de empresas.' })
    .min(1, 'Se requiere un array de empresas.'),
});

export const bulkImportManagersSchema = z.object({
  managers: z
    .array(z.record(z.any()), { required_error: 'Se requiere un array de encargados.' })
    .min(1, 'Se requiere un array de encargados.'),
});
