
import { useEffect, useState } from "react";
import "./MiAgendaPsicologo.css";

// ======================================
// TIPOS
// ======================================

interface CitaPsicologo {
  id_cita: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
  servicio: string;
  paciente: string;
}

interface RespuestaAgenda {
  success?: boolean;
  message?: string;
  id_psicologo?: string;
  total?: number;
  citas?: CitaPsicologo[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

const nombresEstados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "Pendiente de revisión",
  confirmada: "Confirmada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

// ======================================
// FUNCIONES DE FORMATO
// ======================================

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] =
    fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) return fecha;

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

function mostrarModalidad(modalidad: string): string {
  if (modalidad === "presencial") return "Presencial";
  if (modalidad === "virtual") return "Virtual";

  return modalidad;
}

// Obtener fecha y hora actuales de Perú,
// independientemente de la configuración
// del navegador del usuario.

function ahoraEnPeru(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const obtener = (tipo: string) =>
    partes.find(
      (parte) => parte.type === tipo
    )?.value ?? "";

  return (
    `${obtener("year")}-${obtener("month")}-` +
    `${obtener("day")}T${obtener("hour")}:` +
    obtener("minute")
  );
}

function esProxima(cita: CitaPsicologo): boolean {
  const inicio =
    `${cita.fecha_cita.slice(0, 10)}T` +
    cita.hora_inicio.slice(0, 5);

  return (
    inicio >= ahoraEnPeru() &&
    (
      cita.estado_cita === "confirmada" ||
      cita.estado_cita === "pendiente_pago" ||
      cita.estado_cita === "pendiente_revision"
    )
  );
}

// ======================================
// COMPONENTE PRINCIPAL
// ======================================

export default function MiAgendaPsicologo({
  token,
  onVolver
}: Props) {

  const [citas, setCitas] =
    useState<CitaPsicologo[]>([]);

  const [fecha, setFecha] =
    useState("");

  const [estado, setEstado] =
    useState("");

  const [busqueda, setBusqueda] =
    useState("");

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [recarga, setRecarga] =
    useState(0);

  // ======================================
  // CONSULTAR AGENDA
  // ======================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarAgenda() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams();

        if (fecha) {
          parametros.set("fecha", fecha);
        }

        const consulta = parametros.toString();

        const url = consulta
          ? `/api/citas/psicologo/mi-agenda?${consulta}`
          : "/api/citas/psicologo/mi-agenda";

        const respuesta = await fetch(url, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          },
          cache: "no-store",
          signal: controlador.signal
        });

        if (respuesta.status === 401) {
          throw new Error(
            "Tu sesión ha expirado. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos de psicólogo."
          );
        }

        if (respuesta.status === 404) {
          throw new Error(
            "No existe un perfil profesional vinculado a tu cuenta."
          );
        }

        const datos: RespuestaAgenda =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.citas)
        ) {
          throw new Error(
            datos.message ||
            "No se pudo consultar la agenda."
          );
        }

        if (!controlador.signal.aborted) {
          setCitas(datos.citas);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setCitas([]);

        setError(
          err instanceof Error
            ? err.message
            : "Ocurrió un error al consultar la agenda."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarAgenda();

    return () => controlador.abort();

  }, [token, fecha, recarga]);

  // ======================================
  // FILTRAR CITAS
  // ======================================

  const citasFiltradas = citas.filter((cita) => {
    const texto = [
      cita.paciente,
      cita.servicio,
      cita.id_cita
    ].join(" ").toLowerCase();

    const coincideBusqueda = texto.includes(
      busqueda.trim().toLowerCase()
    );

    const coincideEstado =
      estado === "" ||
      cita.estado_cita === estado;

    return coincideBusqueda && coincideEstado;
  });

  // ======================================
  // INDICADORES
  // ======================================

  const confirmadas = citasFiltradas.filter(
    (cita) => cita.estado_cita === "confirmada"
  ).length;

  const proximas = citasFiltradas.filter(
    esProxima
  ).length;

  const finalizadas = citasFiltradas.filter(
    (cita) =>
      cita.estado_cita === "atendida" ||
      cita.estado_cita === "no_asistio"
  ).length;

  function limpiarFiltros() {
    setFecha("");
    setEstado("");
    setBusqueda("");
  }

  // ======================================
  // INTERFAZ
  // ======================================

  return (
    <section className="miagenda-contenedor">

      <button
        type="button"
        className="miagenda-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="miagenda-encabezado">
        <div>
          <span className="miagenda-etiqueta">
            PSICÓLOGO
          </span>

          <h2>Mi agenda psicológica</h2>

          <p>
            Consulta las sesiones que tienes asignadas,
            sus horarios y estados de atención.
          </p>
        </div>

        <button
          type="button"
          className="miagenda-actualizar"
          disabled={cargando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {/* FILTROS */}

      <div className="miagenda-filtros">

        <div className="miagenda-campo">
          <label htmlFor="miagenda-buscar">
            Buscar sesión
          </label>

          <input
            id="miagenda-buscar"
            type="search"
            placeholder="Paciente, servicio o código"
            value={busqueda}
            onChange={(e) =>
              setBusqueda(e.target.value)
            }
          />
        </div>

        <div className="miagenda-campo">
          <label htmlFor="miagenda-fecha">
            Fecha de atención
          </label>

          <input
            id="miagenda-fecha"
            type="date"
            value={fecha}
            onChange={(e) =>
              setFecha(e.target.value)
            }
          />
        </div>

        <div className="miagenda-campo">
          <label htmlFor="miagenda-estado">
            Estado de la cita
          </label>

          <select
            id="miagenda-estado"
            value={estado}
            onChange={(e) =>
              setEstado(e.target.value)
            }
          >
            <option value="">
              Todos los estados
            </option>

            {Object.entries(nombresEstados).map(
              ([valor, nombre]) => (
                <option
                  key={valor}
                  value={valor}
                >
                  {nombre}
                </option>
              )
            )}
          </select>
        </div>

        <button
          type="button"
          className="miagenda-limpiar"
          disabled={cargando}
          onClick={limpiarFiltros}
        >
          Limpiar filtros
        </button>

      </div>

      {/* INDICADORES */}

      <div className="miagenda-resumen">

        <div className="miagenda-indicador">
          <span>Sesiones mostradas</span>
          <strong>
            {citasFiltradas.length}
          </strong>
        </div>

        <div className="miagenda-indicador">
          <span>Próximas</span>
          <strong>{proximas}</strong>
        </div>

        <div className="miagenda-indicador">
          <span>Confirmadas</span>
          <strong>{confirmadas}</strong>
        </div>

        <div className="miagenda-indicador">
          <span>Atendidas e inasistencias</span>
          <strong>{finalizadas}</strong>
        </div>

      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="miagenda-vacio">
          <h3>Consultando agenda...</h3>
          <p>Cargando tus sesiones asignadas.</p>
        </div>

      ) : error ? (
        <div
          className="miagenda-error"
          role="alert"
        >
          <strong>
            No se pudo cargar tu agenda.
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

      ) : citasFiltradas.length === 0 ? (
        <div className="miagenda-vacio">

          <div className="miagenda-icono">
            📅
          </div>

          <h3>
            {citas.length === 0
              ? "Todavía no tienes sesiones registradas"
              : "No se encontraron sesiones"}
          </h3>

          <p>
            {citas.length === 0
              ? "Cuando se registren citas para tu perfil profesional, aparecerán aquí."
              : "No existen citas que coincidan con los filtros seleccionados."}
          </p>

        </div>

      ) : (
        <div className="miagenda-listado">

          {citasFiltradas.map((cita) => (
            <article
              key={cita.id_cita}
              className="miagenda-tarjeta"
            >

              <div className="miagenda-tarjeta-header">

                <div>
                  <span className="miagenda-etiqueta">
                    SESIÓN PSICOLÓGICA
                  </span>

                  <h3>{cita.servicio}</h3>

                  <p>
                    Paciente:{" "}
                    <strong>
                      {cita.paciente}
                    </strong>
                  </p>
                </div>

                <span
                  className={
                    `miagenda-estado estado-${cita.estado_cita}`
                  }
                >
                  {nombresEstados[cita.estado_cita] ??
                    cita.estado_cita}
                </span>

              </div>

              <div className="miagenda-detalles">

                <div>
                  <span>Fecha de atención</span>

                  <strong>
                    {mostrarFecha(cita.fecha_cita)}
                  </strong>
                </div>

                <div>
                  <span>Hora de inicio</span>

                  <strong>
                    {mostrarHora(cita.hora_inicio)}
                  </strong>
                </div>

                <div>
                  <span>Hora de finalización</span>

                  <strong>
                    {mostrarHora(cita.hora_fin)}
                  </strong>
                </div>

                <div>
                  <span>Modalidad</span>

                  <strong>
                    {mostrarModalidad(
                      cita.modalidad
                    )}
                  </strong>
                </div>

              </div>

              <div className="miagenda-tarjeta-pie">
                <span>
                  Código de cita: {cita.id_cita}
                </span>

                {esProxima(cita) && (
                  <span className="miagenda-proxima">
                    Sesión próxima
                  </span>
                )}
              </div>

            </article>
          ))}

        </div>
      )}

      <p className="miagenda-nota">
        Esta pantalla es de solo lectura.
        Únicamente muestra citas vinculadas
        a tu perfil profesional. Los indicadores
        corresponden a los registros cargados
        por la API, que actualmente limita
        la consulta a 100 citas.
      </p>

    </section>
  );
}
