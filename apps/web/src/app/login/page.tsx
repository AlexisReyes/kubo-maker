import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandMark } from "../../components/brand-mark";
import { LoginForm } from "../../components/login-form";
import { readSession } from "../../lib/session";

export default async function LoginPage() {
  const session = await readSession();
  if (session) {
    redirect("/panel");
  }

  return (
    <main className="narrow">
      <BrandMark size="auth" priority />
      <p className="eyebrow">Kubo Maker</p>
      <h1>Iniciar sesión</h1>
      <LoginForm />
      <p className="meta">
        <Link href="/forgot-password">Olvidé mi contraseña</Link>
      </p>
    </main>
  );
}
