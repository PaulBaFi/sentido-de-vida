
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./GestionUsuarios.css";

// =====================================
// TIPOS
// =====================================

type RolDelegable =
  | "recepcionista"
  | "psicologo"
  | "administrador";

type AccionRol =
  | "asignar"
  | "revocar";

interface UsuarioAdministrativo {
  id_usuario: string;
  id_persona: string;

  dni: string | null;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;

  correo: string | null;
  telefono: string | null;
  sexo: string | null;
  fecha_nacimiento: string | null;
  direccion: string | null;

  usuario_activo: boolean;
  paciente_activo: boolean;

  tiene_perfil_psicologo: boolean;
  psicologo_activo: boolean;

  roles: string[];
  fecha_registro: string;
}

interface RespuestaUsuarios {
  success?: boolean;
  message?: string;
  total?: number;
  usuarios?: UsuarioAdministrativo[];
}

interface RespuestaOperacion {
  success?: boolean;
  message?: string;
  usuario?: {
    id_usuario: string;
    roles: string[];
  };
}

interface Confirmacion {
  id_usuario: string;
  nombre: string;
  rol: RolDelegable;
  accion: AccionRol;
}

interface Props {
  token: string;
  idUsuarioActual: string;
  onVolver: () => void;
}

// =====================================
// CONFIGURACIÓN
// =====================================

const rolesDelegables: RolDelegable[] = [
  "recepcionista",
  "psicologo",
  "administrador"
];

const nombresRoles: Record<
  RolDelegable,
  string
> = {
  recepcionista: "Recepcionista",
  psicologo: "Psicólogo",
  administrador: "Administrador"
};

// =====================================
// FUNCIONES AUXILIARES
// =====================================

function nombreCompleto(
  usuario: UsuarioAdministrativo
): string {
  return [
    usuario.nombres,
    usuario.apellido_paterno,
    usuario.apellido_materno
  ]
    .filter(Boolean)
    .join(" ");
}

function mostrarDato(
  valor: string | null | undefined
): string {
  return valor?.trim() || "No registrado";
}

function mostrarNacimiento(
  valor: string | null
): string {
  if (!valor) {
    return "No registrado";
  }

  const [anio, mes, dia] =
    valor.slice(0, 10).split("-");

  if (!anio || !mes || !dia) {
    return valor;
  }

  return `${dia}/${mes}/${anio}`;
}

function mostrarFechaRegistro(
  valor: string
): string {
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

function traducirRol(rol: string): string {
  const nombres: Record<string, string> = {
    administrador: "Administrador",
    recepcionista: "Recepcionista",
    psicologo: "Psicólogo",
    paciente: "Paciente"
  };

  return nombres[rol] ?? rol;
}

function tieneDniValido(
  usuario: UsuarioAdministrativo
): boolean {
  return /^[0-9]{8}$/.test(
    usuario.dni ?? ""
  );
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function GestionUsuarios({
  token,
  idUsuarioActual,
  onVolver
}: Props) {

  // =====================================
  // ESTADOS
  // =====================================

  const [usuarios, setUsuarios] =
    useState<UsuarioAdministrativo[]>([]);

  const [busqueda, setBusqueda] =
    useState("");

  const [
    busquedaAplicada,
    setBusquedaAplicada
  ] = useState("");

  const [cargando, setCargando] =
    useState(true);

  const [operando, setOperando] =
    useState(false);

  const [error, setError] =
    useState("");

  const [exito, setExito] =
    useState("");

  const [recarga, setRecarga] =
    useState(0);

  const [
    usuarioExpandido,
    setUsuarioExpandido
  ] = useState<string | null>(null);

  const [
    confirmacion,
    setConfirmacion
  ] = useState<Confirmacion | null>(null);

  // =====================================
  // CARGAR USUARIOS
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarUsuarios() {

      setCargando(true);
      setError("");

      try {

        const parametros = new URLSearchParams();

        if (busquedaAplicada) {
          parametros.set(
            "buscar",
            busquedaAplicada
          );
        }

        const consulta = parametros.toString();

        const url = consulta
          ? `/api/usuarios/admin?${consulta}`
          : "/api/usuarios/admin";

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
            "No tienes permisos para gestionar usuarios."
          );
        }

        const datos: RespuestaUsuarios =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.usuarios)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar los usuarios."
          );
        }

        if (!controlador.signal.aborted) {
          setUsuarios(datos.usuarios);
        }

      } catch (err) {

        if (controlador.signal.aborted) {
          return;
        }

        setUsuarios([]);

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar usuarios."
        );

      } finally {

        if (!controlador.signal.aborted) {
          setCargando(false);
        }

      }
    }

    void cargarUsuarios();

    return () => controlador.abort();

  }, [token, busquedaAplicada, recarga]);

  // =====================================
  // BÚSQUEDA
  // =====================================

  function buscarUsuarios(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    setExito("");
    setBusquedaAplicada(busqueda.trim());

    setRecarga(
      (actual) => actual + 1
    );
  }

  function limpiarBusqueda() {
    setBusqueda("");
    setBusquedaAplicada("");

    setRecarga(
      (actual) => actual + 1
    );
  }

  function actualizarListado() {
    setExito("");

    setRecarga(
      (actual) => actual + 1
    );
  }

  // =====================================
  // SOLICITAR CAMBIO DE ROL
  // =====================================

  function solicitarCambio(
    usuario: UsuarioAdministrativo,
    rol: RolDelegable
  ) {

    if (cargando || operando) {
      return;
    }

    setError("");
    setExito("");

    // No permitir modificar
    // los propios roles.

    if (
      usuario.id_usuario === idUsuarioActual
    ) {
      setError(
        "No puedes modificar los roles de tu propia cuenta."
      );
      return;
    }

    // Validar cuenta activa.

    if (!usuario.usuario_activo) {
      setError(
        "La cuenta del usuario está inactiva."
      );
      return;
    }

    // Validar DNI.

    if (!tieneDniValido(usuario)) {
      setError(
        "El usuario debe registrar su DNI."
      );
      return;
    }

    // Validar rol base.

    if (
      !usuario.paciente_activo ||
      !usuario.roles.includes("paciente")
    ) {
      setError(
        "El usuario debe tener el rol y la ficha de paciente activos."
      );
      return;
    }

    const asignado =
      usuario.roles.includes(rol);

    // No exige perfil profesional
    // para ASIGNAR psicólogo.

    if (
      rol === "psicologo" &&
      asignado &&
      usuario.psicologo_activo
    ) {
      setError(
        "Primero debes desactivar el perfil profesional antes de retirar el rol psicólogo."
      );
      return;
    }

    setConfirmacion({
      id_usuario: usuario.id_usuario,
      nombre: nombreCompleto(usuario),
      rol,
      accion: asignado
        ? "revocar"
        : "asignar"
    });
  }

  // =====================================
  // CONFIRMAR CAMBIO DE ROL
  // =====================================

  async function confirmarCambio() {

    if (!confirmacion || operando) {
      return;
    }

    const operacion = confirmacion;

    setOperando(true);
    setError("");
    setExito("");

    try {

      const respuesta = await fetch(
        `/api/usuarios/admin/${operacion.id_usuario}/roles`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            rol: operacion.rol,
            accion: operacion.accion
          }),
          cache: "no-store"
        }
      );

      const datos: RespuestaOperacion =
        await respuesta.json();

      if (
        !respuesta.ok ||
        datos.success !== true
      ) {
        throw new Error(
          datos.message ||
          "No se pudo modificar el rol."
        );
      }

      const verbo =
        operacion.accion === "asignar"
          ? "asignado"
          : "retirado";

      setExito(
        `Rol ${nombresRoles[operacion.rol]} ` +
        `${verbo} correctamente a ` +
        `${operacion.nombre}.`
      );

      setConfirmacion(null);

      // Consultar nuevamente PostgreSQL.
      setRecarga(
        (actual) => actual + 1
      );

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "No se pudo realizar la operación."
      );

      setConfirmacion(null);

    } finally {

      setOperando(false);

    }
  }

  // =====================================
  // ESTADÍSTICAS
  // =====================================

  const activos = usuarios.filter(
    (usuario) => usuario.usuario_activo
  ).length;

  const inactivos =
    usuarios.length - activos;

  const conRolesAdicionales = usuarios.filter(
    (usuario) =>
      usuario.roles.some(
        (rol) => rol !== "paciente"
      )
  ).length;

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="gus-contenedor">

      {/* VOLVER */}

      <button
        type="button"
        className="gus-volver"
        onClick={onVolver}
        disabled={operando}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="gus-encabezado">

        <div>
          <span className="gus-etiqueta">
            ADMINISTRACIÓN
          </span>

          <h2>Gestión de usuarios</h2>

          <p>
            Consulta las cuentas registradas
            y administra sus permisos.
          </p>
        </div>

        <button
          type="button"
          className="gus-secundario"
          onClick={actualizarListado}
          disabled={cargando || operando}
        >
          Actualizar
        </button>

      </div>

      {/* BÚSQUEDA */}

      <form
        className="gus-busqueda"
        onSubmit={buscarUsuarios}
      >

        <div className="gus-campo">

          <label htmlFor="gus-buscar">
            Buscar usuario
          </label>

          <input
            id="gus-buscar"
            type="search"
            placeholder="DNI, nombre, apellido o correo"
            value={busqueda}
            maxLength={100}
            onChange={(evento) =>
              setBusqueda(evento.target.value)
            }
          />

        </div>

        <button
          type="submit"
          className="gus-principal"
          disabled={cargando || operando}
        >
          Buscar
        </button>

        <button
          type="button"
          className="gus-secundario"
          onClick={limpiarBusqueda}
          disabled={cargando || operando}
        >
          Limpiar
        </button>

      </form>

      {/* RESUMEN */}

      <div className="gus-resumen">

        <div className="gus-indicador">
          <span>Usuarios mostrados</span>
          <strong>{usuarios.length}</strong>
        </div>

        <div className="gus-indicador">
          <span>Activos</span>
          <strong>{activos}</strong>
        </div>

        <div className="gus-indicador">
          <span>Inactivos</span>
          <strong>{inactivos}</strong>
        </div>

        <div className="gus-indicador">
          <span>Con roles adicionales</span>
          <strong>{conRolesAdicionales}</strong>
        </div>

      </div>

      {/* MENSAJES */}

      {exito && (
        <div
          className="gus-exito"
          role="status"
        >
          {exito}
        </div>
      )}

      {error && (
        <div
          className="gus-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* RESULTADOS */}

      {cargando ? (

        <div className="gus-vacio">
          <h3>Cargando usuarios...</h3>
        </div>

      ) : usuarios.length === 0 ? (

        <div className="gus-vacio">

          <div className="gus-vacio-icono">
            👥
          </div>

          <h3>No se encontraron usuarios</h3>

          <p>
            No existen cuentas que coincidan
            con la búsqueda realizada.
          </p>

        </div>

      ) : (

        <div className="gus-listado">

          {usuarios.map((usuario) => {

            const esMiCuenta =
              usuario.id_usuario ===
              idUsuarioActual;

            const expandido =
              usuarioExpandido ===
              usuario.id_usuario;

            const requisitosBase =
              usuario.usuario_activo &&
              usuario.paciente_activo &&
              usuario.roles.includes("paciente") &&
              tieneDniValido(usuario);

            return (
              <article
                className="gus-tarjeta"
                key={usuario.id_usuario}
              >

                {/* IDENTIDAD */}

                <div className="gus-usuario-header">

                  <div className="gus-identidad">

                    <div className="gus-avatar">
                      {usuario.nombres
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    <div>
                      <span className="gus-etiqueta">
                        USUARIO REGISTRADO
                      </span>

                      <h3>
                        {nombreCompleto(usuario)}
                      </h3>

                      <p>
                        {mostrarDato(
                          usuario.correo
                        )}
                      </p>
                    </div>

                  </div>

                  <span
                    className={
                      usuario.usuario_activo
                        ? "gus-estado activo"
                        : "gus-estado inactivo"
                    }
                  >
                    {usuario.usuario_activo
                      ? "Activo"
                      : "Inactivo"}
                  </span>

                </div>

                {/* ROLES */}

                <div className="gus-roles-actuales">

                  {usuario.roles.map((rol) => (
                    <span key={rol}>
                      {traducirRol(rol)}
                    </span>
                  ))}

                </div>

                {esMiCuenta && (
                  <p className="gus-informacion">
                    Esta es tu cuenta actual.
                    No puedes modificar tus propios roles.
                  </p>
                )}

                {!tieneDniValido(usuario) && (
                  <p className="gus-advertencia">
                    Este usuario debe completar
                    su DNI antes de recibir
                    roles adicionales.
                  </p>
                )}

                {/* VER DATOS PERSONALES */}

                <button
                  type="button"
                  className="gus-secundario"
                  aria-expanded={expandido}
                  onClick={() =>
                    setUsuarioExpandido(
                      expandido
                        ? null
                        : usuario.id_usuario
                    )
                  }
                >
                  {expandido
                    ? "Ocultar información personal"
                    : "Ver información personal"}
                </button>

                {expandido && (
                  <div className="gus-detalle">

                    <h4>Datos personales</h4>

                    <div className="gus-grid-datos">

                      <div>
                        <span>DNI</span>
                        <strong>
                          {mostrarDato(usuario.dni)}
                        </strong>
                      </div>

                      <div>
                        <span>Nombres</span>
                        <strong>
                          {usuario.nombres}
                        </strong>
                      </div>

                      <div>
                        <span>Apellido paterno</span>
                        <strong>
                          {usuario.apellido_paterno}
                        </strong>
                      </div>

                      <div>
                        <span>Apellido materno</span>
                        <strong>
                          {mostrarDato(
                            usuario.apellido_materno
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Correo</span>
                        <strong>
                          {mostrarDato(usuario.correo)}
                        </strong>
                      </div>

                      <div>
                        <span>Teléfono</span>
                        <strong>
                          {mostrarDato(usuario.telefono)}
                        </strong>
                      </div>

                      <div>
                        <span>Sexo</span>
                        <strong>
                          {mostrarDato(usuario.sexo)}
                        </strong>
                      </div>

                      <div>
                        <span>Fecha de nacimiento</span>
                        <strong>
                          {mostrarNacimiento(
                            usuario.fecha_nacimiento
                          )}
                        </strong>
                      </div>

                      <div className="gus-dato-ancho">
                        <span>Dirección</span>
                        <strong>
                          {mostrarDato(
                            usuario.direccion
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Fecha de registro</span>
                        <strong>
                          {mostrarFechaRegistro(
                            usuario.fecha_registro
                          )}
                        </strong>
                      </div>

                      <div>
                        <span>Ficha de paciente</span>
                        <strong>
                          {usuario.paciente_activo
                            ? "Activa"
                            : "Inactiva"}
                        </strong>
                      </div>

                      <div>
                        <span>Perfil profesional</span>
                        <strong>
                          {!usuario.tiene_perfil_psicologo
                            ? "Sin completar"
                            : usuario.psicologo_activo
                              ? "Activo"
                              : "Inactivo"}
                        </strong>
                      </div>

                    </div>

                  </div>
                )}

                {/* GESTIÓN DE ROLES */}

                <div className="gus-gestion-roles">

                  <h4>Administrar roles</h4>

                  <p>
                    El rol Paciente se conserva.
                    Puedes otorgar permisos
                    adicionales a cuentas activas.
                  </p>

                  <div className="gus-grid-roles">

                    {rolesDelegables.map((rol) => {

                      const asignado =
                        usuario.roles.includes(rol);

                      // Solamente bloqueamos retirar
                      // el rol psicólogo si su perfil
                      // está actualmente activo.

                      const bloqueoPsicologo =
                        rol === "psicologo" &&
                        asignado &&
                        usuario.psicologo_activo;

                      const deshabilitado =
                        esMiCuenta ||
                        !requisitosBase ||
                        bloqueoPsicologo ||
                        cargando ||
                        operando;

                      return (
                        <div
                          className="gus-rol"
                          key={rol}
                        >

                          <div>
                            <strong>
                              {nombresRoles[rol]}
                            </strong>

                            <span>
                              {asignado
                                ? "Rol asignado"
                                : "Sin asignar"}
                            </span>
                          </div>

                          <button
                            type="button"
                            className={
                              asignado
                                ? "gus-peligro"
                                : "gus-principal"
                            }
                            disabled={deshabilitado}
                            onClick={() =>
                              solicitarCambio(
                                usuario,
                                rol
                              )
                            }
                          >
                            {asignado
                              ? "Retirar"
                              : "Asignar"}
                          </button>

                        </div>
                      );
                    })}

                  </div>

                  {/* INFORMACIÓN DEL PSICÓLOGO */}

                  {usuario.roles.includes(
                    "psicologo"
                  ) ? (

                    <p className="gus-ayuda">
                      El usuario ya tiene el rol
                      Psicólogo. Podrá completar
                      su colegiatura, formación,
                      CV y certificaciones desde
                      su perfil profesional.
                      Para aparecer en las
                      reservas necesitará la
                      verificación y habilitación
                      administrativa.
                    </p>

                  ) : (

                    <p className="gus-ayuda">
                      Puedes asignar el rol
                      Psicólogo aunque todavía
                      no exista un perfil profesional.
                      El usuario completará sus
                      credenciales después.
                    </p>

                  )}

                  {usuario.roles.includes(
                    "psicologo"
                  ) && usuario.psicologo_activo && (

                    <p className="gus-advertencia">
                      Para retirar el rol
                      Psicólogo, primero revisa
                      las citas existentes y
                      desactiva su perfil
                      profesional.
                    </p>

                  )}

                  <p className="gus-ayuda">
                    El rol Administrador otorga
                    permisos privilegiados.
                    Asígnalo únicamente a
                    personal autorizado.
                  </p>

                </div>

                <div className="gus-pie">
                  ID de usuario: {usuario.id_usuario}
                </div>

              </article>
            );
          })}

        </div>
      )}

      <p className="gus-nota">
        La consulta administrativa recupera
        hasta 50 usuarios por búsqueda.
        Los indicadores corresponden a
        los registros mostrados.
      </p>

      {/* MODAL DE CONFIRMACIÓN */}

      {confirmacion && (

        <div className="gus-modal-fondo">

          <div
            className="gus-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gus-modal-titulo"
          >

            <span className="gus-etiqueta">
              CONFIRMACIÓN ADMINISTRATIVA
            </span>

            <h3 id="gus-modal-titulo">
              {confirmacion.accion === "asignar"
                ? "Asignar rol"
                : "Retirar rol"}
            </h3>

            <p>
              Estás por{" "}
              <strong>
                {confirmacion.accion === "asignar"
                  ? "asignar"
                  : "retirar"}
              </strong>{" "}
              el rol{" "}
              <strong>
                {nombresRoles[confirmacion.rol]}
              </strong>{" "}
              a:
            </p>

            <div className="gus-modal-usuario">
              {confirmacion.nombre}
            </div>

            {confirmacion.rol === "psicologo" &&
              confirmacion.accion === "asignar" && (

                <div className="gus-informacion">
                  El usuario obtendrá acceso
                  al rol Psicólogo, pero no
                  estará habilitado para
                  recibir reservas hasta
                  completar y aprobar su
                  perfil profesional.
                </div>

              )}

            {confirmacion.rol === "administrador" && (

              <div className="gus-advertencia">
                Este rol permite acceder a
                operaciones administrativas
                privilegiadas del sistema.
                Verifica que la cuenta
                pertenezca a una persona
                autorizada.
              </div>

            )}

            <div className="gus-modal-acciones">

              <button
                type="button"
                className="gus-secundario"
                disabled={operando}
                onClick={() =>
                  setConfirmacion(null)
                }
              >
                Cancelar
              </button>

              <button
                type="button"
                className={
                  confirmacion.accion === "revocar"
                    ? "gus-peligro"
                    : "gus-principal"
                }
                disabled={operando}
                onClick={() =>
                  void confirmarCambio()
                }
              >
                {operando
                  ? "Procesando..."
                  : "Confirmar cambio"}
              </button>

            </div>

          </div>

        </div>

      )}

    </section>
  );
}
