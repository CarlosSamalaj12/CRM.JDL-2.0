const path = require("path");
const fs = require("fs");
const http = require("http");
const express = require("express");
const compression = require("compression");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
require("dotenv").config();

// Serialización segura de BigInt para respuestas Express JSON y Socket.io
BigInt.prototype.toJSON = function () {
  const num = Number(this);
  return Number.isSafeInteger(num) ? num : this.toString();
};

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error(
    "[server] JWT_SECRET no está definido en las variables de entorno. Agrega JWT_SECRET a tu archivo .env"
  );
}

const APP_PORT = Number(process.env.APP_PORT || 3000);
const DB_HOST = process.env.DB_HOST || "127.0.0.1";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_NAME = process.env.DB_NAME || "crm_jdl";

const EXTRA_CORS_ORIGINS = new Set(
  String(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)
);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/+$/, "");
  if (EXTRA_CORS_ORIGINS.has(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();

    if (host === "localhost" || host === "127.0.0.1") return true;
    if (host === "jardinesdellago.com" || host.endsWith(".jardinesdellago.com")) return true;

    // Permitir acceso desde red local LAN (dev/tablets internas)
    if (
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const app = express();
app.set("trust proxy", 1);

// Cabeceras HTTP de seguridad compatibles con Firebase Auth popup, CDNs y visor de impresión
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    strictTransportSecurity: process.env.NODE_ENV === "production" ? undefined : false,
  })
);

// CORS y control de caché para /api/*
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowed = isAllowedOrigin(origin);

  if (origin && allowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,PATCH,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Cache-Control, Pragma");

  if (req.path.startsWith("/api/")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(allowed ? 204 : 403);
  }
  return next();
});

app.use(compression({ threshold: 512 }));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

// Timeout global de 25s (complementa timeout de 15s en frontend)
app.use((_req, res, next) => {
  res.setTimeout(25000, () => {
    if (!res.headersSent) {
      res.status(503).json({ error: "La solicitud tardó demasiado tiempo. Intente de nuevo." });
    }
  });
  next();
});

async function start() {
  try {
    // 1. Migraciones automáticas desacopladas (desactivables con SKIP_AUTO_MIGRATIONS=1)
    const { runMigrations } = await import("./backend/src/db/migrations/index.js");
    await runMigrations();

    // 2. Recursos estáticos de backend (uploads de informes y plantillas)
    const uploadsDir = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    app.use("/uploads", express.static(uploadsDir));
    app.use("/templates", express.static(path.join(__dirname, "public/templates")));

    // 3. Servidor HTTP + Socket.io autenticado por JWT
    const server = http.createServer(app);
    const io = new Server(server, {
      cors: {
        origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        credentials: true,
      },
    });

    app.set("io", io);
    app.use((req, _res, next) => {
      req.io = io;
      next();
    });

    const { readAppVersion, startVersionWatcher } = await import(
      "./backend/src/services/systemService.js"
    );

    io.use((socket, next) => {
      try {
        const token =
          socket.handshake?.auth?.token ||
          socket.handshake?.headers?.authorization?.replace(/^Bearer\s+/i, "");
        if (token) {
          try {
            socket.user = jwt.verify(token, JWT_SECRET);
          } catch {
            socket.user = null;
          }
        }
      } catch {
        // noop
      }
      next();
    });

    io.on("connection", (socket) => {
      try {
        if (socket.user?.id) {
          socket.join(`usuario:${socket.user.id}`);
        }
        const verInfo = readAppVersion();
        if (
          socket.user &&
          verInfo &&
          verInfo.version &&
          verInfo.version !== "0.0.0-dev" &&
          verInfo.forceLogout !== false
        ) {
          if (!socket.user.appVersion || socket.user.appVersion !== verInfo.version) {
            socket.emit("system:force-logout", {
              version: verInfo.version,
              forceLogout: true,
              message: verInfo.message || "Se ha desplegado una nueva versión del sistema.",
            });
          }
        }
      } catch {
        // noop
      }
      socket.on("join", (room) => {
        if (typeof room === "string" && room.trim()) socket.join(room);
      });
      socket.on("leave", (room) => {
        if (typeof room === "string" && room.trim()) socket.leave(room);
      });
    });

    startVersionWatcher(io);

    // 4. Montaje modular de dominios ESM (pool único mysql2/promise en backend/src/config/db.js)
    const { default: apiRouter } = await import("./backend/src/app_routes.js");
    const { googleAuthRouter } = await import("./backend/src/routes/googleCalendarRoutes.js");
    const { default: infraRouter } = await import("./backend/src/routes/infraRoutes.js");
    const { notFound, errorHandler } = await import("./backend/src/middlewares/errorHandler.js");
    const { startDailyLeadsSyncCron } = await import("./backend/src/services/cronService.js");

    app.use("/api", apiRouter);
    app.use("/auth", googleAuthRouter);
    app.use("/", infraRouter);

    app.use("/api", notFound);
    app.use("/api", errorHandler);

    // Fallback wildcard API-only
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ message: "Ruta API no encontrada." });
      }
      return res.status(200).json({
        service: "EMS API Backend (server.cjs)",
        status: "online",
        message:
          "El servidor Node está funcionando únicamente como API. Para ver la interfaz, entra al puerto 5173 (Vite).",
      });
    });

    server.listen(APP_PORT, () => {
      console.log(`EMS y Socket.io listo en http://localhost:${APP_PORT}`);
      console.log(`MariaDB -> ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`);
      console.log("Persistencia activa sobre pool unificado mysql2/promise.");
      startDailyLeadsSyncCron();
    });
  } catch (error) {
    console.error("Error al iniciar el servidor:", error.message);
    process.exit(1);
  }
}

start();
