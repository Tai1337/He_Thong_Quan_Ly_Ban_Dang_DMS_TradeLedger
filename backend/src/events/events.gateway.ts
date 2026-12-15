import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable } from '@nestjs/common';

@Injectable()
@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private activeSockets: Map<string, string> = new Map();
  private userSocketMap: Map<string, string> = new Map();

  handleConnection(_client: Socket) {
    // client connected
  }

  handleDisconnect(client: Socket) {
    for (const [username, socketId] of this.activeSockets.entries()) {
      if (socketId === client.id) {
        this.activeSockets.delete(username);
        break;
      }
    }
    for (const [userId, socketId] of this.userSocketMap.entries()) {
      if (socketId === client.id) {
        this.userSocketMap.delete(userId);
        break;
      }
    }
  }

  @SubscribeMessage('register')
  handleRegister(client: Socket, payload: string | { username?: string; userId?: string | number }) {
    if (typeof payload === 'string') {
      if (payload) {
        const key = payload.trim().toLowerCase();
        this.activeSockets.set(key, client.id);
      }
      return;
    }

    if (payload?.username) {
      const key = payload.username.trim().toLowerCase();
      this.activeSockets.set(key, client.id);
    }
    if (payload?.userId !== undefined && payload?.userId !== null) {
      this.userSocketMap.set(String(payload.userId), client.id);
    }
  }

  forceLogout(
    identity: string,
    reason: string = 'Tài khoản của bạn vừa đăng nhập trên một thiết bị khác!',
    extra?: { userId?: string | number; email?: string },
  ) {
    if (!this.server) return;

    const socketIdsToDisconnect = new Set<string>();
    const keysToDelete: string[] = [];

    for (const candidate of [identity, extra?.email]) {
      if (!candidate) continue;
      const key = candidate.trim().toLowerCase();
      const sid = this.activeSockets.get(key);
      if (sid) {
        socketIdsToDisconnect.add(sid);
      }
      keysToDelete.push(key);
    }

    if (extra?.userId !== undefined && extra?.userId !== null) {
      const uid = String(extra.userId);
      const sid = this.userSocketMap.get(uid);
      if (sid) {
        socketIdsToDisconnect.add(sid);
      }
      this.userSocketMap.delete(uid);
    }

    for (const key of keysToDelete) {
      this.activeSockets.delete(key);
    }

    for (const existingSocketId of socketIdsToDisconnect) {
      // Gửi sự kiện forceLogout tới đúng client của phiên cũ
      this.server.to(existingSocketId).emit('forceLogout', { reason, username: identity });
      this.server.to(existingSocketId).emit('FORCE_LOGOUT', { reason, username: identity });

      // Ngắt kết nối socket của client cũ sau khi đã flush gói FORCE_LOGOUT
      const clientSocket = this.server.sockets.sockets.get(existingSocketId);
      if (clientSocket) {
        const timer = setTimeout(() => {
          if (clientSocket.connected) {
            clientSocket.disconnect(true);
          }
        }, 150);
        timer.unref?.();
      }
    }
  }

  emitToUser(userId: string | number, event: string, data: any) {
    const socketId = this.userSocketMap.get(String(userId));
    if (socketId && this.server) {
      this.server.to(socketId).emit(event, data);
    }
  }

  @SubscribeMessage('payment:subscribe')
  handlePaymentSubscribe(client: Socket, payload: string | { orderCode?: string }) {
    const orderCode = typeof payload === 'string' ? payload : payload?.orderCode;
    if (orderCode && orderCode.trim()) {
      client.join(`payment:${orderCode.trim()}`);
    }
  }

  emitOrderPaymentConfirmed(orderCode: string, data: any) {
    if (this.server && orderCode) {
      this.server.to(`payment:${orderCode}`).emit('payment:confirmed', data);
      this.server.emit('order:payment_confirmed', data);
    }
  }

  emitToAll(event: string, data: any) {
    if (this.server) {
      this.server.emit(event, data);
    }
  }
}
