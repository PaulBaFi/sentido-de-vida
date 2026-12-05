
import { Router } from "express";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  consultarPerfil,
  actualizarPerfil
} from "./perfil.controller";

const router = Router();

router.get(
  "/",
  verificarAutenticacion,
  consultarPerfil
);

router.put(
  "/",
  verificarAutenticacion,
  actualizarPerfil
);

export default router;
