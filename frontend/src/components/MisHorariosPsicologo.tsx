
import { useEffect, useState } from "react";
import "./MisHorariosPsicologo.css";

// =====================================
// TIPOS
// =====================================

interface Horario {
  id_horario: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  activo: boolean;
}

interface RespuestaHorarios {
  success?: boolean;
  message?: string;
  id_psicologo?: string;
  total?: number;
  horarios?: Horario[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type FiltroEstado =
  | "todos"
  | "activos"
  | "inactivos";

const diasSemana: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo"
};

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

function mostrarModalidad(modalidad: string): string {
  if (modalidad === "presencial") {
    return "Presencial";
  }

  if (modalidad === "virtual") {
    return "Virtual";
  }

  return modalidad;
}

function calcularDuracion(
  horaInicio: string,
  horaFin: string
): string {
  const [hi, mi] = horaInicio
    .slice(0, 5)
    .split(":")
    .map(Number);

  const [hf, mf] = horaFin
    .slice(0, 5)
    .split(":")
    .map(Number);

  const minutos = (hf * 60 + mf) - (hi * 60 + mi);

  if (!Number.isFinite(minutos) || minutos <= 0) {
    return "No disponible";
  }

  const horas = Math.floor(minutos / 60);
  const restantes = minutos % 60;

  if (horas === 0) {
    return `${restantes} minutos`;
  }

  if (restantes === 0) {
    return `${horas} h`;
  }

  return `${horas} h ${restantes} min`;
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function MisHorariosPsicologo({
  token,
  onVolver
}: Props) {
  const [horarios, setHorarios] =
    useState<Horario[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [recarga, setRecarga] =
    useState(0);

  const [diaFiltro, setDiaFiltro] =
    useState("");

  const [modalidadFiltro, setModalidadFiltro] =
    useState("");

  const [estadoFiltro, setEstadoFiltro] =
    useState<FiltroEstado>("todos");

  // =====================================
  // CONSULTAR HORARIOS DEL PSICÓLOGO
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarHorarios() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/horarios/mis-horarios",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        if (respuesta.status === 401) {
          throw new Error(
            "Tu sesión ha expirado. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para consultar estos horarios."
          );
        }

        if (respuesta.status === 404) {
          throw new Error(
            "No existe un perfil profesional vinculado a tu cuenta."
          );
        }

        const datos: RespuestaHorarios =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.horarios)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar tus horarios."
          );
        }

        if (!controlador.signal.aborted) {
          setHorarios(datos.horarios);
        }

      } catch (err) {
        if (controlador.signal.aborted) {
          return;
        }

        setHorarios([]);

        setError(
          err instanceof Error
            ? err.message
            : "Ocurrió un error al cargar tus horarios."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarHorarios();

    return () => controlador.abort();

  }, [token, recarga]);

  // =====================================
  // ESTADÍSTICAS
  // =====================================

  const activos = horarios.filter(
    (horario) => horario.activo
  ).length;

  const inactivos = horarios.length - activos;

  // =====================================
  // FILTROS
  // =====================================

  const horariosFiltrados = horarios.filter(
    (horario) => {
      const coincideDia =
        diaFiltro === "" ||
        horario.dia_semana === Number(diaFiltro);

      const coincideModalidad =
        modalidadFiltro === "" ||
        horario.modalidad === modalidadFiltro;

      const coincideEstado =
        estadoFiltro === "todos" ||
        (estadoFiltro === "activos" &&
          horario.activo) ||
        (estadoFiltro === "inactivos" &&
          !horario.activo);

      return (
        coincideDia &&
        coincideModalidad &&
        coincideEstado
      );
    }
  );

  function limpiarFiltros() {
    setDiaFiltro("");
    setModalidadFiltro("");
    setEstadoFiltro("todos");
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="mishor-contenedor">

      <button
        type="button"
        className="mishor-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="mishor-encabezado">
        <div>
          <span className="mishor-etiqueta">
            PSICÓLOGO
          </span>

          <h2>Mis horarios</h2>

          <p>
            Consulta tu disponibilidad semanal,
            turnos asignados y modalidades de atención.
          </p>
        </div>

        <button
          type="button"
          className="mishor-actualizar"
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
          disabled={cargando}
        >
          Actualizar
        </button>
      </div>

      {/* INDICADORES */}

      <div className="mishor-resumen">

        <div className="mishor-indicador">
          <span>Horarios registrados</span>
          <strong>{horarios.length}</strong>
        </div>

        <div className="mishor-indicador">
          <span>Turnos activos</span>
          <strong>{activos}</strong>
        </div>

        <div className="mishor-indicador">
          <span>Turnos inactivos</span>
          <strong>{inactivos}</strong>
        </div>

      </div>

      {/* FILTROS */}

      <div className="mishor-filtros">

        <div className="mishor-campo">
          <label htmlFor="mishor-dia">
            Día de la semana
          </label>

          <select
            id="mishor-dia"
            value={diaFiltro}
            onChange={(e) =>
              setDiaFiltro(e.target.value)
            }
          >
            <option value="">
              Todos los días
            </option>

            {Object.entries(diasSemana).map(
              ([numero, nombre]) => (
                <option key={numero} value={numero}>
                  {nombre}
                </option>
              )
            )}
          </select>
        </div>

        <div className="mishor-campo">
          <label htmlFor="mishor-modalidad">
            Modalidad
          </label>

          <select
            id="mishor-modalidad"
            value={modalidadFiltro}
            onChange={(e) =>
              setModalidadFiltro(e.target.value)
            }
          >
            <option value="">
              Todas
            </option>

            <option value="presencial">
              Presencial
            </option>

            <option value="virtual">
              Virtual
            </option>
          </select>
        </div>

        <div className="mishor-campo">
          <label htmlFor="mishor-estado">
            Estado del turno
          </label>

          <select
            id="mishor-estado"
            value={estadoFiltro}
            onChange={(e) =>
              setEstadoFiltro(
                e.target.value as FiltroEstado
              )
            }
          >
            <option value="todos">
              Todos
            </option>

            <option value="activos">
              Activos
            </option>

            <option value="inactivos">
              Inactivos
            </option>
          </select>
        </div>

        <button
          type="button"
          className="mishor-limpiar"
          onClick={limpiarFiltros}
        >
          Limpiar filtros
        </button>
      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="mishor-vacio">
          <h3>Consultando horarios...</h3>

          <p>
            Recuperando tu disponibilidad semanal.
          </p>
        </div>

      ) : error ? (
        <div
          className="mishor-error"
          role="alert"
        >
          <strong>
            No se pudieron cargar tus horarios.
          </strong>

          <p>{error}</p>

          <button
            type="button"
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : horariosFiltrados.length === 0 ? (
        <div className="mishor-vacio">

          <div className="mishor-vacio-icono">
            🕘
          </div>

          <h3>
            {horarios.length === 0
              ? "Todavía no tienes horarios registrados"
              : "No hay horarios con estos filtros"}
          </h3>

          <p>
            {horarios.length === 0
              ? "Los horarios que configure administración aparecerán aquí."
              : "Prueba con otro día, modalidad o estado."}
          </p>
        </div>

      ) : (
        <div className="mishor-listado">

          {horariosFiltrados.map((horario) => (
            <article
              key={horario.id_horario}
              className="mishor-tarjeta"
            >
              <div className="mishor-tarjeta-header">

                <div>
                  <span className="mishor-etiqueta">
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
                      ? "mishor-estado activo"
                      : "mishor-estado inactivo"
                  }
                >
                  {horario.activo
                    ? "Activo"
                    : "Inactivo"}
                </span>

              </div>

              <div className="mishor-detalles">

                <div>
                  <span>Hora de inicio</span>
                  <strong>
                    {mostrarHora(horario.hora_inicio)}
                  </strong>
                </div>

                <div>
                  <span>Hora de fin</span>
                  <strong>
                    {mostrarHora(horario.hora_fin)}
                  </strong>
                </div>

                <div>
                  <span>Duración del turno</span>
                  <strong>
                    {calcularDuracion(
                      horario.hora_inicio,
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

              {!horario.activo && (
                <div className="mishor-aviso-inactivo">
                  Este turno está desactivado.
                  No genera disponibilidad pública.
                </div>
              )}

              <div className="mishor-tarjeta-pie">
                Código de horario: {horario.id_horario}
              </div>

            </article>
          ))}
        </div>
      )}

      <p className="mishor-nota">
        Esta pantalla es de solo lectura.
        Los turnos son administrados por el centro
        psicológico. Un horario activo no garantiza
        disponibilidad para reservas: también se
        verifica que el profesional esté activo
        y que no existan bloqueos ni citas
        superpuestas.
      </p>

    </section>
  );
}
