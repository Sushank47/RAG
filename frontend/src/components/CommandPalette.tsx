"use client";

import React, { useState, useEffect, useRef } from "react";
import { Search, FileText, Trash2, Moon, Sun, Terminal } from "lucide-react";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  files: Array<{ id: string; name: string }>;
  onSelectFile: (fileId: string) => void;
  onClearChat: () => void;
  onToggleTheme: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  files,
  onSelectFile,
  onClearChat,
  onToggleTheme
}: CommandPaletteProps) {
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSearch("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Handle outside click to close
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // Compile options list
  const coreActions = [
    { id: "clear_chat", name: "Clear conversation history", icon: <Trash2 className="w-4 h-4" />, action: onClearChat },
    { id: "toggle_theme", name: "Toggle light / dark mode", icon: <Sun className="w-4 h-4" />, action: onToggleTheme }
  ];

  const filteredFiles = files
    .filter(f => f.name.toLowerCase().includes(search.toLowerCase()))
    .map(f => ({
      id: f.id,
      name: `View file: ${f.name}`,
      icon: <FileText className="w-4 h-4 text-indigo-500" />,
      action: () => onSelectFile(f.id)
    }));

  const filteredActions = coreActions.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  const combinedItems = [...filteredActions, ...filteredFiles];

  // Keyboard navigation inside list
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % combinedItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(prev => (prev - 1 + combinedItems.length) % combinedItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (combinedItems[activeIndex]) {
        combinedItems[activeIndex].action();
        onClose();
      }
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={handleOverlayClick}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-center pt-24 px-4"
    >
      <div
        className="w-full max-w-lg bg-card border border-card-border rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input bar */}
        <div className="flex items-center space-x-3 px-4 py-3 border-b border-card-border bg-sidebar">
          <Search className="w-4.5 h-4.5 text-gray-400" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Type a command or file name..."
            className="flex-1 bg-transparent border-none outline-none text-sm placeholder-gray-500 text-foreground"
          />
          <kbd className="text-[10px] bg-card-border text-gray-400 px-1.5 py-0.5 rounded border border-card-border font-mono shadow-sm">
            ESC
          </kbd>
        </div>

        {/* Items List */}
        <div className="max-h-64 overflow-y-auto p-2 space-y-0.5 select-none text-left">
          {combinedItems.map((item, idx) => (
            <div
              key={item.id}
              onClick={() => {
                item.action();
                onClose();
              }}
              className={`flex items-center space-x-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150 ${
                idx === activeIndex
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10 scale-[0.99]"
                  : "hover:bg-card-border text-foreground"
              }`}
            >
              <div className={idx === activeIndex ? "text-white" : "text-gray-400"}>
                {item.icon}
              </div>
              <span className="text-xs font-bold flex-1 truncate">{item.name}</span>
              {idx === activeIndex && (
                <span className="text-[10px] bg-white/20 text-white py-0.5 px-1.5 rounded uppercase font-extrabold tracking-wider">
                  Select
                </span>
              )}
            </div>
          ))}

          {combinedItems.length === 0 && (
            <div className="text-center py-8 text-gray-500 text-xs">
              <Terminal className="w-6 h-6 mx-auto mb-2 opacity-20" />
              <span>No commands or files match "{search}"</span>
            </div>
          )}
        </div>

        {/* Footer shortcuts helper */}
        <div className="px-4 py-2 bg-sidebar border-t border-card-border text-[9px] text-gray-500 flex justify-between select-none">
          <div className="flex space-x-3">
            <span>↑↓ Navigation</span>
            <span>↵ Select</span>
          </div>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
