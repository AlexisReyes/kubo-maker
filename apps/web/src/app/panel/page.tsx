import { requireSession } from "../../lib/session";

export default async function PanelPage() {
  const session = await requireSession();
  return (
    <section className="stack">
      <h1>Panel</h1>
      <p>
        Sesión de {session.email}. Los módulos comerciales todavía no forman parte de esta entrega.
      </p>
    </section>
  );
}
