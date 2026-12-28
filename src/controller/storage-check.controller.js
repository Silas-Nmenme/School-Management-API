// Tells an administrator why uploads fail, without revealing any secret
const cloudinary = require('cloudinary').v2;
const { getProvider } = require('../services/object-storage.service');

module.exports = async (req, res) => {
  try {
    const provider = getProvider();
    const needed = provider === 'cloudinary'
      ? ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
      : ['S3_BUCKET', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'];
    const missing = needed.filter((name) => !process.env[name]);
    if (missing.length) return res.json({ success: false, provider, message: `Missing on the server: ${missing.join(', ')}` });
    if (provider === 'cloudinary') {
      cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
      await cloudinary.api.ping();
    }
    res.json({ success: true, provider, message: provider === 'cloudinary' ? 'Storage credentials work' : 'Storage settings are present' });
  } catch (error) {
    res.json({ success: false, message: `Storage check failed: ${error.error?.message || error.message}` });
  }
};
