import { io, type Socket } from "socket.io-client";

class SocketService {
  private socket: Socket | null = null

  connect(userId: string) {
    if (!this.socket) {
      this.socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "https://socket.mozhost.shop", {
        transports: ['websocket', 'polling'],
        auth: (cb) => cb({ token: localStorage.getItem('token') }),
        secure: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
      })

      this.socket.on("connect", () => {
        console.log("Connected to socket server")
        this.socket?.emit("join", userId)
      })
    }
    return this.socket
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
  }

  getSocket() {
    return this.socket
  }
}

export const socketService = new SocketService()
