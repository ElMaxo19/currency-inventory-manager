import Link from "next/link";
import { CircleDollarSign, LockKeyhole } from "lucide-react";
import AppShell from "@/src/features/app/app-shell";
import { createClient } from "@/src/lib/supabase/server";

export default async function AppEntry() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) return <AppShell />;

  return (
    <main className="grid min-h-screen place-items-center bg-background p-5 text-foreground">
      <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 shadow-sm sm:p-10">
        <div className="mb-8 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><CircleDollarSign aria-hidden="true" /></span>
          <div><p className="font-semibold tracking-tight">Doble Fondo</p><p className="text-sm text-muted-foreground">Control financiero e inventario</p></div>
        </div>
        <div className="mb-6 grid size-12 place-items-center rounded-xl bg-muted text-primary"><LockKeyhole aria-hidden="true" /></div>
        <h1 className="text-balance text-2xl font-semibold tracking-tight">Tu operación, en un solo lugar.</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Inicia sesión para consultar tus saldos, administrar existencias y registrar ventas con cálculo FIFO.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/auth/login" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Iniciar sesión</Link>
          <Link href="/auth/sign-up" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted">Crear cuenta</Link>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">Tus registros quedan protegidos y separados por cuenta.</p>
      </section>
    </main>
  );
}
