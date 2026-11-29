const net = require('node:net');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, paginateListObjectsV2 } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const LIMIT = 10 * 1024 * 1024;
const categories = ['EVIDENCE', 'COURT_FILING', 'AGREEMENT', 'CORRESPONDENCE', 'OTHER'];
const signatures = {
  'application/pdf': [Buffer.from('%PDF-')],
  'image/png': [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])],
  'image/jpeg': [Buffer.from([255, 216, 255])],
};
const extensions = { 'application/pdf': /\.pdf$/i, 'image/png': /\.png$/i, 'image/jpeg': /\.jpe?g$/i };

function validateFile(file) {
  return !!file?.buffer?.length && file.buffer.length <= LIMIT && extensions[file.mimetype]?.test(file.originalname) &&
    signatures[file.mimetype].every((signature) => file.buffer.subarray(0, signature.length).equals(signature));
}

function configure() {
  const { S3_BUCKET, S3_REGION, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_SSE } = process.env;
  if (!S3_BUCKET || !S3_REGION || (!!S3_ACCESS_KEY_ID !== !!S3_SECRET_ACCESS_KEY)) {
    throw Object.assign(new Error('Private document storage is unavailable.'), { status: 503 });
  }
  const client = new S3Client({
    region: S3_REGION, endpoint: S3_ENDPOINT || undefined, forcePathStyle: !!S3_ENDPOINT,
    credentials: S3_ACCESS_KEY_ID ? { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY } : undefined,
  });
  return { client, Bucket: S3_BUCKET, encryption: S3_SSE || undefined };
}

async function put(key, body, type) {
  const { client, Bucket, encryption } = configure();
  await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: type, ServerSideEncryption: encryption }));
}

async function get(key) {
  const { client, Bucket } = configure();
  const { Body } = await client.send(new GetObjectCommand({ Bucket, Key: key }));
  return Buffer.from(await Body.transformToByteArray());
}

async function remove(key) {
  const { client, Bucket } = configure();
  await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
}

async function signed(document, preview) {
  const { client, Bucket } = configure();
  const filename = encodeURIComponent(document.fileName).replace(/['()*]/g, (char) => '%' + char.charCodeAt(0).toString(16));
  const command = new GetObjectCommand({
    Bucket, Key: document.objectKey, ResponseContentType: document.fileType,
    ResponseCacheControl: 'private, no-store',
    ResponseContentDisposition: `${preview ? 'inline' : 'attachment'}; filename*=UTF-8''${filename}`,
  });
  return getSignedUrl(client, command, { expiresIn: 60 });
}

function scan(buffer) {
  if (!process.env.CLAMAV_HOST) return Promise.resolve('QUARANTINED');
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: process.env.CLAMAV_HOST, port: Number(process.env.CLAMAV_PORT || 3310) });
    let answer = '';
    function finish(state) { socket.destroy(); resolve(state); }
    socket.setTimeout(15000, () => finish('QUARANTINED'));
    socket.on('error', () => finish('QUARANTINED'));
    socket.on('end', () => finish('QUARANTINED'));
    socket.on('data', (chunk) => {
      answer += chunk.toString();
      if (answer.includes('\0') || answer.includes('\n')) {
        finish(/: OK\b/.test(answer) ? 'AVAILABLE' : / FOUND\b/.test(answer) ? 'REJECTED' : 'QUARANTINED');
      }
    });
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      for (let offset = 0; offset < buffer.length; offset += 65536) {
        const part = buffer.subarray(offset, offset + 65536);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(part.length);
        socket.write(length);
        socket.write(part);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}

async function* objects() {
  const { client, Bucket } = configure();
  for await (const page of paginateListObjectsV2({ client }, { Bucket, Prefix: 'documents/' })) {
    yield* page.Contents || [];
  }
}

module.exports = { objects, LIMIT, categories, validateFile, put, get, remove, signed, scan };
