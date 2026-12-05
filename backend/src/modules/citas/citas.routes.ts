
import { Router } from "express";

import {
  crearCita,
  obtenerMisCitas,
  obtenerCitasAdministracion,
  actualizarResultadoCita,
  cancelarCitaPaciente,
  solicitarReprogramacionCita,
  resolverReprogramacionCita,
  obtenerReprogramacionesPendientes
} from "./citas.controller";

import {
  listarPsicologosAlternativos,
  reasignarPsicologoAdministracion
} from "./citas.reasignacion.controller";


import {
  obtenerMiAgendaPsicologo
} from "./citas.agenda-psicologo.controller";

import {
  obtenerMisReprogramaciones
} from "./citas.seguimiento.controller";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

const router = Router();


router.get(
  "/psicologo/mi-agenda",
  verificarAutenticacion,
  autorizarRoles("psicologo"),
  obtenerMiAgendaPsicologo
);


router.post(
  "/",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  crearCita
);


router.get(
  "/me",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  obtenerMisCitas
);



router.get(
  "/administracion",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  obtenerCitasAdministracion
);


router.patch(
  "/:idCita/resultado",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  actualizarResultadoCita
);


router.patch(
  "/:idCita/cancelacion",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  cancelarCitaPaciente
);


router.post(
  "/:idCita/reprogramaciones",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  solicitarReprogramacionCita
);


router.patch(
  "/reprogramaciones/:idReprogramacion/resolucion",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  resolverReprogramacionCita
);

router.get(
  "/reprogramaciones/pendientes",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  obtenerReprogramacionesPendientes
);

router.get(
  "/reprogramaciones/mis-solicitudes",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  obtenerMisReprogramaciones
);

router.get(
  "/administracion/:idCita/psicologos-disponibles",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  listarPsicologosAlternativos
);

router.patch(
  "/administracion/:idCita/psicologo",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  reasignarPsicologoAdministracion
);

export default router;
