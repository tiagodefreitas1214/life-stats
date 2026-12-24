// What the page shows instead of itself when it can't open its database: the app's name and why.
import { Header } from './Header';

export function StartProblem({ message }: { message: string }) {
  return (
    <>
      <Header />
      <main className="wrap">
        <div className="notice error" role="alert">
          {message}
        </div>
      </main>
    </>
  );
}
