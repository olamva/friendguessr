"use client";

import type { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { type ReactNode, useEffect, useState } from "react";
import type { Friend } from "@/lib/types";
import { Person } from "@/components/game";
import { Combobox, ComboboxContent, ComboboxItem, ComboboxList } from "@/components/ui/combobox";

interface FriendSearchProps extends Omit<
  ComboboxPrimitive.Root.Props<Friend>,
  "items" | "virtualized" | "filter" | "itemToStringLabel" | "onItemHighlighted" | "children"
> {
  items: Friend[];
  side?: "top" | "bottom";
  onEndReached?: () => void;
  children: ReactNode;
}

export const FriendSearch = ({ items, side, onEndReached, children, ...props }: FriendSearchProps) => {
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({ count: items.length, getScrollElement: () => list, estimateSize: () => 48, overscan: 8 });
  const rows = virtualizer.getVirtualItems();
  const last = rows.at(-1)?.index ?? -1;

  useEffect(() => {
    if (last >= 0 && last >= items.length - 10) onEndReached?.();
  }, [last, items.length, onEndReached]);

  return (
    <Combobox
      items={items}
      virtualized
      filter={null}
      itemToStringLabel={(f: Friend) => f.name}
      onItemHighlighted={(_, { reason, index }) => reason === "keyboard" && index >= 0 && virtualizer.scrollToIndex(index)}
      {...props}
    >
      {children}
      <ComboboxContent side={side}>
        <ComboboxList ref={setList}>
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {rows.map(({ index, start }) => (
              <ComboboxItem
                key={items[index].id}
                ref={virtualizer.measureElement}
                data-index={index}
                index={index}
                value={items[index]}
                className="absolute top-0 left-0 min-h-12 text-base"
                style={{ transform: `translateY(${start}px)` }}
              >
                <Person name={items[index].name} photoUrl={items[index].photoUrl} className="size-8" />
                {items[index].name}
              </ComboboxItem>
            ))}
          </div>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
