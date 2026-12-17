"use client";

import Link from "next/link";
import { useState } from "react";
import { Sun, Moon, Bell, User, Palette } from "lucide-react";
import { useWorkspaceStore } from "@/src/store/useWorkspaceStore";

export default function Navbar() {
  const theme = useWorkspaceStore((s) => s.theme);
  const setTheme = useWorkspaceStore((s) => s.setTheme);
  const themeColor = useWorkspaceStore((s) => s.themeColor);
  const setThemeColor = useWorkspaceStore((s) => s.setThemeColor);
  const notificationCount = useWorkspaceStore((s) => s.notificationCount);
  const setNotificationCount = useWorkspaceStore((s) => s.setNotificationCount);

  const [showThemePicker, setShowThemePicker] = useState(false);

  const themeColors = [
    { name: "Teal", color: "#00c4a1" },
    { name: "Blue", color: "#3b82f6" },
    { name: "Purple", color: "#8b5cf6" },
    { name: "Pink", color: "#ec4899" },
    { name: "Orange", color: "#f97316" },
    { name: "Green", color: "#22c55e" },
  ];

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link
          href="/"
          className="text-lg font-bold tracking-tight text-gray-900"
        >
          GIS <span style={{ color: themeColor }}>Playground</span>
        </Link>

        <nav className="flex items-center gap-4 text-sm font-medium text-gray-600">
       
          {/* Dark/Light Mode Toggle */}
          {/* <button
            type="button"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 transition hover:bg-gray-100"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button> */}

          {/* Notification Bell */}
          {/* <button
            type="button"
            onClick={() => setNotificationCount(0)}
            title="Notifications"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 transition hover:bg-gray-100"
          >
            <Bell className="h-4 w-4" />
            {notificationCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button> */}

          {/* Profile */}
          {/* <button
            type="button"
            title="Profile"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-800 transition hover:bg-gray-700"
          >
            <User className="h-4 w-4 text-white" />
          </button> */}

          {/* <Link
            href="/"
            className="transition-colors hover:text-[#00c4a1]"
          >
            Explore
          </Link> */}
          
          {/* Theme Color Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowThemePicker(!showThemePicker)}
              title="Theme Color"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 transition hover:bg-gray-100"
              style={{ backgroundColor: themeColor }}
            >
              <Palette className="h-4 w-4 text-white" />
            </button>
            {showThemePicker && (
              <div className="absolute right-0 top-12 z-50 rounded-lg border border-gray-200 bg-white p-2 shadow-lg">
                <div className="grid grid-cols-3 gap-2">
                  {themeColors.map((c) => (
                    <button
                      key={c.color}
                      type="button"
                      onClick={() => {
                        setThemeColor(c.color);
                        setShowThemePicker(false);
                      }}
                      className="h-8 w-8 rounded-full border-2 border-gray-200 transition hover:scale-110"
                      style={{ backgroundColor: c.color }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <a
            href="/workspace"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md px-3 py-1.5 font-semibold transition-colors"
            style={{ backgroundColor: `${themeColor}20`, color: themeColor }}
          >
            See All ↗
          </a>

          <a
            href="#about"
            className="transition-colors hover:text-[#00c4a1]"
          >
            About
          </a>

          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-[#00c4a1]"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}