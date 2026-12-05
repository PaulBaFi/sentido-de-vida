
import { Router } from "express";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

import {
  listarUsuariosAdministrativos
} from "./usuarios.controller";

import {
  cambiarRolUsuario
} from "./usuarios.roles.controller";

const router = Router();

// Listar usuarios registrados
router.get(
  "/admin",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  listarUsuariosAdministrativos
);

// Asignar o revocar un rol
router.patch(
  "/admin/:idUsuario/roles",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  cambiarRolUsuario
);

export default router;
