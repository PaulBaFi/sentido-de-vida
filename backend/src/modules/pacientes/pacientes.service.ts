
import {
  obtenerPacientePorAuthId,
  registrarPaciente,
  actualizarContactoPaciente 
} from "./pacientes.repository";

export async function consultarMiPerfilPaciente(
  authId: string
) {
  return await obtenerPacientePorAuthId(authId);
}

export async function crearMiPerfilPaciente(
  authId: string
) {
  return await registrarPaciente(authId);
}

export async function modificarTelefonoPaciente(
  authId: string,
  telefono: string | null
) {
  return actualizarContactoPaciente(authId, telefono);
}