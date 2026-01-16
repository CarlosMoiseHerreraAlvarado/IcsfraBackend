const express = require("express");
const { prisma } = require("../prisma/prisma");
const { verifyToken, checkRole } = require("../middlewares/authMiddleware");

const router = express.Router();

// Crear tarea
router.post(
  "/",
  verifyToken,
  checkRole(["admin", "docente"]),
  async (req, res) => {
    try {
      const { titulo, descripcion, tipo, fechaEntrega } = req.body;

      const tarea = await prisma.tarea.create({
        data: {
          titulo,
          descripcion,
          tipo,
          fechaEntrega: new Date(fechaEntrega),
        },
      });

      res.json(tarea);
    } catch (e) {
      console.error(e);
      res.status(400).json({ error: "Error al crear tarea" });
    }
  }
);

// Crear y asignar por grupo
router.post(
  "/crear-y-asignar",
  verifyToken,
  checkRole(["admin", "docente"]),
  async (req, res) => {
    try {
      const { titulo, descripcion, tipo, fechaEntrega, anio, seccion } = req.body;

      const tarea = await prisma.tarea.create({
        data: {
          titulo,
          descripcion,
          tipo,
          fechaEntrega: new Date(fechaEntrega),
          anio,
          seccion,
        },
      });

      const alumnos = await prisma.user.findMany({
        where: { role: "estudiante", anio, seccion: String(seccion).toUpperCase() },
      });

      if (!alumnos.length)
        return res.status(400).json({ error: "No hay estudiantes en ese Año/Sección" });

      const inserts = alumnos.map((a) => ({
        userId: a.id,
        tareaId: tarea.id,
        estado: "pendiente",
      }));

      const result = await prisma.asignacion.createMany({
        data: inserts,
        skipDuplicates: true,
      });

      res.json({
        message: "Tarea creada y asignada",
        tareaId: tarea.id,
        asignadas: result.count,
      });
    } catch (e) {
      console.error(e);
      res.status(400).json({ error: "Error al crear/asignar tarea" });
    }
  }
);

// Asignar tarea existente por grupo
router.post(
  "/asignar-por-grupo",
  verifyToken,
  checkRole(["admin", "docente"]),
  async (req, res) => {
    try {
      const { tareaId, anio, seccion } = req.body;

      const tarea = await prisma.tarea.findUnique({
        where: { id: Number(tareaId) },
      });
      if (!tarea) return res.status(404).json({ error: "Tarea no encontrada" });

      const alumnos = await prisma.user.findMany({
        where: { role: "estudiante", anio, seccion: String(seccion).toUpperCase() },
      });
      if (!alumnos.length)
        return res.status(400).json({ error: "No hay estudiantes en ese Año/Sección" });

      const inserts = alumnos.map((a) => ({
        userId: a.id,
        tareaId: tarea.id,
        estado: "pendiente",
      }));

      const result = await prisma.asignacion.createMany({
        data: inserts,
        skipDuplicates: true,
      });

      res.json({ message: "Asignaciones creadas", asignadas: result.count });
    } catch (e) {
      console.error(e);
      res.status(400).json({ error: "Error al asignar por grupo" });
    }
  }
);

// Listar tareas del estudiante logueado
router.get(
  "/mis-tareas",
  verifyToken,
  checkRole(["estudiante"]),
  async (req, res) => {
    try {
      const userId = req.user.userId;

      const asignaciones = await prisma.asignacion.findMany({
        where: { userId },
        orderBy: { id: "desc" },
        include: { tarea: true },
      });

      res.json(asignaciones);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "No se pudieron obtener tus tareas" });
    }
  }
);

// Cambiar estado (estudiante marca “entregado”)
router.patch(
  "/mis-tareas/:asignacionId/estado",
  verifyToken,
  checkRole(["estudiante"]),
  async (req, res) => {
    try {
      const userId = req.user.userId;
      const { asignacionId } = req.params;
      const { estado, comentario } = req.body; // entregado | pendiente

      const asig = await prisma.asignacion.findUnique({
        where: { id: Number(asignacionId) },
      });

      if (!asig || asig.userId !== userId)
        return res.status(404).json({ error: "Asignación no válida" });

      const now = estado === "entregado" ? new Date() : null;

      const upd = await prisma.asignacion.update({
        where: { id: asig.id },
        data: {
          estado,
          comentario: comentario ?? asig.comentario,
          entregadoAt: now,
        },
      });

      res.json({ message: "Estado actualizado", asignacion: upd });
    } catch (e) {
      console.error(e);
      res.status(400).json({ error: "No se pudo actualizar estado" });
    }
  }
);

module.exports = router;
