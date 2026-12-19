"use client";
import {
  EditorContent,
  useEditor,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import {
  Bold,
  Code,
  FoldHorizontal,
  Heading2,
  Heading3,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  UnfoldHorizontal,
} from "lucide-react";
import type { DocContent } from "@/lib/domain/solution-design";
import { useWideText } from "./preferences";

const tools: {
  label: string;
  icon: typeof Bold;
  run: (e: Editor) => void;
  active: (e: Editor) => boolean;
}[] = [
  {
    label: "Heading",
    icon: Heading2,
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
    active: (e) => e.isActive("heading", { level: 2 }),
  },
  {
    label: "Subheading",
    icon: Heading3,
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
    active: (e) => e.isActive("heading", { level: 3 }),
  },
  {
    label: "Bold",
    icon: Bold,
    run: (e) => e.chain().focus().toggleBold().run(),
    active: (e) => e.isActive("bold"),
  },
  {
    label: "Italic",
    icon: Italic,
    run: (e) => e.chain().focus().toggleItalic().run(),
    active: (e) => e.isActive("italic"),
  },
  {
    label: "Strikethrough",
    icon: Strikethrough,
    run: (e) => e.chain().focus().toggleStrike().run(),
    active: (e) => e.isActive("strike"),
  },
  {
    label: "Bulleted list",
    icon: List,
    run: (e) => e.chain().focus().toggleBulletList().run(),
    active: (e) => e.isActive("bulletList"),
  },
  {
    label: "Numbered list",
    icon: ListOrdered,
    run: (e) => e.chain().focus().toggleOrderedList().run(),
    active: (e) => e.isActive("orderedList"),
  },
  {
    label: "Checklist",
    icon: ListChecks,
    run: (e) => e.chain().focus().toggleTaskList().run(),
    active: (e) => e.isActive("taskList"),
  },
  {
    label: "Quote",
    icon: Quote,
    run: (e) => e.chain().focus().toggleBlockquote().run(),
    active: (e) => e.isActive("blockquote"),
  },
  {
    label: "Code block",
    icon: Code,
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
    active: (e) => e.isActive("codeBlock"),
  },
  {
    label: "Divider",
    icon: Minus,
    run: (e) => e.chain().focus().setHorizontalRule().run(),
    active: () => false,
  },
];

export function DesignDoc({
  content,
  onChange,
  canEdit,
  title,
  meta,
}: {
  content: DocContent;
  onChange: (next: DocContent) => void;
  canEdit: boolean;
  title: React.ReactNode;
  meta: React.ReactNode;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: canEdit,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder:
          "Write requirements, research, notes… Use # for headings, - for lists, [ ] for a checklist.",
      }),
    ],
    content: content as JSONContent,
    editorProps: {
      attributes: { class: "sd-prose", "aria-label": "Page content" },
    },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as DocContent),
  });
  const [wide, setWide] = useWideText();
  const widthLabel = wide ? "Narrow text" : "Wide text";
  return (
    <div className="sd-doc" data-wide={wide || undefined}>
      <div className="sd-doc-toolbar" role="toolbar" aria-label="Formatting">
        {canEdit && editor
          ? tools.map((t) => (
              <button
                key={t.label}
                type="button"
                title={t.label}
                aria-label={t.label}
                aria-pressed={t.active(editor)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => t.run(editor)}
              >
                <t.icon aria-hidden="true" />
              </button>
            ))
          : null}
        {canEdit && editor ? (
          <span className="sd-doc-toolbar-sep" aria-hidden="true" />
        ) : null}
        <button
          type="button"
          title={widthLabel}
          aria-label="Wide text"
          aria-pressed={wide}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setWide(!wide)}
        >
          {wide ? (
            <FoldHorizontal aria-hidden="true" />
          ) : (
            <UnfoldHorizontal aria-hidden="true" />
          )}
        </button>
      </div>
      <article className="sd-doc-page">
        <div className="sd-doc-meta">{meta}</div>
        {title}
        <EditorContent editor={editor} />
      </article>
    </div>
  );
}
