
import type { Request, Response } from "express";

import {
  consultarMiAgendaPsicologo
} from "./citas.agenda-psicologo.service";

function fechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const [anio, mes, dia] = valor
    .split("-")
    .map(Number);

  const fecha = new Date(
    Date.UTC(anio, mes - 1, dia)
  );

  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() + 1 === mes &&
    fecha.getUTCDate() === dia
  );
}

export async function obtenerMiAgendaPsicologo(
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

    const fecha = req.query.fecha;

    if (
      fecha !== undefined &&
      (
        typeof fecha !== "string" ||
        !fechaValida(fecha)
      )
    ) {
      res.status(400).json({
        success: false,
        message:
          "La fecha debe tener el formato AAAA-MM-DD"
      });
      return;
    }

    const resultado =
      await consultarMiAgendaPsicologo(
        authId,
        fecha as string | undefined
      );

    if (!resultado) {
      res.status(404).json({
        success: false,
        message:
          "No se encontró un perfil de psicólogo vinculado a tu cuenta"
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Mi agenda obtenida correctamente",
      id_psicologo: resultado.id_psicologo,
      total: resultado.citas.length,
      citas: resultado.citas
    });

  } catch (error) {
    console.error(
      "Error al consultar la agenda del psicólogo:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "No se pudo consultar la agenda del psicólogo"
    });
  }
}
