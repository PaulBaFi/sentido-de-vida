
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./MiPerfilProfesional.css";

import DocumentosProfesionales from "./DocumentosProfesionales";

// =====================================
// TIPOS
// =====================================

interface PerfilProfesional {
  id_psicologo: string;
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  fecha_inicio_profesional: string | null;
  fecha_ingreso_centro: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  curriculum_path: string | null;
  activo: boolean;
  fecha_registro: string;
  fecha_modificacion: string | null;
}

interface RespuestaPerfil {
  success: boolean;
  message?: string;
  tiene_perfil?: boolean;
  perfil?: PerfilProfesional | null;
}

interface Formulario {
  numero_colegiatura: string;
  especialidad: string;
  numero_rne: string;
  fecha_inicio_profesional: string;
  formacion_academica: string;
  descripcion_profesional: string;
}

interface Props {
  token: string;
  onVolver: () => void;
}

// =====================================
// VALORES INICIALES
// =====================================

const formularioInicial: Formulario = {
  numero_colegiatura: "",
  especialidad: "",
  numero_rne: "",
  fecha_inicio_profesional: "",
  formacion_academica: "",
  descripcion_profesional: ""
};

// =====================================
// FUNCIONES AUXILIARES
// =====================================

function prepararFormulario(
  perfil: PerfilProfesional
): Formulario {
  return {
    numero_colegiatura:
      perfil.numero_colegiatura ?? "",
    especialidad:
      perfil.especialidad ?? "",
    numero_rne:
      perfil.numero_rne ?? "",
    fecha_inicio_profesional:
      perfil.fecha_inicio_profesional?.slice(0, 10) ?? "",
    formacion_academica:
      perfil.formacion_academica ?? "",
    descripcion_profesional:
      perfil.descripcion_profesional ?? ""
  };
}

function mostrarDato(
  valor: string | null | undefined
): string {
  return valor?.trim() || "No registrado";
}

function mostrarFecha(
  valor: string | null | undefined
): string {
  if (!valor) return "No registrada";

  const [anio, mes, dia] =
    valor.slice(0, 10).split("-");

  return anio && mes && dia
    ? `${dia}/${mes}/${anio}`
    : "No disponible";
}

function mostrarFechaHora(
  valor: string | null | undefined
): string {
  if (!valor) return "Sin modificaciones";

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(fecha);
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function MiPerfilProfesional({
  token,
  onVolver
}: Props) {

  const [perfil, setPerfil] =
    useState<PerfilProfesional | null>(null);

  const [formulario, setFormulario] =
    useState<Formulario>(formularioInicial);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState(false);

  const [errorCarga, setErrorCarga] = useState("");
  const [errorGuardado, setErrorGuardado] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [recarga, setRecarga] = useState(0);

  // =====================================
  // CONSULTAR PERFIL
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarPerfil() {
      setCargando(true);
      setErrorCarga("");

      try {
        const respuesta = await fetch(
          "/api/psicologos/mi-perfil",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaPerfil =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true
        ) {
          throw new Error(
            datos.message ||
            "No se pudo consultar tu perfil profesional."
          );
        }

        if (controlador.signal.aborted) return;

        const perfilRecibido = datos.perfil ?? null;

        setPerfil(perfilRecibido);

        setFormulario(
          perfilRecibido
            ? prepararFormulario(perfilRecibido)
            : { ...formularioInicial }
        );

        setEditando(false);

      } catch (error) {
        if (controlador.signal.aborted) return;

        setErrorCarga(
          error instanceof Error
            ? error.message
            : "No se pudo cargar el perfil."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarPerfil();

    return () => controlador.abort();

  }, [token, recarga]);

  // =====================================
  // FORMULARIO
  // =====================================

  function actualizarCampo(
    campo: keyof Formulario,
    valor: string
  ) {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor
    }));

    setErrorGuardado("");
  }

  function cancelarEdicion() {
    if (guardando || !perfil) return;

    setFormulario(prepararFormulario(perfil));
    setEditando(false);
    setErrorGuardado("");
  }

  // =====================================
  // GUARDAR PERFIL
  // =====================================

  async function guardarPerfil(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (guardando || perfil?.activo) return;

    const colegiatura =
      formulario.numero_colegiatura.trim();

    if (
      colegiatura.length < 3 ||
      colegiatura.length > 20
    ) {
      setErrorGuardado(
        "La colegiatura debe tener entre 3 y 20 caracteres."
      );
      return;
    }

    setGuardando(true);
    setErrorGuardado("");
    setMensaje("");

    try {
      const metodo = perfil ? "PUT" : "POST";

      const respuesta = await fetch(
        "/api/psicologos/mi-perfil",
        {
          method: metodo,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            numero_colegiatura: colegiatura,

            especialidad:
              formulario.especialidad.trim() || null,

            numero_rne:
              formulario.numero_rne.trim() || null,

            fecha_inicio_profesional:
              formulario.fecha_inicio_profesional || null,

            formacion_academica:
              formulario.formacion_academica.trim() || null,

            descripcion_profesional:
              formulario.descripcion_profesional.trim() || null
          })
        }
      );

      const datos: RespuestaPerfil =
        await respuesta.json();

      if (
        !respuesta.ok ||
        datos.success !== true ||
        !datos.perfil
      ) {
        throw new Error(
          datos.message ||
          "No se pudo guardar la información."
        );
      }

      setPerfil(datos.perfil);
      setFormulario(
        prepararFormulario(datos.perfil)
      );

      setEditando(false);

      setMensaje(
        perfil
          ? "Información profesional actualizada correctamente."
          : "Perfil profesional creado correctamente. Aún debe ser revisado por administración."
      );

    } catch (error) {
      setErrorGuardado(
        error instanceof Error
          ? error.message
          : "Error al guardar los datos."
      );
    } finally {
      setGuardando(false);
    }
  }

  // =====================================
  // DATOS PARA MOSTRAR
  // =====================================

  const mostrarFormulario =
    !perfil || editando;

  const datosProfesionales = perfil ? [
    {
      etiqueta: "Número de colegiatura",
      valor: perfil.numero_colegiatura
    },
    {
      etiqueta: "Especialidad",
      valor: perfil.especialidad
    },
    {
      etiqueta: "Registro RNE",
      valor: perfil.numero_rne
    },
    {
      etiqueta: "Inicio profesional",
      valor: mostrarFecha(
        perfil.fecha_inicio_profesional
      )
    },
    {
      etiqueta: "Ingreso al centro",
      valor: mostrarFecha(
        perfil.fecha_ingreso_centro
      )
    }
  ] : [];

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="ppro-contenedor">

      <button
        type="button"
        className="ppro-volver"
        onClick={onVolver}
        disabled={guardando}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="ppro-encabezado">
        <div>
          <span className="ppro-etiqueta">
            PSICÓLOGO
          </span>

          <h2>Mi perfil profesional</h2>

          <p>
            Administra tu información profesional
            y consulta tu estado de habilitación.
          </p>
        </div>

        {perfil && !editando && !perfil.activo && (
          <button
            type="button"
            className="ppro-principal"
            onClick={() => {
              setEditando(true);
              setErrorGuardado("");
              setMensaje("");
            }}
          >
            Editar información
          </button>
        )}
      </div>

      {/* MENSAJES */}

      {mensaje && (
        <div className="ppro-exito" role="status">
          {mensaje}
        </div>
      )}

      {errorCarga && (
        <div className="ppro-error" role="alert">
          {errorCarga}
        </div>
      )}

      {errorGuardado && (
        <div className="ppro-error" role="alert">
          {errorGuardado}
        </div>
      )}

      {cargando ? (
        <div className="ppro-tarjeta ppro-vacio">
          <h3>Consultando perfil...</h3>
          <p>Recuperando tu información profesional.</p>
        </div>

      ) : errorCarga ? (
        <div className="ppro-tarjeta ppro-vacio">
          <h3>No se pudo cargar el perfil</h3>

          <button
            type="button"
            className="ppro-secundario"
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : (
        <>
          {/* ESTADO PROFESIONAL */}

          <div className="ppro-tarjeta">
            <div className="ppro-identidad">

              <div className="ppro-foto">
                {perfil?.foto_perfil_url ? (
                  <img
                    src={perfil.foto_perfil_url}
                    alt="Mi fotografía profesional"
                  />
                ) : (
                  <span>🧠</span>
                )}
              </div>

              <div className="ppro-identidad-texto">
                <span className="ppro-etiqueta">
                  PERFIL PROFESIONAL
                </span>

                <h3>
                  {perfil?.especialidad ||
                    "Información profesional"}
                </h3>

                <p>
                  {perfil
                    ? `Colegiatura: ${perfil.numero_colegiatura}`
                    : "Todavía no has completado tus credenciales."}
                </p>
              </div>

              <span
                className={
                  perfil?.activo
                    ? "ppro-estado activo"
                    : "ppro-estado inactivo"
                }
              >
                {perfil?.activo
                  ? "Activo"
                  : perfil
                    ? "Inactivo"
                    : "Sin registrar"}
              </span>
            </div>

            <div className="ppro-aviso">
              {perfil?.activo
                ? "Tu perfil profesional está habilitado. Los cambios de credenciales requieren revisión administrativa."
                : perfil
                  ? "Tu perfil profesional está inactivo. Completa la información y los documentos necesarios para que administración pueda revisarlo."
                  : "Ya tienes el rol Psicólogo. Completa este formulario para crear tu perfil profesional. Se registrará inicialmente como inactivo."}
            </div>
          </div>

          {/* CREAR O EDITAR */}

          {mostrarFormulario ? (
            <form
              className="ppro-tarjeta"
              onSubmit={(evento) =>
                void guardarPerfil(evento)
              }
            >
              <h3>
                {perfil
                  ? "Editar datos profesionales"
                  : "Registrar datos profesionales"}
              </h3>

              <div className="ppro-formulario">

                <div className="ppro-campo">
                  <label htmlFor="ppro-colegiatura">
                    Número de colegiatura *
                  </label>

                  <input
                    id="ppro-colegiatura"
                    type="text"
                    value={formulario.numero_colegiatura}
                    onChange={(e) =>
                      actualizarCampo(
                        "numero_colegiatura",
                        e.target.value
                      )
                    }
                    minLength={3}
                    maxLength={20}
                    placeholder="N.º de colegiatura"
                    required
                    disabled={guardando}
                  />
                </div>

                <div className="ppro-campo">
                  <label htmlFor="ppro-especialidad">
                    Especialidad
                  </label>

                  <input
                    id="ppro-especialidad"
                    type="text"
                    value={formulario.especialidad}
                    onChange={(e) =>
                      actualizarCampo(
                        "especialidad",
                        e.target.value
                      )
                    }
                    maxLength={100}
                    placeholder="Ej. Psicología clínica"
                    disabled={guardando}
                  />
                </div>

                <div className="ppro-campo">
                  <label htmlFor="ppro-rne">
                    Registro RNE
                  </label>

                  <input
                    id="ppro-rne"
                    type="text"
                    value={formulario.numero_rne}
                    onChange={(e) =>
                      actualizarCampo(
                        "numero_rne",
                        e.target.value
                      )
                    }
                    maxLength={20}
                    placeholder="Cuando corresponda"
                    disabled={guardando}
                  />
                </div>

                <div className="ppro-campo">
                  <label htmlFor="ppro-inicio">
                    Fecha de inicio profesional
                  </label>

                  <input
                    id="ppro-inicio"
                    type="date"
                    value={
                      formulario.fecha_inicio_profesional
                    }
                    onChange={(e) =>
                      actualizarCampo(
                        "fecha_inicio_profesional",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                  />
                </div>

                <div className="ppro-campo completo">
                  <label htmlFor="ppro-formacion">
                    Formación académica
                  </label>

                  <textarea
                    id="ppro-formacion"
                    rows={5}
                    value={formulario.formacion_academica}
                    onChange={(e) =>
                      actualizarCampo(
                        "formacion_academica",
                        e.target.value
                      )
                    }
                    maxLength={2000}
                    placeholder="Describe tus estudios, títulos y formación complementaria."
                    disabled={guardando}
                  />
                </div>

                <div className="ppro-campo completo">
                  <label htmlFor="ppro-descripcion">
                    Presentación profesional
                  </label>

                  <textarea
                    id="ppro-descripcion"
                    rows={5}
                    value={
                      formulario.descripcion_profesional
                    }
                    onChange={(e) =>
                      actualizarCampo(
                        "descripcion_profesional",
                        e.target.value
                      )
                    }
                    maxLength={2000}
                    placeholder="Describe tu experiencia, enfoque de atención y trayectoria profesional."
                    disabled={guardando}
                  />
                </div>

              </div>

              <p className="ppro-nota">
                Los datos personales como DNI,
                nombres y correo se actualizan
                desde Mi perfil personal.
              </p>

              <div className="ppro-acciones">
                {perfil && (
                  <button
                    type="button"
                    className="ppro-secundario"
                    onClick={cancelarEdicion}
                    disabled={guardando}
                  >
                    Cancelar
                  </button>
                )}

                <button
                  type="submit"
                  className="ppro-principal"
                  disabled={guardando}
                >
                  {guardando
                    ? "Guardando..."
                    : perfil
                      ? "Guardar cambios"
                      : "Crear perfil profesional"}
                </button>
              </div>
            </form>

          ) : perfil ? (
            <>
              {/* INFORMACIÓN PROFESIONAL */}

              <div className="ppro-tarjeta">
                <h3>Información profesional</h3>

                <div className="ppro-grid-datos">
                  {datosProfesionales.map((dato) => (
                    <div
                      className="ppro-dato"
                      key={dato.etiqueta}
                    >
                      <span>{dato.etiqueta}</span>
                      <strong>
                        {mostrarDato(dato.valor)}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ppro-tarjeta">
                <h3>Formación académica</h3>

                <p className="ppro-parrafo">
                  {mostrarDato(
                    perfil.formacion_academica
                  )}
                </p>

                <h3 className="ppro-subseccion">
                  Presentación profesional
                </h3>

                <p className="ppro-parrafo">
                  {mostrarDato(
                    perfil.descripcion_profesional
                  )}
                </p>
              </div>
            </>
          ) : null}

          {/* DOCUMENTOS */}

          
            {perfil && (
            <DocumentosProfesionales
                token={token}
                perfil={perfil}
                onActualizado={() =>
                setRecarga((actual) => actual + 1)
                }
            />
            )}


          {/* FECHAS */}

          {perfil && (
            <div className="ppro-tarjeta">
              <h3>Información del registro</h3>

              <div className="ppro-grid-datos">
                <div className="ppro-dato">
                  <span>Fecha de creación</span>

                  <strong>
                    {mostrarFechaHora(
                      perfil.fecha_registro
                    )}
                  </strong>
                </div>

                <div className="ppro-dato">
                  <span>Última modificación</span>

                  <strong>
                    {mostrarFechaHora(
                      perfil.fecha_modificacion
                    )}
                  </strong>
                </div>
              </div>
            </div>
          )}

        </>
      )}
    </section>
  );
}
