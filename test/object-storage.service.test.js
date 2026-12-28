const test = require('node:test');
const assert = require('node:assert/strict');
const cloudinary = require('cloudinary').v2;
const storage = require('../src/services/object-storage.service');

const withCloudinaryConfig = async (run) => {
  const keys = ['STORAGE_PROVIDER', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.STORAGE_PROVIDER = 'cloudinary';
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-api-key';
  process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
  try {
    await run();
  } finally {
    keys.forEach((key) => {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    });
  }
};

test('Cloudinary upload credentials are signed without returning the API secret', async () => {
  await withCloudinaryConfig(async () => {
    const upload = await storage.createUploadUrl({
      tenantId: 'tenant-1',
      purpose: 'course-material',
      originalName: 'Lecture notes.pdf',
      mimeType: 'application/pdf'
    });
    const { signature, api_key: apiKey, ...signedParams } = upload.uploadFields;

    assert.equal(upload.provider, 'cloudinary');
    assert.match(upload.uploadUrl, /\/test-cloud\/auto\/upload$/);
    assert.match(upload.key, /^tenants\/tenant-1\/course-material\//);
    assert.equal(upload.uploadFields.public_id, upload.key);
    assert.equal(apiKey, 'test-api-key');
    assert.equal(signature, cloudinary.utils.api_sign_request(signedParams, 'test-api-secret'));
    assert.equal(JSON.stringify(upload).includes('test-api-secret'), false);
    assert.equal(upload.uploadFields.type, 'private');
    assert.equal(upload.expiresIn, 3600);
  });
});

test('Cloudinary download links are private and expire', async () => {
  await withCloudinaryConfig(async () => {
    const download = await storage.createDownloadUrl({
      key: 'tenants/tenant-1/course-material/file',
      provider: 'cloudinary',
      resourceType: 'raw',
      format: 'pdf'
    });
    const url = new URL(download.downloadUrl);

    assert.equal(download.expiresIn, 900);
    assert.equal(url.searchParams.get('type'), 'private');
    assert.match(url.pathname, /\/raw\/download$/);
    assert.ok(Number(url.searchParams.get('expires_at')) > Math.floor(Date.now() / 1000));
    assert.ok(url.searchParams.get('signature'));
  });
});

test('Cloudinary confirmation requests the private resource using its resource type', async () => {
  await withCloudinaryConfig(async () => {
    const originalResource = cloudinary.api.resource;
    let requested;
    cloudinary.api.resource = async (...args) => {
      requested = args;
      return { public_id: args[0], resource_type: args[2].resource_type, format: 'pdf' };
    };
    try {
      const result = await storage.confirmCloudinaryUpload('tenants/tenant-1/course-material/file', 'raw');
      assert.equal(requested[0], 'tenants/tenant-1/course-material/file');
      assert.equal(requested[1], undefined);
      assert.deepEqual(requested[2], { resource_type: 'raw', type: 'private' });
      assert.deepEqual(result, { resourceType: 'raw', format: 'pdf' });
    } finally {
      cloudinary.api.resource = originalResource;
    }
  });
});
