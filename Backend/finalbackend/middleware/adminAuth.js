function adminAuth(req, res, next) {
    const token = req.headers['x-admin-token'];
    if (token === 'mysecrettoken') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied: Admin only' });
    }
}

module.exports = adminAuth;
