import type { ReactNode } from "react";
import type { Route } from "./+types/about";

export const meta: Route.MetaFunction = () => [{ title: "About - Party Finder Stats" }];

function Answer({ id, question, children }: { id?: string; question: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-10 scroll-mt-6">
      <h2 className="text-lg font-semibold">{question}</h2>
      <div className="mt-2 space-y-3 leading-relaxed text-soft">{children}</div>
    </section>
  );
}

export default function About() {
  return (
    <div className="max-w-2xl">
      <h1 className="mt-3 text-xl font-semibold">How the numbers work</h1>
      <Answer question="Where does the data come from?">
        <p>
          A script reads the public listings on{" "}
          <a href="https://xivpf.com" className="text-ink underline underline-offset-4">
            xivpf.com
          </a>{" "}
          every 15 minutes. The stats are rebuilt from those copies in batches, so they are not live.
        </p>
      </Answer>
      <Answer id="filled" question="How do you know a party filled?">
        <p>
          It is an estimate. A full party leaves Party Finder at once, so it is never seen full. A party counts as filled
          if it was one player short when last updated and then disappeared. Some of those will have been cancelled.
        </p>
        <p>
          Parties seen only once are left out of the filled percentages. So are alliance raids and other content with
          more than eight players, because xivpf.com only shows one group of eight.
        </p>
      </Answer>
      <Answer question="How is time to fill measured?">
        <p>
          From when a party is first seen to the last time its listing changed. With a check every 15 minutes, it can be
          off by about that much.
        </p>
      </Answer>
      <Answer question="What changed when Party Finder went region-wide?">
        <p>
          Players used to see parties from one data center at a time. Since October 13, 2026 in Japan and November 10,
          2026 in North America and Europe, they see every party in their region.
        </p>
        <p>
          The dashboard shows the whole region by default. Picking a data center shows parties posted from there, even
          though anyone in the region can now join them.
        </p>
      </Answer>
      <Answer question="Can I look up a player?">
        <p>No. This site only has totals. Player names and party descriptions are not part of the data it can read.</p>
      </Answer>
      <p className="mt-12 text-sm text-soft">This is a fan project with no link to Square Enix.</p>
    </div>
  );
}
