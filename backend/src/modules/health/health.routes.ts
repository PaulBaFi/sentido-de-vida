
import { Router } from "express";
import { pool } from "../../config/database";

const router = Router();

// Verificar que la API esté funcionando
router.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Backend funcionando correctamente"
  });
});

// Verificar la base de datos solo en desarrollo
if (process.env.NODE_ENV !== "production") {
  router.get("/db", async (_req, res) => {
    try {
      await pool.query("SELECT 1");

      res.json({
        success: true,
        message: "Conexión con Supabase exitosa"
      });
    } catch (error) {
      console.error("Error de PostgreSQL:", error);

      res.status(503).json({
        success: false,
        message: "No se pudo conectar con PostgreSQL"
      });
    }
  });
}

export default router;
