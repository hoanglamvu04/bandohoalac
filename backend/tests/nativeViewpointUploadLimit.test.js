import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { uploadPrivateViewpointImage } from '../src/middleware/upload.js';

test('private viewpoint input accepts 20 MiB exactly and rejects larger or invalid image bytes', async () => {
  // Isolate the multipart boundary from auth, database and cwebp. The synthetic
  // PNG header passes image sniffing; real decoding is exercised by nativeViewpoints.test.js.
  const app = express();
  app.post('/image', uploadPrivateViewpointImage, (req, res) => res.json({size:req.file.size}));
  app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({error:err.message}));
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/image';
  const MiB = 1024 * 1024;
  async function send(size, valid = true) {
    const bytes = Buffer.alloc(size);
    if (valid) {
      Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(bytes);
      bytes.writeUInt32BE(2,16);
      bytes.writeUInt32BE(2,20);
    }
    const form = new FormData();
    form.append('version','1');
    form.append('image',new Blob([bytes],{type:'image/png'}),'limit.png');
    const result = await fetch(endpoint,{method:'POST',body:form});
    return {status:result.status,body:await result.json()};
  }
  try {
    assert.deepEqual(await send(5*MiB+1),{status:200,body:{size:5*MiB+1}});
    assert.deepEqual(await send(20*MiB),{status:200,body:{size:20*MiB}});
    const rejected=await send(20*MiB+1);
    assert.equal(rejected.status,400);
    assert.match(rejected.body.error,/20 MB/);
    assert.equal((await send(1024,false)).status,400);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
