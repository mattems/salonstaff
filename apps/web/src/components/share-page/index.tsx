/**
 * A job seeker's share page (D-13) in the style they chose (D-60). It has its own frame: no site
 * header or footer, only a way back for someone signed in, and a footer of its own.
 */
import type { SharePageStyle } from "@salonstaff/shared";
import type { ReactNode } from "react";
import { Card } from "./card";
import { Editorial } from "./editorial";
import { Lookbook } from "./lookbook";
import type { StyleProps } from "./parts";

const STYLES: Record<SharePageStyle, (props: StyleProps) => ReactNode> = {
  editorial: Editorial,
  card: Card,
  lookbook: Lookbook,
};

export function SharePage({ style, ...props }: StyleProps & { style: SharePageStyle }) {
  const Style = STYLES[style] ?? Editorial;
  return <Style {...props} />;
}
