const crypto = require('crypto');
const path = require('path');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const createClient = () => {
  if (!process.env.S3_BUCKET || !process.env.S3_REGION || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
    throw new Error('Object storage is not configured');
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

const sanitizeName = (name) => path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '-');

const buildKey = (tenantId, purpose, originalName) => {
  const random = crypto.randomBytes(12).toString('hex');
  return `tenants/${tenantId}/${purpose}/${Date.now()}-${random}-${sanitizeName(originalName)}`;
};

const createUploadUrl = async ({ tenantId, purpose, originalName, mimeType }) => {
  const client = createClient();
  const key = buildKey(tenantId, purpose, originalName);
  const command = new PutObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key,
    ContentType: mimeType,
    ServerSideEncryption: 'AES256'
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: Number(process.env.S3_UPLOAD_EXPIRY_SECONDS || 900) });
  return { key, uploadUrl };
};

const createDownloadUrl = async (key, expiresIn = 900) => {
  const client = createClient();
  const command = new GetObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key
  });
  return getSignedUrl(client, command, { expiresIn });
};

const deleteObject = async (key) => {
  const client = createClient();
  await client.send(new DeleteObjectCommand({
    Bucket: process.env.S3_BUCKET,
    Key: key
  }));
};

module.exports = { createUploadUrl, createDownloadUrl, deleteObject };
