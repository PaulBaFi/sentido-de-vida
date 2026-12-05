
import { Router } from "express";

import {
  registrarBloqueo,
  obtenerBloqueosPsicologo
} from "./bloqueos.controller";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

const router = Router();

// Todas las rutas requieren permisos administrativos
router.use(
  verificarAutenticacion,
  autorizarRoles("administrador")
);

// Registrar bloqueo
router.post("/", registrarBloqueo);

// Consultar bloqueos de un psicólogo
router.get(
  "/psicologo/:idPsicologo",
  obtenerBloqueosPsicologo
);

export default router;
