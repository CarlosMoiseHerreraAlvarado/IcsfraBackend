const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

// ✅ Usa prisma con adapter
const { prisma } = require("./prisma/prisma");



app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// (opcional) compartir prisma a rutas
app.locals.prisma = prisma;

// Rutas
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/users");
const tareasRoutes = require("./routes/tareas");

app.use("/api/auth", authRoutes);
console.log("✅ authRoutes montadas en /api/auth");

app.use("/api/users", userRoutes);
app.use("/api/tareas", tareasRoutes);

// Salud
app.get("/", (_req, res) => res.send("API del sistema contable funcionando ✔️"));
app.get("/api/ping", (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () =>
  console.log(`✅ Servidor escuchando en http://localhost:${PORT}`)
);
