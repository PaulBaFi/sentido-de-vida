
import { Router } from "express";

import multer from "multer";

import {
  verificarAutenticacion
} from "../auth/auth.middleware";

import {
  autorizarRoles
} from "../auth/auth.authorization.middleware";

import {
  obtenerResumenPago,
  registrarAnticipo,
  obtenerPagosPendientes,
  descargarComprobanteAnticipo,
  revisarPagoAnticipo,
  corregirComprobanteAnticipo,
  registrarPagoSaldo
} from "./pagos.controller";

const router = Router();

router.get(
  "/citas/:idCita/resumen",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  obtenerResumenPago
);


const cargarComprobante = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 3
  }
}).single("archivo");

router.post(
  "/anticipos",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  (req, res, next) => {
    cargarComprobante(req, res, (error) => {
      if (error) {
        res.status(400).json({
          success: false,
          message: "Comprobante inválido o supera los 5 MB"
        });
        return;
      }

      next();
    });
  },
  registrarAnticipo
);


router.get(
  "/pendientes",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  obtenerPagosPendientes
);


router.get(
  "/anticipos/:idPago/comprobante",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  descargarComprobanteAnticipo
);


router.patch(
  "/anticipos/:idPago/revision",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  revisarPagoAnticipo
);


router.post(
  "/anticipos/:idPago/correccion",
  verificarAutenticacion,
  autorizarRoles("paciente"),
  (req, res, next) => {
    cargarComprobante(req, res, (error) => {
      if (error) {
        res.status(400).json({
          success: false,
          message:
            "Comprobante inválido o supera los 5 MB"
        });
        return;
      }

      next();
    });
  },
  corregirComprobanteAnticipo
);


router.post(
  "/saldos",
  verificarAutenticacion,
  autorizarRoles("administrador", "recepcionista"),
  registrarPagoSaldo
);


export default router;
