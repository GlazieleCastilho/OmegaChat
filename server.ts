import express from 'express';
import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server } from 'socket.io';

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

const port = parseInt(process.env.PORT || '3000', 10);

app.prepare().then(() => {
  const expressApp = express();
  const server = createServer(expressApp);
  
  const io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  let waitingUser: string | null = null;
  const connectedUsers = new Map<string, string>(); // socketId -> pairedSocketId

  io.on('connection', (socket) => {
    io.emit('online_count', io.engine.clientsCount * 1234); // Slightly inflated for demo feel, or just actual

    socket.on('start_search', () => {
      if (waitingUser && waitingUser !== socket.id && io.sockets.sockets.has(waitingUser)) {
        const partnerId = waitingUser;
        waitingUser = null;

        connectedUsers.set(socket.id, partnerId);
        connectedUsers.set(partnerId, socket.id);

        socket.emit('match_found');
        io.to(partnerId).emit('match_found');
      } else {
        waitingUser = socket.id;
      }
    });

    socket.on('stop_search', () => {
      if (waitingUser === socket.id) {
        waitingUser = null;
      }
    });

    socket.on('send_message', (text) => {
      const partnerId = connectedUsers.get(socket.id);
      if (partnerId) {
        io.to(partnerId).emit('receive_message', text);
      }
    });
    
    socket.on('typing', (isTyping) => {
       const partnerId = connectedUsers.get(socket.id);
       if (partnerId) {
         io.to(partnerId).emit('typing', isTyping);
       }
    });

    socket.on('disconnect_chat', () => {
      const partnerId = connectedUsers.get(socket.id);
      if (partnerId) {
        connectedUsers.delete(socket.id);
        connectedUsers.delete(partnerId);
        io.to(partnerId).emit('partner_disconnected');
      }
      if (waitingUser === socket.id) {
        waitingUser = null;
      }
    });

    socket.on('disconnect', () => {
      io.emit('online_count', io.engine.clientsCount * 1234);

      if (waitingUser === socket.id) {
        waitingUser = null;
      }
      const partnerId = connectedUsers.get(socket.id);
      if (partnerId) {
        connectedUsers.delete(socket.id);
        connectedUsers.delete(partnerId);
        io.to(partnerId).emit('partner_disconnected');
      }
    });
  });

  expressApp.all(/.*/, (req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
