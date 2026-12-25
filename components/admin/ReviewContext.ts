"use client";
import { createContext } from "react";
import type { Sheet } from "@/lib/review-sheet";

export const ReviewContext=createContext<{
  sheet:Sheet; update:(value:Partial<Sheet>)=>void; suffix:string; blocked:boolean; filters:string; batch?:string;
} | null>(null);
