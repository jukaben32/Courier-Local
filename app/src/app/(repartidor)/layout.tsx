import Link from "next/link";
import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { obtenerUsuarioActual } from "@/lib/sesion";
import { BotonSalir } from "./BotonSalir";
import { SincronizadorEntregas } from "./SincronizadorEntregas";

export default async function LayoutRepartidor({ children }: { children: React.ReactNode }) {
  const usuario = await obtenerUsuarioActual();
  // Sin usuario activo (sesión vencida o usuario desactivado) se cierra la sesión
  if (!usuario) redirect("/salir");
  if (usuario.rol !== "repartidor" || !usuario.repartidorId) redirect("/paquetes");

  return (
    <div className="mx-auto min-h-screen max-w-lg">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-tinta px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <nav aria-label="Principal" className="flex items-center gap-3">
          <Link href="/ruta" className="font-display text-base font-semibold sm:text-lg">Mi ruta</Link>
          <Link href="/mis-clientes" className="font-display text-base font-semibold sm:text-lg text-white/75">En vivo</Link>
          <Link href="/mi-resumen" className="font-display text-base font-semibold sm:text-lg text-white/75">Mi resumen</Link>
        </nav>
        <form action={cerrarSesion} className="flex items-center gap-3 text-sm">
          <span className="hidden text-white/70 sm:inline">{usuario.nombre}</span>
          <BotonSalir />
        </form>
      </header>
      <main className="px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
        <SincronizadorEntregas />
        {children}
      </main>
    </div>
  );
}
