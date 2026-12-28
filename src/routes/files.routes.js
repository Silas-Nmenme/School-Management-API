const express = require('express');
const { isAuthenticated, requireRole } = require('../middlewares/isAuth');
const { requireActiveSubscription } = require('../middlewares/subscription');
const { presignUpload, confirmUpload, getDownloadUrl, deleteAsset } = require('../controller/files.controller');

const router = express.Router();
router.post(
  '/presign',
  isAuthenticated,
  requireRole('admin', 'superadmin', 'staff', 'teacher', 'lecturer', 'student'),
  requireActiveSubscription,
  presignUpload
);
router.get('/storage-check', isAuthenticated, requireRole('admin', 'superadmin'), require('../controller/storage-check.controller'));
router.patch('/:assetId/confirm', isAuthenticated, requireActiveSubscription, confirmUpload);
router.get('/:assetId/download', isAuthenticated, requireActiveSubscription, getDownloadUrl);
router.delete('/:assetId', isAuthenticated, requireActiveSubscription, deleteAsset);

module.exports = router;
