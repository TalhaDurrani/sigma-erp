import * as React from "react"
import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-2xl border border-zinc-200/80 bg-white/80 px-4 py-2 text-base shadow-sm shadow-zinc-900/5 transition-colors backdrop-blur-xl file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-zinc-950 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-50 dark:file:text-zinc-50 dark:placeholder:text-zinc-400 dark:focus-visible:ring-indigo-300/30",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
