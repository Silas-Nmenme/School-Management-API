const Tenant = require('../models/tenant.schema');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { modelFor } = require('../services/account-model');

// True when the password changed, or "sign out everywhere" was used, after this token was issued
const canBeRevoked = ({ id, iat }) => mongoose.connection.readyState === 1 && mongoose.isValidObjectId(id) && Boolean(iat);
const signedOut = async ({ id, role, iat }) => {
    const account = await modelFor(role).findById(id).select('tokensValidAfter').lean();
    return Boolean(account?.tokensValidAfter && iat * 1000 < account.tokensValidAfter.getTime());
};

const isAuthenticated = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ message: 'Authorization header is missing' });
        }

        const token = authHeader.slice(7).trim();
        if (!token) {
            return res.status(401).json({ message: 'Token is missing' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (!decoded) {
            return res.status(401).json({ message: 'Invalid token' });
        }
        // Only waits on the database when there is an account to look up
        if (canBeRevoked(decoded) && await signedOut(decoded)) {
            return res.status(401).json({ message: 'Your session has ended. Please sign in again.' });
        }
        const isPlatformAdmin = decoded.role === 'superadmin' && !decoded.tenantId;
        // A school token without a matching tenant must never reach that school's data
        if (req.tenantId && !isPlatformAdmin && String(req.tenantId) !== String(decoded.tenantId)) {
            return res.status(403).json({ message: 'Token does not belong to this school portal' });
        }
        // No portal header: scope the request to the token's school instead of all schools
        if (!req.tenantId && decoded.tenantId) {
            const tenant = await Tenant.findById(decoded.tenantId);
            if (!tenant || tenant.status !== 'active') {
                return res.status(403).json({ message: 'School portal is not active' });
            }
            req.tenant = tenant;
            req.tenantId = tenant._id;
        }

        const authenticatedPath = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/+$/, '');
        if (
            decoded.role === 'student' &&
            decoded.mustChangePassword === true &&
            authenticatedPath !== '/api/students/change-password'
        ) {
            return res.status(403).json({
                message: 'Change your temporary password before using the student portal',
                code: 'PASSWORD_CHANGE_REQUIRED'
            });
        }

        req.student = decoded;
        req.auth = decoded;
        next();
    } catch (error) {
        console.error('Authentication error:', error);
        return res.status(401).json({ message: 'Unauthorized' });
    }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
    const role = req.auth?.role;
    if (!role) {
        return res.status(403).json({ message: 'Forbidden' });
    }
    if (!allowedRoles.includes(role)) {
        return res.status(403).json({ message: 'Insufficient permissions' });
    }
    next();
};

module.exports = { isAuthenticated, requireRole };