
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import RevisionCredencialesPsicologo
  from "./RevisionCredencialesPsicologo";

import "./GestionPsicologos.css";

interface Psicologo {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  numero_colegiatura: string;
  especialidad: string | null;
  numero_rne: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  activo: boolean;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  psicologos?: Psicologo[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type FiltroEstado =
  | "todos"
  | "activos"
  | "inactivos";

export default function GestionPsicologos({
  token,
  onVolver
}: Props) {
  const [psicologos, setPsicologos] =
    useState<Psicologo[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [errorOperacion, setErrorOperacion] =
    useState("");

  const [aviso, setAviso] =
    useState("");

  const [buscar, setBuscar] =
    useState("");

  const [filtroEstado, setFiltroEstado] =
    useState<FiltroEstado>("todos");

  const [recarga, setRecarga] =
    useState(0);

  // EDICIÓN

  const [idEditando, setIdEditando] =
    useState<string | null>(null);

  const [especialidad, setEspecialidad] =
    useState("");

  const [formacion, setFormacion] =
    useState("");

  const [descripcion, setDescripcion] =
    useState("");

  const [guardando, setGuardando] =
    useState(false);

  const [errorEdicion, setErrorEdicion] =
    useState("");

  // REVISIÓN DOCUMENTAL

  const [idRevisando, setIdRevisando] =
    useState<string | null>(null);

  // DESHABILITACIÓN

  const [idDeshabilitando, setIdDeshabilitando] =
    useState<string | null>(null);

  const operacionEnCurso =
    guardando || idDeshabilitando !== null;

  // =====================================
  // CARGAR PSICÓLOGOS
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarPsicologos() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/psicologos/administracion",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaAPI =
          await respuesta.json();

        if (!respuesta.ok || datos.success !== true) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar los psicólogos."
          );
        }

        if (!Array.isArray(datos.psicologos)) {
          throw new Error(
            "El servidor devolvió un listado inválido."
          );
        }

        if (!controlador.signal.aborted) {
          setPsicologos(datos.psicologos);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar los profesionales."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarPsicologos();

    return () => controlador.abort();

  }, [token, recarga]);

  // =====================================
  // ESTADÍSTICAS
  // =====================================

  const activos = psicologos.filter(
    (psicologo) => psicologo.activo
  ).length;

  const inactivos =
    psicologos.length - activos;

  // =====================================
  // FILTROS
  // =====================================

  const psicologosFiltrados =
    psicologos.filter((psicologo) => {
      const texto = [
        psicologo.nombres,
        psicologo.apellido_paterno,
        psicologo.apellido_materno,
        psicologo.especialidad,
        psicologo.numero_colegiatura
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const coincideBusqueda = texto.includes(
        buscar.trim().toLowerCase()
      );

      const coincideEstado =
        filtroEstado === "todos" ||
        (
          filtroEstado === "activos" &&
          psicologo.activo
        ) ||
        (
          filtroEstado === "inactivos" &&
          !psicologo.activo
        );

      return coincideBusqueda && coincideEstado;
    });

  // =====================================
  // EDICIÓN
  // =====================================

  function abrirEdicion(psicologo: Psicologo) {
    if (
      operacionEnCurso ||
      psicologo.activo
    ) {
      return;
    }

    setIdEditando(psicologo.id_psicologo);
    setIdRevisando(null);

    setEspecialidad(
      psicologo.especialidad ?? ""
    );

    setFormacion(
      psicologo.formacion_academica ?? ""
    );

    setDescripcion(
      psicologo.descripcion_profesional ?? ""
    );

    setErrorEdicion("");
    setErrorOperacion("");
    setAviso("");
  }

  function cerrarEdicion() {
    if (operacionEnCurso) return;

    setIdEditando(null);
    setErrorEdicion("");
  }

  async function guardarCambios(
    evento: FormEvent<HTMLFormElement>,
    idPsicologo: string
  ) {
    evento.preventDefault();

    if (operacionEnCurso) return;

    if (especialidad.trim().length < 3) {
      setErrorEdicion(
        "La especialidad debe tener al menos 3 caracteres."
      );
      return;
    }

    setGuardando(true);
    setErrorEdicion("");
    setAviso("");

    try {
      const respuesta = await fetch(
        `/api/psicologos/${idPsicologo}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            especialidad: especialidad.trim(),
            formacion_academica: formacion.trim(),
            descripcion_profesional:
              descripcion.trim()
          })
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo actualizar el perfil."
        );
      }

      setIdEditando(null);

      setAviso(
        "Información profesional actualizada correctamente."
      );

      setRecarga((actual) => actual + 1);

    } catch (err) {
      setErrorEdicion(
        err instanceof Error
          ? err.message
          : "Error al guardar los cambios."
      );

    } finally {
      setGuardando(false);
    }
  }

  // =====================================
  // REVISIÓN DOCUMENTAL
  // =====================================

  function alternarRevision(id: string) {
    if (operacionEnCurso) return;

    setIdEditando(null);
    setErrorEdicion("");

    setIdRevisando(
      (actual) => actual === id
        ? null
        : id
    );
  }

  // =====================================
  // DESHABILITAR PSICÓLOGO
  // =====================================

  async function deshabilitarPsicologo(
    psicologo: Psicologo
  ) {
    if (
      !psicologo.activo ||
      operacionEnCurso
    ) {
      return;
    }

    const nombreCompleto = [
      psicologo.nombres,
      psicologo.apellido_paterno,
      psicologo.apellido_materno
    ]
      .filter(Boolean)
      .join(" ");

    const confirmar = window.confirm(
      `¿Deseas deshabilitar a ${nombreCompleto}?\n\n` +
      "El profesional dejará de estar disponible " +
      "para nuevas reservas.\n\n" +
      "Su cuenta, documentos y rol Psicólogo " +
      "se conservarán.\n\n" +
      "Si existen citas futuras comprometidas, " +
      "el sistema rechazará la operación."
    );

    if (!confirmar) return;

    setIdDeshabilitando(
      psicologo.id_psicologo
    );

    setErrorOperacion("");
    setAviso("");

    try {
      const respuesta = await fetch(
        `/api/psicologos/${psicologo.id_psicologo}/estado`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            activo: false
          }),
          cache: "no-store"
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo deshabilitar al psicólogo."
        );
      }

      setAviso(
        `${nombreCompleto} fue deshabilitado correctamente.`
      );

      // Cerrar paneles antes de actualizar.
      setIdRevisando(null);
      setIdEditando(null);

      // Volver a consultar la base de datos.
      setRecarga((actual) => actual + 1);

    } catch (err) {
      setErrorOperacion(
        err instanceof Error
          ? err.message
          : "Error al deshabilitar al profesional."
      );

    } finally {
      setIdDeshabilitando(null);
    }
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="adminpsi-contenedor">

      <button
        type="button"
        className="adminpsi-volver"
        onClick={onVolver}
        disabled={operacionEnCurso}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="adminpsi-encabezado">
        <div>
          <span className="adminpsi-etiqueta">
            ADMINISTRACIÓN
          </span>

          <h2>Gestión de psicólogos</h2>

          <p>
            Consulta profesionales, revisa documentos
            y administra su habilitación.
          </p>
        </div>

        <button
          type="button"
          className="adminpsi-secundario"
          disabled={
            cargando || operacionEnCurso
          }
          onClick={() =>
            setRecarga((actual) => actual + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {/* MENSAJES */}

      {aviso && (
        <div
          className="adminpsi-exito"
          role="status"
        >
          {aviso}
        </div>
      )}

      {errorOperacion && (
        <div
          className="adminpsi-error"
          role="alert"
        >
          {errorOperacion}
        </div>
      )}

      {/* ESTADÍSTICAS */}

      <div className="adminpsi-resumen">

        <div className="adminpsi-indicador">
          <span>
            Profesionales registrados
          </span>

          <strong>
            {psicologos.length}
          </strong>
        </div>

        <div className="adminpsi-indicador">
          <span>Activos</span>
          <strong>{activos}</strong>
        </div>

        <div className="adminpsi-indicador">
          <span>Inactivos</span>
          <strong>{inactivos}</strong>
        </div>

      </div>

      {/* FILTROS */}

      <div className="adminpsi-filtros">

        <div className="adminpsi-campo">

          <label htmlFor="buscar-psicologo">
            Buscar profesional
          </label>

          <input
            id="buscar-psicologo"
            type="search"
            value={buscar}
            onChange={(e) =>
              setBuscar(e.target.value)
            }
            placeholder="Nombre, especialidad o colegiatura"
          />
        </div>

        <div className="adminpsi-campo">

          <label htmlFor="estado-psicologo">
            Estado
          </label>

          <select
            id="estado-psicologo"
            value={filtroEstado}
            onChange={(e) =>
              setFiltroEstado(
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

      </div>

      {/* LISTADO */}

      {cargando ? (
        <div className="adminpsi-vacio">
          Cargando profesionales...
        </div>

      ) : error ? (
        <div
          className="adminpsi-error"
          role="alert"
        >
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

      ) : psicologosFiltrados.length === 0 ? (
        <div className="adminpsi-vacio">
          <h3>
            No se encontraron profesionales
          </h3>

          <p>
            No existen perfiles que coincidan
            con los filtros seleccionados.
          </p>
        </div>

      ) : (
        <div className="adminpsi-listado">

          {psicologosFiltrados.map((psicologo) => {

            const nombreCompleto = [
              psicologo.nombres,
              psicologo.apellido_paterno,
              psicologo.apellido_materno
            ]
              .filter(Boolean)
              .join(" ");

            const editando =
              idEditando === psicologo.id_psicologo;

            const revisando =
              idRevisando === psicologo.id_psicologo;

            const deshabilitando =
              idDeshabilitando === psicologo.id_psicologo;

            return (
              <article
                key={psicologo.id_psicologo}
                className="adminpsi-tarjeta"
              >

                {/* IDENTIDAD */}

                <div className="adminpsi-tarjeta-header">

                  <div className="adminpsi-perfil">

                    <div className="adminpsi-avatar">
                      {psicologo.foto_perfil_url ? (
                        <img
                          src={psicologo.foto_perfil_url}
                          alt={`Fotografía de ${nombreCompleto}`}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            borderRadius: "12px"
                          }}
                        />
                      ) : (
                        psicologo.nombres
                          .charAt(0)
                          .toUpperCase()
                      )}
                    </div>

                    <div>
                      <span className="adminpsi-etiqueta">
                        PERFIL PROFESIONAL
                      </span>

                      <h3>
                        {nombreCompleto}
                      </h3>

                      <p>
                        {psicologo.especialidad ||
                          "Especialidad pendiente"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={
                      psicologo.activo
                        ? "adminpsi-estado activo"
                        : "adminpsi-estado inactivo"
                    }
                  >
                    {psicologo.activo
                      ? "Activo"
                      : "Inactivo"}
                  </span>
                </div>

                {/* DATOS */}

                <div className="adminpsi-detalles">

                  <div>
                    <span>
                      Número de colegiatura
                    </span>

                    <strong>
                      {psicologo.numero_colegiatura}
                    </strong>
                  </div>

                  <div>
                    <span>Registro RNE</span>

                    <strong>
                      {psicologo.numero_rne ||
                        "No registrado"}
                    </strong>
                  </div>

                  <div>
                    <span>Formación académica</span>

                    <strong>
                      {psicologo.formacion_academica ||
                        "No registrada"}
                    </strong>
                  </div>

                  <div>
                    <span>
                      Presentación profesional
                    </span>

                    <strong>
                      {psicologo.descripcion_profesional ||
                        "No registrada"}
                    </strong>
                  </div>

                </div>

                {/* ACCIONES */}

                <div className="adminpsi-acciones">

                  <button
                    type="button"
                    className="adminpsi-boton"
                    disabled={
                      operacionEnCurso ||
                      psicologo.activo
                    }
                    onClick={() =>
                      editando
                        ? cerrarEdicion()
                        : abrirEdicion(psicologo)
                    }
                  >
                    {editando
                      ? "Cerrar edición"
                      : "Editar perfil"}
                  </button>

                  <button
                    type="button"
                    className="adminpsi-secundario"
                    disabled={operacionEnCurso}
                    onClick={() =>
                      alternarRevision(
                        psicologo.id_psicologo
                      )
                    }
                  >
                    {revisando
                      ? "Cerrar revisión"
                      : "Revisar documentos"}
                  </button>

                  {/* NUEVO BOTÓN */}

                  
                  {/* ACTIVAR O DESHABILITAR PSICÓLOGO */}

                  {psicologo.activo ? (
                    <button
                      type="button"
                      className="adminpsi-boton-peligro"
                      disabled={operacionEnCurso}
                      onClick={() =>
                        void deshabilitarPsicologo(psicologo)
                      }
                    >
                      {deshabilitando
                        ? "Deshabilitando..."
                        : "Deshabilitar"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="adminpsi-boton"
                      disabled={operacionEnCurso}
                      onClick={() => {
                        setIdEditando(null);
                        setIdRevisando(psicologo.id_psicologo);
                      }}
                    >
                      Revisar y habilitar
                    </button>
                  )}


                </div>

                {/* EDICIÓN */}

                {editando && (
                  <form
                    className="adminpsi-formulario"
                    onSubmit={(evento) =>
                      void guardarCambios(
                        evento,
                        psicologo.id_psicologo
                      )
                    }
                  >

                    <h4>
                      Editar perfil profesional
                    </h4>

                    <p>
                      Actualiza la información
                      profesional del psicólogo.
                    </p>

                    <label
                      htmlFor={`especialidad-${psicologo.id_psicologo}`}
                    >
                      Especialidad
                    </label>

                    <input
                      id={`especialidad-${psicologo.id_psicologo}`}
                      value={especialidad}
                      maxLength={100}
                      required
                      disabled={guardando}
                      onChange={(e) =>
                        setEspecialidad(
                          e.target.value
                        )
                      }
                    />

                    <label
                      htmlFor={`formacion-${psicologo.id_psicologo}`}
                    >
                      Formación académica
                    </label>

                    <textarea
                      id={`formacion-${psicologo.id_psicologo}`}
                      value={formacion}
                      maxLength={2000}
                      rows={3}
                      disabled={guardando}
                      onChange={(e) =>
                        setFormacion(e.target.value)
                      }
                    />

                    <label
                      htmlFor={`descripcion-${psicologo.id_psicologo}`}
                    >
                      Presentación profesional
                    </label>

                    <textarea
                      id={`descripcion-${psicologo.id_psicologo}`}
                      value={descripcion}
                      maxLength={2000}
                      rows={4}
                      disabled={guardando}
                      onChange={(e) =>
                        setDescripcion(e.target.value)
                      }
                    />

                    {errorEdicion && (
                      <div
                        className="adminpsi-error"
                        role="alert"
                      >
                        {errorEdicion}
                      </div>
                    )}

                    <div className="adminpsi-formulario-acciones">

                      <button
                        type="button"
                        className="adminpsi-secundario"
                        disabled={guardando}
                        onClick={cerrarEdicion}
                      >
                        Cancelar
                      </button>

                      <button
                        type="submit"
                        className="adminpsi-boton"
                        disabled={
                          guardando ||
                          especialidad.trim().length < 3
                        }
                      >
                        {guardando
                          ? "Guardando..."
                          : "Guardar cambios"}
                      </button>

                    </div>
                  </form>
                )}

                {/* REVISIÓN DE DOCUMENTOS */}

                {revisando && (
                  <RevisionCredencialesPsicologo
                    token={token}
                    idPsicologo={
                      psicologo.id_psicologo
                    }
                    nombrePsicologo={nombreCompleto}
                    onActualizado={() =>
                      setRecarga(
                        (actual) => actual + 1
                      )
                    }
                  />
                )}

                <div className="adminpsi-pie">
                  Código: {psicologo.id_psicologo}
                </div>

              </article>
            );
          })}
        </div>
      )}

      <p className="adminpsi-nota">
        Deshabilitar un perfil profesional
        impide ofrecer nuevas reservas.
        No elimina la cuenta, los documentos
        ni los roles del usuario.
        Las citas futuras deben resolverse
        antes de desactivar al profesional.
      </p>

    </section>
  );
}
