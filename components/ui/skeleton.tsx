import * as React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  delay?: number;
}

function Skeleton({
  className,
  delay,
  ...props
}: SkeletonProps) {
  const style = delay ? ({ "--delay": `${delay}ms` } as React.CSSProperties) : undefined;
  return (
    <div
      data-skeleton
      style={style}
      className={cn(
        "animate-pulse rounded-md bg-muted",
        delay ? "animation-delay-var" : "",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
export default Skeleton;
