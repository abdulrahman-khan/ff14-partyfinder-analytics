import { useEffect, type ReactNode } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRevalidator,
} from "react-router";
import type { Route } from "./+types/root";
import "./app.css";

export const meta: Route.MetaFunction = () => [
  { title: "Party Finder Stats" },
  { name: "description", content: "When to post and join FFXIV Party Finder parties, by region, fight and job." },
];

export const links: Route.LinksFunction = () => [{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }];

function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function loader({ request }: Route.LoaderArgs) {
  const cookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)tz=([^;]+)/)?.[1];
  const zone = cookie ? decodeURIComponent(cookie) : "UTC";
  return { timeZone: validZone(zone) ? zone : "UTC" };
}

const PAGES = [
  { to: "/", label: "Dashboard" },
  { to: "/pipeline", label: "Pipeline" },
  { to: "/about", label: "About" },
];

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 pt-5 pb-2">
        <span className="font-semibold">Party Finder Stats</span>
        <nav className="flex gap-5 text-sm">
          {PAGES.map((page) => (
            <NavLink
              key={page.to}
              to={page.to}
              end={page.to === "/"}
              className={({ isActive }) =>
                `py-1 underline-offset-8 ${isActive ? "underline decoration-gold decoration-2" : "text-soft hover:text-ink"}`
              }
            >
              {page.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="antialiased">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const { revalidate } = useRevalidator();
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone === loaderData.timeZone) return;
    document.cookie = `tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    if (document.cookie.includes("tz=")) void revalidate();
  }, [loaderData.timeZone, revalidate]);

  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (!notFound) console.error(error);
  return (
    <Shell>
      <h1 className="text-2xl font-semibold">{notFound ? "Page not found" : "This page could not load"}</h1>
      <p className="mt-2 text-soft">{notFound ? "Check the address, or pick a page above." : "Try again in a minute."}</p>
    </Shell>
  );
}
