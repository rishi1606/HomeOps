import crypto from 'crypto';

/**
 * Middleware that authenticates internal service-to-service calls from Python AI.
 * 
 * HomeOps Scenario:
 * - When the Python Appliance Specialist requests appliance records for Nayana Niwas 304,
 *   this middleware validates that the caller holds the private AI_SERVICE_SECRET.
 * - Rejects any unauthorized internal calls with 401 Unauthorized.
 */
export const authenticateInternalService = (req, res, next) => {
    const providedKey = req.headers['x-service-key'];
    const expectedKey = process.env.AI_SERVICE_SECRET || 'homeops_ai_secret_super_secure_key_2026_service';

    if (!providedKey) {
        return res.status(401).json({
            success: false,
            message: 'Unauthorized: Missing required internal service authentication key.'
        });
    }

    // Constant-time buffer comparison to prevent timing attacks
    const providedBuf = Buffer.from(providedKey);
    const expectedBuf = Buffer.from(expectedKey);

    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        return res.status(401).json({
            success: false,
            message: 'Unauthorized: Invalid internal service key.'
        });
    }

    next();
};