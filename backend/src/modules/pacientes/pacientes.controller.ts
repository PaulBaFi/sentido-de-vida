
import type { Request, Response } from "express";

import {
  consultarMiPerfilPaciente,
  crearMiPerfilPaciente,
  modificarTelefonoPaciente 
} from "./pacientes.service";

export async function obtenerMiPaciente(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario.auth_id;

    const paciente = await consultarMiPerfilPaciente(authId);

    if (!paciente) {
      res.status(404).json({
        success: false,
        message: "Todavía no tienes un perfil de paciente"
      });
      return;
    }

    res.json({
      success: true,
      paciente
    });

  } catch (error) {
    console.error("Error al consultar paciente:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar el perfil"
    });
  }
}

export async function crearMiPaciente(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario.auth_id;

    const paciente = await crearMiPerfilPaciente(authId);

    if (!paciente) {
      res.status(403).json({
        success: false,
        message: "Usuario no habilitado para registrarse"
      });
      return;
    }

    res.json({
      success: true,
      message: "Perfil de paciente disponible",
      paciente
    });

  } catch (error) {
    console.error("Error al registrar paciente:", error);

    res.status(500).json({
      success: false,
      message: "Error al registrar el paciente"
    });
  }
}

export async function actualizarMiPaciente(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const authId = res.locals.usuario.auth_id;
    const { telefono } = req.body ?? {};


if (
telefono !== null &&
(
typeof telefono !== "string" ||
!/^9\d{8}$/.test(telefono)
)
) {
res.status(400).json({
success: false,
message: "Ingresa un celular válido de 9 dígitos"
});
return;
}

const paciente = await modificarTelefonoPaciente(
authId,
telefono
);

if (!paciente) {
res.status(404).json({
success: false,
message: "Perfil de paciente no disponible"
});
return;
}

res.json({
success: true,
message: "Perfil actualizado correctamente",
paciente
});

} catch (error) {
console.error("Error al actualizar paciente:", error);

res.status(500).json({
success: false,
message: "Error al actualizar el perfil"
});
}
}


