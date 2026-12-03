import Link from "next/link";
import { ResetPasswordForm } from "../../components/reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="narrow">
      <p className="eyebrow">Kubo Maker</p>
      <h1>Nueva contraseña</h1>
      <ResetPasswordForm token={params.token ?? ""} />
      <p className="meta">
        <Link href="/login">Volver al ingreso</Link>
      </p>
    </main>
  );
}
