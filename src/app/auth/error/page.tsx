import Link from "next/link";

export default function AuthErrorPage() {
  return <main className="grid min-h-screen place-items-center bg-background p-5 text-foreground"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8"><h1 className="text-xl font-semibold">No se pudo verificar la cuenta</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">El enlace pudo haber caducado o ya se utilizó. Solicita uno nuevo e inténtalo otra vez.</p><Link className="mt-6 inline-flex min-h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground" href="/auth/login">Volver al inicio de sesión</Link></section></main>;
}
