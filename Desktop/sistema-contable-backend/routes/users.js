const express = require("express");
const multer = require("multer");
const xlsx = require("xlsx");
const bcrypt = require("bcryptjs");

const { prisma } = require("../prisma/prisma");
const { verifyToken, checkRole } = require("../middlewares/authMiddleware");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      file.originalname.toLowerCase().endsWith(".xlsx")
    )
      return cb(null, true);

    cb(new Error("Formato no permitido. Sube un .xlsx"));
  },
});

// GET plantilla
router.get("/template", (_req, res) => {
  const rows = [
    {
      nombre: "Alumno Demo",
      email: "alumno@colegio.edu",
      anio: "1°",
      seccion: "A",
      password: "123456",
    },
  ];
  const ws = xlsx.utils.json_to_sheet(rows);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, "Estudiantes");
  const buf = xlsx.write(wb, { type: "buffer", bookType: "xlsx" });

  res.setHeader(
    "Content-Disposition",
    "attachment; filename=plantilla_estudiantes.xlsx"
  );
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.send(buf);
});

// POST /api/users/upload (solo admin / docente)
router.post(
  "/upload",
  verifyToken,
  checkRole(["admin", "docente"]),
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "Archivo requerido" });

      const wb = xlsx.read(req.file.buffer, { type: "buffer" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = xlsx.utils.sheet_to_json(ws, { defval: "" });

      const required = ["nombre", "email", "anio", "seccion"];
      const faltante = rows.find((r) =>
        required.some((k) => !String(r[k] || "").trim())
      );
      if (faltante)
        return res
          .status(400)
          .json({ error: "Faltan columnas: nombre, email, anio, seccion" });

      const data = await Promise.all(
        rows.map(async (r) => ({
          nombre: String(r.nombre).trim(),
          email: String(r.email).trim().toLowerCase(),
          password: await bcrypt.hash(String(r.password || "123456"), 10),
          role: "estudiante",
          anio: String(r.anio).trim(),
          seccion: String(r.seccion).trim().toUpperCase(),
        }))
      );

      const result = await prisma.user.createMany({
        data,
        skipDuplicates: true,
      });

      res.json({
        message: "Carga realizada",
        insertados: result.count,
        total: rows.length,
      });
    } catch (e) {
      if (e.message?.includes("Formato no permitido"))
        return res.status(400).json({ error: e.message });

      console.error(e);
      res.status(500).json({ error: "Error al procesar el Excel" });
    }
  }
);

// GET /api/users/docentes  (solo admin)
router.get("/docentes", verifyToken, checkRole(["admin"]), async (_req, res) => {
  const docentes = await prisma.user.findMany({
    where: { role: "docente" },
    select: {
      id: true,
      nombre: true,
      email: true,
      anio: true,
      seccion: true,
      createdAt: true,
    },
  });
  res.json(docentes);
});

// GET /api/users/by-grupo?anio=2°&seccion=A
router.get(
  "/by-grupo",
  verifyToken,
  checkRole(["admin", "docente"]),
  async (req, res) => {
    const { anio, seccion } = req.query;
    if (!anio || !seccion)
      return res.status(400).json({ error: "anio y seccion requeridos" });

    const alumnos = await prisma.user.findMany({
      where: {
        role: "estudiante",
        anio: String(anio),
        seccion: String(seccion).toUpperCase(),
      },
      select: { id: true, nombre: true, email: true },
    });

    res.json(alumnos);
  }
);

// PATCH /api/users/docentes/:id/grupo  (solo admin)
router.patch(
  "/docentes/:id/grupo",
  verifyToken,
  checkRole(["admin"]),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { anio, seccion } = req.body || {};

      const user = await prisma.user.findUnique({ where: { id } });
      if (!user || user.role !== "docente") {
        return res.status(404).json({ error: "Docente no encontrado" });
      }

      const upd = await prisma.user.update({
        where: { id },
        data: {
          anio: String(anio || "").trim() || null,
          seccion: String(seccion || "").trim().toUpperCase() || null,
        },
      });

      res.json({
        message: "Grupo actualizado",
        docente: { id: upd.id, anio: upd.anio, seccion: upd.seccion },
      });
    } catch (e) {
      console.error(e);
      res.status(400).json({ error: "No se pudo actualizar el grupo" });
    }
  }
);

module.exports = router;
