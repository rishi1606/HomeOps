import fs from 'fs';
import path from 'path';
import { pool } from '../../config/database.js';
import { DOCUMENT_CATEGORIES, VALID_CATEGORY_IDS } from './document.categories.js';
import {
  validateFileSignature,
  sanitizeFilename,
  generateStoredFilename,
  moveToPermanentStorage,
  deleteStoredFile,
  resolveStoredPath
} from '../../services/storage.service.js';

const notifyAIServiceDocumentSync = (method, endpointPath, body = null) => {
  const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
  const aiServiceSecret = process.env.AI_SERVICE_SECRET || 'homeops_ai_secret_super_secure_key_2026_service';
  fetch(`${aiServiceUrl}${endpointPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Service-Key': aiServiceSecret
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  }).catch((err) => {
    console.warn(`[AI Document Sync Warning] ${method} ${endpointPath}: ${err.message}`);
  });
};

/**
 * 1. Get supported document categories
 * GET /api/document-categories
 */
export const getCategories = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: DOCUMENT_CATEGORIES
  });
};

/**
 * 2. Upload document
 * POST /api/households/:householdId/documents
 */
export const uploadDocument = async (req, res) => {
  const tempFile = req.file;

  try {
    if (!tempFile) {
      return res.status(400).json({ success: false, message: 'No file uploaded or file was rejected' });
    }

    const { title, description, category, applianceId } = req.body;

    // Validate title
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      if (tempFile.path && fs.existsSync(tempFile.path)) {
        await fs.promises.unlink(tempFile.path);
      }
      return res.status(400).json({ success: false, message: 'Document title is required' });
    }

    // Validate category
    const cleanCategory = category?.trim()?.toLowerCase();
    if (!cleanCategory || !VALID_CATEGORY_IDS.has(cleanCategory)) {
      if (tempFile.path && fs.existsSync(tempFile.path)) {
        await fs.promises.unlink(tempFile.path);
      }
      return res.status(400).json({
        success: false,
        message: `Invalid category '${category}'. Valid categories: ${Array.from(VALID_CATEGORY_IDS).join(', ')}`
      });
    }

    // Validate optional applianceId
    let targetApplianceId = null;
    if (applianceId && applianceId !== 'null' && applianceId !== 'none' && applianceId !== '') {
      const [appRows] = await pool.execute(
        'SELECT id FROM appliances WHERE id = ? AND household_id = ?',
        [applianceId, req.household.id]
      );
      if (appRows.length === 0) {
        if (tempFile.path && fs.existsSync(tempFile.path)) {
          await fs.promises.unlink(tempFile.path);
        }
        return res.status(400).json({
          success: false,
          message: 'Associated appliance not found in this household'
        });
      }
      targetApplianceId = appRows[0].id;
    }

    // Validate actual file content / signature (Magic bytes)
    const signatureCheck = await validateFileSignature(tempFile.path);
    if (!signatureCheck.valid) {
      if (tempFile.path && fs.existsSync(tempFile.path)) {
        await fs.promises.unlink(tempFile.path);
      }
      return res.status(400).json({
        success: false,
        message: `File content validation failed: ${signatureCheck.error}`
      });
    }

    // Determine extension & MIME
    const detectedExt = signatureCheck.ext || path.extname(tempFile.originalname || '').toLowerCase();
    const detectedMime = signatureCheck.detectedType || tempFile.mimetype;

    // Safe original filename
    const cleanOriginalName = sanitizeFilename(tempFile.originalname);
    const storedFilename = generateStoredFilename(detectedExt);

    // Move to permanent storage
    const { relativePath } = await moveToPermanentStorage(
      tempFile.path,
      req.household.id,
      storedFilename
    );

    // Insert metadata into MySQL
    try {
      const [insertResult] = await pool.execute(
        `INSERT INTO documents (
          household_id, appliance_id, title, description, category,
          original_filename, stored_filename, storage_path, mime_type,
          file_extension, file_size, uploaded_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          req.household.id,
          targetApplianceId,
          title.trim().substring(0, 200),
          description?.trim() || null,
          cleanCategory,
          cleanOriginalName,
          storedFilename,
          relativePath,
          detectedMime,
          detectedExt,
          tempFile.size,
          req.user.id
        ]
      );

      const documentId = insertResult.insertId;

      // Trigger non-blocking Qdrant RAG indexing in Python AI service
      notifyAIServiceDocumentSync('POST', '/api/v1/ai/documents/index', {
        household_id: String(req.household.id),
        document_id: Number(documentId),
        appliance_id: targetApplianceId ? Number(targetApplianceId) : null,
        title: title.trim(),
        description: description?.trim() || null,
        category: cleanCategory,
        original_filename: cleanOriginalName,
        file_extension: detectedExt
      });

      return res.status(201).json({
        success: true,
        message: 'Document uploaded successfully',
        data: {
          id: documentId,
          household_id: req.household.id,
          appliance_id: targetApplianceId ? Number(targetApplianceId) : null,
          title: title.trim(),
          description: description?.trim() || null,
          category: cleanCategory,
          original_filename: cleanOriginalName,
          mime_type: detectedMime,
          file_extension: detectedExt,
          file_size: tempFile.size,
          uploaded_by: req.user.id,
          created_at: new Date().toISOString()
        }
      });
    } catch (dbErr) {
      // Cleanup permanent file on DB insertion failure
      await deleteStoredFile(relativePath);
      throw dbErr;
    }
  } catch (error) {
    // Cleanup temp file if still present
    if (tempFile?.path && fs.existsSync(tempFile.path)) {
      try {
        await fs.promises.unlink(tempFile.path);
      } catch (e) {
        // ignore
      }
    }
    console.error('[UploadDocument Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to upload document' });
  }
};

/**
 * 3. List household documents with search, filters, sorting & pagination
 * GET /api/households/:householdId/documents
 */
export const getDocuments = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '12', 10)));
    const offset = (page - 1) * limit;

    const { search, category, applianceId, sortBy = 'created_at', sortOrder = 'desc' } = req.query;

    let whereClause = 'WHERE d.household_id = ?';
    const queryParams = [req.household.id];

    // Search query on title or original filename
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      whereClause += ' AND (d.title LIKE ? OR d.original_filename LIKE ?)';
      queryParams.push(term, term);
    }

    // Category filter
    if (category && VALID_CATEGORY_IDS.has(category.toLowerCase())) {
      whereClause += ' AND d.category = ?';
      queryParams.push(category.toLowerCase());
    }

    // Appliance filter
    if (applianceId && applianceId !== 'all') {
      whereClause += ' AND d.appliance_id = ?';
      queryParams.push(applianceId);
    }

    // Safe sorting whitelist
    const allowedSortFields = {
      created_at: 'd.created_at',
      title: 'd.title',
      original_filename: 'd.original_filename',
      file_size: 'd.file_size'
    };
    const sortField = allowedSortFields[sortBy] || 'd.created_at';
    const direction = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    // Count total matching items
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total FROM documents d ${whereClause}`,
      queryParams
    );
    const totalItems = Number(countRows[0].total);

    // Fetch items with joined appliance and uploader name
    const listParams = [...queryParams, limit, offset];
    const [rows] = await pool.query(
      `SELECT 
        d.id, d.household_id, d.appliance_id, d.title, d.description,
        d.category, d.original_filename, d.mime_type, d.file_extension,
        d.file_size, d.uploaded_by, d.created_at, d.updated_at,
        a.name as appliance_name, a.brand as appliance_brand,
        u.name as uploader_name
       FROM documents d
       LEFT JOIN appliances a ON d.appliance_id = a.id
       LEFT JOIN users u ON d.uploaded_by = u.id
       ${whereClause}
       ORDER BY ${sortField} ${direction}
       LIMIT ? OFFSET ?`,
      listParams
    );

    const documents = rows.map(item => ({
      ...item,
      id: Number(item.id),
      household_id: Number(item.household_id),
      appliance_id: item.appliance_id ? Number(item.appliance_id) : null,
      file_size: Number(item.file_size)
    }));

    // Summary statistics for documents overview
    const [statsRows] = await pool.execute(
      `SELECT 
        COUNT(*) as total_documents,
        COALESCE(SUM(file_size), 0) as total_storage_bytes,
        COUNT(DISTINCT category) as active_categories_count
       FROM documents WHERE household_id = ?`,
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: documents,
      pagination: {
        total: totalItems,
        page,
        limit,
        totalPages: Math.ceil(totalItems / limit) || 1
      },
      summary: {
        total_documents: Number(statsRows[0].total_documents || 0),
        total_storage_bytes: Number(statsRows[0].total_storage_bytes || 0),
        active_categories_count: Number(statsRows[0].active_categories_count || 0)
      }
    });
  } catch (error) {
    console.error('[GetDocuments Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve documents' });
  }
};

/**
 * 4. Get document details
 * GET /api/households/:householdId/documents/:documentId
 */
export const getDocumentById = async (req, res) => {
  try {
    const { documentId } = req.params;

    const [rows] = await pool.execute(
      `SELECT 
        d.id, d.household_id, d.appliance_id, d.title, d.description,
        d.category, d.original_filename, d.mime_type, d.file_extension,
        d.file_size, d.uploaded_by, d.created_at, d.updated_at,
        a.name as appliance_name, a.brand as appliance_brand, a.model_number as appliance_model,
        u.name as uploader_name, u.email as uploader_email
       FROM documents d
       LEFT JOIN appliances a ON d.appliance_id = a.id
       LEFT JOIN users u ON d.uploaded_by = u.id
       WHERE d.id = ? AND d.household_id = ?`,
      [documentId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document not found in this household' });
    }

    const doc = rows[0];

    return res.status(200).json({
      success: true,
      data: {
        ...doc,
        id: Number(doc.id),
        household_id: Number(doc.household_id),
        appliance_id: doc.appliance_id ? Number(doc.appliance_id) : null,
        file_size: Number(doc.file_size)
      }
    });
  } catch (error) {
    console.error('[GetDocumentById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve document details' });
  }
};

/**
 * 5. Update document metadata
 * PATCH /api/households/:householdId/documents/:documentId
 */
export const updateDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    const { title, description, category, applianceId } = req.body;

    const [existing] = await pool.execute(
      'SELECT id, title, description, category, appliance_id FROM documents WHERE id = ? AND household_id = ?',
      [documentId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Document not found in this household' });
    }

    const current = existing[0];

    // Validate title if provided
    let finalTitle = current.title;
    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Document title cannot be empty' });
      }
      finalTitle = title.trim().substring(0, 200);
    }

    // Validate category if provided
    let finalCategory = current.category;
    if (category !== undefined) {
      const cleanCat = category.toLowerCase().trim();
      if (!VALID_CATEGORY_IDS.has(cleanCat)) {
        return res.status(400).json({ success: false, message: 'Invalid document category' });
      }
      finalCategory = cleanCat;
    }

    // Validate appliance if provided
    let finalApplianceId = current.appliance_id;
    if (applianceId !== undefined) {
      if (applianceId === null || applianceId === '' || applianceId === 'none') {
        finalApplianceId = null;
      } else {
        const [appRows] = await pool.execute(
          'SELECT id FROM appliances WHERE id = ? AND household_id = ?',
          [applianceId, req.household.id]
        );
        if (appRows.length === 0) {
          return res.status(400).json({ success: false, message: 'Associated appliance not found in this household' });
        }
        finalApplianceId = appRows[0].id;
      }
    }

    const finalDescription = description !== undefined
      ? (description ? description.trim() : null)
      : current.description;

    await pool.execute(
      `UPDATE documents SET
        title = ?, description = ?, category = ?, appliance_id = ?, updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [finalTitle, finalDescription, finalCategory, finalApplianceId, documentId, req.household.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Document metadata updated successfully',
      data: {
        id: Number(documentId),
        household_id: req.household.id,
        appliance_id: finalApplianceId ? Number(finalApplianceId) : null,
        title: finalTitle,
        description: finalDescription,
        category: finalCategory
      }
    });
  } catch (error) {
    console.error('[UpdateDocument Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update document metadata' });
  }
};

/**
 * 6. Download document
 * GET /api/households/:householdId/documents/:documentId/download
 */
export const downloadDocument = async (req, res) => {
  try {
    const { documentId } = req.params;

    const [rows] = await pool.execute(
      'SELECT storage_path, original_filename, mime_type, file_size FROM documents WHERE id = ? AND household_id = ?',
      [documentId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    const doc = rows[0];
    const fullPath = resolveStoredPath(doc.storage_path);

    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Physical document file not found on server' });
    }

    const safeFilename = sanitizeFilename(doc.original_filename);

    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeFilename)}"`);
    res.setHeader('Content-Length', doc.file_size);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const fileStream = fs.createReadStream(fullPath);
    fileStream.pipe(res);
  } catch (error) {
    console.error('[DownloadDocument Error]:', error);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: 'Failed to download document' });
    }
  }
};

/**
 * 7. Preview document (inline safe preview for PDF & images)
 * GET /api/households/:householdId/documents/:documentId/preview
 */
export const previewDocument = async (req, res) => {
  try {
    const { documentId } = req.params;

    const [rows] = await pool.execute(
      'SELECT storage_path, original_filename, mime_type, file_size FROM documents WHERE id = ? AND household_id = ?',
      [documentId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document not found' });
    }

    const doc = rows[0];
    const fullPath = resolveStoredPath(doc.storage_path);

    if (!fullPath || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Physical document file not found on server' });
    }

    const safeFilename = sanitizeFilename(doc.original_filename);

    // Inline preview header
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(safeFilename)}"`);
    res.setHeader('Content-Length', doc.file_size);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const fileStream = fs.createReadStream(fullPath);
    fileStream.pipe(res);
  } catch (error) {
    console.error('[PreviewDocument Error]:', error);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: 'Failed to preview document' });
    }
  }
};

/**
 * 8. Delete document
 * DELETE /api/households/:householdId/documents/:documentId
 */
export const deleteDocument = async (req, res) => {
  try {
    const { documentId } = req.params;

    const [rows] = await pool.execute(
      'SELECT id, title, storage_path FROM documents WHERE id = ? AND household_id = ?',
      [documentId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document not found in this household' });
    }

    const doc = rows[0];

    // Delete physical file safely
    await deleteStoredFile(doc.storage_path);

    // Delete database record
    await pool.execute('DELETE FROM documents WHERE id = ? AND household_id = ?', [documentId, req.household.id]);

    // Trigger non-blocking Qdrant vector cleanup
    notifyAIServiceDocumentSync(
      'DELETE',
      `/api/v1/ai/documents/${encodeURIComponent(String(req.household.id))}/${encodeURIComponent(String(documentId))}`
    );

    return res.status(200).json({
      success: true,
      message: `Document '${doc.title}' deleted successfully`
    });
  } catch (error) {
    console.error('[DeleteDocument Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete document' });
  }
};
