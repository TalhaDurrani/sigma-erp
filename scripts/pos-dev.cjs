/* eslint-disable @typescript-eslint/no-require-imports */
const http = require('node:http');
process.env.POS_DIST_DIR = '.next-pos';
const next = require('next');
const port = Number(process.env.POS_PORT || 3217);
const app = next({ dev: true, hostname: '0.0.0.0', port });
app.prepare().then(() => http.createServer(app.getRequestHandler()).listen(port, '0.0.0.0', () => console.log(`POS server ready on ${port}`))).catch(error => { console.error(error); process.exitCode = 1; });
