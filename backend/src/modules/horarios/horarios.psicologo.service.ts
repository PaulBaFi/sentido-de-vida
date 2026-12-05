
import {
  obtenerMisHorariosBD
} from "./horarios.psicologo.repository";

export async function consultarMisHorarios(
  authId: string
) {
  return obtenerMisHorariosBD(authId);
}
