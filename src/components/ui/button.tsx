import * as React from "react"
import { cn } from "@/lib/utils"

const Button = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button"> & { variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link", size?: "default" | "sm" | "lg" | "icon" }>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants = {
      default: "glass-card border border-zinc-200/70 bg-white/90 text-zinc-950 hover:bg-white dark:border-zinc-700/60 dark:bg-zinc-950/88 dark:text-zinc-50 dark:hover:bg-zinc-950/95",
      destructive: "glass-card border border-red-400/30 bg-red-500/95 text-white shadow-sm shadow-red-500/10 hover:bg-red-500 dark:bg-red-600 dark:hover:bg-red-500",
      outline: "glass-card border border-zinc-200/70 bg-transparent text-zinc-950 hover:bg-white/80 dark:border-zinc-700/70 dark:text-zinc-50 dark:hover:bg-zinc-950/90",
      secondary: "glass-card border border-zinc-200/60 bg-zinc-100/90 text-zinc-950 hover:bg-zinc-100 dark:border-zinc-700/60 dark:bg-zinc-950/70 dark:text-zinc-50 dark:hover:bg-zinc-900/95",
      ghost: "bg-transparent text-zinc-950 hover:bg-white/70 dark:text-zinc-50 dark:hover:bg-zinc-900/70",
      link: "text-zinc-950 underline-offset-4 hover:underline dark:text-zinc-50",
    }
    const sizes = {
      default: "h-11 px-5",
      sm: "h-9 rounded-xl px-3 text-xs",
      lg: "h-12 rounded-xl px-8",
      icon: "h-11 w-11",
    }
    
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-950 disabled:pointer-events-none disabled:opacity-50 dark:focus-visible:ring-zinc-300 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button }
