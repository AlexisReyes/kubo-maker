import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { BrandMark } from "@/components/brand-mark";
import { LoginForm } from "@/components/login-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readSession } from "@/lib/session";

export default async function LoginPage() {
  const session = await readSession();
  if (session) {
    redirect("/panel");
  }

  return (
    <AuthShell>
      <Card className="w-full max-w-md">
        <CardHeader className="items-center gap-2 text-center">
          <BrandMark size="auth" priority />
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
          <CardTitle>Iniciar sesión</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <LoginForm />
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/forgot-password" className="hover:underline">
              Olvidé mi contraseña
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
