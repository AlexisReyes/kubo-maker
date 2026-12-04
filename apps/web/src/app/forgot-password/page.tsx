import Link from "next/link";
import { BrandMark } from "../../components/brand-mark";
import { ForgotPasswordForm } from "../../components/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="narrow">
      <BrandMark size="auth" priority />
      <p className="eyebrow">Kubo Maker</p>
      <h1>Recuperar contraseña</h1>
      <ForgotPasswordForm />
      <p className="meta">
        <Link href="/login">Volver al ingreso</Link>
      </p>
    </main>
  );
}
