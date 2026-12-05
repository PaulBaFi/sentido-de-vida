
import {
  listarPsicologos,
  buscarPsicologoPorId,
  registrarPsicologo,
  actualizarPsicologo,
  camposEditablesPsicologo,
  cambiarEstadoPsicologo,
  guardarCurriculumPsicologo,
  obtenerRutaCurriculum,
  existePerfilPsicologo,
  guardarCertificacion,
  listarCertificacionesPsicologo,
  obtenerRutaCertificacion,
  cambiarVerificacionCertificacion,
  guardarFotoPsicologo 
} from "./psicologos.repository";

import type {
  DatosRegistroPsicologo,
  DatosActualizacionPsicologo
} from "./psicologos.repository";

import { randomUUID } from "node:crypto";

import {
  subirDocumento,
  eliminarDocumento,
  descargarDocumento,
  subirFotoPublica 
} from "../../shared/storage/storage.service";

export async function obtenerPsicologosDisponibles() {
  return listarPsicologos();
}

export async function obtenerDetallePsicologo(
  idPsicologo: string
) {
  return buscarPsicologoPorId(idPsicologo);
}


export async function crearPerfilPsicologo(
  datos: DatosRegistroPsicologo
) {
  return registrarPsicologo(datos);
}


export async function modificarPerfilPsicologo(
  idPsicologo: string,
  entrada: unknown
) {
  if (
    !entrada ||
    typeof entrada !== "object" ||
    Array.isArray(entrada)
  ) {
    return {
      estado: "invalido" as const,
      mensaje: "Datos de actualización inválidos"
    };
  }

  const datos = entrada as Record<string, unknown>;
  const actualizacion: DatosActualizacionPsicologo = {};

  for (const campo of Object.keys(datos)) {
    if (!camposEditablesPsicologo.some(c => c === campo)) {
      return {
        estado: "invalido" as const,
        mensaje: `El campo ${campo} no puede modificarse`
      };
    }
  }

  for (const campo of camposEditablesPsicologo) {
    const valor = datos[campo];

    if (valor === undefined) {
      continue;
    }

    if (valor === null) {
      actualizacion[campo] = null;
      continue;
    }

    if (typeof valor !== "string" || !valor.trim()) {
      return {
        estado: "invalido" as const,
        mensaje: `Valor inválido para ${campo}`
      };
    }

    const limpio = valor.trim();

    if (
      campo === "fecha_inicio_profesional" ||
      campo === "fecha_ingreso_centro"
    ) {
      const fecha = new Date(`${limpio}T00:00:00Z`);

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(limpio) ||
        Number.isNaN(fecha.getTime()) ||
        fecha.toISOString().slice(0, 10) !== limpio
      ) {
        return {
          estado: "invalido" as const,
          mensaje: `Fecha inválida en ${campo}`
        };
      }
    }

    actualizacion[campo] = limpio;
  }

  if (Object.keys(actualizacion).length === 0) {
    return {
      estado: "invalido" as const,
      mensaje: "No se enviaron campos para actualizar"
    };
  }

  const psicologo = await actualizarPsicologo(
    idPsicologo,
    actualizacion
  );

  if (!psicologo) {
    return {
      estado: "no_encontrado" as const
    };
  }

  return {
    estado: "correcto" as const,
    psicologo
  };
}


export async function modificarEstadoPsicologo(
  idPsicologo: string,
  activo: unknown,
  credencialesVerificadas: unknown
) {
  if (typeof activo !== "boolean") {
    return {
      estado: "invalido" as const,
      mensaje: "El estado debe ser verdadero o falso"
    };
  }

  if (activo && credencialesVerificadas !== true) {
    return {
      estado: "invalido" as const,
      mensaje: "Debe verificar las credenciales profesionales"
    };
  }

  const psicologo = await cambiarEstadoPsicologo(
    idPsicologo,
    activo
  );

  if (!psicologo) {
    return {
      estado: "no_disponible" as const,
      mensaje: "Psicólogo no encontrado o no habilitado para la activación"
    };
  }

  return {
    estado: "correcto" as const,
    psicologo
  };
}


export async function cargarCurriculumPsicologo(
  idPsicologo: string,
  archivo: Buffer
) {
  const bucket = "psicologos-documentos";

  const ruta =
    `${idPsicologo}/curriculum/${randomUUID()}.pdf`;

  const rutaGuardada = await subirDocumento(
    bucket,
    ruta,
    archivo
  );

  const psicologo = await guardarCurriculumPsicologo(
    idPsicologo,
    rutaGuardada
  );

  if (!psicologo) {
    await eliminarDocumento(bucket, rutaGuardada);
    return null;
  }

  return psicologo;
}



export async function obtenerCurriculumPsicologo(
  idPsicologo: string
): Promise<Buffer | null> {
  const ruta = await obtenerRutaCurriculum(idPsicologo);

  if (!ruta) {
    return null;
  }

  return descargarDocumento(
    "psicologos-documentos",
    ruta
  );
}


export async function registrarCertificacionProfesional(
  idPsicologo: string,
  nombre: string,
  institucion: string,
  fechaEmision: string | null,
  archivo: Buffer
) {
  const existe = await existePerfilPsicologo(idPsicologo);

  if (!existe) {
    return null;
  }

  const bucket = "psicologos-documentos";

  const ruta =
    `${idPsicologo}/certificaciones/${randomUUID()}.pdf`;

  const rutaGuardada = await subirDocumento(
    bucket,
    ruta,
    archivo
  );

  try {
    return await guardarCertificacion({
      id_psicologo: idPsicologo,
      nombre_certificacion: nombre,
      institucion_emisora: institucion,
      fecha_emision: fechaEmision,
      archivo_path: rutaGuardada
    });
  } catch (error) {
    // Evitar dejar archivos sin registro en PostgreSQL.
    try {
      await eliminarDocumento(bucket, rutaGuardada);
    } catch (errorLimpieza) {
      console.error(
        "No se pudo limpiar el archivo:",
        errorLimpieza
      );
    }

    throw error;
  }
}


export async function consultarCertificacionesPsicologo(
  idPsicologo: string
) {
  const existe = await existePerfilPsicologo(idPsicologo);

  if (!existe) {
    return null;
  }

  return listarCertificacionesPsicologo(idPsicologo);
}


export async function descargarCertificacionProfesional(
  idPsicologo: string,
  idCertificacion: string
): Promise<Buffer | null> {

  const ruta = await obtenerRutaCertificacion(
    idPsicologo,
    idCertificacion
  );

  if (!ruta) {
    return null;
  }

  return descargarDocumento(
    "psicologos-documentos",
    ruta
  );
}


export async function verificarCertificacionProfesional(
  idPsicologo: string,
  idCertificacion: string,
  verificado: boolean
) {
  return cambiarVerificacionCertificacion(
    idPsicologo,
    idCertificacion,
    verificado
  );
}


export async function registrarFotoPsicologo(
  idPsicologo: string,
  archivo: Buffer,
  tipo: "image/jpeg" | "image/png" | "image/webp"
) {
  const extension =
    tipo === "image/jpeg" ? "jpg" :
    tipo === "image/png" ? "png" : "webp";

  const ruta =
    `${idPsicologo}/perfil/${randomUUID()}.${extension}`;

  const url = await subirFotoPublica(
    ruta,
    archivo,
    tipo
  );

  try {
    const psicologo = await guardarFotoPsicologo(
      idPsicologo,
      url
    );

    if (!psicologo) {
      await eliminarDocumento("psicologos-fotos", ruta);
      return null;
    }

    return psicologo;
  } catch (error) {
    try {
      await eliminarDocumento("psicologos-fotos", ruta);
    } catch (errorLimpieza) {
      console.error(
        "No se pudo limpiar la fotografía:",
        errorLimpieza
      );
    }

    throw error;
  }
}

