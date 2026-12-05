
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./GestionHorarios.css";

interface Psicologo {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  activo: boolean;
}

interface Horario {
  id_horario: string;
  id_psicologo: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  modalidad: "presencial" | "virtual";
  activo: boolean;
}

interface Bloqueo {
  id_bloqueo: string;
  id_psicologo: string;
  fecha_inicio: string;
  hora_inicio: string;
  fecha_fin: string;
  hora_fin: string;
  tipo_bloqueo: string;
  motivo: string | null;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  psicologos?: Psicologo[];
  horarios?: Horario[];
  bloqueos?: Bloqueo[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Pestana = "horarios" | "bloqueos";
type Modalidad = "presencial" | "virtual";

interface FormularioHorario {
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: Modalidad;
}

interface FormularioBloqueo {
  fecha_inicio: string;
  hora_inicio: string;
  fecha_fin: string;
  hora_fin: string;
  tipo_bloqueo: string;
  motivo: string;
}

const diasSemana: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo"
};

const tiposBloqueo = [
  "vacaciones",
  "permiso",
  "descanso",
  "reunion",
  "otro"
];

const horarioInicial: FormularioHorario = {
  dia_semana: "1",
  hora_inicio: "09:00",
  hora_fin: "13:00",
  modalidad: "presencial"
};

const bloqueoInicial: FormularioBloqueo = {
  fecha_inicio: "",
  hora_inicio: "09:00",
  fecha_fin: "",
  hora_fin: "13:00",
  tipo_bloqueo: "vacaciones",
  motivo: ""
};

function mostrarFecha(fecha: string) {
  const [anio, mes, dia] =
    fecha.slice(0, 10).split("-");

  return anio && mes && dia
    ? `${dia}/${mes}/${anio}`
    : fecha;
}

function mostrarHora(hora: string) {
  return hora.slice(0, 5);
}

function mostrarModalidad(modalidad: string) {
  return modalidad === "presencial"
    ? "Presencial"
    : modalidad === "virtual"
      ? "Virtual"
      : modalidad;
}

async function consultarAPI<T extends RespuestaAPI>(
  url: string,
  token: string,
  opciones: RequestInit = {}
): Promise<T> {
  const respuesta = await fetch(url, {
    ...opciones,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opciones.body
        ? { "Content-Type": "application/json" }
        : {}),
      ...opciones.headers
    },
    cache: "no-store"
  });

  const datos = (await respuesta.json()) as T;

  if (!respuesta.ok || datos.success !== true) {
    throw new Error(
      datos.message ||
      `Error en la solicitud (${respuesta.status})`
    );
  }

  return datos;
}

export default function GestionHorarios({
  token,
  onVolver
}: Props) {
  const [psicologos, setPsicologos] =
    useState<Psicologo[]>([]);

  const [idPsicologo, setIdPsicologo] =
    useState("");

  const [pestana, setPestana] =
    useState<Pestana>("horarios");

  const [horarios, setHorarios] =
    useState<Horario[]>([]);

  const [bloqueos, setBloqueos] =
    useState<Bloqueo[]>([]);

  const [cargandoPsicologos, setCargandoPsicologos] =
    useState(true);

  const [cargandoDatos, setCargandoDatos] =
    useState(false);

  const [guardando, setGuardando] =
    useState(false);

  const [error, setError] = useState("");
  const [errorFormulario, setErrorFormulario] =
    useState("");
  const [aviso, setAviso] = useState("");
  const [recarga, setRecarga] = useState(0);

  const [mostrarHorario, setMostrarHorario] =
    useState(false);

  const [idEditando, setIdEditando] =
    useState<string | null>(null);

  const [formHorario, setFormHorario] =
    useState<FormularioHorario>({
      ...horarioInicial
    });

  const [mostrarBloqueo, setMostrarBloqueo] =
    useState(false);

  const [formBloqueo, setFormBloqueo] =
    useState<FormularioBloqueo>({
      ...bloqueoInicial
    });

  const [agendaRevisada, setAgendaRevisada] =
    useState(false);

  const psicologoSeleccionado = psicologos.find(
    (psicologo) =>
      psicologo.id_psicologo === idPsicologo
  );

  // =======================================
  // LISTAR PSICÓLOGOS ADMINISTRATIVOS
  // =======================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargar() {
      try {
        setCargandoPsicologos(true);

        const datos = await consultarAPI<RespuestaAPI>(
          "/api/psicologos/administracion",
          token,
          { signal: controlador.signal }
        );

        if (!Array.isArray(datos.psicologos)) {
          throw new Error(
            "La API no devolvió la lista de psicólogos."
          );
        }

        if (!controlador.signal.aborted) {
          setPsicologos(datos.psicologos);

          setIdPsicologo((actual) =>
            actual ||
            datos.psicologos?.[0]?.id_psicologo ||
            ""
          );
        }

      } catch (err) {
        if (!controlador.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Error al consultar psicólogos."
          );
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargandoPsicologos(false);
        }
      }
    }

    void cargar();

    return () => controlador.abort();
  }, [token]);

  // =======================================
  // LISTAR HORARIOS Y BLOQUEOS
  // =======================================

  useEffect(() => {
    if (!idPsicologo) {
      setHorarios([]);
      setBloqueos([]);
      setCargandoDatos(false);
      return;
    }

    const controlador = new AbortController();

    async function cargarConfiguracion() {
      setCargandoDatos(true);
      setError("");

      try {
        const id = encodeURIComponent(idPsicologo);

        const [respuestaHorarios, respuestaBloqueos] =
          await Promise.all([
            consultarAPI<RespuestaAPI>(
              `/api/horarios/admin/psicologo/${id}`,
              token,
              { signal: controlador.signal }
            ),

            consultarAPI<RespuestaAPI>(
              `/api/bloqueos/psicologo/${id}`,
              token,
              { signal: controlador.signal }
            )
          ]);

        if (
          !Array.isArray(respuestaHorarios.horarios) ||
          !Array.isArray(respuestaBloqueos.bloqueos)
        ) {
          throw new Error(
            "La API devolvió una estructura inesperada."
          );
        }

        if (!controlador.signal.aborted) {
          setHorarios(respuestaHorarios.horarios);
          setBloqueos(respuestaBloqueos.bloqueos);
        }

      } catch (err) {
        if (!controlador.signal.aborted) {
          setHorarios([]);
          setBloqueos([]);

          setError(
            err instanceof Error
              ? err.message
              : "Error al cargar la disponibilidad."
          );
        }

      } finally {
        if (!controlador.signal.aborted) {
          setCargandoDatos(false);
        }
      }
    }

    void cargarConfiguracion();

    return () => controlador.abort();

  }, [idPsicologo, token, recarga]);

  // =======================================
  // NAVEGACIÓN Y FORMULARIOS
  // =======================================

  function cambiarPsicologo(id: string) {
    setIdPsicologo(id);
    setMostrarHorario(false);
    setMostrarBloqueo(false);
    setIdEditando(null);
    setErrorFormulario("");
    setAviso("");
  }

  function cambiarPestana(nueva: Pestana) {
    setPestana(nueva);
    setMostrarHorario(false);
    setMostrarBloqueo(false);
    setErrorFormulario("");
    setAviso("");
  }

  function nuevoHorario() {
    setIdEditando(null);
    setFormHorario({ ...horarioInicial });
    setErrorFormulario("");
    setAviso("");
    setMostrarHorario(true);
  }

  function editarHorario(horario: Horario) {
    setIdEditando(horario.id_horario);

    setFormHorario({
      dia_semana: String(horario.dia_semana),
      hora_inicio: mostrarHora(horario.hora_inicio),
      hora_fin: mostrarHora(horario.hora_fin),
      modalidad: horario.modalidad
    });

    setErrorFormulario("");
    setAviso("");
    setMostrarHorario(true);
  }

  function nuevoBloqueo() {
    setFormBloqueo({ ...bloqueoInicial });
    setAgendaRevisada(false);
    setErrorFormulario("");
    setAviso("");
    setMostrarBloqueo(true);
  }

  function actualizarHorario(
    campo: keyof FormularioHorario,
    valor: string
  ) {
    setFormHorario((actual) => ({
      ...actual,
      [campo]: valor
    }));
  }

  function actualizarBloqueo(
    campo: keyof FormularioBloqueo,
    valor: string
  ) {
    setFormBloqueo((actual) => ({
      ...actual,
      [campo]: valor
    }));
  }

  // =======================================
  // REGISTRAR O EDITAR HORARIO
  // =======================================

  async function guardarHorario(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (!idPsicologo) return;

    const dia = Number(formHorario.dia_semana);

    if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
      setErrorFormulario("Selecciona un día válido.");
      return;
    }

    if (
      !formHorario.hora_inicio ||
      !formHorario.hora_fin ||
      formHorario.hora_fin <= formHorario.hora_inicio
    ) {
      setErrorFormulario(
        "La hora final debe ser posterior a la inicial."
      );
      return;
    }

    setGuardando(true);
    setErrorFormulario("");

    try {
      const esEdicion = idEditando !== null;

      const url = esEdicion
        ? `/api/horarios/${encodeURIComponent(idEditando)}`
        : "/api/horarios";

      await consultarAPI<RespuestaAPI>(url, token, {
        method: esEdicion ? "PATCH" : "POST",
        body: JSON.stringify({
          ...(!esEdicion
            ? { id_psicologo: idPsicologo }
            : {}),
          dia_semana: dia,
          hora_inicio: formHorario.hora_inicio,
          hora_fin: formHorario.hora_fin,
          modalidad: formHorario.modalidad
        })
      });

      setAviso(
        esEdicion
          ? "Horario actualizado correctamente."
          : "Horario registrado correctamente."
      );

      setMostrarHorario(false);
      setIdEditando(null);
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorFormulario(
        err instanceof Error
          ? err.message
          : "No se pudo guardar el horario."
      );
    } finally {
      setGuardando(false);
    }
  }

  // =======================================
  // ACTIVAR / DESACTIVAR HORARIO
  // =======================================

  async function cambiarEstadoHorario(horario: Horario) {
    if (guardando) return;

    const nuevoEstado = !horario.activo;

    const confirmado = window.confirm(
      nuevoEstado
        ? "¿Activar este horario semanal?"
        : "¿Desactivar este horario semanal? No se eliminarán las citas ya registradas."
    );

    if (!confirmado) return;

    setGuardando(true);
    setError("");

    try {
      await consultarAPI<RespuestaAPI>(
        `/api/horarios/${encodeURIComponent(
          horario.id_horario
        )}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({
            activo: nuevoEstado
          })
        }
      );

      setAviso(
        nuevoEstado
          ? "Horario activado correctamente."
          : "Horario desactivado correctamente."
      );

      setRecarga((valor) => valor + 1);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado."
      );
    } finally {
      setGuardando(false);
    }
  }

  // =======================================
  // REGISTRAR BLOQUEO
  // =======================================

  async function guardarBloqueo(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (!idPsicologo) return;

    const inicio =
      `${formBloqueo.fecha_inicio}T${formBloqueo.hora_inicio}`;

    const fin =
      `${formBloqueo.fecha_fin}T${formBloqueo.hora_fin}`;

    if (
      !formBloqueo.fecha_inicio ||
      !formBloqueo.fecha_fin ||
      !formBloqueo.hora_inicio ||
      !formBloqueo.hora_fin ||
      fin <= inicio
    ) {
      setErrorFormulario(
        "El fin del bloqueo debe ser posterior al inicio."
      );
      return;
    }

    if (!agendaRevisada) {
      setErrorFormulario(
        "Debes revisar la agenda antes de registrar un bloqueo."
      );
      return;
    }

    setGuardando(true);
    setErrorFormulario("");

    try {
      await consultarAPI<RespuestaAPI>(
        "/api/bloqueos",
        token,
        {
          method: "POST",
          body: JSON.stringify({
            id_psicologo: idPsicologo,
            fecha_inicio: formBloqueo.fecha_inicio,
            hora_inicio: formBloqueo.hora_inicio,
            fecha_fin: formBloqueo.fecha_fin,
            hora_fin: formBloqueo.hora_fin,
            tipo_bloqueo: formBloqueo.tipo_bloqueo,
            motivo: formBloqueo.motivo.trim()
          })
        }
      );

      setAviso(
        "Bloqueo registrado correctamente. " +
        "Las citas existentes no se cancelan automáticamente."
      );

      setMostrarBloqueo(false);
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorFormulario(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el bloqueo."
      );
    } finally {
      setGuardando(false);
    }
  }

  // =======================================
  // INTERFAZ
  // =======================================

  return (
    <section className="adminhor-contenedor">
      <button
        type="button"
        className="adminhor-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="adminhor-encabezado">
        <div>
          <span className="adminhor-etiqueta">
            ADMINISTRACIÓN
          </span>

          <h2>Horarios y bloqueos</h2>

          <p>
            Configura la disponibilidad semanal
            y las ausencias de los profesionales.
          </p>
        </div>

        <button
          type="button"
          className="adminhor-secundario"
          disabled={cargandoDatos || guardando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {aviso && (
        <div className="adminhor-exito" role="status">
          {aviso}
        </div>
      )}

      {error && (
        <div className="adminhor-error" role="alert">
          {error}
        </div>
      )}

      {/* SELECTOR DE PROFESIONAL */}

      <div className="adminhor-selector">
        <label htmlFor="adminhor-psicologo">
          Seleccionar psicólogo
        </label>

        <select
          id="adminhor-psicologo"
          value={idPsicologo}
          onChange={(e) =>
            cambiarPsicologo(e.target.value)
          }
          disabled={cargandoPsicologos || guardando}
        >
          {psicologos.length === 0 && (
            <option value="">
              No hay profesionales registrados
            </option>
          )}

          {psicologos.map((psicologo) => (
            <option
              key={psicologo.id_psicologo}
              value={psicologo.id_psicologo}
            >
              {[
                psicologo.nombres,
                psicologo.apellido_paterno
              ].join(" ")}
              {" — "}
              {psicologo.activo
                ? "Activo"
                : "Inactivo"}
            </option>
          ))}
        </select>

        {psicologoSeleccionado && (
          <p className="adminhor-ayuda">
            {psicologoSeleccionado.activo
              ? "Profesional activo."
              : "Profesional inactivo: sus horarios no se ofrecen públicamente para reservas."}
          </p>
        )}
      </div>

      {/* PESTAÑAS */}

      <div className="adminhor-pestanas">
        <button
          type="button"
          className={
            pestana === "horarios"
              ? "adminhor-pestana activa"
              : "adminhor-pestana"
          }
          onClick={() => cambiarPestana("horarios")}
          disabled={guardando}
        >
          Horarios semanales
        </button>

        <button
          type="button"
          className={
            pestana === "bloqueos"
              ? "adminhor-pestana activa"
              : "adminhor-pestana"
          }
          onClick={() => cambiarPestana("bloqueos")}
          disabled={guardando}
        >
          Bloqueos excepcionales
        </button>
      </div>

      {/* HORARIOS SEMANALES */}

      {pestana === "horarios" && (
        <>
          <div className="adminhor-seccion-header">
            <div>
              <h3>Horarios habituales</h3>
              <p>
                Configura los turnos recurrentes
                del profesional seleccionado.
              </p>
            </div>

            <button
              type="button"
              className="adminhor-principal"
              disabled={!idPsicologo || guardando}
              onClick={nuevoHorario}
            >
              + Nuevo horario
            </button>
          </div>

          {mostrarHorario && (
            <form
              className="adminhor-formulario"
              onSubmit={(e) =>
                void guardarHorario(e)
              }
            >
              <h3>
                {idEditando
                  ? "Editar horario"
                  : "Registrar horario"}
              </h3>

              <div className="adminhor-campos">
                <label>
                  Día de la semana
                  <select
                    value={formHorario.dia_semana}
                    onChange={(e) =>
                      actualizarHorario(
                        "dia_semana",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                  >
                    {Object.entries(diasSemana).map(
                      ([numero, nombre]) => (
                        <option
                          key={numero}
                          value={numero}
                        >
                          {nombre}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label>
                  Hora de inicio
                  <input
                    type="time"
                    value={formHorario.hora_inicio}
                    onChange={(e) =>
                      actualizarHorario(
                        "hora_inicio",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Hora de fin
                  <input
                    type="time"
                    value={formHorario.hora_fin}
                    onChange={(e) =>
                      actualizarHorario(
                        "hora_fin",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Modalidad
                  <select
                    value={formHorario.modalidad}
                    onChange={(e) =>
                      actualizarHorario(
                        "modalidad",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                  >
                    <option value="presencial">
                      Presencial
                    </option>

                    <option value="virtual">
                      Virtual
                    </option>
                  </select>
                </label>
              </div>

              {errorFormulario && (
                <div
                  className="adminhor-error"
                  role="alert"
                >
                  {errorFormulario}
                </div>
              )}

              <div className="adminhor-acciones">
                <button
                  type="button"
                  className="adminhor-secundario"
                  disabled={guardando}
                  onClick={() => {
                    setMostrarHorario(false);
                    setErrorFormulario("");
                  }}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="adminhor-principal"
                  disabled={guardando}
                >
                  {guardando
                    ? "Guardando..."
                    : "Guardar horario"}
                </button>
              </div>
            </form>
          )}

          {cargandoDatos ? (
            <div className="adminhor-vacio">
              Consultando horarios...
            </div>
          ) : horarios.length === 0 ? (
            <div className="adminhor-vacio">
              No existen horarios registrados
              para este profesional.
            </div>
          ) : (
            <div className="adminhor-listado">
              {horarios.map((horario) => (
                <article
                  key={horario.id_horario}
                  className="adminhor-tarjeta"
                >
                  <div className="adminhor-tarjeta-header">
                    <div>
                      <span className="adminhor-etiqueta">
                        HORARIO SEMANAL
                      </span>

                      <h3>
                        {diasSemana[horario.dia_semana] ||
                          "Día no disponible"}
                      </h3>
                    </div>

                    <span
                      className={
                        horario.activo
                          ? "adminhor-estado activo"
                          : "adminhor-estado inactivo"
                      }
                    >
                      {horario.activo
                        ? "Activo"
                        : "Inactivo"}
                    </span>
                  </div>

                  <div className="adminhor-detalles">
                    <div>
                      <span>Horario</span>
                      <strong>
                        {mostrarHora(
                          horario.hora_inicio
                        )}
                        {" - "}
                        {mostrarHora(
                          horario.hora_fin
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>Modalidad</span>
                      <strong>
                        {mostrarModalidad(
                          horario.modalidad
                        )}
                      </strong>
                    </div>
                  </div>

                  <div className="adminhor-acciones">
                    <button
                      type="button"
                      className="adminhor-secundario"
                      disabled={guardando}
                      onClick={() =>
                        editarHorario(horario)
                      }
                    >
                      Editar
                    </button>

                    <button
                      type="button"
                      className={
                        horario.activo
                          ? "adminhor-peligro"
                          : "adminhor-principal"
                      }
                      disabled={guardando}
                      onClick={() =>
                        void cambiarEstadoHorario(
                          horario
                        )
                      }
                    >
                      {horario.activo
                        ? "Desactivar"
                        : "Activar"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* BLOQUEOS EXCEPCIONALES */}

      {pestana === "bloqueos" && (
        <>
          <div className="adminhor-seccion-header">
            <div>
              <h3>Bloqueos de disponibilidad</h3>
              <p>
                Registra vacaciones, permisos
                y otras ausencias.
              </p>
            </div>

            <button
              type="button"
              className="adminhor-principal"
              disabled={!idPsicologo || guardando}
              onClick={nuevoBloqueo}
            >
              + Nuevo bloqueo
            </button>
          </div>

          {mostrarBloqueo && (
            <form
              className="adminhor-formulario"
              onSubmit={(e) =>
                void guardarBloqueo(e)
              }
            >
              <h3>Registrar bloqueo</h3>

              <div className="adminhor-campos">
                <label>
                  Fecha de inicio
                  <input
                    type="date"
                    value={formBloqueo.fecha_inicio}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "fecha_inicio",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Hora de inicio
                  <input
                    type="time"
                    value={formBloqueo.hora_inicio}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "hora_inicio",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Fecha de fin
                  <input
                    type="date"
                    value={formBloqueo.fecha_fin}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "fecha_fin",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Hora de fin
                  <input
                    type="time"
                    value={formBloqueo.hora_fin}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "hora_fin",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </label>

                <label>
                  Tipo de bloqueo
                  <select
                    value={formBloqueo.tipo_bloqueo}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "tipo_bloqueo",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                  >
                    {tiposBloqueo.map((tipo) => (
                      <option
                        key={tipo}
                        value={tipo}
                      >
                        {tipo === "reunion"
                          ? "Reunión"
                          : tipo.charAt(0).toUpperCase() +
                            tipo.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="adminhor-campo-ancho">
                  Motivo (opcional)
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={formBloqueo.motivo}
                    onChange={(e) =>
                      actualizarBloqueo(
                        "motivo",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                    placeholder="Motivo administrativo del bloqueo"
                  />
                </label>
              </div>

              <div className="adminhor-advertencia">
                Antes de registrar un bloqueo,
                comprueba la agenda del profesional.
                El bloqueo no cancela ni reprograma
                automáticamente las citas existentes.
              </div>

              <label className="adminhor-confirmacion">
                <input
                  type="checkbox"
                  checked={agendaRevisada}
                  onChange={(e) =>
                    setAgendaRevisada(
                      e.target.checked
                    )
                  }
                  disabled={guardando}
                />

                He revisado las citas existentes
                que podrían verse afectadas.
              </label>

              {errorFormulario && (
                <div
                  className="adminhor-error"
                  role="alert"
                >
                  {errorFormulario}
                </div>
              )}

              <div className="adminhor-acciones">
                <button
                  type="button"
                  className="adminhor-secundario"
                  disabled={guardando}
                  onClick={() => {
                    setMostrarBloqueo(false);
                    setErrorFormulario("");
                  }}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="adminhor-principal"
                  disabled={
                    guardando || !agendaRevisada
                  }
                >
                  {guardando
                    ? "Registrando..."
                    : "Registrar bloqueo"}
                </button>
              </div>
            </form>
          )}

          {cargandoDatos ? (
            <div className="adminhor-vacio">
              Consultando bloqueos...
            </div>
          ) : bloqueos.length === 0 ? (
            <div className="adminhor-vacio">
              No existen bloqueos registrados
              para este profesional.
            </div>
          ) : (
            <div className="adminhor-listado">
              {bloqueos.map((bloqueo) => (
                <article
                  key={bloqueo.id_bloqueo}
                  className="adminhor-tarjeta"
                >
                  <span className="adminhor-etiqueta">
                    {bloqueo.tipo_bloqueo.toUpperCase()}
                  </span>

                  <h3>
                    {mostrarFecha(
                      bloqueo.fecha_inicio
                    )}
                    {" — "}
                    {mostrarFecha(
                      bloqueo.fecha_fin
                    )}
                  </h3>

                  <div className="adminhor-detalles">
                    <div>
                      <span>Inicio</span>
                      <strong>
                        {mostrarHora(
                          bloqueo.hora_inicio
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>Fin</span>
                      <strong>
                        {mostrarHora(
                          bloqueo.hora_fin
                        )}
                      </strong>
                    </div>
                  </div>

                  <p className="adminhor-motivo">
                    {bloqueo.motivo ||
                      "Sin motivo registrado."}
                  </p>
                </article>
              ))}
            </div>
          )}

          <p className="adminhor-nota">
            Los bloqueos existentes son de solo
            lectura en esta etapa. No tenemos
            habilitado un endpoint para eliminarlos
            o modificarlos.
          </p>
        </>
      )}
    </section>
  );
}
