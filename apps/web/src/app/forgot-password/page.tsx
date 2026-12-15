import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { BrandMark } from "@/components/brand-mark";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <Card className="w-full max-w-md">
        <CardHeader className="items-center gap-2 text-center">
          <BrandMark size="auth" priority />
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
          <CardTitle>Recuperar contraseña</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ForgotPasswordForm />
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/login" className="hover:underline">
              Volver al ingreso
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
