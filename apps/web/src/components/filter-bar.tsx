/**
 * Filters as chips. The Filter button opens a search-first picker: choose a filter, then tick
 * its values, typing to narrow a long list (a hundred owners or tags) and choosing with the
 * arrow keys and Enter. Ticked values stay at the top. A chip shows a filter's values ("Status:
 * Draft, Published") and opens the same list. Within a filter any value matches; across filters
 * all must. A list adds a filter by adding a definition.
 */
import { Button } from "@salonstaff/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@salonstaff/ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "@salonstaff/ui/components/popover";
import { ChevronLeft, ListFilter, X } from "lucide-react";
import { useState } from "react";

export interface FilterOption {
  value: string;
  label: string;
  /** Shown faintly at the end, e.g. how many articles have it. */
  hint?: string;
}

export interface FilterDefinition {
  key: string;
  label: string;
  options: FilterOption[];
  /** What the list says when there is nothing to choose. */
  empty?: string;
}

/** One filter's values: the ticked ones first, then the rest, narrowed by what is typed. */
function Values(props: {
  definition: FilterDefinition;
  chosen: string[];
  onChange: (values: string[]) => void;
  onBack?: () => void;
}) {
  const { definition, chosen } = props;
  const toggle = (value: string) =>
    props.onChange(chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]);
  const item = (o: FilterOption) => (
    <CommandItem
      key={o.value}
      // What typing matches: the label, kept unique by the value.
      value={`${o.label} ${o.value}`}
      data-checked={chosen.includes(o.value)}
      onSelect={() => toggle(o.value)}
    >
      <span className="truncate">{o.label}</span>
      {o.hint && <span className="ml-auto pl-2 text-xs text-muted-foreground">{o.hint}</span>}
    </CommandItem>
  );
  const picked = definition.options.filter((o) => chosen.includes(o.value));
  const rest = definition.options.filter((o) => !chosen.includes(o.value));
  return (
    <Command>
      <div className="flex items-center gap-1">
        {props.onBack && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-1 size-7 shrink-0"
            aria-label="Back to the filters"
            onClick={props.onBack}
          >
            <ChevronLeft />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <CommandInput autoFocus placeholder={`Find a ${definition.label.toLowerCase()}…`} />
        </div>
      </div>
      <CommandList>
        <CommandEmpty>
          {definition.options.length === 0
            ? (definition.empty ?? `No ${definition.label.toLowerCase()}s yet`)
            : "Nothing matches"}
        </CommandEmpty>
        {picked.length > 0 && <CommandGroup heading="Chosen">{picked.map(item)}</CommandGroup>}
        {picked.length > 0 && rest.length > 0 && <CommandSeparator />}
        {rest.length > 0 && <CommandGroup>{rest.map(item)}</CommandGroup>}
      </CommandList>
      {chosen.length > 0 && (
        <div className="border-t p-1">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            onClick={() => props.onChange([])}
          >
            Clear {definition.label.toLowerCase()}
          </Button>
        </div>
      )}
    </Command>
  );
}

function Chip(props: {
  definition: FilterDefinition;
  chosen: string[];
  onChange: (values: string[]) => void;
}) {
  const { definition, chosen } = props;
  const labels = chosen.map(
    (value) => definition.options.find((o) => o.value === value)?.label ?? value,
  );
  const summary =
    labels.length > 2
      ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`
      : labels.join(", ");
  return (
    <div className="flex h-7 items-center rounded-md border text-xs">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="h-full max-w-60 truncate rounded-l-md px-2 hover:bg-muted"
          >
            <span className="text-muted-foreground">{definition.label}:</span> {summary}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-0">
          <Values definition={definition} chosen={chosen} onChange={props.onChange} />
        </PopoverContent>
      </Popover>
      <button
        type="button"
        aria-label={`Remove the ${definition.label.toLowerCase()} filter`}
        className="grid h-full place-items-center rounded-r-md border-l px-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={() => props.onChange([])}
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

export function FilterBar(props: {
  definitions: FilterDefinition[];
  /** The values chosen for each filter, by key. */
  values: Record<string, string[]>;
  onChange: (key: string, values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const chosenFor = (key: string) => props.values[key] ?? [];
  const active = props.definitions.filter((d) => chosenFor(d.key).length > 0);
  const choosing = props.definitions.find((d) => d.key === step);
  return (
    <>
      {active.map((definition) => (
        <Chip
          key={definition.key}
          definition={definition}
          chosen={chosenFor(definition.key)}
          onChange={(values) => props.onChange(definition.key, values)}
        />
      ))}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setStep(null);
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-7 gap-1 rounded-md px-2.5 text-xs">
            <ListFilter className="size-3.5" />
            Filter
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-0">
          {choosing ? (
            <Values
              definition={choosing}
              chosen={chosenFor(choosing.key)}
              onChange={(values) => props.onChange(choosing.key, values)}
              onBack={() => setStep(null)}
            />
          ) : (
            <Command>
              <CommandInput autoFocus placeholder="Filter by…" />
              <CommandList>
                <CommandEmpty>No such filter</CommandEmpty>
                <CommandGroup>
                  {props.definitions.map((definition) => (
                    <CommandItem
                      key={definition.key}
                      value={definition.label}
                      onSelect={() => setStep(definition.key)}
                    >
                      {definition.label}
                      {chosenFor(definition.key).length > 0 && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {chosenFor(definition.key).length}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
                {active.length > 0 && (
                  <>
                    <CommandSeparator />
                    <CommandGroup>
                      <CommandItem
                        value="Clear filters"
                        onSelect={() => {
                          for (const d of active) props.onChange(d.key, []);
                          setOpen(false);
                        }}
                      >
                        Clear filters
                      </CommandItem>
                    </CommandGroup>
                  </>
                )}
              </CommandList>
            </Command>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
