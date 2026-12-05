
import {
  obtenerPsicologoPorAuthIdBD,
  listarAgendaPsicologoBD
} from "./citas.agenda-psicologo.repository";

export async function consultarMiAgendaPsicologo(
  authId: string,
  fecha?: string
) {
  const idPsicologo =
    await obtenerPsicologoPorAuthIdBD(authId);

  if (!idPsicologo) {
    return null;
  }

  const citas = await listarAgendaPsicologoBD(
    idPsicologo,
    fecha
  );

  return {
    id_psicologo: idPsicologo,
    citas
  };
}
