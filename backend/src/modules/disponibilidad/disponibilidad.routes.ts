
import { Router } from "express";

import {
  consultarDisponibilidad
} from "./disponibilidad.controller";

const router = Router();

// Consulta pública de horas disponibles
router.get("/", consultarDisponibilidad);

export default router;
