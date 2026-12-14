const jwt = require('jsonwebtoken');
const User = require('../services/user/model/user_model');

function secret() {
    const s = process.env.JWT_SECRET;
    if (!s || s.length < 32) {
        throw new Error('JWT_SECRET must be set (32+ chars). See .env.example');
    }
    return s;
}

function signToken(user) {
    return jwt.sign({ sub: user.id }, secret(), {
        expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    });
}

function verifyToken(token) {
    return jwt.verify(token, secret());
}

const isAdmin = (user) => String(user?.role || '').toLowerCase() === 'admin';

const hasPermission = (user, perm) => {
    if (isAdmin(user)) return true;
    return user?.permissions?.[perm] === true;
};

/** Requires a valid Bearer token and an active user; sets req.user (without password). */
async function authenticate(req, res, next) {
    try {
        const header = req.headers.authorization || '';
        const [scheme, token] = header.split(' ');
        if (scheme !== 'Bearer' || !token) {
            return res.status(401).json({ status: false, message: 'Authentication required' });
        }

        let payload;
        try {
            payload = verifyToken(token);
        } catch {
            return res.status(401).json({ status: false, message: 'Invalid or expired token' });
        }

        // Re-read the user so deactivation and role/permission changes apply immediately.
        const user = await User.findById(payload.sub);
        if (!user || user.active === false) {
            return res.status(401).json({ status: false, message: 'Account not available' });
        }

        const { password, ...safe } = user;
        req.user = safe;
        next();
    } catch (err) {
        console.error('authenticate error:', err);
        res.status(500).json({ status: false, message: 'Internal Server Error' });
    }
}

const requireAdmin = (req, res, next) => {
    if (!isAdmin(req.user)) {
        return res.status(403).json({ status: false, message: 'Admin access required' });
    }
    next();
};

const requirePermission = (...perms) => (req, res, next) => {
    if (perms.some((p) => hasPermission(req.user, p))) return next();
    return res.status(403).json({ status: false, message: 'You do not have permission to do this' });
};

module.exports = {
    signToken,
    verifyToken,
    authenticate,
    requireAdmin,
    requirePermission,
    isAdmin,
    hasPermission,
};
