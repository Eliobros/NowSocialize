// ecosystem.config.js - PM2 da VPS (socket.mozhost.shop)
// Uso: pm2 start ecosystem.config.js && pm2 save
//
// Este processo é SÓ o servidor de sockets/relay. O site e as rotas
// /api/* vivem na Vercel, por isso o Next não é carregado aqui
// (SOCKET_ONLY=1 no server.js) — é isso que mantém a memória baixa.
// max_memory_restart é a rede de segurança: se voltar a crescer,
// o PM2 reinicia antes de chegar aos GB.
module.exports = {
  apps: [
    {
      name: "socializenow-socket",
      script: "server.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      node_args: "--max-old-space-size=1024",
      max_memory_restart: "1G",
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      out_file: "./logs/socket-out.log",
      error_file: "./logs/socket-error.log",
      env: {
        NODE_ENV: "production",
        SOCKET_ONLY: "1",
        // PORT continua a vir do .env (dotenv no server.js)
      },
    },
  ],
}
