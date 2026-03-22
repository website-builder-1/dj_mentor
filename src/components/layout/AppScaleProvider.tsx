import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Maximize2, Minus, Plus, Scaling } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const APP_SCALE_STORAGE_KEY = "dj-mentor-ui-scale";
const APP_SCALE_MODE_STORAGE_KEY = "dj-mentor-ui-scale-mode";
const MIN_APP_SCALE = 0.45;
const MAX_APP_SCALE = 1.35;
const APP_SCALE_STEP = 0.05;
const DEFAULT_APP_SCALE = 1;
const VIEWPORT_MARGIN = 24;

type AppScaleMode = "fit" | "manual";

type AppScaleContextValue = {
  scale: number;
  setScale: (value: number) => void;
  increaseScale: () => void;
  decreaseScale: () => void;
  fitToScreen: () => void;
  mode: AppScaleMode;
};

const AppScaleContext = createContext<AppScaleContextValue | null>(null);

const clampScale = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_APP_SCALE, Math.max(MIN_APP_SCALE, rounded));
};

const getRouteFitTarget = () => {
  const route = window.location.protocol === "file:"
    ? window.location.hash.replace(/^#/, "") || "/"
    : window.location.pathname;

  if (route.startsWith("/session")) {
    return { width: 1920, height: 1320 };
  }

  if (route.startsWith("/review")) {
    return { width: 1480, height: 1120 };
  }

  return { width: 1480, height: 1100 };
};

const calculateFitScale = () => {
  if (typeof window === "undefined") {
    return DEFAULT_APP_SCALE;
  }

  const { width, height } = getRouteFitTarget();
  const fitWidth = (window.innerWidth - VIEWPORT_MARGIN) / width;
  const fitHeight = (window.innerHeight - VIEWPORT_MARGIN) / height;
  return clampScale(Math.min(DEFAULT_APP_SCALE, fitWidth, fitHeight));
};

const readInitialMode = (): AppScaleMode => {
  if (typeof window === "undefined") {
    return "fit";
  }

  return window.localStorage.getItem(APP_SCALE_MODE_STORAGE_KEY) === "manual" ? "manual" : "fit";
};

const readInitialScale = (mode: AppScaleMode) => {
  if (typeof window === "undefined") {
    return DEFAULT_APP_SCALE;
  }

  if (mode === "fit") {
    return calculateFitScale();
  }

  const storedScale = window.localStorage.getItem(APP_SCALE_STORAGE_KEY);
  const parsedScale = storedScale ? Number.parseFloat(storedScale) : DEFAULT_APP_SCALE;

  return Number.isFinite(parsedScale) ? clampScale(parsedScale) : DEFAULT_APP_SCALE;
};

const AppScaleAdjustor = () => {
  const { scale, increaseScale, decreaseScale, fitToScreen, mode } = useAppScale();
  const percent = Math.round(scale * 100);
  const isFitMode = mode === "fit";

  return (
    <div className="app-scale-control fixed bottom-4 right-4 z-[80] flex items-center gap-1 rounded-full border border-border/50 bg-card/95 px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.28)] backdrop-blur-md">
      <div className="flex min-w-[76px] items-center gap-2 px-1">
        <Scaling className="h-3.5 w-3.5 text-primary" />
        <div className="leading-none">
          <div className="text-[8px] font-mono uppercase tracking-[0.22em] text-muted-foreground">
            {isFitMode ? "Fit Screen" : "UI Scale"}
          </div>
          <div className="font-mono text-[11px] font-semibold tabular-nums text-foreground">
            {percent}%
          </div>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
        onClick={decreaseScale}
        aria-label="Decrease interface scale"
      >
        <Minus className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(
          "h-8 w-8 rounded-full text-muted-foreground hover:text-foreground",
          isFitMode && "bg-primary/10 text-primary",
        )}
        onClick={fitToScreen}
        aria-label="Fit interface to screen"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
        onClick={increaseScale}
        aria-label="Increase interface scale"
      >
        <Plus className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};

export const AppScaleProvider = ({ children }: { children: ReactNode }) => {
  const [mode, setMode] = useState<AppScaleMode>(readInitialMode);
  const [scale, setScaleState] = useState(() => readInitialScale(readInitialMode()));
  const spaceFactor = scale < 1 ? Math.min(1.28, Number((1 / scale).toFixed(3))) : 1;

  useEffect(() => {
    const nextScale = clampScale(scale);
    document.documentElement.style.setProperty("--app-scale", nextScale.toString());
    document.documentElement.style.setProperty("--app-space-factor", spaceFactor.toString());
    window.localStorage.setItem(APP_SCALE_MODE_STORAGE_KEY, mode);
    window.localStorage.setItem(APP_SCALE_STORAGE_KEY, nextScale.toString());
  }, [mode, scale, spaceFactor]);

  const setScale = (value: number) => {
    setMode("manual");
    setScaleState(clampScale(value));
  };

  const fitToScreen = () => {
    setMode("fit");
    setScaleState(calculateFitScale());
  };

  useEffect(() => {
    if (mode !== "fit") {
      return;
    }

    let frame = 0;
    const updateFitScale = () => {
      cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        setScaleState(calculateFitScale());
      });
    };

    updateFitScale();
    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;
    window.history.pushState = function (...args) {
      const result = originalPushState.apply(this, args);
      updateFitScale();
      return result;
    };
    window.history.replaceState = function (...args) {
      const result = originalReplaceState.apply(this, args);
      updateFitScale();
      return result;
    };
    window.addEventListener("resize", updateFitScale);
    window.addEventListener("hashchange", updateFitScale);
    window.addEventListener("popstate", updateFitScale);

    return () => {
      cancelAnimationFrame(frame);
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      window.removeEventListener("resize", updateFitScale);
      window.removeEventListener("hashchange", updateFitScale);
      window.removeEventListener("popstate", updateFitScale);
    };
  }, [mode]);

  const contextValue: AppScaleContextValue = {
    scale,
    setScale,
    increaseScale: () => setScale(scale + APP_SCALE_STEP),
    decreaseScale: () => setScale(scale - APP_SCALE_STEP),
    fitToScreen,
    mode,
  };

  return (
    <AppScaleContext.Provider value={contextValue}>
      <div className="app-scale-root">
        <div className="app-scale-viewport">
          <div
            className="app-scale-canvas"
            style={{
              "--app-scale": scale.toString(),
              "--app-space-factor": spaceFactor.toString(),
            } as CSSProperties}
          >
            {children}
          </div>
        </div>
        <AppScaleAdjustor />
      </div>
    </AppScaleContext.Provider>
  );
};

export const useAppScale = () => {
  const context = useContext(AppScaleContext);

  if (!context) {
    throw new Error("useAppScale must be used within an AppScaleProvider");
  }

  return context;
};
