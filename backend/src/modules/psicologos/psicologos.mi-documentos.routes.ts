
import { Router } from "express";
import type { RequestHandler } from "express";
import multer from "multer";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

import {
  subirMiCV,
  descargarMiCV,
  subirMiFoto,
  registrarMiCertificado,
  listarMisCertificados,
  descargarMiCertificado
} from "./psicologos.mi-documentos.controller";

const router = Router();

router.use(
  verificarAutenticacion,
  autorizarRoles("psicologo")
);

const cargarPDF = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 3
  }
}).single("archivo");

const cargarFoto = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 0
  }
}).single("foto");

function procesarArchivo(
  middleware: RequestHandler
): RequestHandler {
  return (req, res, next) => {
    middleware(req, res, (error: unknown) => {
      if (error) {
        res.status(400).json({
          success: false,
          message:
            "Archivo inválido, campos incorrectos o tamaño excedido"
        });
        return;
      }

      next();
    });
  };
}

// CURRICULUM

router.post(
  "/curriculum",
  procesarArchivo(cargarPDF),
  subirMiCV
);

router.get(
  "/curriculum",
  descargarMiCV
);

// FOTOGRAFÍA

router.post(
  "/foto",
  procesarArchivo(cargarFoto),
  subirMiFoto
);

// CERTIFICACIONES

router.get(
  "/certificaciones",
  listarMisCertificados
);

router.post(
  "/certificaciones",
  procesarArchivo(cargarPDF),
  registrarMiCertificado
);

router.get(
  "/certificaciones/:idCertificacion/archivo",
  descargarMiCertificado
);

export default router;

