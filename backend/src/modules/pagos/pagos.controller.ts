
import type { Request, Response } from "express";

import {
  consultarResumenPago,
  ErrorValidacionPago,
  enviarAnticipo,
  consultarPagosPendientes,
  obtenerComprobanteAnticipo,
  revisarAnticipo,
  reenviarComprobanteAnticipo,
  registrarSaldo
} from "./pagos.service";

export async function obtenerResumenPago(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idCita = String(req.params.idCita ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resumen = await consultarResumenPago(
      authId,
      idCita
    );

    if (!resumen) {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      message: "Resumen de pago obtenido correctamente",
      resumen
    });

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error("Error al consultar pago:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar el pago"
    });
  }
}


export async function registrarAnticipo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const {
      id_cita,
      metodo_pago,
      numero_operacion
    } = req.body ?? {};

    if (
      typeof id_cita !== "string" ||
      typeof metodo_pago !== "string" ||
      typeof numero_operacion !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Datos del pago incompletos"
      });
      return;
    }

    if (
      !req.file ||
      req.file.mimetype !== "application/pdf"
    ) {
      res.status(400).json({
        success: false,
        message: "Debes adjuntar un comprobante PDF"
      });
      return;
    }

    const resultado = await enviarAnticipo(
      authId,
      id_cita,
      metodo_pago,
      numero_operacion,
      req.file.buffer
    );

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message: "La cita no admite este anticipo"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Anticipo enviado para verificación",
      pago: resultado.pago,
      estado_cita: "pendiente_revision"
    });

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error("Error al registrar anticipo:", error);

    res.status(500).json({
      success: false,
      message: "Error interno al registrar el anticipo"
    });
  }
}

export async function obtenerPagosPendientes(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const pagos = await consultarPagosPendientes();

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      message: "Pagos pendientes obtenidos correctamente",
      total: pagos.length,
      pagos
    });

  } catch (error) {
    console.error(
      "Error al consultar pagos pendientes:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al consultar los pagos pendientes"
    });
  }
}


export async function descargarComprobanteAnticipo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const idPago = String(req.params.idPago ?? "");

    const documento =
      await obtenerComprobanteAnticipo(idPago);

    if (!documento) {
      res.status(404).json({
        success: false,
        message: "Comprobante no encontrado"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.setHeader(
      "X-Content-Type-Options",
      "nosniff"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="comprobante-anticipo.pdf"'
    );

    res.type("application/pdf");
    res.end(documento);

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al descargar comprobante:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error al descargar el comprobante"
    });
  }
}


export async function revisarPagoAnticipo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idPago = String(req.params.idPago ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado = await revisarAnticipo(
      idPago,
      authId,
      req.body
    );

    if (resultado.estado === "no_autorizado") {
      res.status(403).json({
        success: false,
        message: "Usuario no habilitado"
      });
      return;
    }

    if (resultado.estado === "no_encontrado") {
      res.status(404).json({
        success: false,
        message: "Anticipo no encontrado"
      });
      return;
    }

    if (resultado.estado === "no_disponible") {
      res.status(409).json({
        success: false,
        message: "El anticipo no admite esta revisión"
      });
      return;
    }

    res.json({
      success: true,
      message:
        resultado.pago.estado_pago === "verificado"
          ? "Anticipo aprobado correctamente"
          : "Anticipo observado correctamente",
      pago: resultado.pago,
      estado_cita: resultado.estado_cita
    });

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error("Error al revisar anticipo:", error);

    res.status(500).json({
      success: false,
      message: "Error al revisar el anticipo"
    });
  }
}


export async function corregirComprobanteAnticipo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;
    const idPago = String(req.params.idPago ?? "");

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    if (
      !req.file ||
      req.file.mimetype !== "application/pdf"
    ) {
      res.status(400).json({
        success: false,
        message: "Debes adjuntar un comprobante PDF"
      });
      return;
    }

    const resultado =
      await reenviarComprobanteAnticipo(
        authId,
        idPago,
        req.file.buffer
      );

    if (resultado.estado === "no_encontrado") {
      res.status(404).json({
        success: false,
        message: "Anticipo no encontrado"
      });
      return;
    }

    if (resultado.estado === "plazo_vencido") {
      res.status(409).json({
        success: false,
        message: "El plazo de corrección ha vencido"
      });
      return;
    }

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message: "El anticipo no admite corrección"
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Comprobante reenviado para verificación",
      pago: resultado.pago,
      estado_cita: "pendiente_revision"
    });

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error(
      "Error al corregir comprobante:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Error interno al corregir el comprobante"
    });
  }
}


export async function registrarPagoSaldo(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario?.auth_id;

    if (typeof authId !== "string") {
      res.status(401).json({
        success: false,
        message: "Usuario no autenticado"
      });
      return;
    }

    const resultado = await registrarSaldo(
      authId,
      req.body
    );

    if (resultado.estado === "no_autorizado") {
      res.status(403).json({
        success: false,
        message: "Usuario no habilitado"
      });
      return;
    }

    if (resultado.estado === "no_encontrada") {
      res.status(404).json({
        success: false,
        message: "Cita no encontrada"
      });
      return;
    }

    if (resultado.estado === "anticipo_no_verificado") {
      res.status(409).json({
        success: false,
        message: "El anticipo no está verificado"
      });
      return;
    }

    if (resultado.estado === "duplicado") {
      res.status(409).json({
        success: false,
        message: "La cita ya tiene un saldo registrado"
      });
      return;
    }

    if (resultado.estado !== "correcto") {
      res.status(409).json({
        success: false,
        message:
          "La cita debe estar confirmada y encontrarse en su fecha de atención"
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Saldo registrado correctamente",
      pago: resultado.pago
    });

  } catch (error) {
    if (error instanceof ErrorValidacionPago) {
      res.status(400).json({
        success: false,
        message: error.message
      });
      return;
    }

    console.error("Error al registrar saldo:", error);

    res.status(500).json({
      success: false,
      message: "Error interno al registrar el saldo"
    });
  }
}
