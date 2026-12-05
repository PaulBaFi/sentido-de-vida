
import { Router } from "express";
import express from "express";
import multer from "multer";


import {
  crearPsicologoDesdeUsuario
} from "./psicologos.desde-usuario.controller";

import {
  listarPsicologosAdministracion
} from "./psicologos.admin.controller";

import {
  obtenerMiPerfilProfesional,
  crearMiPerfilProfesional,
  guardarMiPerfilProfesional
} from "./psicologos.mi-perfil.controller";

import psicologosMiDocumentosRoutes
  from "./psicologos.mi-documentos.routes";

import {
  obtenerRequisitosPsicologo,
  cambiarEstadoRevisado,
  verificarCertificadoRevisado
} from "./psicologos.revision.controller";



import {
  obtenerPerfilParaPaciente,
  descargarCVParaPaciente,
  descargarCertificadoParaPaciente
} from "./psicologos.perfil-paciente.controller";



import {
  obtenerPsicologos,
  obtenerPsicologo,
  crearPsicologo,
  actualizarPerfilPsicologo,
  actualizarEstadoPsicologo,
  subirCurriculumPsicologo,
  descargarCurriculumPsicologo,
  crearCertificacionPsicologo,
  obtenerCertificacionesPsicologo,
  descargarArchivoCertificacion,
  actualizarVerificacionCertificacion,
  subirFotoPsicologo
} from "./psicologos.controller";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

const router = Router();

// ==========================================
// 1. MI PERFIL PROFESIONAL
// ==========================================

router.get(
  "/:id/perfil-paciente",
  verificarAutenticacion,
  autorizarRoles("paciente", "administrador"),
  obtenerPerfilParaPaciente
);

router.get(
  "/:id/cv-paciente",
  verificarAutenticacion,
  autorizarRoles("paciente", "administrador"),
  descargarCVParaPaciente
);

router.get(
  "/:id/certificaciones-paciente/:idCertificacion/archivo",
  verificarAutenticacion,
  autorizarRoles("paciente", "administrador"),
  descargarCertificadoParaPaciente
);

router.get(
  "/mi-perfil",
  verificarAutenticacion,
  autorizarRoles("psicologo"),
  obtenerMiPerfilProfesional
);

router.post(
  "/mi-perfil",
  verificarAutenticacion,
  autorizarRoles("psicologo"),
  crearMiPerfilProfesional
);

router.put(
  "/mi-perfil",
  verificarAutenticacion,
  autorizarRoles("psicologo"),
  guardarMiPerfilProfesional
);


router.get(
  "/administracion/:id/requisitos",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  obtenerRequisitosPsicologo
);

// ==========================================
// 2. MIS DOCUMENTOS PROFESIONALES
// IMPORTANTE: ANTES DE LAS RUTAS /:id
// ==========================================

router.use(
  "/mi-perfil",
  psicologosMiDocumentosRoutes
);

// Esto habilita:
// GET  /mi-perfil/certificaciones
// POST /mi-perfil/certificaciones
// GET  /mi-perfil/certificaciones/:idCertificacion/archivo
// GET  /mi-perfil/curriculum
// POST /mi-perfil/curriculum
// POST /mi-perfil/foto

// ==========================================
// 3. ADMINISTRACIÓN
// ==========================================

router.get(
  "/administracion",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  listarPsicologosAdministracion
);

// Ruta anterior conservada temporalmente.
// No utilizarla para el nuevo flujo de roles.
router.post(
  "/administracion/desde-usuario/:idUsuario",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  crearPsicologoDesdeUsuario
);

// ==========================================
// 4. LISTADO PÚBLICO DE PSICÓLOGOS
// ==========================================

router.get(
  "/",
  obtenerPsicologos
);

router.get(
  "/:id",
  obtenerPsicologo
);

// ==========================================
// 5. REGISTRO ADMINISTRATIVO ANTERIOR
// ==========================================

router.post(
  "/",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  crearPsicologo
);

// ==========================================
// 6. ACTUALIZACIÓN ADMINISTRATIVA
// ==========================================

router.patch(
  "/:id/estado",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  cambiarEstadoRevisado
);

router.patch(
  "/:id/estado",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  actualizarEstadoPsicologo
);

// ==========================================
// 7. CURRICULUM ADMINISTRATIVO
// ==========================================

router.post(
  "/:id/curriculum",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  express.raw({
    type: "application/pdf",
    limit: "5mb"
  }),
  subirCurriculumPsicologo
);

router.get(
  "/:id/curriculum",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  descargarCurriculumPsicologo
);

// ==========================================
// 8. CERTIFICACIONES ADMINISTRATIVAS
// ==========================================

const cargarCertificacion = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  }
}).single("archivo");

router.post(
  "/:id/certificaciones",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  (req, res, next) => {
    cargarCertificacion(req, res, (error) => {
      if (error) {
        res.status(400).json({
          success: false,
          message:
            "Archivo inválido o supera los 5 MB"
        });
        return;
      }

      next();
    });
  },
  crearCertificacionPsicologo
);

router.get(
  "/:id/certificaciones",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  obtenerCertificacionesPsicologo
);

router.get(
  "/:id/certificaciones/:idCertificacion/archivo",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  descargarArchivoCertificacion
);

router.patch(
  "/:id/certificaciones/:idCertificacion/verificacion",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  verificarCertificadoRevisado
);

// ==========================================
// 9. FOTOGRAFÍA ADMINISTRATIVA
// ==========================================

const cargarFoto = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1
  }
}).single("foto");

router.post(
  "/:id/foto",
  verificarAutenticacion,
  autorizarRoles("administrador"),
  (req, res, next) => {
    cargarFoto(req, res, (error) => {
      if (error) {
        res.status(400).json({
          success: false,
          message:
            "Imagen inválida o supera los 2 MB"
        });
        return;
      }

      next();
    });
  },
  subirFotoPsicologo
);

export default router;
