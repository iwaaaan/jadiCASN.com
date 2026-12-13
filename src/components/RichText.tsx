import React, { useMemo } from "react";

const ALLOWED_TAGS = new Set([
  "BR",
  "TABLE",
  "THEAD",
  "TBODY",
  "TFOOT",
  "TR",
  "TH",
  "TD",
  "P",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "UL",
  "OL",
  "LI",
  "IMG",
]);

function isSafeImageSrc(src: string): boolean {
  const s = src.trim();
  return s.startsWith("https://") || s.startsWith("http://") || s.startsWith("/storage/");
}

function nodeToReact(node: ChildNode, keyPrefix: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "IFRAME" ||
    tag === "OBJECT" ||
    tag === "EMBED"
  ) {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    nodeToReact(child, `${keyPrefix}-${idx}`)
  );

  if (!ALLOWED_TAGS.has(tag)) {
    return <React.Fragment key={keyPrefix}>{children}</React.Fragment>;
  }

  if (tag === "BR") {
    return <br key={keyPrefix} />;
  }

  if (tag === "IMG") {
    const src = el.getAttribute("src") || "";
    if (!isSafeImageSrc(src)) return null;
    return (
      <img
        key={keyPrefix}
        src={src.trim()}
        alt={el.getAttribute("alt") || "Gambar soal"}
        loading="lazy"
        className="my-2 max-h-72 max-w-full rounded-lg border border-border object-contain"
      />
    );
  }

  if (tag === "TABLE") {
    return (
      <div
        key={keyPrefix}
        className="my-3 w-full overflow-x-auto rounded-lg border border-border"
      >
        {/* Renders allowlisted HTML tables embedded inside imported SKD question stems */}
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  }

  if (tag === "TH" || tag === "TD") {
    const rawCol = parseInt(el.getAttribute("colspan") || "", 10);
    const rawRow = parseInt(el.getAttribute("rowspan") || "", 10);
    const colSpan = rawCol > 1 && rawCol <= 20 ? rawCol : undefined;
    const rowSpan = rawRow > 1 && rawRow <= 20 ? rawRow : undefined;
    const Tag = tag === "TH" ? "th" : "td";
    return (
      <Tag
        key={keyPrefix}
        colSpan={colSpan}
        rowSpan={rowSpan}
        className={
          tag === "TH"
            ? "border border-border bg-muted/60 px-3 py-2 text-left font-medium"
            : "border border-border px-3 py-2 align-top"
        }
      >
        {children}
      </Tag>
    );
  }

  const lower = tag.toLowerCase();
  const classNameMap: Record<string, string> = {
    p: "mb-2 last:mb-0 leading-relaxed",
    ul: "my-2 list-disc pl-5 space-y-1",
    ol: "my-2 list-decimal pl-5 space-y-1",
    li: "leading-relaxed",
    thead: "bg-muted/40",
  };

  return React.createElement(
    lower,
    { key: keyPrefix, className: classNameMap[lower] },
    children
  );
}

export function RichText({
  content,
  className,
}: {
  content?: string | null;
  className?: string;
}) {
  const nodes = useMemo(() => {
    const str = String(content ?? "");
    if (!str) return null;

    const looksLikeHtml = /<(table|br|p|b|strong|i|em|ul|ol|li|img)\b/i.test(str);
    if (!looksLikeHtml) {
      const lines = str.split(/\r?\n/);
      return lines.map((line, idx) => (
        <React.Fragment key={`line-${idx}`}>
          {line}
          {idx < lines.length - 1 ? <br /> : null}
        </React.Fragment>
      ));
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${str}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    if (!root) return str;

    return Array.from(root.childNodes).map((child, idx) =>
      nodeToReact(child, `node-${idx}`)
    );
  }, [content]);

  return <div className={className}>{nodes}</div>;
}

function renderInlineMarkdown(text: string, prefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`${prefix}-b-${idx}`} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${prefix}-c-${idx}`}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${prefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

export function SimpleMarkdown({ content }: { content?: string | null }) {
  const blocks = useMemo(() => {
    const lines = String(content || "").split(/\r?\n/);
    const out: React.ReactNode[] = [];
    let listItems: string[] = [];

    const flushList = (keyBase: string) => {
      if (listItems.length > 0) {
        out.push(
          <ul key={keyBase} className="my-2 list-disc pl-5 space-y-1 text-sm leading-relaxed">
            {listItems.map((item, idx) => (
              <li key={`${keyBase}-li-${idx}`}>
                {renderInlineMarkdown(item, `${keyBase}-li-${idx}`)}
              </li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line) {
        flushList(`list-end-${idx}`);
        return;
      }
      if (line.startsWith("### ")) {
        flushList(`list-h3-${idx}`);
        out.push(
          <h3 key={`h3-${idx}`} className="mt-4 mb-1.5 font-heading text-base font-semibold tracking-tight text-foreground">
            {renderInlineMarkdown(line.slice(4), `h3-${idx}`)}
          </h3>
        );
        return;
      }
      if (line.startsWith("## ")) {
        flushList(`list-h2-${idx}`);
        out.push(
          <h2 key={`h2-${idx}`} className="mt-5 mb-2 font-heading text-lg font-semibold tracking-tight text-foreground">
            {renderInlineMarkdown(line.slice(3), `h2-${idx}`)}
          </h2>
        );
        return;
      }
      if (line.startsWith("# ")) {
        flushList(`list-h1-${idx}`);
        out.push(
          <h1 key={`h1-${idx}`} className="mt-2 mb-3 font-heading text-xl font-semibold tracking-tight text-foreground">
            {renderInlineMarkdown(line.slice(2), `h1-${idx}`)}
          </h1>
        );
        return;
      }
      if (line.startsWith("- ") || line.startsWith("* ")) {
        listItems.push(line.slice(2));
        return;
      }
      if (line.startsWith("> ")) {
        flushList(`list-q-${idx}`);
        out.push(
          <blockquote
            key={`q-${idx}`}
            className="my-2 border-l-2 border-primary/40 bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
          >
            {renderInlineMarkdown(line.slice(2), `q-${idx}`)}
          </blockquote>
        );
        return;
      }

      flushList(`list-p-${idx}`);
      out.push(
        <p key={`p-${idx}`} className="my-2 text-sm leading-relaxed text-foreground/90">
          {renderInlineMarkdown(line, `p-${idx}`)}
        </p>
      );
    });

    flushList("list-final");
    return out;
  }, [content]);

  return <div className="flex flex-col">{blocks}</div>;
}
