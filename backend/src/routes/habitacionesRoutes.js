import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { isAllowedImageMime, validateUploadedRasterImage } from '../helpers/imageUpload.js';
import {
  idParamSchema,
  categoriaParamSchema,
  categoriaItemParamsSchema,
  segmentoParamSchema,
  createHabitacionSchema,
  updateHabitacionSchema,
  registrarContactoSchema,
  createCatalogoItemSchema,
  updateCatalogoItemSchema,
  updateMetasSchema,
} from '../validators/habitacionesValidators.js';
import {
  getHabitaciones,
  getHabitacion,
  createHabitacion,
  updateHabitacion,
  deleteHabitacion,
  registrarContacto,
  getHuespedHistorial,
  getCatalogos,
  getCatalogoItemUsage,
  createCatalogoItem,
  updateCatalogoItem,
  deleteCatalogoItem,
  getMetas,
  updateMetas,
  getCampanaClientesPorSegmento,
  uploadPromocionImagen,
} from '../controllers/habitacionesController.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
    if (allowed.test(file.originalname) && isAllowedImageMime(file.mimetype)) return cb(null, true);
    cb(new Error('Solo se permiten imágenes rasterizadas (jpg, png, gif, webp, bmp).'));
  },
});

const router = Router();
router.use(authenticate);

// Campañas de marketing por segmento y upload de imágenes (antes de /catalogos/:categoria)
router.get(
  '/campanas/segmento/:idSegmento',
  validate(segmentoParamSchema, 'params'),
  getCampanaClientesPorSegmento
);
router.post('/catalogos/upload-imagen', upload.single('imagen'), validateUploadedRasterImage, uploadPromocionImagen);
router.post('/upload-imagen', upload.single('imagen'), validateUploadedRasterImage, uploadPromocionImagen);

// Catálogos dinámicos
router.get('/catalogos/:categoria', validate(categoriaParamSchema, 'params'), getCatalogos);
router.get(
  '/catalogos/:categoria/:id/usage',
  validate(categoriaItemParamsSchema, 'params'),
  getCatalogoItemUsage
);
router.post(
  '/catalogos/:categoria',
  validate(categoriaParamSchema, 'params'),
  validate(createCatalogoItemSchema),
  createCatalogoItem
);
router.put(
  '/catalogos/:categoria/:id',
  validate(categoriaItemParamsSchema, 'params'),
  validate(updateCatalogoItemSchema),
  updateCatalogoItem
);
router.delete(
  '/catalogos/:categoria/:id',
  validate(categoriaItemParamsSchema, 'params'),
  deleteCatalogoItem
);

// Metas de habitaciones
router.get('/metas', getMetas);
router.put('/metas', validate(updateMetasSchema), updateMetas);

// Directorio inteligente de huéspedes e historial
router.get('/huesped/historial', getHuespedHistorial);
router.get('/huespedes/historial', getHuespedHistorial);

// Operaciones CRUD de reservas de habitaciones
router.get('/', getHabitaciones);
router.get('/:id', validate(idParamSchema, 'params'), getHabitacion);
router.post('/', validate(createHabitacionSchema), createHabitacion);
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateHabitacionSchema),
  updateHabitacion
);
router.delete('/:id', validate(idParamSchema, 'params'), deleteHabitacion);
router.post(
  '/:id/contacto',
  validate(idParamSchema, 'params'),
  validate(registrarContactoSchema),
  registrarContacto
);

export default router;
