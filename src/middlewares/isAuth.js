const jwt = require('jsonwebtoken');

const isAuthenticated = (req, res, next) => {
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
        if (req.tenantId && decoded.tenantId && String(req.tenantId) !== String(decoded.tenantId)) {
            return res.status(403).json({ message: 'Token does not belong to this school portal' });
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