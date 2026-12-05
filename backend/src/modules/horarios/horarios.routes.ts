
import { Router } from "express";

import {
  obtenerHorariosPublicos,
  obtenerHorariosAdmin,
  crearHorario,
  actualizarHorario
} from "./horarios.controller";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  obtenerMisHorariosPsicologo
} from "./horarios.psicologo.controller";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

const router = Router();

router.get(
  "/mis-horarios",
  verificarAutenticacion,
  autorizarRoles("psicologo"),
  obtenerMisHorariosPsicologo
);

// Consulta pública: solo psicólogos activos
router.get(
  "/psicologo/:idPsicologo",
  obtenerHorariosPublicos
);

// Consulta administrativa: incluye horarios inactivos
router.get(
  "/admin/psicologo/:idPsicologo",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  obtenerHorariosAdmin
);

// Registrar un horario
router.post(
  "/",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  crearHorario
);

// Modificar o desactivar un horario
router.patch(
  "/:id",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  actualizarHorario
);

export default router;
