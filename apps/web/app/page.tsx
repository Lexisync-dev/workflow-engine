import { listWorkflows } from "./actions";
import { Library } from "./library";

export const dynamic = "force-dynamic";

export default async function Home() {
  const workflows = await listWorkflows();
  return (
    <>
      <header>
        <div className="wrap bar">
          <strong>
            <span className="logo" aria-hidden="true">
              ⌘
            </span>{" "}
            Workflow Engine
          </strong>
          <span className="status" data-online={!!workflows}>
            {workflows ? "API connected" : "API unavailable"}
          </span>
        </div>
      </header>
      <main className="wrap">
        {workflows ? (
          <Library workflows={workflows} />
        ) : (
          <section className="empty">
            <h1>Workflows unavailable</h1>
            <p>Check that the API is running.</p>
            <form action="/">
              <button type="submit">Try again</button>
            </form>
          </section>
        )}
      </main>
    </>
  );
}
