
import { Router } from "express";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

import {
  obtenerMiPaciente,
  crearMiPaciente,
  actualizarMiPaciente
} from "./pacientes.controller";

const router = Router();

router.get(
  "/me",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  obtenerMiPaciente
);

router.post(
  "/me",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  crearMiPaciente
);

router.patch(
  "/me",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  actualizarMiPaciente
);

export default router;
