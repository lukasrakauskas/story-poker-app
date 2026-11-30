import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Metadata } from "next";
import Markdown from "react-markdown";

export const metadata: Metadata = {
  title: "Changelog | Story Poker",
  description: "See what has changed in Story Poker.",
};

export default async function ChangelogPage() {
  const changelog = await readFile(
    resolve(process.cwd(), "../../CHANGELOG.md"),
    "utf8"
  );

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-8 sm:py-14">
      <article className="space-y-4 leading-7">
        <Markdown
          components={{
            h1: ({ children }) => (
              <h1 className="text-3xl font-semibold tracking-tight">
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 className="mt-10 border-t pt-6 text-xl font-semibold">
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="text-base font-semibold">{children}</h3>
            ),
            ul: ({ children }) => (
              <ul className="list-disc space-y-2 ps-5">{children}</ul>
            ),
            a: ({ children, href }) => (
              <a href={href} className="underline underline-offset-4">
                {children}
              </a>
            ),
          }}
        >
          {changelog}
        </Markdown>
      </article>
    </main>
  );
}
