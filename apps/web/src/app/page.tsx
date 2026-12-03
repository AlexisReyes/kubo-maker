import Link from "next/link";

export default function HomePage() {
  return (
    <main className="landing">
      <p className="eyebrow">Kubo Maker</p>
      <h1>Operación de impresión 3D</h1>
      <p>Inicia sesión para administrar usuarios y revisar la auditoría de acceso.</p>
      <div className="actions">
        <Link className="button" href="/login">
          Ingresar
        </Link>
        <Link className="button secondary" href="/panel">
          Ir al panel
        </Link>
      </div>
    </main>
  );
}
