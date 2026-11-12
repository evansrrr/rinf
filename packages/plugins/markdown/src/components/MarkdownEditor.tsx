import { useState } from "react";
import { renderMarkdown } from "../render";

export interface MarkdownEditorProps {
  /** Form field name (the submitted value). */
  name: string;
  defaultValue?: string;
  rows?: number;
  placeholder?: string;
  required?: boolean;
}

/**
 * A lightweight Markdown editor with Write / Preview tabs. It renders a
 * `textarea` under the hood (keeping plain-HTML form posts), so it drops in
 * anywhere a native `<textarea name="...">` was used.
 */
export function MarkdownEditor({
  name,
  defaultValue = "",
  rows = 8,
  placeholder,
  required,
}: MarkdownEditorProps) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [value, setValue] = useState(defaultValue);

  return (
    <div className="overflow-hidden rounded-md border border-neutral-300 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
      <div className="flex border-b border-neutral-200 bg-neutral-50">
        <TabButton active={tab === "write"} onClick={() => setTab("write")}>
          Write
        </TabButton>
        <TabButton active={tab === "preview"} onClick={() => setTab("preview")}>
          Preview
        </TabButton>
      </div>

      {tab === "write" ? (
        <textarea
          name={name}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={rows}
          required={required}
          placeholder={placeholder}
          className="block w-full resize-y border-0 bg-white px-3 py-2.5 leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
        />
      ) : (
        <div
          className="markdown-body min-h-[8rem] bg-white px-3 py-2.5"
          dangerouslySetInnerHTML={{ __html: value ? renderMarkdown(value) : "" }}
        >
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "border-b-2 border-primary text-primary"
          : "border-b-2 border-transparent text-neutral-500 hover:text-neutral-800"
      }`}
    >
      {children}
    </button>
  );
}
