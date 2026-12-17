"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/src/lib/supabase/client";

export default function AuthForm({ mode }: { mode: "login" | "sign-up" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const isSignUp = mode === "sign-up";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          setMessage(error.message.toLowerCase().includes("password") ? "La contraseña no cumple los requisitos. Usa al menos 8 caracteres." : "No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo.");
        } else if (!data.session) {
          setMessage("Te enviamos un enlace de confirmación. Revisa tu correo para activar la cuenta.");
        } else {
          router.replace("/");
          router.refresh();
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          const normalized = error.message.toLowerCase();
          setMessage(normalized.includes("confirm") ? "Confirma tu correo electrónico antes de iniciar sesión." : normalized.includes("rate") ? "Se alcanzó el límite de intentos. Espera un momento y vuelve a intentarlo." : normalized.includes("invalid login credentials") ? "Correo electrónico o contraseña incorrectos." : "No se pudo iniciar sesión. Inténtalo de nuevo.");
        } else {
          router.replace("/");
          router.refresh();
        }
      }
    } catch {
      setMessage("No se pudo completar la solicitud. Inténtalo de nuevo más tarde.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background p-5 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-9">
        <Link href="/" className="text-sm font-medium text-primary hover:underline">Doble Fondo</Link>
        <h1 className="mt-7 text-2xl font-semibold tracking-tight">{isSignUp ? "Crea tu cuenta" : "Bienvenido de nuevo"}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{isSignUp ? "Registra una cuenta para empezar a realizar tus operaciones co" : "Inicia sesión para continuar con tu espacio de trabajo."}</p>
        <form className="mt-7 flex flex-col gap-4" onSubmit={handleSubmit}>
          <label className="flex flex-col gap-2 text-sm font-medium">Correo electrónico<input className="control" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="flex flex-col gap-2 text-sm font-medium">Contraseña<input className="control" type="password" autoComplete={isSignUp ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {message && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-muted px-3 py-2 text-sm leading-relaxed">{message}</p>}
          <button disabled={busy} className="mt-1 min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Procesando…" : isSignUp ? "Crear cuenta" : "Iniciar sesión"}</button>
        </form>
        <p className="mt-6 text-sm text-muted-foreground">{isSignUp ? "¿Ya tienes cuenta?" : "¿Aún no tienes cuenta?"} <Link className="font-medium text-primary hover:underline" href={isSignUp ? "/auth/login" : "/auth/sign-up"}>{isSignUp ? "Inicia sesión" : "Regístrate"}</Link></p>
      </section>
    </main>
  );
}
