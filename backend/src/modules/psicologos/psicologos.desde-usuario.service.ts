
import {
  vincularPsicologoBD,
  ErrorVinculacionPsicologo,
  type DatosProfesionales
} from "./psicologos.desde-usuario.repository";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function textoOpcional(
  valor: unknown,
  campo: string,
  maximo: number
): string | null {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return null;
  }

  if (typeof valor !== "string") {
    throw new ErrorVinculacionPsicologo(
      400,
      `${campo} debe ser un texto`
    );
  }

  const limpio = valor.trim();

  if (limpio.length > maximo) {
    throw new ErrorVinculacionPsicologo(
      400,
      `${campo} supera el límite permitido`
    );
  }

  return limpio || null;
}

export async function registrarPsicologoDesdeUsuario(
  idUsuario: unknown,
  cuerpo: unknown
) {
  if (
    typeof idUsuario !== "string" ||
    !UUID.test(idUsuario)
  ) {
    throw new ErrorVinculacionPsicologo(
      400,
      "Identificador de usuario inválido"
    );
  }

  if (
    !cuerpo ||
    typeof cuerpo !== "object" ||
    Array.isArray(cuerpo)
  ) {
    throw new ErrorVinculacionPsicologo(
      400,
      "Datos profesionales inválidos"
    );
  }

  const datos = cuerpo as Record<string, unknown>;

  const camposPermitidos = new Set([
    "numero_colegiatura",
    "especialidad",
    "numero_rne",
    "formacion_academica",
    "descripcion_profesional"
  ]);

  if (
    Object.keys(datos).some(
      (campo) => !camposPermitidos.has(campo)
    )
  ) {
    throw new ErrorVinculacionPsicologo(
      400,
      "Se enviaron campos no permitidos"
    );
  }

  if (
    typeof datos.numero_colegiatura !== "string"
  ) {
    throw new ErrorVinculacionPsicologo(
      400,
      "El número de colegiatura es obligatorio"
    );
  }

  const colegiatura =
    datos.numero_colegiatura.trim();

  if (
    colegiatura.length < 3 ||
    colegiatura.length > 20
  ) {
    throw new ErrorVinculacionPsicologo(
      400,
      "El número de colegiatura debe tener entre 3 y 20 caracteres"
    );
  }

  const profesionales: DatosProfesionales = {
    numero_colegiatura: colegiatura,

    especialidad: textoOpcional(
      datos.especialidad,
      "Especialidad",
      100
    ),

    numero_rne: textoOpcional(
      datos.numero_rne,
      "Número RNE",
      20
    ),

    formacion_academica: textoOpcional(
      datos.formacion_academica,
      "Formación académica",
      2000
    ),

    descripcion_profesional: textoOpcional(
      datos.descripcion_profesional,
      "Descripción profesional",
      2000
    )
  };

  return vincularPsicologoBD(
    idUsuario,
    profesionales
  );
}
