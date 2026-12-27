import * as React from "react"
import { cn } from "@/lib/utils"

const Button = React.forwardRef<HTMLButtonElement, React.ComponentProps<"button"> & { variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link", size?: "default" | "sm" | "lg" | "icon" }>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants = {
      default: "border border-transparent bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] shadow-sm",
      destructive: "glass-card border border-red-400/30 bg-red-500/95 text-white shadow-sm shadow-red-500/10 hover:bg-red-500 dark:bg-red-600 dark:hover:bg-red-500",
      outline: "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
      secondary: "border border-transparent bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[var(--surface-strong)]",
      ghost: "bg-transparent text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
      link: "text-[var(--link)] underline-offset-4 hover:underline",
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
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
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
