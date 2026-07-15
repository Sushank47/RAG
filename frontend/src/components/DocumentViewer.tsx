"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Search,
  Maximize2,
  Minimize2,
  X,
  FileText,
  Loader2,
  Highlighter
} from "lucide-react";

interface DocumentViewerProps {
  fileId: string;
  fileName: string;
  initialPage?: number;
  highlightText?: string;
  onClose: () => void;
}

interface PageData {
  page: number;
  section: string;
  text: string;
}

export default function DocumentViewer({
  fileId,
  fileName,
  initialPage = 1,
  highlightText = "",
  onClose
}: DocumentViewerProps) {
  const [pages, setPages] = useState<PageData[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [zoomLevel, setZoomLevel] = useState(100); // percentage
  const [searchText, setSearchText] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetchPages();
  }, [fileId]);

  useEffect(() => {
    if (initialPage > 0 && initialPage <= pages.length) {
      setCurrentPage(initialPage);
    }
  }, [initialPage, pages]);

  const fetchPages = async () => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:8000/api/files/${fileId}/pages`);
      if (res.ok) {
        const data = await res.json();
        // Sort by page order
        data.sort((a: PageData, b: PageData) => a.page - b.page);
        setPages(data);
      } else {
        console.error("Failed to load page content.");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePrevPage = () => {
    setCurrentPage(prev => Math.max(1, prev - 1));
  };

  const handleNextPage = () => {
    setCurrentPage(prev => Math.min(pages.length, prev + 1));
  };

  const toggleFullscreen = () => {
    if (!viewerRef.current) return;
    if (!document.fullscreenElement) {
      viewerRef.current.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  };

  const highlightSegment = (text: string, searchStr: string, citeHighlight: string) => {
    if (!text) return "";
    
    // Escape regex characters
    const escapeRegex = (s: string) => s.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
    
    let parts = [{ text, isMatch: false, isCite: false }];

    // Apply citation highlight if provided
    if (citeHighlight && citeHighlight.trim().length > 3) {
      const escapedCite = escapeRegex(citeHighlight.trim());
      const regex = new RegExp(`(${escapedCite})`, "gi");
      
      const newParts: typeof parts = [];
      parts.forEach(p => {
        if (!p.isMatch) {
          const splitText = p.text.split(regex);
          splitText.forEach(part => {
            if (part.toLowerCase() === citeHighlight.trim().toLowerCase()) {
              newParts.push({ text: part, isMatch: false, isCite: true });
            } else if (part) {
              newParts.push({ text: part, isMatch: false, isCite: false });
            }
          });
        } else {
          newParts.push(p);
        }
      });
      parts = newParts;
    }

    // Apply user keyword search highlight
    if (searchStr && searchStr.trim().length > 1) {
      const escapedSearch = escapeRegex(searchStr.trim());
      const regex = new RegExp(`(${escapedSearch})`, "gi");
      
      const newParts: typeof parts = [];
      parts.forEach(p => {
        if (!p.isCite) {
          const splitText = p.text.split(regex);
          splitText.forEach(part => {
            if (part.toLowerCase() === searchStr.trim().toLowerCase()) {
              newParts.push({ text: part, isMatch: true, isCite: false });
            } else if (part) {
              newParts.push({ text: part, isMatch: false, isCite: false });
            }
          });
        } else {
          newParts.push(p);
        }
      });
      parts = newParts;
    }

    return (
      <span className="whitespace-pre-wrap">
        {parts.map((p, idx) => {
          if (p.isMatch) {
            return (
              <mark key={idx} className="bg-yellow-400 dark:bg-yellow-600/70 text-black px-0.5 rounded">
                {p.text}
              </mark>
            );
          }
          if (p.isCite) {
            return (
              <mark key={idx} className="bg-indigo-400 dark:bg-indigo-600/70 text-foreground px-0.5 rounded border border-dashed border-indigo-500 font-medium">
                {p.text}
              </mark>
            );
          }
          return p.text;
        })}
      </span>
    );
  };

  const activePageData = pages.find(p => p.page === currentPage) || pages[0];

  return (
    <div
      ref={viewerRef}
      className="flex flex-col h-full bg-card border-l border-card-border select-text"
      style={{ width: "100%" }}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-card-border bg-sidebar">
        <div className="flex items-center space-x-2 truncate">
          <FileText className="w-4.5 h-4.5 text-indigo-500 flex-shrink-0" />
          <h3 className="text-xs font-bold truncate max-w-[140px]">{fileName}</h3>
        </div>
        
        {/* Navigation / Zoom controls */}
        <div className="flex items-center space-x-3 text-xs">
          <div className="flex items-center space-x-1 border border-card-border rounded-lg bg-card px-1.5 py-0.5 select-none">
            <button
              onClick={handlePrevPage}
              disabled={currentPage <= 1 || loading}
              className="p-1 rounded hover:bg-card-border disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-bold min-w-[50px] text-center">
              {loading ? "..." : `${currentPage} / ${pages.length}`}
            </span>
            <button
              onClick={handleNextPage}
              disabled={currentPage >= pages.length || loading}
              className="p-1 rounded hover:bg-card-border disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center space-x-1 border border-card-border rounded-lg bg-card px-1 py-0.5 select-none">
            <button onClick={() => setZoomLevel(z => Math.max(60, z - 20))} className="p-1 rounded hover:bg-card-border">
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="font-semibold text-[10px] w-8 text-center">{zoomLevel}%</span>
            <button onClick={() => setZoomLevel(z => Math.min(200, z + 20))} className="p-1 rounded hover:bg-card-border">
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

          {/* Screen options */}
          <button onClick={toggleFullscreen} className="p-1.5 rounded hover:bg-card-border">
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-red-500/10 text-gray-400 hover:text-red-500">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Internal Document Search bar */}
      <div className="px-4 py-2 border-b border-card-border bg-sidebar flex items-center space-x-2">
        <Search className="w-3.5 h-3.5 text-gray-400" />
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search keywords inside document..."
          className="w-full bg-transparent border-none outline-none text-xs placeholder-gray-500"
        />
        {highlightText && (
          <div className="flex items-center space-x-1 text-[9px] bg-indigo-500/15 text-indigo-500 py-0.5 px-2 rounded-full font-bold">
            <Highlighter className="w-2.5 h-2.5" />
            <span>Citation Marked</span>
          </div>
        )}
      </div>

      {/* Main Pages viewport */}
      <div className="flex-1 overflow-y-auto p-6 bg-background relative flex justify-center">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mb-2" />
            <p className="text-xs text-gray-400">Loading document pages...</p>
          </div>
        ) : activePageData ? (
          <div
            className="w-full max-w-2xl bg-card border border-card-border rounded-xl p-8 shadow-sm text-left transition-all overflow-y-auto"
            style={{ fontSize: `${(zoomLevel / 100) * 14}px`, lineHeight: "1.7" }}
          >
            <div className="flex items-center justify-between border-b border-card-border pb-2 mb-4 text-[10px] text-gray-400 font-bold uppercase tracking-wider select-none">
              <span>{activePageData.section || `Page ${activePageData.page}`}</span>
              <span>Zoom {zoomLevel}%</span>
            </div>
            {highlightSegment(activePageData.text, searchText, highlightText)}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-gray-500 mt-20">
            <FileText className="w-10 h-10 opacity-30 mb-2" />
            <p className="text-sm font-semibold">Empty page content</p>
          </div>
        )}
      </div>
    </div>
  );
}
