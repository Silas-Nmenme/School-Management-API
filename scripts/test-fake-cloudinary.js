// A stand-in for the Cloudinary HTTP API, used only by tests. It files assets by resource type, delivery type and public ID, as Cloudinary does.
const http = require('node:http');

module.exports = async () => {
  const assets = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    const missing = (id) => send(404, { error: { message: `Resource not found - ${id}` } });
    const parts = url.pathname.split('/').filter(Boolean).slice(2).map(decodeURIComponent); // drop v1_1/<cloud>

    if (req.method === 'POST' && parts[1] === 'upload') {
      const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const id = form.get('public_id'), resourceType = parts[0], type = form.get('type') || 'upload';
      const format = resourceType === 'image' ? form.get('file').name.split('.').pop() : undefined;
      assets.set(`${resourceType}/${type}/${id}`, { public_id: id, resource_type: resourceType, type, format, bytes: form.get('file').size });
      return send(200, assets.get(`${resourceType}/${type}/${id}`));
    }
    if (parts[0] === 'resources') {
      const [, resourceType, type, ...rest] = parts;
      const found = assets.get(`${resourceType}/${type}/${rest.join('/')}`);
      return found ? send(200, found) : missing(rest.join('/'));
    }
    if (parts[1] === 'download') {
      const q = url.searchParams, id = q.get('public_id');
      const found = assets.get(`${parts[0]}/${q.get('type')}/${id}`);
      // A raw file's extension is part of its ID, so naming a different format finds nothing
      return found && (q.get('format') || undefined) === found.format ? send(200, { ok: true }) : missing(id);
    }
    if (parts[1] === 'destroy') {
      const form = new URLSearchParams(Buffer.concat(chunks).toString());
      return send(200, { result: assets.delete(`${parts[0]}/${form.get('type')}/${form.get('public_id')}`) ? 'ok' : 'not found' });
    }
    send(404, { error: { message: 'Unknown route' } });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, server, assets };
};
