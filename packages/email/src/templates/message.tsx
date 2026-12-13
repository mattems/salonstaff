import { Button, Heading, Link, Section, Text } from "@react-email/components";
import { Layout } from "./layout";

const heading = { color: "#18181b", fontSize: "20px", fontWeight: 600, margin: "0 0 12px" };
const paragraph = { color: "#3f3f46", fontSize: "14px", lineHeight: "22px", margin: "0 0 20px" };
const button = {
  backgroundColor: "#18181b",
  borderRadius: "8px",
  color: "#fafafa",
  fontSize: "14px",
  fontWeight: 500,
  padding: "10px 18px",
  textDecoration: "none",
};
const small = { color: "#71717a", fontSize: "12px", lineHeight: "18px", margin: "20px 0 0" };
const quote = {
  borderLeft: "3px solid #e4e4e7",
  color: "#18181b",
  fontSize: "15px",
  lineHeight: "22px",
  margin: "0 0 20px",
  padding: "2px 0 2px 14px",
  whiteSpace: "pre-wrap" as const,
};
const label = { color: "#71717a", fontSize: "12px", lineHeight: "18px", margin: "0" };
const value = { color: "#18181b", fontSize: "14px", lineHeight: "20px", margin: "0 0 10px" };

/** A labelled line in a notice: "Job", "Senior stylist", linked when there's a page for it. */
export interface Detail {
  label: string;
  value: string;
  url?: string | undefined;
}

/**
 * One message, one button: every email that asks the reader to do something. `quote` is what
 * someone else wrote (a salon's message), set apart from our words; `details` say what it's about.
 */
export function Message(props: {
  preview: string;
  title: string;
  body: string;
  quote?: string | undefined;
  details?: Detail[] | undefined;
  action: string;
  url: string;
  footer: string;
}) {
  return (
    <Layout preview={props.preview} footer={props.footer}>
      <Heading style={heading}>{props.title}</Heading>
      {props.body && <Text style={paragraph}>{props.body}</Text>}
      {props.quote && <Text style={quote}>{props.quote}</Text>}
      {props.details?.length ? (
        <Section style={{ margin: "0 0 14px" }}>
          {props.details.map((detail) => (
            <div key={detail.label}>
              <Text style={label}>{detail.label}</Text>
              <Text style={value}>
                {detail.url ? (
                  <Link href={detail.url} style={{ color: "#18181b", textDecoration: "underline" }}>
                    {detail.value}
                  </Link>
                ) : (
                  detail.value
                )}
              </Text>
            </div>
          ))}
        </Section>
      ) : null}
      <Button href={props.url} style={button}>
        {props.action}
      </Button>
      <Text style={small}>
        If the button doesn't work, open this link: <Link href={props.url}>{props.url}</Link>
      </Text>
    </Layout>
  );
}

export const text = (lines: string[]) => lines.join("\n");

/** The plain-text version of a notice's quote and details, with a blank line after each part. */
export function textParts(props: { quote?: string | undefined; details?: Detail[] | undefined }) {
  return [
    ...(props.quote ? [...props.quote.split("\n").map((line) => `> ${line}`), ""] : []),
    ...(props.details?.length
      ? [...props.details.map((d) => `${d.label}: ${d.value}${d.url ? ` (${d.url})` : ""}`), ""]
      : []),
  ];
}
