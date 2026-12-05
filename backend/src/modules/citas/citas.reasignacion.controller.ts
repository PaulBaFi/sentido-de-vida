import type { Request, Response } from "express";
import {
  consultarAlternativasBD,
  reasignarCitaBD,
  ErrorReasignacion
} from "./citas.reasignacion.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function manejarError(error: unknown, res: Response) {
  if (error instanceof ErrorReasignacion) {
    res.status(error.status).json({ success: false, message: error.message });
    return;
  }
  const codigo = (error as { code?: string } | null)?.code;
  if (codigo === "23P01" || codigo === "40001" || codigo === "40P01") {
    res.status(409).json({
      success: false,
      message: "Conflicto de agenda o solicitud simultánea. Actualiza y vuelve a intentarlo."
    });
    return;
  }
  console.error("Error de reasignación administrativa:", error);
  res.status(500).json({ success: false, message: "Error al procesar la reasignación" });
}

export async function listarPsicologosAlternativos(req: Request, res: Response): Promise<void> {
  try {
    const idCita = String(req.params.idCita ?? "");
    if (!UUID.test(idCita)) {
      res.status(400).json({ success: false, message: "Identificador de cita inválido" });
      return;
    }
    const datos = await consultarAlternativasBD(idCita);
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ success: true, ...datos });
  } catch (error) {
    manejarError(error, res);
  }
}

export async function reasignarPsicologoAdministracion(req: Request, res: Response): Promise<void> {
  try {
    const idCita = String(req.params.idCita ?? "");
    const idNuevo = req.body?.id_psicologo_nuevo;
    const motivo = req.body?.motivo;
    const aceptacion = req.body?.aceptacion_paciente_confirmada;
    const authId = res.locals.usuario?.auth_id;

    if (!UUID.test(idCita) || typeof idNuevo !== "string" || !UUID.test(idNuevo)) {
      res.status(400).json({ success: false, message: "Identificador de cita o psicólogo inválido" });
      return;
    }
    if (typeof motivo !== "string" || motivo.trim().length < 15 || motivo.trim().length > 500) {
      res.status(400).json({ success: false, message: "El motivo debe contener entre 15 y 500 caracteres" });
      return;
    }
    if (aceptacion !== true) {
      res.status(400).json({
        success: false,
        message: "Debes confirmar que el paciente aceptó el cambio de psicólogo"
      });
      return;
    }
    if (typeof authId !== "string") {
      res.status(401).json({ success: false, message: "No autenticado" });
      return;
    }

    const cita = await reasignarCitaBD(authId, idCita, idNuevo, motivo.trim());
    res.status(200).json({
      success: true,
      message: "Psicólogo reasignado. Conservamos la fecha, el horario, el servicio y los pagos.",
      cita
    });
  } catch (error) {
    manejarError(error, res);
  }
}
