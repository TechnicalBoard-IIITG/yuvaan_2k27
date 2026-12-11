import "dotenv/config";
import { request } from 'node:http';
import { socket } from './runtime.mjs';

const call = request({ socketPath: socket, path: '/publish?wait', method: 'POST' }, async res => {
  let message = '';
  for await (const chunk of res) message += chunk;
  console.log(message);
  if (res.statusCode !== 200) process.exitCode = 1;
});
call.on('error', error => { console.error(error.message); process.exitCode = 1; });
call.end();
