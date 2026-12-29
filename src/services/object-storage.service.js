const crypto = require('crypto');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const cloudinaryConfigured = () => (
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET)
);

const cloudinaryCredentialsPresent = () => (
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) ||
  Boolean(process.env.CLOUDINARY_API_KEY) ||
  Boolean(process.env.CLOUDINARY_API_SECRET)
);

const getProvider = () => {
  const configuredProvider = String(process.env.STORAGE_PROVIDER || '').trim().toLowerCase();
  if (configuredProvider && !['cloudinary', 's3'].includes(configuredProvider)) {
    throw new Error('STORAGE_PROVIDER must be either cloudinary or s3');
  }
  return configuredProvider || (cloudinaryCredentialsPresent() ? 'cloudinary' : 's3');
};

const configureCloudinary = () => {
  if (!cloudinaryConfigured()) {
    throw new Error('Cloudinary storage requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET');
  }
  return cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
};

const createS3Client = () => {
  if (!process.env.S3_BUCKET || !process.env.S3_REGION || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
    throw new Error('S3 object storage is not configured');
  }
  return new S3Client({
    region: process.env.S3_REGION,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
    },
    ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {})
  });
};

// Repeated or trailing dots (e.g. "Resume..docx") break storage lookups
const sanitizeName = (name) => path.basename(name)
  .replace(/[^a-zA-Z0-9._-]/g, '-')
  .replace(/\.{2,}/g, '.')
  .replace(/\.+$/, '');

const buildKey = (tenantId, purpose, originalName) => {
  const random = crypto.randomBytes(12).toString('hex');
  return `tenants/${tenantId}/${purpose}/${Date.now()}-${random}-${sanitizeName(originalName)}`;
};

const createCloudinaryUpload = ({ tenantId, purpose, originalName, mimeType }) => {
  const config = configureCloudinary();
  const folder = `tenants/${tenantId}/${purpose}`;
  const resourceType = mimeType.startsWith('image/') ? 'image' : 'raw';
  const safeName = sanitizeName(originalName);
  const parsedName = path.parse(safeName);
  const basename = parsedName.name || 'file';
  const rawExtensions = {
    'application/pdf': '.pdf',
    'text/plain': '.txt',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx'
  };
  const extension = resourceType === 'raw'
    ? parsedName.ext || rawExtensions[mimeType] || ''
    : '';
  const key = `${folder}/${Date.now()}-${crypto.randomBytes(12).toString('hex')}-${basename}${extension}`;
  const params = {
    public_id: key,
    timestamp: Math.floor(Date.now() / 1000),
    type: 'private'
  };
  const signature = cloudinary.utils.api_sign_request(params, config.api_secret);

  return {
    provider: 'cloudinary',
    key,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloud_name}/${resourceType}/upload`,
    uploadFields: { ...params, api_key: config.api_key, signature },
    expiresIn: 3600
  };
};

const createUploadUrl = async ({ tenantId, purpose, originalName, mimeType }) => {
  if (getProvider() === 'cloudinary') {
    return createCloudinaryUpload({ tenantId, purpose, originalName, mimeType });
  }

  const client = createS3Client();
  const key = buildKey(tenantId, purpose, originalName);
  const command = new PutObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key,
    ContentType: mimeType,
    ServerSideEncryption: 'AES256'
  });
  const expiresIn = Number(process.env.S3_UPLOAD_EXPIRY_SECONDS || 900);
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  return { provider: 's3', key, uploadUrl, expiresIn };
};

const confirmCloudinaryUpload = async (key, resourceType) => {
  configureCloudinary();
  // The options must be the second argument, or Cloudinary looks for a public image and finds nothing
  const resource = await cloudinary.api.resource(key, {
    resource_type: resourceType,
    type: 'private'
  });
  if (resource.public_id !== key || resource.resource_type !== resourceType) {
    throw new Error('Uploaded Cloudinary asset does not match the requested file');
  }
  return { resourceType: resource.resource_type, format: resource.format };
};

// Confirms an upload exists and reports its real size
const inspectObject = async ({ key, provider, mimeType }) => {
  if (provider === 'cloudinary') {
    configureCloudinary();
    const resourceType = mimeType.startsWith('image/') ? 'image' : 'raw';
    const resource = await cloudinary.api.resource(key, { resource_type: resourceType, type: 'private' });
    return { bytes: resource.bytes, resourceType, format: resource.format };
  }
  const result = await createS3Client().send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  return { bytes: result.ContentLength };
};

const createDownloadUrl = async ({ key, provider = 's3', resourceType, format }) => {
  if (provider === 'cloudinary') {
    const config = configureCloudinary();
    const expiresIn = 900;
    // A document's extension is already part of its ID, so it must not be given a second format
    const downloadUrl = cloudinary.utils.private_download_url(key, resourceType === 'raw' ? '' : format || 'jpg', {
      cloud_name: config.cloud_name,
      api_key: config.api_key,
      api_secret: config.api_secret,
      resource_type: resourceType,
      type: 'private',
      expires_at: Math.floor(Date.now() / 1000) + expiresIn
    });
    return { downloadUrl, expiresIn };
  }

  const client = createS3Client();
  const expiresIn = 900;
  const command = new GetObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key
  });
  return { downloadUrl: await getSignedUrl(client, command, { expiresIn }), expiresIn };
};

const deleteObject = async ({ key, provider = 's3', resourceType }) => {
  if (provider === 'cloudinary') {
    configureCloudinary();
    const result = await cloudinary.uploader.destroy(key, {
      resource_type: resourceType,
      type: 'private',
      invalidate: true
    });
    if (!['ok', 'not found'].includes(result.result)) {
      throw new Error(`Cloudinary did not delete the file: ${result.result}`);
    }
    return;
  }

  const client = createS3Client();
  await client.send(new DeleteObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key
  }));
};

module.exports = {
  createUploadUrl,
  confirmCloudinaryUpload,
  inspectObject,
  createDownloadUrl,
  deleteObject,
  getProvider
};
