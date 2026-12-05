
import { useState } from "react";

// =====================================
// MÓDULOS DE PACIENTE
// =====================================

import ReservarCita from "./ReservarCita";
import MisCitas from "./MisCitas";
import MisPagos from "./MisPagos";
import MisReprogramaciones from "./MisReprogramaciones";

// =====================================
// MÓDULOS DE RECEPCIÓN
// =====================================

import AgendaRecepcion from "./AgendaRecepcion";
import VerificacionPagos from "./VerificacionPagos";
import ReprogramacionesRecepcion from "./ReprogramacionesRecepcion";
import ControlAsistencia from "./ControlAsistencia";

// =====================================
// MÓDULOS DE ADMINISTRACIÓN
// =====================================

import GestionPsicologos from "./GestionPsicologos";
import GestionServicios from "./GestionServicios";
import GestionHorarios from "./GestionHorarios";
import GestionCitas from "./GestionCitas";
import GestionUsuarios from "./GestionUsuarios";


// =====================================
// MÓDULOS DEL PSICÓLOGO
// =====================================

import MiAgendaPsicologo from "./MiAgendaPsicologo";
import MisHorariosPsicologo from "./MisHorariosPsicologo";
import MisCitasPsicologo from "./MisCitasPsicologo";
import MiPerfilProfesional from "./MiPerfilProfesional";

// =====================================
// PERFIL PERSONAL
// =====================================

import MiPerfil from "./MiPerfil";

import "./PanelInicio.css";

// =====================================
// TIPOS
// =====================================

export interface PerfilUsuario {
  id_usuario: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  correo: string;
  activo: boolean;
  roles: string[];
}

type Rol =
  | "administrador"
  | "recepcionista"
  | "paciente"
  | "psicologo";

type Vista =
  | "mi-perfil-profesional"
  | "gestion-usuarios"
  | "panel"
  | "gestion-psicologos"
  | "gestion-servicios"
  | "gestion-horarios"
  | "gestion-citas"
  | "reserva"
  | "mis-citas"
  | "mis-pagos"
  | "mis-reprogramaciones"
  | "agenda-recepcion"
  | "verificacion-pagos"
  | "reprogramaciones-recepcion"
  | "control-asistencia"
  | "mi-agenda-psicologo"
  | "mis-horarios-psicologo"
  | "mis-citas-psicologo";

interface Props {
  usuario: PerfilUsuario;
  token: string;
  onSalir: () => void;

  onPerfilActualizado: (
    nombres: string,
    apellidoPaterno: string,
    apellidoMaterno: string
  ) => void;
}

interface Modulo {
  titulo: string;
  descripcion: string;
  icono: string;
  accion?: Vista;
}

// =====================================
// CONFIGURACIÓN DE ROLES
// =====================================

const nombresRoles: Record<Rol, string> = {
  administrador: "Administrador",
  recepcionista: "Recepcionista",
  paciente: "Paciente",
  psicologo: "Psicólogo"
};

const iconosRoles: Record<Rol, string> = {
  administrador: "⚙️",
  recepcionista: "📋",
  paciente: "💚",
  psicologo: "🧠"
};

const ordenRoles: Rol[] = [
  "administrador",
  "recepcionista",
  "paciente",
  "psicologo"
];

// =====================================
// MÓDULOS DE CADA ROL
// =====================================

const modulos: Record<Rol, Modulo[]> = {

  administrador: [
    {
      titulo: "Gestión de psicólogos",
      descripcion:
        "Registrar y administrar perfiles profesionales.",
      icono: "🧠",
      accion: "gestion-psicologos"
    },
    {
      titulo: "Servicios",
      descripcion:
        "Registrar, editar y administrar servicios.",
      icono: "📋",
      accion: "gestion-servicios"
    },
    {
      titulo: "Horarios",
      descripcion:
        "Configurar horarios semanales y bloqueos.",
      icono: "📅",
      accion: "gestion-horarios"
    },
    {
      titulo: "Citas",
      descripcion:
        "Supervisar las reservas del centro.",
      icono: "🗓️",
      accion: "gestion-citas"
    },

    {
      titulo: "Gestión de usuarios",
      descripcion:
        "Consultar cuentas y administrar los roles del sistema.",
      icono: "👥",
      accion: "gestion-usuarios"
    }

  ],

  recepcionista: [
    {
      titulo: "Agenda de citas",
      descripcion:
        "Consultar las reservas y sus estados.",
      icono: "📅",
      accion: "agenda-recepcion"
    },
    {
      titulo: "Verificación de pagos",
      descripcion:
        "Revisar comprobantes y verificar anticipos.",
      icono: "💳",
      accion: "verificacion-pagos"
    },
    {
      titulo: "Reprogramaciones",
      descripcion:
        "Revisar y resolver solicitudes de cambio.",
      icono: "🔄",
      accion: "reprogramaciones-recepcion"
    },
    {
      titulo: "Control de asistencia",
      descripcion:
        "Registrar atenciones e inasistencias.",
      icono: "✅",
      accion: "control-asistencia"
    }
  ],

  paciente: [
    {
      titulo: "Reservar cita",
      descripcion:
        "Elegir un servicio, psicólogo y horario.",
      icono: "📆",
      accion: "reserva"
    },
    {
      titulo: "Mis citas",
      descripcion:
        "Consultar, cancelar y solicitar cambios.",
      icono: "🗓️",
      accion: "mis-citas"
    },
    {
      titulo: "Mis pagos",
      descripcion:
        "Consultar importes y presentar comprobantes.",
      icono: "💳",
      accion: "mis-pagos"
    },
    {
      titulo: "Reprogramaciones",
      descripcion:
        "Consultar las solicitudes y sus estados.",
      icono: "🔄",
      accion: "mis-reprogramaciones"
    }
  ],

  psicologo: [
    {
      titulo: "Mi agenda",
      descripcion:
        "Consultar las sesiones asignadas.",
      icono: "📅",
      accion: "mi-agenda-psicologo"
    },
    {
      titulo: "Mis horarios",
      descripcion:
        "Consultar mi disponibilidad semanal.",
      icono: "⏰",
      accion: "mis-horarios-psicologo"
    },
    {
      titulo: "Mis citas",
      descripcion:
        "Consultar próximas citas e historial.",
      icono: "🗓️",
      accion: "mis-citas-psicologo"
    },

    {
      titulo: "Mi perfil profesional",
      descripcion:
        "Completar credenciales, formación y consultar documentos profesionales.",
      icono: "👤",
      accion: "mi-perfil-profesional"
    }

  ]
};

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function PanelInicio({
  usuario,
  token,
  onSalir,
  onPerfilActualizado
}: Props) {

  // =====================================
  // ESTADOS
  // =====================================

  const rolesDisponibles = ordenRoles.filter(
    (rol) => usuario.roles.includes(rol)
  );

  const [rolActivo, setRolActivo] =
    useState<Rol | null>(
      rolesDisponibles[0] ?? null
    );

  const [vista, setVista] =
    useState<Vista>("panel");

  const [mostrarPerfil, setMostrarPerfil] =
    useState(false);

  // =====================================
  // INFORMACIÓN DEL USUARIO
  // =====================================

  const nombreCompleto = [
    usuario.nombres,
    usuario.apellido_paterno
  ]
    .filter(Boolean)
    .join(" ");

  const inicialUsuario = usuario.nombres
    ?.trim()
    .charAt(0)
    .toUpperCase() || "U";

  // =====================================
  // NAVEGACIÓN
  // =====================================

  function seleccionarRol(rol: Rol) {
    setRolActivo(rol);
    setVista("panel");
    setMostrarPerfil(false);
  }

  function volverAlPanel() {
    setVista("panel");
    setMostrarPerfil(false);
  }

  function abrirPerfil() {
    setMostrarPerfil(true);
  }

  function cerrarPerfil() {
    setMostrarPerfil(false);
    setVista("panel");
  }

  // =====================================
  // TARJETAS DE LOS MÓDULOS
  // =====================================

  function renderizarModulo(modulo: Modulo) {

    const contenido = (
      <>
        <div className="panel-modulo-icono">
          {modulo.icono}
        </div>

        <h3>{modulo.titulo}</h3>

        <p>{modulo.descripcion}</p>

        <div className="panel-modulo-pie">
          {modulo.accion
            ? "Abrir módulo →"
            : "Pantalla por implementar"}
        </div>
      </>
    );

    if (modulo.accion) {
      const accion = modulo.accion;

      return (
        <button
          key={modulo.titulo}
          type="button"
          className="panel-modulo"
          onClick={() => {
            setVista(accion);
            setMostrarPerfil(false);
          }}
        >
          {contenido}
        </button>
      );
    }

    return (
      <article
        key={modulo.titulo}
        className="panel-modulo"
      >
        {contenido}
      </article>
    );
  }

  // =====================================
  // CONTENIDO SEGÚN EL ROL
  // =====================================

  function renderizarContenido() {

    if (!rolActivo) {
      return (
        <div className="panel-sin-roles">
          <h2>Sin roles habilitados</h2>
          <p>
            Tu cuenta todavía no tiene un rol
            autorizado para utilizar el sistema.
          </p>
        </div>
      );
    }

    // ===================================
    // ADMINISTRADOR
    // ===================================

    if (rolActivo === "administrador") {
      switch (vista) {

        case "gestion-psicologos":
          return (
            <GestionPsicologos
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "gestion-servicios":
          return (
            <GestionServicios
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "gestion-horarios":
          return (
            <GestionHorarios
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "gestion-citas":
          return (
            <GestionCitas
              token={token}
              onVolver={volverAlPanel}
            />
          );

          case "gestion-usuarios":
            return (
              <GestionUsuarios
                token={token}
                idUsuarioActual={usuario.id_usuario}
                onVolver={volverAlPanel}
              />
            );
      }
    }

    // ===================================
    // RECEPCIONISTA
    // ===================================

    if (rolActivo === "recepcionista") {
      switch (vista) {

        case "agenda-recepcion":
          return (
            <AgendaRecepcion
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "verificacion-pagos":
          return (
            <VerificacionPagos
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "reprogramaciones-recepcion":
          return (
            <ReprogramacionesRecepcion
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "control-asistencia":
          return (
            <ControlAsistencia
              token={token}
              onVolver={volverAlPanel}
            />
          );
      }
    }

    // ===================================
    // PACIENTE
    // ===================================

    if (rolActivo === "paciente") {
      switch (vista) {

        case "reserva":
          return (
            <ReservarCita
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "mis-citas":
          return (
            <MisCitas
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "mis-pagos":
          return (
            <MisPagos
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "mis-reprogramaciones":
          return (
            <MisReprogramaciones
              token={token}
              onVolver={volverAlPanel}
            />
          );
      }
    }

    // ===================================
    // PSICÓLOGO
    // ===================================

    if (rolActivo === "psicologo") {
      switch (vista) {

        case "mi-agenda-psicologo":
          return (
            <MiAgendaPsicologo
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "mis-horarios-psicologo":
          return (
            <MisHorariosPsicologo
              token={token}
              onVolver={volverAlPanel}
            />
          );

        case "mis-citas-psicologo":
          return (
            <MisCitasPsicologo
              token={token}
              onVolver={volverAlPanel}
            />
          );
        
        
          case "mi-perfil-profesional":
            return (
              <MiPerfilProfesional
                token={token}
                onVolver={volverAlPanel}
              />
            );
      }
    }

    // ===================================
    // PANEL PRINCIPAL DEL ROL
    // ===================================

    return (
      <>
        <div className="panel-titulo-seccion">
          <div>
            <h2>
              Panel de {nombresRoles[rolActivo]}
            </h2>

            <p>
              Selecciona un módulo para continuar.
            </p>
          </div>

          <span className="panel-estado">
            Acceso autorizado
          </span>
        </div>

        <div className="panel-modulos">
          {modulos[rolActivo].map(
            renderizarModulo
          )}
        </div>
      </>
    );
  }

  // =====================================
  // INTERFAZ PRINCIPAL
  // =====================================

  return (
    <div className="panel-layout">

      {/* ================================
          MENÚ LATERAL
      ================================= */}

      <aside className="panel-sidebar">

        <div className="panel-marca">

          <div className="panel-logo">
            SV
          </div>

          <div className="panel-marca-texto">
            <strong>Sentido de Vida</strong>
            <span>Gestión de citas</span>
          </div>

        </div>

        <div className="panel-subtitulo">
          MIS ROLES
        </div>

        <nav
          className="panel-navegacion"
          aria-label="Seleccionar rol"
        >

          {rolesDisponibles.map((rol) => (
            <button
              key={rol}
              type="button"
              className={
                rolActivo === rol
                  ? "panel-rol seleccionado"
                  : "panel-rol"
              }
              aria-pressed={
                rolActivo === rol && !mostrarPerfil
              }
              onClick={() => seleccionarRol(rol)}
            >

              <span className="panel-rol-icono">
                {iconosRoles[rol]}
              </span>

              <span>
                {nombresRoles[rol]}
              </span>

            </button>
          ))}

        </nav>

        {/* No agregamos un segundo botón
            de Mi perfil en el menú. */}

        <div className="panel-sidebar-footer">

          <button
            type="button"
            className="panel-salir"
            onClick={onSalir}
          >
            Cerrar sesión
          </button>

        </div>

      </aside>

      {/* ================================
          CONTENIDO PRINCIPAL
      ================================= */}

      <main className="panel-contenido">

        {/* ==============================
            ENCABEZADO
        ============================== */}

        <header className="panel-header">

          <div className="panel-header-informacion">

            <span className="panel-etiqueta">
              SISTEMA DE GESTIÓN
            </span>

            <h1>Panel principal</h1>

            <p>
              Bienvenido, {nombreCompleto}
            </p>

          </div>

          {/* ÚNICO BOTÓN DE PERFIL.
              Ubicado a la derecha. */}

          <button
            type="button"
            className="panel-avatar panel-avatar-boton"
            title="Ver mi perfil"
            aria-label="Abrir mi perfil personal"
            onClick={abrirPerfil}
          >
            {inicialUsuario}
          </button>

        </header>

        {/* ==============================
            SECCIÓN CENTRAL
        ============================== */}

        <section className="panel-seccion">

          {mostrarPerfil ? (

            <MiPerfil
              token={token}
              roles={usuario.roles}
              onVolver={cerrarPerfil}
              onActualizado={onPerfilActualizado}
            />

          ) : (

            renderizarContenido()

          )}

        </section>

      </main>

    </div>
  );
}
