"use client";

import { useEffect, useState } from "react";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

type UserAvatarProps = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
};

const sizeMap: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "size-7 rounded-lg text-[10px]",
  sm: "size-9 rounded-xl text-xs",
  md: "size-10 rounded-xl text-xs",
  lg: "size-11 rounded-2xl text-sm",
  xl: "size-16 rounded-2xl text-lg",
};

export function UserAvatar({
  name,
  email,
  image,
  size = "md",
  className,
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  const sizeClass = sizeMap[size];

  if (image && !imgFailed) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border border-border/70 bg-white",
          sizeClass,
          className
        )}
      >
        <img
          src={image}
          alt={name || "Avatar profil"}
          className="size-full object-cover"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-foreground font-semibold text-background",
        sizeClass,
        className
      )}
    >
      <span>{getInitials(name || email || "WU")}</span>
    </div>
  );
}
