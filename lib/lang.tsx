"use client";

import { createContext, useContext, type ReactNode } from "react";
import { dicts, type Lang } from "./i18n";

const LangContext = createContext<Lang>("nb");

interface LangProviderProps {
  lang: Lang;
  children: ReactNode;
}

export const LangProvider = ({ lang, children }: LangProviderProps) => <LangContext value={lang}>{children}</LangContext>;

export const useT = () => dicts[useContext(LangContext)];
