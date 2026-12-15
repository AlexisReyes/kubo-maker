import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function HomePage() {
  return (
    <AuthShell>
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center gap-3">
          <BrandMark size="auth" priority />
          <p className="text-sm font-bold tracking-wide text-primary uppercase">Kubo Maker</p>
          <CardTitle>Operación de impresión 3D</CardTitle>
          <CardDescription>
            Inicia sesión para administrar usuarios y revisar la auditoría de acceso.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link href="/login">Ingresar</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/panel">Ir al panel</Link>
          </Button>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
