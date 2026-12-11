/**
 * A job ad's formatted text (D-54): the editor salons write it in, and how it's shown. Bold,
 * italic, bulleted and numbered lists only, saved as the small Markdown in `packages/shared`'s
 * `rich-text.ts`, which is also all that's ever shown: what's written can't become HTML or a link.
 */
import {
  parseRichText,
  type RichLine,
  richTextFromTiptap,
  richTextToTiptap,
  type TiptapNode,
} from "@salonstaff/shared";
import { Label } from "@salonstaff/ui/components/label";
import { Toggle } from "@salonstaff/ui/components/toggle";
import { cn } from "@salonstaff/ui/lib/utils";
import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import HardBreak from "@tiptap/extension-hard-break";
import Italic from "@tiptap/extension-italic";
import { BulletList, ListItem, ListKeymap, OrderedList } from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BoldIcon, ItalicIcon, ListIcon, ListOrderedIcon } from "lucide-react";
import { Fragment, useId, useState } from "react";

// ---------- Showing it ----------

function Line({ line }: { line: RichLine }) {
  return line.map((span, i) => {
    let node: React.ReactNode = span.text;
    if (span.italic) node = <em>{node}</em>;
    if (span.bold) node = <strong className="font-semibold">{node}</strong>;
    // biome-ignore lint/suspicious/noArrayIndexKey: spans never move
    return <Fragment key={i}>{node}</Fragment>;
  });
}

/** Formatted text as paragraphs and lists. */
export function RichText({ source, className }: { source: string; className?: string }) {
  return (
    <div className={cn("space-y-3 leading-relaxed", className)}>
      {parseRichText(source).map((block, i) => {
        if (block.type === "paragraph") {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks never move
            <p key={i}>
              {block.lines.map((line, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: lines never move
                <Fragment key={j}>
                  {j > 0 && <br />}
                  <Line line={line} />
                </Fragment>
              ))}
            </p>
          );
        }
        const List = block.type === "bullets" ? "ul" : "ol";
        return (
          <List
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks never move
            key={i}
            className={cn(
              "space-y-1 pl-5",
              block.type === "bullets" ? "list-disc" : "list-decimal",
            )}
          >
            {block.items.map((item, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: items never move
              <li key={j}>
                <Line line={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

// ---------- Writing it ----------

/** Only what the text can hold; a list item holds one paragraph, so lists don't nest. */
const EXTENSIONS = [
  Document,
  Paragraph,
  Text,
  HardBreak,
  Bold,
  Italic,
  BulletList,
  OrderedList,
  ListItem.extend({ content: "paragraph" }),
  ListKeymap,
  UndoRedo,
];

/**
 * A form field for formatted text: the editor, and a hidden input called `name` holding what's
 * saved, so the form reads it like a textarea.
 */
export function RichTextField({
  label,
  name,
  defaultValue = "",
  hint,
  error,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: richTextToTiptap(defaultValue),
    // Server rendering has no editor: it starts in the browser.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": `${id}-label`,
        ...(error ? { "aria-invalid": "true", "aria-describedby": `${id}-error` } : {}),
        class:
          "min-h-40 px-2.5 py-2 text-base outline-none md:text-sm [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&>*+*]:mt-2",
      },
    },
    onUpdate: ({ editor }) => setValue(richTextFromTiptap(editor.getJSON() as TiptapNode)),
  });
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      bullets: editor?.isActive("bulletList") ?? false,
      numbers: editor?.isActive("orderedList") ?? false,
    }),
  });

  const tools = [
    {
      key: "bold",
      label: "Bold",
      Icon: BoldIcon,
      run: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      key: "italic",
      label: "Italic",
      Icon: ItalicIcon,
      run: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      key: "bullets",
      label: "Bulleted list",
      Icon: ListIcon,
      run: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      key: "numbers",
      label: "Numbered list",
      Icon: ListOrderedIcon,
      run: () => editor?.chain().focus().toggleOrderedList().run(),
    },
  ] as const;

  return (
    <div className="grid gap-1.5">
      <Label id={`${id}-label`} onClick={() => editor?.commands.focus()}>
        {label}
      </Label>
      <div
        className={cn(
          "w-full rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
          error && "border-destructive ring-3 ring-destructive/20",
        )}
      >
        <div className="flex gap-1 border-b p-1" role="toolbar" aria-label={`${label}: formatting`}>
          {tools.map(({ key, label: toolLabel, Icon, run }) => (
            <Toggle
              key={key}
              size="sm"
              aria-label={toolLabel}
              pressed={active?.[key] ?? false}
              onPressedChange={run}
              disabled={!editor}
            >
              <Icon />
            </Toggle>
          ))}
        </div>
        {editor ? <EditorContent editor={editor} /> : <div className="min-h-40" />}
      </div>
      <input type="hidden" name={name} value={value} />
      {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
