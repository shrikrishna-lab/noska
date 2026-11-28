import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  forwardRef,
  type ReactNode,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface SelectContextValue {
  value: string;
  open: boolean;
  setOpen: (next: boolean) => void;
  onSelect: (val: string, label?: ReactNode) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  labelsMap: React.MutableRefObject<Map<string, ReactNode>>;
  registerLabel: (val: string, label: ReactNode) => void;
  disabled?: boolean;
}

const SelectContext = createContext<SelectContextValue | null>(null);

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (React.isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

function collectLabels(node: ReactNode, map: Map<string, ReactNode>) {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return;
    if (typeof child.props.value === "string") {
      map.set(child.props.value, child.props.children as ReactNode);
    } else if (child.props.children) {
      collectLabels(child.props.children as ReactNode, map);
    }
  });
}

interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
}

function Select({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  open: controlledOpen,
  onOpenChange,
  disabled,
  children,
}: SelectProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [internalOpen, setInternalOpen] = useState(false);
  const [, forceTick] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const labelsMap = useRef<Map<string, ReactNode>>(new Map());

  const value = controlledValue !== undefined ? controlledValue : internalValue;
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;

  // Pre-collect SelectItem labels even before the dropdown is opened so SelectValue renders immediately.
  labelsMap.current.clear();
  collectLabels(children, labelsMap.current);

  const setOpen = useCallback(
    (next: boolean) => {
      if (disabled && next) return;
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange, disabled]
  );

  const registerLabel = useCallback((val: string, label: ReactNode) => {
    if (labelsMap.current.get(val) !== label) {
      labelsMap.current.set(val, label);
    }
  }, []);

  const onSelect = useCallback(
    (val: string, label?: ReactNode) => {
      if (label !== undefined) labelsMap.current.set(val, label);
      if (controlledValue === undefined) setInternalValue(val);
      onValueChange?.(val);
      setOpen(false);
      forceTick((t) => t + 1);
    },
    [controlledValue, onValueChange, setOpen]
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (contentRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, setOpen]);

  return (
    <SelectContext.Provider
      value={{
        value,
        open,
        setOpen,
        onSelect,
        triggerRef,
        contentRef,
        labelsMap,
        registerLabel,
        disabled,
      }}
    >
      {children}
    </SelectContext.Provider>
  );
}

const SelectGroup = ({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("py-1", className)} {...props}>
    {children}
  </div>
);

interface SelectValueProps {
  placeholder?: ReactNode;
  children?: ReactNode;
}

function SelectValue({ placeholder, children }: SelectValueProps) {
  const ctx = useContext(SelectContext);
  if (children) return <span>{children}</span>;
  if (!ctx) return <span>{placeholder}</span>;
  const label = ctx.labelsMap.current.get(ctx.value);
  if (label !== undefined) return <span>{extractText(label) || label}</span>;
  if (ctx.value) return <span>{ctx.value}</span>;
  return <span className="text-muted-foreground">{placeholder}</span>;
}

const SelectTrigger = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  ({ className, children, onClick, disabled: propDisabled, type = "button", ...props }, ref) => {
    const ctx = useContext(SelectContext);
    const isDisabled = propDisabled ?? ctx?.disabled;

    const mergedRef = useCallback(
      (node: HTMLButtonElement | null) => {
        if (ctx) ctx.triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
      },
      [ctx, ref]
    );

    return (
      <button
        ref={mergedRef}
        type={type}
        disabled={isDisabled}
        aria-expanded={ctx?.open ?? false}
        aria-haspopup="listbox"
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented && ctx) {
            ctx.setOpen(!ctx.open);
          }
        }}
        className={cn(
          "flex h-9 w-full items-center justify-between whitespace-nowrap rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 cursor-pointer",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown className="ml-1.5 h-4 w-4 shrink-0 opacity-50" />
      </button>
    );
  }
);
SelectTrigger.displayName = "SelectTrigger";

interface SelectContentProps extends HTMLAttributes<HTMLDivElement> {
  position?: "popper" | "item-aligned";
}

const SelectContent = forwardRef<HTMLDivElement, SelectContentProps>(
  ({ className, children, position = "popper", style, ...props }, ref) => {
    const ctx = useContext(SelectContext);
    const [coords, setCoords] = useState<{ top: number; left: number; minWidth: number; flipUp: boolean } | null>(null);

    useEffect(() => {
      if (!ctx?.open || !ctx.triggerRef.current) return;
      const updatePos = () => {
        const rect = ctx.triggerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const spaceBelow = window.innerHeight - rect.bottom;
        const flipUp = spaceBelow < 220 && rect.top > spaceBelow;
        setCoords({
          top: flipUp ? rect.top - 4 : rect.bottom + 4,
          left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8),
          minWidth: rect.width,
          flipUp,
        });
      };
      updatePos();
      window.addEventListener("resize", updatePos);
      window.addEventListener("scroll", updatePos, true);
      return () => {
        window.removeEventListener("resize", updatePos);
        window.removeEventListener("scroll", updatePos, true);
      };
    }, [ctx?.open]);

    const mergedRef = useCallback(
      (node: HTMLDivElement | null) => {
        if (ctx) ctx.contentRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
      },
      [ctx, ref]
    );

    if (!ctx?.open) return null;

    const menu = (
      <div
        ref={mergedRef}
        role="listbox"
        style={{
          position: "fixed",
          top: coords ? (coords.flipUp ? undefined : coords.top) : -9999,
          bottom: coords?.flipUp ? window.innerHeight - coords.top : undefined,
          left: coords?.left ?? -9999,
          minWidth: coords?.minWidth ?? 128,
          ...style,
        }}
        className={cn(
          "z-[120] max-h-80 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg pointer-events-auto",
          position === "popper" && "animate-fade-in",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );

    return typeof document !== "undefined" ? createPortal(menu, document.body) : menu;
  }
);
SelectContent.displayName = "SelectContent";

interface SelectItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  disabled?: boolean;
}

const SelectItem = forwardRef<HTMLDivElement, SelectItemProps>(
  ({ className, children, value, disabled, onClick, ...props }, ref) => {
    const ctx = useContext(SelectContext);
    const isSelected = ctx?.value === value;

    useEffect(() => {
      ctx?.registerLabel(value, children);
    }, [ctx, value, children]);

    return (
      <div
        ref={ref}
        role="option"
        aria-selected={isSelected}
        aria-disabled={disabled}
        data-disabled={disabled ? "" : undefined}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.(e);
          if (!disabled && !e.defaultPrevented) {
            ctx?.onSelect(value, children);
          }
        }}
        className={cn(
          "relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
          isSelected && "bg-accent/60 font-medium",
          disabled && "pointer-events-none opacity-50",
          className
        )}
        {...props}
      >
        <span className="truncate">{children}</span>
        {isSelected && (
          <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
            <Check className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    );
  }
);
SelectItem.displayName = "SelectItem";

export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectItem };
