const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ✅ Prisma 7: usa el cliente central con adapter
const { prisma } = require("../prisma/prisma");

const { verifyToken, checkRole } = require("../middlewares/authMiddleware");

const router = express.Router();

/* =========================
   POST /api/auth/login
   ========================= */
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "Email y contraseña son requeridos" });
    }

    const user = await prisma.user.findUnique({
      where: { email: String(email).toLowerCase().trim() },
    });

    if (!user) return res.status(400).json({ error: "Usuario no encontrado" });

    const ok = await bcrypt.compare(String(password), user.password);
    if (!ok) return res.status(400).json({ error: "Credenciales inválidas" });

    const token = jwt.sign(
      { userId: user.id, role: user.role, email: user.email },
      process.env.JWT_SECRET || "dev_secret",
      { expiresIn: "12h" }
    );

    res.json({ token, role: user.role, nombre: user.nombre });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Error en login" });
  }
});

/* ============================================================
   POST /api/auth/users (crear usuario)  — SOLO ADMIN
   ============================================================ */
router.post("/users", verifyToken, checkRole(["admin"]), async (req, res) => {
  try {
    let { nombre, email, password, role, anio, seccion } = req.body || {};

    if (!nombre || !email || !password || !role) {
      return res
        .status(400)
        .json({ error: "Campos requeridos: nombre, email, password, role" });
    }

    // Normalización
    nombre = String(nombre).trim();
    email = String(email).toLowerCase().trim();
    role = String(role).toLowerCase().trim(); // 'admin' | 'docente' | 'estudiante'

    const ROLES_VALIDOS = ["admin", "docente", "estudiante"];
    if (!ROLES_VALIDOS.includes(role)) {
      return res
        .status(400)
        .json({ error: "Rol inválido. Use admin | docente | estudiante" });
    }

    const hashed = await bcrypt.hash(String(password), 10);

    // anio/seccion aplican para docente y estudiante
    const data = {
      nombre,
      email,
      password: hashed,
      role,
      anio:
        role === "estudiante" || role === "docente"
          ? anio
            ? String(anio).trim()
            : null
          : null,
      seccion:
        role === "estudiante" || role === "docente"
          ? seccion
            ? String(seccion).trim().toUpperCase()
            : null
          : null,
    };

    const user = await prisma.user.create({ data });

    res.json({
      id: user.id,
      nombre: user.nombre,
      email: user.email,
      role: user.role,
      anio: user.anio,
      seccion: user.seccion,
    });
  } catch (e) {
    if (e.code === "P2002") {
      return res.status(409).json({ error: "El email ya existe" });
    }
    console.error(e);
    res.status(400).json({ error: "Error al crear usuario" });
  }
});

/* =========================
   GET /api/auth/me
   ========================= */
router.get("/me", verifyToken, async (req, res) => {
  try {
    const u = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        nombre: true,
        email: true,
        role: true,
        anio: true,
        seccion: true,
      },
    });
    res.json(u);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "No se pudo obtener el perfil" });
  }
});

/* ===========================================
   PATCH /api/auth/change-password
   =========================================== */
router.patch("/change-password", verifyToken, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: "oldPassword y newPassword son requeridos" });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
    });
    if (!user) return res.status(404).json({ error: "Usuario no encontrado" });

    const ok = await bcrypt.compare(String(oldPassword), user.password);
    if (!ok) return res.status(400).json({ error: "Contraseña actual incorrecta" });

    const hashed = await bcrypt.hash(String(newPassword), 10);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashed } });

    res.json({ message: "Contraseña actualizada" });
  } catch (e) {
    console.error(e);
    res.status(400).json({ error: "Error al actualizar contraseña" });
  }
});

module.exports = router;
