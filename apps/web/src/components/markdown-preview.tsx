"use client";

import type { ReactNode } from "react";

type Block =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "paragraph"; text: string };

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`|\*.*?\*)/g).filter(Boolean);
  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={`${token}-${index}`} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return (
        <code
          key={`${token}-${index}`}
          className="rounded-md bg-paper px-1.5 py-0.5 font-mono text-[0.92em] text-ink"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("*") && token.endsWith("*")) {
      return (
        <em key={`${token}-${index}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <span key={`${token}-${index}`}>{token}</span>;
  });
}

function parseMarkdown(content: string): Block[] {
  const lines = content.split(/\r?\n/);
  const blocks: Block[] = [];
  let paragraphBuffer: string[] = [];
  let listBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length) {
      blocks.push({ kind: "paragraph", text: paragraphBuffer.join(" ").trim() });
      paragraphBuffer = [];
    }
  };

  const flushList = () => {
    if (listBuffer.length) {
      blocks.push({ kind: "list", items: listBuffer });
      listBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    if (line.startsWith("### ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", level: 3, text: line.slice(4).trim() });
      continue;
    }
    if (line.startsWith("## ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", level: 2, text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith("# ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", level: 1, text: line.slice(2).trim() });
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      flushParagraph();
      listBuffer.push(line.slice(2).trim());
      continue;
    }
    flushList();
    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

export function MarkdownPreview({ content }: { content: string }) {
  const blocks = parseMarkdown(content);

  return (
    <div className="space-y-4">
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          if (block.level === 1) {
            return (
              <h3 key={index} className="font-display text-2xl text-ink">
                {renderInlineMarkdown(block.text)}
              </h3>
            );
          }
          if (block.level === 2) {
            return (
              <h4
                key={index}
                className="text-xs uppercase tracking-[0.18em] text-ink/52"
              >
                {renderInlineMarkdown(block.text)}
              </h4>
            );
          }
          return (
            <h5 key={index} className="font-medium text-ink">
              {renderInlineMarkdown(block.text)}
            </h5>
          );
        }
        if (block.kind === "list") {
          return (
            <ul key={index} className="space-y-3">
              {block.items.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-7 text-ink/78">
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-moss/65" />
                  <span>{renderInlineMarkdown(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={index} className="text-sm leading-7 text-ink/78">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}
