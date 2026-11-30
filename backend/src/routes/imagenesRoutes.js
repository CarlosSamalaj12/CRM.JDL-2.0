import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { isAllowedImageMime, validateUploadedRasterImage } from '../helpers/imageUpload.js';
import { getImagenes, createImagen, uploadImagenFile, updateImagen, deleteImagen } from '../controllers/imagenesController.js';
import {
  informeIdParamsSchema,
  imagenIdParamsSchema,
  createImagenSchema,
  uploadImagenBodySchema,
  updateImagenSchema,
} from '../validators/imagenesValidators.js';

// Usamos memoria en lugar de disco — los archivos no se guardan en el servidor
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB máx antes de comprimir
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|gif|webp|bmp)$/i;
    if (allowed.test(file.originalname) && isAllowedImageMime(file.mimetype)) {
      return cb(null, true);
    }
    cb(new Error('Solo se permiten imágenes rasterizadas (jpg, png, gif, webp, bmp). Los archivos gráficos vectoriales no están permitidos por motivos de seguridad.'));
  },
});

const router = Router();

router.get('/:id/imagenes', authenticate, validate(informeIdParamsSchema, 'params'), getImagenes);
router.post(
  '/:id/imagenes',
  authenticate,
  validate(informeIdParamsSchema, 'params'),
  validate(createImagenSchema),
  createImagen
);
router.post(
  '/:id/imagenes/upload',
  authenticate,
  validate(informeIdParamsSchema, 'params'),
  upload.single('imagen'),
  validateUploadedRasterImage,
  validate(uploadImagenBodySchema),
  uploadImagenFile
);
router.put(
  '/imagenes/:imgId',
  authenticate,
  validate(imagenIdParamsSchema, 'params'),
  validate(updateImagenSchema),
  updateImagen
);
router.delete('/imagenes/:imgId', authenticate, validate(imagenIdParamsSchema, 'params'), deleteImagen);

export default router;
