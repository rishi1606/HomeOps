import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base directory for HomeOps backend
const BACKEND_ROOT = path.resolve(__dirname, '../../');

// Configurable storage root (use /tmp on read-only serverless platforms like Vercel)
const rawStoragePath = process.env.DOCUMENT_STORAGE_PATH
  || (process.env.VERCEL ? '/tmp/homeops-documents' : 'storage/documents');
export const STORAGE_ROOT = path.isAbsolute(rawStoragePath)
  ? rawStoragePath
  : path.resolve(BACKEND_ROOT, rawStoragePath);

export const TEMP_DIR = path.join(STORAGE_ROOT, 'temp');

// Ensure root and temp storage directories exist
fs.mkdirSync(STORAGE_ROOT, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

// Maximum upload size in bytes (default 15MB)
export const MAX_FILE_SIZE = (parseInt(process.env.MAX_DOCUMENT_SIZE_MB || '15', 10)) * 1024 * 1024;

// Allowed file extensions & MIME types
export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

/**
 * Validate file signature (magic bytes) to ensure file content matches claimed type.
 * Protects against disguised malicious scripts or corrupted files.
 * @param {string} filePath - Absolute path to uploaded file on disk
 * @returns {Promise<{ valid: boolean, detectedType?: string, error?: string }>}
 */
export const validateFileSignature = async (filePath) => {
  let fd = null;
  try {
    const buffer = Buffer.alloc(32);
    fd = await fs.promises.open(filePath, 'r');
    const { bytesRead } = await fd.read(buffer, 0, 32, 0);

    if (bytesRead < 4) {
      return { valid: false, error: 'File is empty or too small' };
    }

    // 1. PDF signature: %PDF- (0x25, 0x50, 0x44, 0x46)
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      return { valid: true, detectedType: 'application/pdf', ext: '.pdf' };
    }

    // 2. JPEG signature: FF D8 FF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return { valid: true, detectedType: 'image/jpeg', ext: '.jpg' };
    }

    // 3. PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47 &&
      buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A
    ) {
      return { valid: true, detectedType: 'image/png', ext: '.png' };
    }

    // 4. WebP signature: RIFF at 0..3 and WEBP at 8..11
    if (
      buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
    ) {
      return { valid: true, detectedType: 'image/webp', ext: '.webp' };
    }

    return { valid: false, error: 'File content does not match allowed types (PDF, JPEG, PNG, WebP)' };
  } catch (err) {
    return { valid: false, error: err.message };
  } finally {
    if (fd) {
      await fd.close();
    }
  }
};

/**
 * Sanitize original filename to prevent path traversal or unsafe characters
 */
export const sanitizeFilename = (filename) => {
  if (!filename || typeof filename !== 'string') return 'document';
  // Strip paths
  const base = path.basename(filename);
  // Remove control characters and non-printable characters
  const clean = base.replace(/[\x00-\x1f\x80-\x9f\\/?:*"><|]/g, '_').trim();
  return clean.substring(0, 250) || 'document';
};

/**
 * Generate a unique stored filename
 */
export const generateStoredFilename = (extension) => {
  const timestamp = Date.now();
  const randomHex = crypto.randomBytes(16).toString('hex');
  const cleanExt = extension.startsWith('.') ? extension : `.${extension}`;
  return `${timestamp}-${randomHex}${cleanExt.toLowerCase()}`;
};

/**
 * Move file from temp directory to household storage folder
 */
export const moveToPermanentStorage = async (tempFilePath, householdId, storedFilename) => {
  const householdFolder = path.join(STORAGE_ROOT, `household_${householdId}`);
  await fs.promises.mkdir(householdFolder, { recursive: true });

  const relativePath = path.join(`household_${householdId}`, storedFilename).replace(/\\/g, '/');
  const targetFullPath = path.join(householdFolder, storedFilename);

  await fs.promises.rename(tempFilePath, targetFullPath);
  return {
    relativePath,
    targetFullPath
  };
};

/**
 * Safely delete a file from storage, preventing directory traversal
 */
export const deleteStoredFile = async (relativePath) => {
  if (!relativePath) return;
  try {
    const fullPath = path.resolve(STORAGE_ROOT, relativePath);
    // Enforce traversal containment
    if (!fullPath.startsWith(path.resolve(STORAGE_ROOT))) {
      throw new Error('Directory traversal attempt detected');
    }

    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  } catch (error) {
    console.error(`[Storage Warning] Failed to delete file ${relativePath}:`, error.message);
  }
};

/**
 * Safely resolve and verify a stored document path on disk
 */
export const resolveStoredPath = (relativePath) => {
  if (!relativePath) return null;
  const fullPath = path.resolve(STORAGE_ROOT, relativePath);
  if (!fullPath.startsWith(path.resolve(STORAGE_ROOT))) {
    return null; // Traversal blocked
  }
  return fullPath;
};

// Multer disk storage setup writing into TEMP_DIR
const tempStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, TEMP_DIR);
  },
  filename: (req, file, cb) => {
    const tempName = `temp_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    cb(null, tempName);
  }
});

/**
 * Multer upload middleware configured for documents
 */
export const documentUpload = multer({
  storage: tempStorage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`File extension '${ext}' is not supported. Allowed: PDF, JPG, PNG, WEBP`));
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype?.toLowerCase())) {
      return cb(new Error(`MIME type '${file.mimetype}' is not supported`));
    }
    cb(null, true);
  }
});
