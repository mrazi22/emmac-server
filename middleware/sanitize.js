const { isAdmin } = require('./auth');

// Keys that must never leave the server, and keys only admins may see.
const NEVER = new Set(['password']);
const ADMIN_ONLY = new Set(['configurations']);

function scrub(value, admin) {
    if (Array.isArray(value)) return value.map((v) => scrub(v, admin));
    if (value && typeof value === 'object' && !(value instanceof Date)) {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            if (NEVER.has(k)) continue;
            if (!admin && ADMIN_ONLY.has(k)) continue;
            out[k] = scrub(v, admin);
        }
        return out;
    }
    return value;
}

/**
 * Wraps res.json to:
 *  - strip password hashes everywhere,
 *  - hide payment gateway credentials (`configurations`) from non-admins,
 *  - replace 5xx error details with a generic message (details are logged instead).
 */
function sanitizeResponses(req, res, next) {
    const original = res.json.bind(res);
    res.json = (body) => {
        try {
            if (res.statusCode >= 500 && body && typeof body === 'object') {
                console.error(`[${req.method} ${req.originalUrl}]`, body.message || body.error || body);
                return original({ status: false, message: 'Internal Server Error' });
            }
            return original(scrub(body, isAdmin(req.user)));
        } catch {
            return original(body);
        }
    };
    next();
}

module.exports = { sanitizeResponses };
