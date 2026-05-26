import http from 'http';
import { WebSocketServer } from 'ws';

const server = http.createServer();
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  console.log('Connected');
  ws.send('hello');
  ws.on('message', (msg) => {
    console.log('Got:', msg.toString());
    ws.send('echo: ' + msg.toString());
  });
});

server.listen(3002, () => console.log('Test server on 3002'));