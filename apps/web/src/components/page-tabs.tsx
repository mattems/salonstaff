/**
 * A page split into parts (D-77): underlined tabs under its title, one part shown at a time. The
 * open one is in the page's address (`?tab=`, left out for the first), so a link can open it and
 * Back goes where you were.
 */
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@salonstaff/ui/components/tabs";
import type { ReactNode } from "react";

export interface PageTab<T extends string> {
  value: T;
  label: ReactNode;
  content: ReactNode;
}

/** `?tab=` read back: one of the tabs, or left out for the first. */
export const tabOf = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.includes(value as T) && value !== values[0] ? (value as T) : undefined;

export function PageTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: PageTab<T>[];
  /** From `?tab=`; left out, the first. */
  value: T | undefined;
  /** The tab chosen: undefined for the first, so the address stays short. */
  onChange: (tab: T | undefined) => void;
}) {
  const first = tabs[0]?.value;
  const open = tabs.some((tab) => tab.value === value) ? value : first;
  return (
    <Tabs
      value={open}
      onValueChange={(next) => onChange(next === first ? undefined : (next as T))}
      className="gap-6"
    >
      <div className="overflow-x-auto border-b">
        <TabsList variant="line" className="h-10! gap-5 p-0">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="h-10! flex-none px-0 text-[15px] after:bottom-[-1px]! data-active:text-foreground data-active:after:bg-primary"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="text-base">
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
