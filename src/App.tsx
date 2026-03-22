import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Route, Routes } from "react-router-dom";
import { AppScaleProvider } from "@/components/layout/AppScaleProvider";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import DownloadPage from "./pages/Download.tsx";
import Pricing from "./pages/Pricing.tsx";
import NotFound from "./pages/NotFound.tsx";

const Session = lazy(() => import("./pages/Session.tsx"));
const SessionReview = lazy(() => import("./pages/SessionReview.tsx"));
const Vault = lazy(() => import("./pages/Vault.tsx"));
const Onboarding = lazy(() => import("./pages/Onboarding.tsx"));
const Learn = lazy(() => import("./pages/Learn.tsx"));
const LessonDetail = lazy(() => import("./pages/LessonDetail.tsx"));

const queryClient = new QueryClient();
const isDesktopShell = window.location.protocol === "file:" || Boolean(window.desktop);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AppScaleProvider>
        <Toaster />
        <Sonner />
        <Suspense fallback={<div className="min-h-screen bg-background" />}>
          {isDesktopShell ? (
            <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/download" element={<DownloadPage />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/vault" element={<Vault />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/learn" element={<Learn />} />
                <Route path="/learn/:lessonId" element={<LessonDetail />} />
                <Route path="/session" element={<Session />} />
                <Route path="/review" element={<SessionReview />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </HashRouter>
          ) : (
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/download" element={<DownloadPage />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/vault" element={<Vault />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/learn" element={<Learn />} />
                <Route path="/learn/:lessonId" element={<LessonDetail />} />
                <Route path="/session" element={<Session />} />
                <Route path="/review" element={<SessionReview />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          )}
        </Suspense>
      </AppScaleProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
