"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { THEME_COOKIE, parseTheme, type ThemePreference } from "@/lib/theme";

const listeners = new Set<() => void>();
const read = () => parseTheme(document.documentElement.dataset.themePreference);
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function apply(preference: ThemePreference) {
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  root.dataset.theme =
    preference === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : preference;
  document.cookie = `${THEME_COOKIE}=${preference}; path=/; max-age=31536000; samesite=lax`;
  listeners.forEach((l) => l());
}

/** Light · Dark · System display preference (per viewer, cookie-held). */
export function ThemeMenu() {
  const preference = useSyncExternalStore(
    subscribe,
    read,
    () => "system" as ThemePreference,
  );
  const Icon =
    preference === "dark" ? Moon : preference === "system" ? Monitor : Sun;
  return (
    <Menu>
      <Tooltip content="Theme">
        <MenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label="Theme" />}
        >
          <Icon aria-hidden="true" />
        </MenuTrigger>
      </Tooltip>
      <MenuContent className="min-w-40">
        <MenuLabel>Theme</MenuLabel>
        <MenuRadioGroup
          value={preference}
          onValueChange={(value) => apply(value as ThemePreference)}
        >
          <MenuRadioItem value="light">
            <Sun aria-hidden="true" /> Light
          </MenuRadioItem>
          <MenuRadioItem value="dark">
            <Moon aria-hidden="true" /> Dark
          </MenuRadioItem>
          <MenuRadioItem value="system">
            <Monitor aria-hidden="true" /> System
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
