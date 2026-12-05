
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./GestionServicios.css";

interface Servicio {
  id_servicio: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  tarifa: string | number;
  activo: boolean;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  servicios?: Servicio[];
  servicio?: Servicio;
}

interface DatosFormulario {
  nombre: string;
  descripcion: string;
  duracion_minutos: string;
  tarifa: string;
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Filtro = "todos" | "activos" | "inactivos";
type ModoFormulario = "crear" | "editar" | null;

const formularioVacio: DatosFormulario = {
  nombre: "",
  descripcion: "",
  duracion_minutos: "45",
  tarifa: ""
};

function mostrarMoneda(valor: string | number) {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return "No disponible";
  }

  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(numero);
}

export default function GestionServicios({
  token,
  onVolver
}: Props) {
  const [servicios, setServicios] =
    useState<Servicio[]>([]);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [cambiandoEstado, setCambiandoEstado] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [errorFormulario, setErrorFormulario] =
    useState("");

  const [recarga, setRecarga] = useState(0);

  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const [modo, setModo] =
    useState<ModoFormulario>(null);

  const [idEditando, setIdEditando] =
    useState<string | null>(null);

  const [datos, setDatos] =
    useState<DatosFormulario>(formularioVacio);

  // ======================================
  // CARGAR CATÁLOGO ADMINISTRATIVO
  // ======================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarServicios() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/servicios/administracion",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const resultado: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          resultado.success !== true ||
          !Array.isArray(resultado.servicios)
        ) {
          throw new Error(
            resultado.message ||
            "No se pudieron obtener los servicios."
          );
        }

        if (!controlador.signal.aborted) {
          setServicios(resultado.servicios);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar los servicios."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarServicios();

    return () => controlador.abort();
  }, [token, recarga]);

  // ======================================
  // FILTROS
  // ======================================

  const activos = servicios.filter(
    (servicio) => servicio.activo
  ).length;

  const inactivos = servicios.length - activos;

  const serviciosFiltrados = servicios.filter(
    (servicio) => {
      const texto = [
        servicio.nombre,
        servicio.descripcion ?? ""
      ].join(" ").toLowerCase();

      const coincideBusqueda = texto.includes(
        busqueda.trim().toLowerCase()
      );

      const coincideEstado =
        filtro === "todos" ||
        (filtro === "activos" && servicio.activo) ||
        (filtro === "inactivos" && !servicio.activo);

      return coincideBusqueda && coincideEstado;
    }
  );

  // ======================================
  // FORMULARIOS
  // ======================================

  function crearServicio() {
    setModo("crear");
    setIdEditando(null);
    setDatos({ ...formularioVacio });
    setErrorFormulario("");
    setAviso("");
  }

  function editarServicio(servicio: Servicio) {
    setModo("editar");
    setIdEditando(servicio.id_servicio);

    setDatos({
      nombre: servicio.nombre,
      descripcion: servicio.descripcion ?? "",
      duracion_minutos: String(
        servicio.duracion_minutos
      ),
      tarifa: String(servicio.tarifa)
    });

    setErrorFormulario("");
    setAviso("");
  }

  function cerrarFormulario() {
    if (guardando) return;

    setModo(null);
    setIdEditando(null);
    setErrorFormulario("");
  }

  function actualizarCampo(
    campo: keyof DatosFormulario,
    valor: string
  ) {
    setDatos((actual) => ({
      ...actual,
      [campo]: valor
    }));
  }

  async function guardarServicio(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    const nombre = datos.nombre.trim();
    const descripcion = datos.descripcion.trim();
    const duracion = Number(datos.duracion_minutos);
    const tarifa = Number(datos.tarifa);

    if (nombre.length < 3 || nombre.length > 100) {
      setErrorFormulario(
        "El nombre debe tener entre 3 y 100 caracteres."
      );
      return;
    }

    if (!Number.isInteger(duracion) || duracion <= 0) {
      setErrorFormulario(
        "La duración debe ser un número entero positivo."
      );
      return;
    }

    if (
      !datos.tarifa.trim() ||
      !Number.isFinite(tarifa) ||
      tarifa <= 0
    ) {
      setErrorFormulario(
        "Ingresa una tarifa mayor que cero."
      );
      return;
    }

    if (!modo) return;

    setGuardando(true);
    setErrorFormulario("");

    try {
      const esEdicion = modo === "editar";

      if (esEdicion && !idEditando) {
        throw new Error(
          "No se ha seleccionado un servicio."
        );
      }

      const url = esEdicion
        ? `/api/servicios/${encodeURIComponent(idEditando!)}`
        : "/api/servicios";

      const respuesta = await fetch(url, {
        method: esEdicion ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          nombre,
          descripcion: descripcion || null,
          duracion_minutos: duracion,
          tarifa
        })
      });

      const resultado: RespuestaAPI =
        await respuesta.json();

      if (
        !respuesta.ok ||
        resultado.success !== true
      ) {
        throw new Error(
          resultado.message ||
          "No se pudo guardar el servicio."
        );
      }

      setAviso(
        esEdicion
          ? "Servicio actualizado correctamente."
          : "Servicio registrado correctamente."
      );

      setModo(null);
      setIdEditando(null);
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorFormulario(
        err instanceof Error
          ? err.message
          : "Error al guardar el servicio."
      );

    } finally {
      setGuardando(false);
    }
  }

  // ======================================
  // ACTIVAR O DESACTIVAR
  // ======================================

  async function cambiarEstado(servicio: Servicio) {
    if (guardando || cambiandoEstado) return;

    const siguienteEstado = !servicio.activo;

    const pregunta = siguienteEstado
      ? `¿Activar "${servicio.nombre}"? El servicio aparecerá en el catálogo público de reservas.`
      : `¿Desactivar "${servicio.nombre}"? Dejará de ofrecerse para nuevas reservas.`;

    if (!window.confirm(pregunta)) {
      return;
    }

    setCambiandoEstado(servicio.id_servicio);
    setError("");
    setAviso("");

    try {
      const respuesta = await fetch(
        `/api/servicios/${encodeURIComponent(
          servicio.id_servicio
        )}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            activo: siguienteEstado
          })
        }
      );

      const resultado: RespuestaAPI =
        await respuesta.json();

      if (
        !respuesta.ok ||
        resultado.success !== true
      ) {
        throw new Error(
          resultado.message ||
          "No se pudo cambiar el estado."
        );
      }

      setAviso(
        siguienteEstado
          ? "Servicio activado correctamente."
          : "Servicio desactivado correctamente."
      );

      setRecarga((valor) => valor + 1);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al cambiar el estado."
      );

    } finally {
      setCambiandoEstado(null);
    }
  }

  // ======================================
  // INTERFAZ
  // ======================================

  return (
    <section className="adminserv-contenedor">
      <button
        type="button"
        className="adminserv-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="adminserv-encabezado">
        <div>
          <span className="adminserv-etiqueta">
            ADMINISTRACIÓN
          </span>

          <h2>Gestión de servicios</h2>

          <p>
            Administra los servicios, duración,
            tarifas y disponibilidad del catálogo.
          </p>
        </div>

        <div className="adminserv-botones">
          <button
            type="button"
            className="adminserv-secundario"
            disabled={cargando || guardando}
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Actualizar
          </button>

          <button
            type="button"
            className="adminserv-principal"
            onClick={crearServicio}
            disabled={guardando || !!cambiandoEstado}
          >
            + Nuevo servicio
          </button>
        </div>
      </div>

      {aviso && (
        <div className="adminserv-exito" role="status">
          {aviso}
        </div>
      )}

      {error && (
        <div className="adminserv-error" role="alert">
          {error}
        </div>
      )}

      <div className="adminserv-resumen">
        <div className="adminserv-indicador">
          <span>Total registrados</span>
          <strong>{servicios.length}</strong>
        </div>

        <div className="adminserv-indicador">
          <span>Activos</span>
          <strong>{activos}</strong>
        </div>

        <div className="adminserv-indicador">
          <span>Inactivos</span>
          <strong>{inactivos}</strong>
        </div>
      </div>

      <div className="adminserv-filtros">
        <div className="adminserv-campo">
          <label htmlFor="buscar-servicio">
            Buscar servicio
          </label>
          <input
            id="buscar-servicio"
            type="search"
            placeholder="Nombre o descripción"
            value={busqueda}
            onChange={(e) =>
              setBusqueda(e.target.value)
            }
          />
        </div>

        <div className="adminserv-campo">
          <label htmlFor="estado-servicio">
            Estado
          </label>
          <select
            id="estado-servicio"
            value={filtro}
            onChange={(e) =>
              setFiltro(e.target.value as Filtro)
            }
          >
            <option value="todos">Todos</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
        </div>
      </div>

      {/* FORMULARIO DE REGISTRO O EDICIÓN */}

      {modo && (
        <form
          className="adminserv-formulario"
          onSubmit={(evento) =>
            void guardarServicio(evento)
          }
        >
          <div className="adminserv-formulario-header">
            <h3>
              {modo === "crear"
                ? "Registrar nuevo servicio"
                : "Editar servicio"}
            </h3>

            <button
              type="button"
              className="adminserv-secundario"
              onClick={cerrarFormulario}
              disabled={guardando}
            >
              Cerrar
            </button>
          </div>

          <div className="adminserv-form-grid">
            <div className="adminserv-campo">
              <label htmlFor="nombre-servicio">
                Nombre del servicio
              </label>
              <input
                id="nombre-servicio"
                value={datos.nombre}
                onChange={(e) =>
                  actualizarCampo(
                    "nombre",
                    e.target.value
                  )
                }
                maxLength={100}
                required
                disabled={guardando}
              />
            </div>

            <div className="adminserv-campo">
              <label htmlFor="duracion-servicio">
                Duración (minutos)
              </label>
              <input
                id="duracion-servicio"
                type="number"
                min={1}
                step={1}
                value={datos.duracion_minutos}
                onChange={(e) =>
                  actualizarCampo(
                    "duracion_minutos",
                    e.target.value
                  )
                }
                required
                disabled={guardando}
              />
            </div>

            <div className="adminserv-campo">
              <label htmlFor="tarifa-servicio">
                Tarifa en soles (S/)
              </label>
              <input
                id="tarifa-servicio"
                type="number"
                min="0.01"
                step="0.01"
                value={datos.tarifa}
                onChange={(e) =>
                  actualizarCampo(
                    "tarifa",
                    e.target.value
                  )
                }
                placeholder="70.00"
                required
                disabled={guardando}
              />
            </div>

            <div className="adminserv-campo adminserv-ancho">
              <label htmlFor="descripcion-servicio">
                Descripción
              </label>
              <textarea
                id="descripcion-servicio"
                rows={4}
                value={datos.descripcion}
                onChange={(e) =>
                  actualizarCampo(
                    "descripcion",
                    e.target.value
                  )
                }
                disabled={guardando}
                placeholder="Descripción del servicio psicológico"
              />
            </div>
          </div>

          {errorFormulario && (
            <div
              className="adminserv-error"
              role="alert"
            >
              {errorFormulario}
            </div>
          )}

          <div className="adminserv-form-acciones">
            <button
              type="submit"
              className="adminserv-principal"
              disabled={guardando}
            >
              {guardando
                ? "Guardando..."
                : modo === "crear"
                  ? "Registrar servicio"
                  : "Guardar cambios"}
            </button>
          </div>
        </form>
      )}

      {/* LISTADO DE SERVICIOS */}

      {cargando ? (
        <div className="adminserv-vacio">
          Consultando servicios...
        </div>
      ) : serviciosFiltrados.length === 0 ? (
        <div className="adminserv-vacio">
          <div className="adminserv-icono">📋</div>
          <h3>No se encontraron servicios</h3>
          <p>
            No existen registros que coincidan
            con los filtros seleccionados.
          </p>
        </div>
      ) : (
        <div className="adminserv-listado">
          {serviciosFiltrados.map((servicio) => (
            <article
              key={servicio.id_servicio}
              className="adminserv-tarjeta"
            >
              <div className="adminserv-tarjeta-header">
                <div>
                  <span className="adminserv-etiqueta">
                    SERVICIO PSICOLÓGICO
                  </span>

                  <h3>{servicio.nombre}</h3>

                  <p>
                    {servicio.descripcion ||
                      "Sin descripción registrada."}
                  </p>
                </div>

                <span
                  className={
                    servicio.activo
                      ? "adminserv-estado activo"
                      : "adminserv-estado inactivo"
                  }
                >
                  {servicio.activo
                    ? "Activo"
                    : "Inactivo"}
                </span>
              </div>

              <div className="adminserv-detalles">
                <div>
                  <span>Duración</span>
                  <strong>
                    {servicio.duracion_minutos}
                    {" "}minutos
                  </strong>
                </div>

                <div>
                  <span>Tarifa</span>
                  <strong>
                    {mostrarMoneda(servicio.tarifa)}
                  </strong>
                </div>
              </div>

              <div className="adminserv-acciones">
                <button
                  type="button"
                  className="adminserv-secundario"
                  disabled={guardando || !!cambiandoEstado}
                  onClick={() => editarServicio(servicio)}
                >
                  Editar servicio
                </button>

                <button
                  type="button"
                  className={
                    servicio.activo
                      ? "adminserv-desactivar"
                      : "adminserv-principal"
                  }
                  disabled={guardando || !!cambiandoEstado}
                  onClick={() =>
                    void cambiarEstado(servicio)
                  }
                >
                  {cambiandoEstado === servicio.id_servicio
                    ? "Actualizando..."
                    : servicio.activo
                      ? "Desactivar"
                      : "Activar"}
                </button>
              </div>

              <div className="adminserv-pie">
                Código: {servicio.id_servicio}
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="adminserv-nota">
        Los cambios se guardan en PostgreSQL
        mediante el backend. Antes de publicar
        el sistema, revisa que ningún servicio
        ficticio permanezca activo.
      </p>
    </section>
  );
}
