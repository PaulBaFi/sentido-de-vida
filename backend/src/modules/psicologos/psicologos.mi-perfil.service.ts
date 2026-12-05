
import {
  consultarMiPerfilProfesionalBD,
  crearMiPerfilProfesionalBD,
  actualizarMiPerfilProfesionalBD,
  ErrorPerfilProfesional,
  type DatosProfesionales
} from "./psicologos.mi-perfil.repository";

// =====================================
// VALIDACIONES
// =====================================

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
    throw new ErrorPerfilProfesional(
      400,
      `${campo} debe ser un texto`
    );
  }

  const limpio = valor.trim();

  if (limpio.length > maximo) {
    throw new ErrorPerfilProfesional(
      400,
      `${campo} supera los ${maximo} caracteres`
    );
  }

  return limpio || null;
}

function validarFecha(
  valor: unknown
): string | null {
  if (
    valor === undefined ||
    valor === null ||
    valor === ""
  ) {
    return null;
  }

  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    throw new ErrorPerfilProfesional(
      400,
      "La fecha de inicio profesional es inválida"
    );
  }

  const [anio, mes, dia] =
    valor.split("-").map(Number);

  const fecha = new Date(
    Date.UTC(anio, mes - 1, dia)
  );

  if (
    anio < 1900 ||
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() + 1 !== mes ||
    fecha.getUTCDate() !== dia
  ) {
    throw new ErrorPerfilProfesional(
      400,
      "La fecha de inicio profesional no es válida"
    );
  }

  return valor;
}

function validarDatosProfesionales(
  cuerpo: unknown
): DatosProfesionales {
  if (
    !cuerpo ||
    typeof cuerpo !== "object" ||
    Array.isArray(cuerpo)
  ) {
    throw new ErrorPerfilProfesional(
      400,
      "Datos profesionales inválidos"
    );
  }

  const datos =
    cuerpo as Record<string, unknown>;

  const camposPermitidos = new Set([
    "numero_colegiatura",
    "especialidad",
    "numero_rne",
    "fecha_inicio_profesional",
    "formacion_academica",
    "descripcion_profesional"
  ]);

  if (
    Object.keys(datos).some(
      (campo) => !camposPermitidos.has(campo)
    )
  ) {
    throw new ErrorPerfilProfesional(
      400,
      "Se enviaron campos no permitidos"
    );
  }

  if (
    typeof datos.numero_colegiatura !== "string"
  ) {
    throw new ErrorPerfilProfesional(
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
    throw new ErrorPerfilProfesional(
      400,
      "La colegiatura debe contener entre 3 y 20 caracteres"
    );
  }

  return {
    numero_colegiatura: colegiatura,

    especialidad: textoOpcional(
      datos.especialidad,
      "Especialidad",
      100
    ),

    numero_rne: textoOpcional(
      datos.numero_rne,
      "Registro RNE",
      20
    ),

    fecha_inicio_profesional: validarFecha(
      datos.fecha_inicio_profesional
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
}

// =====================================
// OPERACIONES
// =====================================

export async function consultarPerfilProfesional(
  authId: string
) {
  return consultarMiPerfilProfesionalBD(authId);
}

export async function registrarPerfilProfesional(
  authId: string,
  cuerpo: unknown
) {
  const datos =
    validarDatosProfesionales(cuerpo);

  return crearMiPerfilProfesionalBD(
    authId,
    datos
  );
}

export async function modificarPerfilProfesional(
  authId: string,
  cuerpo: unknown
) {
  const datos =
    validarDatosProfesionales(cuerpo);

  return actualizarMiPerfilProfesionalBD(
    authId,
    datos
  );
}
