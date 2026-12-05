
import { Router } from "express";

import {
  obtenerServicios,
  crearServicio,
  actualizarServicio
} from "./servicios.controller";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";


import {
  listarServiciosAdministracion
} from "./servicios.admin.controller";


const router = Router();

// Catálogo público
router.get("/", obtenerServicios);


router.get(
  "/administracion",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  listarServiciosAdministracion
);

// Registrar servicio: administrador
router.post(
  "/",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  crearServicio
);

// Actualizar servicio: administrador
router.patch(
  "/:id",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  actualizarServicio
);

export default router;
