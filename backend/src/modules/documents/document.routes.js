import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getCategories,
  uploadDocument,
  getDocuments,
  getDocumentById,
  updateDocument,
  downloadDocument,
  previewDocument,
  deleteDocument
} from './document.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';
import { documentUpload } from '../../services/storage.service.js';

// Router for document categories
export const categoryRouter = Router();
categoryRouter.use(authenticate);
categoryRouter.get('/', getCategories);

// Rate limiter for upload endpoint (prevent upload flooding)
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 uploads per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Upload rate limit exceeded. Please try again later.'
  }
});

// Multer error handling wrapper
const handleUploadMiddleware = (req, res, next) => {
  const upload = documentUpload.single('file');
  upload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'File size exceeds maximum allowed limit (15MB)'
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'File upload error'
      });
    }
    next();
  });
};

// Router for household documents
const documentRouter = Router();
documentRouter.use(authenticate);

// 1. List documents
documentRouter.get(
  '/:householdId/documents',
  requireHouseholdMember,
  getDocuments
);

// 2. Upload document (owner & admin only)
documentRouter.post(
  '/:householdId/documents',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  uploadLimiter,
  handleUploadMiddleware,
  uploadDocument
);

// 3. Document details
documentRouter.get(
  '/:householdId/documents/:documentId',
  requireHouseholdMember,
  getDocumentById
);

// 4. Update document metadata
documentRouter.patch(
  '/:householdId/documents/:documentId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateDocument
);

// 5. Download document
documentRouter.get(
  '/:householdId/documents/:documentId/download',
  requireHouseholdMember,
  downloadDocument
);

// 6. Preview document (inline safe preview)
documentRouter.get(
  '/:householdId/documents/:documentId/preview',
  requireHouseholdMember,
  previewDocument
);

// 7. Delete document
documentRouter.delete(
  '/:householdId/documents/:documentId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteDocument
);

export default documentRouter;
