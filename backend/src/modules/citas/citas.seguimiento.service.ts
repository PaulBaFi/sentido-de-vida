
import {
  listarMisReprogramacionesBD
} from "./citas.seguimiento.repository";

export async function consultarMisReprogramaciones(
  authId: string
) {
  return listarMisReprogramacionesBD(authId);
}
