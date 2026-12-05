
import { useEffect, useState } from "react";
import "./MisCitasPsicologo.css";

// ======================================
// TIPOS
// ======================================

interface Cita {
  id_cita: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
  servicio: string;
  paciente: string;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  total?: number;
  citas?: Cita[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Filtro =
  | "todas"
  | "proximas"
  | "pendientes"
  | "por_cerrar"
  | "historial";

const estados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "Pendiente de revisión",
  confirmada: "Confirmada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

const pestanas: { id: Filtro; texto: string }[] = [
  { id: "todas", texto: "Todas" },
  { id: "proximas", texto: "Próximas" },
  { id: "pendientes", texto: "Pendientes" },
  { id: "por_cerrar", texto: "Por cerrar" },
  { id: "historial", texto: "Historial" }
];

// ======================================
// FUNCIONES DE FORMATO
// ======================================

function mostrarFecha(valor: string): string {
  const [anio, mes, dia] =
    valor.slice(0, 10).split("-");

  return anio && mes && dia
    ? `${dia}/${mes}/${anio}`
    : valor;
}

function mostrarHora(valor: string): string {
  return valor.slice(0, 5);
}

function horaActualPeru(): string {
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

  return [
    obtener("year"),
    "-",
    obtener("month"),
    "-",
    obtener("day"),
    "T",
    obtener("hour"),
    ":",
    obtener("minute")
  ].join("");
}

function fechaHoraFin(cita: Cita): string {
  return (
    `${cita.fecha_cita.slice(0, 10)}T` +
    cita.hora_fin.slice(0, 5)
  );
}

function categoriaCita(
  cita: Cita,
  ahora: string
): Exclude<Filtro, "todas"> | "otro" {

  if (
    cita.estado_cita === "pendiente_pago" ||
    cita.estado_cita === "pendiente_revision"
  ) {
    return "pendientes";
  }

  if (cita.estado_cita === "confirmada") {
    return fechaHoraFin(cita) > ahora
      ? "proximas"
      : "por_cerrar";
  }

  if (
    [
      "atendida",
      "no_asistio",
      "cancelada",
      "rechazada",
      "vencida"
    ].includes(cita.estado_cita)
  ) {
    return "historial";
  }

  return "otro";
}

// ======================================
// COMPONENTE PRINCIPAL
// ======================================

export default function MisCitasPsicologo({
  token,
  onVolver
}: Props) {
  const [citas, setCitas] =
    useState<Cita[]>([]);

  const [filtro, setFiltro] =
    useState<Filtro>("proximas");

  const [fecha, setFecha] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] = useState("");

  const [recarga, setRecarga] = useState(0);

  const [idDetalle, setIdDetalle] =
    useState<string | null>(null);

  // ======================================
  // CONSULTAR CITAS DEL PROFESIONAL
  // ======================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarCitas() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams();

        if (fecha) {
          parametros.set("fecha", fecha);
        }

        const url = parametros.toString()
          ? `/api/citas/psicologo/mi-agenda?${parametros}`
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
            "Tu sesión expiró. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para consultar estas citas."
          );
        }

        if (respuesta.status === 404) {
          throw new Error(
            "No existe un perfil profesional vinculado a tu cuenta."
          );
        }

        const datos: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.citas)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar tus citas."
          );
        }

        if (!controlador.signal.aborted) {
          setCitas(datos.citas);
          setIdDetalle(null);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setCitas([]);

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar las citas."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarCitas();

    return () => controlador.abort();

  }, [token, fecha, recarga]);

  // ======================================
  // CLASIFICAR Y FILTRAR
  // ======================================

  const ahora = horaActualPeru();

  function pertenece(
    cita: Cita,
    categoria: Filtro
  ): boolean {
    return (
      categoria === "todas" ||
      categoriaCita(cita, ahora) === categoria
    );
  }

  const conteos = {
    todas: citas.length,
    proximas: citas.filter(
      (cita) => pertenece(cita, "proximas")
    ).length,
    pendientes: citas.filter(
      (cita) => pertenece(cita, "pendientes")
    ).length,
    por_cerrar: citas.filter(
      (cita) => pertenece(cita, "por_cerrar")
    ).length,
    historial: citas.filter(
      (cita) => pertenece(cita, "historial")
    ).length
  };

  const busquedaLimpia =
    busqueda.trim().toLowerCase();

  const citasFiltradas = citas
    .filter((cita) => pertenece(cita, filtro))
    .filter((cita) => {
      const texto = [
        cita.paciente,
        cita.servicio,
        cita.id_cita
      ].join(" ").toLowerCase();

      return texto.includes(busquedaLimpia);
    })
    .sort((a, b) => {
      const fechaA =
        `${a.fecha_cita.slice(0, 10)}T${a.hora_inicio}`;

      const fechaB =
        `${b.fecha_cita.slice(0, 10)}T${b.hora_inicio}`;

      return filtro === "proximas"
        ? fechaA.localeCompare(fechaB)
        : fechaB.localeCompare(fechaA);
    });

  function limpiarFiltros() {
    setFecha("");
    setBusqueda("");
    setFiltro("proximas");
    setIdDetalle(null);
  }

  // ======================================
  // INTERFAZ
  // ======================================

  return (
    <section className="psicitas-contenedor">

      <button
        type="button"
        className="psicitas-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="psicitas-encabezado">
        <div>
          <span className="psicitas-etiqueta">
            PSICÓLOGO
          </span>

          <h2>Mis citas psicológicas</h2>

          <p>
            Consulta tus próximas sesiones,
            citas pendientes y resultados históricos.
          </p>
        </div>

        <button
          type="button"
          className="psicitas-secundario"
          disabled={cargando}
          onClick={() =>
            setRecarga((actual) => actual + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {/* INDICADORES */}

      <div className="psicitas-resumen">
        <div className="psicitas-indicador">
          <span>Citas consultadas</span>
          <strong>{conteos.todas}</strong>
        </div>

        <div className="psicitas-indicador">
          <span>Próximas confirmadas</span>
          <strong>{conteos.proximas}</strong>
        </div>

        <div className="psicitas-indicador">
          <span>Pendientes de pago</span>
          <strong>{conteos.pendientes}</strong>
        </div>

        <div className="psicitas-indicador">
          <span>Por cerrar</span>
          <strong>{conteos.por_cerrar}</strong>
        </div>
      </div>

      {/* FILTROS */}

      <div className="psicitas-filtros">
        <div className="psicitas-campo">
          <label htmlFor="psicitas-busqueda">
            Buscar cita
          </label>

          <input
            id="psicitas-busqueda"
            type="search"
            value={busqueda}
            onChange={(e) =>
              setBusqueda(e.target.value)
            }
            placeholder="Paciente, servicio o código"
          />
        </div>

        <div className="psicitas-campo">
          <label htmlFor="psicitas-fecha">
            Fecha de atención
          </label>

          <input
            id="psicitas-fecha"
            type="date"
            value={fecha}
            onChange={(e) =>
              setFecha(e.target.value)
            }
          />
        </div>

        <button
          type="button"
          className="psicitas-secundario"
          onClick={limpiarFiltros}
        >
          Limpiar filtros
        </button>
      </div>

      {/* PESTAÑAS */}

      <div
        className="psicitas-pestanas"
        aria-label="Filtrar citas por categoría"
      >
        {pestanas.map((pestana) => (
          <button
            key={pestana.id}
            type="button"
            className={
              filtro === pestana.id
                ? "psicitas-pestana activa"
                : "psicitas-pestana"
            }
            aria-pressed={filtro === pestana.id}
            onClick={() => {
              setFiltro(pestana.id);
              setIdDetalle(null);
            }}
          >
            {pestana.texto}
            <span>{conteos[pestana.id]}</span>
          </button>
        ))}
      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="psicitas-vacio">
          <h3>Consultando citas...</h3>
          <p>Recuperando tus sesiones.</p>
        </div>

      ) : error ? (
        <div className="psicitas-error" role="alert">
          <strong>
            No se pudieron cargar tus citas.
          </strong>

          <p>{error}</p>

          <button
            type="button"
            onClick={() =>
              setRecarga((actual) => actual + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : citasFiltradas.length === 0 ? (
        <div className="psicitas-vacio">
          <div className="psicitas-icono">🗓️</div>

          <h3>
            {citas.length === 0
              ? "Todavía no tienes citas registradas"
              : "No hay citas en esta categoría"}
          </h3>

          <p>
            {citas.length === 0
              ? "Cuando se registren reservas vinculadas a tu perfil, aparecerán aquí."
              : "Prueba con otra categoría o cambia los filtros seleccionados."}
          </p>
        </div>

      ) : (
        <div className="psicitas-listado">
          {citasFiltradas.map((cita) => {
            const abierto =
              idDetalle === cita.id_cita;

            const porCerrar =
              categoriaCita(cita, ahora) ===
              "por_cerrar";

            return (
              <article
                key={cita.id_cita}
                className="psicitas-tarjeta"
              >
                <div className="psicitas-tarjeta-header">
                  <div>
                    <span className="psicitas-etiqueta">
                      SESIÓN PSICOLÓGICA
                    </span>

                    <h3>
                      {cita.servicio ||
                        "Servicio psicológico"}
                    </h3>

                    <p>
                      Paciente:{" "}
                      <strong>
                        {cita.paciente ||
                          "No disponible"}
                      </strong>
                    </p>
                  </div>

                  <span
                    className={
                      `psicitas-estado estado-${cita.estado_cita}`
                    }
                  >
                    {estados[cita.estado_cita] ??
                      cita.estado_cita}
                  </span>
                </div>

                <div className="psicitas-detalles">
                  <div>
                    <span>Fecha</span>
                    <strong>
                      {mostrarFecha(cita.fecha_cita)}
                    </strong>
                  </div>

                  <div>
                    <span>Horario</span>
                    <strong>
                      {mostrarHora(cita.hora_inicio)}
                      {" – "}
                      {mostrarHora(cita.hora_fin)}
                    </strong>
                  </div>

                  <div>
                    <span>Modalidad</span>
                    <strong>
                      {cita.modalidad === "virtual"
                        ? "Virtual"
                        : cita.modalidad === "presencial"
                          ? "Presencial"
                          : cita.modalidad}
                    </strong>
                  </div>
                </div>

                {porCerrar && (
                  <div className="psicitas-aviso">
                    El horario de esta cita ha terminado,
                    pero continúa confirmada.
                    Recepción debe registrar el resultado
                    de la atención.
                  </div>
                )}

                <button
                  type="button"
                  className="psicitas-secundario"
                  aria-expanded={abierto}
                  onClick={() =>
                    setIdDetalle(
                      abierto ? null : cita.id_cita
                    )
                  }
                >
                  {abierto
                    ? "Ocultar detalles"
                    : "Ver detalles"}
                </button>

                {abierto && (
                  <div className="psicitas-ampliacion">
                    <h4>Detalle de la cita</h4>

                    <p>
                      <strong>Servicio:</strong>{" "}
                      {cita.servicio}
                    </p>

                    <p>
                      <strong>Paciente:</strong>{" "}
                      {cita.paciente}
                    </p>

                    <p>
                      <strong>Estado:</strong>{" "}
                      {estados[cita.estado_cita] ??
                        cita.estado_cita}
                    </p>

                    <p>
                      <strong>Identificador:</strong>{" "}
                      {cita.id_cita}
                    </p>
                  </div>
                )}

                <div className="psicitas-pie">
                  Código de cita: {cita.id_cita}
                </div>

              </article>
            );
          })}
        </div>
      )}

      <p className="psicitas-nota">
        Este módulo es de solo lectura.
        Los estados mostrados provienen del backend.
        Las categorías se calculan en el navegador
        usando la hora de Perú; no modifican la
        base de datos. Los indicadores reflejan
        únicamente los registros recuperados
        por la API, con un límite actual de
        100 citas.
      </p>

    </section>
  );
}
